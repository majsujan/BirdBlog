/* ================= Countries and local names =================
   One row under the bird's name: a pin for the map, then every country with the name used there. It scrolls sideways.
   The gallery and the full view both have it; the buttons stay on the photo. */
(function () {
const $ = id => document.getElementById(id);
const rowFor = () => { const r = make('div', 'places'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Countries: choose one to see the name used there'); return r; };
const row = rowFor(), lbRow = rowFor();
let shown = '', picked = '';
document.querySelector('.bird-caption-bar').after(row);
$('lightboxSub').after(lbRow);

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
if (shown !== name) { shown = name; picked = ''; row.scrollLeft = 0; }
const title = () => setTitle($('dailyBirdCaption'), $('dailyBirdSub'), name, picked);
title();
drawPlaces(row, name, galleryCountry(name), picked, c => { picked = c; title(); });
};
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
const more = () => { box.classList.toggle('more-right', box.scrollLeft + box.clientWidth < box.scrollWidth - 4); box.classList.toggle('more-left', box.scrollLeft > 4); };
box.addEventListener('scroll', more, { passive: true }); new ResizeObserver(more).observe(box); new MutationObserver(more).observe(box, { childList: true });
});
/* a swipe along the countries must not change the photo */
['touchstart', 'touchend'].forEach(t => lbRow.addEventListener(t, e => e.stopPropagation(), { passive: true }));
new ResizeObserver(syncThumbnailHeight).observe(document.querySelector('.bird-day-main'));
/* The quiz takes exactly the room that the photo, the names and the gallery had */
const page = $('photoPanel');
$('quizTab').addEventListener('click', () => { if (!page.classList.contains('quiz-on')) page.style.setProperty('--quiz-h', page.offsetHeight + 'px'); }, true);
window.addEventListener('resize', () => page.style.setProperty('--quiz-h', 'auto'));
if (birdKeys.length) renderBirdNames(birdKeys[currentBirdIndex]);
})();
