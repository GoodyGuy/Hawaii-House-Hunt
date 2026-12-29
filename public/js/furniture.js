// The Furniture page, and the furniture costs inside each home's details.
import { $, esc, link, money, day, placeLinks, recall, remember, toast } from './util.js';
import { S } from './app.js';
import { banner } from './guides.js';
import { PLANS, ROOMS, pieces, waresFor, bathsFor } from './cost.js';
import { cost, estimateFor, part, planNow, planKey, planName, setPlan } from './price.js';

const HOW = { rent: 'rented', buy: 'bought', skip: 'left empty' }, SIZES = [3, 4, 5, 6];
const room = (k, beds) => (k === 'others' ? `${beds - 1} other bedrooms` : k === 'delivery' ? 'Delivery and set-up' : ROOMS[k]);
const side = (e, r) => r.how || (e.rows.some((x) => x.how === 'buy') ? 'buy' : 'rent'); // delivery counts with what is bought, if anything is
const share = (e, how) => e.rows.filter((r) => side(e, r) === how).reduce((n, r) => n + r.month, 0);
const range = (e, s = 1) => `${money(part(e.low, s))} to ${money(part(e.high, s))}`;
// One bar: rent on the home, then rented furniture, then bought furniture.
const bar = (parts, most) => `<span class="bars" aria-hidden="true">${parts.filter(([, n]) => n).map(([c, n]) => `<i class="${c}" style="width:${((n / most) * 100).toFixed(1)}%"></i>`).join('')}</span>`;

// Rent, mix or buy, for one home.
function ways(h, s) {
  const now = planKey();
  return `<div class="scroll"><table class="times ways"><thead><tr><th>Way to furnish it</th><th>Furniture</th><th>With the rent</th><th>To pay at the start</th><th></th></tr></thead><tbody>${Object.entries(PLANS).map(([k, p]) => {
    const e = estimateFor(h.beds, p), n = part(e.month, s);
    return `<tr${k === now ? ' class="now"' : ''}><th scope="row"${k === now ? ' tabindex="-1"' : ''}>${p.name}</th><td data-l="Furniture">${money(n)} a month</td><td data-l="With the rent"><b>${money(h.rent + n)}</b></td><td data-l="To pay at the start">${money(Math.round((e.upfront * s) / 10) * 10)}</td><td class="pick">${k === now ? 'In use' : `<button type="button" class="plain" data-plan="${k}">Use this</button>`}</td></tr>`;
  }).join('')}</tbody></table></div>${now === 'own' ? `<p class="soft">The prices now use your own mix from the Furniture page.</p>` : ''}`;
}
export function homeCosts(h) {
  const c = cost(h), e = c.full, more = '<a href="#furniture">See what is counted and who rents it</a>';
  if (!c.share) return `<section class="costs"><details><summary>${c.level === 'stated' ? 'If you had to furnish it yourself' : `If the furniture does not stay, add about ${money(e.month)} a month`}</summary><p>${c.level === 'stated' ? 'It comes furnished, so nothing is added to the rent. Ask if plates, pots, bedding and towels stay too.' : 'Nothing is added yet, because the photos show furnished rooms.'} This is what an empty home with ${h.beds} bedrooms costs to furnish over 2 years.</p>${ways(h, 1)}<p class="soft">Estimates. ${more}</p></details></section>`;
  const dot = (c) => `<i class="swatch ${c}"></i>`, TONE = { rent: 'rented', buy: 'bought' };
  const row = (k, v, cls = '') => `<div${cls && ` class="${cls}"`}><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<section class="costs"><h3>What it costs a month</h3>
    ${bar([['home-rent', h.rent], ['rented', part(share(e, 'rent'), c.share)], ['bought', part(share(e, 'buy'), c.share)]], h.rent + c.add)}
    <dl class="table">${row(`${dot('home-rent')}Rent`, money(h.rent))}${c.share < 1 ? row('Furniture and housewares', `${money(c.add)}, half the cost for an empty home`) : e.rows.filter((r) => r.month).map((r) => row(`${dot(TONE[side(e, r)])}${room(r.key, h.beds)}`, `${money(r.month)}${r.how ? `, ${HOW[r.how]}` : ''}`)).join('')}${row('Total', money(c.total), 'sum')}</dl>
    <p class="soft">An estimate over 2 years, with tax. Real quotes could bring the furniture to anywhere from ${range(e, c.share)} a month. Utilities are extra.</p>
    <h4>Rent the furniture, buy it, or mix</h4>${ways(h, c.share)}<p class="soft">Your choice changes every price on the site. ${more}</p></section>`;
}

const PLAN_NOTE = { rent: 'Nothing to sell when you leave.', mix: 'Rent the living room and main bedroom. Buy the other bedrooms, plates, pots and linens.', buy: 'Budget pieces from shops on Oʻahu.' };
function sums(beds) {
  const f = S.data.furniture, all = Object.fromEntries(Object.keys(PLANS).map((k) => [k, estimateFor(beds, PLANS[k])])), most = all.rent.month, now = planNow(), key = planKey(), mine = estimateFor(beds), at = (e, k) => e.rows.find((r) => r.key === k);
  const pick = (k) => `<select data-room="${k}" data-k="room-${k}" aria-label="${ROOMS[k]}">${[['rent', 'Rent'], ['buy', 'Buy'], ...(k === 'others' ? [['skip', 'Leave empty']] : [])].map(([v, t]) => `<option value="${v}"${now[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<div class="beds" role="group" aria-label="Bedrooms in the home"><span>Bedrooms in the home</span>${SIZES.map((n) => `<button type="button" data-beds="${n}" data-k="beds-${n}" aria-pressed="${n === beds}">${n}</button>`).join('')}</div>
    <p class="intro">For ${beds} bedrooms, renting everything costs about ${money(all.rent.month)} a month. Buying it all here works out at about ${money(all.buy.month)} a month over 2 years. You pay about ${money(all.buy.upfront)} at the start, and after about ${Math.ceil(all.buy.upfront / all.rent.month)} months it has cost less than renting.</p>
    <ul class="plans">${['rent', 'mix', 'buy'].map((k) => { const e = all[k]; return `<li><button type="button" data-plan="${k}" data-k="plan-${k}" aria-pressed="${k === key}"><span class="who"><b>${PLANS[k].name}</b> ${PLAN_NOTE[k]}</span>${bar([['rented', share(e, 'rent')], ['bought', share(e, 'buy')]], most)}<span class="sum"><b>${money(e.month)}</b> a month</span><span class="fine">${range(e)} is possible. About ${money(e.upfront)} at the start${e.back ? `, and about ${money(e.back)} back if you sell it later` : ''}.</span></button></li>`; }).join('')}</ul>
    <p class="key-line"><i class="swatch rented"></i>Rented <i class="swatch bought"></i>Bought, spread over 2 years</p>
    <p class="soft">The plan you pick here sets the furniture part of every price on the site. Now in use: <b>${planName()}</b>.</p>
    <h3 id="rooms">Room by room</h3>
    <div class="scroll"><table class="times rooms"><thead><tr><th>Room</th><th>Rent it</th><th>Buy it</th><th>Buying saves</th><th>Your plan</th></tr></thead><tbody>${Object.keys(ROOMS).map((k) => { const r = at(all.rent, k), b = at(all.buy, k); return `<tr><th scope="row">${room(k, beds)}</th><td data-l="Rent it">${money(r.month)} a month</td><td data-l="Buy it">${money(b.month)} a month<br><small>${money(Math.round(b.once / 10) * 10)} to buy</small></td><td data-l="Buying saves">${money(r.month - b.month)} a month</td><td class="pick">${pick(k)}</td></tr>`; }).join('')}
      <tr class="sum"><th scope="row">Your plan, with delivery</th><td colspan="3">${money(mine.upfront)} at the start</td><td class="pick"><b>${money(mine.month)}</b> a month</td></tr></tbody></table></div>
    <h3 id="sizes">Every size of home</h3>
    <div class="scroll"><table class="times sizes"><thead><tr><th>Bedrooms</th>${['rent', 'mix', 'buy'].map((k) => `<th>${PLANS[k].name}</th>`).join('')}</tr></thead><tbody>${SIZES.map((n) => `<tr><th scope="row">${n}</th>${['rent', 'mix', 'buy'].map((k) => { const e = estimateFor(n, PLANS[k]); return `<td><b>${money(e.month)}</b><span class="per"> a month</span><br><small>${range(e)}</small></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <h2 id="pieces">What the figures would buy</h2><p class="soft">Budget pieces for ${beds} bedrooms, with prices read on ${day(f.checked)}. Several were on sale, so expect some to change.</p>
    <div class="three">${[['living', ROOMS.living], ['main', ROOMS.main], ['others', 'Each other bedroom']].map(([k, t]) => { const l = pieces(f, k, beds); return `<div><h4>${t}</h4>${bill(l)}</div>`; }).join('')}</div>
    <h2 id="wares">Plates, pots, bedding and towels</h2><p class="soft">Everything for ${beds} beds and ${bathsFor(beds)} bathrooms comes to about ${money(waresFor(f, beds).reduce((n, g) => n + g.price, 0))} before tax. It is counted in every estimate above.</p>
    <div class="three four">${waresFor(f, beds).map((g) => `<div><h4>${esc(g.title)}${g.times > 1 ? `, for each of ${g.times} ${g.per === 'bed' ? 'beds' : 'bathrooms'}` : ''}</h4>${bill(g.items)}</div>`).join('')}</div>`;
}
const bill = (items) => `<ul class="bill">${items.map((x) => `<li><span>${x.url ? link(x.url, esc(x.name)) : esc(x.name)}<small>${x.guess ? 'Our guess' : esc(x.at)}</small></span><b>${money(x.price)}</b></li>`).join('')}<li class="sum"><span>Total</span><b>${money(items.reduce((n, x) => n + x.price, 0))}</b></li></ul>`;
const place = (p) => `<li><h4>${esc(p.name)}</h4>${p.tag ? `<p class="meta">${esc(p.tag)}</p>` : ''}<p>${esc(p.text)}</p>${p.phone || p.address ? `<p class="soft">${[p.address, p.phone].filter(Boolean).map(esc).join('<br>')}</p>` : ''}${p.address ? placeLinks(p) : `<p class="links">${link(p.source, 'Website')}<span class="soft">${esc(p.asOf || '')}</span></p>`}</li>`;
const places = (l) => `<ul class="places wide">${l.map(place).join('')}</ul>`;
const JUMP = [['rooms', 'Room by room'], ['sizes', 'Every size of home'], ['pieces', 'What to buy'], ['wares', 'Plates and linens'], ['renting', 'Who rents furniture'], ['shops', 'Shops'], ['how', 'How it is worked out']];

export function furniturePage(main) {
  const f = S.data.furniture, r = f.rent;
  let beds = SIZES.includes(recall('furniture-beds', 3)) ? recall('furniture-beds', 3) : 3;
  main.innerHTML = `${banner('hawaii-kai', 'Hanauma Bay seen from the air', 'Furnish an empty home', 'Rent it, buy it here, or mix the two for a 2-year stay. Plates, pots, bedding and towels are counted.')}
    <div class="page furnish"><nav class="jump" aria-label="On this page">${JUMP.map(([k, v]) => `<button type="button" data-to="${k}">${v}</button>`).join('')}</nav>
      <section id="sums"></section>
      <section><h2 id="renting">Who rents furniture on Oʻahu</h2><p>Few companies do. Ask each one for a 24-month price for your number of bedrooms, what delivery and pick-up cost, whether plates and linens are included, and who pays for wear.</p>${places(f.rentals)}</section>
      <section><h2 id="shops">Shops that deliver on Oʻahu</h2><p>IKEA has no store in Hawaiʻi and does not ship large furniture here, so none of these figures use it.</p>${places(f.stores)}<h3>Whole homes in one order</h3>${places(f.packages)}<h3>Used furniture</h3><p>This is the cheapest way to fill spare bedrooms. It is not in the estimates, because prices change every day.</p>${places(f.used)}</section>
      <section><h2 id="how">How the figures are worked out</h2><ul class="plain-list">
        <li>We found only one company on Oʻahu that publishes rental prices, and only for 1 and 2 bedrooms. Its prices go up by ${money(r.bedroom.high)} for each bedroom, and the high figure keeps going at that rate.</li>
        <li>The low figure uses a mainland rental chain's price sheet from 2022, which adds ${money(r.bedroom.low)} for each bedroom. That chain does not list Hawaiʻi. The estimate is halfway between the two, so treat it as a guide and get a quote.</li>
        <li>Buying uses the shop prices above, spread over ${f.months} months. The high figure is for mid-priced pieces, which we count at twice as much.</li>
        <li>Delivery and ${(f.tax * 100).toFixed(3)}% tax are included.</li>
        <li>We assume you could sell bought furniture for about a fifth of its price. That money is shown but not taken off.</li>
        <li>A home with a few pieces gets half the estimate. “Partly furnished” usually means only appliances, so those homes are counted as empty, and so are homes whose ads do not say. A home that looks furnished in its photos gets nothing added, and its details show what to add if the furniture goes.</li>
        <li>A desk, patio furniture, internet and renters insurance are not counted.</li></ul>
        <p class="links wrap">${f.sources.map((s) => link(s.url, esc(s.title))).join('')}</p></section></div>`;
  const draw = () => { const k = document.activeElement?.dataset?.k; $('#sums').innerHTML = sums(beds); if (k) $(`[data-k="${k}"]`)?.focus(); };
  const use = (p) => { setPlan(p); draw(); toast(`Every price now uses: ${planName()}.`); };
  main.onclick = (e) => {
    const t = e.target.closest('[data-to], [data-beds], [data-plan]')?.dataset;
    if (t?.to) document.getElementById(t.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (t?.beds) { beds = +t.beds; remember('furniture-beds', beds); draw(); }
    else if (t?.plan) use(PLANS[t.plan]);
  };
  $('#sums').onchange = (e) => { const k = e.target.dataset.room; if (k) use({ ...planNow(), [k]: e.target.value }); };
  draw();
}
