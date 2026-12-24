/* ================= DATA ================= */
const birdData = {}; /* country -> species count, filled from birding-data.json */

let birds = {};
let birdKeys = [];
let scientificNames = {};
let currentBirdIndex = 0;
let navList = []; /* species in the order the gallery is showing them: arrows, swipe and slideshow follow this */
let slideshowTimer = null;
let slideshowRunning = false;
const ICON_PLAY = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="8.5,5 19.5,12 8.5,19"/></svg>';
const ICON_PAUSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="5" width="3.5" height="14" rx="1"/><rect x="13.5" y="5" width="3.5" height="14" rx="1"/></svg>';
const SLIDE_PLACEHOLDER_MS = 1200; /* species without a real photo yet flash by quickly */
const PLACEHOLDER_MARK = 'placeholder.jpg'; /* part of the placeholder image's URL */
const SLIDE_MS = 3500; /* time per photo in the slideshow */
const preloader = new Image();
function isPlaceholder(name) {
return !!birds[name]?.photo && birds[name].photo.includes(PLACEHOLDER_MARK);
}
function preloadNext() {
const next = stepTarget(1);
  if (birds[next]?.photo) preloader.src = smallUrl(birds[next].photo, photoWidth());
}
/* The bird one step (+1 / -1) from the current one in the gallery's order, wrapping at the ends and passing over
   birds without a photo yet (those open when their thumbnail is clicked).
   If the current bird isn't in the list (it was filtered out), Next enters at the first bird and Previous at the last. */
function stepTarget(delta) {
const list = navList.length ? navList : birdKeys;
let i = list.indexOf(birdKeys[currentBirdIndex]);
if (i === -1 && delta < 0) i = 0;
const next = () => (i + delta + list.length) % list.length;
const first = list[next()];
for (let n = 0; n < list.length; n++) { i = next(); if (!isPlaceholder(list[i])) return list[i]; }
return first;
}
/* Width to request for the big photo: sharp on this screen, not larger than needed */
function photoWidth() {
const w = document.querySelector('.bird-day-frame').clientWidth * (window.devicePixelRatio || 1);
return Math.min(1600, Math.max(800, Math.ceil(w / 400) * 400));
}
/* Cookieless click statistics via GoatCounter (does nothing if GoatCounter is blocked) */
function track(name) {
try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: name, event: true }); } catch (e) {}
}
/* birds.json may give a species either a single "photo" (old format) or a "photos" array
  whose items are URL strings or {url, place, date} objects. */
function normalizeBirds(data) {
for (const b of Object.values(data)) {
const raw = Array.isArray(b.photos) && b.photos.length ? b.photos : (b.photo ? [b.photo] : []);
b.photos = raw.map(p => typeof p === 'string' ? { url: p } : p).filter(p => p && p.url);
b.photo = b.photos[0]?.url;
/* countries may be a string ("Norway"), "Norway, Sweden", or an array: always make it an array */
b.countries = Array.isArray(b.countries) ? b.countries
  : typeof b.countries === 'string' ? b.countries.split(/[,;]/).map(s => s.trim()).filter(Boolean)
  : [];
}
return data;
}
/* Smaller ImageKit rendition (width in px) for thumbnails and the big photo; other hosts are returned unchanged */
function smallUrl(url, w = 120) {
return url.includes('ik.imagekit.io') && !/[?&]tr=/.test(url)
? url + (url.includes('?') ? '&' : '?') + 'tr=w-' + w : url;
}
/* ================= LOCAL NAMES =================
   local-names.json: {"tags": {country: language tag}, "names": {bird: {country: [name, pronunciation]}}} */
let localNames = { tags: {}, names: {} };
function localName(bird, country) {
const v = localNames.names[bird]?.[country];
if (!v) return null;
const tag = v[2] || localNames.tags[country] || '';   /* v[2]: a fallback name in another language */
return { name: v[0].charAt(0).toLocaleUpperCase(tag || undefined) + v[0].slice(1), say: v[1] || '', tag };
}
/* ================= SEARCH =================
   One search for the gallery and Explore: English, scientific and local names, and countries.
   Accents, apostrophes, hyphens and grey/gray make no difference. */
const foldText = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l').replace(/ß/g, 'ss');
const searchKey = t => foldText(t).replace(/['’‘`´]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().replace(/(^| )grey/g, '$1gray');
const nameKeys = new Map(), countryKeys = new Map(); /* emptied when names arrive */
function birdKeysFor(bird) {
if (!nameKeys.has(bird)) nameKeys.set(bird, {
en: ' ' + searchKey(bird),
other: [scientificNames[bird] || '', ...Object.values(localNames.names[bird] || {}).flatMap(v => [v[0], v[1] || ''])].map(searchKey).join('\n')
});
return nameKeys.get(bird);
}
/* Does the text start a word of the country's name, or of another name for it (UK, Czechia)? */
function matchesCountry(country, q) {
if (!countryKeys.has(country)) countryKeys.set(country, [country, ...(NAME_GROUPS.find(g => g.includes(country)) || [])].map(n => ' ' + searchKey(n)));
return countryKeys.get(country).some(k => k.includes(' ' + q));
}
/* Birds are listed for a country from three letters, or for a complete short name such as UK */
const seenIn = (bird, q) => (birds[bird]?.countries || []).some(c => matchesCountry(c, q) && (q.length > 2 || countryKeys.get(c).includes(' ' + q)));
/* Best matches first: English name, then scientific and local names, then birds seen in that country.
   Nothing found for the whole text? Then every word may match on its own, as in "norway owl". */
function searchBirds(names, text) {
const q = searchKey(text);
if (!q) return names;
const wholeCountry = Object.keys(birdData).some(c => matchesCountry(c, q) && countryKeys.get(c).includes(' ' + q)); /* a complete country name beats letters inside a bird's name */
const rank = n => { const k = birdKeysFor(n); return k.en.includes(' ' + q) ? 0 : !wholeCountry && (k.en.includes(q) || k.other.includes(q)) ? 1 : seenIn(n, q) ? 2 : 3; };
const found = names.map(n => [n, rank(n)]).filter(x => x[1] < 3).sort((a, b) => a[1] - b[1]).map(x => x[0]);
const words = q.split(' ');
if (found.length || words.length < 2) return found;
return names.filter(n => { const k = birdKeysFor(n); return words.every(w => k.en.includes(w) || k.other.includes(w) || seenIn(n, w)); });
}
/* The country the gallery is filtered by, if this bird was seen there */
function galleryCountry(bird) {
const c = document.getElementById('countryFilter').value;
return c && (birds[bird]?.countries || []).includes(c) ? c : '';
}
/* The one country that matters for this bird: the gallery's filter, or the only place it was seen. '' = several */
function soleCountry(bird) {
const all = birds[bird]?.countries || [];
return galleryCountry(bird) || (all.length === 1 ? all[0] : '');
}
/* Title line: English and scientific name, or the chosen country's name and its pronunciation */
function setTitle(titleEl, subEl, bird, country = '') {
const n = country && localName(bird, country);
titleEl.textContent = n ? n.name : bird;
titleEl.lang = n ? n.tag : 'en';
subEl.textContent = n && n.say ? n.say : scientificNames[bird] || '';
subEl.classList.toggle('is-sci', !(n && n.say));
}
const PIN_ICON = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
function make(tag, cls, text) { const e = document.createElement(tag); if (tag === 'button') e.type = 'button'; if (cls) e.className = cls; if (text) e.textContent = text; return e; }
function pinButton(bird, only = '') {
const b = make('button', only ? 'name-pin with-label' : 'name-pin');
const n = (birds[bird]?.countries || []).length;
b.innerHTML = PIN_ICON;
if (only) b.append(make('span', '', only));
b.setAttribute('aria-label', only ? `Show ${only} on the map` : `Show all ${n} countries on the map`);
b.dataset.tip = '';
b.onclick = () => window.showSpeciesOnMap(bird, only);
return b;
}
/* One clickable country. "state.picked" is the country whose name is in the title; clicking it again brings English back.
   Countries without a local name, such as the United Kingdom, show English. */
function countryChip(c, state, onPick) {
const b = make('button', '', c);
b.dataset.country = c;
b.setAttribute('aria-pressed', String(c === state.picked));
b.onclick = () => { state.picked = state.picked === c ? '' : c; onPick(state.picked); };
return b;
}
function markPicked(box, picked) { box.querySelectorAll('[data-country]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.country === picked))); }
/* Fades the last line while there is more to scroll to */
function watchScroll(box) {
const mark = () => box.classList.toggle('more-below', box.scrollHeight - box.clientHeight - box.scrollTop > 4);
box.onscroll = mark;
mark();
}
/* Draws up to three countries, fewer if they don't fit on one line; returns how many */
function drawFitting(chips, all, chip, others = () => {}) {
let n = Math.min(3, all.length);
const draw = () => { chips.replaceChildren(...all.slice(0, n).map(chip)); others(all.length - n); };
chips.classList.remove('all', 'more-below');
draw();
while (n > 1 && chips.scrollWidth > chips.clientWidth + 1) { n--; draw(); }
return n;
}
/* Countries strip in the gallery: the first two or three countries, then "+N more", which opens the rest */
function fillNamePanel(box, bird, onPick) {
const all = birds[bird]?.countries || [], state = { picked: '' };
const panel = make('div', 'name-panel'), chips = make('div', 'name-chips');
const chip = c => countryChip(c, state, picked => { markPicked(chips, picked); onPick(picked); });
panel.append(pinButton(bird), chips);
box.replaceChildren(panel);
drawFitting(chips, all, chip, left => {
if (!left) return;
const more = make('button', '', `+${left} more`);
more.setAttribute('aria-label', `Show ${left} more countries`);
more.onclick = () => { const at = all.length - left; chips.classList.add('all'); chips.replaceChildren(...all.map(chip)); watchScroll(chips); chips.children[at].focus({ preventScroll: true }); };
chips.append(more);
});
}
/* Buttons on a photo move up so an open strip does not cover them; on a low photo the arrows move up too */
function liftControls(frame, strip) {
const h = strip ? strip.offsetHeight : 0;
if (h) frame.style.setProperty('--fab-bottom', `${h + 8}px`); else frame.style.removeProperty('--fab-bottom');
const low = h && frame.clientHeight < 340;
frame.querySelectorAll('.nav-arrow').forEach(a => { a.style.top = low ? `calc(50% - ${Math.round(h / 2)}px)` : ''; });
}
/* Everything under the gallery photo.
   Several countries: starts in English, and the strip lets you choose a country.
   One country (seen in one only, or the gallery is filtered): the language button itself switches between English and the
   local name, and the strip just holds the pin for that country. It stays switched while you browse. */
function renderBirdNames(bird) {
const title = document.getElementById('dailyBirdCaption'), sub = document.getElementById('dailyBirdSub'), box = document.getElementById('drawerNames');
const button = document.getElementById('birdInfoToggle'), only = soleCountry(bird), on = button.classList.contains('open');
if (only) {
setTitle(title, sub, bird, on ? only : '');
const panel = make('div', 'name-panel');
panel.append(pinButton(bird, only));
box.replaceChildren(panel);
button.setAttribute('aria-label', !localName(bird, only) ? 'Country' : on ? 'Show the English name' : 'Show the local name');
return;
}
setTitle(title, sub, bird);
fillNamePanel(box, bird, country => setTitle(title, sub, bird, country));
button.setAttribute('aria-label', 'Countries and local names');
}

/* Newest first by first-seen date ("first" in birds.json, never shown on the page); species without one go last */
function byNewest(a, b) {
return (b[1].first || '').localeCompare(a[1].first || '') || a[0].localeCompare(b[0]);
}
/* Open a bird straight from the address, e.g. birdblog-majsujan.eu/#Black-throated-Thrush (the RSS feed links this way) */
const slug = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/* The address follows the bird on screen, so it can be copied, bookmarked or shared */
function setBirdUrl(name) {
try { history.replaceState(null, '', '#' + slug(name)); } catch (e) {} /* a browser may refuse very frequent changes */
}
function openBirdFromHash() {
let h = location.hash.slice(1);
if (!h) return false;
try { h = decodeURIComponent(h); } catch (e) {}
const want = slug(h);
const name = birdKeys.find(n => slug(n) === want);
if (!name || !birds[name].photo) return false;
currentBirdIndex = birdKeys.indexOf(name);
showBird(name, birds[name].photo);
return true;
}
window.addEventListener('hashchange', openBirdFromHash);
/* ================= LOADING =================
   1. birds.json: the first photo and the gallery. 2. Once that photo is there: names, numbers and the globe.
   3. The large file with outlines of regions without records: when the globe is on screen or a country is opened. */
let releaseMap;
const firstPhoto = new Promise(done => { releaseMap = done; });
const getJson = (url, options) => fetch(url, options).then(r => { if (!r.ok) throw Error(url + ' ' + r.status); return r.json(); });
['load', 'error'].forEach(e => document.getElementById('dailyBirdImage').addEventListener(e, () => releaseMap(), { once: true }));
setTimeout(() => releaseMap(), 6000); /* never wait longer than this */
let recordedData = null, coverageAsked = false;

const galleryReady = window.birdsRequest.then(gallery => {
birds = normalizeBirds(gallery);
birdKeys = Object.keys(birds);
initApp();
});
galleryReady.catch(error => {
document.getElementById('dailyBirdCaption').textContent = 'The photos could not load. Please refresh the page.';
releaseMap();
console.error(error);
});

firstPhoto.then(() => Promise.all([
getJson('birding-data.json', { cache: 'no-cache' }),
getJson('local-names.json', { cache: 'no-cache' }).catch(() => null), /* if missing, the page simply shows no local names */
galleryReady.catch(() => null)
])).then(([data, local]) => {
if (local && local.names) localNames = local;
recordedData = data;
scientificNames = data.scientificNames || {};
nameKeys.clear(); countryKeys.clear();
Object.keys(birdData).forEach(k => delete birdData[k]);
Object.entries(data.countries).forEach(([c, ids]) => birdData[c] = ids.length);
nameCache.clear();
useRegions();
renderBirdList();
if (birdKeys.length) renderBirdNames(birdKeys[currentBirdIndex]);
const search = document.getElementById('birdSearch');
if (search.value) search.dispatchEvent(new Event('input')); /* typed before the names were there */
new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); loadRegionalCoverage(); } }).observe(document.getElementById('mapStage'));
}).catch(error => {
document.getElementById('birdListCount').textContent = 'The species list could not load. Please refresh the page.';
console.error(error);
});

function useRegions() {
regionsData = withRegionalCoverage(recordedData);
regionByCode = Object.fromEntries(regionsData.regions.map(r => [r.id, r]));
globeRegions = null;
if (globeProjection) drawCountryGlobe();
}
/* If this file is missing, the map still works with only the regions you have visited */
function loadRegionalCoverage() {
if (coverageAsked || !recordedData) return;
coverageAsked = true;
getJson('regional-coverage.json').then(c => { if (c && c.regions && c.boundaries) { regionalCoverage = c; useRegions(); } }).catch(() => { coverageAsked = false; });
}

function initApp() {
if (!openBirdFromHash()) showBirdOfTheDay();
loadThumbnails([...Object.entries(birds)].sort(byNewest));

const countryFilter = document.getElementById("countryFilter");
const countries = [...new Set(Object.values(birds).flatMap(b => b.countries || []))].sort();
countryFilter.innerHTML = '<option value="" data-label="Country">All countries</option>';
countries.forEach(country => {
const option = document.createElement("option");
option.value = country;
option.textContent = country;
countryFilter.appendChild(option);
});
}

/* ================= BIRD OF THE DAY + NAVIGATION ================= */
/* One shared featured bird per calendar day in Europe/Oslo. */
function dailyBirdName(date=new Date()) {
 const pool=birdKeys.filter(name=>birds[name]?.photo&&!isPlaceholder(name));
 if(!pool.length)return null;
 const hash=name=>{let value=2166136261;for(let i=0;i<name.length;i++){value^=name.charCodeAt(i);value=Math.imul(value,16777619);}return value>>>0;};
 pool.sort((a,b)=>hash(a)-hash(b)||(a<b?-1:a>b?1:0));
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 const day=Math.floor(Date.UTC(Number(values.year),Number(values.month)-1,Number(values.day))/86400000);
 return pool[((day%pool.length)+pool.length)%pool.length];
}
function showBirdOfTheDay() {
 const name=dailyBirdName();if(!name)return;
 currentBirdIndex=birdKeys.indexOf(name);
 showBird(name,birds[name].photo,false); /* on arrival the thumbnail list stays at the top (newest) */
}

document.getElementById("expandBtn").addEventListener("click", () => {
track("expand-button");
if (slideshowRunning) stopSlideshow();
openFullView(birdKeys[currentBirdIndex]);
});
/* Full view opens on the gallery's list, so its arrows and slideshow follow the thumbnails */
function openFullView(name) {
const base = navList.length ? navList : birdKeys;
showSpecies(name, base.includes(name) ? base : [name, ...base], document.getElementById('countryFilter').value);
if (lightbox.style.display === 'flex') lightboxFromGallery = true;
}

function showBird(name, url, reveal = true) {
const img = document.getElementById("dailyBirdImage");
img.style.opacity = "0";
if (reveal) setBirdUrl(name); /* the bird of the day keeps the plain address */

setTimeout(() => {
img.src = smallUrl(url, photoWidth());
img.alt = name;
renderBirdNames(name);

document.getElementById("expandBtn").hidden = isPlaceholder(name);
if (typeof window.updateLikeButton === 'function') window.updateLikeButton(name);
img.style.opacity = "1";
preloadNext();

document.querySelectorAll("#thumbnailGallery img").forEach(t => {
t.parentElement.classList.toggle("thumbnail-active", t.alt === name);
});
if (reveal) revealActiveThumbnail();
}, 50);
}

/* Turned the phone or made the window larger: fetch a sharper photo if this one is now too small */
window.addEventListener('resize', () => {
const img = document.getElementById('dailyBirdImage'), url = birds[birdKeys[currentBirdIndex]]?.photo;
const has = Number((img.src.match(/tr=w-(\d+)/) || [])[1]);
if (url && has && photoWidth() > has) img.src = smallUrl(url, photoWidth());
});

/* Keep the highlighted thumbnail visible in the thumbnail panel (scrolls only the panel, never the page) */
function revealActiveThumbnail() {
const panel = document.getElementById("thumbnailPanel");
const active = document.querySelector("#thumbnailGallery .thumbnail-active");
if (!panel || !active || panel.clientHeight === 0) return;
const p = panel.getBoundingClientRect(), a = active.getBoundingClientRect();
if (a.top >= p.top && a.bottom <= p.bottom) return; /* already fully in view */
const target = panel.scrollTop + (a.top - p.top) - (p.height - a.height) / 2; /* centre it */
const far = Math.abs(target - panel.scrollTop) > p.height * 3; /* long jump (e.g. Surprise me): no animation */
panel.scrollTo({ top: Math.max(0, target), behavior: far ? "auto" : "smooth" });
}

function goToName(name, direction) {
currentBirdIndex = birdKeys.indexOf(name);
showBird(name, birds[name].photo);
animateSwipeDots(direction);
}
function goTo(index, direction) {
goToName(birdKeys[(index + birdKeys.length) % birdKeys.length], direction);
}

function navigateBird(direction) {
if (slideshowRunning) stopSlideshow();
goToName(stepTarget(direction), direction);
}

function animateSwipeDots(direction) {
const dot = document.querySelector(direction > 0 ? ".right-dot" : ".left-dot");
if (!dot) return;
dot.classList.add("swipe-active");
setTimeout(() => dot.classList.remove("swipe-active"), 250);
}

/* Slideshow */
function scheduleNextSlide() {
const delay = isPlaceholder(birdKeys[currentBirdIndex]) ? SLIDE_PLACEHOLDER_MS : SLIDE_MS;
slideshowTimer = setTimeout(() => {
if (!slideshowRunning) return;
goToName(stepTarget(1), 1);
scheduleNextSlide();
}, delay);
}

function startSlideshow() {
if (slideshowRunning) return;
slideshowRunning = true;
track('slideshow-start');
const btn = document.getElementById("slideshowToggle");
btn.innerHTML = ICON_PAUSE;
btn.classList.add("playing");
btn.setAttribute("aria-label", "Pause slideshow");
scheduleNextSlide();
}

function stopSlideshow() {
slideshowRunning = false;
clearTimeout(slideshowTimer);
slideshowTimer = null;
const btn = document.getElementById("slideshowToggle");
btn.innerHTML = ICON_PLAY;
btn.classList.remove("playing");
btn.setAttribute("aria-label", "Start slideshow");
}

document.getElementById("slideshowToggle").addEventListener("click", e => {
e.stopPropagation();
slideshowRunning ? stopSlideshow() : startSlideshow();
});

document.addEventListener("visibilitychange", () => {
if (document.hidden && slideshowRunning) stopSlideshow();
});

/* Surprise me: jump to a random species that has a real photo */
(function () {
const btn = document.getElementById("surpriseBtn");
btn.addEventListener("click", () => {
const pool = birdKeys
.map((k, i) => i)
.filter(i => i !== currentBirdIndex && !isPlaceholder(birdKeys[i]));
if (!pool.length) return;
track("surprise");
if (slideshowRunning) stopSlideshow();
const pick = pool[Math.floor(Math.random() * pool.length)];
/* Reset the gallery to a fresh Random order with no search or country filter,
   so Next/Previous carry on from this bird in the order the thumbnails now show */
document.getElementById("birdSearch").value = "";
document.getElementById("countryFilter").value = "";
const sortSel = document.getElementById("birdSort");
sortSel.value = "random";
sortSel.dispatchEvent(new Event("change"));
goTo(pick, 1);
btn.classList.add("rolling");
setTimeout(() => btn.classList.remove("rolling"), 500);
/* permanently hide the label after first use */
btn.querySelector(".surprise-label").style.display = "none";
});
})();

/* Swipe on the big photo */
(function () {
const frame = document.querySelector(".bird-day-frame");
let startX = 0, startY = 0;
frame.addEventListener("touchstart", e => {
startX = e.changedTouches[0].screenX;
startY = e.changedTouches[0].screenY;
});
frame.addEventListener("touchend", e => {
const endX = e.changedTouches[0].screenX;
const endY = e.changedTouches[0].screenY;
if (Math.abs(endX - startX) < Math.abs(endY - startY)) return;
const SWIPE_THRESHOLD = 60;
if (endX < startX - SWIPE_THRESHOLD) navigateBird(1);
else if (endX > startX + SWIPE_THRESHOLD) navigateBird(-1);
});
})();

/* Left/right arrow keys */
document.addEventListener("keydown", e => {
const tag = e.target.tagName;
if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
if (e.target.closest && e.target.closest("#mapTools")) return; /* globe arrows rotate the globe */
if (lightbox.style.display === "flex") return;
if (e.key === "ArrowLeft") navigateBird(-1);
if (e.key === "ArrowRight") navigateBird(1);
});

/* ================= THUMBNAILS ================= */
function shuffleArray(arr) {
const a = [...arr];
for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
return a;
}

function loadThumbnails(list = Object.entries(birds)) {
const gallery = document.getElementById("thumbnailGallery");
gallery.innerHTML = "";
navList = list.map(([name]) => name);

list.forEach(([name, data]) => {
const wrapper = document.createElement("div");
wrapper.style = "position:relative; width:100%; aspect-ratio:16 / 9; cursor:pointer; overflow:hidden; border-radius:4px; background:#e8e8e8;";
if (name === birdKeys[currentBirdIndex]) wrapper.classList.add("thumbnail-active");

const thumb = document.createElement("img");
thumb.loading = "lazy";
thumb.decoding = "async";
thumb.fetchPriority = "low"; /* the big photo goes first */
thumb.src = smallUrl(data.photo, 400);
thumb.alt = name;
thumb.style = "display:block; width:100%; height:100%; object-fit:cover; border-radius:4px; box-shadow:0 1px 4px rgba(0,0,0,0.18); transition:transform 0.2s ease;";

const label = document.createElement("div");
label.textContent = name;
label.style = "position:absolute; bottom:0; left:0; width:100%; background:rgba(0,0,0,0.5); color:white; font-size:12px; padding:4px 6px; box-sizing:border-box; text-align:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; opacity:0; transform:translateY(100%); transition:opacity 0.2s ease, transform 0.2s ease;";

wrapper.appendChild(thumb);
wrapper.appendChild(label);
if (data.photos && data.photos.length > 1) {
const badge = document.createElement("div");
badge.className = "photo-badge";
badge.textContent = `+${data.photos.length - 1}`;
wrapper.appendChild(badge);
}

wrapper.onmouseenter = () => {
thumb.style.transform = "scale(1.05)";
label.style.opacity = "1";
label.style.transform = "translateY(0)";
};
wrapper.onmouseleave = () => {
thumb.style.transform = "scale(1)";
label.style.opacity = "0";
label.style.transform = "translateY(100%)";
};
wrapper.onclick = () => {
currentBirdIndex = birdKeys.indexOf(name);
showBird(name, data.photo);
};

gallery.appendChild(wrapper);
});
}

/* Search, sort and country filter */
(function () {
const searchBox = document.getElementById("birdSearch");
const sortBox = document.getElementById("birdSort");
const countryBox = document.getElementById("countryFilter");
const panel = document.getElementById("thumbnailPanel");
const toggleBtn = document.getElementById("toggleGalleryBtn");

function updateGallery() {
let list = Object.entries(birds);
if (countryBox.value) list = list.filter(([, d]) => (d.countries || []).includes(countryBox.value));
document.getElementById("thumbnailControls").classList.toggle("has-country", !!countryBox.value);

if (sortBox.value === "recent") {
list.sort(byNewest);
} else if (sortBox.value === "alpha") {
list.sort((a, b) => a[0].localeCompare(b[0]));
} else if (sortBox.value === "random") {
list = shuffleArray(list);
}
list = searchBirds(list.map(([name]) => name), searchBox.value).map(name => [name, birds[name]]); /* best matches first, otherwise in the chosen order */
loadThumbnails(list);
if (!list.length) document.getElementById("thumbnailGallery").innerHTML = '<p class="gallery-empty" style="grid-column:1/-1">No birds found. Try another name' + (countryBox.value ? ' or choose All countries' : '') + '.</p>';
document.getElementById("thumbnailPanel").scrollTop = 0; /* a new sort/search starts at the top */
}

sortBox.addEventListener("change", updateGallery);
countryBox.addEventListener("change", updateGallery);
/* The names on offer follow the country filter */
[countryBox, sortBox].forEach(box => box.addEventListener("change", () => { const name = birdKeys[currentBirdIndex]; if (name) renderBirdNames(name); }));
searchBox.addEventListener("input", updateGallery);

/* Search icon opens/closes the search box */
document.getElementById("searchToggle").addEventListener("click", () => {
searchBox.classList.toggle("collapsed-search");
document.getElementById("thumbnailControls").classList.toggle("searching", !searchBox.classList.contains("collapsed-search"));
if (!searchBox.classList.contains("collapsed-search")) {
searchBox.focus();
} else {
searchBox.value = "";
searchBox.dispatchEvent(new Event("input"));
}
});

/* After a click anywhere in the gallery the keyboard scrolls it: up/down, Page Up/Down, Home, End, space */
document.querySelector(".thumbnail-column").addEventListener("click", e => {
if (e.detail > 0 && !e.target.closest("input, button")) panel.focus({ preventScroll: true });
});
[sortBox, countryBox].forEach(box => box.addEventListener("change", () => { if (document.activeElement?.closest(".menu-list")) panel.focus({ preventScroll: true }); }));

/* Collapse / expand gallery on small screens */
toggleBtn.addEventListener("click", () => {
panel.classList.toggle("collapsed");
toggleBtn.textContent = panel.classList.contains("collapsed") ? "+" : "−";
});

})();

/* Sort and country menus: styled like the map search list; the hidden selects hold the state */
(function () {
function setup(menuId, selectId) {
const menu = document.getElementById(menuId);
const btn = menu.querySelector('.menu-btn');
const label = menu.querySelector('.menu-label');
const list = menu.querySelector('.menu-list');
const sel = document.getElementById(selectId);
const purpose = btn.getAttribute('aria-label');
function sync() { const o = sel.options[sel.selectedIndex]; if (!o) return; label.textContent = o.dataset.label || o.textContent; btn.setAttribute('aria-label', `${purpose}: ${o.textContent}`); }
function close() { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
function open() {
list.innerHTML = '';
[...sel.options].forEach(o => {
const li = document.createElement('li');
const b = document.createElement('button');
b.type = 'button';
b.textContent = o.textContent;
if (o.value === sel.value) b.className = 'current';
b.addEventListener('click', () => { sel.value = o.value; sel.dispatchEvent(new Event('change')); sync(); close(); });
li.appendChild(b);
list.appendChild(li);
});
list.hidden = false;
btn.setAttribute('aria-expanded', 'true');
}
btn.addEventListener('click', e => { e.stopPropagation(); list.hidden ? open() : close(); });
document.addEventListener('click', e => { if (!menu.contains(e.target)) close(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
sel.addEventListener('change', sync);
return sync;
}
const syncSort = setup('sortMenu', 'birdSort');
const syncCountry = setup('countryMenu', 'countryFilter');
document.getElementById('birdSort').addEventListener('change', syncCountry);
syncSort(); syncCountry();
})();

/* Keep the thumbnail column the same height as the big photo on desktop */
function syncThumbnailHeight() {
const thumbSide = document.querySelector(".thumbnail-column");
const photoSide = document.querySelector(".bird-day-main");
if (!thumbSide || !photoSide) return;
thumbSide.style.height = window.innerWidth <= 1024 ? "" : `${photoSide.getBoundingClientRect().height}px`;
}
window.addEventListener("load", syncThumbnailHeight);
window.addEventListener("resize", syncThumbnailHeight);
document.getElementById("dailyBirdImage").addEventListener("load", syncThumbnailHeight);

/* Bird info drawer */
(function () {
const btn = document.getElementById("birdInfoToggle");
const drawer = document.getElementById("birdInfoDrawer");
const liftPhotoControls = () => liftControls(document.querySelector(".bird-day-frame"), drawer.classList.contains("open") ? drawer : null);
new ResizeObserver(liftPhotoControls).observe(drawer);
btn.addEventListener("click", () => {
const open = drawer.classList.toggle("open");
btn.classList.toggle("open", open);
btn.setAttribute("aria-expanded", String(open));
liftPhotoControls();
const name = birdKeys[currentBirdIndex];
if (name) renderBirdNames(name); /* closing brings the English name back */
});
})();

/* ================= LIGHTBOX ================= */
const lightbox = document.getElementById('lightbox');
let lightboxList = [];
let lightboxIndex = 0;
let lightboxPhoto = 0;
let lightboxCountry = ''; /* opened from one country's list: only that country's name is shown */
const lightboxPreloader = new Image();
const LB_IMG_W = 2400;       /* largest rendition requested for the full view */
const LB_MAX_UPSCALE = 1;    /* 1 = never enlarge: low-resolution originals stay smaller on big screens so they don't look soft. Raise it (e.g. 1.5) to let them grow a little. */
const lbImg = document.getElementById('lightboxImage');
let lbOpener = null;
let lbAddress = ''; /* the address before the full view was opened */

/* Fit the photo inside the stage (never cropped). Large photos are scaled down to fit; small ones keep their natural size (see LB_MAX_UPSCALE). */
function fitLightboxImage() {
if (lightbox.style.display !== 'flex' || !lbImg.naturalWidth) return;
const root = getComputedStyle(document.documentElement), box = getComputedStyle(lightbox);
const n = v => parseFloat(v) || 0;
const availW = lightbox.clientWidth - 2 * n(root.getPropertyValue('--lb-side'));
const availH = lightbox.clientHeight - n(box.paddingTop) - n(root.getPropertyValue('--lb-info')) - 2 * n(root.getPropertyValue('--lb-gap'));
if (availW <= 0 || availH <= 0) return;
const scale = Math.min(availW / lbImg.naturalWidth, availH / lbImg.naturalHeight, LB_MAX_UPSCALE);
lbImg.style.width = Math.floor(lbImg.naturalWidth * scale) + 'px';
lbImg.style.height = Math.floor(lbImg.naturalHeight * scale) + 'px';
}
lbImg.addEventListener('load', fitLightboxImage);
window.addEventListener('resize', fitLightboxImage);

/* Countries under the title in the full view. Up to three show, then "+N more":
   on larger screens the line itself opens (two lines high at most), on an upright phone the others open under the photo.
   Opened from one country's list, the bird's name in that country is shown instead. */
const uprightPhone = window.matchMedia('(max-width: 700px) and (min-height: 501px)');
const lbNames = { bird: '', picked: '', open: false };
function setLbTitle() { setTitle(document.getElementById('lightboxCaption'), document.getElementById('lightboxScientific'), lbNames.bird, lbNames.picked); }
function layoutLbCountries() {
const bird = lightboxList[lightboxIndex], all = birds[bird]?.countries || [];
const line = document.getElementById('lightboxCountries'), more = document.getElementById('lightboxMoreCountries'), tray = document.getElementById('lightboxCountryOverlay');
const only = all.includes(lightboxCountry) ? lightboxCountry : '';
more.hidden = true;
tray.hidden = true;
if (only) {
const n = localName(bird, only), text = make('span');
if (n) { const b = make('b', '', n.name); b.lang = n.tag; text.append(b, n.say ? ` (${n.say})` : ''); } else text.textContent = only;
line.classList.remove('all', 'more-below');
line.replaceChildren(text);
return;
}
const chip = c => countryChip(c, lbNames, picked => { [line, tray].forEach(x => markPicked(x, picked)); setLbTitle(); });
const label = left => { more.hidden = !left; more.textContent = lbNames.open ? 'Less' : `+${left} more`; more.setAttribute('aria-expanded', String(lbNames.open)); };
const wasOpen = lbNames.open;
lbNames.open = false;
const n = drawFitting(line, all, chip, label);
lbNames.open = wasOpen && n < all.length;
if (!lbNames.open) return;
label(all.length - n);
if (uprightPhone.matches) {
const rest = make('div', 'name-chips all');
rest.append(...all.slice(n).map(chip));
tray.replaceChildren(rest);
tray.hidden = false;
watchScroll(rest);
} else {
line.classList.add('all');
line.replaceChildren(...all.map(chip));
watchScroll(line);
}
}
function toggleLbCountries(open) {
lbNames.open = open;
if (open) photoGrid.hidden = true;
layoutLbCountries();
/* the chosen country is out of sight again: back to English */
if (!open && lbNames.picked && !document.querySelector('#lightboxCountries [aria-pressed="true"]')) { lbNames.picked = ''; setLbTitle(); }
}
window.addEventListener('resize', () => { if (lightbox.style.display === 'flex') layoutLbCountries(); });

function renderLightbox() {
const name = lightboxList[lightboxIndex];
const bird = birds[name] || {};
const photos = bird.photos || [];
if (lightboxPhoto >= photos.length) lightboxPhoto = 0;
const current = photos[lightboxPhoto] || { url: bird.photo };
const img = document.getElementById('lightboxImage');
img.src = smallUrl(current.url, LB_IMG_W);
if (img.complete) fitLightboxImage();
img.alt = photos.length > 1 ? `${name} (photo ${lightboxPhoto + 1} of ${photos.length})` : name;
setBirdUrl(name);
if (lbNames.bird !== name) Object.assign(lbNames, { bird: name, picked: '', open: false });
setLbTitle();
if (typeof window.updateLightboxLike === 'function') window.updateLightboxLike(name);
const countries = bird.countries || [];
layoutLbCountries();
document.getElementById('lightboxMeta').textContent = [current.place, current.date].filter(Boolean).join(' · ');
const single = lightboxList.length < 2;
document.getElementById('lightboxPrev').hidden = single;
document.getElementById('lightboxNext').hidden = single;
document.getElementById('lightboxControls').hidden = single && photos.length < 2;

/* A single compact pager lives in the info bar; the photo grid is opened on demand. */
const pager = document.getElementById('lightboxPager');
pager.hidden = photos.length < 2;
pager.innerHTML = `<span>Photo ${lightboxPhoto + 1}/${photos.length}</span><svg viewBox="0 0 13 13" aria-hidden="true"><path d="M0 0h5.5v5.500H0zM7.500 0H13v5.500H7.500zM0 7.500h5.500V13H0zM7.500 7.500H13V13H7.500z"/></svg>`;
pager.setAttribute('aria-label', `Choose a photo, ${lightboxPhoto + 1} of ${photos.length}`);
const grid = document.getElementById('lightboxPhotoGrid');
grid.replaceChildren();
photos.forEach((photo, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = i === lightboxPhoto ? 'active' : '';
  b.setAttribute('aria-label', `Photo ${i + 1} of ${photos.length}`);
  b.setAttribute('aria-current', i === lightboxPhoto ? 'true' : 'false');
  const t = document.createElement('img'); t.src = smallUrl(photo.url, 240); t.alt = '';
  const label = document.createElement('span'); label.textContent = `${i + 1}/${photos.length}`;
  b.append(t, label);
  b.onclick = () => { stopLbSlideshow(); lightboxPhoto = i; const at = grid.scrollLeft; renderLightbox(); grid.scrollLeft = at; grid.children[i]?.focus({ preventScroll: true }); }; /* stays open to pick another */
  grid.appendChild(b);
});
lightboxPreloader.src = photos.length > 1 ? smallUrl(photos[(lightboxPhoto + 1) % photos.length].url, LB_IMG_W) : '';
}

/* Slideshow in the full view: each photo of a bird in turn, then the next bird in the list */
let lightboxFromGallery = false; /* opened from the gallery (not from the map list)? then closing syncs the gallery to the last bird viewed */
const LB_SLIDE_MS = 4000;
let lbPlaying = false, lbTimer = null;
function setLbButton() {
const b = document.getElementById('lightboxPlay');
b.innerHTML = lbPlaying ? ICON_PAUSE : ICON_PLAY;
b.classList.toggle('playing', lbPlaying);
b.setAttribute('aria-label', lbPlaying ? 'Pause slideshow' : 'Start slideshow');
}
function lbSchedule() {
lbTimer = setTimeout(() => {
if (!lbPlaying) return;
const n = (birds[lightboxList[lightboxIndex]]?.photos || []).length;
if (lightboxPhoto + 1 < n) lightboxPhoto++;
else {
  let guard = 0;
  do { lightboxIndex = (lightboxIndex + 1) % lightboxList.length; } while (isPlaceholder(lightboxList[lightboxIndex]) && ++guard < lightboxList.length); /* skip species without a real photo, like the main slideshow */
  lightboxPhoto = 0;
}
renderLightbox();
lbSchedule();
}, LB_SLIDE_MS);
}
function startLbSlideshow() {
if (lbPlaying) return;
lbPlaying = true;
track('lightbox-slideshow-start');
setLbButton();
lbSchedule();
}
function stopLbSlideshow() {
lbPlaying = false;
clearTimeout(lbTimer);
lbTimer = null;
setLbButton();
}
document.getElementById('lightboxPlay').addEventListener('click', e => {
e.stopPropagation();
lbPlaying ? stopLbSlideshow() : startLbSlideshow();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && lbPlaying) stopLbSlideshow(); });
setLbButton();

const photoGrid = document.getElementById('lightboxPhotoGrid');
const countryOverlay = document.getElementById('lightboxCountryOverlay');
const photoPager = document.getElementById('lightboxPager');
const countriesTrigger = document.getElementById('lightboxMoreCountries');
photoPager.addEventListener('click', () => {
  if (photoGrid.hidden && uprightPhone.matches && lbNames.open) toggleLbCountries(false);
  photoGrid.hidden = !photoGrid.hidden;
});
countriesTrigger.addEventListener('click', () => toggleLbCountries(!lbNames.open));
/* The thumbnails open on the photo, or under it on an upright phone */
function placePhotoGrid() { document.querySelector(uprightPhone.matches ? '.lightbox-stage' : '.lightbox-frame').append(photoGrid); }
placePhotoGrid();
uprightPhone.addEventListener('change', placePhotoGrid);

// Thumbnails, and the countries under the photo on a phone, stay until the user taps outside them or on their button.
// (The path is used because choosing a thumbnail redraws it, so the clicked element is already gone here.)
document.addEventListener('click', e => {
  const path = e.composedPath();
  if (!photoGrid.hidden && !path.includes(photoGrid) && !path.includes(photoPager)) photoGrid.hidden = true;
  if (!countryOverlay.hidden && !path.includes(countryOverlay) && !path.includes(document.getElementById('lightboxSub'))) toggleLbCountries(false);
});

/* Left/right: previous/next species */
function stepLightbox(direction) {
photoGrid.hidden = true;
stopLbSlideshow();
if (lightboxList.length < 2) return;
let guard = 0;
do { lightboxIndex = (lightboxIndex + direction + lightboxList.length) % lightboxList.length; }
while (lightboxFromGallery && isPlaceholder(lightboxList[lightboxIndex]) && ++guard < lightboxList.length); /* like the gallery's own arrows */
lightboxPhoto = 0;
renderLightbox();
}

/* Up/down (or vertical swipe): previous/next photo of the same species */
function stepPhoto(direction) {
stopLbSlideshow();
const n = (birds[lightboxList[lightboxIndex]]?.photos || []).length;
if (n < 2) return;
lightboxPhoto = (lightboxPhoto + direction + n) % n;
renderLightbox();
}

/* Opens the photo; the arrows move through "list" (a country's species, or all species) */
function showSpecies(name, list = birdKeys, country = '') {
photoGrid.hidden = true;
lightboxFromGallery = false;
if (!birds[name]?.photo) {
alert("No photo available for this species.");
return;
}
lightboxList = list;
lightboxCountry = country;
lightboxIndex = Math.max(0, list.indexOf(name));
lightboxPhoto = 0;
track('lightbox: ' + name);
if (lightbox.style.display !== 'flex') lbAddress = location.pathname + location.search + location.hash;
renderLightbox();
lbOpener = document.activeElement;
lightbox.style.display = 'flex';
fitLightboxImage();
layoutLbCountries();
document.getElementById('closeLightbox').focus({ preventScroll: true });
}

function closeLightbox() {
photoGrid.hidden = true; lbNames.bird = '';
stopLbSlideshow();
lightbox.style.display = 'none';
if (lbOpener && lbOpener.focus && document.contains(lbOpener)) lbOpener.focus({ preventScroll: true });
lbOpener = null;
if (!lightboxFromGallery) { try { history.replaceState(null, '', lbAddress); } catch (e) {} } /* opened from Explore: the big photo has not changed */
if (lightboxFromGallery) {
lightboxFromGallery = false;
const name = lightboxList[lightboxIndex];
if (name && birds[name]?.photo && name !== birdKeys[currentBirdIndex]) {
currentBirdIndex = birdKeys.indexOf(name);
showBird(name, birds[name].photo);
}
}
}

document.getElementById('closeLightbox').onclick = closeLightbox;
document.getElementById('lightboxPrev').onclick = () => stepLightbox(-1);
document.getElementById('lightboxNext').onclick = () => stepLightbox(1);
photoGrid.addEventListener('click', e => { if (e.target === photoGrid) photoGrid.hidden = true; });
lightbox.addEventListener('click', e => { if (!photoGrid.hidden || !countryOverlay.hidden) return; /* the first click outside only closes the popup */
if (e.target === lightbox || e.target.classList.contains('lightbox-stage') || e.target.classList.contains('lightbox-col')) closeLightbox(); });

document.addEventListener('keydown', e => {
if (lightbox.style.display !== 'flex') return;
if (e.key === 'Escape') { if (!photoGrid.hidden) photoGrid.hidden = true; else if (lbNames.open) toggleLbCountries(false); else closeLightbox(); e.stopImmediatePropagation(); }
else if (e.key === 'ArrowLeft') stepLightbox(-1);
else if (e.key === 'ArrowRight') stepLightbox(1);
else if (e.key === 'ArrowUp') { e.preventDefault(); stepPhoto(-1); }
else if (e.key === 'ArrowDown') { e.preventDefault(); stepPhoto(1); }
else if (e.key === 'Tab') { /* keep keyboard focus inside the full view */
  const f = [...lightbox.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  else if (!lightbox.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); }
}
});

/* Swipe inside the lightbox */
(function () {
let startX = 0, startY = 0, ignore = false;
const NO_SWIPE = '.lightbox-photo-grid, .lightbox-country-overlay, .lightbox-info'; /* scrolling a popup or tapping the info bar must not change the photo */
lightbox.addEventListener('touchstart', e => { ignore = !!(e.target.closest && e.target.closest(NO_SWIPE)); startX = e.changedTouches[0].screenX; startY = e.changedTouches[0].screenY; });
lightbox.addEventListener('touchend', e => {
if (ignore) return;
const dx = e.changedTouches[0].screenX - startX;
const dy = e.changedTouches[0].screenY - startY;
if (Math.abs(dy) > Math.abs(dx)) {
if (Math.abs(dy) > 50) stepPhoto(dy < 0 ? 1 : -1);   /* swipe up = next photo */
} else if (Math.abs(dx) > 50) stepLightbox(dx < 0 ? 1 : -1);
});
})();

/* Mouse wheel over the full view must not scroll the page behind it */
lightbox.addEventListener('wheel', e => { if (!e.target.closest('.lightbox-photo-grid, .lightbox-country-overlay, .name-chips.all')) e.preventDefault(); }, { passive: false });

/* ================= MAP COLOURS, LEGEND, COUNTRIES ================= */
function getColor(count) {
if (!count || count <= 0) return '#ffffff';
const ratio = Math.min(count / 200, 1);
const stops = [[255,245,0],[255,205,0],[245,165,0],[235,125,0],[220,85,0],[200,45,0],[175,20,0],[145,0,0]];
const idx = Math.floor(ratio * (stops.length - 1));
const next = Math.min(idx + 1, stops.length - 1);
const local = (ratio * (stops.length - 1)) % 1;
const lerp = (a, b) => Math.round(a + (b - a) * local);
return `rgb(${lerp(stops[idx][0], stops[next][0])},${lerp(stops[idx][1], stops[next][1])},${lerp(stops[idx][2], stops[next][2])})`;
}

let regionsData = {names:[],regions:[],countries:{},boundaries:{type:'FeatureCollection',features:[]},scientificNames:{}}; /* filled from birding-data.json */
/* Outlines of regions without records yet; filled from regional-coverage.json.
   How to extend it for new countries: see the "readme" inside that file. */
let regionalCoverage = {regions:[],boundaries:{type:'FeatureCollection',features:[]}};
function withRegionalCoverage(data){
 const records=new Map(regionalCoverage.regions.map(r=>[r.id,{...r,s:[]}]));
 for(const r of data.regions)records.set(r.id,r);
 const features=new Map(regionalCoverage.boundaries.features.map(f=>[f.properties.id,f]));
 for(const f of data.boundaries.features)features.set(f.properties.id,f);
 return {...data,regions:[...records.values()],boundaries:{type:'FeatureCollection',features:[...features.values()].map(f=>({...f,properties:{...f.properties,count:records.get(f.properties.id)?.s.length||0}}))}};
}
const aliasMap={'United States of America':'United States','Russian Federation':'Russia','Curacao':'Curaçao','Czechia':'Czech Republic'};
/* Outline names and your data's country names can differ ("Ivory Coast" / "Côte d'Ivoire"): match them by known synonyms and ignoring accents and case */
const NAME_GROUPS=[['United States','United States of America','USA'],['United Kingdom','UK','Great Britain'],['Russia','Russian Federation'],['Czech Republic','Czechia'],['Curaçao','Curacao'],['Türkiye','Turkey','Turkiye'],['North Macedonia','Macedonia'],['Eswatini','Swaziland'],["Côte d'Ivoire",'Ivory Coast'],['Tanzania','United Republic of Tanzania'],['Bahamas','The Bahamas'],['Serbia','Republic of Serbia'],['Guinea-Bissau','Guinea Bissau'],['Timor-Leste','East Timor'],['Myanmar','Burma','Myanmar (Burma)'],['Congo','Republic of the Congo','Congo (Republic of the)'],['Democratic Republic of the Congo','Congo (Democratic Republic of the)','DR Congo'],['Cabo Verde','Cape Verde'],['South Korea','Republic of Korea'],['North Korea'],['Vietnam','Viet Nam'],['Laos','Lao PDR'],['Falkland Islands','Falkland Islands (Malvinas)'],['Brunei','Brunei Darussalam'],['Syria','Syrian Arab Republic'],['Moldova','Republic of Moldova'],['Gambia','The Gambia'],['Bosnia and Herzegovina','Bosnia & Herzegovina']];
const nameKey=n=>String(n).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/^the /,'').replace(/[^a-z0-9]+/g,' ').trim();
const nameGroups=new Map();NAME_GROUPS.forEach(g=>g.forEach(n=>nameGroups.set(nameKey(n),g)));
const nameCache=new Map();
function normalizeName(n){
 if(nameCache.has(n))return nameCache.get(n);
 let out=aliasMap[n]||n;
 if(!Object.hasOwn(birdData,out)){
  const key=nameKey(n),hit=(nameGroups.get(key)||[]).find(g=>Object.hasOwn(birdData,g))||Object.keys(birdData).find(k=>nameKey(k)===key);
  if(hit)out=hit;
 }
 nameCache.set(n,out);return out;
}
let selectedRegion=null;
let regionByCode=Object.fromEntries(regionsData.regions.map(r=>[r.id,r]));
let highlightSet=null, selectedCountry=null, globeActive=true, worldGeometry=null;
let globeProjection, globeSVG, globePath, globeLand, globeLoading, globeZoomBehavior;
const $map=id=>document.getElementById(id);
function countryStyle(name){return {fillColor:!birdData[name]&&document.documentElement.dataset.theme==='dark'?'#425462':getColor(birdData[name]||0),color:selectedCountry===name?'#9cb5b2':'#667c7b',weight:selectedCountry===name?1.2:.7,fillOpacity:highlightSet&&!highlightSet.has(name)?.18:.65};}
function applyMapHighlight(){if(globeProjection)drawCountryGlobe();}
function renderBirdList(){
 const query=searchKey($map('mapSearch').value);
 const indices=selectedRegion?regionByCode[selectedRegion].s:selectedCountry?regionsData.countries[selectedCountry]:regionsData.names.map((_,i)=>i);
 if(pinnedBird){renderPinnedList();return;}
 const all=(indices||[]).map(i=>regionsData.names[i]).sort((a,b)=>byNewest([a,birds[a]||{}],[b,birds[b]||{}]));
 const shown=searchBirds(all,query);
 renderMapBreadcrumb();
 $map('birdListCount').textContent=`${shown.length}${query?' of '+all.length:''} species`;
 $map('mapSearchClear').hidden=!$map('mapSearch').value;
 const matches=$map('countryMatches');matches.replaceChildren();
 if(query)Object.keys(birdData).filter(n=>matchesCountry(n,query)).slice(0,6).forEach(n=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>selectBirdCountry(n);matches.append(b);});
 else if(pinReturn&&selectedCountry){const b=document.createElement('button');const back=pinReturn;b.textContent='← '+back.bird+(back.only?' pin':' pins');b.onclick=()=>pinBird(back.bird,back.only);matches.append(b);}
 const list=$map('birdListRows');list.replaceChildren();
 if(!shown.length){const p=document.createElement('p');p.textContent=!all.length?'No species recorded here in my published eBird data.':'No birds match this search. Try another name or select World.';list.append(p);}
 shown.forEach(name=>{
  const row=document.createElement('div');row.className='bird-list-row';
  const b=document.createElement(birds[name]?.photo?'button':'div');
  if(birds[name]?.photo){b.onclick=()=>showSpecies(name,shown.filter(n=>birds[n]?.photo),selectedCountry||'');const img=document.createElement('img');img.loading='lazy';img.alt='';img.src=smallUrl(birds[name].photo,120);img.onerror=()=>{img.hidden=true;};b.append(img);}
  else{const icon=document.createElement('span');icon.className='no-photo';icon.textContent='—';b.append(icon);}
  const text=document.createElement('span'),title=document.createElement('strong');title.textContent=name;text.append(title);
  if(scientificNames[name]){const sci=document.createElement('small');sci.textContent=scientificNames[name];text.append(sci);}b.append(text);row.append(b);list.append(row);
 });
}
function selectBirdCountry(name){
 hideRegionTooltip();unpinBird(!!name);
 if(name)loadRegionalCoverage();
 selectedCountry=name;selectedRegion=null;highlightSet=null;$map('mapSearch').value='';renderBirdList();applyMapHighlight();updateRegionLayer();
 
 
 if(globeActive)fitGlobeSelection();
}
window.selectCountryFromSearch=name=>{showExplorePanel('map');selectBirdCountry(name);};
window.clearMapSearch=()=>{$map('mapSearch').value='';highlightSet=null;renderBirdList();applyMapHighlight();};
/* ----- Map pins for one bird -----
   A pin on every country where it was seen. The globe turns so they can all be seen but does not zoom in;
   clicking a pin (or its row in the list) opens that country as usual. */
let pinnedBird=null,pinnedOnly='',pinReturn=null,hotPin=null; /* pinnedOnly: one country instead of all */
const pinnedCountries=()=>!pinnedBird?[]:pinnedOnly?[pinnedOnly]:birds[pinnedBird]?.countries||[];
const PIN_ISLANDS={'Aruba':[-69.97,12.52],'Curaçao':[-68.99,12.17]};
const pinSpots=new Map();
function unpinBird(keepReturn){if(!keepReturn)pinReturn=null;else if(pinnedBird)pinReturn={bird:pinnedBird,only:pinnedOnly};pinnedBird=null;pinnedOnly='';hotPin=null;}
function pinBird(name,only=''){
 hideRegionTooltip();pinnedBird=name;pinnedOnly=only;pinReturn=null;hotPin=null;selectedCountry=null;selectedRegion=null;$map('mapSearch').value='';
 highlightSet=new Set(pinnedCountries());renderBirdList();applyMapHighlight();fitGlobeSelection();
}
window.showSpeciesOnMap=(name,only='')=>{
 track('map-pins');if(lightbox.style.display==='flex')closeLightbox();
 pinBird(name,only);showExplorePanel();
};
function renderPinnedList(){
 const countries=pinnedCountries(),total=birds[pinnedBird]?.countries.length||0;
 renderMapBreadcrumb();
 $map('birdListCount').textContent=total>countries.length?`Showing ${countries.length} of ${total} countries`:`Seen in ${total} ${total===1?'country':'countries'}`;
 $map('mapSearchClear').hidden=true;$map('countryMatches').replaceChildren();
 if(total>countries.length){const b=make('button','',`Show all ${total} countries`);b.onclick=()=>pinBird(pinnedBird);$map('countryMatches').append(b);}
 $map('birdListRows').replaceChildren(...countries.map(c=>{
  const row=make('button','pin-row',c),n=localName(pinnedBird,c);row.dataset.country=c;
  if(n){const s=make('span','',n.name);s.lang=n.tag;row.append(s);}
  row.onclick=()=>selectBirdCountry(c);row.onmouseenter=row.onfocus=()=>setHotPin(c);row.onmouseleave=row.onblur=()=>setHotPin(null);
  return row;
 }));
}
function setHotPin(c){if(hotPin===c)return;hotPin=c;document.querySelectorAll('.pin-row').forEach(r=>r.classList.toggle('hot',r.dataset.country===c));drawPins();}
/* A point well inside the country's largest part, so the pin always stands on the country itself */
function pinSpot(country){
 if(PIN_ISLANDS[country])return PIN_ISLANDS[country];
 if(pinSpots.has(country))return pinSpots.get(country);
 const f=worldGeometry?.features.find(x=>normalizeName(x.properties.name)===country);if(!f)return null;
 const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
 const main=polys.map(coordinates=>orientGlobeFeature({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates}})).sort((a,b)=>d3.geoArea(b)-d3.geoArea(a))[0];
 const ring=main.geometry.coordinates[0],[[w,s],[e,n]]=d3.geoBounds(main),span=(e-w+360)%360;
 let best=d3.geoCentroid(main),room=-1;
 const squeeze=Math.cos((s+n)/2*Math.PI/180);
 const edge=p=>{let m=1e9;for(let i=1;i<ring.length;i++){const ax=(ring[i-1][0]-p[0])*squeeze,ay=ring[i-1][1]-p[1],bx=(ring[i][0]-p[0])*squeeze,by=ring[i][1]-p[1],dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));m=Math.min(m,Math.hypot(ax+t*dx,ay+t*dy));}return m;};
 for(let i=1;i<24;i++)for(let j=1;j<24;j++){const p=[w+span*i/24,s+(n-s)*j/24];if(!d3.geoContains(main,p))continue;const d=edge(p);if(d>room){room=d;best=p;}}
 pinSpots.set(country,best);return best;
}
/* Centre of the smallest circle around the pins */
function pinCenter(points){
 let c=points[0];
 for(let i=1;i<=300;i++){const far=points.reduce((a,p)=>d3.geoDistance(c,p)>d3.geoDistance(c,a)?p:a,points[0]);c=d3.geoInterpolate(c,far)(1/(i+1));}
 return c;
}
function drawPins(){
 if(!globeSVG)return;
 const t=globeProjection.translate(),center=globeProjection.invert(t),size=window.matchMedia('(max-width:760px)').matches?.8:1;
 const data=pinnedCountries().map(c=>({c,at:pinSpot(c)})).filter(d=>d.at&&d3.geoDistance(d.at,center)<Math.PI/2-.01).map(d=>({...d,xy:globeProjection(d.at)}))
  .sort((a,b)=>(a.c===hotPin)-(b.c===hotPin)||a.xy[1]-b.xy[1]);
 globeSVG.selectAll('.bird-pin').data(data,d=>d.c).join(enter=>{
  const g=enter.append('g').attr('class','bird-pin').attr('tabindex',0).attr('role','button');
  g.append('path').attr('d','M0 0C0 0 12-12 12-21A12 12 0 0 0-12-21C-12-12 0 0 0 0Z');g.append('circle').attr('cy',-21).attr('r',4.5);return g;
 }).attr('aria-label',d=>`${d.c}: open this country`).classed('hot',d=>d.c===hotPin).attr('transform',d=>`translate(${d.xy[0]},${d.xy[1]}) scale(${size})`)
  .on('pointerenter',(e,d)=>{if(e.pointerType!=='touch')setHotPin(d.c);}).on('pointerleave',()=>setHotPin(null))
  .on('focus',(e,d)=>setHotPin(d.c)).on('blur',()=>setHotPin(null))
  .on('click',(e,d)=>{e.stopPropagation();selectBirdCountry(d.c);})
  .on('keydown',(e,d)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();selectBirdCountry(d.c);}});
 if(document.activeElement?.classList?.contains('bird-pin')===false)globeSVG.selectAll('.bird-pin').order();
 const label=globeSVG.selectAll('.pin-label').data(data.filter(d=>d.c===hotPin)).join(enter=>{const g=enter.append('g').attr('class','pin-label');g.append('rect').attr('rx',5).attr('height',24);g.append('text').attr('y',17).attr('text-anchor','middle');return g;}).raise();
 label.select('text').text(d=>d.c);
 label.each(function(d){
  const g=d3.select(this),w=g.select('text').node().getComputedTextLength()+18,width=$map('birdGlobe').clientWidth;
  g.select('rect').attr('width',w).attr('x',-w/2);
  g.attr('transform',`translate(${Math.max(w/2+4,Math.min(width-w/2-4,d.xy[0]))},${Math.max(4,d.xy[1]-36*size-26)})`);
 });
}
$map('mapSearch').oninput=()=>{unpinBird(false);highlightSet=null;renderBirdList();applyMapHighlight();};
$map('mapSearchClear').onclick=()=>{window.clearMapSearch();$map('mapSearch').focus();};



/* Country outlines: the copy on this site (countries.geo.json); the original at github.com/johan/world.geo.json only as a backup */
const GEO_URLS=['countries.geo.json','https://cdn.jsdelivr.net/gh/johan/world.geo.json@master/countries.geo.json','https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json'];
let geoLoading=null;
function loadWorldGeometry(){
 if(worldGeometry)return Promise.resolve();
 if(!geoLoading)geoLoading=(async()=>{
  let last;
  for(const url of GEO_URLS){
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),10000);
   try{const r=await fetch(url,{signal:ctl.signal});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(!d||!Array.isArray(d.features)||!d.features.length)throw Error('Unexpected data');worldGeometry=d;return;}
   catch(e){last=e;}finally{clearTimeout(timer);}
  }
  throw last||Error('Country data unavailable');
 })().finally(()=>{geoLoading=null;});
 return geoLoading;
}
function applyWorldGeometry(){if(globeProjection){drawCountryGlobe();fitGlobeSelection(!selectedCountry);}}
function showGeometryError(){$map('mapMessage').textContent='Country outlines could not load. You can still search countries and browse the species list.';$map('retryGlobe').hidden=false;}
function loadWorldGeometryNow(){loadWorldGeometry().then(applyWorldGeometry).catch(showGeometryError);}
function loadScript(src){return new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=()=>{el.remove();reject(Error('Script unavailable'));};document.head.append(el);});}
function loadGlobe(){
 if(window.d3)return Promise.resolve();
 if(!globeLoading)globeLoading=loadScript('https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js').catch(()=>loadScript('https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js')).catch(()=>{globeLoading=null;throw Error('Globe unavailable');});
 return globeLoading;
}
function hasRegionalView(){return !!selectedCountry&&regionsData.regions.some(r=>r.c===selectedCountry);}
function usesRegionalOutline(feature){const name=normalizeName(feature.properties.name);return selectedCountry===name&&regionsData.regions.some(r=>r.c===name);}
function drawCountryGlobe(){
 if(!globeProjection||!globeActive)return;
 if($map('mapTools').hidden)return;
 const rect=$map('birdGlobe').getBoundingClientRect(),w=rect.width,h=rect.height;
 if(!w||!h)return;
 const bottomGap=12;
 $map('globeZoom').style.bottom=window.matchMedia('(max-width:760px)').matches?bottomGap+'px':'auto';
 const dark=document.documentElement.dataset.theme==='dark';
 const k=d3.zoomTransform(globeSVG.node()).k;
 const visibleH=globeViewport().height;
 globeProjection.translate([w/2,visibleH/2]).scale(globeViewport().base*k);
 globeSVG.attr('viewBox',`0 0 ${w} ${h}`);
 const sphere={type:'Sphere'};
 globeSVG.selectAll('.ocean').data([sphere]).join('path').attr('class','ocean').attr('d',globePath).attr('fill',dark?'#193b50':'#c9e2ec').attr('stroke',dark?'#668b9b':'#93b4c1');
 if(!globeLand&&worldGeometry){globeLand=worldGeometry.features.map(orientGlobeFeature);}
 globeSVG.selectAll('.country').data(globeLand||[]).join('path').attr('class','country').attr('d',globePath).attr('fill',f=>countryStyle(normalizeName(f.properties.name)).fillColor).attr('fill-opacity',f=>usesRegionalOutline(f)?0:highlightSet&&!highlightSet.has(normalizeName(f.properties.name))?.2:selectedCountry&&normalizeName(f.properties.name)!==selectedCountry?.32:.75).attr('stroke',f=>hasRegionalView()?'none':dark?'#77918a':'#87968a').attr('stroke-width',.65).attr('mask',()=>hasRegionalView()?'url(#regionalCountryCutout)':null).style('pointer-events',f=>usesRegionalOutline(f)?'none':'auto').style('cursor',f=>normalizeName(f.properties.name) in birdData?'pointer':'default').on('click',(event,f)=>{const n=normalizeName(f.properties.name);if(n in birdData)selectBirdCountry(n);}).on('pointerenter',showCountryTooltip).on('pointermove',showCountryTooltip).on('pointerleave',hideRegionTooltip);
 drawGlobeRegions();
 updateGlobeControls(k);
 const center=globeProjection.invert([w/2,visibleH/2]);
 globeSVG.selectAll('.island').data([['Aruba',12.52,-69.97],['Curaçao',12.17,-68.99]].filter(s=>d3.geoDistance([s[2],s[1]],center)<Math.PI/2)).join('circle').attr('class','island').attr('cx',s=>globeProjection([s[2],s[1]])[0]).attr('cy',s=>globeProjection([s[2],s[1]])[1]).attr('r',5).attr('fill',s=>getColor(birdData[s[0]])).attr('stroke','#333').style('cursor','pointer').on('click',(e,s)=>selectBirdCountry(s[0]));
 drawPins();
}
let cameraFrame=null,flightId=0;
function stopCameraAnimation(){flightId++;if(cameraFrame!==null)cancelAnimationFrame(cameraFrame);cameraFrame=null;}
let globeDrawPending=false,coastFrame=null;
function queueGlobeDraw(){
 if(globeDrawPending)return;globeDrawPending=true;
 requestAnimationFrame(()=>{globeDrawPending=false;drawCountryGlobe();});
}
function stopGlobeCoast(){hideRegionTooltip();if(coastFrame!==null)cancelAnimationFrame(coastFrame);coastFrame=null;}
function coastGlobe(speed){
 stopGlobeCoast();let vx=Math.max(-.18,Math.min(.18,speed[0])),vy=Math.max(-.12,Math.min(.12,speed[1])),last=performance.now();
 if(Math.hypot(vx,vy)<.004)return;
 function tick(now){
  const dt=Math.min(32,now-last);last=now;const decay=Math.pow(.92,dt/16.67);vx*=decay;vy*=decay;
  const r=globeProjection.rotate(),lat=Math.max(-89,Math.min(89,r[1]+vy*dt));if(Math.abs(lat)>=89)vy=0;
  globeProjection.rotate([r[0]+vx*dt,lat,0]);drawCountryGlobe();
  coastFrame=Math.hypot(vx,vy)>.002?requestAnimationFrame(tick):null;
 }
 coastFrame=requestAnimationFrame(tick);
}
/* Plain mouse-wheel scrolling over the globe scrolls the page (otherwise the globe traps the page); Ctrl/⌘ + wheel, trackpad pinch, the + / − buttons and the keyboard zoom it. Set to false for wheel-zoom without a modifier. */
const WHEEL_NEEDS_CTRL=true;
let wheelHintTimer=null;
const globeZoomFilter=e=>e.type==='wheel'?(!WHEEL_NEEDS_CTRL||e.ctrlKey||e.metaKey):(!e.ctrlKey&&!e.button);
async function startGlobe(){
 $map('mapMessage').textContent='Loading globe…';
 try{await loadGlobe();
 if(!globeProjection){
  globeProjection=d3.geoOrthographic().clipAngle(90).rotate([-10,-25,0]);globePath=d3.geoPath(globeProjection);globeSVG=d3.select('#birdGlobe svg');
  let previous=null,lastMove=0,velocity=[0,0];
  globeZoomBehavior=d3.zoom().scaleExtent([.85,80]).clickDistance(5).filter(globeZoomFilter).wheelDelta(e=>-e.deltaY*(e.deltaMode===1?.05:.0024)*(e.ctrlKey?4:1)).on('start',e=>{
   stopGlobeCoast();if(e.sourceEvent){stopCameraAnimation();globeSVG.interrupt();}previous=e.transform;velocity=[0,0];lastMove=performance.now();
  }).on('zoom',e=>{
   const t=e.transform,source=e.sourceEvent,now=performance.now();
   if(previous&&source&&Math.abs(t.k-previous.k)<.0001&&source.type!=='wheel'){
    const r=globeProjection.rotate(),scale=180/Math.PI/globeProjection.scale(),dx=(t.x-previous.x)*scale,dy=-(t.y-previous.y)*scale,dt=Math.max(8,now-lastMove);
    globeProjection.rotate([r[0]+dx,Math.max(-89,Math.min(89,r[1]+dy)),0]);
    velocity=[velocity[0]*.35+dx/dt*.65,velocity[1]*.35+dy/dt*.65];lastMove=now;
   }else velocity=[0,0];
   previous=t;queueGlobeDraw();
  }).on('end',e=>{
   if(e.sourceEvent&&performance.now()-lastMove<100&&!window.matchMedia('(prefers-reduced-motion:reduce)').matches)coastGlobe(velocity);
  });
  globeSVG.call(globeZoomBehavior).on('dblclick.zoom',null);
  globeSVG.on('wheel.hint',e=>{
   if(!WHEEL_NEEDS_CTRL||e.ctrlKey||e.metaKey)return;
   const msg=$map('mapMessage');if(msg.textContent&&!wheelHintTimer)return;
   msg.textContent='Hold '+(/Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl')+' and scroll to zoom the globe';
   clearTimeout(wheelHintTimer);wheelHintTimer=setTimeout(()=>{if(msg.textContent.startsWith('Hold '))msg.textContent='';wheelHintTimer=null;},1600);
  },{passive:true});

  globeSVG.on('keydown',e=>{stopCameraAnimation();stopGlobeCoast();if(e.key==='+'||e.key==='='){e.preventDefault();stepGlobeZoom(1.6);}else if(e.key==='-'){e.preventDefault();stepGlobeZoom(1/1.6);}else{const delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,10],ArrowDown:[0,-10]}[e.key];if(!delta)return;e.preventDefault();globeSVG.interrupt();const r=globeProjection.rotate();globeProjection.rotate([r[0]+delta[0],Math.max(-89,Math.min(89,r[1]+delta[1])),0]);drawCountryGlobe();}});
 }
 drawCountryGlobe();fitGlobeSelection(true);$map('mapMessage').textContent='';$map('retryGlobe').hidden=true;
 }catch(e){$map('mapMessage').textContent='Globe could not load. Your species lists are available below.';$map('retryGlobe').hidden=false;}
}
$map('retryGlobe').onclick=()=>{$map('retryGlobe').hidden=true;if(!worldGeometry)loadWorldGeometryNow();startGlobe();};
$map('globePlus').onclick=()=>stepGlobeZoom(1.6);
$map('globeMinus').onclick=()=>stepGlobeZoom(1/1.6);

new ResizeObserver(()=>{if(globeProjection)drawCountryGlobe();}).observe($map('mapStage'));
new MutationObserver(()=>{if(globeProjection)drawCountryGlobe();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

function regionStyle(feature){const p=feature.properties,dark=document.documentElement.dataset.theme==='dark';return {fillColor:regionFill(feature),fillOpacity:.68,color:selectedRegion===p.id?(dark?'#b5d9c3':'#173d2b'):(dark?'#77918a':'#87968a'),weight:selectedRegion===p.id?2:.8};}
function updateRegionLayer(){if(globeProjection)drawCountryGlobe();}
function selectBirdRegion(id){
 hideRegionTooltip();unpinBird(true);
 const region=regionByCode[id];if(!region)return;
 selectedCountry=region.c;selectedRegion=id;highlightSet=null;$map('mapSearch').value='';
 renderBirdList();applyMapHighlight();updateRegionLayer();
 
 if(globeActive)fitGlobeSelection();
}
function orientGlobeFeature(f){const orient=c=>d3.geoArea({type:'Polygon',coordinates:c})>2*Math.PI?c.map(r=>[...r].reverse()):c;return {...f,geometry:{...f.geometry,coordinates:f.geometry.type==='Polygon'?orient(f.geometry.coordinates):f.geometry.type==='MultiPolygon'?f.geometry.coordinates.map(orient):f.geometry.coordinates}};}
let globeRegions;
function regionFill(feature){return feature.properties.count?getColor(feature.properties.count):(document.documentElement.dataset.theme==='dark'?'#30443f':'#e4e8df');}
function hideRegionTooltip(){$map('regionTooltip').hidden=true;}
function showCountryTooltip(event,f){const n=normalizeName(f.properties.name);showRegionTooltip(event,{properties:{name:n,country:'',count:birdData[n]||0}});}
function showRegionTooltip(event,feature){
 if(event.pointerType==='touch')return;
 const p=feature.properties,tooltip=$map('regionTooltip');
 $map('regionTooltipName').textContent=p.name;$map('regionTooltipCountry').textContent=p.country;
 $map('regionTooltipCount').textContent=p.count?`${p.count} species observed by me`:'No records yet';
 tooltip.hidden=false;
 const box=$map('mapStage').getBoundingClientRect(),target=event.currentTarget.getBoundingClientRect();
 const x=Number.isFinite(event.clientX)?event.clientX-box.left:target.left-box.left+target.width/2;
 const y=Number.isFinite(event.clientY)?event.clientY-box.top:target.top-box.top+target.height/2;
 const width=tooltip.offsetWidth,height=tooltip.offsetHeight;
 tooltip.style.left=Math.max(8,Math.min(x+14,box.width-width-8))+'px';
 tooltip.style.top=Math.max(8,Math.min(y+14+height>box.height?y-height-12:y+14,box.height-height-8))+'px';
}
function drawGlobeRegions(){
 if(!globeRegions)globeRegions=regionsData.boundaries.features.map(orientGlobeFeature);
 const projected=new Map();
 const paths=globeSVG.selectAll('.region').data(globeRegions.filter(f=>f.properties.country===selectedCountry),f=>f.properties.id).join('path').attr('class','region').attr('d',f=>{const path=globePath(f);projected.set(f.properties.id,path);return path;}).attr('fill',regionFill).attr('fill-opacity',f=>selectedRegion&&f.properties.id!==selectedRegion?.55:.88).attr('stroke',f=>regionStyle(f).color).attr('stroke-width',f=>regionStyle(f).weight).style('cursor','pointer').attr('tabindex',0).attr('role','button').attr('aria-label',f=>`${f.properties.name}, ${f.properties.count} species in my records`).on('pointerenter',showRegionTooltip).on('pointermove',showRegionTooltip).on('pointerleave',hideRegionTooltip).on('focus',showRegionTooltip).on('blur',hideRegionTooltip).on('click',(e,f)=>{e.stopPropagation();selectBirdRegion(f.properties.id);}).on('keydown',(e,f)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();selectBirdRegion(f.properties.id);}if(e.key==='Escape')hideRegionTooltip();});
 paths.selectAll('title').remove();
 // Remove the base country's and its neighbors' paint beneath these exact paths.
 // Reuse projected paths so the mask stays aligned while rotating and zooming.
 const box=$map('birdGlobe').getBoundingClientRect();
 const defs=globeSVG.selectAll('defs.regional-defs').data([null]).join('defs').attr('class','regional-defs');
 const mask=defs.selectAll('mask').data([null]).join('mask').attr('id','regionalCountryCutout').attr('maskUnits','userSpaceOnUse').attr('maskContentUnits','userSpaceOnUse').attr('x',0).attr('y',0).attr('width',box.width).attr('height',box.height).style('mask-type','luminance');
 mask.selectAll('rect').data([null]).join('rect').attr('x',0).attr('y',0).attr('width',box.width).attr('height',box.height).attr('fill','white');
 mask.selectAll('path').data([...projected.entries()],d=>d[0]).join('path').attr('d',d=>d[1]).attr('fill','black').attr('stroke','black').attr('stroke-width',.8).attr('stroke-linejoin','round');
}
function globeViewport(){
 const box=$map('birdGlobe').getBoundingClientRect();
 const height=window.matchMedia('(max-width:760px)').matches?Math.max(100,box.height-64):box.height;
 return {width:box.width,height,base:Math.min(box.width,height)*.39};
}
function cameraForFeature(raw,detail=false){
 const feature=raw.type==='FeatureCollection'?{...raw,features:raw.features.map(orientGlobeFeature)}:orientGlobeFeature(raw),center=d3.geoCentroid(feature),rotation=[-center[0],-center[1],0];
 const probe=d3.geoOrthographic().rotate(rotation).translate([0,0]).scale(1).clipAngle(90);
 const bounds=d3.geoPath(probe).bounds(feature),dx=2*Math.max(Math.abs(bounds[0][0]),Math.abs(bounds[1][0])),dy=2*Math.max(Math.abs(bounds[0][1]),Math.abs(bounds[1][1])),v=globeViewport();
 const widthScale=Math.max(90,v.width-(detail?48:80))/Math.max(dx,.001),heightScale=Math.max(65,v.height-(detail?76:82))/Math.max(dy,.001);
 const fitScale=Math.min(widthScale,heightScale);
 // On phones, prioritize readable regions over fitting every edge of a tall country.
 const scale=detail?Math.min(Math.max(widthScale*1.08,fitScale*1.55),fitScale*2.2):fitScale;
 return {rotation,zoom:Math.max(.85,Math.min(80,scale/v.base))};
}

function selectionCamera(){
 if(!selectedCountry){const v=globeViewport(),spots=pinnedCountries().map(pinSpot).filter(Boolean),at=spots.length?pinCenter(spots):[0,20];return {rotation:[-at[0],-at[1],0],zoom:window.matchMedia('(max-width:760px)').matches?Math.max(.85,Math.min(v.width-28,v.height-28)/(2*v.base)):1};}
 const country=worldGeometry?.features.find(f=>normalizeName(f.properties.name)===selectedCountry);
 const region=selectedRegion?regionsData.boundaries.features.find(f=>f.properties.id===selectedRegion):null;
 if(country){
  const mobile=window.matchMedia('(max-width:760px)').matches;
  // Overseas islands must not force a phone's country view out to continental scale.
  let focus=country;
 if(country.geometry.type==='MultiPolygon'){
   const parts=country.geometry.coordinates.map(coordinates=>({type:'Feature',properties:country.properties,geometry:{type:'Polygon',coordinates}}));
   const main=parts.sort((a,b)=>d3.geoArea(orientGlobeFeature(b))-d3.geoArea(orientGlobeFeature(a)))[0],center=d3.geoCentroid(orientGlobeFeature(main));
   focus={type:'FeatureCollection',features:parts.filter(p=>p===main||d3.geoDistance(center,d3.geoCentroid(orientGlobeFeature(p)))<.22)};
  }
  const target=cameraForFeature(focus,mobile);if(mobile)target.zoom=Math.min(80,Math.max(3.5,target.zoom));
  if(region){const center=d3.geoCentroid(orientGlobeFeature(region));target.rotation=[-center[0],-center[1],0];}
  return target;
 }
 const island=selectedCountry==='Aruba'?[-69.97,12.52]:selectedCountry==='Curaçao'?[-68.99,12.17]:null;
 return island?{rotation:[-island[0],-island[1],0],zoom:65}:null;
}

/* Wait until the globe is on screen (e.g. after the page's smooth scroll) so the flight isn't played off-screen */
function whenGlobeVisible(run){
 const el=$map('birdGlobe');
 const visible=()=>{const r=el.getBoundingClientRect(),vh=window.innerHeight;return Math.min(r.bottom,vh)-Math.max(r.top,0)>Math.min(r.height,vh)*.7;};
 if(visible())return run();
 let done=false,timer;
 const go=()=>{if(done)return;done=true;clearTimeout(timer);window.removeEventListener('scrollend',go);run();};
 timer=setTimeout(go,1100);window.addEventListener('scrollend',go,{once:true});
}
/* Fly-through camera: pull back, swing along the great circle, then ease in slowly */
function fitGlobeSelection(instant=false){
 stopCameraAnimation();stopGlobeCoast();
 if(!globeSVG||!globeActive||$map('mapTools').hidden)return;
 const target=selectionCamera();if(!target)return;
 const id=flightId;
 globeSVG.interrupt();
 const clamp01=v=>Math.max(0,Math.min(1,v)),mix=(a,b,t)=>a+(b-a)*t;
 const seg=(u,a,b)=>b<=a?(u>=b?1:0):clamp01((u-a)/(b-a));
 const start=globeProjection.rotate(),startK=d3.zoomTransform(globeSVG.node()).k;
 const c0=[-start[0],-start[1]],c1=[-target.rotation[0],-target.rotation[1]];
 const lnS=Math.log(startK),lnT=Math.log(target.zoom);
 const dist=d3.geoDistance(c0,c1);                       /* radians along the great circle */
 const pull=d3.easeSinInOut(clamp01(dist*Math.sqrt(Math.max(1,startK))/1.1)); /* how far to pull back */
 const lnCruise=mix(lnS,Math.max(Math.log(.85),Math.min(lnS,lnT,0)),pull);
 const along=d3.geoInterpolate(c0,c1);
 const a=.25*pull,b=.6*pull;                             /* out phase [0,a], travel, in phase [b,1] */
 const apply=u=>{
  const r=u>=1?1:d3.easeCubicInOut(seg(u,a*.5,b+(1-b)*.35));
  const c=along(r);
  globeProjection.rotate(u>=1?target.rotation:[-c[0],-c[1],0]);
  const ln=mix(lnS,lnCruise,d3.easeCubicInOut(seg(u,0,a)))+(lnT-lnCruise)*d3.easeCubicInOut(seg(u,b,1));
  globeSVG.call(globeZoomBehavior.transform,d3.zoomIdentity.scale(u>=1?target.zoom:Math.exp(ln)));
 };
 if(instant||window.matchMedia('(prefers-reduced-motion:reduce)').matches){apply(1);return;}
 const duration=Math.max(1700,Math.min(4800,1500+dist*1100+Math.abs(lnT-lnS)*260));
 whenGlobeVisible(()=>{
  if(id!==flightId)return;                               /* a newer selection or the user took over */
  const begun=performance.now();
  function frame(now){
   if(id!==flightId)return;
   const u=Math.min(1,(now-begun)/duration);apply(u);
   cameraFrame=u<1?requestAnimationFrame(frame):null;
  }
  cameraFrame=requestAnimationFrame(frame);
 });
}
function stepGlobeZoom(factor){
 stopCameraAnimation();stopGlobeCoast();
 if(!globeSVG)return;globeSVG.interrupt();
 const target=Math.max(.85,Math.min(80,d3.zoomTransform(globeSVG.node()).k*factor));
 const center=globeProjection.translate();
 if(window.matchMedia('(prefers-reduced-motion:reduce)').matches)globeSVG.call(globeZoomBehavior.scaleTo,target,center);
 else globeSVG.transition().duration(220).call(globeZoomBehavior.scaleTo,target,center);
}
function updateGlobeControls(k){
 $map('globeHome').disabled=false;$map('globePlus').disabled=k>=79.99;$map('globeMinus').disabled=k<=.851;

}

$map('globeHome').onclick=()=>selectBirdCountry(null);
$map('globeCountry').onclick=()=>{if(selectedCountry)selectBirdCountry(selectedCountry);};

function showExplorePanel(){
 releaseMap();
 if(slideshowRunning)stopSlideshow();
 $map('mapTools').scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'});
}
$map('exploreTab').onclick=()=>showExplorePanel();
function renderMapBreadcrumb(){
 $map('globeCountry').hidden=!selectedRegion;const parentLabel='Back to '+(selectedCountry||'country');$map('globeCountry').setAttribute('aria-label',parentLabel);

 $map('exploreTab').textContent='Explore';$map('exploreTab').setAttribute('aria-label','Explore the map');

 for(const prefix of ['crumb']){
  $map(prefix+'World').disabled=!selectedCountry&&!pinnedBird;
  $map(prefix+'Country').hidden=!selectedCountry;$map(prefix+'Country').textContent=selectedCountry||'';$map(prefix+'Country').disabled=!selectedRegion;
  $map(prefix+'Region').hidden=!selectedRegion&&!pinnedBird;$map(prefix+'Region').textContent=selectedRegion?regionByCode[selectedRegion].n:pinnedBird||'';
 }

}
$map('crumbWorld').onclick=()=>selectBirdCountry(null);
$map('crumbCountry').onclick=()=>selectBirdCountry(selectedCountry);


/* The globe starts after the first photo, or at once when someone goes to Explore */
$map('mapMessage').textContent='Loading globe…';
firstPhoto.then(()=>{loadWorldGeometryNow();startGlobe();});

/* An independent page scroll rail remains reachable beside touch-driven content. */
(function(){
 const rail=document.getElementById('pageScroll'),thumb=document.getElementById('pageScrollThumb');let drag=null,pending=false,idleTimer=null;
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 function geometry(){const h=rail.getBoundingClientRect().height,view=document.documentElement.clientHeight,max=Math.max(0,document.documentElement.scrollHeight-view),size=Math.min(h,Math.max(44,h*view/(view+max)));return {h,max,size,travel:Math.max(0,h-size)};}
 function update(){pending=false;const g=geometry(),value=g.max?clamp(window.scrollY/g.max,0,1):0;rail.hidden=g.max<2;thumb.style.height=g.size+'px';thumb.style.transform=`translateY(${value*g.travel}px)`;rail.setAttribute('aria-valuenow',Math.round(value*100));}
 function reveal(){rail.classList.add('active');clearTimeout(idleTimer);idleTimer=setTimeout(()=>{if(!drag)rail.classList.remove('active');},1000);}
 function schedule(){if(!pending){pending=true;requestAnimationFrame(update);}}
 rail.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();const g=geometry(),top=rail.getBoundingClientRect().top,current=g.max?window.scrollY/g.max*g.travel:0;drag={offset:e.target===thumb?e.clientY-top-current:g.size/2};rail.setPointerCapture(e.pointerId);rail.classList.add('dragging');reveal();move(e);});
 function move(e){if(!drag)return;const g=geometry(),position=clamp(e.clientY-rail.getBoundingClientRect().top-drag.offset,0,g.travel);window.scrollTo({top:g.travel?position/g.travel*g.max:0,behavior:'instant'});update();}
 rail.addEventListener('pointermove',move);const end=()=>{drag=null;rail.classList.remove('dragging');reveal();};rail.addEventListener('pointerup',end);rail.addEventListener('pointercancel',end);rail.addEventListener('lostpointercapture',end);
 rail.addEventListener('keydown',e=>{const g=geometry(),steps={ArrowDown:80,ArrowUp:-80,PageDown:innerHeight*.8,PageUp:-innerHeight*.8};let top;if(e.key==='Home')top=0;else if(e.key==='End')top=g.max;else if(e.key in steps)top=window.scrollY+steps[e.key];else return;e.preventDefault();window.scrollTo({top:clamp(top,0,g.max),behavior:'instant'});});
 window.addEventListener('scroll',()=>{reveal();schedule();},{passive:true});window.addEventListener('resize',schedule);new ResizeObserver(schedule).observe(document.body);update();
})();

/* ================= ABOUT PANEL ================= */
(function () {
const panels = [
  { btn: document.getElementById('aboutTab'), el: document.getElementById('hamburgerPanel') },
  { btn: document.getElementById('feedbackTab'), el: document.getElementById('feedbackPanel') }
].filter(p => p.btn && p.el);

/* Place a panel over the thumbnail column */
function positionPanel(panel) {
const controls = document.getElementById('thumbnailControls');
const container = controls ? controls.parentElement : null;
let left, top, w, h;

if (container) {
const r = container.getBoundingClientRect();
left = r.left + window.scrollX;
top = r.top + window.scrollY;
w = r.width;
h = Math.max(r.height, 400); /* stays usable when the gallery is collapsed on small screens */
} else {
const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom || 0;
top = headerBottom + window.scrollY + 8;
w = Math.min(420, Math.max(300, window.innerWidth * 0.28));
h = 560;
left = window.scrollX + window.innerWidth - w - 12;
}

panel.style.left = `${left}px`;
panel.style.top = `${top}px`;
panel.style.width = `${w}px`;
panel.style.height = `${h}px`;
}

function hideAll() {
panels.forEach(p => {
p.el.hidden = true;
p.btn.classList.remove('open');
p.btn.setAttribute('aria-expanded', 'false');
});
}

function toggle(p) {
const wasHidden = p.el.hidden;
hideAll();
if (!wasHidden) return;
positionPanel(p.el);
p.el.hidden = false;
p.btn.classList.add('open');
p.btn.setAttribute('aria-expanded', 'true');
p.el.dispatchEvent(new CustomEvent('panelopen'));
}

panels.forEach(p => p.btn.addEventListener('click', () => toggle(p)));
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideAll(); });

/* Click anywhere else closes the panels */
document.addEventListener('click', e => {
if (panels.some(p => p.el.contains(e.target) || p.btn.contains(e.target))) return;
hideAll();
}, true);

window.addEventListener('resize', () => {
panels.forEach(p => { if (!p.el.hidden) positionPanel(p.el); });
});
})();

/* Email link: the address is assembled here so it isn't sitting in the page source for scrapers */
(function () {
const mailto = 'mailto:' + ['mdajs4991', 'gmail.com'].join('@');
document.querySelectorAll('.js-email').forEach(a => { a.href = mailto; });
})();

/* ================= DARK MODE TOGGLE ================= */
(function () {
const root = document.documentElement;
const btn = document.getElementById("themeToggle");
const sync = () => { btn.textContent = root.dataset.theme === "dark" ? "☀" : "☾"; };
sync();
/* The other theme's logo is fetched when the button is about to be used */
["pointerenter", "pointerdown", "focus"].forEach(e => btn.addEventListener(e, () => document.querySelectorAll(".site-title img").forEach(i => { i.loading = "eager"; }), { once: true }));
btn.addEventListener("click", () => {
const next = root.dataset.theme === "dark" ? "light" : "dark";
root.dataset.theme = next;
try { localStorage.setItem("theme", next); } catch (e) {}
sync();
});
})();

/* Email buttons (About and Feedback). The address is assembled here so it is not sitting in the page source.
   Computers: copy the address (a mailto link silently does nothing when no mail app is set up).
   Phones and tablets: open the mail app. */
(function () {
const address = ['mdajs4991', 'gmail.com'].join('@');
const mailto = 'mailto:' + address;
const links = document.querySelectorAll('.js-email');
const touch = window.matchMedia('(hover: none)').matches;
links.forEach(a => {
  a.href = mailto;
  a.dataset.label = a.textContent;
  if (!touch) a.dataset.tip = 'Copy my email address';
});
document.addEventListener('click', async e => {
  const a = e.target.closest && e.target.closest('.js-email');
  if (!a || touch || !navigator.clipboard || !navigator.clipboard.writeText) return; /* otherwise let the link open the mail app */
  e.preventDefault();
  try { await navigator.clipboard.writeText(address); }
  catch (err) { window.location.href = mailto; return; }
  a.textContent = 'Address copied';
  clearTimeout(a._t);
  a._t = setTimeout(() => { a.textContent = a.dataset.label; }, 2500);
});
})();

/* Public aggregate only: no API token, browser storage, or extra tracking event.
   The count of the page itself ("/"): GoatCounter's TOTAL would add every click on a photo or button. */
(async function loadFooterVisits(){
  const counter=document.getElementById('footerVisits');
  if(!counter)return;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),8000);
  try{
    const response=await fetch('https://birdblog-majsujan.goatcounter.com/counter/%2F.json',{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!response.ok)return;
    const data=await response.json();
    const count=String(data.count??'').trim();
    if(!/^\d[\d, .\u00a0\u202f]*$/.test(count))return;
    counter.textContent='Site visits · '+count;
    counter.hidden=false;
  }catch(error){/* Keep the footer quiet when blocked, disabled, or offline. */}
  finally{clearTimeout(timeout);}
})();

/* ================= LIKES =================
   Each bird has a public counter on a free counting service (no account, no key). Only the bird's name
   goes to it. To switch service, change COUNTER and the two request paths below. */
(function () {
const COUNTER = 'https://countapi.mileshilliard.com/api/v1/';
const KEY_PREFIX = 'birdblog-majsujan-like-'; /* keys are public and shared between all users of the service: keep this unique */
const REMEMBER_LIKES = true; /* remember "I liked this" on this device only (localStorage). Set false to forget on reload. */

const counts = new Map();   /* species -> total, only when actually read from the service */
let liked = new Set();
try { if (REMEMBER_LIKES) liked = new Set(JSON.parse(localStorage.getItem('likedBirds') || '[]')); } catch (e) {}
function saveLiked() { if (!REMEMBER_LIKES) return; try { localStorage.setItem('likedBirds', JSON.stringify([...liked])); } catch (e) {} }

const key = name => KEY_PREFIX + name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function request(action, name) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try { return await fetch(COUNTER + action + '/' + encodeURIComponent(key(name)), { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal }); }
  finally { clearTimeout(timeout); }
}
const readValue = async r => { const n = parseInt(String((await r.json()).value), 10); return Number.isFinite(n) ? n : null; };

async function readCount(name) {
  if (counts.has(name)) return;
  try {
    const r = await request('get', name);
    if (r.status === 404) { counts.set(name, 0); return; }   /* never liked yet */
    if (!r.ok) return;
    const n = await readValue(r);
    if (n !== null) counts.set(name, n);
  } catch (e) { /* blocked or offline: show the heart without a number */ }
}

/* One heart button in the caption bar, one in the full screen view; both share the same state */
const views = [];
function bind(btnId, countId) {
  const btn = document.getElementById(btnId), countEl = document.getElementById(countId);
  if (!btn || !countEl) return null;
  const view = { btn, countEl, timer: null };
  views.push(view);
  btn.addEventListener('click', () => like(view));
  return view;
}

function render(view) {
  const name = view.btn.dataset.species || '';
  const isLiked = liked.has(name);
  let n = counts.get(name);
  if (n != null && isLiked && n < 1) n = 1;
  view.btn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
  view.btn.setAttribute('aria-label', name ? (isLiked ? 'You liked ' + name : 'Like ' + name) : 'Like this bird');
  view.countEl.textContent = n ? n.toLocaleString() : '';
}
const renderAll = name => views.forEach(v => { if (v.btn.dataset.species === name) render(v); });

function show(view, name) {
  if (!view) return;
  view.btn.dataset.species = name || '';
  view.btn.disabled = !name;
  render(view);
  clearTimeout(view.timer);
  view.timer = setTimeout(async () => {
    await readCount(name);
    if (view.btn.dataset.species === name) render(view);
  }, 300); /* skip lookups while flicking quickly through birds */
}

async function like(view) {
  const name = view.btn.dataset.species;
  if (!name || liked.has(name)) return;
  liked.add(name);
  saveLiked();
  if (counts.has(name)) counts.set(name, counts.get(name) + 1);
  renderAll(name);
  view.btn.classList.remove('pop'); void view.btn.offsetWidth; view.btn.classList.add('pop');
  try {
    const r = await request('hit', name);
    if (r.ok) { const n = await readValue(r); if (n !== null) { counts.set(name, n); renderAll(name); } }
  } catch (e) { /* the heart stays filled on this device even if the counter could not be reached */ }
}

const main = bind('likeBtn', 'likeCount');
const full = bind('lightboxLikeBtn', 'lightboxLikeCount');
window.updateLikeButton = name => show(main, name);
window.updateLightboxLike = name => show(full, name);

/* In case a bird was already shown before this script ran */
const current = document.getElementById('dailyBirdCaption')?.textContent;
if (current && typeof birds !== 'undefined' && birds[current]) window.updateLikeButton(current);
})();

/* After a mouse or touch click on the round overlay buttons, let go of focus so the keyboard-focus ring doesn't stay around them
   (clicks made with Enter/Space have detail 0 and keep focus, so keyboard users still get the ring) */
document.addEventListener('click', e => {
const b = e.target.closest && e.target.closest('.surprise-btn, .center-dot, .nav-arrow');
if (b && e.detail > 0) b.blur();
}, true); /* capture phase: buttons that stop the click from bubbling are covered too */

/* ================= TOOLTIPS =================
   Elements with data-tip get one: its text, or the button's aria-label when data-tip is empty. Touch screens show none. */
(function () {
const tip = document.getElementById('tip');
let timer = null, owner = null;
function hide() { clearTimeout(timer); owner = null; tip.classList.remove('on'); tip.hidden = true; }
function show(el) {
if (!el.isConnected || !el.getClientRects().length) return;
tip.textContent = el.dataset.tip || el.getAttribute('aria-label') || '';
if (!tip.textContent) return;
tip.hidden = false;
const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
const above = r.top - h - 8;
tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - 8)) + 'px';
tip.style.top = (above >= 8 ? above : r.bottom + 8) + 'px';
tip.classList.add('on');
}
/* A short message at a button, e.g. "Link copied" */
window.flashTip = (el, text) => {
hide();
const usual = el.dataset.tip;
el.dataset.tip = text; show(el); el.dataset.tip = usual || '';
timer = setTimeout(hide, 1800);
};
function plan(el, wait) { hide(); owner = el; timer = setTimeout(() => show(el), wait); }
document.addEventListener('pointerover', e => {
const el = e.pointerType === 'mouse' && e.target.closest ? e.target.closest('[data-tip]') : null;
if (el === owner) return;
if (el) plan(el, 350); else hide();
});
document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible') && window.matchMedia('(hover: hover)').matches) plan(el, 0); });
document.addEventListener('focusout', hide);
document.addEventListener('pointerdown', () => { const was = owner; hide(); owner = was; }, true); /* no tooltip right after a click */
document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); }, true);
window.addEventListener('scroll', hide, { passive: true, capture: true });
})();

/* ================= SHARE =================
   Phones and tablets open their own share menu; computers copy the link. */
(function () {
const birdOnPage = () => birdKeys[currentBirdIndex], birdInFullView = () => lightboxList[lightboxIndex];
[['shareBtn', birdOnPage], ['lightboxShareBtn', birdInFullView]].forEach(([id, bird]) => {
const btn = document.getElementById(id);
btn.addEventListener('click', async () => {
const name = bird();
if (!name) return;
const url = location.origin + location.pathname + '#' + slug(name);
track('share');
if (navigator.share && window.matchMedia('(hover: none)').matches) {
try { await navigator.share({ title: name + ' · BirdBlog', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
}
try { await navigator.clipboard.writeText(url); } catch (e) { window.prompt('Copy this link', url); return; }
window.flashTip(btn, 'Link copied');
const status = document.getElementById('shareStatus');
status.textContent = 'Link copied';
setTimeout(() => { status.textContent = ''; }, 2000);
});
});
})();

/* ================= RSS BUTTON =================
   A browser only shows the raw feed text, so the button copies the feed address for an RSS reader instead.
   Without clipboard access it simply opens the feed. */
(function () {
const link = document.getElementById('rssLink');
if (!link) return;
const FEED = 'https://birdblog-majsujan.eu/feed.xml';
let timer;
link.addEventListener('click', async e => {
  if (!navigator.clipboard || !navigator.clipboard.writeText) return;
  e.preventDefault();
  try { await navigator.clipboard.writeText(FEED); }
  catch (err) { window.open(FEED, '_blank', 'noopener'); return; }
  link.textContent = 'Address copied · paste it in your RSS reader';
  clearTimeout(timer);
  timer = setTimeout(() => { link.textContent = 'RSS'; }, 4000);
});
})();

/* ================= FEEDBACK =================
   Sent through Web3Forms (free, no cookies). Paste your access key below; until then the form
   falls back to opening the visitor's mail app. */
(function () {
const ENDPOINT = 'https://api.web3forms.com/submit';
const ACCESS_KEY = '54ed86e3-53ac-468b-a583-70457a39b4d0';
const MIN_GAP_MS = 20000;

const panel = document.getElementById('feedbackPanel');
const form = document.getElementById('feedbackForm');
if (!panel || !form) return;
const msg = document.getElementById('fbMessage'), mail = document.getElementById('fbEmail');
const trap = document.getElementById('fbBotcheck'), send = document.getElementById('fbSend'), status = document.getElementById('fbStatus');
const configured = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ACCESS_KEY);
let openedAt = Date.now(), lastSent = 0, sending = false;

const setStatus = text => { status.textContent = text; };

panel.addEventListener('panelopen', () => {
  openedAt = Date.now();
  if (window.matchMedia('(hover: hover)').matches) msg.focus(); /* don't pop the keyboard on phones */
});

function mailtoFallback(text, reason) {
  const to = ['mdajs4991', 'gmail.com'].join('@');
  const href = 'mailto:' + to + '?subject=' + encodeURIComponent('BirdBlog feedback') + '&body=' + encodeURIComponent(text.slice(0, 1500));
  status.textContent = reason + ' ';
  const a = document.createElement('a');
  a.href = href; a.textContent = 'Send it by email instead';
  status.appendChild(a);
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  const message = msg.value.trim(), email = mail.value.trim();
  if (message.length < 3) { setStatus('Please write a short message first.'); msg.focus(); return; }
  if (email && !mail.checkValidity()) { setStatus('That email address does not look right. You can also leave it empty.'); mail.focus(); return; }
  if (trap.checked || Date.now() - openedAt < 1500) { setStatus('Thank you! Your message has been sent.'); return; } /* quietly drop bots */
  if (Date.now() - lastSent < MIN_GAP_MS) { setStatus('Please wait a moment before sending another message.'); return; }

  const text = message;
  if (!configured) { console.warn('BirdBlog feedback: paste your Web3Forms access key into ACCESS_KEY to enable direct sending.'); mailtoFallback(text + (email ? '\n\nReply to: ' + email : ''), 'Sending from this page is not available right now.'); return; }

  sending = true; send.disabled = true; setStatus('Sending…');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(Object.assign({ access_key: ACCESS_KEY, subject: 'BirdBlog feedback', from_name: 'BirdBlog visitor', message: text, botcheck: false }, email ? { email } : {})),
      credentials: 'omit',
      signal: controller.signal
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 429) { setStatus('Too many messages just now. Please try again a little later.'); return; }
    if (!r.ok || !data.success) { console.warn('Web3Forms:', r.status, data.message || ''); throw new Error('send failed'); }
    lastSent = Date.now();
    msg.value = ''; mail.value = '';
    setStatus('Thank you! Your message has been sent.');
    try { if (typeof track === 'function') track('feedback-sent'); } catch (err) {}
  } catch (err) {
    mailtoFallback(text + (email ? '\n\nReply to: ' + email : ''), 'Sorry, that did not go through.');
  } finally {
    clearTimeout(timeout); sending = false; send.disabled = false;
  }
});
})();
