// The agreed order: beach on foot, then coffee and shops, then house over condo, then renovated. West side lower.
// A home that needs furniture comes a little lower than the same home with it. The cost itself is in the price, not in the score.
import { WEST } from './areas.mjs';
const fade = (v, full, zero) => (v == null ? 0 : v <= full ? 1 : v >= zero ? 0 : (zero - v) / (zero - full));

export function rank(h) {
  const w = h.walk || {};
  const parts = [];
  const add = (label, points, max) => parts.push({ label, points: Math.round(points), max });
  const b = w.beach?.minutes;
  add('Beach on foot', b == null ? 0 : b <= 15 ? 40 - Math.max(0, b - 5) * 0.8 : 24 * fade(b, 15, 45), 40);
  add('Coffee and groceries on foot', 11 * fade(w.cafe?.minutes, 8, 35) + 11 * fade(w.grocery?.minutes, 10, 40) + 2 * Math.min(1, (w.dining || 0) / 10), 24);
  add('House or townhome', h.type === 'house' ? 14 : h.type === 'townhome' ? 7 : 0, 14);
  add('Renovated', h.renovated ? 8 : 0, 8);
  const m = h.drive?.morning;
  add('Rush-hour drive', 14 * fade(m ? (m[0] + m[1]) / 2 : null, 35, 90), 14);
  if (WEST.has(h.area)) add('West side', -12, 0);
  if (h.furnished !== 'yes') add(h.look === 'full' ? 'Furniture not confirmed' : 'Furniture to arrange', h.look === 'full' ? -2 : h.look === 'some' ? -4 : -6, 0);
  if (h.lowPrice) add('Price looks too low to be real', -40, 0);
  return { score: Math.max(0, parts.reduce((s, p) => s + p.points, 0)), parts };
}
