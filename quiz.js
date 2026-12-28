/* ================= QUIZ =================
   Which bird is this? Any photo in the gallery can come up. The wrong answers are birds from the same genus,
   then from the same group. quiz.json: {bird: [scientific name, group, ID note]}, from the Species sheet of BirdBlog_source.xlsx. */
(function () {
const LENGTHS = [5, 10, 15], WRONG = 3; /* questions per round, wrong answers per question */
const layout = document.getElementById('photoPanel'), tab = document.getElementById('quizTab');
const photo = document.getElementById('quizImage'), caption = document.getElementById('quizCaption'), panel = document.getElementById('quizPanel'), bar = caption.parentElement, expand = document.getElementById('quizExpand');
let cover = '', info = null, deck = [], round = [], at = 0, results = [], length = 10;

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (tag === 'button') e.type = 'button'; if (cls) e.className = cls; e.append(...kids); return e; };
const button = (cls, text, run) => { const b = el('button', cls, text); b.addEventListener('click', run); return b; };
const sci = name => info[name]?.[0] || '', group = name => info[name]?.[1] || '', note = name => info[name]?.[2] || '';
const named = name => [el('span', '', name), el('span', 'bird-sub is-sci', sci(name))];

/* Every photo comes up once before any comes back; a bird is asked only once in a round,
   and never the one whose name was just on the first page */
function draw(n) {
  const picked = [], later = [];
  for (let refills = 0; picked.length < n;) {
    if (!deck.length) {
      if (refills++) break;
      deck = shuffleArray(birdKeys.filter(b => !isPlaceholder(b)).flatMap(b => birds[b].photos.map(p => ({ bird: b, url: p.url }))));
    }
    const card = deck.pop();
    (card.bird === cover || picked.some(p => p.bird === card.bird) ? later : picked).push(card);
  }
  deck.unshift(...later);
  return picked;
}
function choices(bird) {
  const others = shuffleArray(Object.keys(info).filter(n => n !== bird && !n.includes('(hybrid)')));
  const genus = sci(bird).split(' ')[0];
  const near = [...others.filter(n => genus && sci(n).split(' ')[0] === genus), ...others.filter(n => group(bird) && group(n) === group(bird))];
  return shuffleArray([bird, ...new Set(near)].slice(0, WRONG + 1));
}

function show(url, alt, ...text) {
  const src = smallUrl(url, photoWidth());
  if (photo.getAttribute('src') !== src) { photo.style.opacity = '0'; photo.src = src; }
  photo.alt = alt;
  caption.replaceChildren(...text);
}
/* Tells the page which bird may be named now ('' while a question is open) and how the round goes: panel.js shows it */
const tell = bird => document.dispatchEvent(new CustomEvent('quizcaption', { detail: { bird, at, total: round.length, right: results.map(r => r.right) } }));
photo.addEventListener('load', () => { photo.style.opacity = '1'; });
photo.addEventListener('error', () => { if (photo.getAttribute('src')) caption.replaceChildren('This photo could not load.'); });

/* Title on top, the content in the middle (it scrolls if it must), the buttons at the bottom */
function page(title, body, foot = [], look = '') {
  panel.className = 'quiz-panel ' + look;
  expand.hidden = true;
  const h = el('h2', 'quiz-title', title), x = button('quiz-close', '×', close);
  h.tabIndex = -1; x.setAttribute('aria-label', 'Close the quiz');
  panel.replaceChildren(el('div', 'quiz-top', h, x), el('div', 'quiz-body', ...body), el('div', 'quiz-actions', ...foot));
  h.focus({ preventScroll: true });
}
function lengthPicker() {
  const box = el('fieldset', 'quiz-lengths', el('legend', '', 'Number of questions'));
  LENGTHS.forEach(n => {
    const input = el('input'); input.type = 'radio'; input.name = 'quizLength'; input.id = 'quizLength' + n; input.checked = n === length;
    input.addEventListener('change', () => { length = n; });
    box.append(el('label', '', input, el('span', '', String(n))));
  });
  return box;
}

/* The gallery's own photo and names stay in place until the first question */
function intro() {
  cover = birdKeys[currentBirdIndex];
  show(birds[cover].photo, cover, ...named(cover)); tell(cover);
  page('Test your bird knowledge', [button('fb-send', 'Take the quiz', start), lengthPicker()], [], 'quiz-intro');
}
function start() { track('quiz-start-' + length); round = draw(length); at = 0; results = []; ask(); }

function ask() {
  const q = round[at], options = el('div', 'quiz-options');
  show(q.url, 'Quiz photo: which bird is this?', `Photo ${at + 1} of ${round.length}`); tell('');
  choices(q.bird).forEach(name => {
    const b = button('quiz-option', '', () => answer(q, name, options));
    b.dataset.name = name; b.append(el('span', '', name, ' ', el('i', '', sci(name)))); /* two lines on a phone */ options.append(b);
  });
  page('Which bird is this?', [options]);
  if (round[at + 1]) new Image().src = smallUrl(round[at + 1].url, photoWidth()); /* next photo ready in advance */
}

function answer(q, picked, options) {
  const right = picked === q.bird, last = at === round.length - 1;
  results.push({ ...q, picked, right });
  if (!right) track('quiz-miss: ' + q.bird);
  options.querySelectorAll('button').forEach(b => {
    b.disabled = true;
    const mark = b.dataset.name === q.bird ? ['right', right ? '✓ Correct' : '✓ Answer'] : b.dataset.name === picked ? ['wrong', '✗ Your pick'] : null;
    if (mark) { b.classList.add(mark[0]); b.append(el('span', 'quiz-mark', mark[1])); }
  });
  photo.alt = q.bird; caption.replaceChildren(...named(q.bird)); tell(q.bird);
  options.classList.add('answered', ...(right ? ['solo'] : [])); /* on small screens only the answer and your pick stay */
  panel.querySelector('.quiz-title').textContent = right ? 'Correct' : 'Not quite';
  const tip = el('p', 'quiz-tip', el('strong', '', q.bird + '. '), note(q.bird)), shown = Date.now();
  tip.setAttribute('role', 'status');
  const next = button('fb-send', last ? 'See your score' : 'Next photo', () => {
    if (Date.now() - shown < 400) return; /* a double tap on an answer must not skip the note */
    if (last) finish(); else { at++; ask(); }
  });
  panel.querySelector('.quiz-body').append(tip);
  panel.querySelector('.quiz-actions').replaceChildren(el('span', 'quiz-count', `${results.filter(r => r.right).length} of ${results.length} correct`), next);
  next.focus({ preventScroll: true });
}

function finish() {
  const n = results.filter(r => r.right).length, list = el('div', 'quiz-options quiz-results');
  const look = r => { shown = r; show(r.url, r.bird, ...named(r.bird)); tell(r.bird); };
  let shown;
  results.forEach(r => {
    const b = button('quiz-option', '', () => look(r));
    b.append(el('span', '', r.bird), el('span', 'quiz-mark', r.right ? '✓' : `✗ ${r.picked}`)); list.append(b);
  });
  track(`quiz-done-${round.length}: ${n}`); /* the app's dashboard reads these */
  look(results[results.length - 1]);
  page(`You got ${n} of ${round.length}`, [el('p', 'quiz-text quiz-soft', 'Choose a bird to see its photo again.'), list], [lengthPicker(), button('fb-send', 'Play again', start)]);
  expand.hidden = false;
  expand.onclick = () => fullView(shown);
}
/* The site's usual full view, with this round's birds in it */
function fullView(r) {
  showSpecies(r.bird, results.map(x => x.bird));
  const n = birds[r.bird].photos.findIndex(p => p.url === r.url);
  if (n > 0) { lightboxPhoto = n; renderLightbox(); layoutLbCountries(); }
}
photo.addEventListener('click', () => { if (!expand.hidden) expand.click(); });

async function open() {
  if (slideshowRunning) stopSlideshow();
  bar.style.minHeight = bar.offsetHeight + 'px'; /* a long bird name can make this taller: keep it, so the page doesn't move */
  layout.classList.add('quiz-on'); tab.classList.add('open'); tab.setAttribute('aria-expanded', 'true');
  window.scrollTo({ top: 0 });
  try {
    if (!info) { page('Bird ID quiz', [el('p', 'quiz-text', 'Loading…')]); await galleryReady; info = await getJson('quiz.json', { cache: 'no-cache' }); }
    if (layout.classList.contains('quiz-on')) intro();
  } catch (e) { console.error(e); page('Bird ID quiz', [el('p', 'quiz-text', 'The quiz could not load. Close it and try again.')]); }
}
function close() {
  expand.hidden = true;
  bar.style.minHeight = '';
  layout.classList.remove('quiz-on'); tab.classList.remove('open'); tab.setAttribute('aria-expanded', 'false');
  photo.removeAttribute('src'); photo.style.opacity = '0'; tab.focus({ preventScroll: true });
}
tab.addEventListener('click', () => layout.classList.contains('quiz-on') ? close() : open());
document.addEventListener('keydown', e => { if (e.key === 'Escape' && layout.classList.contains('quiz-on') && lightbox.style.display !== 'flex') close(); }, true); /* first in line: Escape in the full view closes only that */
})();
