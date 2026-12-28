/* ================= Countries and local names =================
   One row under the bird's name: a pin for the map, then every country with the name used there. It scrolls sideways.
   The gallery and the full view both have it; the buttons stay on the photo. */
(function () {
const $ = id => document.getElementById(id);
const rowFor = () => { const r = make('div', 'places'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Countries: choose one to see the name used there'); return r; };
const row = rowFor(), lbRow = rowFor(), page = $('photoPanel');
let shown = '', picked = '';
/* With a mouse the row has arrows at its ends */
function wrap(box) {
const w = make('div', 'places-wrap');
const step = (cls, sign, way) => { const b = make('button', 'places-step ' + cls, sign); b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); b.onclick = () => box.scrollBy({ left: way * box.clientWidth * .75, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return b; };
w.append(box, step('back', '❮', -1), step('on', '❯', 1));
return w;
}
const progress = make('div', 'quiz-progress');
progress.setAttribute('role', 'img');
document.querySelector('.bird-caption-bar').after(wrap(row), progress);
$('lightboxSub').after(wrap(lbRow));

function drawPlaces(box, name, first, chosen, onPick) {
const all = birds[name]?.countries || [], pin = make('button', 'pin');
pin.innerHTML = PIN_ICON;
const tellPin = () => pin.setAttribute('aria-label', chosen || all.length === 1 ? `Show ${chosen || all[0]} on the map` : `Show all ${all.length} countries on the map`);
pin.onclick = () => window.showSpeciesOnMap(name, chosen || (all.length === 1 ? all[0] : '')); tellPin();
box.replaceChildren(pin, ...[...all].sort((a, b) => (b === first) - (a === first)).map(c => {
const n = localName(name, c), b = make('button', 'place');
b.dataset.country = c; b.setAttribute('aria-pressed', String(c === chosen));
b.append(make('small', '', c));
if (n) { const t = make('span', '', n.name); t.lang = n.tag; b.append(t); }
b.onclick = () => { chosen = chosen === c ? '' : c; markPicked(box, chosen); tellPin(); onPick(chosen); };
return b;
}));
}
/* Replaces the version that needed a button to open the names */
renderBirdNames = name => {
if (page.classList.contains('quiz-on')) return; /* the quiz has the caption now */
nameBird(name);
};
function nameBird(name) {
if (shown !== name) { shown = name; picked = ''; row.scrollLeft = 0; }
const title = () => setTitle($('dailyBirdCaption'), $('dailyBirdSub'), name, picked);
title();
drawPlaces(row, name, galleryCountry(name), picked, c => { picked = c; title(); });
}
const siteRender = renderLightbox;
renderLightbox = () => {
siteRender();
const name = lightboxList[lightboxIndex];
if (!name) return;
if (lbRow.dataset.bird !== name) { lbRow.dataset.bird = name; lbRow.scrollLeft = 0; }
drawPlaces(lbRow, name, lightboxCountry || galleryCountry(name), lbNames.picked, c => { lbNames.picked = c; setLbTitle(); });
};
[row, lbRow].forEach(box => {
/* a mouse wheel moves the row; its edge fades while there is more */
box.addEventListener('wheel', e => {
if (box.scrollWidth <= box.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
const was = box.scrollLeft; box.scrollLeft += e.deltaY; if (box.scrollLeft !== was) e.preventDefault();
}, { passive: false });
const more = () => { const w = box.parentElement; w.classList.toggle('more-right', box.scrollLeft + box.clientWidth < box.scrollWidth - 4); w.classList.toggle('more-left', box.scrollLeft > 4); };
/* or drag it with the mouse, as with a finger */
let from = null, dragged = false;
box.addEventListener('pointerdown', e => { dragged = false; if (e.pointerType === 'mouse' && e.button === 0) from = { x: e.clientX, at: box.scrollLeft }; });
window.addEventListener('pointermove', e => { if (!from) return; if (!dragged && Math.abs(e.clientX - from.x) > 5) { dragged = true; box.classList.add('dragging'); } if (dragged) box.scrollLeft = from.at - (e.clientX - from.x); });
window.addEventListener('pointerup', () => { from = null; box.classList.remove('dragging'); });
box.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
box.addEventListener('dragstart', e => e.preventDefault());
box.addEventListener('scroll', more, { passive: true }); new ResizeObserver(more).observe(box); new MutationObserver(more).observe(box, { childList: true });
});
/* a swipe along the countries must not change the photo */
['touchstart', 'touchend'].forEach(t => lbRow.addEventListener(t, e => e.stopPropagation(), { passive: true }));
new ResizeObserver(syncThumbnailHeight).observe(document.querySelector('.bird-day-main'));
/* Quiz: as soon as the bird may be named, the caption is the gallery's own. While a question is open, the row shows the round. */
document.addEventListener('quizcaption', e => {
const { bird, at, total, right } = e.detail;
page.classList.toggle('quiz-named', !!bird);
if (bird) { shown = ''; nameBird(bird); window.updateLikeButton?.(bird); return; }
progress.setAttribute('aria-label', `${right.filter(Boolean).length} of ${right.length} correct so far`);
progress.replaceChildren(...Array.from({ length: total }, (_, i) => make('span', i < right.length ? (right[i] ? 'right' : 'wrong') : i === at ? 'now' : '', i < right.length ? (right[i] ? '✓' : '✗') : String(i + 1))));
});
let quizWas = false;
new MutationObserver(() => {
const on = page.classList.contains('quiz-on'), name = birdKeys[currentBirdIndex];
if (on === quizWas) return;
quizWas = on;
if (!on && name) { page.classList.remove('quiz-named'); shown = ''; renderBirdNames(name); window.updateLikeButton?.(name); }
}).observe(page, { attributes: true, attributeFilter: ['class'] });
if (birdKeys.length) renderBirdNames(birdKeys[currentBirdIndex]);
})();
