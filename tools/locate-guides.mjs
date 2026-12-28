// Gives every place in the area guides a map position, so each one can open in Street View.
// Run with: node tools/locate-guides.mjs   (only looks up places that have an address and no position yet)
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { getJson, pool } from '../lib/http.mjs';
import { onOahu } from '../lib/geo.mjs';
const DIR = new URL('../data/guides/', import.meta.url), only = process.argv.slice(2);
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ʻʼ‘’'`]/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let queue = Promise.resolve();
const nominatim = (q) => (queue = queue.then(async () => { await sleep(1100); return getJson(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&viewbox=-158.35,21.75,-157.6,21.2&bounded=1&q=${encodeURIComponent(q)}`, { timeout: 12000, retry: 0 }).catch(() => []); }));
async function find(x) {
  const street = plain(x.address).replace(/,?\s*(#|\b(unit|ste|suite|bldg|building|space|apt|lot|no)\b\.?)\s*[\w-]*/gi, '').replace(/\s+,/g, ',').trim();
  try { const m = (await getJson(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(street)}`, { timeout: 12000, retry: 0 })).result.addressMatches[0]; if (m && onOahu(m.coordinates.y, m.coordinates.x)) return [m.coordinates.y, m.coordinates.x, 'address']; } catch { /* next */ }
  for (const q of [street, `${plain(x.name || x.title)}, Oahu`]) { const [m] = await nominatim(q); if (m && onOahu(+m.lat, +m.lon)) return [+m.lat, +m.lon, q === street ? 'address' : 'name']; }
  return null;
}
for (const f of (await readdir(DIR)).filter((f) => f.endsWith('.json') && (!only.length || only.includes(f.slice(0, -5))))) {
  const url = new URL(f, DIR), g = JSON.parse(await readFile(url, 'utf8')), todo = [];
  (function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (typeof o.address === 'string' && /\d/.test(o.address) && !o.lat) todo.push(o); Object.values(o).forEach(walk); } })(g);
  const missing = [];
  await pool(todo, 4, async (x) => { const p = await find(x); if (p) { [x.lat, x.lon] = [+p[0].toFixed(6), +p[1].toFixed(6)]; if (p[2] === 'name') x.placedBy = 'name'; } else missing.push(x.name || x.title); });
  await writeFile(url, JSON.stringify(g, null, 1));
  console.log(`${f}: ${todo.length - missing.length} of ${todo.length} placed${missing.length ? `, not found: ${missing.join('; ')}` : ''}`);
}
