// Adds location facts to each home: coordinates, drive to the office, and walks to the beach, coffee and groceries.
// Every answer is cached by address, so a refresh only looks up homes it has not seen before.
import { getJson, pool } from './http.mjs';
import { read, write } from './store.mjs';
import { metres, onOahu } from './geo.mjs';
import { ZIPS } from './areas.mjs';

const ROUTE = 'https://routing.openstreetmap.de';
const at = (p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocode(h) {
  const street = h.line1.replace(/\s*(#|\bunit\b|\bapt\b|,).*$/i, '').replace(/ \./g, '').trim();
  const q = `${street}, ${h.city || 'Honolulu'}, HI ${h.zip || ''}`;
  try {
    const m = (await getJson(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(q)}`, { timeout: 15000, retry: 0 })).result.addressMatches[0];
    if (m && onOahu(m.coordinates.y, m.coordinates.x)) return [m.coordinates.y, m.coordinates.x];
  } catch { /* try the next service */ }
  await sleep(1100); // Nominatim allows one request a second
  try {
    const [m] = await getJson(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`, { timeout: 15000, retry: 0 });
    if (m && onOahu(+m.lat, +m.lon)) return [+m.lat, +m.lon];
  } catch { /* use the ZIP code centre */ }
  return null;
}

// The few closest candidates in a straight line; the walking router then decides which is really nearest.
const closest = (home, list, n) => list.map((p) => ({ ...p, m: metres(home, p.at) })).sort((a, b) => a.m - b.m).slice(0, n);

function candidates(home, places) {
  return [...closest(home, places.beaches.map((b) => ({ kind: 'beach', name: b.n || (b.near ? `Shoreline by ${b.near}` : 'Unnamed beach'), at: b.p.reduce((x, y) => (metres(home, x) < metres(home, y) ? x : y)) })), 4),
    ...closest(home, places.cafes.map(([name, a, o]) => ({ kind: 'cafe', name, at: [a, o] })), 3),
    ...closest(home, places.groceries.map(([name, a, o]) => ({ kind: 'grocery', name, at: [a, o] })), 3)];
}

// Measures many homes in a few large requests. The free router slows down anyone who sends lots of small ones.
export async function walks(homes, places) {
  const jobs = homes.map((home) => ({ home, spots: candidates(home, places) })).sort((p, q) => p.home[1] - q.home[1]);
  const groups = [];
  for (const job of jobs) {
    let g = groups.at(-1);
    const add = (set) => job.spots.forEach((s) => set.set(at(s.at), s.at));
    if (g) { const next = new Map(g.spots); add(next); if (next.size + g.jobs.length + 1 > 95) g = null; }
    if (!g) groups.push(g = { jobs: [], spots: new Map() });
    g.jobs.push(job); add(g.spots);
  }
  let failed = 0;
  for (const g of groups) {
    const ends = [...g.spots.keys()], n = g.jobs.length;
    try {
      const r = await getJson(`${ROUTE}/routed-foot/table/v1/foot/${[...g.jobs.map((j) => at(j.home)), ...ends].join(';')}?sources=${g.jobs.map((_, i) => i).join(';')}&destinations=${ends.map((_, i) => i + n).join(';')}&annotations=duration,distance`, { timeout: 45000 });
      g.jobs.forEach((j, i) => { j.measured = true; for (const s of j.spots) {
        const k = ends.indexOf(at(s.at)), d = r.distances[i][k];
        // Some resort paths are cut off from the main map, and the router then starts from a far-away street. Skip those answers.
        const jump = r.sources[i].distance + r.destinations[k].distance;
        if (d == null || jump > 200 || d + jump < s.m * 0.95) continue;
        s.metres = Math.round(d + jump); s.minutes = Math.round(r.durations[i][k] / 60 + jump / 80);
      } });
    } catch { failed += n; }
  }
  const found = new Map(jobs.map(({ home, spots, measured }) => {
    for (const s of spots) if (s.metres == null) { s.about = true; s.metres = Math.round(s.m * 1.3); s.minutes = Math.round(s.metres / 80); }
    const best = (kind) => { const s = spots.filter((x) => x.kind === kind).sort((a, b) => a.minutes - b.minutes)[0]; return s && { name: s.name, minutes: s.minutes, miles: +(s.metres / 1609.34).toFixed(2), lat: s.at[0], lon: s.at[1], ...(s.about && { about: true }) }; };
    return [at(home), { measured: !!measured, beach: best('beach'), cafe: best('cafe'), grocery: best('grocery'), dining: places.restaurants.filter((r) => metres(home, r) < 900).length }];
  }));
  return { found, failed };
}

async function freeDrives(points, office) {
  const out = [];
  for (let i = 0; i < points.length; i += 60) {
    const part = points.slice(i, i + 60);
    const r = await getJson(`${ROUTE}/routed-car/table/v1/driving/${[office, ...part].map(at).join(';')}?destinations=0&annotations=duration,distance`, { timeout: 60000 });
    part.forEach((_, j) => out.push({ minutes: Math.round(r.durations[j + 1][0] / 60), miles: +(r.distances[j + 1][0] / 1609.34).toFixed(1) }));
  }
  return out;
}

// Rush hour comes from Google's typical range at the nearest measured spot, scaled by how much longer or shorter this drive is.
export function rushHour(home, commute, free, freeAnchors) {
  const a = commute.anchors.map((x, i) => ({ ...x, i, m: metres(home, [x.lat, x.lon]) })).sort((p, q) => p.m - q.m)[0];
  const base = freeAnchors?.[a.i]?.minutes;
  const k = free && base ? Math.min(1.5, Math.max(0.6, free.minutes / base)) : 1;
  const f = (r) => r && r.map((v) => Math.max(2, Math.round(v * k)));
  return { from: a.name, morning: f(a.morning), midday: f(a.midday), evening: f(a.evening) };
}

export async function enrich(homes, { step = () => {} } = {}) {
  const [cache, places, commute] = await Promise.all([read('cache', { geo: {}, walk: {}, drive: {} }), read('places'), read('commute')]);
  const office = [commute.office.lat, commute.office.lon];

  step('Finding each home on the map');
  await pool(homes, 3, async (h) => {
    h.approx = false;
    if (h.lat && h.lon && onOahu(h.lat, h.lon)) return;
    const key = `${h.line1}|${h.zip}`;
    if (h.line1 && /\d/.test(h.line1)) {
      if (!cache.geo[key]) { const g = await geocode(h); if (g) cache.geo[key] = g; }
      if (cache.geo[key]) { [h.lat, h.lon] = cache.geo[key]; return; }
    }
    const z = ZIPS[h.zip]; h.approx = true; [h.lat, h.lon] = z ? [z[2], z[3]] : [null, null];
  });

  const id = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  step('Working out drives to the office');
  const anchors = commute.anchors.map((a) => [a.lat, a.lon]);
  const need = [...new Map([...anchors, ...homes.filter((h) => h.lat).map((h) => [h.lat, h.lon])].map((p) => [id(p), p])).values()].filter((p) => !cache.drive[id(p)]);
  let warning = null;
  if (need.length) try { (await freeDrives(need, office)).forEach((d, i) => { cache.drive[id(need[i])] = d; }); } catch (e) { warning = `Drive times could not be updated (${e.message})`; }

  step('Measuring walks to beaches, coffee and groceries');
  const placed = homes.filter((h) => h.lat && !h.approx);
  const todo = [...new Map(placed.map((h) => [id([h.lat, h.lon]), [h.lat, h.lon]])).entries()].filter(([k]) => !cache.walk[k]);
  const { found, failed } = await walks(todo.map(([, p]) => p), places);
  if (failed) warning ||= 'The walking map did not answer for some homes, so their walks are estimates until the next refresh';
  for (const h of placed) {
    const k = id([h.lat, h.lon]);
    h.walk = cache.walk[k] || found.get(at([h.lat, h.lon]));
    if (h.walk?.measured) cache.walk[k] = h.walk;
  }
  for (const h of homes) {
    if (!h.lat) continue;
    h.drive = { free: cache.drive[id([h.lat, h.lon])] || null };
    Object.assign(h.drive, rushHour([h.lat, h.lon], commute, h.drive.free, anchors.map((p) => cache.drive[id(p)])));
  }
  await write('cache', cache);
  return { warning };
}
