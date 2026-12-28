// What counts as a favorite or a home that was passed on. The PC program and the GitHub copy share these rules.
export const STAGES = ['', 'contacted', 'viewing', 'applied', 'passed'];

// The list starts from data/picks.json. Anything changed on this device wins over it.
export function markOf({ picks, saved }, id) {
  const mine = saved[id] || {};
  return { favorite: picks.favorites.includes(id), hidden: picks.passed.includes(id) && !mine.favorite, ...mine };
}

// Records one change in `saved`. An entry that says nothing beyond the starting list is dropped.
export function applyMark(picks, saved, { id, ...change }) {
  const now = { ...saved[id] }, start = markOf({ picks, saved: {} }, id);
  for (const k of ['favorite', 'hidden']) if (k in change) now[k] = !!change[k];
  if ('notes' in change) now.notes = String(change.notes).slice(0, 5000);
  if ('stage' in change) now.stage = STAGES.includes(change.stage) ? change.stage : '';
  now.updated = new Date().toISOString();
  if (now.notes || now.stage || ['favorite', 'hidden'].some((k) => k in now && now[k] !== start[k])) saved[id] = now; else delete saved[id];
  return saved[id] || {};
}
