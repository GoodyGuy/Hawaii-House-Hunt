// Builds the GitHub copy of the site into _site/. It holds no saved homes, notes or keys.
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
process.env.OAHU_PUBLIC = '1';
const { ROOT } = await import('../lib/store.mjs'), { state } = await import('../lib/state.mjs');
const OUT = path.join(ROOT, '_site'), REPO = process.env.GITHUB_REPOSITORY;
if (!/^[\w.-]+\/[\w.-]+$/.test(REPO || '')) throw new Error('Set GITHUB_REPOSITORY to owner/name');
// The page may run only its own scripts, and may talk only to its own site and to GitHub.
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' http: https: data:; connect-src 'self' https://api.github.com; object-src 'none'; base-uri 'none'; form-action 'self'";

await rm(OUT, { recursive: true, force: true });
await cp(path.join(ROOT, 'public'), OUT, { recursive: true });
const data = { ...(await state()), saved: {}, running: false };
// A scan runs every day, so a home stays marked as new for a week instead of only until the next scan.
const began = Math.min(...data.homes.map((h) => Date.parse(h.firstSeen)));
for (const h of data.homes) h.isNew = !h.gone && Date.parse(h.firstSeen) > began && Date.now() - Date.parse(h.firstSeen) < 7 * 864e5;
if (!data.homes.length) throw new Error('There are no homes to publish');
await writeFile(path.join(OUT, 'state.json'), JSON.stringify(data));
const page = path.join(OUT, 'index.html'), html = await readFile(page, 'utf8'), mark = '<meta charset="utf-8">';
if (!html.includes(mark)) throw new Error('index.html has changed, so the build does not know where to add its settings');
await writeFile(page, html.replace(mark, `${mark}\n<meta http-equiv="Content-Security-Policy" content="${POLICY}">\n<meta name="robots" content="noindex, nofollow">\n<meta name="hosted" content="${REPO}">`));
console.log(`Built ${data.homes.length} homes for ${REPO}`);
