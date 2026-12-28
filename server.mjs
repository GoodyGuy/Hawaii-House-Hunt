// The rental finder. Runs only on this PC: it listens on 127.0.0.1 and refuses requests that come from other sites.
import http from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT, read, write } from './lib/store.mjs';
import { refresh, status } from './lib/refresh.mjs';
import { state } from './lib/state.mjs';
import { savePdf, FOLDER } from './lib/pdf.mjs';

const PORT = +process.env.PORT || 4096, HOST = '127.0.0.1';
const PUBLIC = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
// The page may run only its own scripts. Listing photos and map tiles come from other sites, so images are open.
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' http: https: data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
const STAGES = ['', 'contacted', 'viewing', 'applied', 'passed'];

const send = (res, code, body, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
async function body(req) {
  let s = '';
  for await (const c of req) { s += c; if (s.length > 200000) throw Object.assign(new Error('Too much data'), { code: 413 }); }
  try { return JSON.parse(s || '{}'); } catch { throw Object.assign(new Error('That request could not be read'), { code: 400 }); }
}
const routes = {
  'GET /api/state': async () => {
    const s = await state();
    return { ...s, homes: s.homes.filter((h) => !h.gone || s.saved[h.id]?.favorite) }; // a home that was taken down stays only when it was saved
  },
  'GET /api/refresh': async () => status,
  'POST /api/refresh': async () => { if (!status.running) refresh(); return status; },
  'POST /api/saved': async (req) => {
    const b = await body(req), saved = await read('saved', {});
    const known = (await read('listings', { homes: {} })).homes;
    if (typeof b.id !== 'string' || !(Object.hasOwn(known, b.id) || Object.hasOwn(saved, b.id))) throw Object.assign(new Error('That home is no longer in the list'), { code: 404 });
    const now = { ...saved[b.id] };
    if ('favorite' in b) now.favorite = !!b.favorite;
    if ('hidden' in b) now.hidden = !!b.hidden;
    if ('notes' in b) now.notes = String(b.notes).slice(0, 5000);
    if ('stage' in b) now.stage = STAGES.includes(b.stage) ? b.stage : '';
    now.updated = new Date().toISOString();
    if (now.favorite || now.hidden || now.notes || now.stage) saved[b.id] = now; else delete saved[b.id];
    await write('saved', saved);
    return saved[b.id] || {};
  },
  'POST /api/settings': async (req) => {
    const { firecrawlKey } = await body(req), key = String(firecrawlKey ?? '').trim();
    if (key && !/^fc-[\w-]{10,100}$/.test(key)) throw Object.assign(new Error('That does not look like a Firecrawl key. It starts with fc-'), { code: 400 });
    await write('settings', { ...(await read('settings', {})), firecrawlKey: key || undefined });
    return { hasKey: !!key };
  },
  'POST /api/pdf': async (req) => {
    const b = await body(req);
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x) => typeof x === 'string').slice(0, 40);
    if (!ids.length) throw Object.assign(new Error('Choose at least one home first'), { code: 400 });
    const q = new URLSearchParams({ print: '1', notes: b.notes ? '1' : '0', ids: JSON.stringify(ids) });
    const file = await savePdf(`http://${HOST}:${PORT}/?${q}`, `Oahu homes ${new Date().toLocaleDateString('en-CA')}`);
    return { name: path.basename(file), url: `/pdf/${encodeURIComponent(path.basename(file))}`, folder: FOLDER };
  },
  'POST /api/open-folder': async () => { spawn('explorer.exe', [FOLDER], { detached: true, stdio: 'ignore' }).unref(); return {}; },
};

async function serveFile(res, base, name, extra = {}) {
  const file = path.resolve(base, `.${path.sep}${name}`);
  if (!file.startsWith(base + path.sep)) return send(res, 403, { error: 'Not allowed' });
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return send(res, 404, { error: 'Not found' });
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': info.size, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', ...(file.endsWith('.html') ? { 'content-security-policy': POLICY } : {}), ...extra });
  createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || '', mine = [`${HOST}:${PORT}`, `localhost:${PORT}`];
    if (!mine.includes(host)) return send(res, 403, { error: 'Not allowed' });
    if (req.method !== 'GET') {
      const from = req.headers.origin;
      if (from && !mine.some((m) => from === `http://${m}`) || !/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 403, { error: 'Not allowed' });
    }
    const url = new URL(req.url, `http://${host}`), route = routes[`${req.method} ${url.pathname}`];
    if (route) return send(res, 200, await route(req));
    if (req.method !== 'GET') return send(res, 404, { error: 'Not found' });
    const name = decodeURIComponent(url.pathname);
    if (name.startsWith('/pdf/')) return serveFile(res, FOLDER, name.slice(5), { 'content-disposition': 'inline' });
    return serveFile(res, PUBLIC, name === '/' ? 'index.html' : name.slice(1));
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e);
    if (!res.headersSent) send(res, typeof e.code === 'number' ? e.code : 500, { error: e.message }); else res.end();
  }
});

const open = () => { if (process.argv.includes('--open')) spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}`], { stdio: 'ignore', detached: true, windowsHide: true }).unref(); };
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log('The rental finder is already running. Opening it in your browser.'); open(); setTimeout(() => process.exit(0), 1500); }
  else { console.error(e.message); process.exit(1); }
});
server.listen(PORT, HOST, () => { console.log(`\n  Oahu rental finder is running at http://localhost:${PORT}\n  Keep this window open while you use the site. Close it to stop.\n`); open(); });
