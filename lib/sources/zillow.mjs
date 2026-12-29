// Zillow, read through Firecrawl's Zillow data provider with the user's own key. 5 credits a page, usually about 8 pages, and 5 for each new home it opens.
import { get } from '../http.mjs';
import { furnished, pets, parking, lease, longStay, renovated, homeType, tidy } from '../text.mjs';
export const meta = { id: 'zillow', name: 'Zillow (through Firecrawl)', site: 'https://www.zillow.com/honolulu-county-hi/rentals/' };
const TYPES = { house: 'house', townhome: 'townhome', condo: 'condo', apartment: 'apartment' };

// Two searches: homes Zillow tags as furnished, then every home that fits. The first says which ones come with furniture.
// `known` holds homes added by hand. One that is missing from both lists is opened on its own once every two weeks, at 5 credits.
// The search leaves out the lease, parking and pets, and counts a half bath as a full one, so each home's own page is opened once. `pages` keeps what those pages said.
export async function scan({ key, api = 'https://api.firecrawl.dev/v2/scrape', note, known = [], pages = {}, roomy = () => true, passed = [] }) {
  const ask = async (capability, options) => {
    let res;
    try {
      res = await get(api, { method: 'POST', timeout: 60000, retry: 0, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ alexandria: { provider: 'zillow-com', capability, options } }) });
    } catch (e) {
      throw new Error(e.status === 401 || e.status === 403 ? 'Firecrawl did not accept the key. Copy it again from firecrawl.dev and paste it into the Firecrawl key box.' : e.status === 402 ? 'Your Firecrawl account is out of credits.' : e.message);
    }
    const call = [(await res.json()).data?.alexandria].flat()[0];
    if (!call || call.error) throw new Error(call?.error?.message || 'Firecrawl returned no Zillow data');
    return call.data;
  };
  const page = (more, cursor) => ask('properties/rental_search', { location: 'Honolulu County, HI', beds_min: 3, baths_min: 2, max_rent: 7000, sort: 'newest', ...more, ...(cursor && { cursor }) });
  const list = async (more, most) => {
    const first = await page(more), records = [...first.records];
    let next = first.next_cursor;
    for (let i = 1; next && i < most; i++) { const p = await page(more, next); records.push(...p.records); next = p.next_cursor; }
    if (next) note(`${records.length} of ${first.total} read`);
    return { records: records.filter((r) => !r.is_building && !r.flags?.relaxed), seen: records.length, whole: !next }; // relaxed ones are near misses
  };
  const tagged = await list({ furnished: true }, 4), every = await list({}, 10), homes = [], closed = [];
  for (const [l, furnished] of [[tagged, true], [every, false]]) for (const r of l.records) { const h = toHome(r, furnished); if (!homes.some((x) => x.id === h.id)) homes.push(h); }
  const unread = homes.filter((h) => roomy(h) && !passed.includes(h.id) && pages[h.id]?.rent !== h.rent);
  if (unread.length > MOST) note(`${unread.length - MOST} new homes will be read in full next time`);
  for (const h of unread.slice(0, MOST)) {
    try { const r = (await ask('properties/rental', { zpid: h.id.slice(7) })).records[0]; if (r) pages[h.id] = { ...details(r), rent: h.rent }; } catch (e) { note(`${h.line1 || h.id}: ${e.message}`); }
  }
  for (const h of homes) if (pages[h.id]) addDetails(h, pages[h.id]);
  for (const h of known.filter((o) => !homes.some((x) => x.id === o.id) && Date.now() - Date.parse(o.lastSeen) > 13.5 * 864e5)) {
    try { const r = (await ask('properties/rental', { zpid: h.id.slice(7) })).records[0]; if (r?.status === 'FOR_RENT') homes.push(fromPage(r)); else if (r) closed.push(h.id); } catch (e) { note(`${h.line1}: ${e.message}`); }
  }
  const whole = tagged.whole && every.whole; // when the list was cut short, a home missing from it may still be for rent
  return { homes, seen: every.seen, closed, ...(!whole && { partial: true, ok: [] }) };
}

const MOST = 12; // pages opened in one scan, so a busy week never uses many credits
const FACTS = ['rent', 'furnished', 'furnishedProof', 'rentNote', 'pets', 'parking', 'lease', 'renovated', 'description', 'built', 'view', 'deposit', 'fullBaths', 'halfBaths', 'sqft', 'type', 'available'];
export function details(r) { const page = fromPage(r); return Object.fromEntries(FACTS.map((k) => [k, page[k]])); }
export function addDetails(h, page) {
  for (const k of FACTS) if (['rent', 'sqft', 'type', 'available'].includes(k) ? !h[k] : page[k] !== undefined) h[k] = page[k];
  h.brief = false;
  return h;
}

const photos = (r) => (r.photo_urls || []).filter((u) => !/maps\.googleapis\.com/.test(u)); // Zillow shows a street view when a home has no photos

// Zillow has its own answers for the lease and the furniture. They count when the description does not say.
function leaseOf(text, term = '') {
  const said = lease(text), [, n, unit] = String(term).match(/^(\d+) (month|year)/i) || [];
  if (!n || !/not stated|^Long-term/.test(said.note)) return said;
  if (/year/i.test(unit)) return lease(`${n} year lease`);
  return { ...said, note: +n === 1 ? 'Zillow says month to month, ask about 2 years' : `Zillow says ${n} months, ask about 2 years` };
}

// A home read from its own Zillow page, which has the full description.
export function fromPage(r) {
  const p = r.property_facts || {}, text = r.description || '', extras = [p.parkingFeatures].flat().filter(Boolean).join(', '), none = r.pets?.some((x) => /^no /i.test(x));
  let line1 = /undisclosed/i.test(r.address.line1) ? null : tidy(r.address.line1);
  const unit = text.match(/Unit: ?#(\d+)-(\w+)/); // the address leaves the unit out, but the text gives it as #1031-B
  if (unit && line1 && !/#|\bapt\b|\bunit\b/i.test(line1) && line1.split(' ')[0].endsWith(unit[1])) line1 += ` #${unit[2]}`;
  const says = furnished(text), tagged = p.furnished === true && (says === 'unknown' || /\bfully furnished\b/i.test(text));
  const split = text.match(/\b(\d) full baths?\s*(?:\+|and|&|,)\s*(?:1|one|a) half/i); // some owners enter 2.5 baths as 3
  const said = parking(`${text}\n${extras}`), stalls = said.stalls === null && /off street/i.test(extras) && !/street parking/i.test(text) ? { stalls: 1, note: 'Off-street parking, number not stated' } : said;
  const told = +(text.match(/\b(\d) full[\s-]bath/i)?.[1] || 0), full = told === r.baths && told > (p.bathroomsFull ?? told); // the ad's own count wins
  const half = full ? 0 : split ? 1 : p.bathroomsHalf ?? (r.baths % 1 ? 1 : 0), when = r.available_from || (p.availabilityDate && new Date(p.availabilityDate).toISOString());
  return {
    id: `zillow:${r.zpid}`, source: meta.id, sourceName: 'Zillow', url: r.url, line1, city: r.address.city, zip: r.address.zip, lat: r.lat, lon: r.lon,
    rent: r.rent, rentNote: longStay(text), beds: r.beds, fullBaths: +split?.[1] || (full ? told : p.bathroomsFull ?? Math.floor(r.baths || 0)), halfBaths: half ? 1 : 0, sqft: r.sqft, type: homeType(text, /#|\bapt\b/i.test(line1 || '')) || TYPES[r.home_type] || null,
    furnished: tagged ? 'yes' : says, furnishedProof: says === 'yes' ? 'Description says furnished' : says === 'partly' ? (tagged ? 'Offered fully furnished, ask what stays' : 'Partly, ask what stays') : 'Zillow lists it as furnished', pets: none ? { allowed: false, note: '' } : r.pets?.length ? { allowed: true, note: r.pets.join(', ') } : pets(text),
    parking: stalls, lease: leaseOf(text, p.leaseTerm), available: when?.slice(0, 10) || null, listed: r.listed_at?.slice(0, 10) || null, renovated: renovated(text), description: text,
    built: r.year_built || null, view: [p.view].flat().filter(Boolean).join(', '), deposit: r.deposit || null, photos: photos(r), byHand: true,
  };
}

// A home read from the search list only. `brief` marks that its own page has not been opened.
export function toHome(r, tagged) {
  const hidden = r.flags?.is_undisclosed_address;
  return {
    id: `zillow:${r.zpid || r.provider_listing_id}`, source: meta.id, sourceName: 'Zillow', url: r.url,
    line1: hidden ? null : r.address?.line1, city: r.address?.city, zip: r.address?.zip, lat: r.lat, lon: r.lon,
    rent: r.rent ?? r.rent_min, beds: r.beds, fullBaths: Math.floor(r.baths || 0), halfBaths: r.baths % 1 ? 1 : 0, sqft: r.sqft,
    type: TYPES[r.home_type] || null, brief: true, furnished: tagged ? 'yes' : 'unknown', furnishedProof: tagged ? "Matches Zillow's furnished filter" : '',
    pets: { allowed: r.pets?.length ? true : null, note: r.pets?.length ? r.pets.join(', ').replace(/_/g, ' ') : '' }, parking: { stalls: null, note: '' },
    lease: { months: null, short: false, note: 'Length not stated, ask about 2 years' }, available: r.available_from?.slice(0, 10) || null,
    listed: r.listed_at?.slice(0, 10) || (r.days_on_zillow != null ? new Date(Date.now() - r.days_on_zillow * 864e5).toISOString().slice(0, 10) : null),
    renovated: false, description: '', photos: photos(r),
  };
}
