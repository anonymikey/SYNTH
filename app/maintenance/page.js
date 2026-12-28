import { isOwnerSession } from '../../lib/auth.js';
import { loadStoredSetting } from '../../lib/maintenance.js';
import { renderMaintenanceHtml } from '../../lib/maintenance-config.js';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const metadata = { robots: { index: false, follow: false } };

export default async function MaintenancePreviewPage({ searchParams }) {
  const params = await searchParams;
  let owner = false;
  try { owner = await isOwnerSession(); } catch { owner = false; }
  if (params?.preview !== '1' || !owner) notFound();
  const setting = await loadStoredSetting().catch(() => null);
  const html = renderMaintenanceHtml(setting || {}, { preview: true });
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
