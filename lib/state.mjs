// Everything the page needs, in one object. The PC program sends it, and the GitHub copy is built from it.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, read } from './store.mjs';
import { RULES, status } from './refresh.mjs';
import { lookOf, noteOf } from './looks.mjs';

const GUIDES = path.join(ROOT, 'data', 'guides');
async function guides() {
  const out = {};
  for (const f of await readdir(GUIDES).catch(() => [])) if (f.endsWith('.json')) try { out[f.slice(0, -5)] = JSON.parse(await readFile(path.join(GUIDES, f), 'utf8')); } catch (e) { console.error(`Guide ${f} could not be read: ${e.message}`); }
  return out;
}
export async function state() {
  const [listings, saved, picks, settings, commute, photos, looks, furniture] = await Promise.all([read('listings', { homes: {} }), read('saved', {}), read('picks', { favorites: [], passed: [] }), read('settings', {}), read('commute', null), read('photos', {}), read('looks', {}), read('furniture')]);
  const homes = Object.values(listings.homes).filter((h) => !h.aside).filter((h) => !h.sqft || h.sqft > RULES.overSqft), began = Math.min(...homes.map((h) => Date.parse(h.firstSeen)));
  for (const h of homes) { h.look = lookOf(looks, h) || h.look || null; h.note = noteOf(looks, h); }
  for (const h of homes) h.isNew = !h.gone && Date.parse(h.firstSeen) > began && Date.now() - Date.parse(h.firstSeen) < 7 * 864e5; // new for a week, not only until the next scan
  return { rules: RULES, refreshedAt: listings.refreshedAt || null, sources: listings.sources || [], left: listings.left || {}, warning: listings.warning || null, summary: listings.summary || null,
    homes, saved, picks, commute, photos, furniture, guides: await guides(), hasKey: !!(process.env.FIRECRAWL_API_KEY || settings.firecrawlKey), running: status.running };
}
