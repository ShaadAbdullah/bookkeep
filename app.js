/* Screens and interactions. Each screen is a function that returns HTML;
   clicks are handled in one place at the bottom through data-act attributes. */
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STATUS = { want: 'Want to read', reading: 'Currently reading', read: 'Read' };
const STATUS_SHORT = { ...STATUS, reading: 'Reading' };
const FORMAT = { physical: 'Physical book', ebook: 'E-book', audiobook: 'Audiobook' };
const CLOTH = ['blue', 'red', 'ochre', 'green', 'slate', 'plum', 'linen'];
const thisYear = () => new Date().getFullYear();
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const hash = s => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
const cloth = b => CLOTH[hash(b.title + b.author) % CLOTH.length];
const asDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const longDate = iso => iso.length === 4 ? iso : asDate(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const bookYear = b => (b.status === 'read' ? +b.finished.slice(0, 4) : b.status === 'reading' ? +b.started.slice(0, 4) : b.planYear) || null;
const byline = b => [b.author, b.year].filter(Boolean).join(', ');
// Any author's name leads to their page.
const authorLink = (b, cls = '') => b.author ? `<a class="author ${cls}" href="${esc(Authors.link(b))}" draggable="false">${esc(b.author)}</a>` : '';

let shelfYear = thisYear();
let goalOpen = false;
let datesOpen = false;
let landed = '';           // a book that was just finished, so it can drop onto the shelf
let focusNext = '';        // an element to focus once the next screen is drawn
let filters = { q: '', status: '', format: '', year: '', sort: 'recent' };
let lastPlace = '#/year';       // the screen a book was opened from
let editing = null;         // journal entry being edited
const drafts = {};          // unsent journal text, kept per book

function cover(b, size = 'M') {
  return `<span class="cover cloth-${cloth(b)}" aria-hidden="true"${b.id ? ` data-cover="${b.id}"` : ''}><span class="cover-title">${esc(b.title)}</span><span class="cover-author">${esc(b.author)}</span>${b.cover ? `<img src="${BooksAPI.coverURL(b.cover, size)}" alt="" loading="lazy" draggable="false">` : ''}</span>`;
}
const options = (map, sel) => Object.entries(map).map(([v, l]) => `<option value="${esc(v)}"${String(sel) === v ? ' selected' : ''}>${esc(l)}</option>`).join('');

/* ---------- Shelves ----------
   One shelf is used everywhere: this year, the planned pile and the lifetime bookshelf.
   Books face the front so they can be read, and any of them can be dragged off. */
function stand(b, note, extra = '') {
  return `<li class="stand${landed === b.id ? ' landing' : ''}" data-book="${b.id}"><a href="#/book/${b.id}" draggable="false" aria-keyshortcuts="Delete" style="--tall:${142 + hash(b.title) % 21}px">${cover(b)}<strong>${esc(b.title)}</strong>${note ? `<span class="note">${esc(note)}</span>` : ''}</a>${note ? '' : authorLink(b, 'note')}${extra}</li>`;
}
const shelfOf = (items, label, cls = '') => `<ol class="shelf ${cls}" data-shelf aria-label="${esc(label)}">${items}</ol>`;
const monthOf = b => b.finished.length > 4 ? asDate(b.finished).toLocaleDateString(undefined, { month: 'long' }) : '';
const dragHint = '<p class="drag-hint">To remove a book, drag it off the shelf<span class="by-touch"> (press and hold first)</span><span class="sr">, or focus it and press Delete</span>.</p>';

function yearShelf(year) {
  const books = Store.books.filter(b => b.status === 'read' && +b.finished.slice(0, 4) === year).sort((a, b) => a.finished.localeCompare(b.finished));
  const goal = Store.goal(year), left = Math.max(0, goal - books.length);
  const gaps = Array.from({ length: Math.min(left, 6) }, (_, i) => `<li class="stand gap"${i ? ' aria-hidden="true"' : ''}><i></i>${i ? '' : `<span class="note">Room for ${left} more</span>`}</li>`).join('');
  return { count: books.length, goal, html: books.length || left ? shelfOf(books.map(b => stand(b, monthOf(b) || String(year))).join('') + gaps, `Books read in ${year}`)
    : `<div class="shelf-empty"><p>${year === thisYear() ? 'Nothing on the shelf yet. Books you finish this year will stand here.' : `No books finished in ${year}.`}</p></div>` };
}

function yearView() {
  const now = thisYear();
  const reading = Store.books.filter(b => b.status === 'reading').sort((a, b) => b.started.localeCompare(a.started));
  // Books planned for an earlier year and never started carry over.
  const planned = Store.books.filter(b => b.status === 'want' && b.planYear && b.planYear <= now);
  const s = yearShelf(shelfYear);
  const firstYear = Math.min(now, ...Store.books.filter(b => b.status === 'read' && b.finished).map(b => +b.finished.slice(0, 4)));
  const reached = s.goal && s.count >= s.goal;
  const goalText = s.goal ? (reached ? `You set out to read ${s.goal}, and you have.` : `${s.count} of the ${s.goal} you hoped to read.`) : '';
  return `
  <section class="year" aria-labelledby="page-title">
    <div class="year-head">
      <h1 id="page-title" tabindex="-1">${s.count ? `${plural(s.count, 'book')} read in ${shelfYear}` : `Your reading in ${shelfYear}`}</h1>
      ${firstYear < now ? `<div class="year-nav"><button class="link" id="y-prev" data-act="year" data-by="-1" ${shelfYear <= firstYear ? 'disabled' : ''}>Earlier year</button><button class="link" id="y-next" data-act="year" data-by="1" ${shelfYear >= now ? 'disabled' : ''}>Later year</button></div>` : ''}
    </div>
    ${s.html}
    ${s.count || Store.account ? `<div class="under-shelf">${s.count ? dragHint : '<span></span>'}${shareButton('year', shelfYear)}</div>` : ''}
    ${goalOpen ? `<form class="goal" data-form="goal"><label for="goal">Books you'd like to read in ${shelfYear}</label><input id="goal" name="goal" type="number" min="1" max="1000" inputmode="numeric" value="${s.goal || ''}"><button class="btn small">Save goal</button>${s.goal ? '<button type="button" class="link" data-act="clear-goal">Remove goal</button>' : ''}<button type="button" class="link" data-act="goal">Cancel</button></form>`
      : `<p class="goal">${goalText} <button class="link" id="goal-btn" data-act="goal">${s.goal ? 'Change goal' : 'Set a goal for the year'}</button></p>`}
  </section>
  <section aria-labelledby="now-h">
    <h2 id="now-h">Reading now</h2>
    ${reading.length ? `<ul class="now">${reading.map(nowItem).join('')}</ul>` : `<p class="empty">You're between books. ${planned.length ? 'Pick one from the pile below.' : '<button class="link" data-act="open-add">Find your next one</button>'}</p>`}
  </section>
  <section aria-labelledby="plan-h">
    <h2 id="plan-h">Planned for ${now}</h2>
    ${planned.length ? shelfOf(planned.map(b => stand(b, '', `<button class="link" data-act="start" data-id="${b.id}" aria-label="Start reading ${esc(b.title)}">Start reading</button>`)).join(''), `Planned for ${now}`, 'with-action') : `<p class="empty">Nothing planned. When you add a book you want to read, you can plan it for this year.</p>`}
  </section>`;
}

function nowItem(b) {
  const last = b.entries[0];
  return `<li><a class="now-cover" href="#/book/${b.id}" tabindex="-1" aria-hidden="true">${cover(b, 'L')}</a>
    <div><h3><a href="#/book/${b.id}">${esc(b.title)}</a></h3><p class="by">${authorLink(b)}</p>
    ${progress(b)}
    ${last ? `<blockquote class="last ${last.kind}"><p>${esc(last.text)}</p></blockquote>` : ''}
    <p class="row"><a class="action" href="#/book/${b.id}" data-act="write" data-id="${b.id}">Write a note</a><button class="link" data-act="finish" data-id="${b.id}" aria-label="Finish ${esc(b.title)}">I finished it</button></p></div></li>`;
}
function progress(b) {
  const box = `<input id="p-${b.id}" type="number" inputmode="numeric" min="0" max="${b.pages || 50000}" value="${b.page}" data-change="page" data-id="${b.id}">`;
  if (!b.pages) return `<div class="progress"><label for="p-${b.id}">On page</label> ${box}</div>`;
  return `<div class="progress"><input class="track" id="s-${b.id}" type="range" min="0" max="${b.pages}" value="${b.page}" style="--at:${b.page / b.pages * 100}%" data-input="track" data-change="page" data-id="${b.id}" aria-label="Page reached in ${esc(b.title)}"><label for="p-${b.id}">Page</label> ${box} <span>of ${b.pages}</span></div>`;
}
/* ---------- Front page: where everyone lands, signed in or not ---------- */
function frontView() {
  const any = Store.books.length > 0;
  return `<section class="welcome"><h1 id="page-title" tabindex="-1">Keep the books you read, and what you thought of them</h1>
  <p>${any ? "Started something new, or just finished one? Add it here, and write down what you thought while it's fresh." : "Add the book you're reading now. Bookkeep fills in the cover and the details, and you write the rest."}</p>
  <p class="row"><button class="btn" data-act="open-add">${any ? 'Add another book' : 'Add your first book'}</button>${any ? '<a class="action" href="#/year">See your books this year</a>' : '<a class="action" href="?demo#/year">Look around a sample library</a>'}</p>
  <ul class="shelf front" aria-label="Books to explore">${frontShelf().map((b, i) => `<li class="stand"><button id="front-${i}" data-act="front" data-i="${i}" aria-label="${esc(b.title)} by ${esc(b.author)}" style="--tall:${142 + hash(b.title) % 21}px">${cover(b)}</button></li>`).join('')}</ul>
  <p class="front-hint">Pick a cover to see what the book is about.</p></section>`;
}

/* ---------- My bookshelf: everything ever read ---------- */
function bookshelfView() {
  const read = Store.books.filter(b => b.status === 'read');
  const years = new Map();
  [...read].sort((a, b) => b.finished.localeCompare(a.finished)).forEach(b => { const y = b.finished.slice(0, 4); years.set(y, [...(years.get(y) || []), b]); });
  const first = [...years.keys()].filter(Boolean).pop();
  // This year always has a shelf, so there's somewhere to drag a book to in January.
  const now = String(thisYear()), shelves = [...years];
  if (!years.has(now)) shelves.unshift([now, []]);
  return `<div class="year-head shelf-top"><div><h1 id="page-title" tabindex="-1">My bookshelf</h1>
    <p class="by">${read.length ? `${plural(read.length, 'book')} read${first ? `, going back to ${first}` : ''}` : 'Every book you have ever read'}</p></div>
    <div class="row">${read.length || Store.account ? shareButton('all', 0) : ''}<button class="btn quiet" data-act="open-past">Add books you've read</button></div></div>
  ${read.length ? `<p class="drag-hint">Drag a book to another year to move it, or off the shelves to remove it<span class="by-touch"> (press and hold first)</span><span class="sr">. With a keyboard, open a book to change its year, or focus it and press Delete to remove it</span>.</p>` + shelves.map(([y, list]) => `<section class="shelf-year" data-year="${y}"><h2>${y || 'Some time ago'}</h2>${shelfOf(list.map(b => stand(b, '')).join('') || '<li class="stand bare"><span class="note">Nothing here yet</span></li>', y ? `Read in ${y}` : 'Read, year not known')}</section>`).join('')
    : `<div class="shelf-empty"><p>Start with the books you remember best. You can add a year for each one, or leave it out.</p></div>`}`;
}

/* ---------- Library ---------- */
function libraryView() {
  const years = [...new Set(Store.books.map(bookYear).filter(Boolean))].sort((a, b) => b - a);
  if (filters.year && !years.includes(+filters.year)) filters.year = '';
  return `<h1 id="page-title" tabindex="-1">All books</h1>
  <form class="filters" data-form="none" role="search">
    <div class="f-search"><label for="f-q">Search your books</label><input id="f-q" type="search" data-filter="q" value="${esc(filters.q)}" placeholder="Title, author or something you wrote"></div>
    <div><label for="f-status">Status</label><select id="f-status" data-filter="status">${options({ '': 'All', ...STATUS }, filters.status)}</select></div>
    <div><label for="f-format">Format</label><select id="f-format" data-filter="format">${options({ '': 'All', ...FORMAT }, filters.format)}</select></div>
    <div><label for="f-year">Year</label><select id="f-year" data-filter="year"><option value="">All</option>${years.map(y => `<option${+filters.year === y ? ' selected' : ''}>${y}</option>`).join('')}</select></div>
    <div><label for="f-sort">Sort by</label><select id="f-sort" data-filter="sort">${options({ recent: 'Newest first', title: 'Title', author: 'Author', rating: 'Rating' }, filters.sort)}</select></div>
  </form><div id="results">${libraryResults()}</div>`;
}
function libraryResults() {
  if (!Store.books.length) return `<p class="empty">Your library is empty. <button class="link" data-act="open-add">Add a book</button></p>`;
  const q = filters.q.trim().toLowerCase();
  const when = b => b.finished || b.started || b.added;
  const sorts = { recent: (a, b) => when(b).localeCompare(when(a)), title: (a, b) => a.title.localeCompare(b.title), author: (a, b) => a.author.localeCompare(b.author), rating: (a, b) => b.rating - a.rating };
  const list = Store.books.filter(b =>
    (!q || [b.title, b.author, b.thoughts, ...b.entries.map(e => e.text)].join('\n').toLowerCase().includes(q)) &&
    (!filters.status || b.status === filters.status) && (!filters.format || b.format === filters.format) &&
    (!filters.year || bookYear(b) === +filters.year)).sort(sorts[filters.sort]);
  if (!list.length) return `<p class="empty" role="status">No books match. <button class="link" data-act="clear-filters">Clear filters</button></p>`;
  const groups = filters.status || filters.sort !== 'recent' ? [['', list]] : ['reading', 'want', 'read'].map(s => [s, list.filter(b => b.status === s)]).filter(g => g[1].length);
  return `<p class="count" role="status">${plural(list.length, 'book')}</p>` + groups.map(([s, bs]) => `<section class="group">${s ? `<h2>${STATUS[s]}</h2>` : ''}<ul class="grid">${bs.map(b => `<li><a href="#/book/${b.id}">${cover(b)}<strong>${esc(b.title)}</strong></a>${authorLink(b)}${b.rating ? `<span class="stars" role="img" aria-label="Rated ${b.rating} out of 5">${'★'.repeat(b.rating)}</span>` : ''}</li>`).join('')}</ul></section>`).join('');
}

/* ---------- One book ---------- */
const ICON = {
  physical: '<path d="M5 4h6a2 2 0 0 1 1 .6A2 2 0 0 1 13 4h6v15h-6a1 1 0 0 0-1 1 1 1 0 0 0-1-1H5zM12 5v14"/>',
  ebook: '<rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M9 7h6M9 10h6M9 13h4"/>',
  audiobook: '<path d="M5 15v-3a7 7 0 0 1 14 0v3"/><rect x="4" y="14" width="4" height="6" rx="1"/><rect x="16" y="14" width="4" height="6" rx="1"/>',
};
const icon = f => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${ICON[f]}</svg>`;
function choices(name, map, value, id, pic) {
  return `<fieldset class="seg"><legend class="sr">${name}</legend>${Object.entries(map).map(([v, l]) => `<label><input type="radio" id="${name}-${v}" name="${name}" value="${v}" data-change="${name.toLowerCase()}" data-id="${id}"${v === value ? ' checked' : ''}><span>${pic ? icon(v) : ''}${l}</span></label>`).join('')}</fieldset>`;
}
function dates(b) {
  if (b.status === 'want') return '';
  if (datesOpen) {
    const exact = b.finished.length > 4 ? b.finished : '';
    return `<div class="dates"><label for="started">Started</label><input type="date" id="started" data-change="started" data-id="${b.id}" value="${b.started}" max="${Store.today()}">
      ${b.status === 'read' ? `<label for="finished">Finished</label><input type="date" id="finished" data-change="finished" data-id="${b.id}" value="${exact}" max="${Store.today()}"><label for="fin-year">Or just the year</label><input type="number" id="fin-year" data-change="fin-year" data-id="${b.id}" value="${exact ? '' : b.finished}" min="1900" max="${thisYear()}" inputmode="numeric">` : ''}
      <button class="link" id="dates-btn" data-act="dates">Done</button></div>`;
  }
  const said = [b.started && `Started ${longDate(b.started)}`, b.status === 'read' && (b.finished ? `Finished ${b.finished.length === 4 ? 'in ' : ''}${longDate(b.finished)}` : 'Finished some time ago')].filter(Boolean);
  return `<p class="said">${said.join('<br>')} <button class="link" id="dates-btn" data-act="dates">${said.length ? 'Change' : 'Add a start date'}</button></p>`;
}
const PROMPT = { note: 'Write down a thought while you have it', passage: 'Copy out a passage you want to keep' };
function bookView(b) {
  const now = thisYear(), d = drafts[b.id] || { text: '', kind: 'note', page: '' };
  const planned = b.planYear && b.planYear <= now;
  return `<article class="book">
  <aside>
    ${cover(b, 'L')}
    ${choices('Status', STATUS_SHORT, b.status, b.id)}
    ${b.status === 'reading' ? progress(b) : ''}
    ${b.status === 'want' ? `<label class="check"><input type="checkbox" id="plan" data-change="plan" data-id="${b.id}"${planned ? ' checked' : ''}> Planned for ${now}</label>` : ''}
    ${dates(b)}
    ${choices('Format', { physical: 'Print', ebook: 'E-book', audiobook: 'Audio' }, b.format, b.id, true)}
  </aside>
  <div class="pages">
    <header><h1 id="page-title" tabindex="-1">${esc(b.title)}</h1>
    <p class="by">${authorLink(b)}</p>
    <p class="facts">${[b.year && `First published ${b.year}`, b.publisher && esc(b.publisher), b.pages && plural(b.pages, 'page')].filter(Boolean).join('. ')}</p>
    <fieldset class="rating"><legend class="sr">Your rating</legend>${[1, 2, 3, 4, 5].map(n => `<label class="${n <= b.rating ? 'on' : ''}"><input type="radio" name="rating" id="r${n}" value="${n}" data-change="rating" data-id="${b.id}"${n === b.rating ? ' checked' : ''}><span aria-hidden="true">★</span><span class="sr">${plural(n, 'star')}</span></label>`).join('')}${b.rating ? `<button type="button" class="link" data-act="unrate" data-id="${b.id}">Clear</button>` : '<span class="rate-me">Rate it</span>'}</fieldset>
    <details id="about"${b.description ? '' : ' hidden'}><summary>About this book</summary><p id="about-text">${esc(b.description)}</p></details></header>
    <section><h2><label for="thoughts">What you thought</label></h2>
      <textarea id="thoughts" class="write ruled" data-input="thoughts" data-id="${b.id}" rows="3" placeholder="Did you like it? Would you hand it to a friend?">${esc(b.thoughts)}</textarea><p class="saved" id="saved" role="status"></p></section>
    <section><h2 id="journal-h">Journal</h2>
      <form class="composer${d.text ? ' open' : ''}" data-form="entry" data-id="${b.id}" data-kind="${d.kind}">
        <label class="sr" for="entry">New journal entry</label>
        <textarea id="entry" class="write" data-input="draft" data-id="${b.id}" rows="1" placeholder="${PROMPT[d.kind]}">${esc(d.text)}</textarea>
        <div class="row"><fieldset class="kinds"><legend class="sr">Kind of entry</legend>${[['note', 'Note'], ['passage', 'Passage']].map(([v, l]) => `<label><input type="radio" name="kind" id="kind-${v}" value="${v}" data-input="draft" data-id="${b.id}"${d.kind === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
        <label class="inline" for="at">Page</label><input id="at" type="number" min="1" max="50000" inputmode="numeric" data-input="draft" data-id="${b.id}" value="${esc(d.page)}"><button class="btn small">Add to journal</button></div>
      </form>
      ${b.entries.length ? `<ol class="entries">${b.entries.map(e => entry(b, e)).join('')}</ol>` : ''}
    </section>
    <p class="remove"><button class="link danger" data-act="remove" data-id="${b.id}">Remove this book</button></p>
  </div></article>`;
}
// Books added in bulk, or from the sample, get their description the first time they're opened.
const asked = new Set();
function describe(b) {
  if (!b.key || b.description || asked.has(b.id)) return;
  asked.add(b.id);
  BooksAPI.description(b.key).then(t => {
    if (!t || !Store.book(b.id)) return;
    Store.update(b.id, { description: t });
    if (location.hash === '#/book/' + b.id && $('#about')) { $('#about-text').textContent = t; $('#about').hidden = false; }
  }, () => asked.delete(b.id));
}
function entry(b, e) {
  if (editing === e.id) return `<li><form data-form="edit-entry" data-id="${b.id}" data-entry="${e.id}"><label class="sr" for="edit-text">Edit entry</label><textarea id="edit-text" class="write" rows="4">${esc(e.text)}</textarea><div class="row"><button class="btn small">Save changes</button><button type="button" class="link" data-act="cancel-edit">Cancel</button></div></form></li>`;
  return entryHTML(e, `<p class="row"><button class="link" data-act="edit-entry" data-entry="${e.id}">Edit</button><button class="link" data-act="remove-entry" data-id="${b.id}" data-entry="${e.id}">Delete</button></p>`);
}
function entryHTML(e, extra = '') {
  const tag = e.kind === 'passage' ? 'blockquote' : 'div';
  return `<li class="${e.kind}"><p class="when"><time datetime="${e.date}">${longDate(e.date)}</time>${e.page ? `, page ${e.page}` : ''}</p><${tag} class="text">${esc(e.text)}</${tag}>${extra}</li>`;
}

/* ---------- Sharing a shelf ---------- */
const shareButton = (scope, year) => Store.demo || !(Store.account || Cloud.open) ? '' : `<button class="btn quiet" id="share-btn" data-act="share" data-scope="${scope}" data-year="${year}">${scope === 'all' ? 'Share bookshelf' : `Share my ${year}`}</button>`;
let sharing = null;          // { scope, year, link } while the window is open
const shelfTitle = (name, scope, year) => scope === 'all' ? `${name}'s bookshelf` : `${name}'s ${year} in books`;
const shareURL = token => location.origin + location.pathname + '#/shared/' + token;
async function openShare(scope, year) {
  const d = $('#share'), mine = sharing = { scope, year, link: null };
  shareBody('<p class="hint" role="status">One moment...</p>');
  if (!d.open) d.showModal();
  if (!Store.account) return shareBody(`<p>Sign in first, so your link always shows your latest books.</p><p><button class="btn" data-act="google">Continue with Google</button></p>`);
  try {
    if (!Cloud.ready) throw new Error('not connected');
    mine.link = await Cloud.links.get(scope, year);
    if (sharing === mine) shareForm();
  } catch (e) { console.warn('Share:', e.message); if (sharing === mine) shareBody(`<p role="alert">Your link couldn't be reached. Check your connection.</p><p><button class="btn" data-act="share" data-scope="${scope}" data-year="${year}">Try again</button></p>`); }
}
function shareBody(html) {
  $('#share').innerHTML = `<div class="add-head"><h2 id="share-title">${sharing.scope === 'all' ? 'Share your bookshelf' : `Share your ${sharing.year}`}</h2><button class="link" data-act="close-share">Close</button></div>${html}`;
}
function shareForm() {
  const { link, scope, year } = sharing;
  shareBody(`${link ? `<div class="share-link"><label for="share-url">Anyone with this link can see the shelf</label><input id="share-url" type="text" readonly value="${esc(shareURL(link.token))}"><p class="row"><button class="btn" data-act="copy-link">Copy link</button>${navigator.share ? '<button class="btn quiet" data-act="send-link">Send it...</button>' : ''}<a class="action" href="#/shared/${link.token}">See what they see</a></p></div>` : ''}
    <form data-form="share">
      <p><label for="share-name">Name to show</label><input id="share-name" type="text" required maxlength="60" autocomplete="off" value="${esc(link ? link.name : Store.account.name.split(' ')[0])}"></p>
      <label class="check"><input type="checkbox" id="share-ratings" data-change="share-ratings"${link && link.show_ratings ? ' checked' : ''}> Show my star ratings</label>
      <label class="check"><input type="checkbox" id="share-notes" data-change="share-notes" aria-describedby="share-notes-hint"${link && link.show_notes ? ' checked' : ''}> Let people read my notes and journal</label>
      <p class="hint under-check" id="share-notes-hint">This covers what you thought of each book, and every journal entry and saved passage with its date, for all the finished books on this shelf.</p>
      <p class="hint">They'll see the books you've finished${scope === 'year' ? ` in ${year}` : ''}, with covers, authors and ${scope === 'year' ? 'the month' : 'the year'} you finished them. Your ratings, notes and journal stay hidden unless you tick them here. Your email and the books you're reading or planning are never shown, and nobody can change anything. The page keeps up with your shelf.</p>
      <p class="row"><button class="btn${link ? ' quiet' : ''}">${link ? 'Save name' : 'Make a link'}</button>${link ? '<button type="button" class="link danger" data-act="stop-share">Stop sharing</button>' : ''}</p>
    </form>`);
}
async function saveShare(button) {
  const mine = sharing, name = $('#share-name').value.trim(), says = { name, show_ratings: $('#share-ratings').checked, show_notes: $('#share-notes').checked };
  if (!name) { $('#share-name').value = ''; $('#share-name').reportValidity(); return; }
  button.disabled = true;
  try {
    const had = mine.link;
    mine.link = had ? await Cloud.links.change(had.token, says) : await Cloud.links.make(mine.scope, mine.year, says);
    if (!mine.link) throw new Error('the link is gone');
    const synced = await Cloud.flush();       // so the page has the newest books straight away
    if (sharing !== mine) return;
    shareForm();
    if (!had) { $('#share-url').focus(); $('#share-url').select(); }
    toast(!synced ? "Link ready. Your newest changes will show once they've been saved to your account." : had ? 'Name saved' : 'Your link is ready');
  } catch (e) {
    console.warn('Share:', e.message);
    if (sharing === mine) openShare(mine.scope, mine.year);    // shows the true state, such as a link made on another device
    toast("That didn't save. Try again.");
  }
}

// With a link already out, a tick takes effect at once. Nobody should close the window thinking
// their notes are hidden when they aren't. If it can't be saved, the tick goes back.
async function setShare(box, field) {
  const mine = sharing;
  if (!mine || !mine.link) return;          // no link yet: the ticks are saved when it's made
  const on = box.checked, boxes = [$('#share-ratings'), $('#share-notes')], what = field === 'show_notes' ? 'notes and journal' : 'ratings';
  boxes.forEach(b => { b.disabled = true; });
  try {
    const link = await Cloud.links.change(mine.link.token, { [field]: on });
    if (!link) throw new Error('the link is gone');
    mine.link = link;
    toast(on ? `People with the link can now see your ${what}` : `Your ${what} are now hidden from people with the link`);
    if (on) Cloud.flush();
  } catch (e) {
    console.warn('Share:', e.message); box.checked = !on;
    toast(on ? `That didn't save. Your ${what} are still hidden.` : `That didn't save. People can still see your ${what}, so try again.`);
  }
  boxes.forEach(b => { b.disabled = false; });
  if (sharing === mine && box.isConnected) box.focus();
}

/* ---------- Someone else's shelf ----------
   Read only. It never touches the visitor's own books, and everything on it is treated as
   plain text, because it was written by somebody else. */
let guest = { token: '', state: '', shelf: null, books: [] };
function loadShared(token) {
  guest = { token, state: 'busy', shelf: null, books: [] };
  const mine = guest, done = state => { mine.state = state; if (guest === mine && location.hash === '#/shared/' + token) { if ($('dialog[open]')) late = true; else render(true); } };
  Cloud.sharedShelf(token).then(s => {
    if (!s || !Array.isArray(s.books)) return done('none');
    mine.shelf = { name: String(s.name || 'A reader').slice(0, 60), scope: s.scope === 'all' ? 'all' : 'year', year: Number(s.year) || 0 };
    mine.books = s.books.map(b => { const c = Store.tidyBook({ ...b, status: 'read' }); return { key: c.key, title: c.title, author: c.author, cover: c.cover, year: c.year, rating: c.rating, thoughts: c.thoughts.trim(), entries: c.entries.filter(e => e.text.trim()), when: /^\d{4}(-\d{2})?$/.test(b.finished) ? b.finished : '' }; });
    done('ready');
  }, e => { console.warn('Shared shelf:', e.message); done('failed'); });
}
const hasNotes = b => !!(b.thoughts || b.entries.length);
// Somebody's notes on one book, to read and not to change.
function readNotes(i) {
  const b = guest.books[i], own = b.key && Store.books.find(x => x.key === b.key), who = guest.shelf.name;
  past = false; found = [];
  addBody.innerHTML = `<div class="add-head"><h2 id="add-title" tabindex="-1">${esc(b.title)}</h2><button class="link" data-act="close-add">Close</button></div>
    <div class="chosen guest-head">${cover(b)}<div><p class="by">${authorLink(b)}</p>
    ${b.rating ? `<p class="stars" role="img" aria-label="Rated ${b.rating} out of 5">${'★'.repeat(b.rating)}</p>` : ''}
    ${own ? `<p><a class="action" href="#/book/${own.id}">Open your own copy</a></p>` : Store.demo ? '' : `<p><button class="btn quiet" data-act="guest-add" data-i="${i}">Add it to your books</button></p>`}</div></div>
    <div class="reading-notes">${b.thoughts ? `<section><h3>What ${esc(who)} thought</h3><p class="thought">${esc(b.thoughts)}</p></section>` : ''}
    ${b.entries.length ? `<section><h3>${esc(who)}'s journal</h3><ol class="entries">${b.entries.map(e => entryHTML(e)).join('')}</ol></section>` : ''}</div>`;
  if (!addBox.open) addBox.showModal();
  addBody.scrollTop = 0; $('#add-title').focus();
}
function sharedView(token) {
  if (guest.token !== token) loadShared(token);
  const h = text => `<h1 id="page-title" tabindex="-1">${text}</h1>`;
  if (guest.state === 'busy') return h('Fetching the shelf...');
  if (guest.state === 'failed') return h("The shelf didn't load") + '<p class="empty">Check your connection. <button class="link" data-act="shared-again">Try again</button></p>';
  if (guest.state !== 'ready') return h("This shelf isn't shared any more") + '<p class="empty">Its owner may have stopped sharing it, or part of the link may be missing.</p><p><a class="action" href="#/">See what Bookkeep is</a></p>';
  const { name, scope, year } = guest.shelf, books = guest.books.map((b, i) => ({ ...b, i }));
  const card = b => {
    const own = b.key && Store.books.find(x => x.key === b.key);
    const month = scope === 'year' && b.when.length === 7 ? asDate(b.when + '-01').toLocaleDateString(undefined, { month: 'long' }) : '';
    return `<li class="stand"><button data-act="guest-book" data-i="${b.i}" style="--tall:${142 + hash(b.title) % 21}px">${cover(b)}<strong>${esc(b.title)}</strong></button>${authorLink(b, 'note')}${b.rating ? `<span class="note stars" role="img" aria-label="Rated ${b.rating} out of 5">${'★'.repeat(b.rating)}</span>` : own ? '<span class="note mine">You have this</span>' : month ? `<span class="note">${month}</span>` : ''}${hasNotes(b) ? `<button class="link has-notes" data-act="guest-book" data-i="${b.i}" aria-label="Read the notes on ${esc(b.title)}">Read the notes</button>` : ''}</li>`;
  };
  const groups = new Map();
  if (scope === 'year') groups.set(String(year), books);
  else [...books].reverse().forEach(b => { const y = b.when.slice(0, 4); groups.set(y, [...(groups.get(y) || []), b]); });
  const shelfHTML = (list, label) => `<ol class="shelf shared${books.some(hasNotes) ? ' noted' : ''}" aria-label="${esc(label)}">${list.map(card).join('')}</ol>`;
  return `<div class="shelf-top">${h(esc(shelfTitle(name, scope, year)))}
    <p class="by">${plural(books.length, 'book')} read. Pick one to see what it's about${Store.demo ? '' : ' or add it to your own'}.</p></div>
    ${!books.length ? '<div class="shelf-empty"><p>Nothing on this shelf yet.</p></div>' : scope === 'year' ? shelfHTML(books, `Read in ${year}`)
      : [...groups].sort((a, b) => b[0].localeCompare(a[0])).map(([y, list]) => `<section class="shelf-year"><h2>${y || 'Some time ago'}</h2>${shelfHTML(list, y ? `Read in ${y}` : 'Read, year not known')}</section>`).join('')}
    ${Store.books.length ? '' : '<p class="start-own"><a class="btn" href="#/">Start your own bookshelf</a></p>'}`;
}

/* ---------- Author ---------- */
let workSort = 'known';
let shownWorks = [];        // what's on the author page right now, so a tap knows its book
function workCard(b) {
  const own = Store.books.find(x => x.key && x.key === b.key);
  const inside = `${cover(own || b)}<strong>${esc(b.title)}</strong><span class="note">${own ? STATUS_SHORT[own.status] : b.year || ''}</span>`;
  const tall = `style="--tall:${142 + hash(b.title) % 21}px"`;
  return `<li class="stand">${own ? `<a class="yours" href="#/book/${own.id}" ${tall}>${inside}</a>` : `<button data-act="work" data-key="${esc(b.key)}" ${tall}>${inside}</button>`}</li>`;
}
function authorView(ref) {
  if (!Authors.isKey(ref)) {
    return `<h1 id="page-title" tabindex="-1">${finding === 'none' ? "This author's page can't be found" : 'Finding the author...'}</h1>${finding === 'none' ? '<p class="empty">Open Library may not have a page for them, or it may not be answering. <button class="link" data-act="find-again">Try again</button></p>' : ''}`;
  }
  const a = Authors.open(ref, () => authorChanged(ref)), p = a.person;
  if (a.failed === 'person') return `<h1 id="page-title" tabindex="-1">This page didn't load</h1><p class="empty">Open Library didn't answer. <button class="link" data-act="author-again">Try again</button></p>`;
  if (!p) return '<h1 id="page-title" tabindex="-1">Opening the author\'s page...</h1>';
  const year = y => y === 'unknown' ? '' : y < 0 ? `${-y} BC` : y;
  const life = p.died ? (p.born && year(p.died) ? `${year(p.born)} to ${year(p.died)}` : year(p.died) ? `Died ${year(p.died)}` : '') : p.born ? `Born ${year(p.born)}` : '';
  const about = p.about.replace(/\s*\([^)]*\d{3,4}[^)]*\)\s*$/, '');
  const mine = Store.books.filter(b => b.status === 'read' && (a.works || []).some(w => w.key === b.key)).length;
  return `<header class="author-head">${p.photo ? `<img class="portrait" src="${esc(p.photo)}" alt="${esc(p.name)}">` : ''}
    <div><h1 id="page-title" tabindex="-1">${esc(p.name)}</h1>
    <p class="by">${[esc(about), life].filter(Boolean).join('. ')}</p>
    ${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : ''}
    <p class="facts">${p.wikipedia ? `Introduction from <a href="${esc(p.wikipedia)}" target="_blank" rel="noopener">Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA</a>. ${p.photo ? 'The photo is credited there too. ' : ''}` : ''}<a href="https://openlibrary.org/authors/${p.key}" target="_blank" rel="noopener">See them on Open Library</a></p></div></header>
  ${p.living ? newsBlock(a, p) : ''}
  ${worksBlock(a, mine)}`;
}
function newsBlock(a, p) {
  const more = 'https://news.google.com/search?q=' + encodeURIComponent(`"${p.name}" new book`);
  return `<section class="news" aria-labelledby="news-h"><h2 id="news-h">In the news</h2>
    ${a.news && a.news.length ? `<ul>${a.news.map(n => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><span>The Guardian, ${longDate(n.date)}</span></li>`).join('')}</ul>` : ''}
    <p><a class="action" href="${esc(more)}" target="_blank" rel="noopener">Search Google News for ${esc(p.name)}'s new work</a></p></section>`;
}
function worksBlock(a, mine) {
  if (a.failed === 'works' && !a.works) return `<section><h2>Books</h2><p class="empty">The list of books didn't load. <button class="link" data-act="author-again">Try again</button></p></section>`;
  if (!a.works) return '<section><h2>Books</h2><p class="empty" role="status">Gathering their books...</p></section>';
  const by = { known: (x, y) => y.editions - x.editions, newest: (x, y) => (y.year || 0) - (x.year || 0), title: (x, y) => x.title.localeCompare(y.title) }[workSort];
  const sorted = [...a.works].sort(by), english = sorted.filter(b => b.english), other = sorted.filter(b => !b.english);
  const main_ = english.length ? english : other, rest = english.length ? other : [];
  shownWorks = sorted;
  if (!sorted.length) return '<section><h2>Books</h2><p class="empty">Open Library doesn\'t list any books for them.</p></section>';
  return `<section aria-labelledby="works-h"><div class="year-head"><h2 id="works-h">Books</h2><p class="sorter"><label for="work-sort">Sort by</label> <select id="work-sort" data-change="work-sort">${options({ known: 'Best known', newest: 'Newest', title: 'Title' }, workSort)}</select></p></div>
    ${mine ? `<p class="hint">You've read ${mine} of them.</p>` : ''}
    <ul class="shelf works">${main_.map(workCard).join('')}</ul>
    ${rest.length ? `<details class="others"><summary>${plural(rest.length, 'book')} listed only in other languages</summary><ul class="shelf works">${rest.map(workCard).join('')}</ul></details>` : ''}
    ${a.end ? '' : `<p><button class="btn quiet" id="more-works" data-act="more-works">Show more books</button></p>`}
    <p class="hint">This list comes from Open Library, so it can include collections and miss some books.</p></section>`;
}
const onAuthor = ref => location.hash === '#/author/' + ref;
function authorChanged(ref) {
  if (!onAuthor(ref) || $('dialog[open]')) { late = onAuthor(ref); return; }
  const open = $('.others') && $('.others').open;
  render(true);
  if (open && $('.others')) $('.others').open = true;
}
let late = false;            // the page changed behind an open window, so redraw when it closes
// Turns "the author of this book" into the author's own address.
let finding = '';
async function findAuthor(ref) {
  finding = 'busy';
  const known = (Store.books.find(b => b.key === '/works/' + ref.slice(3)) || frontShelf().find(b => b.key === '/works/' + ref.slice(3)) || {}).author || authorHint;
  let key = '';
  try { key = await Authors.find(ref, known); } catch (e) { console.warn('Author lookup:', e.message); }
  if (!onAuthor(ref)) return;
  if (!key) { finding = 'none'; return render(true); }
  finding = '';
  history.replaceState(history.state, '', '#/author/' + key);
  stack[pos] = shown = location.hash;
  render(true);
}
let authorHint = '';         // the name that was tapped, for books that aren't saved yet

/* ---------- Going back ----------
   Each screen gets a number in the browser's history, so our Back button, the browser's
   and a phone's back gesture all agree on where "back" is. */
let pos = (history.state && history.state.n) || 0;
const stack = [];
function track() {
  const n = history.state && history.state.n;
  if (n != null) pos = n;
  else { pos = stack.length ? pos + 1 : pos; history.replaceState({ n: pos }, ''); stack.length = pos; }
  stack[pos] = location.hash || '#/';
}
const missing = hash => /^#\/book\//.test(hash || '') && !Store.book(hash.slice(7));
function placeName(hash) {
  if (!hash) return '';       // after a reload we know there's a page to go back to, but not which
  const [, route = '', id = ''] = (hash || '').split('/');
  if (route === 'shared') return guest.shelf && guest.token === id ? shelfTitle(guest.shelf.name, guest.shelf.scope, guest.shelf.year) : '';
  if (route === 'book') return (Store.book(id) || {}).title || '';
  if (route === 'author') return (Authors.known(id) || {}).name || '';
  return { '': 'the front page', year: 'This year', bookshelf: 'My bookshelf', library: 'All books' }[route] || '';
}
const backTo = () => pos > 0 ? (missing(stack[pos - 1]) ? lastPlace : stack[pos - 1] || '') : /^#\/(book|author)\//.test(location.hash) ? lastPlace : '#/';
function goBack() {
  if (pos > 0 && !missing(stack[pos - 1])) history.back();
  else location.hash = backTo();
}
function backBar() {
  const name = placeName(backTo());
  return `<nav class="back" aria-label="Back"><button class="link" id="back" data-act="back"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>${name ? `Back to ${esc(name)}` : 'Back'}</button></nav>`;
}

/* ---------- Routing ---------- */
let firstRender = true, shown = '', goingBack = false;
const scrolls = {};
function render(keep = false) {
  const [, route = '', id = ''] = (location.hash || '#/').split('/');
  const el0 = keep && document.activeElement, active = el0 ? el0.id : '';
  const caret = el0 && el0.matches('textarea') ? [el0.selectionStart, el0.selectionEnd] : null;
  const y = window.scrollY;
  if (!keep && shown) { scrolls[shown] = y; if (!/^#\/(book|author)\//.test(shown)) lastPlace = shown; }
  let title = 'Bookkeep', nav = '', b = null;
  if (route === 'library') { main.innerHTML = libraryView(); title = 'All books, Bookkeep'; nav = 'library'; }
  else if (route === 'bookshelf') { main.innerHTML = bookshelfView(); title = 'My bookshelf, Bookkeep'; nav = 'bookshelf'; }
  else if (route === 'book') {
    b = Store.book(id); nav = '';
    main.innerHTML = b ? bookView(b) : `<h1 id="page-title" tabindex="-1">That book isn't here</h1><p class="empty">It may have been removed. <a href="#/library">See all your books</a></p>`;
    title = (b ? b.title : 'Not found') + ', Bookkeep';
  } else if (route === 'shared') {
    main.innerHTML = sharedView(id); nav = '';
    title = (guest.shelf ? shelfTitle(guest.shelf.name, guest.shelf.scope, guest.shelf.year) : 'Shared shelf') + ', Bookkeep';
  } else if (route === 'author') {
    main.innerHTML = authorView(id);
    const p = Authors.known(id); title = (p ? p.name : 'Author') + ', Bookkeep'; nav = '';
  } else if (route === 'year') { main.innerHTML = yearView(); title = 'This year, Bookkeep'; nav = 'year'; }
  else main.innerHTML = frontView();
  if (route) main.insertAdjacentHTML('afterbegin', backBar());
  document.title = title;
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  accountBits();
  main.querySelectorAll('textarea.write').forEach(grow);
  if (keep) {
    const el = active && document.getElementById(active);
    if (el) { el.focus({ preventScroll: true }); if (caret && el.matches('textarea')) el.setSelectionRange(...caret); }
    window.scrollTo(0, y);
  } else {
    // Going back returns you to the same spot on the page.
    window.scrollTo(0, goingBack ? scrolls[location.hash || '#/'] || 0 : 0);
    if (!firstRender) { const h = $('#page-title'); if (h) h.focus({ preventScroll: true }); }
  }
  if (focusNext) { const el = document.getElementById(focusNext); focusNext = ''; if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }); } }
  firstRender = false; shown = location.hash || '#/'; landed = '';
  if (b) describe(b);
  if (route === 'author' && !keep && !Authors.isKey(id)) findAuthor(id);
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Changing screens: the book you picked travels from the shelf to its page and back.
function go() {
  if (!document.startViewTransition || calm.matches || document.hidden) return render();
  const id = [location.hash, shown].map(h => (h.match(/^#\/book\/([\w-]+)$/) || [])[1]).find(Boolean);
  const pick = () => id ? main.querySelector(`[data-cover="${id}"]`) : null;
  const from = pick(); let to = null;
  if (from) from.style.viewTransitionName = 'book';
  const t = document.startViewTransition(() => { render(); to = pick(); if (to) to.style.viewTransitionName = 'book'; });
  t.ready.catch(() => {});
  t.finished.catch(() => {}).then(() => { if (to) to.style.viewTransitionName = ''; });
}
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };

let toastTimer;
// A message at the bottom, sometimes with something to press, such as Undo.
function toast(text, label, act) {
  const t = $('#toast'); t.textContent = text;
  if (label) { const btn = document.createElement('button'); btn.className = 'link'; btn.textContent = label; btn.onclick = () => { t.classList.remove('show'); act(); }; t.append(' ', btn); }
  t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), label ? 9000 : 3200);
}
function removeBook(id) {
  const b = Store.book(id); if (!b) return;
  const undo = Store.remove(id);
  toast(`Removed ${b.title}.`, 'Undo', () => { undo(); landed = id; render(true); });
}
function finishBook(id) {
  const b = Store.setStatus(id, 'read'); if (!b) return;
  landed = id; shelfYear = thisYear();
  if (location.hash === '#/year') { render(true); const li = main.querySelector('.landing'); if (li) li.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); }
  else render(true);
  toast(`${b.title} is on your shelf.`, 'Write about it', () => { focusNext = 'thoughts'; if (location.hash === '#/book/' + id) render(true); else location.hash = '#/book/' + id; });
}
function ask(text, yes) {
  const d = $('#ask'); $('#ask-text').textContent = text; $('#ask-yes').textContent = yes; d.returnValue = 'no'; d.showModal();
  return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'yes'), { once: true }));
}

/* ---------- Add a book ---------- */
const addBox = $('#add'), addBody = $('#add-body');
let found = [], chosen = null, lookup = null, typing;
let past = false;          // adding several books read long ago
// Details of a book you don't have yet, with the option to add it.
function showBook(b) {
  past = false; found = [];
  addForm(b, false, true);
  if (!addBox.open) addBox.showModal();
  addBody.scrollTop = 0; $('#add-title').focus();
}
let lastSearch = '';
function openAdd(isPast, again) {
  past = isPast === true; chosen = null;
  if (!again) { found = []; lastSearch = ''; }
  addBody.innerHTML = `<div class="add-head"><h2 id="add-title">${past ? "Add books you've read" : 'Add a book'}</h2><button class="link" data-act="close-add">${past ? 'Done' : 'Close'}</button></div>
    ${past ? `<p class="past-year"><label for="past-year">Year you read them</label> <input id="past-year" type="number" min="1900" max="${thisYear()}" inputmode="numeric"> <span class="hint">Leave empty if you don't remember</span></p>` : ''}
    <label class="sr" for="add-q">Title or author</label><input id="add-q" type="search" autocomplete="off" placeholder="Title or author" autofocus>
    <div id="add-results"><p class="hint">Start typing and matching books will appear here.</p></div>`;
  if (!addBox.open) addBox.showModal();
  $('#add-q').focus();
  if (again && lastSearch) { $('#add-q').value = lastSearch; if (found.length) $('#add-results').innerHTML = foundList(lastSearch); else searchSoon(lastSearch); }
}
const manualLink = `<p class="hint">Can't find it? <button class="link" data-act="manual">Add it by hand</button></p>`;
function searchSoon(q) {
  clearTimeout(typing); if (lookup) lookup.abort();
  const box = $('#add-results');
  q = q.trim();
  if (!/[\p{L}\p{N}]/u.test(q)) { found = []; box.innerHTML = '<p class="hint">Start typing and matching books will appear here.</p>'; return; }
  box.setAttribute('aria-busy', 'true');
  if (!found.length) box.innerHTML = '<p class="hint" role="status">Looking for books...</p>';
  // Wait a little longer after one or two letters, in case there are more to come.
  typing = setTimeout(() => runSearch(q), BooksAPI.isShort(q) ? 900 : 450);
}
function foundList(q) {
  return (found.length ? `<p class="sr" role="status">${plural(found.length, 'result')}</p><ul class="found">${found.map((b, i) => {
    const own = Store.books.find(x => x.key && x.key === b.key);
    return `<li><button data-act="${own ? (past ? 'none' : 'go-own') : past ? 'add-past' : 'choose'}" data-i="${i}" ${own ? `data-id="${own.id}"` : ''}>${cover(b)}<span><strong>${esc(b.title)}</strong><span>${esc(byline(b))}</span>${b.publisher ? `<span class="dim">${esc(b.publisher)}</span>` : ''}${own ? `<span class="own">${past && own.status !== 'read' ? `Already in your books as "${STATUS[own.status].toLowerCase()}"` : 'Already in your books'}</span>` : ''}</span></button></li>`;
  }).join('')}</ul>` : `<p class="hint" role="status">No books found for "${esc(q)}". Try fewer words, or just the author.</p>`)
    + (BooksAPI.isShort(q) && found.length ? `<p class="hint">Short titles match a lot of books. If yours isn't here, add the author's surname.</p>` : '') + manualLink;
}
async function runSearch(q) {
  lastSearch = q;
  const mine = lookup = new AbortController();
  const timer = setTimeout(() => mine.abort('slow'), 15000);
  const box = () => $('#add-results');
  try {
    const res = await BooksAPI.search(q, mine.signal);
    if (lookup !== mine || !box()) return;
    found = res;
    box().innerHTML = foundList(q);
  } catch (e) {
    if (lookup !== mine || !box() || (mine.signal.aborted && mine.signal.reason !== 'slow')) return;
    found = [];
    box().innerHTML = `<p class="hint" role="alert">${navigator.onLine === false ? "You're offline, so book search isn't available." : "Open Library didn't answer."} <button class="link" data-act="retry">Search again</button></p>${manualLink}`;
  } finally { clearTimeout(timer); if (lookup === mine && box()) box().removeAttribute('aria-busy'); }
}
function addForm(b, manual, fromFront) {
  chosen = { ...b };
  const now = thisYear();
  addBody.innerHTML = `<div class="add-head"><h2 id="add-title" tabindex="-1">${manual ? 'Add a book by hand' : 'Add to your books'}</h2><button class="link" data-act="${fromFront ? 'close-add' : 'back-search'}">${fromFront ? 'Close' : 'Back to search'}</button></div>
  <form data-form="add">
    ${manual ? `<div class="stack"><label for="m-title">Title</label><input id="m-title" required maxlength="500"><label for="m-author">Author</label><input id="m-author" maxlength="500"><label for="m-pages">Pages, if you know</label><input id="m-pages" type="number" min="1" max="50000"></div>`
      : `<div class="chosen">${cover(b, 'L')}<div><h3>${esc(b.title)}</h3><p class="by">${[authorLink(b), b.year].filter(Boolean).join(', ')}</p><p class="facts">${[esc(b.publisher), b.pages && plural(b.pages, 'page')].filter(Boolean).join('. ')}</p><p class="desc" id="add-desc">Fetching the description...</p></div></div>`}
    <fieldset class="choices"><legend>Status</legend>${Object.entries(STATUS).map(([v, l]) => `<label><input type="radio" name="status" value="${v}"${v === (past ? 'read' : 'want') ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
    <fieldset class="choices"><legend>Format</legend>${Object.entries(FORMAT).map(([v, l]) => `<label><input type="radio" name="format" value="${v}"${v === 'physical' ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
    <p class="when-want"><label class="check"><input type="checkbox" name="plan" checked> Plan it for ${now}</label></p>
    <p class="when-read"><label for="a-fin">Finished on</label> <input id="a-fin" name="finished" type="date" value="${past ? '' : Store.today()}" max="${Store.today()}"> <label for="a-year">or just the year</label> <input id="a-year" name="year" type="number" min="1900" max="${thisYear()}" inputmode="numeric"></p>
    <button class="btn">Add book</button>
  </form>`;
  addBody.scrollTop = 0;
  if (!fromFront) (manual ? $('#m-title') : addBody.querySelector('input[name=status]:checked')).focus();
  if (!manual) {
    const mine = chosen;
    const show = t => { if (chosen === mine && $('#add-desc')) { mine.description = t; $('#add-desc').textContent = t || 'No description available.'; } };
    BooksAPI.description(b.key).then(show, () => show(''));
  }
}

/* ---------- Events ---------- */
const actions = {
  skip(el, e) { e.preventDefault(); const h = $('#page-title'); if (h) h.focus(); },
  'open-add': () => openAdd(),
  'open-past': () => openAdd(true),
  'add-past': el => {
    const b = found[+el.dataset.i]; if (!b) return;
    const y = $('#past-year'); if (!y.checkValidity()) return y.reportValidity();
    Store.add({ ...b, status: 'read', finished: y.value, page: b.pages });
    el.dataset.act = 'none'; el.classList.add('added');
    el.lastElementChild.insertAdjacentHTML('beforeend', `<span class="own" role="status">Added${y.value ? ' to ' + esc(y.value) : ''}</span>`);
    render(true);
  },
  dates: () => { datesOpen = !datesOpen; render(true); if (datesOpen) $('#started').focus(); },
  account: () => openAccount(),
  'close-account': () => $('#account').close(),
  'google': el => { el.disabled = true; Cloud.signIn().finally(() => { el.disabled = false; }); },
  'sign-out': async () => {
    $('#account').close();
    if (!(await Cloud.flush()) && !(await ask("Some changes haven't reached your account yet. If you sign out now, they'll be lost.", 'Sign out anyway'))) return;
    await Cloud.signOut(); toast('Signed out'); location.hash = '#/';
  },
  'delete-account': async () => {
    $('#account').close();
    if (!(await ask('Delete your account? Every book, note and goal in it will be gone for good. Save a backup first if you want a copy.', 'Delete account'))) return;
    if (await Cloud.deleteAccount()) { toast('Account deleted'); location.hash = '#/'; } else toast("Your account couldn't be deleted. Check your connection and try again.");
  },
  'close-add': () => addBox.close(),
  'back-search': () => openAdd(past, true),
  back: goBack,
  work: el => { const b = shownWorks.find(x => x.key === el.dataset.key); if (b) showBook(b); },
  share: el => openShare(el.dataset.scope, +el.dataset.year),
  'close-share': () => $('#share').close(),
  'copy-link': async () => {
    const box = $('#share-url');
    try { await navigator.clipboard.writeText(box.value); toast('Link copied'); }
    catch (e) { box.focus(); box.select(); toast(document.execCommand('copy') ? 'Link copied' : 'Press Ctrl+C or Cmd+C to copy the link'); }
  },
  'send-link': () => navigator.share({ title: shelfTitle(sharing.link.name, sharing.scope, sharing.year), url: shareURL(sharing.link.token) }).catch(() => {}),
  'stop-share': async el => {
    const mine = sharing; el.disabled = true;
    try { await Cloud.links.stop(mine.link.token); mine.link = null; if (sharing === mine) shareForm(); toast('Sharing stopped. The old link no longer works.'); }
    catch (e) { el.disabled = false; toast("Sharing couldn't be stopped. The link still works, so try again."); }
  },
  'shared-again': () => { guest.token = ''; render(true); },
  'guest-add': el => { const b = guest.books[+el.dataset.i]; showBook({ key: b.key, title: b.title, author: b.author, cover: b.cover, year: b.year }); },
  'guest-book': el => { const b = guest.books[+el.dataset.i], own = b.key && Store.books.find(x => x.key === b.key); if (hasNotes(b)) readNotes(+el.dataset.i); else if (own) location.hash = '#/book/' + own.id; else showBook({ key: b.key, title: b.title, author: b.author, cover: b.cover, year: b.year }); },
  'more-works': el => { el.disabled = true; el.textContent = 'Finding more...'; const ref = location.hash.slice(9); Authors.open(ref, () => {}).more().catch(() => { toast("More books didn't load. Try again."); render(true); }); },
  'author-again': () => { const ref = location.hash.slice(9); Authors.open(ref, () => authorChanged(ref), true); render(true); },
  'find-again': () => { findAuthor(location.hash.slice(9)); render(true); },
  // A cover on the front page: your own copy if you have it, otherwise its details.
  front: el => {
    const b = frontShelf()[+el.dataset.i], own = Store.books.find(x => x.key === b.key);
    if (own) { location.hash = '#/book/' + own.id; return; }
    showBook(b);
  },
  choose: el => { const b = found[+el.dataset.i]; if (b) addForm(b); },
  'go-own': el => { addBox.close(); location.hash = '#/book/' + el.dataset.id; },
  manual: () => addForm({ title: '', author: '' }, true),
  retry: () => { $('#add-results').innerHTML = '<p class="hint" role="status">Looking for books...</p>'; runSearch($('#add-q').value.trim()); },
  year: el => { shelfYear += +el.dataset.by; goalOpen = false; render(true); },
  goal: () => { goalOpen = !goalOpen; render(true); const f = goalOpen ? $('#goal') : $('#goal-btn'); if (f) f.focus(); },
  'clear-goal': () => { Store.setGoal(shelfYear, 0); goalOpen = false; render(true); $('#goal-btn').focus(); },
  start: el => { const b = Store.setStatus(el.dataset.id, 'reading'); render(true); toast(`Started ${b.title}`); },
  finish: el => finishBook(el.dataset.id),
  write: (el, e) => { e.preventDefault(); focusNext = 'entry'; location.hash = '#/book/' + el.dataset.id; },
  unrate: el => { Store.update(el.dataset.id, { rating: 0 }); render(true); $('#r1').focus({ preventScroll: true }); },
  'edit-entry': el => { editing = el.dataset.entry; render(true); $('#edit-text').focus(); },
  'cancel-edit': () => { editing = null; render(true); },
  'remove-entry': el => { const undo = Store.removeEntry(el.dataset.id, el.dataset.entry); render(true); toast('Entry deleted.', 'Undo', () => { undo(); render(true); }); },
  remove: el => { removeBook(el.dataset.id); goBack(); },
  'clear-filters': () => { filters = { q: '', status: '', format: '', year: '', sort: filters.sort }; render(true); $('#f-q').focus(); },
  export: () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Store.exportText()], { type: 'application/json' }));
    a.download = `bookkeep-${Store.today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Backup saved');
  },
  import: () => $('#import-file').click(),
};
document.addEventListener('click', e => {
  if (e.target === addBox) return addBox.close();
  const name = e.target.closest('a.author'); if (name) authorHint = name.textContent;
  const el = e.target.closest('[data-act]');
  if (el && actions[el.dataset.act]) actions[el.dataset.act](el, e);
});
addBox.addEventListener('close', () => { if (late) { late = false; setTimeout(() => render(true)); } clearTimeout(typing); if (lookup) lookup.abort(); lookup = null; chosen = null; });

document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('textarea.write')) grow(t);
  if (t.id === 'add-q') return searchSoon(t.value);
  if (t.dataset.filter) { filters[t.dataset.filter] = t.value; $('#results').innerHTML = libraryResults(); return; }
  if (t.dataset.input === 'thoughts') { Store.update(t.dataset.id, { thoughts: t.value }); clearTimeout(t._s); t._s = setTimeout(() => { if ($('#saved')) $('#saved').textContent = 'Saved'; }, 500); $('#saved').textContent = ''; }
  if (t.dataset.input === 'track') { const n = $('#p-' + t.dataset.id); n.value = t.value; t.style.setProperty('--at', t.value / t.max * 100 + '%'); }
  if (t.dataset.input === 'draft') {
    const f = t.form, kind = f.elements.kind.value; f.dataset.kind = kind; 
    drafts[t.dataset.id] = { text: $('#entry').value, kind, page: $('#at').value }; $('#entry').placeholder = PROMPT[kind];
  }
});

// The journal box opens when you go to write and stays open, so nothing jumps under the pointer.
document.addEventListener('focusin', e => { if (e.target.id === 'entry') e.target.form.classList.add('open'); });
document.addEventListener('change', async e => {
  const t = e.target, id = t.dataset.id;
  if (t.id === 'import-file') return restore(t);
  switch (t.dataset.change) {
    case 'share-ratings': setShare(t, 'show_ratings'); return;
    case 'share-notes': setShare(t, 'show_notes'); return;
    case 'status': if (t.value === 'read') return finishBook(id); Store.setStatus(id, t.value); break;
    case 'format': Store.update(id, { format: t.value }); break;
    case 'rating': Store.update(id, { rating: +t.value }); break;
    case 'plan': Store.update(id, { planYear: t.checked ? thisYear() : null }); break;
    case 'started': case 'finished': {
      const b = Store.book(id), next = { started: b.started, finished: b.finished, [t.dataset.change]: t.value };
      if (next.started && next.finished && next.started.slice(0, next.finished.length) > next.finished) { toast("The start date can't be after the finish date"); t.value = b[t.dataset.change]; return; }
      if (t.id === 'finished' && t.value) $('#fin-year').value = '';
      Store.update(id, next); return;   // no redraw, so the date picker keeps its place
    }
    case 'work-sort': workSort = t.value; break;
    case 'fin-year': if (!t.checkValidity()) return t.reportValidity(); Store.update(id, { finished: t.value }); if (t.value) $('#finished').value = ''; return;
    case 'page': { const b = Store.book(id); Store.update(id, { page: Math.min(b.pages || 50000, Math.max(0, +t.value || 0)) });
      if (b.pages && Store.book(id).page === b.pages) toast("That's the last page.", 'I finished it', () => finishBook(id));
      break; }
    default: return;
  }
  render(true);
});

document.addEventListener('submit', e => {
  const f = e.target, kind = f.dataset.form;
  if (!kind) return;
  e.preventDefault();
  if (kind === 'goal') { Store.setGoal(shelfYear, $('#goal').value); goalOpen = false; render(true); $('#goal-btn').focus(); }
  if (kind === 'share') return void saveShare(e.submitter || f.querySelector('.btn'));
  if (kind === 'entry') {
    const text = $('#entry').value.trim();
    if (!text) { $('#entry').focus(); return; }
    Store.addEntry(f.dataset.id, { text, kind: f.elements.kind.value, page: $('#at').value });
    delete drafts[f.dataset.id]; render(true); $('#entry').focus({ preventScroll: true }); toast('Added to journal');
  }
  if (kind === 'edit-entry') { const text = $('#edit-text').value.trim(); if (text) Store.editEntry(f.dataset.id, f.dataset.entry, { text }); editing = null; render(true); }
  if (kind === 'add') {
    const d = new FormData(f), status = d.get('status');
    if ($('#m-title')) {
      if (!$('#m-title').value.trim()) { $('#m-title').focus(); return; }
      Object.assign(chosen, { title: $('#m-title').value, author: $('#m-author').value, pages: $('#m-pages').value });
    }
    const b = Store.add({ ...chosen, status, format: d.get('format'), planYear: status === 'want' && d.get('plan') ? thisYear() : null,
      started: status === 'reading' ? Store.today() : '', finished: status === 'read' ? d.get('year') || d.get('finished') : '', page: status === 'read' ? chosen.pages : 0 });
    addBox.close(); toast(`Added ${b.title}`);
    if (location.hash === '#/book/' + b.id) render(); else location.hash = '#/book/' + b.id;
  }
});

async function restore(input) {
  const file = input.files[0]; input.value = '';
  if (!file) return;
  let next;
  try { next = Store.parse(await file.text()); } catch { return toast("That file isn't a Bookkeep backup"); }
  if (await ask(`Replace this library with the ${plural(next.books.length, 'book')} in the backup?`, 'Replace library')) { if (Store.replace(next)) toast('Library restored'); render(); }
}

// Covers that fail to load fall back to the typeset cloth cover underneath.
document.addEventListener('error', e => { if (e.target.matches && e.target.matches('.cover img')) e.target.remove(); }, true);
window.addEventListener('hashchange', () => {
  const was = pos; track(); goingBack = pos < was;
  editing = null; goalOpen = false; datesOpen = false; finding = ''; late = false;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  go();
});

// On a book's page, a tap anywhere outside the book goes back. Notes save as you type, so nothing is lost.
let pressedOutside = false;
const outside = t => /^#\/book\//.test(location.hash) && !editing && !!$('.book') && t.closest && !t.closest('.book, a, button, input, label, select, textarea, dialog, #toast, #demo-bar, .carried');
document.addEventListener('pointerdown', e => { pressedOutside = !e.button && outside(e.target) && !$('dialog[open]'); }, true);
document.addEventListener('click', e => { if (pressedOutside && outside(e.target)) goBack(); pressedOutside = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dialog[open]') && !(hold && hold.lifted) && !e.target.matches('input, textarea, select') && outside(main)) goBack(); });
window.addEventListener('storage', e => { if (e.key === Store.key) { Store.load(); if (!editing) render(true); } });

/* ---------- Dragging a book off a shelf ----------
   Mouse: drag. Touch: press and hold, then drag, so ordinary scrolling still works.
   Keyboard: focus the book and press Delete. All three can be undone.
   In My bookshelf a book can also be dropped on another year, or on the tray at the
   bottom for a year that has no shelf yet. */
const edge = 30;
let hold = null, justDragged = false;
function lift(p) {
  const c = hold.li.querySelector('.cover'), box = c.getBoundingClientRect();
  const g = c.cloneNode(true);
  g.classList.add('carried'); g.removeAttribute('data-cover');
  Object.assign(g.style, { width: box.width + 'px', height: box.height + 'px', left: box.left + 'px', top: box.top + 'px' });
  document.body.append(g);
  Object.assign(hold, { lifted: true, ghost: g, dx: p.x - hold.x, dy: p.y - hold.y });
  hold.li.classList.add('away'); document.body.classList.add('dragging');
  if (hold.touch && navigator.vibrate) navigator.vibrate(10);
  hold.section = hold.shelf.closest('.shelf-year');
  if (hold.section) { $('#tray').hidden = false; hold.frame = requestAnimationFrame(drift); }
  move(p);
}
// Near the top or bottom of the window the page scrolls by itself, so far-off years are in reach.
function drift() {
  if (!hold || !hold.lifted) return;
  const y = hold.last.y, low = $('#tray').getBoundingClientRect().top, zone = 90;
  const speed = y < zone ? (y - zone) / 6 : y > low - zone && y < low ? (y - low + zone) / 6 : 0;
  if (speed) { const was = scrollY; scrollBy(0, speed); if (scrollY !== was) move(hold.last); }
  hold.frame = requestAnimationFrame(drift);
}
// Where a book from My bookshelf would land: { off }, { year }, { ask } or nothing.
function landing(p) {
  const under = document.elementFromPoint(p.x, p.y), tray = under && under.closest('[data-tray]');
  if (tray) return tray.dataset.tray === 'remove' ? { off: true } : { ask: true };
  if (under && under.closest('#tray')) return {};
  const section = under && under.closest('.shelf-year');
  if (section) return section === hold.section ? {} : { year: section.dataset.year, section };
  const all = main.querySelectorAll('.shelf-year'), a = all[0].getBoundingClientRect(), z = all[all.length - 1].getBoundingClientRect();
  return { off: p.x < a.left - edge || p.x > a.right + edge || p.y < a.top - edge || p.y > z.bottom + edge };
}
const yearName = y => y || 'Some time ago';
function moveToYear(id, year) {
  const b = Store.book(id); if (!b || b.finished.slice(0, 4) === year) return;
  const { finished, started } = b;
  // A start date after the new year would make no sense, so it's cleared. Undo brings it back.
  Store.update(id, { finished: year, started: year && started.slice(0, 4) > year ? '' : started });
  landed = id; render(true);
  toast(`Moved ${b.title} to ${year || 'some time ago'}.`, 'Undo', () => { if (Store.book(id)) { Store.update(id, { finished, started }); landed = id; render(true); } });
}
function askYear(id) {
  const b = Store.book(id), d = $('#year-ask'); if (!b) return;
  d.innerHTML = `<form><h2 id="year-ask-h">When did you finish ${esc(b.title)}?</h2><p><label for="ask-year">Year</label> <input id="ask-year" type="number" min="1900" max="${thisYear()}" inputmode="numeric" required></p><div class="row"><button class="btn">Move book</button><button type="button" class="btn quiet" id="year-no">Cancel</button></div></form>`;
  $('#year-no').onclick = () => d.close();
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const y = $('#ask-year').value; d.close(); moveToYear(id, y); };
  d.showModal();
}
function move(p) {
  const x = p.x - hold.x, y = p.y - hold.y, r = hold.shelf.getBoundingClientRect();
  hold.to = hold.section ? landing(p) : {};
  main.querySelectorAll('.shelf-year.aim').forEach(el => { if (el !== hold.to.section) el.classList.remove('aim'); });
  if (hold.to.section) hold.to.section.classList.add('aim');
  document.querySelectorAll('[data-tray]').forEach(el => el.classList.toggle('aim', el.dataset.tray === 'remove' ? !!hold.to.off : !!hold.to.ask));
  hold.off = hold.section ? !!hold.to.off : p.x < r.left - edge || p.x > r.right + edge || p.y < r.top - edge || p.y > r.bottom + edge;
  hold.ghost.style.transform = `translate(${x}px, ${y}px) rotate(${hold.off ? 7 : -2}deg)`;
  hold.shelf.classList.toggle('leaving', hold.off);
  const tip = $('#drag-tip'); tip.hidden = false; tip.textContent = hold.off ? 'Let go to remove' : hold.to.year != null ? `Let go to move to ${yearName(hold.to.year)}` : hold.to.ask ? 'Let go to choose a year' : hold.section ? 'Drag it to another year' : 'Drag it off the shelf';
  tip.classList.toggle('off', hold.off);
  tip.style.transform = `translate(${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, p.x + 18))}px, ${Math.max(8, p.y - 44)}px)`;
}
function drop(cancel) {
  const h = hold; hold = null; if (!h) return;
  clearTimeout(h.timer); if (!h.lifted) return;
  justDragged = true; setTimeout(() => { justDragged = false; }, 50);
  document.body.classList.remove('dragging'); h.shelf.classList.remove('leaving'); $('#drag-tip').hidden = true;
  if (h.section) {
    cancelAnimationFrame(h.frame); $('#tray').hidden = true;
    document.querySelectorAll('.aim').forEach(el => el.classList.remove('aim'));
    if (!cancel && h.to.year != null) { h.ghost.remove(); h.li.classList.remove('away'); return moveToYear(h.id, h.to.year); }
    if (!cancel && h.to.ask) setTimeout(() => askYear(h.id), 60);
  }
  const gone = h.off && !cancel;
  // The page may have scrolled since the book was picked up, so return to where its place is now.
  const home = h.li.querySelector('.cover').getBoundingClientRect(), back = `translate(${home.left - parseFloat(h.ghost.style.left)}px, ${home.top - parseFloat(h.ghost.style.top)}px)`;
  const end = () => { h.ghost.remove(); h.li.classList.remove('away'); };
  if (gone) removeBook(h.id);
  const a = h.ghost.animate(gone ? [{}, { transform: h.ghost.style.transform + ' translateY(140px) rotate(16deg)', opacity: 0 }] : [{}, { transform: back }], { duration: calm.matches ? 0 : gone ? 320 : 180, easing: gone ? 'ease-in' : 'ease-out', fill: 'forwards' });
  a.finished.then(end, end);
  if (gone) render(true);
}
document.addEventListener('pointerdown', e => {
  const li = e.target.closest('[data-shelf] .stand[data-book]');
  if (!li || e.button || !e.isPrimary || e.target.closest('button')) return;
  if (hold) drop(true);
  const p = { x: e.clientX, y: e.clientY };
  hold = { li, id: li.dataset.book, shelf: li.closest('[data-shelf]'), to: {}, ...p, last: p, pointer: e.pointerId, touch: e.pointerType !== 'mouse' };
  if (hold.touch) hold.timer = setTimeout(() => { if (hold && !hold.lifted) lift(hold.last); }, 380);
});
document.addEventListener('pointermove', e => {
  if (!hold || e.pointerId !== hold.pointer) return;
  const p = hold.last = { x: e.clientX, y: e.clientY };
  if (hold.lifted) return move(p);
  const far = Math.hypot(p.x - hold.x, p.y - hold.y);
  if (hold.touch) { if (far > 10) drop(true); } else if (far > 6) lift(p);
});
document.addEventListener('pointerup', e => { if (hold && e.pointerId === hold.pointer) drop(); });
document.addEventListener('pointercancel', e => { if (hold && e.pointerId === hold.pointer) drop(true); });
document.addEventListener('touchmove', e => { if (hold && hold.lifted && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (hold && hold.touch) e.preventDefault(); });
document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('[data-shelf]')) e.preventDefault(); });
document.addEventListener('click', e => { if (justDragged) { e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener('keydown', e => {
  if (hold && hold.lifted && e.key === 'Escape') return drop(true);
  const li = (e.key === 'Delete' || e.key === 'Backspace') && e.target.closest && e.target.closest('[data-shelf] .stand[data-book]');
  if (!li || e.target.closest('button')) return;
  e.preventDefault();
  const near = li.nextElementSibling || li.previousElementSibling, next = near && near.dataset.book;
  removeBook(li.dataset.book); render(true);
  const el = (next && main.querySelector(`[data-book="${next}"] a`)) || $('#page-title'); if (el) el.focus();
});

/* ---------- Account ---------- */
const syncText = () => ({ saving: 'Saving to your account...', saved: 'Saved to your account.', waiting: "Not saved to your account yet. It'll try again when you're back online." }[Cloud.state] || 'Saved to your account.');
function accountBits() {
  const btn = $('#account-btn'), who = Store.account;
  btn.hidden = !(who || Cloud.open);
  btn.textContent = who ? who.name.split(' ')[0] : 'Sign in';
  btn.setAttribute('aria-label', who ? `Account, ${who.name}` : 'Sign in');
  $('#where').textContent = Store.demo ? 'Nothing here is saved.' : who ? syncText() : 'Your library is stored in this browser only. Save a backup now and then.';
  if ($('#sync-line')) $('#sync-line').textContent = syncText();
}
function openAccount() {
  const who = Store.account, d = $('#account');
  d.innerHTML = `<div class="add-head"><h2 id="account-title">${who ? esc(who.name) : 'Sign in to Bookkeep'}</h2><button class="link" data-act="close-account">Close</button></div>` + (who
    ? `<p class="by">${esc(who.email)}</p><p id="sync-line" role="status">${syncText()}</p><p class="row"><button class="btn" data-act="sign-out">Sign out</button><button class="link danger" data-act="delete-account">Delete account</button></p>`
    : `<p>Your books will follow you to any device. ${Store.books.length ? `The ${Store.books.length === 1 ? 'book' : Store.books.length + ' books'} in this browser will move into your account.` : ''}</p><p><button class="btn" data-act="google">Continue with Google</button></p><p class="hint">Bookkeep stores your name, email and library. Other readers can't see them unless you share a shelf, and you can delete them at any time. <a href="privacy.html">Privacy policy</a></p>`);
  d.showModal();
}
$('#share').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#share').addEventListener('close', () => { sharing = null; if (late) { late = false; setTimeout(() => render(true)); } });
$('#account').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
Cloud.onTell = (what, detail) => {
  if (what === 'state') { accountBits(); if (/^#\/(year|bookshelf)$/.test(location.hash) && !$('#share-btn') && Cloud.open && !editing && !hold && !goalOpen && !$('dialog[open]')) render(true); }
  if (what === 'library') { if ($('#account').open) $('#account').close(); if (!editing && !hold) render(true); }
  if (what === 'moved') toast(`Moved ${plural(detail, 'book')} into your account`);
  if (what === 'failed') toast(detail);
};

Store.onError = kind => toast(kind === 'save' ? "This browser wouldn't save that change. Save a backup so you don't lose it." : "Your saved library couldn't be read.");
Store.load();
// The sample library opens on its books, since that's what people come to see.
if (Store.demo && !location.hash) history.replaceState(null, '', location.pathname + location.search + '#/year');
if (Store.demo) { $('#demo-bar').hidden = false; $('#leave-demo').href = location.pathname; }
track();
render();
Cloud.start();
