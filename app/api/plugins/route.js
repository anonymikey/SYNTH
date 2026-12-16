import { isAdmin } from '../../../lib/auth';
import { maintenanceApiBlock } from '../../../lib/maintenance';
import { persistent } from '../../../lib/db';
import { installPlugin, uninstallPlugin, enablePlugin, disablePlugin, listPlugins, getPlugin, setPluginConfig, getPluginComponents, getPluginConfig } from '../../../lib/plugin-store';
import { manifestToObject } from '../../../lib/plugin-manifest';
import { fetchPluginSource } from '../../../lib/plugin-source';
import { marketplaceInstallInput } from '../../../lib/plugin-marketplace';
import { githubAccessTokenFor } from '../../../lib/github-app';
import { allowSkillRequest } from '../../../lib/skills-rate';
import { readSkillsUser, requestOriginOk, skillsCookie, skillOwners } from '../../../lib/skills-identity';

export const dynamic = 'force-dynamic';

const MAX_BODY = 500000;
const CROSS_SITE = 'This request came from another site. Reload the page and try again.';

function reply(body, status = 200, cookie, headers = {}) {
  return Response.json(body, { status, headers: { ...(cookie ? { 'Set-Cookie': cookie } : {}), ...headers } });
}

function ownersFor(request) {
  const owners = skillOwners(request);
  return { ...owners, cookie: readSkillsUser(request) ? undefined : skillsCookie(owners.user) };
}

function tooMany(gate, cookie) {
  return reply({ ok: false, error: 'Too many plugin requests. Wait a minute and try again.' }, 429, cookie, { 'Retry-After': String(gate.retryAfter) });
}

export async function GET(request) {
  const __maint = await maintenanceApiBlock('/api/plugins', request ?? null);
  if (__maint) return __maint;
  try {
    const owners = ownersFor(request);
    const gate = await allowSkillRequest(owners.user, 'read');
    if (!gate.ok) return tooMany(gate, owners.cookie);
    const [personal, workspace] = await Promise.all([
      listPlugins('personal', owners.user),
      listPlugins('workspace', owners.workspace),
    ]);
    const installed = [...workspace, ...personal];
    // Attach components/config metadata without leaking secrets.
    const enriched = await Promise.all(installed.map(async (plugin) => {
      const components = await getPluginComponents(plugin.name).catch(() => null);
      const config = await getPluginConfig(plugin.name).catch(() => null);
      const safeConfig = config && typeof config === 'object' ? Object.keys(config) : [];
      return { ...plugin, components, configKeys: safeConfig };
    }));
    return reply({ ok: true, plugins: enriched, personal, workspace, canManageWorkspace: (await isAdmin()), persistent }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'Plugins could not be loaded. Try again.' }, 500);
  }
}

export async function POST(request) {
  const __maint = await maintenanceApiBlock('/api/plugins', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  let raw = '';
  try { raw = await request.text(); } catch { return reply({ ok: false, error: 'The plugin data could not be read.' }, 400); }
  if (raw.length > MAX_BODY) return reply({ ok: false, error: 'That plugin is too large.' }, 413);
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return reply({ ok: false, error: 'The plugin data is not valid JSON.' }, 400); }

  const owners = ownersFor(request);
  const gate = await allowSkillRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);

  const action = String(body?.action || '').trim().toLowerCase();

  try {
    if (action === 'enable' || action === 'disable') {
      const name = String(body?.name || '').trim();
      const scope = body?.scope === 'workspace' ? 'workspace' : 'personal';
      if (scope === 'workspace' && !(await isAdmin())) {
        return reply({ ok: false, error: 'Only the workspace owner can change a workspace plugin.' }, 403, owners.cookie);
      }
      const owner = scope === 'workspace' ? owners.workspace : owners.user;
      const result = action === 'enable'
        ? await enablePlugin(name, { scope, owner })
        : await disablePlugin(name, { scope, owner });
      if (!result.ok) return reply({ ok: false, error: result.error }, result.status || 400, owners.cookie);
      return reply({ ok: true, plugin: result.plugin }, 200, owners.cookie);
    }

    if (action === 'source') {
      // Read a plugin from a link, then show it. The install is a second, separate request.
      const url = String(body?.url || '').trim();
      const scope = body?.scope === 'workspace' ? 'workspace' : 'personal';
      if (scope === 'workspace' && !(await isAdmin())) {
        return reply({ ok: false, error: 'Only the workspace owner can install a workspace plugin.' }, 403, owners.cookie);
      }
      const source = await fetchPluginSource(url);
      if (!source.ok) return reply({ ok: false, error: source.error }, source.status || 400, owners.cookie);
      return reply({
        ok: true,
        source: {
          url: source.url,
          kind: source.kind,
          bytes: source.bytes,
          manifest: manifestToObject(source.manifest),
          counts: source.counts,
          warnings: source.warnings,
        },
      }, 200, owners.cookie);
    }

    if (action === 'config') {
      const name = String(body?.name || '').trim();
      const scope = body?.scope === 'workspace' ? 'workspace' : 'personal';
      if (scope === 'workspace' && !(await isAdmin())) {
        return reply({ ok: false, error: 'Only the workspace owner can change a workspace plugin.' }, 403, owners.cookie);
      }
      const value = (body?.config && typeof body.config === 'object' && !Array.isArray(body.config)) ? body.config : {};
      await setPluginConfig(name, value);
      return reply({ ok: true }, 200, owners.cookie);
    }

    // Default: install.
    const scope = body?.scope === 'workspace' ? 'workspace' : 'personal';
    if (scope === 'workspace' && !(await isAdmin())) {
      return reply({ ok: false, error: 'Only the workspace owner can install a workspace plugin.' }, 403, owners.cookie);
    }
    const owner = scope === 'workspace' ? owners.workspace : owners.user;
    const enabled = body?.enabled;
    const catalogName = String(body?.catalog || body?.marketplace || '').trim();
    const sourceUrl = String(body?.sourceUrl || '').trim();
    let input;
    if (catalogName) {
      // Install from the real directory: the browser sends a name, never the plugin contents.
      // SYNTH reads the plugin's own text files from its public source.
      const read = await marketplaceInstallInput(catalogName, { token: await githubAccessTokenFor(request) });
      if (!read.ok) {
        return reply({ ok: false, error: read.error, needsConnection: Boolean(read.needsConnection) }, read.status || 400, owners.cookie);
      }
      input = { manifest: manifestToObject(read.manifest), components: read.components };
    } else if (sourceUrl) {
      // Install from a link: SYNTH reads the file now, so the browser never sends its contents.
      const source = await fetchPluginSource(sourceUrl);
      if (!source.ok) return reply({ ok: false, error: source.error }, source.status || 400, owners.cookie);
      input = { manifest: manifestToObject(source.manifest), components: source.components, config: body?.config };
    } else {
      input = {
        manifest: body?.manifest !== undefined ? body.manifest : body,
        components: body?.components,
        config: body?.config,
        folderName: body?.folderName,
      };
    }
    if (enabled !== undefined) input.enabled = enabled === true;
    const result = await installPlugin(input, { scope, owner });
    if (!result.ok) return reply({ ok: false, error: result.error, conflict: Boolean(result.conflict) }, result.status || 400, owners.cookie);
    return reply({ ok: true, plugin: result.plugin }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The plugin could not be saved. Try again.' }, 500, owners.cookie);
  }
}

export async function DELETE(request) {
  const __maint = await maintenanceApiBlock('/api/plugins', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  const url = new URL(request.url);
  const name = url.searchParams.get('name') || '';
  const asked = url.searchParams.get('scope') || 'personal';
  const scope = asked === 'workspace' ? 'workspace' : 'personal';
  if (scope === 'workspace' && !(await isAdmin())) {
    return reply({ ok: false, error: 'Only the workspace owner can change a workspace plugin.' }, 403);
  }
  const owners = ownersFor(request);
  const gate = await allowSkillRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);
  const owner = scope === 'workspace' ? owners.workspace : owners.user;
  try {
    const result = await uninstallPlugin(name, { scope, owner });
    if (!result.ok) return reply({ ok: false, error: result.error }, result.status || 400, owners.cookie);
    return reply({ ok: true, uninstalled: result.uninstalled }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The plugin could not be removed. Try again.' }, 500, owners.cookie);
  }
}
