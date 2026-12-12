// "New" badges are saved in this browser only, and they stop showing after a while.
export const NEW_BADGE_WINDOW = 7 * 24 * 60 * 60 * 1000;

function readState(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    return {
      started: Number(saved?.started) || Date.now(),
      seen: Array.isArray(saved?.seen) ? saved.seen : [],
    };
  } catch {
    return { started: Date.now(), seen: [] };
  }
}

// Returns the ids that still deserve a badge, and records the first visit time.
export function freshBadges(key, ids) {
  const state = readState(key);
  try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
  if (Date.now() - state.started >= NEW_BADGE_WINDOW) return [];
  return ids.filter((id) => !state.seen.includes(id));
}

// Hides one badge for this browser from now on.
export function clearBadge(key, id) {
  const state = readState(key);
  if (state.seen.includes(id)) return;
  try { localStorage.setItem(key, JSON.stringify({ started: state.started, seen: [...state.seen, id] })); } catch {}
}
