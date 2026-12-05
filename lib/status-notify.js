// Emails status subscribers when the observed overall state changes. Detection rides along on the
// public status route (which already reads retained routing records) and on the optional cron route,
// so no extra polling service is needed. A short Redis lock doubles as a notification cooldown.
//
// Callers pass a finished aggregateStatus() snapshot. The public route hands it over through Next's
// `after()`, so the response is already sent before any Redis or Resend work starts.
import { getMeta, setMeta, claimTemp } from './db.js';
import { emailConfigured, sendBulk } from './email.js';
import { listSubscribers } from './subscribers.js';
import { statusEmail } from './email-templates.js';

const STATES = new Set(['operational', 'degraded', 'outage']);
const COOLDOWN_SECONDS = 600;
const RECIPIENT_LIMIT = 200;

// Nothing here throws: a failed send must never break the caller.
export async function maybeNotifyStatus(snapshot) {
  if (!emailConfigured()) return { skipped: 'email_not_configured' };
  try {
    const state = snapshot?.overall?.state;
    if (!STATES.has(state)) return { skipped: 'unknown_state' };

    const previousRecord = await getMeta('statusState');
    const previous = STATES.has(previousRecord?.state) ? previousRecord.state : null;
    if (previous !== state) await setMeta('statusState', { state, changedAt: Date.now() });
    if (!previous || previous === state) return { state, previous, changed: false, notified: 0 };

    const subscribers = await listSubscribers({ topic: 'status' });
    if (!subscribers.length) return { state, previous, changed: true, notified: 0 };
    // One instance wins the lock, so concurrent status polls cannot both mail everyone.
    if (!(await claimTemp('status:notify:lock', String(Date.now()), COOLDOWN_SECONDS))) {
      return { state, previous, changed: true, skipped: 'cooldown' };
    }

    const services = (snapshot.services || []).map((service) => ({ label: service.label, state: service.state }));
    const result = await sendBulk({
      recipients: subscribers,
      build: (person) => statusEmail({ state, previous, services, token: person.token }),
      limit: RECIPIENT_LIMIT,
    });
    return { state, previous, changed: true, notified: result.sent, failed: result.failed, error: result.error };
  } catch (error) {
    return { error: String(error?.message || error).slice(0, 200) };
  }
}
