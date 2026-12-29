// Page state, routing and the refresh button.
import { $, $$, api, toast, esc } from './util.js';
import { homesPage, openHome, compareTray } from './homes.js';
import { areasPage, areaPage, officePage, livingPage } from './guides.js';
import { furniturePage } from './furniture.js';
import { savedPage } from './saved.js';
import { markOf } from './marks.js';

export const S = { data: null, compare: new Set() };
export const homeById = (id) => S.data.homes.find((h) => h.id === id);
export const mark = (id) => markOf(S.data, id);
export const visible = (h) => !h.gone && !mark(h.id).hidden;

export async function saveMark(id, change) {
  const kept = await api('saved', { id, ...change });
  if (Object.keys(kept).length) S.data.saved[id] = kept; else delete S.data.saved[id];
  count();
  return kept;
}
function count() {
  const n = S.data.homes.filter((h) => mark(h.id).favorite).length;
  $('#saved-count').textContent = n || '';
}
export async function reload() { S.data = await api('state'); count(); }

const setTab = (page) => $$('.top nav a').forEach((a) => a.setAttribute('aria-current', a.hash === `#${page}` ? 'page' : 'false'));
let current = '';
export function show(keep) {
  const hash = decodeURIComponent(location.hash.slice(1)) || 'homes', [page, arg] = [hash.split('/')[0], hash.split('/').slice(1).join('/')];
  if (page === 'home') { // a home opens on top of whichever page is showing
    if (!current) { current = 'homes'; setTab('homes'); homesPage($('#main')); }
    openHome(arg); return;
  }
  if ($('#panel').open) $('#panel').close();
  const same = current === hash; current = hash;
  const main = $('#main'), y = scrollY;
  setTab(page === 'area' ? 'areas' : page);
  ({ homes: homesPage, areas: areasPage, area: areaPage, office: officePage, living: livingPage, furniture: furniturePage, saved: savedPage }[page] || homesPage)(main, arg);
  if (keep || same) scrollTo(0, y); else scrollTo(0, 0);
  compareTray();
}
export const goBack = () => { history.replaceState(null, '', `#${current || 'homes'}`); };

export async function runRefresh(draw) {
  let s;
  try { s = await api('refresh', {}); } catch (e) { toast(esc(e.message), 9000); return; }
  while (s.running) { draw(s); await new Promise((r) => setTimeout(r, 600)); try { s = await api('refresh'); } catch (e) { toast(esc(e.message), 9000); return; } }
  if (s.error) { toast(esc(s.error), 9000); draw(null); return; }
  await reload();
  const { new: n, drops, gone } = S.data.summary, say = [n && `${n} new`, drops && `${drops} cheaper`, gone && `${gone} taken down`].filter(Boolean).join(', ');
  show(true);
  toast(say ? `Refreshed. ${say}.` : 'Refreshed. Nothing has changed since last time.');
}

// Not awaited at the top level: print.js imports this file, so waiting for it here would lock both up.
async function start() {
  try {
    await reload();
    if (new URLSearchParams(location.search).has('print')) { await (await import('./print.js')).printPage(); return; }
    addEventListener('hashchange', () => show());
    show();
    if (S.data.running) $('[data-refresh]')?.click();
  } catch (e) { $('#main').innerHTML = `<div class="page"><h1>The page could not load</h1><p>${esc(e.message)}</p></div>`; console.error(e); }
}
start();
