// Runs one refresh without the page. GitHub uses this when someone presses the Refresh button on the hosted site.
import { refresh } from '../lib/refresh.mjs';
const s = await refresh();
for (const x of s.sources) console.log(`${x.name}: ${x.state}${x.fits == null ? '' : `, ${x.fits} fit of ${x.seen} read`}${x.message ? `, ${x.message}` : ''}${x.notes?.length ? ` (${x.notes.join('; ')})` : ''}`);
if (s.error) { console.error(s.error); process.exit(1); }
