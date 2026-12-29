// One refresh: scan every source, keep the homes that fit, merge repeats, add location facts, and compare with last time.
import * as hicentral from './sources/hicentral.mjs';
import * as appfolio from './sources/appfolio.mjs';
import * as chbo from './sources/chbo.mjs';
import * as zillow from './sources/zillow.mjs';
import { read, write, PUBLIC_COPY } from './store.mjs';
import { markOf } from '../public/js/marks.js';
import { enrich } from './enrich.mjs';
import { rank } from './rank.mjs';
import { ZIPS, areaOf } from './areas.mjs';
import { lookOf, outOf } from './looks.mjs';

export const RULES = { maxRent: 7000, minBeds: 3, minFullBaths: 2, overSqft: 1000 };
export const SOURCES = [hicentral, appfolio, chbo, zillow];
export const status = { running: false, step: '', sources: [], startedAt: null, finishedAt: null, error: null };

// A favorite stays on the site when its ad says one of these. The page points it out instead.
const ASK = ['short lease only', 'no parking'];
// Why a home is left out, or null when it fits. Empty homes fit too: the page adds what furniture would cost a month.
export function misfit(h) {
  if (!ZIPS[h.zip]) return 'elsewhere';
  if (!h.rent || h.rent > RULES.maxRent) return 'rent';
  if (!(h.beds >= RULES.minBeds) || !(h.fullBaths >= RULES.minFullBaths)) return 'size';
  if (h.sqft && h.sqft <= RULES.overSqft) return 'floor area';
  if (h.out) return 'left out by hand';
  if (h.lease.short) return 'short lease only';
  if (h.parking.stalls === 0) return 'no parking';
  return null;
}

const SUFFIX = /\b(street|st|road|rd|drive|dr|avenue|ave|place|pl|lane|ln|boulevard|blvd|way|circle|cir|court|ct|loop|lp|highway|hwy|parkway|pkwy|terrace|ter)\b\.?/g;
const LOOSE_UNIT = new RegExp(`(${SUFFIX.source})\\s+(\\d\\w*)$`); // 46-109 Konohiki St. 3914
export function addressKey(h) {
  if (!h.line1) return null;
  const s = h.line1.toLowerCase().normalize('NFD').replace(/[\u0300-\u036fʻ'‘’`]/g, '');
  const m = s.match(/^(\d+(?:-\d+)?)\s*(?:([a-z])\b)?\s*(.*)$/); // 91-701J, 91-701 J and 91-701 #J are the same home
  if (!m?.[3]) return null;
  const east = /[nsew]/.test(m[2] || ''), number = m[1].replace(/-0+/, '-') + (east ? m[2] : ''), letter = east ? '' : m[2] || ''; // 360E and 360 E are a side of the street, not a unit
  const [street, ...rest] = m[3].replace(LOOSE_UNIT, '$1 #$3').split(/\s*(?:#|\bunit\b|\bapt\b|,|\s-\s)\s*/);
  const unit = rest.map((x) => x.replace(/[^a-z\d]/g, '').replace(/(?<=[a-z])(floor|house)$/, '')).find((x) => /\d|^[a-z]$|^(top|middle|main|upper|lower)$/.test(x)) || letter;
  return { base: `${number} ${street.replace(SUFFIX, '').replace(/[^a-z\d ]/g, '').trim()}|${h.zip}`, unit };
}
export const same = (a, b) => {
  const x = addressKey(a), y = addressKey(b);
  if (!x || !y || x.base !== y.base) return false;
  if (x.unit && y.unit) return x.unit === y.unit || x.unit.endsWith(y.unit) || y.unit.endsWith(x.unit);
  return a.beds === b.beds && Math.abs(a.rent - b.rent) / a.rent < (a.sqft && a.sqft === b.sqft ? 0.1 : 0.05);
};

// Some sites hide the address. Then the same ZIP code, rent, floor area and rooms count as the same home.
const alike = (a, b) => (!a.line1 || !b.line1) && !!a.sqft && ['zip', 'rent', 'sqft', 'beds', 'fullBaths'].every((k) => a[k] === b[k]);
const twins = (a, b) => same(a, b) || alike(a, b);
const twinSites = (a, b) => same(a, b) || (a.source !== b.source && alike(a, b)); // two such homes on one site are two homes

// Adds what the photos show, and lets one site's answer on furniture count for the same home on another site.
export function settle(homes, looks) {
  for (const h of homes) { h.look = lookOf(looks, h); h.out = outOf(looks, h); }
  const right = homes.filter((h) => !['elsewhere', 'rent', 'size', 'floor area'].includes(misfit(h)));
  for (const h of right.filter((x) => x.furnished !== 'yes')) {
    const others = right.filter((o) => o !== h && twinSites(o, h));
    h.look ||= others.find((o) => o.look)?.look || null;
    if (h.furnished === 'unknown') h.furnished = ['no', 'partly'].find((f) => others.some((o) => o.furnished === f)) || 'unknown';
  }
}

// Fills in what one ad leaves out with what another ad for the same home says.
export function fill(h, other) {
  for (const k of ['line1', 'sqft', 'type', 'available', 'listed', 'lat', 'lon', 'description', 'built', 'view', 'look']) if (!h[k] && other[k]) h[k] = other[k];
  if (other.photos.length > h.photos.length) h.photos = other.photos;
  if (h.furnished !== 'yes' && other.furnished === 'yes') { h.furnished = 'yes'; h.furnishedProof = other.furnishedProof; }
  if (h.pets.allowed === null) h.pets = other.pets;
  if (h.parking.stalls === null) h.parking = other.parking;
  if (/^Length not stated/.test(h.lease.note)) h.lease = other.lease;
  h.renovated ||= other.renovated;
}

// Join the same home from several sites into one card that links to each of them. Earlier sources win on details.
export function merge(homes) {
  const out = [];
  for (const h of homes) {
    const link = { name: h.sourceName, source: h.source, id: h.id, url: h.url, rent: h.rent };
    const twin = out.find((o) => twinSites(o, h));
    if (!twin) { out.push({ ...h, links: [link] }); continue; }
    if (!twin.links.some((l) => l.id === link.id)) twin.links.push(link);
    fill(twin, h);
  }
  return out;
}

// Compare with the stored homes. `ok` lists sources that answered, so an outage never marks a home as taken down.
// `closed` lists the homes found by keyword that a site says are off the market. `keepers` are favorites and homes that were passed on.
export function track(fresh, old, ok, now, { closed = new Set(), keepers = new Set() } = {}) {
  const first = !Object.keys(old).length;
  const past = Object.values(old).filter((o) => !o.aside); // `aside` says why a stored home is not shown: it repeats another one, or was left out by hand
  const known = new Map(past.flatMap((o) => o.links.map((l) => [l.id, o])));
  const next = {}, claimed = new Set();
  const claim = (o) => { if (o) claimed.add(o.id); return o; };
  const byLink = new Map(fresh.map((h) => [h, claim(h.links.map((l) => known.get(l.id)).find((o) => o && !claimed.has(o.id)))]));
  for (const h of fresh) {
    // A home listed again under a new number is still the same home, so it keeps its heart, notes or "passed on".
    const was = byLink.get(h) || claim(past.find((o) => !claimed.has(o.id) && twins(o, h)));
    // Keep links, photos and details from a site that could not be checked this time.
    const kept = (was?.links || []).filter((l) => !ok.has(l.source) && !h.links.some((x) => x.id === l.id));
    h.links = [...h.links, ...kept];
    if (kept.length) fill(h, was);
    const history = was?.history?.length ? [...was.history] : [];
    if (history.at(-1)?.rent !== h.rent) history.push({ at: now, rent: h.rent });
    const id = was?.id || h.id;
    next[id] = { ...h, id, history, firstSeen: was?.firstSeen || now, lastSeen: now, isNew: !first && !was, back: !!was?.gone, gone: null,
      drop: was && !was.gone && h.rent < was.rent ? { from: was.rent, at: now } : (was?.drop && h.rent <= was.rent ? was.drop : null) };
  }
  const keep = Date.parse(now) - 120 * 864e5;
  for (const o of Object.values(old)) {
    if (next[o.id]) continue;
    const checked = o.links.every((l) => ok.has(l.source)) && (!o.byHand || o.links.some((l) => closed.has(l.id)));
    const rec = { ...o, isNew: false, gone: checked ? o.gone || now : o.gone, unchecked: !checked };
    if (Date.parse(rec.lastSeen) > keep || keepers.has(o.id)) next[o.id] = rec;
  }
  return next;
}

// Adds the location facts, area and score that every home on the site has.
export async function finish(homes, step) {
  const { warning } = await enrich(homes, { step });
  for (const h of homes) {
    [h.area, h.place] = areaOf(h); h.description &&= h.description.replace(/(\d), (\d{3})(?!\d)/g, '$1,$2'); // HiCentral splits numbers, as in $5, 000
    if (PUBLIC_COPY) h.description = ''; // agents wrote these, so the public site links to them instead of copying them
    h.lowPrice = h.rent < 2500; h.rank = rank(h);
  }
  return warning;
}

export async function refresh() {
  if (status.running) return status;
  Object.assign(status, { running: true, step: 'Asking each site for homes', startedAt: new Date().toISOString(), finishedAt: null, error: null });
  try {
    const [settings, store, picks, saved, looks] = await Promise.all([read('settings', {}), read('listings', { homes: {} }), read('picks', { favorites: [], passed: [] }), PUBLIC_COPY ? {} : read('saved', {}), read('looks', {})]), known = Object.values(store.homes).filter((o) => !o.aside);
    const liked = known.filter((o) => markOf({ picks, saved }, o.id).favorite), isLiked = (h) => liked.some((o) => o.id === h.id || o.links.some((l) => l.id === h.id || h.links?.some((x) => x.id === l.id)) || twins(o, h));
    const pages = { ...store.pages };
    const roomy = (h) => !outOf(looks, h) && !['elsewhere', 'rent', 'size', 'floor area'].includes(misfit(h)), closed = new Set(), key = process.env.FIRECRAWL_API_KEY || settings.firecrawlKey;
    status.sources = SOURCES.map((s) => ({ id: s.meta.id, name: s.meta.name, state: s === zillow && !key ? 'needs-key' : 'reading', notes: [] }));
    const ok = new Set();
    const scans = await Promise.all(SOURCES.map(async (s, i) => {
      const line = status.sources[i];
      if (line.state === 'needs-key') return [];
      try {
        const r = await s.scan({ key, api: process.env.OAHU_ZILLOW_API, note: (n) => line.notes.push(n), roomy, pages, passed: picks.passed, known: known.filter((h) => h.byHand && !h.gone && !picks.passed.includes(h.id)) });
        Object.assign(line, { state: r.partial ? 'partial' : 'done', seen: r.seen, fits: r.homes.filter((h) => !misfit({ ...h, out: outOf(looks, h) })).length });
        (r.ok || [s.meta.id]).forEach((x) => ok.add(x)); r.closed?.forEach((x) => closed.add(x));
        return r.homes;
      } catch (e) { Object.assign(line, { state: 'failed', message: e.message }); return []; }
    }));
    const left = {};
    settle(scans.flat(), looks);
    scans.forEach((list, i) => { if ('fits' in status.sources[i]) status.sources[i].fits = list.filter((h) => !misfit(h)).length; });
    const fits = scans.flat().filter((h) => { const why = misfit(h); if (!why || (ASK.includes(why) && isLiked(h))) return true; left[why] = (left[why] || 0) + 1; return false; });
    if (!status.sources.some((s) => s.state === 'done' || s.state === 'partial')) throw new Error('None of the listing sites answered. Check the internet connection and refresh again.');
    // Every home must be over 1,000 sq ft. One that does not give its floor area stays only if it is already a favorite.
    const unsized = (h) => !h.sqft && !isLiked(h);
    const homes = merge(fits).filter((h) => { if (unsized(h)) left['floor area not stated'] = (left['floor area not stated'] || 0) + 1; return !unsized(h); });
    const warning = await finish(homes, (s) => { status.step = s; });
    status.step = 'Saving';
    const now = new Date().toISOString();
    const tracked = track(homes, store.homes, ok, now, { closed, keepers: new Set([...liked.map((o) => o.id), ...picks.favorites, ...picks.passed]) });
    status.finishedAt = now;
    const list = Object.values(tracked).filter((h) => !h.aside);
    if (PUBLIC_COPY) for (const p of Object.values(pages)) p.description = '';
    await write('listings', { refreshedAt: now, sources: status.sources, left, warning, homes: tracked, pages,
      summary: { shown: list.filter((h) => !h.gone).length, new: list.filter((h) => h.isNew).length, drops: list.filter((h) => h.drop?.at === now).length, gone: list.filter((h) => h.gone === now).length } });
  } catch (e) { status.error = e.message; }
  status.running = false; status.step = '';
  return status;
}
