// Reads and writes the JSON files in data/. Writes go to a temporary file first so a crash can't leave half a file.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.OAHU_DATA || path.join(ROOT, 'data');
// The GitHub copy keeps its own listings in site-data/, so it never mixes with the ones on this PC.
export const PUBLIC_COPY = !!process.env.OAHU_PUBLIC;
const file = (name) => path.join(PUBLIC_COPY && ['listings', 'cache'].includes(name) ? path.join(ROOT, 'site-data') : DATA, `${name}.json`);

export async function read(name, fallback) {
  try { return JSON.parse(await readFile(file(name), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw new Error(`data/${name}.json could not be read: ${e.message}`); }
}
const queue = new Map();
export function write(name, value) {
  const job = (queue.get(name) || Promise.resolve()).catch(() => {}).then(async () => {
    await mkdir(path.dirname(file(name)), { recursive: true });
    const tmp = `${file(name)}.tmp`;
    await writeFile(tmp, JSON.stringify(value, null, 1));
    await rename(tmp, file(name));
  });
  queue.set(name, job);
  return job;
}
