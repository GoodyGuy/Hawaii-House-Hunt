// Area guides, the office and commute page, and island-wide living information.
import { $, esc, link, cap, span, placeLinks, streetView, mapFor, route, credit } from './util.js';
import { S, mark, visible } from './app.js';
import { card, cardClick, OFFICE } from './homes.js';
import { baseMap, officePin, homePins, placePins, fit } from './map.js';

const ORDER = ['kailua', 'kaneohe', 'kahala-diamond-head', 'hawaii-kai', 'waikiki-kakaako', 'nuuanu-manoa', 'kapolei-ewa', 'north-shore', 'waianae'];
export const banner = (key, alt, h1, text, extra = '') => `<section class="hero low"><img src="${esc(S.data.photos[key]?.src || 'photos/hero.jpg')}" alt="${esc(alt)}"><div class="sign"><h1>${h1}</h1><p>${text}</p>${extra}</div>${credit(S.data.photos[key])}</section>`;
const list = (a) => `<ul class="plain-list">${(a || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const anchors = (slug) => S.data.commute.anchors.filter((a) => a.area === slug);
const homesIn = (slug) => S.data.homes.filter((h) => h.area === slug && visible(h)).sort((a, b) => b.rank.score - a.rank.score);

export function areasPage(main) {
  main.onclick = null;
  main.innerHTML = `${banner('kaneohe', 'Palm trees and mountains along Kāneʻohe Bay', 'Nine parts of Oʻahu to live in', 'Beaches, food, hikes, getting around and what to watch out for in each one.')}
    <div class="page areas">${ORDER.filter((s) => S.data.guides[s]).map((s) => {
      const g = S.data.guides[s], n = homesIn(s).length;
      return `<a class="area" href="#area/${s}"><img src="${esc(S.data.photos[s]?.src || '')}" alt="" loading="lazy"><div><h2>${esc(g.name)}</h2><p>${esc(g.tagline)}</p>
        <dl class="reach">${anchors(s).map((a) => `<div><dt>From ${esc(a.name)}, leaving 7 AM</dt><dd>${span(a.morning)}</dd></div>`).join('')}<div><dt>Homes that fit now</dt><dd>${n || 'None today'}</dd></div></dl></div></a>`;
    }).join('')}</div>`;
}

const rating = (label, value, note) => `<div><dt>${label}</dt><dd><b class="r-${esc(value || 'none')}">${value ? cap(esc(value)) : 'Not confirmed'}</b>${note ? ` ${esc(note)}` : ''}</dd></div>`;
const meta = (...a) => { const t = a.filter(Boolean); return t.length ? `<p class="meta">${t.map(esc).join(', ')}</p>` : ''; };
const place = (p, m, note) => `<li><h4>${esc(p.name)}</h4>${m || ''}${note ? `<p>${esc(note)}</p>` : ''}${placeLinks(p)}</li>`;
const block = (id, h, items, body) => (items?.length ? `<section id="${id}"><h3>${h}</h3>${body}</section>` : '');
const places = (items, fn) => `<ul class="places">${items.map(fn).join('')}</ul>`;

function beach(b) {
  return `<li class="beach"><h4>${esc(b.name)}</h4><p>${esc(b.summary)}</p><dl class="rate">${rating('Swimming', b.swim, b.swimNote)}${rating('Snorkeling', b.snorkel, b.snorkelNote)}${rating('Surfing', b.surf, b.surfNote)}</dl>
    <p class="meta">${b.lifeguard === true ? 'Lifeguards on duty' : b.lifeguard === false ? 'No lifeguard' : 'Lifeguard not confirmed'}${b.facilities?.length ? `. Has ${esc(b.facilities.join(', '))}` : ''}.${b.parking ? ` Parking: ${esc(b.parking)}` : ''}</p>${placeLinks(b)}</li>`;
}
export function areaPage(main, slug) {
  const g = S.data.guides[slug];
  if (!g) { location.hash = 'areas'; return; }
  const homes = homesIn(slug), t = g.transport || {}, nav = [['beaches', 'Beaches'], ['surfSpots', 'Surf'], ['fishing', 'Fishing'], ['hikes', 'Hikes'], ['restaurants', 'Restaurants'], ['coffee', 'Coffee'], ['groceries', 'Groceries'], ['essentials', 'Health and errands']].filter(([k]) => g[k]?.length);
  main.onclick = cardClick;
  main.innerHTML = `${banner(slug, `${g.name}`, esc(g.name), esc(g.tagline))}
    <div class="page guide"><div class="text">
      <p class="intro">${esc(g.summary)}</p>
      <div class="two"><section><h3>Good for</h3>${list(g.bestFor)}</section><section><h3>Watch out for</h3>${list(g.watchOuts)}</section></div>
      <section><h3>Drive to the office</h3><div class="scroll"><table class="times"><thead><tr><th>From</th><th>Leave 7 AM</th><th>Leave 11 AM</th><th>Home at 4:45 PM</th></tr></thead><tbody>${anchors(slug).map((a) => `<tr><th scope="row">${esc(a.name)}</th><td>${span(a.morning)}</td><td>${span(a.midday)}</td><td>${span(a.evening)}</td></tr>`).join('')}</tbody></table></div></section>
      <nav class="jump" aria-label="In this guide">${nav.map(([k, v]) => `<button data-to="${k}">${v}</button>`).join('')}<button data-to="around">Getting around</button><button data-to="hazards">Hazards</button></nav>
      ${block('beaches', 'Beaches', g.beaches, places(g.beaches || [], beach))}
      ${block('surfSpots', 'Surf spots', g.surfSpots, places(g.surfSpots || [], (s) => place(s, meta(cap(s.level), s.season), s.note)))}
      ${block('fishing', 'Fishing', g.fishing, places(g.fishing || [], (s) => place(s, meta(cap(s.kind)), s.note)))}
      ${block('hikes', 'Hikes', g.hikes, places(g.hikes || [], (s) => place(s, meta(cap(s.difficulty), s.miles != null && `${s.miles} miles round trip`, s.gainFt != null && `${s.gainFt.toLocaleString('en-US')} ft climb`, s.permit && !/^none/i.test(s.permit) && `Permit: ${s.permit}`), s.note)))}
      ${block('restaurants', 'Restaurants', g.restaurants, places(g.restaurants || [], (s) => place(s, meta(s.kind, s.price), s.note)))}
      ${block('coffee', 'Coffee', g.coffee, places(g.coffee || [], (s) => place(s, meta(s.price), s.note)))}
      ${block('groceries', 'Groceries', g.groceries, places(g.groceries || [], (s) => place(s, '', s.note)))}
      ${block('essentials', 'Health and errands', g.essentials, places(g.essentials || [], (s) => place(s, meta(cap(s.kind)), s.note)))}
      <section id="around"><h3>Getting around</h3>${[['By car', t.driving], ['Skyline rail', t.skyline], ['By bike', t.bike], ['Street parking', t.parking]].filter(([, v]) => v).map(([k, v]) => `<h4>${k}</h4><p>${esc(v)}</p>`).join('')}${t.bus?.length ? `<h4>By bus</h4><ul class="plain-list">${t.bus.map((b) => `<li><b>${esc(b.route)}</b> ${esc(b.note)} ${link(b.source, 'Source')}</li>`).join('')}</ul>` : ''}</section>
      <section id="hazards"><h3>Hazards to check</h3>${list(g.hazards)}</section>
    </div><aside><div class="map" id="map" aria-label="Map of ${esc(g.name)}"></div><p class="key-line"><i class="pin-dot k-sea"></i> Beach, surf, fishing <i class="pin-dot k-land"></i> Hike <i class="pin-dot k-food"></i> Food, coffee, shops</p></aside></div>
    <section class="page"><h2>${homes.length ? `${homes.length} ${homes.length === 1 ? 'home' : 'homes'} here now` : 'No homes here right now'}</h2><div class="list row">${homes.map((h) => card(h)).join('')}</div></section>`;
  $('.jump', main).onclick = (e) => { const k = e.target.dataset.to; if (k) document.getElementById(k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const map = baseMap($('#map')), sea = [...g.beaches || [], ...g.surfSpots || [], ...g.fishing || []], food = [...g.restaurants || [], ...g.coffee || [], ...g.groceries || [], ...g.essentials || []];
  placePins(map, sea, 'k-sea'); placePins(map, g.hikes || [], 'k-land'); placePins(map, food, 'k-food');
  homePins(map, homes, (id) => { location.hash = `home/${encodeURIComponent(id)}`; }, (h) => mark(h.id).favorite);
  fit(map, [...sea, ...food], 20);
}

export function officePage(main) {
  const i = S.data.guides._island || {}, o = i.officeParking, c = S.data.commute;
  main.onclick = null;
  main.innerHTML = `${banner('nuuanu-manoa', 'View over the Koʻolau mountains from the Nuʻuanu Pali lookout', 'Your office and the drive', '1755 Nuʻuanu Avenue, 2nd floor, Honolulu 96817', `<p class="links">${link(streetView(c.office.lat, c.office.lon), 'Street View')}${link(mapFor(OFFICE), 'Map')}</p>`)}
    <div class="page">${o ? `<section class="two"><div><h2>Is there parking at the office?</h2><p class="intro">${esc(o.answer)}</p><p class="soft">${link(o.source, 'Source')} ${esc(o.asOf || '')}</p></div>
        <div><h3>Ask your employer</h3>${list(o.askEmployer)}<h3>Street parking</h3><p>${esc(o.onStreet)}</p></div></section>
      <section><h2>Garages you can walk from</h2><ul class="places wide">${o.nearbyLots.map((p) => `<li><h4>${esc(p.name)}</h4><p class="meta">${p.walkMinutes} min walk to the office</p><p><b>Monthly:</b> ${esc(p.monthly)}</p><p><b>By the day:</b> ${esc(p.daily)}</p>${placeLinks(p)}</li>`).join('')}</ul></section>
      <section><h2>Buses that stop nearby</h2><ul class="plain-list">${o.busNearby.map((b) => `<li><b>Route ${esc(b.route)}</b> ${esc(b.note)} ${link(b.source, 'Source')}</li>`).join('')}</ul></section>` : ''}
      <section><h2>How long the drive takes</h2><p class="soft">${esc(c.note)} Your 30 to 40 minute target is marked where the whole morning range fits inside it.</p>
        <div class="scroll"><table class="times"><thead><tr><th>From</th><th>Leave 7 AM</th><th>Leave 11 AM</th><th>Head home 4:45 PM</th><th>Miles</th><th></th></tr></thead><tbody>${[...c.anchors].sort((a, b) => a.morning[1] - b.morning[1]).map((a) => `<tr${a.morning[1] <= 40 ? ' class="ok"' : ''}><th scope="row">${S.data.guides[a.area] ? `<a href="#area/${esc(a.area)}">${esc(a.name)}</a>` : esc(a.name)}</th><td>${span(a.morning)}${a.morning[1] <= 40 ? '<br><small>Within your target</small>' : ''}</td><td>${span(a.midday)}</td><td>${span(a.evening)}</td><td>${a.miles}</td><td>${link(route(`${a.lat},${a.lon}`, OFFICE), 'Live traffic')}</td></tr>`).join('')}</tbody></table></div></section></div>`;
}

const PARTS = [['renting', 'Renting in Hawaiʻi'], ['costs', 'What it costs each month'], ['movingChecklist', 'Moving checklist'], ['transport', 'Getting around'], ['ocean', 'Ocean safety'], ['fishing', 'Fishing rules'], ['hiking', 'Hiking'], ['hazards', 'Natural hazards'], ['health', 'Hospitals and care'], ['usefulLinks', 'Useful links']];
export function livingPage(main) {
  const i = S.data.guides._island || {}, parts = PARTS.filter(([k]) => i[k]?.length);
  main.onclick = null;
  main.innerHTML = `${banner('waikiki-kakaako', 'Diamond Head seen from Waikīkī Beach', 'Living on Oʻahu', 'Costs, rules, safety and what to do before you move in April 2027.')}
    <div class="page living"><nav class="jump side" aria-label="On this page">${parts.map(([k, v]) => `<button data-to="${k}">${v}</button>`).join('')}</nav><div>${parts.map(([k, v]) => `<section id="${k}"><h2>${v}</h2>${k === 'usefulLinks' ? `<p class="links wrap">${i[k].map((u) => link(u.url, esc(u.title))).join('')}</p>`
      : `<ul class="places wide">${i[k].map((x) => `<li><h4>${esc(x.title)}</h4>${x.when ? `<p class="meta">${esc(cap(x.when))}</p>` : ''}<p>${esc(x.text)}</p>${x.address || x.lat ? placeLinks(x) : `<p class="links">${link(x.source, 'Source')}<span class="soft">${esc(x.asOf || '')}</span></p>`}</li>`).join('')}</ul>`}</section>`).join('')}</div></div>`;
  $('.jump', main).onclick = (e) => { const k = e.target.dataset.to; if (k) document.getElementById(k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
}
