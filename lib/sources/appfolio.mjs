// Local property managers that publish their vacancies on AppFolio. One request per company per refresh.
import { getText, pool } from '../http.mjs';
import { strip, num, furnished, pets, parking, lease, renovated, homeType, isoDate, decode, tidy } from '../text.mjs';
export const COMPANIES = {
  locationsrentals: 'Locations', hawaiilife: 'Hawaiʻi Life', cbislandrentals: 'Coldwell Banker Island Rentals', listsothebys: "List Sotheby's International Realty",
  hipacificpm: 'HI Pacific Property Management', ponopm: 'Pono Property Management', toppropertymgmt: 'Top Property Management', royalrealty: 'Royal Realty',
  tomshinsato: 'Tom Shinsato Realty', hicoastal: 'HI Coastal', beachvillarealty: 'Beach Villa Realty', hawaiihomes: 'Hawaiʻi Homes',
  kfgpropertiesinc: 'KFG Properties', kmjrealtyllc: 'KMJ Realty', hawaiirentals: 'Hawaiʻi Rentals', managehawaii: 'Manage Hawaiʻi',
  horita: 'Horita Realty', homequest: 'HomeQuest Realtors', propprofiles: 'Property Profiles', kawakami: 'Kawakami Property Management', heyer: 'Heyer',
  aptadvisors: 'Apartment Advisors Hawaiʻi', laniproperties: 'Lani Properties', hirootsrealty: 'HI Roots Realty', savio: 'Savio Asset Management',
  billramsey: 'Bill Ramsey', realtybrokeragehawaii: 'Realty Brokerage Hawaiʻi',
  marcushawaii: 'Marcus Realty', private: 'Private Homes Hawaiʻi', zenproperties: 'Zen Properties', avatina: 'Avatina Property Management',
  hawaiisands: 'Hawaiʻi Sands Realty', mariehansen: 'Marie Hansen Properties', mokulaniproperties: 'Mokulani Properties', kamehameharealty: 'Kamehameha Realty',
  waikikirealty: 'Waikīkī Realty', dowerrealty: 'Dower Realty', hometownhawaiirealty: 'Home Town Hawaiʻi Realty', centralpacificproperties: 'Central Pacific Properties',
};
// These companies use a different listing system called Buildium.
export const BUILDIUM = {
  oahurentals: 'Oʻahu Rental Services', teamhbhomes: 'HB Homes', windwardproperties: 'Windward Properties', athomehawaii: 'At Home Hawaiʻi', honolulumanagement: 'Honolulu Management',
  rpmhawaii: 'Rental Property Management Hawaiʻi', oneohana: 'One Ohana Properties', hilinaihomes1: 'Hilinaʻi Homes', nealrpm: 'Neal Fineman Property Management',
  refinedhawaii: 'Better Homes and Gardens Real Estate Refined',
};
const TOTAL = Object.keys(COMPANIES).length + Object.keys(BUILDIUM).length;
export const meta = { id: 'managers', name: `${TOTAL} local property managers`, site: '' };

// `roomy` says whether a home passes on place, rent and size, so its own page is worth opening.
export async function scan({ note, roomy }) {
  const ok = [];
  let seen = 0;
  const jobs = [...Object.entries(COMPANIES).map(([host, name]) => [host, name, `https://${host}.appfolio.com/listings`, parse]),
    ...Object.entries(BUILDIUM).map(([host, name]) => [host, name, `https://${host}.managebuilding.com/Resident/public/rentals`, parseBuildium])];
  const homes = (await pool(jobs, 6, async ([host, name, url, read]) => {
    try { const list = read(await getText(url), host, name); ok.push(`managers:${host}`); seen += list.length; return list; }
    catch (e) { note(`${name}: ${e.message}`); return []; }
  })).flat();
  // Buildium's list cuts each description short and shows one photo, so homes that could fit are opened one by one.
  await pool(homes.filter((h) => h.id.startsWith('buildium:') && roomy(h)), 4, async (h) => {
    try { Object.assign(h, parseBuildiumPage(await getText(h.url), h)); } catch (e) { note(`${h.sourceName}: ${e.message}`); }
  });
  if (!ok.length) throw new Error('no company page could be read');
  return { homes, seen, ok, partial: ok.length < TOTAL };
}

export function parseBuildium(html, host, name) {
  return html.split(/<a class="featured-listing /).slice(1).map((c) => {
    const attr = (k) => decode(c.match(new RegExp(`data-${k}="([^"]*)"`))?.[1] || '');
    const pick = (k) => strip(c.match(new RegExp(`featured-listing__${k}[^>]*>([\\s\\S]*?)</(?:h3|p|div)>`))?.[1] || '');
    const text = pick('description'), baths = +attr('bathrooms') || 0, [city, zip] = attr('location').split(/,HI\|/), origin = `https://${host}.managebuilding.com`;
    const img = decode(c.match(/<img src="([^"]+)"/)?.[1] || ''), when = pick('availability').replace(/available/i, '').trim();
    const path = c.match(/href="([^"]+)"/)[1];
    return {
      id: `buildium:${host}/${path.split('/').pop()}`, source: `managers:${host}`, sourceName: name, url: origin + path,
      line1: tidy(pick('title').replace(/^(\S+) ([A-Z]) (.+) - \2$/, '$1 $3 #$2').replace(/ - \w+$/, '')), city, // "575 B Keolu Drive - B" is unit B
      zip, rent: num(attr('rent')), beds: +attr('bedrooms'), fullBaths: Math.floor(baths), halfBaths: baths % 1 ? 1 : 0, sqft: num(attr('square-feet')),
      type: homeType(text) || (/single/i.test(attr('type')) ? 'house' : /condo/i.test(attr('type')) ? 'condo' : null), furnished: furnished(text), furnishedProof: 'Description says furnished',
      pets: pets(text), parking: parking(text), lease: lease(text), available: isoDate(/now|^$/i.test(when) ? 'now' : nextDate(when)), listed: null, renovated: renovated(text), description: text,
      photos: img ? [origin + img] : [], agent: name,
    };
  }).filter((h) => h.rent);
}
export function parseBuildiumPage(html, h) {
  const all = (re) => [...html.matchAll(re)].map((m) => strip(m[1])).filter(Boolean);
  const body = all(/unit-detail__description">([\s\S]*?)<\/p>/g).join('\n'), text = [body, ...all(/<li class="column column--sm5">([\s\S]*?)<\/li>/g)].join('\n');
  const photos = [...html.matchAll(/data-mfp-src="([^"]+)"/g)].map((m) => decode(m[1])), when = html.match(/Available (\d+\/\d+\/\d{4})/)?.[1];
  return {
    furnished: furnished(text), pets: pets(text), parking: parking(text), lease: lease(text), renovated: renovated(text), type: homeType(text) || h.type, description: body,
    built: num(html.match(/Built in (\d{4})/)?.[1]), available: when ? isoDate(when) : h.available, photos: photos.length ? photos : h.photos,
  };
}
const nextDate = (s) => { const y = new Date().getFullYear(), d = Date.parse(`${s} ${y}`); return `${s} ${d < Date.now() - 60 * 864e5 ? y + 1 : y}`; };

export function parse(html, host, name) {
  return html.split(/<div class="listing-item result js-listing-item"/).slice(1).map((c) => {
    const pick = (re) => decode((c.match(re)?.[1] || '').replace(/<[^>]+>/g, '')).trim();
    const box = Object.fromEntries([...c.matchAll(/<dt class="detail-box__label">([\s\S]*?)<\/dt>\s*<dd class="detail-box__value[^"]*">([\s\S]*?)<\/dd>/g)].map((m) => [strip(m[1]).toLowerCase(), strip(m[2])]));
    const title = pick(/js-listing-title">\s*<a[^>]*>([\s\S]*?)<\/a>/), address = pick(/js-listing-address">([\s\S]*?)<\/span>/);
    const body = strip(c.match(/js-listing-description">([\s\S]*?)<\/p>/)?.[1] || ''), amen = strip(c.match(/Amenities:<\/span>([\s\S]*?)<\/p>/)?.[1] || '');
    const text = [title, body, amen].filter(Boolean).join('\n');
    const [, beds, baths] = (box['bed / bath'] || '').match(/(\d+) bd \/ ([\d.]+) ba/) || [];
    const [, line1, city, zip] = address.match(/^(.*), ([^,]+), HI (\d{5})/) || [null, address];
    const path = c.match(/href="(\/listings\/detail\/[\w-]+)"/)?.[1];
    return {
      id: `appfolio:${path?.split('/').pop()}`, source: `managers:${host}`, sourceName: name, url: `https://${host}.appfolio.com${path}`,
      line1: line1 && tidy(line1), city, zip, rent: num(box.rent), beds: num(beds), fullBaths: Math.floor(+baths || 0), halfBaths: +baths % 1 ? 1 : 0, sqft: num(box['square feet']),
      type: homeType(text, /#|\bunit\b|\bapt\b/i.test(line1 || '')), furnished: furnished(text), furnishedProof: 'Description says furnished', pets: pets(c.includes('No Pets') ? text + '\nno pets' : text), parking: parking(text), lease: lease(text),
      available: isoDate(box.available), listed: null, renovated: renovated(text), description: text,
      photos: [...new Set([...c.matchAll(/data-original="([^"]+)"/g)].map((m) => m[1].replace('/medium.', '/large.')))], agent: name,
    };
  }).filter((h) => h.rent && h.beds);
}
