// Small fetch helper: identifies itself honestly, times out, and retries once on a dropped connection.
export const AGENT = 'oahu-rental-finder/1.0 (personal rental search)';

export async function get(url, { timeout = 25000, headers = {}, retry = 1, ...rest } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': AGENT, ...headers }, signal: AbortSignal.timeout(timeout), ...rest });
      if (!res.ok) throw Object.assign(new Error(`${new URL(url).host} answered ${res.status}`), { status: res.status });
      return res;
    } catch (err) {
      if (err.status || attempt >= retry) throw err.status ? err : new Error(`${new URL(url).host} did not respond`);
    }
  }
}
export const getText = async (url, opts) => (await get(url, opts)).text();
export const getJson = async (url, opts) => (await get(url, opts)).json();

// Run fn over items with at most `limit` running at once. Keeps order.
export async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}
