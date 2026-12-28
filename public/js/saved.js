// The user's favorite homes, with notes and the PDF button.
import { $, esc, toast, repo } from './util.js';
import { S, mark, saveMark, show } from './app.js';
import { card, cardClick, makePdf, STAGE, title } from './homes.js';

export function savedPage(main) {
  const list = S.data.homes.filter((h) => mark(h.id).favorite).sort((a, b) => !!a.gone - !!b.gone || b.rank.score - a.rank.score), hidden = S.data.homes.filter((h) => mark(h.id).hidden && !h.gone);
  main.innerHTML = `<section class="hero low"><img src="${esc(S.data.photos.kailua?.src || 'photos/hero.jpg')}" alt="Lanikai Beach under palm trees"><div class="sign"><h1>${list.length ? `${list.length} favorite ${list.length === 1 ? 'home' : 'homes'}` : 'No favorites yet'}</h1>
      <p>${list.length ? 'Turn your list into a PDF to keep or send to someone.' : 'Press the heart on any home to keep it here.'}${repo ? ' Changes and notes stay in this browser and are not shared with other devices.' : ''}</p>
      ${list.length ? '<div class="act"><button class="btn big" data-pdf>Save as PDF</button><label class="tick"><input type="checkbox" id="with-notes"> Include my notes</label></div>' : '<div class="act"><a class="btn big" href="#homes">Browse homes</a></div>'}</div></section>
    <div class="page"><div class="list row">${list.map((h) => { const m = mark(h.id); return `<div class="kept">${card(h)}<p class="stage">${STAGE[m.stage || '']}</p>${m.notes ? `<p class="note">${esc(m.notes)}</p>` : ''}</div>`; }).join('')}</div>
      ${hidden.length ? `<details class="passed"><summary>${hidden.length} ${hidden.length === 1 ? 'home' : 'homes'} you passed on</summary><ul class="plain-list">${hidden.map((h) => `<li><a href="#home/${encodeURIComponent(h.id)}">${esc(title(h))}</a>, ${esc(h.place)} <button class="plain" data-unhide="${esc(h.id)}">Put back</button></li>`).join('')}</ul></details>` : ''}</div>`;
  main.onclick = async (e) => {
    const b = e.target.closest('[data-pdf]'), u = e.target.closest('[data-unhide]');
    if (b) return makePdf(list.map((h) => h.id), $('#with-notes').checked, b);
    if (u) { try { await saveMark(u.dataset.unhide, { hidden: false }); show(true); toast('Back in the list.'); } catch (err) { toast(esc(err.message)); } return; }
    const heart = e.target.closest('[data-save]');
    await cardClick(e);
    if (heart) show(true);
  };
}
