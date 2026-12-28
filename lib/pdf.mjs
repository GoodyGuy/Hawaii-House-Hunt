// Prints a local page to PDF with the copy of Edge or Chrome already on this PC.
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ROOT } from './store.mjs';

const PF = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
const BROWSERS = [...PF.map((p) => path.join(p, 'Microsoft/Edge/Application/msedge.exe')), ...PF.map((p) => path.join(p, 'Google/Chrome/Application/chrome.exe'))];
export const FOLDER = path.join(ROOT, 'Saved PDFs');

async function browser() {
  for (const b of BROWSERS) try { await access(b); return b; } catch { /* try the next one */ }
  throw new Error('Microsoft Edge or Google Chrome is needed to make a PDF. Neither was found.');
}

export async function savePdf(url, name) {
  const exe = await browser();
  await mkdir(FOLDER, { recursive: true });
  const profile = await mkdtemp(path.join(tmpdir(), 'oahu-pdf-'));
  let file = path.join(FOLDER, `${name}.pdf`);
  for (let i = 2; await stat(file).then(() => true, () => false); i++) file = path.join(FOLDER, `${name} (${i}).pdf`);
  try {
    await new Promise((resolve, reject) => {
      const p = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', `--user-data-dir=${profile}`, '--no-pdf-header-footer', '--virtual-time-budget=25000', `--print-to-pdf=${file}`, url], { stdio: 'ignore', windowsHide: true });
      const timer = setTimeout(() => { p.kill(); reject(new Error('Making the PDF took too long. Try again with fewer homes.')); }, 90000);
      p.on('error', reject);
      p.on('exit', () => { clearTimeout(timer); resolve(); });
    });
    const { size } = await stat(file).catch(() => { throw new Error('The PDF was not created. Try again.'); });
    if (size < 3000) throw new Error('The PDF came out empty. Try again.');
    return file;
  } finally { await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {}); }
}
