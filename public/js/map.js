// Leaflet maps. Pins are plain HTML so prices stay readable at any zoom.
import { esc, money, calm } from './util.js';
import { cost } from './price.js';
const { L } = window;
const pin = (html, cls) => L.divIcon({ html, className: `pin ${cls}`, iconSize: null });
const WIDE = 70, TALL = 30, SPLIT_ZOOM = 15; // a price label is about this many pixels, and labels stop grouping from this zoom

export function baseMap(el, view = [21.44, -157.98], zoom = 10) {
  const map = L.map(el, { scrollWheelZoom: true, zoomControl: true, zoomSnap: 0.5 }).setView(view, zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  return map;
}
// Leaflet finishes a zoom on a timer, which fails if the map is gone by then.
export function endMap(map) { if (map) { map._animatingZoom = false; map.remove(); } }
export function officePin(map, office) {
  return L.marker([office.lat, office.lon], { icon: pin('Office', 'pin-office'), zIndexOffset: 900, keyboard: false }).bindTooltip('1755 Nuʻuanu Avenue').addTo(map);
}
// Prices that would cover each other become one "5 homes" pin. Clicking it zooms in.
// Homes whose address is hidden share a ZIP code centre, so they are fanned out a little to stay clickable.
// The home in focus always keeps its own gold pin, whatever the zoom. Favorites carry a heart.
export function homePins(map, homes, onOpen, liked, focus = null) {
  const layer = L.layerGroup().addTo(map), marks = new Map(), seen = {};
  const spots = homes.filter((h) => h.lat).map((h) => {
    const k = `${h.lat.toFixed(4)},${h.lon.toFixed(4)}`, n = (seen[k] = (seen[k] || 0) + 1) - 1, a = n * 2.4, r = n ? 0.0016 * Math.sqrt(n) : 0;
    return { h, at: [h.lat + r * Math.sin(a), h.lon + r * Math.cos(a)] };
  });
  const price = (h) => money(cost(h).total); // rent plus furniture
  const draw = () => {
    layer.clearLayers(); marks.clear();
    const groups = [];
    for (const s of spots) {
      const xy = map.project(s.at), solo = s.h.id === focus, g = !solo && map.getZoom() < SPLIT_ZOOM && groups.find((o) => !o.solo && Math.abs(o.xy.x - xy.x) < WIDE && Math.abs(o.xy.y - xy.y) < TALL);
      if (g) g.list.push(s); else groups.push({ xy, solo, list: [s] });
    }
    for (const { list, solo } of groups) {
      const { h, at } = list[0], many = list.length > 1;
      const m = many
        ? L.marker(at, { icon: pin(`${list.length} homes`, 'pin-home pin-many'), alt: `${list.length} homes, zoom in` })
        : L.marker(at, { icon: pin(price(h), `pin-home${h.approx ? ' pin-rough' : ''}${liked(h) ? ' pin-fav' : ''}${solo ? ' lit here' : ''}`), zIndexOffset: solo ? 1000 : 0, title: `${h.line1 || 'Address on request'}, ${h.place}`, alt: `${price(h)} home${liked(h) ? ', a favorite' : ''}` });
      m.on('click', () => { if (many) map.fitBounds(list.map((s) => s.at), { padding: [50, 50], maxZoom: 16 }); else onOpen(h.id); }).addTo(layer);
      for (const s of list) marks.set(s.h.id, m);
    }
  };
  map.on('zoomend', draw);
  draw();
  return {
    redraw: draw,
    clear: () => { map.off('zoomend', draw); map.removeLayer(layer); },
    focus: (id) => { focus = id; draw(); return spots.find((s) => s.h.id === id)?.at; },
    light: (id, on) => { if (id === focus) return; const m = marks.get(id); m?.getElement()?.classList.toggle('lit', on); m?.setZIndexOffset(on ? 1000 : 0); },
  };
}
export function placePins(map, places, cls) {
  for (const p of places) if (p.lat) L.marker([p.lat, p.lon], { icon: pin('', `pin-dot ${cls}`), title: p.name }).bindPopup(`<b>${esc(p.name)}</b>`).addTo(map);
}
// Move the map to one home: street level when the address is known, the neighbourhood when the listing hides it.
export function goTo(map, at, rough, jump) {
  map.invalidateSize({ animate: false });
  if (jump || calm()) map.setView(at, rough ? 14 : 16, { animate: false }); else map.flyTo(at, rough ? 14 : 16, { duration: 1.4 });
}
export function mapButton(map, text, onClick) {
  const c = L.control({ position: 'topright' });
  c.onAdd = () => { const b = L.DomUtil.create('button', 'btn map-btn'); b.type = 'button'; b.textContent = text; L.DomEvent.disableClickPropagation(b); b.onclick = () => onClick(b); return b; };
  return c.addTo(map).getContainer();
}
export function fit(map, points, pad = 56) {
  map.invalidateSize({ animate: false }); // the page may have changed width since the map was made
  const p = points.filter((x) => x.lat).map((x) => [x.lat, x.lon]);
  if (p.length > 1) map.fitBounds(p, { padding: [pad, pad], maxZoom: 14 }); else if (p.length) map.setView(p[0], 13);
}
