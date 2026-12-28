// One refresh: scan every source, keep the homes that fit, merge repeats, add location facts, and compare with last time.
import * as hicentral from './sources/hicentral.mjs';
import * as appfolio from './sources/appfolio.mjs';
import * as chbo from './sources/chbo.mjs';
import * as zillow from './sources/zillow.mjs';
import { read, write, PUBLIC_COPY } from './store.mjs';
import { enrich } from './enrich.mjs';
import { rank } from './rank.mjs';
import { ZIPS, areaOf } from './areas.mjs';

export const RULES = { maxRent: 7000, minBeds: 3, minFullBaths: 2 };
export const SOURCES = [hicentral, appfolio, chbo, zillow];
export const status = { running: false, step: '', sources: [], startedAt: null, finishedAt: null, error: null };

// Why a home is left out, or null when it fits.
export function misfit(h) {
  if (!ZIPS[h.zip]) return 'elsewhere';
  if (!h.rent || h.rent > RULES.maxRent) return 'rent';
  if (!(h.beds >= RULES.minBeds) || !(h.fullBaths >= RULES.minFullBaths)) return 'size';
  if (h.furnished !== 'yes') return h.furnished === 'unknown' ? 'furnishing not stated' : 'not fully furnished';
  if (h.lease.short) return 'short lease only';
  if (h.parking.stalls === 0) return 'no parking';
  return null;
}

const SUFFIX = /\b(street|st|road|rd|drive|dr|avenue|ave|place|pl|lane|ln|boulevard|blvd|way|circle|cir|court|ct|loop|lp|highway|hwy|parkway|pkwy|terrace|ter)\b\.?/g;
export function addressKey(h) {
  if (!h.line1) return null;
  const s = h.line1.toLowerCase().normalize('NFD').replace(/[\u0300-\u036fʻ'‘’`]/g, '');
  const m = s.match(/^(\d+(?:-\d+)?[a-z]?)\s+(.*)$/);
  if (!m) return null;
  let number = m[1], letter = '';
  if (/\d[a-z]$/.test(number)) { letter = number.at(-1); number = number.slice(0, -1); } // 91-701J and 91-701 #J are the same home
  const [street, ...rest] = m[2].split(/\s*(?:#|\bunit\b|\bapt\b|,)\s*/);
  const unit = rest.map((x) => x.replace(/[^a-z\d]/g, '')).find((x) => /\d|^[a-z]$/.test(x)) || letter;
  return { base: `${number} ${street.replace(SUFFIX, '').replace(/[^a-z\d ]/g, '').trim()}|${h.zip}`, unit };
}
const same = (a, b) => {
  const x = addressKey(a), y = addressKey(b);
  if (!x || !y || x.base !== y.base) return false;
  if (x.unit && y.unit) return x.unit === y.unit || x.unit.endsWith(y.unit) || y.unit.endsWith(x.unit);
  return a.beds === b.beds && Math.abs(a.rent - b.rent) / a.rent < 0.05;
};

// Join the same home from several sites into one card that links to each of them. Earlier sources win on details.
export function merge(homes) {
  const out = [];
  for (const h of homes) {
    const link = { name: h.sourceName, source: h.source, id: h.id, url: h.url, rent: h.rent };
    const twin = out.find((o) => same(o, h));
    if (!twin) { out.push({ ...h, links: [link] }); continue; }
    if (!twin.links.some((l) => l.id === link.id)) twin.links.push(link);
    for (const k of ['sqft', 'type', 'available', 'listed', 'lat', 'lon', 'description', 'built', 'view']) if (!twin[k] && h[k]) twin[k] = h[k];
    if (h.photos.length > twin.photos.length) twin.photos = h.photos;
    if (twin.pets.allowed === null) twin.pets = h.pets;
    if (twin.parking.stalls === null) twin.parking = h.parking;
    twin.renovated ||= h.renovated;
  }
  return out;
}

// Compare with the stored homes. `ok` lists sources that answered, so an outage never marks a home as taken down.
export function track(fresh, old, ok, now) {
  const first = !Object.keys(old).length;
  const known = new Map(Object.values(old).flatMap((o) => o.links.map((l) => [l.id, o])));
  const next = {};
  for (const h of fresh) {
    const was = h.links.map((l) => known.get(l.id)).find((o) => o && !next[o.id]);
    // Keep links and photos from a site that could not be checked this time.
    const kept = (was?.links || []).filter((l) => !ok.has(l.source) && !h.links.some((x) => x.id === l.id));
    h.links = [...h.links, ...kept];
    if (kept.length && was.photos.length > h.photos.length) h.photos = was.photos;
    const history = was?.history?.length ? [...was.history] : [];
    if (history.at(-1)?.rent !== h.rent) history.push({ at: now, rent: h.rent });
    const id = was?.id || h.id;
    next[id] = { ...h, id, history, firstSeen: was?.firstSeen || now, lastSeen: now, isNew: !first && !was, back: !!was?.gone, gone: null,
      drop: was && !was.gone && h.rent < was.rent ? { from: was.rent, at: now } : (was?.drop && h.rent <= was.rent ? was.drop : null) };
  }
  const keep = Date.parse(now) - 120 * 864e5;
  for (const o of Object.values(old)) {
    if (next[o.id]) continue;
    const checked = o.links.every((l) => ok.has(l.source));
    const rec = { ...o, isNew: false, gone: checked ? o.gone || now : o.gone, unchecked: !checked };
    if (Date.parse(rec.lastSeen) > keep) next[o.id] = rec;
  }
  return next;
}

export async function refresh() {
  if (status.running) return status;
  Object.assign(status, { running: true, step: 'Asking each site for homes', startedAt: new Date().toISOString(), finishedAt: null, error: null });
  try {
    const settings = await read('settings', {}), key = process.env.FIRECRAWL_API_KEY || settings.firecrawlKey;
    status.sources = SOURCES.map((s) => ({ id: s.meta.id, name: s.meta.name, state: s === zillow && !key ? 'needs-key' : 'reading', notes: [] }));
    const ok = new Set();
    const scans = await Promise.all(SOURCES.map(async (s, i) => {
      const line = status.sources[i];
      if (line.state === 'needs-key') return [];
      try {
        const r = await s.scan({ key, api: process.env.OAHU_ZILLOW_API, note: (n) => line.notes.push(n) });
        Object.assign(line, { state: r.partial ? 'partial' : 'done', seen: r.seen, fits: r.homes.filter((h) => !misfit(h)).length });
        (r.ok || [s.meta.id]).forEach((x) => ok.add(x));
        return r.homes;
      } catch (e) { Object.assign(line, { state: 'failed', message: e.message }); return []; }
    }));
    const left = {};
    const fits = scans.flat().filter((h) => { const why = misfit(h); if (why) left[why] = (left[why] || 0) + 1; return !why; });
    if (!status.sources.some((s) => s.state === 'done' || s.state === 'partial')) throw new Error('None of the listing sites answered. Check the internet connection and refresh again.');
    const homes = merge(fits);
    const { warning } = await enrich(homes, { step: (s) => { status.step = s; } });
    for (const h of homes) { [h.area, h.place] = areaOf(h); h.description &&= h.description.replace(/(\d), (\d{3})(?!\d)/g, '$1,$2'); // HiCentral splits numbers, as in $5, 000
    if (PUBLIC_COPY) h.description = ''; // agents wrote these, so the public site links to them instead of copying them
    h.lowPrice = h.rent < 2500; h.rank = rank(h); }
    status.step = 'Saving';
    const store = await read('listings', { homes: {} });
    const now = new Date().toISOString();
    const tracked = track(homes, store.homes, ok, now);
    status.finishedAt = now;
    const list = Object.values(tracked);
    await write('listings', { refreshedAt: now, sources: status.sources, left, warning, homes: tracked,
      summary: { shown: list.filter((h) => !h.gone).length, new: list.filter((h) => h.isNew).length, drops: list.filter((h) => h.drop?.at === now).length, gone: list.filter((h) => h.gone === now).length } });
  } catch (e) { status.error = e.message; }
  status.running = false; status.step = '';
  return status;
}
