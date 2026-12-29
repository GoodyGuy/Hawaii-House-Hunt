// Works out what it costs a month to furnish a home over a 2-year stay. The prices are in data/furniture.json.
// Every figure comes from estimate(), so the cards, the filters, the PDF and the Furniture page always agree.
export const ROOMS = { living: 'Living and dining room', main: 'Main bedroom', others: 'Other bedrooms', wares: 'Plates, pots, bedding and towels' };
export const PLANS = {
  mix: { name: 'Rent some, buy some', short: 'renting some, buying some', living: 'rent', main: 'rent', others: 'buy', wares: 'buy' },
  rent: { name: 'Rent everything', short: 'renting everything', living: 'rent', main: 'rent', others: 'rent', wares: 'rent' },
  buy: { name: 'Buy everything', short: 'buying everything', living: 'buy', main: 'buy', others: 'buy', wares: 'buy' },
};
export const bathsFor = (beds) => ({ 3: 2, 4: 3, 5: 3 })[beds] || 4;
const sum = (items) => items.reduce((n, x) => n + x.price, 0);
const five = (n) => Math.round(n / 5) * 5;
// The pieces for one room. A bigger home gets the bigger dining set.
export const pieces = (f, room, beds) => f.buy[room].filter((x) => beds <= (x.most ?? 99) && beds >= (x.least ?? 0));
// What each group of housewares comes to: one kitchen, and bedding and towels for every bed and bath.
export const waresFor = (f, beds) => f.wares.map((g) => { const times = g.per === 'bed' ? beds : g.per === 'bath' ? bathsFor(beds) : 1; return { ...g, times, each: sum(g.items), price: sum(g.items) * times }; });

// `plan` says rent, buy or skip for each room. Returns each row and the total a month, tax included.
// low and high are the cheapest and dearest prices found. `upfront` is what has to be paid at the start.
export function estimate(f, beds, plan) {
  const r = f.rent, spare = beds - 1, tax = 1 + f.tax, spread = (once) => once / f.months, rows = [];
  const add = (key, how, low, high, likely, once = 0) => rows.push({ key, how, low: low * tax, high: high * tax, month: five(likely * tax), once: once * tax });
  const hire = (key, low, high) => add(key, 'rent', low, high, (low + high) / 2);
  const own = (key, price) => add(key, 'buy', spread(price), spread(price * f.midPriced), spread(price), price);
  let bought = 0;
  for (const [key, n] of [['living', 1], ['main', 1], ['others', spare]]) {
    if (plan[key] === 'skip') { add(key, 'skip', 0, 0, 0); continue; }
    if (plan[key] === 'rent') { const p = key === 'living' ? r.living : r.bedroom; hire(key, p.low * n, p.high * n); continue; }
    const price = sum(pieces(f, key, beds)) * n; bought += price; own(key, price);
  }
  const made = plan.others === 'skip' ? 1 : beds; // no sheets for an empty bedroom
  const groups = waresFor(f, beds), wares = groups.reduce((t, g) => t + (g.per === 'bed' ? g.each * made : g.price), 0);
  if (plan.wares === 'rent') { const once = spread(r.waresOnce), monthly = r.kitchen + r.bath * bathsFor(beds) + r.bed * made; hire('wares', Math.min(once, monthly), Math.max(once, monthly)); }
  else add('wares', 'buy', spread(wares), spread(wares * f.midPriced), spread(wares), wares);
  // One trip for rented things, one for a bought living or main room, and one for the other bedrooms.
  const rented = ['living', 'main', 'others', 'wares'].some((k) => plan[k] === 'rent'), trips = (plan.living === 'buy' || plan.main === 'buy' ? 1 : 0) + (plan.others === 'buy' ? 1 : 0);
  const once = (rented ? r.deliveryOnce : 0) + trips * f.buy.delivery;
  add('delivery', '', spread(once), spread(once), spread(once), once);
  const total = (k) => rows.reduce((n, x) => n + x[k], 0);
  return { rows, month: total('month'), low: five(total('low')), high: five(total('high')), upfront: Math.round(total('once') / 10) * 10, back: Math.round((bought * f.resale) / 10) * 10 };
}
// The share of the estimate a home needs: all of it, half when some furniture is there, or none.
export const SHARE = { stated: 0, seen: 0, some: 0.5, none: 1, ask: 1 };
