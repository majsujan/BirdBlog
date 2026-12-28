/* ================= Photo panel =================
   The app's order for the website: nothing lies on the photo. Under it: the controls, the names, every country with its
   local name, and the photos when there are several. The full view has the same panel. */
(function () {
const $ = id => document.getElementById(id);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const player = document.querySelector('.bird-day-main'), bigPhoto = $('dailyBirdImage');
const birdNow = () => birdKeys[currentBirdIndex];
let photoNow = 0, countryNow = '';
const panel = make('div', 'panel');
panel.innerHTML = `<div class="controls" role="group" aria-label="Photo controls"></div><div class="names"></div><div class="places" role="group" aria-label="Countries: choose one to see the name used there"></div><div class="strip" role="group" aria-label="Photos of this bird" hidden></div>`;
const [controls, namesRow, placesRow, strip] = panel.children;
controls.append($('surpriseBtn'), document.querySelector('.bird-day-frame .left-arrow'), $('slideshowToggle'), document.querySelector('.bird-day-frame .right-arrow'), $('expandBtn'));
namesRow.append(document.querySelector('.bird-title-group'), $('likeBtn'), $('shareBtn'));
player.append(panel);

/* All countries with their local names, and the photos when there are several: each in one line that scrolls sideways.
   The gallery and the full view both use this. */
function drawPlaces(row, name, first, picked, onPick) {
const all = birds[name]?.countries || [], pin = make('button', 'pin');
pin.innerHTML = PIN_ICON;
const tellPin = () => pin.setAttribute('aria-label', picked || all.length === 1 ? `Show ${picked || all[0]} on the map` : `Show all ${all.length} countries on the map`);
pin.onclick = () => window.showSpeciesOnMap(name, picked || (all.length === 1 ? all[0] : '')); tellPin();
row.replaceChildren(pin, ...[...all].sort((a, b) => (b === first) - (a === first)).map(c => {
const n = localName(name, c), b = make('button', 'place');
b.dataset.country = c; b.setAttribute('aria-pressed', String(c === picked));
b.append(make('small', '', c));
if (n) { const t = make('span', '', n.name); t.lang = n.tag; b.append(t); }
b.onclick = () => { picked = picked === c ? '' : c; markPicked(row, picked); tellPin(); onPick(picked); };
return b;
}));
}
function drawStrip(row, name, now, onPhoto) {
const photos = isPlaceholder(name) ? [] : birds[name]?.photos || [];
row.hidden = photos.length < 2;
row.replaceChildren(...(photos.length < 2 ? [] : photos.map((p, i) => {
const b = make('button'); b.setAttribute('aria-label', `Photo ${i + 1} of ${photos.length}`); b.setAttribute('aria-pressed', String(i === now));
b.innerHTML = `<img alt="" src="${esc(smallUrl(p.url, 160))}">`;
b.onclick = () => onPhoto(i, p);
return b;
})));
}
/* Replaces the website's own version */
renderBirdNames = name => {
if (panel.dataset.bird !== name) { panel.dataset.bird = name; photoNow = 0; countryNow = ''; placesRow.scrollLeft = strip.scrollLeft = 0; }
const title = () => setTitle($('dailyBirdCaption'), $('dailyBirdSub'), name, countryNow);
title();
drawPlaces(placesRow, name, galleryCountry(name), countryNow, c => { countryNow = c; title(); });
drawStrip(strip, name, photoNow, (i, p) => { if (slideshowRunning) stopSlideshow(); photoNow = i; bigPhoto.src = smallUrl(p.url, photoWidth()); [...strip.children].forEach((x, k) => x.setAttribute('aria-pressed', String(k === i))); });
};

/* The same panel under the photo in the full view, on a phone held upright. Held sideways, the photo gets that room and
   the website's own controls are used, so the buttons here press those and look like them. */
const upright = window.matchMedia('(orientation: portrait), (min-height: 501px)');
const lbPanel = make('div', 'panel lb-panel');
lbPanel.innerHTML = '<div class="controls" role="group" aria-label="Photo controls"></div><div class="names"><div class="bird-title-group"><span class="lb-name"></span><span class="lb-sub"></span></div></div><div class="places" role="group" aria-label="Countries: choose one to see the name used there"></div><div class="strip" role="group" aria-label="Photos of this bird" hidden></div>';
const [lbControls, lbTitle, lbPlaces, lbStrip] = lbPanel.children;
function twin(id, cls) {
const real = $(id), b = make('button', cls);
const copy = () => { b.innerHTML = real.innerHTML.replace(/ id="[^"]*"/g, ''); b.disabled = real.disabled; b.hidden = real.hidden; b.classList.toggle('playing', real.classList.contains('playing')); ['aria-label', 'aria-pressed'].forEach(a => real.hasAttribute(a) ? b.setAttribute(a, real.getAttribute(a)) : b.removeAttribute(a)); };
copy(); new MutationObserver(copy).observe(real, { attributes: true, childList: true, subtree: true, characterData: true });
b.onclick = () => real.click();
return b;
}
lbControls.append(twin('lightboxPrev', 'step'), twin('lightboxPlay', 'play'), twin('lightboxNext', 'step'));
lbTitle.append(twin('lightboxLikeBtn', 'heart'), twin('lightboxShareBtn', 'send'));
lightbox.append(lbPanel);
/* a swipe along the countries must not change the photo */
['touchstart', 'touchend'].forEach(t => lbPanel.addEventListener(t, e => e.stopPropagation(), { passive: true }));
function drawFull() {
const name = lightboxList[lightboxIndex];
if (!name) return;
if (lbPanel.dataset.bird !== name) { lbPanel.dataset.bird = name; lbPlaces.scrollLeft = lbStrip.scrollLeft = 0; }
const title = () => setTitle(lbTitle.querySelector('.lb-name'), lbTitle.querySelector('.lb-sub'), name, lbNames.picked);
title();
drawPlaces(lbPlaces, name, lightboxCountry || galleryCountry(name), lbNames.picked, c => { lbNames.picked = c; title(); setLbTitle(); });
drawStrip(lbStrip, name, lightboxPhoto, i => { stopLbSlideshow(); lightboxPhoto = i; renderLightbox(); });
const here = lbStrip.querySelector('[aria-pressed="true"]');
if (here && (here.offsetLeft < lbStrip.scrollLeft || here.offsetLeft + here.offsetWidth > lbStrip.scrollLeft + lbStrip.clientWidth)) lbStrip.scrollLeft = here.offsetLeft - 16;
fitFull();
}
/* The website sizes the photo from the height of what is under it */
function fitFull() {
const root = document.documentElement.style;
if (upright.matches && lbPanel.offsetHeight) root.setProperty('--lb-info', lbPanel.offsetHeight + 'px'); else if (!upright.matches) root.removeProperty('--lb-info');
fitLightboxImage();
}
document.addEventListener('keydown', e => { if (e.key === 'Tab') document.documentElement.classList.add('keys'); }, true);
const siteRender = renderLightbox;
renderLightbox = () => { siteRender(); drawFull(); };
new ResizeObserver(fitFull).observe(lbPanel);
upright.addEventListener('change', () => { photoGrid.hidden = true; if (lbNames.open) toggleLbCountries(false); fitFull(); });

/* Full view starts on the photo that is showing here */
function fullView() {
const name = birdNow(), n = photoNow;
if (!name || isPlaceholder(name)) return;
if (slideshowRunning) stopSlideshow();
track('expand-button');
openFullView(name);
if (n && lightboxList[lightboxIndex] === name) { lightboxPhoto = n; renderLightbox(); }
}
$('expandBtn').addEventListener('click', e => { e.stopImmediatePropagation(); fullView(); }, true);
bigPhoto.addEventListener('click', fullView);


/* A mouse wheel moves the row of countries sideways, and a chosen one stays in sight */
[placesRow, strip, lbPlaces, lbStrip].forEach(row => row.addEventListener('wheel', e => {
if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
const was = row.scrollLeft; row.scrollLeft += e.deltaY; if (row.scrollLeft !== was) e.preventDefault();
}, { passive: false }));
const fade = row => { const more = () => { row.classList.toggle('more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 4); row.classList.toggle('more-left', row.scrollLeft > 4); }; row.addEventListener('scroll', more, { passive: true }); new ResizeObserver(more).observe(row); new MutationObserver(more).observe(row, { childList: true }); };
[placesRow, lbPlaces].forEach(fade);
placesRow.after(document.querySelector('.bird-copyright'));
new ResizeObserver(syncThumbnailHeight).observe(player);
/* The quiz takes exactly the room that the photo, its panel and the gallery had */
const page = $('photoPanel');
$('quizTab').addEventListener('click', () => { if (!page.classList.contains('quiz-on')) page.style.setProperty('--quiz-h', page.offsetHeight + 'px'); }, true);
window.addEventListener('resize', () => page.style.setProperty('--quiz-h', 'auto'));
if (birdKeys.length) renderBirdNames(birdNow());
})();
