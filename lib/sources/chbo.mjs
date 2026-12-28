// Corporate Housing by Owner: furnished homes rented directly by their owners. Every page states furnished, stay length and pets.
import { getText, pool } from '../http.mjs';
import { lines, num, parking, renovated, isoDate, decode } from '../text.mjs';
export const meta = { id: 'chbo', name: 'Corporate Housing by Owner', site: 'https://www.corporatehousingbyowner.com/search/United-States--Hawaii--Honolulu/' };

export async function scan() {
  const ids = [...new Set([...(await getText(meta.site)).matchAll(/\/properties\/(\d+)\//g)].map((m) => m[1]))];
  const homes = await pool(ids, 2, async (id) => parse(id, await getText(`https://www.corporatehousingbyowner.com/properties/${id}/`)));
  return { homes, seen: ids.length };
}

export function parse(id, html) {
  const L = lines(html), start = L.indexOf('Property Highlights');
  const at = (k) => { const i = L.indexOf(k, start); return i < 0 ? null : L[i + 1]; };
  let ld = {};
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) try {
    const o = JSON.parse(m[1]); const x = [o, ...(o['@graph'] || [])].find((y) => y.geo?.latitude); if (x) ld = x;
  } catch { /* skip blocks that are not valid JSON */ }
  const text = decode(ld.description || '') || L.slice(Math.max(0, start - 60), start).join('\n');
  const baths = num(at('Bathrooms')) || 0, stay = at('Minimum Stay') || '', pet = at('Pets') || '';
  const kind = at('Property Type') || '', a = ld.address || {};
  return {
    id: `chbo:${id}`, source: meta.id, sourceName: 'Corporate Housing by Owner', url: `https://www.corporatehousingbyowner.com/properties/${id}/`,
    line1: /^\d/.test(a.streetAddress || '') ? a.streetAddress : null, city: a.addressLocality || null, zip: (a.postalCode || html.match(/\b96[78]\d\d\b/)?.[0] || '').slice(0, 5),
    lat: +ld.geo?.latitude || null, lon: +ld.geo?.longitude || null,
    rent: num(html.match(/\$\s*([\d,.]+)\s*Per Month/i)?.[1]), beds: num(at('Bedrooms')), fullBaths: Math.floor(baths), halfBaths: baths % 1 ? 1 : 0, sqft: num(at('Square Feet')),
    type: /town/i.test(kind) ? 'townhome' : /condo|apart/i.test(kind) ? 'condo' : /house|villa|cottage/i.test(kind) ? 'house' : null,
    furnished: /^yes/i.test(at('Furnished') || '') ? 'yes' : 'no', furnishedProof: 'Owner listing says furnished',
    pets: { allowed: /^(yes|negotiable)/i.test(pet) ? true : /^no/i.test(pet) ? false : null, note: /negotiable/i.test(pet) ? 'Pets negotiable' : '' },
    parking: parking(text), lease: { months: null, short: false, note: `Minimum stay ${stay.toLowerCase() || 'not stated'}, ask about 2 years` },
    available: null, listed: isoDate(at('Listing Creation')?.replace(/-/g, '/')), renovated: renovated(text), description: text,
    photos: [].concat(ld.image || []).map((i) => i.url || i).filter((u) => /^https:/.test(u)),
  };
}
