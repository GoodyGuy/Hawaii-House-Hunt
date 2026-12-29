// HiCentral: the Honolulu Board of REALTORS rental listings. Every page states pets, stalls and full baths, and nearly every one states furnished.
import { getText, pool } from '../http.mjs';
import { lines, num, isoDate, lease, renovated, furnished } from '../text.mjs';
export const meta = { id: 'hicentral', name: 'HiCentral (Honolulu REALTORS)', site: 'https://propertysearch.hicentral.com/HBR/ForRent/' };
const BASE = meta.site;
const results = (region, page = '') => `${BASE}?/Results/Neighborhood//${page}/295//128////////1/${region}////7/////3/2/////////////////`;

export async function scan({ note }) {
  const regions = Array.from({ length: 12 }, (_, i) => i + 1);
  const ids = new Set();
  await pool(regions, 4, async (r) => {
    const first = await getText(results(r));
    const total = num(first.replace(/<[^>]+>/g, '').match(/Showing[\s\S]{0,30}?of\s+(\d+)/)?.[1]) ?? 0;
    const pages = [first];
    for (let p = 2; p <= Math.ceil(total / 20); p++) pages.push(await getText(results(r, p)));
    for (const h of pages) for (const m of h.matchAll(/class="P-Active">\s*<a[^>]*href="\?\/(\d{9})"/g)) ids.add(m[1]);
  });
  note(`${ids.size} rentals found, reading each one`);
  const homes = await pool([...ids], 4, async (id) => { try { return parse(id, await getText(`${BASE}?/${id}`)); } catch { return null; } });
  if (ids.size && !homes.some(Boolean)) throw new Error('listing pages could not be read');
  return { homes: homes.filter(Boolean), seen: ids.size };
}

// The record has its own furnished field. Where that is blank or negotiable, the description decides.
const FURNISHED = { Full: 'yes', None: 'no', Partial: 'partly' };
const PROOF = { yes: 'REALTORS record says fully furnished', partly: 'REALTORS record says partly furnished' };

export function parse(id, html) {
  const L = lines(html);
  const start = Math.max(0, L.indexOf('Rental Type') - 12);
  const at = (label) => { const i = L.indexOf(label, start); const v = i < 0 ? null : L[i + 1]; return v && v !== '--' ? v : null; };
  const between = (a, b) => { const i = L.indexOf(a, start), j = L.indexOf(b, i); return i < 0 || j < 0 ? '' : L.slice(i + 1, j).join('\n'); };
  const status = L.indexOf('Status', start);
  const [line1, cityLine] = [L[status - 2], L[status - 1]];
  const text = between('REMARKS:', 'View Map');
  const style = at('Building Style:') || '';
  const [, city, zip] = (cityLine || '').match(/^(.*?),? HI (\d{5})/) || [];
  const remodeled = num(at('Year Remodeled:'));
  const typed = num(at('Parking Stalls:')), stalls = typed > 10 ? 1 : typed; // 21 is a typing mistake, so only count on one
  const kind = at('Rental Type') || '';
  const terms = at('Terms Accepted:') || '';
  const photos = [...new Set([...html.matchAll(/s3\.amazonaws\.com\/photos\.re\.parallel21\.com\/\d+\/\d+_\d+\.jpg/g)].map((m) => 'https://' + m[0]))];
  const petText = (text.match(/[^.!\n]*\b(pets?|dogs?|cats?)\b[^.!\n]*/i) || [''])[0].trim().slice(0, 140);
  return {
    id: `hicentral:${id}`, source: meta.id, sourceName: 'HiCentral', url: `${BASE}?/${id}`,
    line1: line1?.replace(/\s+/g, ' '), city, zip,
    rent: num(at('Price')), beds: num(at('Bedrooms:')), fullBaths: num(at('Full Baths:')), halfBaths: num(at('Half Baths:')) || 0,
    sqft: num(at('Living (sf):')), lotSqft: num(at('Land Area (sf):')),
    type: /town/i.test(style) ? 'townhome' : /condo|high|low|walk/i.test(style) || /Building:/.test(html) && !/detach|single/i.test(style) ? 'condo' : /detach|single|duplex|cpr/i.test(style) ? 'house' : null,
    furnished: FURNISHED[at('Furnished:')] || furnished(text), furnishedProof: PROOF[FURNISHED[at('Furnished:')]] || 'Description says furnished',
    pets: { allowed: /^y/i.test(at('Pets Allowed?') || '') ? true : /^n/i.test(at('Pets Allowed?') || '') ? false : null, note: petText },
    parking: { stalls, note: typed > 10 ? `The listing says ${typed}, which looks like a mistake` : at('Parking Features:') || '' },
    lease: /short|vacation/i.test(kind) && !/year/i.test(terms) ? { months: null, short: true, note: [kind, terms].filter(Boolean).join(', ') } : /2 ?year/i.test(terms) ? { months: 24, short: false, note: `Terms: ${terms}` } : terms ? { ...lease(terms), note: `Terms: ${terms}${/month/i.test(terms) && !/year/i.test(terms) ? ', ask about 2 years' : ''}` } : lease(text),
    available: isoDate(at('Available Date')), listed: isoDate(at('List Date:')),
    built: num(at('Year Built:')), remodeled, renovated: remodeled >= 2017 || renovated(text),
    view: at('View:'), frontage: at('Frontage:'), deposit: num(at('Deposit Amount:')),
    description: text, photos, neighborhood: at('Neighborhood:'),
  };
}
