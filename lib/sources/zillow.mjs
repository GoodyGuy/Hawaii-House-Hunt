// Zillow, read through Firecrawl's Zillow data provider with the user's own key. 5 credits a page, usually 2 pages.
import { get, pool } from '../http.mjs';
export const meta = { id: 'zillow', name: 'Zillow (through Firecrawl)', site: 'https://www.zillow.com/honolulu-county-hi/furnished-apartments/' };
const TYPES = { house: 'house', townhome: 'townhome', condo: 'condo', apartment: 'apartment' };

export async function scan({ key, api = 'https://api.firecrawl.dev/v2/scrape', note }) {
  const page = async (cursor) => {
    let res;
    try {
      res = await get(api, { method: 'POST', timeout: 60000, retry: 0, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ alexandria: { provider: 'zillow-com', capability: 'properties/rental_search', options: { location: 'Honolulu County, HI', beds_min: 3, baths_min: 2, max_rent: 7000, furnished: true, sort: 'newest', ...(cursor && { cursor }) } } }) });
    } catch (e) {
      throw new Error(e.status === 401 || e.status === 403 ? 'Firecrawl did not accept the key. Copy it again from firecrawl.dev and paste it into the Firecrawl key box.' : e.status === 402 ? 'Your Firecrawl account is out of credits.' : e.message);
    }
    const call = [(await res.json()).data?.alexandria].flat()[0];
    if (!call || call.error) throw new Error(call?.error?.message || 'Firecrawl returned no Zillow data');
    return call.data;
  };
  const first = await page();
  const all = [...first.records];
  let next = first.next_cursor;
  for (let i = 0; next && i < 3; i++) { note(`${all.length} of ${first.total} read`); const p = await page(next); all.push(...p.records); next = p.next_cursor; }
  return { homes: all.filter((r) => !r.is_building).map(toHome), seen: all.length };
}

export function toHome(r) {
  const hidden = r.flags?.is_undisclosed_address;
  return {
    id: `zillow:${r.zpid || r.provider_listing_id}`, source: meta.id, sourceName: 'Zillow', url: r.url,
    line1: hidden ? null : r.address?.line1, city: r.address?.city, zip: r.address?.zip, lat: r.lat, lon: r.lon,
    rent: r.rent ?? r.rent_min, beds: r.beds, fullBaths: Math.floor(r.baths || 0), halfBaths: r.baths % 1 ? 1 : 0, sqft: r.sqft,
    type: TYPES[r.home_type] || null, furnished: r.flags?.relaxed ? 'unknown' : 'yes', furnishedProof: "Matches Zillow's furnished filter",
    pets: { allowed: r.pets?.length ? true : null, note: r.pets?.length ? r.pets.join(', ').replace(/_/g, ' ') : '' }, parking: { stalls: null, note: '' },
    lease: { months: null, short: false, note: 'Length not stated, ask about 2 years' }, available: r.available_from?.slice(0, 10) || null,
    listed: r.listed_at?.slice(0, 10) || (r.days_on_zillow != null ? new Date(Date.now() - r.days_on_zillow * 864e5).toISOString().slice(0, 10) : null),
    renovated: false, description: '', photos: r.photo_urls || [],
  };
}
