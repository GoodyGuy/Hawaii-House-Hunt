// Shared helpers. Listing and guide text comes from other sites, so everything shown goes through esc() and link().
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAP[c]);
export const link = (url, text, cls = '') => (/^https?:\/\//i.test(url || '') ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"${cls && ` class="${cls}"`}>${text}</a>` : '');
export const repo = $('meta[name=hosted]')?.content || ''; // "owner/name" on the GitHub copy, empty on this PC
export const credit = (p) => (p ? `<p class="credit">Photo: ${link(p.page, esc(p.title))} by ${esc(p.by)}, ${p.licenseUrl ? link(p.licenseUrl, esc(p.license)) : esc(p.license)}</p>` : '');
export const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
export const day = (iso, opts = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString('en-US', opts);
export const when = (iso) => `${day(iso, { month: 'short', day: 'numeric' })} at ${new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;

// Google links. Street View opens at the closest spot Google's cameras reached.
export const streetView = (lat, lon) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`;
export const mapFor = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
export const route = (from, to, mode = 'driving') => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=${mode}`;

const clock = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60}` : ''}`);
const tidy = (m) => (m < 20 ? m : Math.round(m / 5) * 5);
export function span(r) {
  if (!r) return 'Not measured';
  const [a, b] = r.map(tidy);
  return a === b ? clock(a) : b < 60 ? `${a} to ${b} min` : `${clock(a)} to ${clock(b)}`;
}
export function walk(w, none = 'Not known') {
  if (!w) return none;
  if (w.minutes > 60) return `${w.miles.toFixed(1)} miles away`;
  return `${w.about ? 'About ' : ''}${Math.max(1, w.minutes)} min walk`;
}

// Links under any place in a guide: Street View, map and where the fact came from.
export function placeLinks(p) {
  const name = p.name || p.title || '';
  return `<p class="links">${p.lat ? link(streetView(p.lat, p.lon), 'Street View') : ''}${link(mapFor(p.address ? `${name}, ${p.address}` : p.lat ? `${p.lat},${p.lon}` : `${name}, Oahu, Hawaii`), 'Map')}${link(p.source, 'Source')}${p.asOf ? `<span class="soft">${esc(p.asOf)}</span>` : ''}</p>`;
}

export async function api(path, body) {
  if (repo) return (await import('./hosted.js')).hosted(path, body);
  let res;
  try { res = await fetch(`/api/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined); }
  catch { throw new Error('The rental finder is not running. Double-click Start.bat, then try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}
let timer, note;
export function toast(html, stay = 5000) {
  const t = (note ||= $('#toast'));
  ($('dialog[open]') || document.body).append(t); // an open dialog covers the rest of the page, so the message goes inside it
  t.innerHTML = html; t.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), stay);
}
export const remember = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };
export const recall = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches; // the person asked their PC for less motion
