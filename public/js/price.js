// Each home's price a month: the rent, plus furniture for whatever the home lacks, using the plan the person chose.
import { money, recall, remember } from './util.js';
import { S } from './app.js';
import { estimate, PLANS, SHARE } from './cost.js';

// How sure it is that the furniture stays. For ads that do not say, someone looked at the photos (data/looks.json).
export function furniture(h) {
  if (h.furnished === 'yes') return { level: 'stated', tag: ['', 'Furnished'], row: h.furnishedProof };
  if (h.furnished === 'no') return { level: 'none', tag: ['bare', 'Unfurnished'], row: 'No, the listing says unfurnished' };
  const partly = h.furnished === 'partly', says = partly ? 'The listing says partly furnished, which can mean only a fridge and stove.' : 'The ad does not say if it comes furnished.', row = partly ? 'Listed as partly furnished' : 'Not stated';
  if (h.look === 'full') return { level: 'seen', tag: ['seen', 'Looks furnished'], row: `${row}. The photos show furnished rooms`, text: `${says} The photos show furnished rooms, but the furniture may belong to the people living there now or be there only for the photos. Ask what stays.` };
  if (h.look === 'empty') return { level: 'none', tag: ['bare', 'Unfurnished'], row: `${row}. It looks like it comes empty` };
  if (h.look === 'some') return { level: 'some', tag: ['ask', 'Some furniture'], row: `${row}. The photos show a few pieces`, text: `${says} It seems to have a few pieces and some empty rooms, so half the furniture estimate is added. Ask what stays.` };
  if (partly) return { level: 'ask', tag: ['ask', 'Partly furnished'], row, text: `${says} The price counts it as empty until you know. Ask what stays.` };
  return { level: 'ask', tag: ['ask', 'Ask if furnished'], row: 'Not stated, ask', text: `${says} ${h.look === 'outside' ? 'It has no photos of the rooms either.' : 'Look through the photos.'} The price counts it as empty until you know.` };
}

const ROOM = { living: ['rent', 'buy'], main: ['rent', 'buy'], others: ['rent', 'buy', 'skip'], wares: ['rent', 'buy'] };
const clean = (p) => Object.fromEntries(Object.entries(ROOM).map(([k, ways]) => [k, ways.includes(p?.[k]) ? p[k] : PLANS.mix[k]]));
const told = () => { try { return JSON.parse(new URLSearchParams(location.search).get('plan')); } catch { return null; } }; // the PDF page is told which plan to use
let plan = clean(told() || recall('furniture-plan', null));
const made = new Map();
export const planNow = () => plan;
export const planKey = () => Object.keys(PLANS).find((k) => Object.keys(ROOM).every((r) => PLANS[k][r] === plan[r])) || 'own';
export const planName = () => PLANS[planKey()]?.name || 'My own mix';
export const ownPlan = () => recall('furniture-own', plan); // the last mix picked room by room
export function setPlan(p) { plan = clean(p); remember('furniture-plan', plan); if (planKey() === 'own') remember('furniture-own', plan); }
export function estimateFor(beds, p = plan) {
  const k = beds + Object.keys(ROOM).map((r) => p[r]).join();
  if (!made.has(k)) made.set(k, estimate(S.data.furniture, beds, p));
  return made.get(k);
}
export const part = (n, share) => Math.round((n * share) / 5) * 5;
export function cost(h, p = plan) {
  const f = furniture(h), share = SHARE[f.level], full = estimateFor(h.beds, p), add = part(full.month, share);
  return { level: f.level, share, full, add, total: h.rent + add };
}
// The line under every price.
export function split(h) {
  const c = cost(h);
  if (c.level === 'stated') return 'Rent, with furniture included';
  if (c.level === 'seen') return `Rent. Furniture looks included, or add ${money(c.full.month)}`;
  return `Rent ${money(h.rent)} + furniture ${money(c.add)}`;
}
