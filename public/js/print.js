// The page that becomes the PDF: a summary table, then one home per sheet.
import { esc, link, money, day, span, walk, streetView, repo } from './util.js';
import { S, homeById, mark } from './app.js';
import { title, size, kind, moveIn, parkingText, petText, concerns, notes as asks, STAGE } from './homes.js';
import { furniture, cost, split, planName } from './price.js';

export async function printPage() {
  const q = new URLSearchParams(location.search), notes = q.get('notes') === '1', homes = JSON.parse(q.get('ids') || '[]').map(homeById).filter(Boolean);
  document.documentElement.classList.add('print');
  document.body.innerHTML = `<main class="sheet-wrap"><section class="cover"><img src="photos/hero.jpg" alt=""><h1>Homes on Oʻahu</h1><p>${homes.length} ${homes.length === 1 ? 'rental' : 'rentals'}. Listings checked ${day(S.data.refreshedAt)}. Drive times go to 1755 Nuʻuanu Avenue, Honolulu.${homes.some((h) => cost(h).add) ? ` Prices are rent plus an estimate for furniture where a home needs it (${planName().toLowerCase()}, over 2 years).` : ''}</p>
      <table class="times"><thead><tr><th>Home</th><th>A month</th><th>Size</th><th>Beach</th><th>Office, 7 AM</th></tr></thead><tbody>${homes.map((h) => `<tr><th scope="row">${esc(title(h))}<br><small>${esc(h.place)}</small></th><td><b>${money(cost(h).total)}</b><br><small>${cost(h).add ? `${money(h.rent)} rent, ${money(cost(h).add)} furniture` : cost(h).level === 'seen' ? 'Looks furnished' : 'Furnished'}</small></td><td>${size(h)}</td><td>${h.approx ? 'Address hidden' : walk(h.walk?.beach)}</td><td>${span(h.drive?.morning)}</td></tr>`).join('')}</tbody></table></section>
    ${homes.map((h) => { const m = mark(h.id), row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : ''); return `<section class="sheet"><div class="shots-${Math.min(4, Math.max(1, h.photos.length))}">${h.photos.slice(0, 4).map((p) => `<img src="${esc(p)}" alt="" referrerpolicy="no-referrer">`).join('')}</div>
      <div class="head"><div><h2>${esc(title(h))}</h2><p>${esc(h.place)}, HI ${esc(h.zip)}</p></div><div><p class="price">${money(cost(h).total)} <span>a month</span></p><p class="split">${split(h)}</p></div></div>
      <p>${kind(h)}, ${size(h)}${h.renovated ? ', renovated' : ''}</p>${h.gone ? `<p class="alert">Taken down around ${day(h.gone)}.</p>` : ''}
      ${asks(h)}${concerns(h).map(([, x]) => `<p class="alert">${esc(x)}</p>`).join('')}
      <dl class="table">${row('Furnished', esc(furniture(h).row))}${row('Beach', h.approx ? 'Address hidden' : `${walk(h.walk?.beach)}, ${esc(h.walk?.beach?.name || '')}`)}${h.approx ? '' : row('Coffee', walk(h.walk?.cafe))}${h.approx ? '' : row('Groceries', walk(h.walk?.grocery))}${row('To the office, 7 AM', span(h.drive?.morning))}${row('Home, 4:45 PM', span(h.drive?.evening))}${row('Move-in', moveIn(h))}${row('Lease', esc(h.lease.note))}${row('Parking', parkingText(h))}${row('Pets', esc(petText(h)))}</dl>
      <p class="links">${h.links.map((l) => link(l.url, `See the listing on ${esc(l.name)}`)).join('')}${h.approx ? '' : link(streetView(h.lat, h.lon), 'Open in Street View')}</p>
      ${notes && (m.notes || m.stage) ? `<div class="note"><b>${STAGE[m.stage || '']}</b><br>${esc(m.notes || '')}</div>` : ''}
      ${h.description ? `<p class="desc">${esc(h.description.slice(0, 900))}${h.description.length > 900 ? '...' : ''}</p>` : ''}</section>`; }).join('')}</main>`;
  document.title = 'Homes on Oʻahu';
  await Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
  if (repo) print();
}
