// Reads the facts we care about out of listing text.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '-', mdash: '-', hellip: '...' };
export const decode = (s = '') => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : NAMED[e] ?? m);
export const strip = (h = '') => decode(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t\r]+/g, ' ').replace(/ *\n\s*/g, '\n').trim();
export const lines = (h) => decode(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '\n')).split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
export const num = (s) => { const m = String(s ?? '').replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? +m[0] : null; };

// 'yes' only when the text says furnished with no hint of partly, optional or unfurnished.
export function furnished(t = '') {
  if (!/furnish/i.test(t)) return 'unknown';
  const s = t.replace(/furnishings?/gi, ' ');
  if (/\b(un|non-?|not (be |come |currently )?)\s?furnished/i.test(s) && !/\b(fully|completely|beautifully|tastefully|comes|is) furnished/i.test(s)) return 'no';
  if (/(partial(ly)?|partly|semi|part)[\s-]*furnished|furnished (or|and|\/) ?(un|not)|unfurnished (or|\/) ?furnished|(can|could|may|option(al)?|available|negotiable)[^.\n]{0,25}furnished|furnished[^.\n]{0,20}(optional|negotiable|upon request|if (desired|needed|wanted))/i.test(s)) return 'partly';
  return /\bfurnished\b/i.test(s) ? 'yes' : 'unknown';
}

export function pets(t = '') {
  if (/\bno (pets?|animals?)\b|pets?( are)? not (allowed|permitted|accepted)|pets?( policy)?: ?no/i.test(t)) return { allowed: false, note: '' };
  const note = (t.match(/[^.!\n*]*\b(pets?|dogs?|cats?)\b[^.!\n*]*/i) || [''])[0].trim().slice(0, 140);
  if (/pets?[ -](friendly|ok|okay|allowed|welcome|considered|negotiable)|pets?( are)? (welcome|allowed|considered|negotiable|ok)|(dogs?|cats?)[^.\n]{0,30}(ok|okay|allowed|welcome|considered)|pets? upon approval/i.test(t)) return { allowed: true, note };
  return { allowed: null, note: '' };
}

const WORDS = { one: 1, two: 2, three: 3, four: 4, single: 1, double: 2 };
export function parking(t = '') {
  if (/\bno (assigned |onsite |on-site |off-?street )?parking\b|street parking only|parking: ?(none|street)/i.test(t)) return { stalls: 0, note: 'Listing says no off-street parking' };
  if (/\b(1|one|single)\b[^.\n]{0,20}garage and (1|one) [^.\n]{0,24}(stall|space)/i.test(t)) return { stalls: 2, note: '' };
  const m = t.match(/\b(\d)-(parking)\b/i) || t.match(/\b(\d|one|two|three|four|single|double)[\s-]*(\(\d\)\s*)?(car|assigned|reserved|covered|open|tandem|secured?|side[- ]by[- ]side|enclosed|parking)[^.\n]{0,24}?(garage|parking|stalls?|carport|spaces?|spots?)/i)
    || t.match(/parking(?: included)?(?: for|:)? ?(\d|(?:one|two|three|four)\b)/i) || t.match(/(?<![#\d.-])\b([1-6]|two|three|four) parking\b(?! (lot|area|garage))/i);
  if (m) return { stalls: WORDS[m[1].toLowerCase()] ?? +m[1], note: '' };
  if (/\b(garage|carport|driveway|parking (stall|space|included)|off-?street parking)\b/i.test(t)) return { stalls: 1, note: 'Parking mentioned, number not stated' };
  return { stalls: null, note: '' };
}

// months: stated lease length. short: listing is only for stays under a year.
export function lease(t = '') {
  const year = /\b(1|one|2|two)[\s-]*(\(\d\)\s*)?years?[\s-]*(minimum|min\.?|lease|term)|\b(12|twelve|24)\+?[\s-]*months?|lease (duration|term|length)s?:? ?(1|one|2) ?year/i.test(t), long = /long[\s-]term/i.test(t);
  const two = /\b(2|two)[\s-]*(\(2\)\s*)?years?[\s-]*(lease|term|min)|\b24[\s-]*months?/i.test(t);
  const m = t.match(/\b(\d{1,2})[\s-]*(?:\(\w+\)\s*)?months?[\s-]*(minimum|min\.?|lease|term|rental)/i);
  const days = t.match(/\b(30|60|90|180)[\s-]*(?:\+[\s-]*)?days?[\s-]*(minimum|min\.?|stay|rental|or (more|longer))/i) || t.match(/less than (\d+) consecutive days/i);
  const range = t.match(/\b(?:stays?|terms?|leases?|rentals?)[^.\n]{0,20}\b\d{1,2}[\s-]*(?:-|to|and)[\s-]*(\d|1[01])[\s-]*months?/i) || t.match(/available (?:for )?(?:up to )?(\d|1[01]) months?\b/i);
  if (two) return { months: 24, short: false, note: 'Two-year lease offered' };
  const span = t.match(/\b(1[2-9]|2[0-3])[\s-]*(?:-|to)[\s-]*(1[3-9]|2[0-3])[\s-]*months?/i);
  if (span) return { months: +span[1], short: false, note: `${span[1]} to ${span[2]}-month lease, ask about 2 years` };
  if (year) return { months: 12, short: false, note: 'One-year lease' };
  if (long) return { months: null, short: false, note: 'Long-term stays offered, ask about 2 years' };
  if (range) return { months: +range[1], short: true, note: `Stays of up to ${range[1]} months only` };
  // A short first lease that renews can still suit a long stay.
  const near = m ? t.slice(Math.max(0, m.index - 30), m.index + m[0].length + 60) : '';
  if (m && +m[1] < 12 && !/min/i.test(m[2]) && /\binitial|at least|renew|exten[ds]|month[- ]to[- ]month/i.test(near)) return { months: +m[1], short: false, note: `Starts with a ${m[1]}-month lease, ask about 2 years` };
  if (m && +m[1] < 12) return { months: +m[1], short: !/min/i.test(m[2]), note: /min/i.test(m[2]) ? `${m[1]}-month minimum, ask about 2 years` : `${m[1]}-month lease` };
  if (days) return { months: null, short: false, note: `${days[1]}-day minimum, ask about 2 years` };
  return { months: null, short: false, note: 'Length not stated, ask about 2 years' };
}

// Some ads show the short-stay price and give a lower one for longer stays further down. Others add a fixed charge on top.
export function longStay(t = '') {
  const more = t.match(/\+ ?\$\s?([\d,]{3,6})\/mo(?:nth)? \(([^)]{3,120})\)/i);
  if (more) return `The listing adds $${more[1]} a month for ${more[2]}`;
  const m = t.match(/\$\s?([\d,]{4,6}) ?(?:\/|a |per )month plus tax if renting (\d+) months or longer/i);
  return m ? `The listing text says $${m[1]} a month plus tax for ${m[2]} months or longer` : '';
}

export const renovated = (t = '') => /\b(re?novated|remodel(l)?ed|updated|upgraded|refurbished|brand[- ]new (kitchen|floor|bath|appliances|cabinets)|new(ly)? (built|constructed|painted|installed))\b/i.test(t) && !/not renovated|needs updat/i.test(t);

// `unit` is true when the address has a unit number, so only clear wording can make it a house.
export function homeType(t = '', unit = false) {
  if (/town ?-?(home|house)/i.test(t)) return 'townhome';
  if (/\b(single[- ]family|stand-?alone (home|house)|detached (home|house))\b/i.test(t)) return 'house';
  if (/\b(condo|condominium|high-?rise)\b/i.test(t)) return 'condo';
  if (/\b(duplex|ohana unit|upstairs unit|downstairs unit|apartment)\b/i.test(t)) return 'apartment';
  if (!unit && /\b(cottage|beach (house|home)|island (house|home)|\d[\s-]*(bed(room)?s?|brs?|bd)\b[^.\n]{0,40}\b(house|home))\b/i.test(t)) return 'house';
  return null;
}

// "91-3575 Iwikuamoo St #402 ,  #402" -> "91-3575 Iwikuamoo St #402"
export const tidy = (s = '') => s.replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/(#\s?\w+),?\s*\1\b/g, '$1').replace(/, (#)/g, ' $1').replace(/[ ,]+$/, '').trim();

export function isoDate(s) {
  if (!s) return null;
  if (/now|immediate/i.test(s)) return new Date().toISOString().slice(0, 10);
  let d = String(s).match(/^(\d{4}-\d{2}-\d{2})/); if (d) return d[1];
  d = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (d) return `${d[3].length === 2 ? '20' + d[3] : d[3]}-${d[1].padStart(2, '0')}-${d[2].padStart(2, '0')}`;
  const t = Date.parse(`${s} UTC`); return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}
