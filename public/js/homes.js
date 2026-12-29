// The Homes page: filters, cards, map, details panel and side-by-side compare.
import { $, $$, esc, link, money, cap, day, when, span, walk, streetView, mapFor, route, api, toast, remember, recall, repo, credit } from './util.js';
import { token, setToken, setup } from './hosted.js';
import { S, homeById, mark, visible, saveMark, show, goBack, runRefresh, reload } from './app.js';
import { baseMap, endMap, officePin, homePins, goTo, mapButton, fit } from './map.js';
import { furniture, cost, split, planNow, planKey, planName, setPlan, ownPlan } from './price.js';
import { PLANS } from './cost.js';
import { homeCosts } from './furniture.js';

const APRIL = ['2027-03-01', '2027-05-01'], TYPE = { house: 'House', townhome: 'Townhome', condo: 'Condo', apartment: 'Apartment' };
export const OFFICE = '1755 Nuuanu Ave, Honolulu, HI 96817';
// Every filter and its starting value. A number here means the control gives a number.
// `total` is rent plus furniture. `low` is the rent alone.
const START = { q: '', fav: false, area: '', furniture: '', total: 7000, size: 1000, beds: 3, low: 0, baths: 2, type: '', parking: 0, renovated: false, pets: false,
  beach: 0, cafe: 0, grocery: 0, drive: 0, move: '', from: '', long: false, fresh: false, located: false, hidden: false, sort: 'fav' };
const MORE = ['low', 'baths', 'type', 'parking', 'renovated', 'pets', 'beach', 'cafe', 'grocery', 'drive', 'move', 'from', 'long', 'fresh', 'located', 'hidden'];
const F = { ...START, ...recall('filters-3', {}) };
const MOST = 10000, PAGE = 40; // the top of the price slider, and how many cards show at a time
const STAGE = { '': 'Not contacted yet', contacted: 'Contacted', viewing: 'Viewing planned', applied: 'Applied', passed: 'Decided against' };

export const title = (h) => h.line1 || 'Address on request';
export const size = (h) => `${h.beds} bed, ${h.fullBaths}${h.halfBaths ? '.5' : ''} bath, ${h.sqft ? `${h.sqft.toLocaleString('en-US')} sq ft` : 'floor area not stated'}`;
const perFoot = (h) => (h.sqft ? `$${(h.rent / h.sqft).toFixed(2)}` : '');
export const kind = (h) => TYPE[h.type] || 'Type not stated';
export const from = (h) => (h.approx ? `${h.place}, HI ${h.zip}` : h.line1 ? `${h.line1}, ${h.city || ''}, HI ${h.zip}` : `${h.lat},${h.lon}`);
const today = () => new Date().toLocaleDateString('en-CA');
export const moveIn = (h) => (!h.available ? 'Move-in date not stated' : h.available <= today() ? 'Available now' : `Available ${day(h.available)}`);
const inApril = (h) => h.available >= APRIL[0] && h.available <= APRIL[1];
export const parkingText = (h) => (h.parking.stalls == null ? 'Not stated, ask' : `${h.parking.stalls} ${h.parking.stalls === 1 ? 'stall' : 'stalls'}${h.parking.note && h.parking.stalls <= 1 && /not stated|mistake/.test(h.parking.note) ? ' or more' : ''}`);
export const petText = (h) => (h.pets.allowed ? h.pets.note || 'Pets considered' : h.pets.allowed === false ? 'No pets' : 'Not stated, ask');
export const photo = (h, i = 0, cls = '') => (h.photos[i] ? `<img src="${esc(h.photos[i])}" alt="" loading="lazy" referrerpolicy="no-referrer"${cls && ` class="${cls}"`}>` : '<span class="no-photo">No photo on the listing</span>');
const arrow = (n, tab = '') => `<button type="button" class="step ${n < 0 ? 'prev' : 'next'}" data-step="${n}" aria-label="${n < 0 ? 'Previous' : 'Next'} photo"${tab}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${n < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg></button>`;
const arrows = (h, tab) => (h.photos.length > 1 ? arrow(-1, tab) + arrow(1, tab) : '');
const large = (u) => u.replace(/-p_e\.jpg$/, '-uncropped_scaled_within_1536_1152.jpg'); // Zillow lists a small cropped copy, this is the whole photo
export const look = (h) => (h.approx ? link(mapFor(`${h.place}, Oahu, HI ${h.zip}`), 'Map of the area') : link(streetView(h.lat, h.lon), 'Street View'));

const FURNITURE = { stated: ['Ad says furnished', ['stated']], seen: ['Furnished, or looks it', ['stated', 'seen']], some: ['Some furniture', ['some']], none: ['Unfurnished', ['none']], ask: ['Not known, ask', ['ask']] };
export const notes = (h) => { const f = furniture(h); return [f.text, h.note].filter(Boolean).map((x) => `<p class="note">${esc(x)}</p>`).join(''); };

// What else a listing says that does not suit a 2-year stay from April.
export const concerns = (h) => [
  h.lease.short && ['Short stays only', `${h.lease.note}. Ask if they would sign for 2 years before you count on it.`],
  h.parking.stalls === 0 && ['No parking', 'The listing says it has no parking.'],
  h.available > APRIL[1] && [`Free from ${day(h.available, { month: 'short', day: 'numeric' })}`, `It is not available until ${day(h.available)}, so you would need somewhere else from April.`],
].filter(Boolean);
function tags(h) {
  const t = [];
  if (h.gone) t.push(['gone', 'Taken down']);
  if (h.lowPrice) t.push(['warn', 'Very cheap, may not be real']);
  if (h.isNew) t.push(['new', 'New']);
  if (h.back) t.push(['new', 'Back on the market']);
  if (h.drop) t.push(['drop', `Down ${money(h.drop.from - h.rent)}`]);
  if (h.unchecked && !h.gone && Date.now() - new Date(h.lastSeen) > 3 * 864e5) t.push(['', `Last checked ${day(h.lastSeen, { month: 'short', day: 'numeric' })}`]);
  t.push(furniture(h).tag);
  for (const [x] of concerns(h)) t.push(['warn', x]);
  if (inApril(h)) t.push(['fit', 'Fits April']);
  if (!h.sqft) t.push(['', 'Ask for the floor area']);
  if (h.renovated) t.push(['', 'Renovated']);
  if (h.pets.allowed) t.push(['', 'Pet friendly']);
  return t.map(([c, x]) => `<li${c && ` class="tag-${c}"`}>${x}</li>`).join('');
}
const heart = (h) => `<button class="save" data-save="${esc(h.id)}" aria-pressed="${!!mark(h.id).favorite}" aria-label="Favorite: ${esc(title(h))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.2 12.9a5 5 0 0 1 7-7.1l.8.8.8-.8a5 5 0 0 1 7 7.1z"/></svg></button>`;

function reason(h, liked) {
  const w = h.walk, bits = [];
  if (w?.beach?.minutes <= 20) bits.push(`the beach is ${w.beach.about ? 'about ' : ''}${w.beach.minutes} minutes on foot`);
  if (w?.cafe?.minutes <= 15) bits.push(`coffee is ${w.cafe.minutes} minutes away`);
  if (h.type === 'house') bits.push('it is a house');
  if (h.renovated) bits.push('it has been renovated');
  return bits.length ? `${liked ? 'Your best-ranked favorite' : 'Top match'} because ${bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits.at(-1)}` : bits[0]}.` : '';
}

export function card(h, lead) {
  const l = h.links[0];
  return `<article class="home${lead ? ' lead' : ''}${h.gone ? ' is-gone' : ''}" data-id="${esc(h.id)}">
    <div class="frame"><a class="shot" href="#home/${encodeURIComponent(h.id)}" tabindex="-1" aria-hidden="true">${photo(h)}<span class="shots">${h.photos.length} ${h.photos.length === 1 ? 'photo' : 'photos'}</span></a>${arrows(h, ' tabindex="-1"')}</div>
    ${heart(h)}
    <div class="about">
      <ul class="tags">${tags(h)}</ul>
      <div><p class="price">${money(cost(h).total)} <span>a month</span></p><p class="split">${split(h)}</p></div>
      <h3><a href="#home/${encodeURIComponent(h.id)}">${esc(title(h))}</a></h3>
      <p class="facts">${esc(h.place)}<br>${kind(h)}, ${size(h)}${F.sort === 'value' && h.sqft ? `<br>${perFoot(h)} rent per sq ft` : ''}</p>
      ${lead && reason(h) ? `<p class="why">${esc(reason(h, F.sort === 'fav' && mark(h.id).favorite))}</p>` : ''}
      <dl class="reach">
        <div><dt>Beach</dt><dd>${h.approx ? 'Ask for the address' : walk(h.walk?.beach)}</dd></div>
        <div><dt>Coffee</dt><dd>${h.approx ? 'Ask for the address' : walk(h.walk?.cafe)}</dd></div>
        <div><dt>Office, leaving 7 AM</dt><dd>${span(h.drive?.morning)}</dd></div>
      </dl>
      <p class="links">${link(l.url, `See on ${esc(l.name)}`, 'main-link')}${look(h)}<label><input type="checkbox" data-compare="${esc(h.id)}"${S.compare.has(h.id) ? ' checked' : ''}> Compare</label></p>
    </div></article>`;
}

const byRank = (a, b) => b.rank.score - a.rank.score;
const SORT = {
  fav: ['My favorites first', (a, b) => mark(b.id).favorite - mark(a.id).favorite || byRank(a, b)],
  best: ['Best match', byRank],
  beach: ['Closest to a beach', (a, b) => (a.walk?.beach?.minutes ?? 999) - (b.walk?.beach?.minutes ?? 999)],
  drive: ['Shortest rush-hour drive', (a, b) => (a.drive?.morning?.[1] ?? 999) - (b.drive?.morning?.[1] ?? 999)],
  total: ['Lowest total cost', (a, b) => cost(a).total - cost(b).total],
  low: ['Lowest rent', (a, b) => a.rent - b.rent],
  value: ['Lowest rent per sq ft', (a, b) => (a.sqft ? a.rent / a.sqft : 99) - (b.sqft ? b.rent / b.sqft : 99)],
  size: ['Largest', (a, b) => (b.sqft || 0) - (a.sqft || 0)],
  small: ['Smallest', (a, b) => (a.sqft || 1e6) - (b.sqft || 1e6)],
  recent: ['Newest listings', (a, b) => (b.listed || '').localeCompare(a.listed || '')],
};
const areaName = (slug) => S.data.guides[slug]?.name || (slug === 'central' ? 'Central Oʻahu' : cap(slug));
// Typing Kaneohe finds Kāneʻohe, and Hawaii finds Hawaiʻi.
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036fʻ'‘’`]/g, '');
function found(h) {
  const words = plain(F.q).split(/[\s,]+/).filter(Boolean);
  if (!words.length) return true;
  const text = plain([title(h), h.city, h.place, h.zip, areaName(h.area), kind(h), h.view, ...h.links.map((l) => l.name)].join(' '));
  return words.every((w) => text.includes(w));
}
const onFoot = (h, to, most) => !most || (!h.approx && h.walk?.[to]?.minutes <= most);
const MOVE = { april: ['Fits April 2027', inApril], now: ['Available now', (h) => h.available && h.available <= today()], ask: ['Date not stated', (h) => !h.available] };
function matches(h, anyPrice) {
  const m = mark(h.id);
  return !h.gone && (F.hidden || !m.hidden) && (!F.fav || m.favorite) && found(h) && (!F.area || h.area === F.area) && (!F.furniture || FURNITURE[F.furniture][1].includes(furniture(h).level))
    && (anyPrice || cost(h).total <= F.total) && h.rent >= F.low && (F.size <= START.size || h.sqft >= F.size) && h.beds >= F.beds && h.fullBaths + (h.halfBaths ? 0.5 : 0) >= F.baths
    && (!F.type || h.type === F.type) && h.parking.stalls >= F.parking && (!F.renovated || h.renovated) && (!F.pets || h.pets.allowed)
    && onFoot(h, 'beach', F.beach) && onFoot(h, 'cafe', F.cafe) && onFoot(h, 'grocery', F.grocery) && (!F.drive || h.drive?.morning?.[1] <= F.drive)
    && (!F.move || MOVE[F.move][1](h)) && (!F.from || h.links.some((l) => l.name === F.from)) && (!F.long || !h.lease.short) && (!F.fresh || h.isNew) && (!F.located || !h.approx);
}

const LINK_ONLY = [
  ['Redfin', 'https://www.redfin.com/city/34945/HI/Honolulu/furnished-apartments-for-rent'], ['Zumper', 'https://www.zumper.com/apartments-for-rent/urban-honolulu-hi/furnished'],
  ['Apartments.com', 'https://www.apartments.com/houses/honolulu-hi/furnished/'], ['Homes.com', 'https://www.homes.com/honolulu-county-hi/houses-for-rent/3-bedroom/'],
  ['Furnished Finder', 'https://www.furnishedfinder.com/housing/us--hi--honolulu'], ['Hawaii House, Kailua', 'https://www.hawaii.house/real-estate/oahu/kailua/rental/'], ['Hawaii House, Kāneʻohe', 'https://www.hawaii.house/real-estate/oahu/kaneohe/rental/'],
  ['Realtor.com', 'https://www.realtor.com/apartments/Honolulu_HI'], ['Trulia', 'https://www.trulia.com/for_rent/Honolulu,HI/'], ['HotPads', 'https://hotpads.com/honolulu-hi/houses-for-rent'],
  ['ShowMeTheRent', 'https://www.showmetherent.com/listings/HI/Kailua/minbeds:3'], ['Team Real Estate, North Shore', 'https://teamrealestate.propertyware.com/rentals.html'], ['The Haleiwa House', 'https://www.thehaleiwahouse.com/'],
  ['Hawaiʻi Life long-term rentals', 'https://www.hawaiilifelongtermrentals.com/oahu'], ['Happy Vacations Hawaii', 'https://www.happyvacationshawaii.com/'], ['Hawaii Monthly Rental', 'https://www.hawaiimonthlyrental.com/'], ['SabbaticalHomes', 'https://www.sabbaticalhomes.com/'], ['Military By Owner', 'https://www.militarybyowner.com/'],
  ['RentalSource', 'https://www.rentalsource.com/honolulu-hi/'], ['Apartment List', 'https://www.apartmentlist.com/hi/honolulu/c/furnished-apartments-for-rent'], ['Claz', 'https://rentals.claz.org/'], ['PadMapper', 'https://www.padmapper.com/apartments/honolulu-hi'],
  ["Hawaii's Classifieds", 'https://hawaiisclassifieds.com/category/houses/houses-furnished/'], ['UH off-campus housing', 'https://offcampushousing.manoa.hawaii.edu/housing'], ['Tenant Finders Hawaii', 'https://www.tenantfindershawaii.com/property-listings.html'],
  ['Private Homes Hawaii', 'https://www.privatehomeshawaii.com/long-term-rentals/'], ['RPM Honolulu', 'https://www.rpmhonolulu.com/houses-for-rent'], ['Vacation Hawaii Rentals, Kailua', 'https://vacationhawaiirentals.com/type-of-property/kailua/'], ["Pat's Kailua", 'https://patskailua.com/wp/three-bedrooms.php'],
  ['Ko Olina Rentals', 'https://koolinarentals.com/'], ['Koko Resorts, furnished', 'https://kokoresorts.com/furnished-long-term-rentals/'], ['Ola Properties, monthly', 'https://www.olaproperties.com/vacation-rentals/monthly-rentals/'], ['Airbnb monthly stays', 'https://www.airbnb.com/kaneohe-hi/stays/monthly'],
];
const STATE = { reading: 'Reading', done: 'Checked', partial: 'Partly checked', failed: 'Could not be read', 'needs-key': 'Needs your key' };
const sourceRows = (list) => list.map((s) => `<li class="src-${s.state}"><span>${esc(s.name)}</span><b>${s.state === 'done' || s.state === 'partial' ? `${s.fits} ${s.fits === 1 ? 'fits' : 'fit'}, ${s.seen} read` : STATE[s.state]}</b>${s.message ? `<small>${esc(s.message)}</small>` : ''}${s.state === 'partial' ? `<small>${esc(s.notes.join('; '))}</small>` : ''}</li>`).join('');

// On the GitHub copy the key lives in the repository's secrets, never in the page.
const hostedZillow = (d) => `${d.hasKey ? '<p>The Firecrawl key is stored as a secret on GitHub, so Zillow is checked on every refresh. Each refresh uses about 50 credits, plus 5 for each new home it opens, up to 12 at a time.</p>' : `<p>Zillow blocks programs like this one, so it is read through a paid data service called Firecrawl. The Zillow homes here were read once, on December 28, 2026. To keep Zillow up to date, the owner of this site can:</p>
  <ol><li>Sign in at ${link('https://www.firecrawl.dev/app/api-keys', 'firecrawl.dev')} and copy the key.</li><li>Add it on ${link(`https://github.com/${repo}/settings/secrets/actions/new`, 'this GitHub page')}. Name it FIRECRAWL_API_KEY and paste the key as the secret.</li><li>Press Refresh listings.</li></ol>`}${token() ? '<p><button type="button" class="plain" data-untoken>Remove the GitHub token from this browser</button></p>' : ''}`;
function sources(d) {
  const left = Object.entries(d.left).filter(([k]) => k !== 'elsewhere').map(([k, n]) => `${n} ${({ size: 'are too small', rent: 'cost more than $7,000', 'floor area': 'are 1,000 sq ft or smaller', 'floor area not stated': 'do not give their floor area', 'left out by hand': 'were read and left out by hand', 'short lease only': 'are short leases only', 'no parking': 'have no parking' })[k] || k}`);
  return `<section class="sources page" id="sources"><h2>Where these homes come from</h2>
    <div class="two"><div><p>Each refresh reads these sites directly and keeps homes over 1,000 sq ft with 3 or more bedrooms, 2 or more full baths, and rent up to $7,000, furnished or not.${repo ? ' Homes it finds are marked New for a week.' : ''}</p>
      <ul class="src">${sourceRows(d.sources)}</ul>
      ${left.length ? `<p class="soft">Left out last time: ${left.join(', ')}.</p>` : ''}${d.warning ? `<p class="soft">${esc(d.warning)}.</p>` : ''}</div>
    <div><h3>Zillow</h3>${repo ? hostedZillow(d) : d.hasKey ? '<p>Your Firecrawl key is saved on this PC, so Zillow is checked on every refresh. Each refresh uses about 50 credits, plus 5 for each new home it opens, up to 12 at a time.</p>' : `<p>Zillow blocks programs like this one, so it is read through a paid data service called Firecrawl. ${d.homes.some((h) => h.links.some((l) => l.source === 'zillow')) ? 'The Zillow homes here were read once, on December 28, 2026. ' : ''}To keep Zillow up to date:</p>
      <ol><li>Sign in at ${link('https://www.firecrawl.dev/app/api-keys', 'firecrawl.dev')} and copy your key.</li><li>Paste it here. It stays in a file on this PC.</li></ol>`}
      ${repo ? '' : `<form class="key" data-key><label for="fc">Firecrawl key</label><input id="fc" type="password" autocomplete="off" spellcheck="false" placeholder="${d.hasKey ? 'Paste a new key to replace it' : 'fc-'}"><button class="btn">Save key</button>${d.hasKey ? '<button type="button" class="plain" data-forget>Remove key</button>' : ''}</form>`}
      <h3>Sites to check by hand</h3><p>Programs may not read these sites, or cannot. Most links open their Oʻahu rentals. A few open on the front page, so search for Oʻahu there. Some rent by the month only, so ask about a 2-year lease.</p><p class="links wrap">${LINK_ONLY.map(([n, u]) => link(u, n)).join('')}</p></div></div></section>`;
}

const pick = (name, label, options, short) => `<label>${short ? '' : `<span>${label}</span> `}<select name="${name}"${short ? ` aria-label="${label}"` : ''}>${options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
const tick = (name, label) => `<label class="tick"><input type="checkbox" name="${name}"> ${label}</label>`;
const WALKS = [[0, 'Any'], ...[5, 10, 15, 30].map((n) => [n, `Up to ${n} min`])];
let map, pins, all, near, nearPins; // near is the map inside the details panel
const openPin = (id) => { location.hash = `home/${encodeURIComponent(id)}`; };
export function homesPage(main) {
  const d = S.data, live = d.homes.filter(visible), hearts = live.filter(liked).length, fresh = live.filter((h) => h.isNew).length, ready = live.filter((h) => ['stated', 'seen'].includes(furniture(h).level)).length, old = live.filter((h) => h.unchecked && h.source === 'zillow'), areas = [...new Set(live.map((h) => h.area))].sort((a, b) => areaName(a).localeCompare(areaName(b))), sites = [...new Set(live.flatMap((h) => h.links.map((l) => l.name)))].sort();
  main.innerHTML = `<section class="hero"><img src="photos/hero.jpg" alt="Lanikai Beach with the Mokulua islands on the horizon">
      <div class="sign"><h1>${live.length ? `${live.length} homes for rent on Oʻahu` : 'Find a home on Oʻahu'}</h1>
        <p>${hearts ? `${hearts} ${hearts === 1 ? 'is a favorite' : 'are your favorites'}${fresh && fresh < live.length / 2 ? ` and ${fresh} ${fresh === 1 ? 'is' : 'are'} new` : ''}. ` : ''}${live.length ? `${ready} are furnished or look it. The other ${live.length - ready} are not, or do not say, so their prices add an estimate for furniture. ` : ''}${d.refreshedAt ? `Checked ${when(d.refreshedAt)}.` : 'Press Refresh to look for homes.'} Every one links to its real listing.${old.length ? ` ${old.length} from Zillow were last checked on ${day(old.map((h) => h.lastSeen).sort()[0], { month: 'long', day: 'numeric' })}. <a href="#sources" data-jump>Keep Zillow up to date</a>` : ''}</p>
        <div class="act"><button class="btn big" data-refresh>Refresh listings</button><a href="#sources" data-jump>Where they come from</a></div>
        <div id="progress" aria-live="polite"></div></div>${credit(d.photos.hero)}</section>
    <form class="filters" id="filters" aria-label="Filter homes"><div class="bar">
      <input type="search" name="q" placeholder="Street, area or ZIP code" aria-label="Search homes" autocomplete="off">
      <label class="tick only"><input type="checkbox" name="fav"> Favorites only</label>
      <select name="area" aria-label="Area"><option value="">All of Oʻahu</option>${areas.map((a) => `<option value="${esc(a)}">${esc(areaName(a))}</option>`).join('')}</select>
      <select name="furniture" aria-label="Furniture"><option value="">Furnished or not</option>${Object.entries(FURNITURE).map(([k, [v]]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <label class="slide"><output name="totalText"></output><input type="range" name="total" min="3000" max="${MOST}" step="250" aria-label="Highest monthly cost, rent and furniture"></label>
      <label class="slide"><output name="sizeText"></output><input type="range" name="size" min="1000" max="2600" step="100" aria-label="Smallest floor area"></label>
      ${pick('beds', 'Bedrooms', [[3, '3+ bedrooms'], [4, '4+ bedrooms']], true)}
      <details class="more"><summary>More filters <span></span></summary><div>
        <fieldset><legend>The home</legend>${pick('low', 'Rent alone, from', [[0, 'Any'], ...[3000, 4000, 5000, 6000].map((n) => [n, money(n)])])}${pick('baths', 'Bathrooms', [[2, '2 or more'], [2.5, '2.5 or more'], [3, '3 or more']])}${pick('type', 'Type', [['', 'Any'], ...Object.entries(TYPE)])}${pick('parking', 'Parking', [[0, 'Any'], [1, '1 stall or more'], [2, '2 stalls or more']])}
          ${tick('renovated', 'Renovated')}${tick('pets', 'Pet friendly')}</fieldset>
        <fieldset><legend>Getting around</legend>${pick('beach', 'Walk to a beach', WALKS)}${pick('cafe', 'Walk to coffee', WALKS)}${pick('grocery', 'Walk to groceries', WALKS)}${pick('drive', '7 AM drive to work', [[0, 'Any'], ...[30, 40, 50, 60, 75].map((n) => [n, `Up to ${n} min`])])}</fieldset>
        <fieldset><legend>The listing</legend>${pick('move', 'Move-in', [['', 'Any date'], ...Object.entries(MOVE).map(([k, [v]]) => [k, v])])}${pick('from', 'Listed on', [['', 'Any site'], ...sites.map((s) => [s, s])])}
          ${tick('long', 'Leave out short stays')}${tick('fresh', 'New this week')}${tick('located', 'Exact address shown')}${tick('hidden', 'Show homes I passed on')}</fieldset>
        <p class="done"><button type="button" class="btn" data-done></button><button type="button" class="plain" data-clear>Clear all filters</button></p></div></details>
      <button type="button" class="btn quiet to-map" data-map>Show map</button></div></form>
    <div class="browse"><div class="results"><div class="head"><h2 class="count" aria-live="polite"></h2><button type="button" class="plain" data-clear>Clear all filters</button>
      <label class="sort">Sort <select name="sort" form="filters">${Object.entries(SORT).map(([k, [v]]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div>
      <div class="plan-line"><label>Furnish it by <select id="plan">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}">${p.short}</option>`).join('')}<option value="own">my own mix</option></select></label><span>Prices are rent plus furniture. <a href="#furniture">Compare renting and buying</a></span></div>
      <p class="over" id="over"></p><div class="list" id="list"></div><p class="more-homes"><button type="button" class="btn quiet" data-next></button></p></div><div class="map" id="map" aria-label="Map of homes"></div></div>${sources(d)}`;
  const form = $('.filters', main);
  for (const [k, v] of Object.entries(F)) { const el = form.elements[k]; if (el) el.type === 'checkbox' ? (el.checked = v) : (el.value = v); }
  for (const k of ['area', 'from']) if (F[k] && form.elements[k].value !== F[k]) F[k] = form.elements[k].value = ''; // no home there any more
  // The bar wraps on narrower screens, so the map beside the list starts wherever the bar ends.
  new ResizeObserver(([e]) => { if (e.target.isConnected) $('.browse', main).style.setProperty('--below', `${e.target.offsetHeight}px`); }).observe(form);
  endMap(map); map = baseMap($('#map')); officePin(map, d.commute.office); pins = null;
  all = mapButton(map, 'Show all homes', () => { pins.focus(null); all.hidden = true; fit(map, [...shown, d.commute.office]); });
  const change = (e) => {
    const el = e.target; F[el.name] = el.type === 'checkbox' ? el.checked : typeof START[el.name] === 'number' ? +el.value : el.value;
    remember('filters-3', F); limit = PAGE; draw();
  };
  limit = PAGE;
  $('#plan').onchange = (e) => { setPlan(e.target.value === 'own' ? ownPlan() : PLANS[e.target.value]); draw(); toast(`Every price now uses: ${planName()}.`); };
  form.addEventListener('input', change); $('.sort', main).addEventListener('input', change); // Sort sits above the list, outside the form
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('.more', form).open = false; });
  main.onclick = click; main.onsubmit = keyForm;
  $('#list').addEventListener('pointerover', (e) => { const id = e.target.closest('.home')?.dataset.id; if (id !== lit) { pins?.light(lit, false); pins?.light(id, true); lit = id; } });
  draw();
}
let lit, shown = [], limit = PAGE, stale = false; // stale: the plan changed inside the details, so the page behind needs new prices
const liked = (h) => mark(h.id).favorite;
function draw(still) {
  const list = (shown = S.data.homes.filter((h) => matches(h)).sort(SORT[F.sort][1])), form = $('.filters').elements, extra = MORE.filter((k) => F[k] !== START[k]).length, n = `${list.length} ${list.length === 1 ? 'home' : 'homes'}`;
  const over = S.data.homes.filter((h) => matches(h, true)).length - list.length;
  $('#plan').value = planKey();
  $('#over').innerHTML = over ? `${over} more ${over === 1 ? 'home costs' : 'homes cost'} over ${money(F.total)} a month with furniture. <button type="button" class="plain" data-over>Show ${over === 1 ? 'it' : 'them'}</button>` : '';
  form.totalText.textContent = F.total >= MOST ? 'Any price' : `Up to ${money(F.total)}`; form.sizeText.textContent = `${F.size > START.size ? '' : 'Over '}${F.size.toLocaleString('en-US')}${F.size > START.size ? '+' : ''} sq ft`;
  $('.more summary span').textContent = extra ? `(${extra})` : '';
  $('[data-done]').textContent = `Show ${n}`;
  $('.head .count').textContent = `${n}${F.area ? ` in ${areaName(F.area)}` : ''}`;
  $('.head [data-clear]').hidden = Object.keys(START).every((k) => k === 'sort' || F[k] === START[k]);
  const mine = F.sort === 'fav' ? list.filter(liked).length : 0, split = mine && mine < list.length; // favorites come first, under their own heading
  $('#list').innerHTML = list.slice(0, limit).map((h, i) => (split && i === 0 ? '<h3 class="group">My favorites</h3>' : split && i === mine ? '<h3 class="group">More homes to look at</h3>' : '') + card(h, i === 0 && ['fav', 'best'].includes(F.sort))).join('')
    || (S.data.homes.length ? '<div class="empty"><p>No homes match these filters.</p><button class="btn" data-clear>Clear all filters</button></div>' : '<div class="empty"><p>No homes yet. Press Refresh listings to look for some.</p></div>');
  const more = list.length - limit; $('[data-next]').hidden = more <= 0; $('[data-next]').textContent = `Show ${Math.min(PAGE, more)} more ${more === 1 ? 'home' : 'homes'}`;
  pins?.clear(); pins = homePins(map, list, openPin, liked);
  if (still) { if (!all.hidden) pins.focus(still); return; } // the map stays on the home that was just open
  all.hidden = true; fit(map, [...list, S.data.commute.office]);
}

async function click(e) {
  const t = e.target.closest('button, a, input'), more = $('.more'); if (more?.open && !e.target.closest('.more')) more.open = false;
  if (!t) return;
  if (t.matches('[data-done]')) { more.open = false; $('.browse').scrollIntoView(); }
  else if (t.matches('[data-refresh]') && repo && !token()) setup(() => t.click());
  else if (t.matches('[data-untoken]')) { setToken(''); show(true); toast('Token removed. Refresh will ask for a new one.'); }
  else if (t.matches('[data-refresh]')) {
    t.disabled = true; t.textContent = 'Refreshing';
    await runRefresh((s) => { const p = $('#progress'); if (p) p.innerHTML = s ? `<p>${esc(s.step)}</p><ul class="src">${sourceRows(s.sources)}</ul>` : ''; });
    const b = $('[data-refresh]'); if (b) { b.disabled = false; b.textContent = 'Refresh listings'; }
  } else if (t.matches('[data-clear]')) { Object.assign(F, START, { sort: F.sort }); remember('filters-3', F); show(true); }
  else if (t.matches('[data-over]')) { F.total = $('.filters').elements.total.value = MOST; remember('filters-3', F); draw(); }
  else if (t.matches('[data-next]')) { const first = limit; limit += PAGE; draw(true); $$('#list .home h3 a')[first]?.focus({ preventScroll: true }); }
  else if (t.matches('[data-map]')) { const on = $('.browse').classList.toggle('show-map'); t.textContent = on ? 'Show list' : 'Show map'; if (on) { map.invalidateSize({ animate: false }); if (all.hidden) fit(map, [...shown, S.data.commute.office]); } }
  else if (t.matches('[data-jump]')) { e.preventDefault(); $('#sources').scrollIntoView({ behavior: 'smooth' }); }
  else if (t.matches('[data-forget]')) { await api('settings', { firecrawlKey: '' }); await reload(); show(true); toast('Key removed.'); }
  else cardClick(e);
}
async function keyForm(e) {
  if (!e.target.matches('[data-key]')) return;
  e.preventDefault();
  try { await api('settings', { firecrawlKey: $('#fc').value }); await reload(); show(true); toast('Key saved. Press Refresh listings to include Zillow.'); } catch (err) { toast(esc(err.message), 7000); }
}
// Save and compare work the same on every page that shows cards.
export async function cardClick(e) {
  const s = e.target.closest('[data-save]'), c = e.target.closest('[data-compare]'), p = e.target.closest('[data-step]');
  if (p) {
    const box = p.closest('.home'), { photos } = homeById(box.dataset.id), n = photos.length, i = ((+box.dataset.at || 0) + +p.dataset.step + n) % n;
    box.dataset.at = i; $('.shot img', box).src = photos[i]; $('.shots', box).textContent = `${i + 1} of ${n}`;
    const ahead = new Image(); ahead.referrerPolicy = 'no-referrer'; ahead.src = photos[(i + +p.dataset.step + n) % n];
  } else if (s) {
    const id = s.dataset.save, on = s.getAttribute('aria-pressed') !== 'true';
    try { await saveMark(id, { favorite: on }); $$(`[data-save="${CSS.escape(id)}"]`).forEach((b) => b.setAttribute('aria-pressed', on)); toast(on ? 'Added to your favorites.' : 'Removed from your favorites.'); } catch (err) { toast(esc(err.message)); }
  } else if (c) {
    if (c.checked && S.compare.size >= 4) { c.checked = false; toast('Compare up to 4 homes at a time.'); return; }
    S.compare[c.checked ? 'add' : 'delete'](c.dataset.compare); compareTray();
    $$(`[data-compare="${CSS.escape(c.dataset.compare)}"]`).forEach((b) => { b.checked = c.checked; });
  }
}

const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
const spot = (label, p, h) => (p ? `<li><b>${label}</b> <span>${esc(p.name)}, ${walk(p).replace(/^A/, 'a')}</span><span class="links">${link(streetView(p.lat, p.lon), 'Street View')}${link(route(from(h), `${p.lat},${p.lon}`, 'walking'), 'Walking route')}</span></li>` : '');

function gallery(h) {
  const n = h.photos.length, l = h.links[0];
  if (!n) return `<div class="gallery">${photo(h)}</div>`;
  return `<section class="gallery" aria-label="Photos"><div class="slides" tabindex="0">${h.photos.map((u, i) => `<img src="${esc(large(u))}" data-small="${esc(u)}" alt="Photo ${i + 1} of ${n}"${i > 1 ? ' loading="lazy"' : ''} referrerpolicy="no-referrer">`).join('')}</div>${arrows(h)}
    <p class="shots" aria-live="polite">${n > 1 ? `1 of ${n}` : `1 photo here. ${link(l.url, `See the rest on ${esc(l.name)}`)}`}</p><button type="button" class="btn quiet" data-full>Full screen</button></section>`;
}
// One photo fills the frame. Arrows, the arrow keys and swiping all move through them.
function runGallery(box) {
  const g = $('.gallery', box), s = $('.slides', g), n = s?.children.length || 0;
  let at = 0, wait;
  // Instant, so quick clicks never interrupt each other. The next two photos load ahead.
  const place = () => { s.scrollTo({ left: at * s.clientWidth, behavior: 'instant' }); for (const k of [1, 2]) s.children[(at + k) % n].loading = 'eager'; }, label = () => { if (n > 1) $('.shots', g).textContent = `${at + 1} of ${n}`; };
  s?.addEventListener('error', (e) => { const i = e.target; if (i.dataset.small !== i.getAttribute('src')) i.src = i.dataset.small; }, true);
  s?.addEventListener('scroll', () => { clearTimeout(wait); wait = setTimeout(() => { at = Math.round(s.scrollLeft / s.clientWidth) || 0; label(); }, 150); });
  if (s) new ResizeObserver(place).observe(s);
  return {
    step: (by) => { if (n < 2) return; at = (at + by + n) % n; place(); label(); },
    full: (on = !g.classList.contains('full')) => { g.classList.toggle('full', on); $('[data-full]', g).textContent = on ? 'Exit full screen' : 'Full screen'; },
    get isFull() { return g.classList.contains('full'); },
  };
}
// The map beside the details starts where the last map was and flies to this home. The main map waits there too.
function locate(h, box, start) {
  const list = shown.some((x) => x.id === h.id) ? shown : [...shown, h], el = $('.where .map', box);
  if (!h.lat) { $('.where', box).hidden = true; return; }
  near = baseMap(el, start?.at, start?.zoom); officePin(near, S.data.commute.office);
  nearPins = homePins(near, list, openPin, liked, h.id); const at = nearPins.focus(h.id);
  goTo(near, at, h.approx);
  let wide = false;
  mapButton(near, 'Show all homes', (b) => { wide = !wide; b.textContent = wide ? 'Back to this home' : 'Show all homes'; if (wide) fit(near, [...list, S.data.commute.office]); else goTo(near, at, h.approx); });
  const here = map?.getContainer().isConnected && pins?.focus(h.id);
  if (here) { goTo(map, here, h.approx, true); all.hidden = false; }
}

export function openHome(id) {
  const h = homeById(id), box = $('#panel');
  if (!h) { toast('That home is no longer in the list.'); goBack(); return; }
  const last = [box.open && near, map].find((x) => x && x.getContainer().offsetWidth), start = last && { at: last.getCenter(), zoom: last.getZoom() };
  endMap(near); near = null;
  const m = mark(id), extra = S.data.guides._island?.costs?.find((c) => /add to the rent/i.test(c.title)), guide = S.data.guides[h.area];
  box.innerHTML = `<div class="panel-top"><button class="btn quiet" data-close>Close</button><div>${heart(h)}<label class="tick"><input type="checkbox" data-compare="${esc(h.id)}"${S.compare.has(h.id) ? ' checked' : ''}> Compare</label></div></div>
    ${gallery(h)}
    <div class="detail first"><ul class="tags">${tags(h)}</ul>
      <h2>${esc(title(h))}</h2><p class="facts">${esc(h.place)}, HI ${esc(h.zip)}</p>
      <p class="price">${money(cost(h).total)} <span>a month</span></p><p class="split">${split(h)}</p><p>${kind(h)}, ${size(h)}</p>${h.rentNote ? `<p class="soft">${esc(h.rentNote)}. Ask what a 2-year lease costs.</p>` : ''}
      ${notes(h)}${concerns(h).map(([, x]) => `<p class="alert">${esc(x)}</p>`).join('')}${h.lowPrice ? '<p class="alert">This rent is far below others like it. Do not send money until you or someone you trust has seen the home and met the owner or agent.</p>' : ''}
      ${h.gone ? `<p class="alert">This listing was taken down around ${day(h.gone)}.</p>` : h.unchecked && Date.now() - new Date(h.lastSeen) > 3 * 864e5 ? `<p class="soft">Not checked again since ${day(h.lastSeen)}, because its site was not read in the last refresh.</p>` : ''}
      <p class="cta">${h.links.map((l, i) => link(l.url, `${i ? 'Also on' : 'See the listing on'} ${esc(l.name)}${h.links.length > 1 && l.rent !== h.rent ? ` (${money(l.rent)})` : ''}`, i ? 'btn quiet' : 'btn')).join('')}${h.approx ? '' : link(streetView(h.lat, h.lon), 'Look around in Street View', 'btn quiet')}</p>
      ${h.approx ? `<p class="soft">The listing hides the exact address, so Street View and walking times are not possible yet. ${look(h)}</p>` : ''}</div>
      <div class="where"><div class="map" aria-label="Map of this home"></div>${h.approx ? `<p>The listing hides the address. This is only the middle of ZIP code ${esc(h.zip)}.</p>` : ''}</div>
      <div class="detail rest">${homeCosts(h)}
      <h3>Getting to the office</h3><dl class="table">
        ${row('Leave home at 7 AM', span(h.drive?.morning))}${row('Leave home at 11 AM', span(h.drive?.midday))}${row('Leave the office at 4:45 PM', span(h.drive?.evening))}${row('With no traffic', h.drive?.free && `${h.drive.free.minutes} min, ${h.drive.free.miles} miles`)}</dl>
      <p class="soft">Estimated from Google's typical traffic for ${esc(h.drive?.from || 'the area')}. ${link(route(from(h), OFFICE), 'Check live traffic')} ${link(route(from(h), OFFICE, 'transit'), 'Check the bus')}</p>
      ${h.walk ? `<h3>On foot</h3><ul class="spots">${spot('Beach', h.walk.beach, h)}${spot('Coffee', h.walk.cafe, h)}${spot('Groceries', h.walk.grocery, h)}</ul><p class="soft">${h.walk.dining} ${h.walk.dining === 1 ? 'restaurant' : 'restaurants'} within about a 10 minute walk. Check that a beach has a public path before you rely on it.</p>` : ''}
      <h3>The details</h3><dl class="table">${row('Furnished', esc(furniture(h).row))}${row('Lease', esc(h.lease.note))}${row('Move-in', moveIn(h))}${row('Parking', parkingText(h))}${row('Pets', esc(petText(h)))}${row('Rent per sq ft', perFoot(h))}${row('Built', h.built && `${h.built}${h.remodeled ? `, remodeled ${h.remodeled}` : ''}`)}${row('View', esc(h.view || ''))}${row('Deposit', h.deposit && money(h.deposit))}${row('Listed', h.listed && day(h.listed))}${row('Rent history', h.history.length > 1 && h.history.map((x) => `${money(x.rent)} on ${day(x.at)}`).join(', '))}</dl>
      ${extra ? `<p class="soft">Utilities are extra. ${esc(extra.text.split('. ')[0])}. <a href="#living">See the monthly costs</a></p>` : ''}
      ${h.description ? `<h3>What the listing says</h3><p class="desc">${esc(h.description)}</p>` : `<p class="soft">${h.brief ? 'Only the summary on Zillow has been read. Open the listing to check the lease, parking, pets and furniture.' : 'Open the listing to read its full description.'}</p>`}
      <h3>Why it ranks here</h3><ul class="points">${h.rank.parts.map((p) => `<li><span>${esc(p.label)}</span><b>${p.max ? `${p.points} of ${p.max}` : p.points}</b></li>`).join('')}<li class="sum"><span>Total</span><b>${h.rank.score}</b></li></ul>
      <h3>Your notes</h3><form class="mine"><label>Where things stand <select name="stage">${Object.entries(STAGE).map(([k, v]) => `<option value="${k}"${(m.stage || '') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Notes <textarea name="notes" rows="4" placeholder="Who you spoke to, questions to ask">${esc(m.notes || '')}</textarea></label><button type="button" class="plain" data-hide>${m.hidden ? 'Put this home back in the list' : 'Pass on this home'}</button></form>
      ${guide ? `<p><a class="btn quiet" href="#area/${esc(h.area)}">Read the ${esc(guide.name)} guide</a></p>` : ''}</div>`;
  if (!box.open) box.showModal();
  box.scrollTop = 0;
  const pics = runGallery(box);
  locate(h, box, start);
  box.onkeydown = (e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by && !e.target.closest('input, textarea, select, .map')) { e.preventDefault(); pics.step(by); } };
  box.oncancel = (e) => { if (pics.isFull) { e.preventDefault(); pics.full(false); } };
  box.onclick = async (e) => {
    if (e.target === box || e.target.closest('[data-close]')) box.close();
    else if (e.target.closest('.gallery [data-step]')) pics.step(+e.target.closest('[data-step]').dataset.step);
    else if (e.target.closest('[data-full], .slides img')) pics.full();
    else if (e.target.closest('[data-plan]')) {
      setPlan(PLANS[e.target.closest('[data-plan]').dataset.plan]); stale = true; nearPins?.redraw();
      $('.first .price', box).innerHTML = `${money(cost(h).total)} <span>a month</span>`; $('.first .split', box).textContent = split(h);
      const was = $('.costs details', box)?.open; $('.costs', box).outerHTML = homeCosts(h); if (was) $('.costs details', box).open = true;
      $('.costs .now th', box).focus(); toast(`Every price now uses: ${planName()}.`);
    } else if (e.target.closest('[data-hide]')) { try { await saveMark(id, { hidden: !m.hidden }); goBack(); box.close(); show(true); toast(m.hidden ? 'Back in the list.' : 'Passed on. To see it again, turn on “Show homes I passed on” under More filters.'); } catch (err) { toast(esc(err.message)); } }
    else cardClick(e);
  };
  box.onclose = () => { if (box.open) return; endMap(near); near = null; if (location.hash.startsWith('#home/')) goBack(); if (stale) { stale = false; if ($('#over')) draw(id); else show(true); } };
  let wait;
  $('.mine', box).addEventListener('input', (e) => { clearTimeout(wait); const c = { [e.target.name]: e.target.value }; wait = setTimeout(() => saveMark(id, c).then(() => toast('Notes saved.', 1500), (err) => toast(esc(err.message))), 500); });
}

export function compareTray() {
  const t = $('#tray'), list = [...S.compare].map(homeById).filter(Boolean);
  t.hidden = !list.length;
  t.innerHTML = `<div>${list.map((h) => `<span class="mini">${photo(h)}<button data-drop="${esc(h.id)}" aria-label="Remove ${esc(title(h))}">Remove</button></span>`).join('')}</div><button class="btn" data-go${list.length < 2 ? ' disabled' : ''}>${list.length < 2 ? 'Pick one more to compare' : `Compare ${list.length} homes`}</button>`;
  t.onclick = (e) => {
    const x = e.target.closest('[data-drop]')?.dataset.drop;
    if (x) { S.compare.delete(x); $$(`[data-compare="${CSS.escape(x)}"]`).forEach((b) => { b.checked = false; }); compareTray(); }
    if (e.target.closest('[data-go]')) openCompare(list);
  };
}
function openCompare(list) {
  const box = $('#compare'), low = Math.min(...list.map((h) => cost(h).total)), r = (label, fn) => `<tr><th scope="row">${label}</th>${list.map((h) => `<td>${fn(h)}</td>`).join('')}</tr>`;
  box.innerHTML = `<div class="panel-top"><h2>Compare homes</h2><div><button class="btn quiet" data-pdf>Save as PDF</button><button class="btn quiet" data-close>Close</button></div></div>
    <div class="scroll"><table><thead><tr><td></td>${list.map((h) => `<th scope="col"><a href="#home/${encodeURIComponent(h.id)}">${photo(h)}${esc(title(h))}</a></th>`).join('')}</tr></thead><tbody>
    ${r('Each month', (h) => `<b>${money(cost(h).total)}</b>${cost(h).total === low ? '<br>Lowest' : ''}`)}${r('Rent', (h) => money(h.rent))}${r('Furniture', (h) => { const c = cost(h); return c.add ? `${money(c.add)}<br>${planName()}` : c.level === 'seen' ? `Looks included, or add ${money(c.full.month)}` : 'Included'; })}${r('Area', (h) => esc(h.place))}${r('Home', (h) => `${kind(h)}<br>${size(h)}`)}${r('Furnished', (h) => esc(furniture(h).row))}${r('Rent per sq ft', (h) => perFoot(h) || 'Not stated')}${r('Beach', (h) => (h.approx ? 'Address hidden' : `${walk(h.walk?.beach)}<br>${esc(h.walk?.beach?.name || '')}`))}${r('Coffee', (h) => (h.approx ? 'Address hidden' : walk(h.walk?.cafe)))}${r('Groceries', (h) => (h.approx ? 'Address hidden' : walk(h.walk?.grocery)))}
    ${r('To the office, 7 AM', (h) => span(h.drive?.morning))}${r('Home again, 4:45 PM', (h) => span(h.drive?.evening))}${r('Renovated', (h) => (h.renovated ? 'Yes' : 'Not stated'))}${r('Parking', parkingText)}${r('Pets', (h) => esc(petText(h)))}${r('Lease', (h) => esc(h.lease.note))}${r('Move-in', moveIn)}${r('Look', (h) => `${link(h.links[0].url, esc(h.links[0].name))}<br>${look(h)}`)}</tbody></table></div>`;
  box.showModal();
  box.onclick = (e) => { if (e.target === box || e.target.closest('[data-close], a[href^="#home"]')) box.close(); else if (e.target.closest('[data-pdf]')) makePdf(list.map((h) => h.id), true, e.target); };
}
export async function makePdf(ids, notes, button) {
  if (repo) { // the browser makes the PDF itself on the GitHub copy
    const tab = window.open(`?${new URLSearchParams({ print: '1', notes: notes ? '1' : '0', ids: JSON.stringify(ids), plan: JSON.stringify(planNow()) })}`);
    toast(tab ? 'In the print window, choose Save as PDF.' : 'The browser blocked the new tab. Allow pop-ups for this site, then try again.', 9000);
    return;
  }
  const was = button.textContent; button.disabled = true; button.textContent = 'Making the PDF';
  try {
    const f = await api('pdf', { ids, notes, plan: planNow() });
    toast(`Saved ${esc(f.name)}. <a href="${esc(f.url)}" target="_blank">Open it</a> <button class="plain" data-folder>Show in folder</button>`, 20000);
    $('[data-folder]').onclick = () => api('open-folder', {});
  } catch (e) { toast(esc(e.message), 9000); }
  button.disabled = false; button.textContent = was;
}
export { STAGE };
