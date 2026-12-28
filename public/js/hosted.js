// The GitHub copy of the site has no program behind it, so this file stands in for one.
// Listings come from state.json, saved homes stay in this browser, and Refresh starts a job on GitHub.
import { $, link, recall, remember, repo } from './util.js';

const API = `https://api.github.com/repos/${repo}`, FLOW = `${API}/actions/workflows/refresh.yml`;
const STAGES = ['', 'contacted', 'viewing', 'applied', 'passed'];
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
export const token = () => recall('github-token', '');
export const setToken = (t) => (t ? remember('github-token', t) : localStorage.removeItem('github-token'));

async function latest() {
  const res = await fetch(`state.json?at=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
  if (!res?.ok) throw new Error('The listings could not be loaded. Check the internet connection and reload the page.');
  return res.json();
}
async function github(url, body) {
  const res = await fetch(url, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token()}` }, body: body && JSON.stringify(body) }).catch(() => null);
  if (!res) throw new Error('GitHub could not be reached. Check the internet connection and try again.');
  if (res.status === 401) { setToken(''); throw new Error('GitHub did not accept the token. It may have expired. Press Refresh listings to add a new one.'); }
  if (body && [403, 404].includes(res.status)) { setToken(''); throw new Error('This token cannot start a refresh. Press Refresh listings and make one with Actions set to Read and write for this repository.'); }
  if (!res.ok) throw new Error(`GitHub answered with error ${res.status}. Try again in a few minutes.`);
  return res.json().catch(() => ({}));
}

let shownAt = null, run = null;
const newest = async () => (await github(`${FLOW}/runs?event=workflow_dispatch&per_page=1`)).workflow_runs?.[0]?.id || 0;
async function start() {
  const before = await newest(), made = await github(`${FLOW}/dispatches`, { ref: 'main' });
  run = { before, id: made.workflow_run_id || 0, was: shownAt, done: 0 };
  return { running: true, step: 'Starting on GitHub. This takes about a minute.', sources: [] };
}
async function progress() {
  await rest(3000);
  if (!run.id) { const id = await newest(); if (id > run.before) run.id = id; else return { running: true, step: 'Waiting for GitHub to start', sources: [] }; }
  if (!run.done) {
    const r = await github(`${API}/actions/runs/${run.id}`);
    if (r.status !== 'completed') {
      const { jobs = [] } = await github(`${API}/actions/runs/${run.id}/jobs`);
      const now = jobs.flatMap((j) => j.steps || []).find((s) => s.status === 'in_progress')?.name;
      return { running: true, step: now || 'Waiting for GitHub to start', sources: [] };
    }
    if (r.conclusion !== 'success') return { running: false, error: 'GitHub could not finish the refresh, so the list has not changed. Try again in a few minutes.' };
    run.done = Date.now();
  }
  if ((await latest()).refreshedAt !== run.was) return { running: false };
  if (Date.now() - run.done > 120000) return { running: false, error: 'The refresh worked, but GitHub is still publishing it. Reload this page in a minute.' };
  return { running: true, step: 'Publishing the new list', sources: [] };
}

function save({ id, ...change }) {
  const all = recall('saved', {}), now = { ...all[id] };
  for (const k of ['favorite', 'hidden']) if (k in change) now[k] = !!change[k];
  if ('notes' in change) now.notes = String(change.notes).slice(0, 5000);
  if ('stage' in change) now.stage = STAGES.includes(change.stage) ? change.stage : '';
  if (now.favorite || now.hidden || now.notes || now.stage) all[id] = now; else delete all[id];
  try { localStorage.setItem('saved', JSON.stringify(all)); } catch { throw new Error('This browser is not letting the site save. Private windows often block it.'); }
  return all[id] || {};
}

export async function hosted(path, body) {
  if (path === 'saved') return save(body);
  if (path === 'refresh') return body ? start() : progress();
  if (path !== 'state') throw new Error('That only works on the PC version.');
  const s = await latest(), saved = recall('saved', {});
  shownAt = s.refreshedAt;
  return { ...s, saved, homes: s.homes.filter((h) => !h.gone || saved[h.id]?.favorite) };
}

// Asked once in each browser, the first time Refresh is pressed.
export function setup(ready) {
  const box = $('#setup'), [owner, name] = repo.split('/');
  const make = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Oahu house hunt refresh', description: 'Lets the Refresh button start a scan', target_name: owner, expires_in: '180', actions: 'write' })}`;
  box.innerHTML = `<div class="panel-top"><h2>Turn on the Refresh button</h2><button class="btn quiet" data-close>Close</button></div>
    <div class="steps"><p>The scan runs on your GitHub account, so GitHub needs to know it is you. You do this once in each browser.</p>
    <ol><li>Open ${link(make, 'GitHub’s new token page')}. The name and permission are already filled in.</li>
      <li>Under <b>Repository access</b>, choose <b>Only select repositories</b> and pick <b>${name}</b>.</li>
      <li>Press <b>Generate token</b>, copy it and paste it here.</li></ol>
    <form><label for="gh">GitHub token</label><input id="gh" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_"><button class="btn">Save and refresh</button><p class="alert" role="alert" hidden></p></form>
    <p class="soft">The token stays in this browser and can only start jobs in this one repository. Other people can look at the site but cannot refresh it.</p>
    <p class="soft">No token? ${link(`https://github.com/${repo}/actions/workflows/refresh.yml`, 'Open the job on GitHub')} and press Run workflow.</p></div>`;
  box.onclick = (e) => { if (e.target === box || e.target.closest('[data-close]')) box.close(); };
  $('form', box).onsubmit = (e) => {
    e.preventDefault();
    const t = $('#gh').value.trim(), bad = $('.alert', box);
    if (!/^(github_pat_|ghp_)\w{20,}$/.test(t)) { bad.textContent = 'That does not look like a GitHub token. It starts with github_pat_'; bad.hidden = false; return; }
    setToken(t); box.close(); ready();
  };
  box.showModal(); $('#gh').focus();
}
