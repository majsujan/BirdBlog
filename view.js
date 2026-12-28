/* ================= Photos or list =================
   One switch at the end of the filters, over the thumbnails and in Explore: small photos, or a list with a photo and both names.
   Each place remembers its own choice. */
(function () {
const $ = id => document.getElementById(id);
const ICON = { list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h1M4 12h1M4 18h1"/>', photos: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>' };
const kept = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

/* box: what scrolls, rows: what changes its look, item: one bird in it */
function viewSwitch(key, start, box, rows, item, place) {
let view = kept(key) || start;
const b = make('button', 'view-switch');
const draw = () => {
const other = view === 'list' ? 'photos' : 'list';
rows.classList.toggle('as-list', view === 'list'); rows.classList.toggle('as-photos', view === 'photos');
b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[other]}</svg>`; /* shows what a tap gives */
b.setAttribute('aria-label', other === 'list' ? 'Show as a list' : 'Show as photos'); b.dataset.tip = '';
};
b.onclick = () => {
/* the bird at the top of the list stays there, or the chosen one if it is in view. In the app the thumbnails scroll with the page, under a photo that may stay on top. */
const page = getComputedStyle(box).overflowY === 'visible', low = q => document.querySelector(q)?.getBoundingClientRect().bottom || 0;
const p = page ? { top: Math.max(low('#thumbnailControls'), low('.docked')), bottom: document.getElementById('tabs')?.getBoundingClientRect().top || innerHeight } : box.getBoundingClientRect(), all = [...rows.querySelectorAll(item)], seen = all.filter(x => { const r = x.getBoundingClientRect(); return r.bottom > p.top + 4 && r.top < p.bottom; });
const stay = (page && seen[0] === all[0] ? null : seen.find(x => x.classList.contains('thumbnail-active'))) || seen[0], at = stay && Math.max(0, stay.getBoundingClientRect().top - p.top);
view = view === 'list' ? 'photos' : 'list'; keep(key, view); track((key === 'gallery' ? 'Thumbnails: ' : 'Explore: ') + view); /* shown like this in the app's dashboard */ draw(); sharp();
if (stay) (page ? window : box).scrollBy(0, stay.getBoundingClientRect().top - p.top - Math.min(at, p.bottom - p.top - stay.offsetHeight));
};
place(b); draw();
return () => view;
}

/* Thumbnails: the list also needs the names in words */
const grid = $('thumbnailGallery'), first = loadThumbnails;
const names = () => navList.forEach((name, i) => { const t = make('span', 'names'); t.append(make('strong', '', name), make('small', '', scientificNames[name] || '')); grid.children[i]?.append(t); });
loadThumbnails = (...a) => { first(...a); names(); };
viewSwitch('gallery', 'photos', $('thumbnailPanel'), grid, ':scope > div', b => $('toggleGalleryBtn').before(b));

/* Explore: its small photos are too small for the photo view */
const rows = $('birdListRows'), again = renderBirdList;
const sharp = () => { if (rows.classList.contains('as-photos')) rows.querySelectorAll('.bird-list-row').forEach(r => { const i = r.querySelector('img'), p = birds[r.querySelector('strong').textContent]?.photo; if (i && p && !i.dataset.big) { i.dataset.big = 1; i.src = smallUrl(p, 400); } }); };
/* The scientific names arrive after the first thumbnails */
const latin = () => navList.forEach((name, i) => { const s = grid.children[i]?.querySelector('.names small'); if (s && !s.textContent) s.textContent = scientificNames[name] || ''; });
renderBirdList = () => { again(); sharp(); latin(); };
viewSwitch('explore', 'list', rows, rows, '.bird-list-row', b => { const s = document.querySelector('.sidebar-search'), line = make('div', 'search-line'); s.before(line); line.append(s, b); });
if (grid.children.length) names();
sharp();
})();
