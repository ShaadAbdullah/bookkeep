/* Open Library: free, no key, and it allows calls straight from the browser.
   It asks anonymous apps to stay at one request a second, so requests are spaced
   out here and answers are kept for the visit. */
const BooksAPI = (() => {
  const ROOT = 'https://openlibrary.org';
  const FIELDS = 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,editions,editions.title,editions.publisher,editions.cover_i,editions.language';
  const cache = new Map();
  let nextSlot = 0;

  const wait = (ms, signal) => new Promise((ok, no) => {
    const stop = () => { clearTimeout(t); no(new DOMException('Aborted', 'AbortError')); };
    const t = setTimeout(() => { signal && signal.removeEventListener('abort', stop); ok(); }, ms);
    if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); }
  });

  async function get(url, signal) {
    if (cache.has(url)) return cache.get(url);
    // Take the next free second now, so requests made together still go out one at a time.
    const at = Math.max(Date.now(), nextSlot), after = at + 1000;
    nextSlot = after;
    try { await wait(at - Date.now(), signal); }
    catch (e) { if (nextSlot === after) nextSlot = at; throw e; }
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    cache.set(url, json);
    return json;
  }

  // Open Library refuses general searches under three letters, but not title searches.
  // Short words match thousands of titles, so ask for more and put exact matches first ("It", "We", "V.").
  const isShort = q => [...q].length < 3;
  const bare = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  async function search(q, signal) {
    // "It by Stephen King": the word "by" hides very short titles, so leave it out.
    q = q.replace(/^(\S{1,2})\s+by\s+(?=\S)/i, '$1 ');
    const short = isShort(q);
    const data = await get(`${ROOT}/search.json?${short ? 'title' : 'q'}=${encodeURIComponent(q)}&limit=${short ? 100 : 12}&lang=en&fields=${FIELDS}`, signal);
    // A work groups every edition; lang=en asks for the English one, so its title and cover come first.
    const books = (data.docs || []).map(toBook);
    if (!short) return books;
    const exact = b => bare(b.title) === bare(q);
    return [...books.filter(exact), ...books.filter(b => !exact(b))].slice(0, 12);
  }

  function toBook(d) {
    let ed = (d.editions && d.editions.docs && d.editions.docs[0]) || {};
    if (ed.language && !ed.language.includes('eng')) ed = {};   // no English edition offered: use the main record
    return {
      key: d.key,
      title: ed.title || d.title || 'Untitled',
      author: (d.author_name || []).slice(0, 1).join(''),
      cover: ed.cover_i || d.cover_i || null,
      year: d.first_publish_year || null,
      publisher: (ed.publisher || [])[0] || '',
      pages: d.number_of_pages_median || null,
    };
  }

  async function description(key, signal) {
    if (!/^\/works\/OL\d+W$/.test(key)) return '';
    const w = await get(`${ROOT}${key}.json`, signal);
    return tidy(w.description);
  }
  // Open Library text comes with bits of formatting and source notes in it.
  function tidy(text) {
    const raw = typeof text === 'string' ? text : (text && text.value) || '';
    return raw.split(/\n-{4,}/)[0]
      .replace(/\(?\[[^\]]*\]\[\d+\]\)?/g, '').replace(/^\s*\[\d+\]:.*$/gm, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '')
      .replace(/\*+/g, '').replace(/(^|\s)_+(\S[^_\n]*?)_+(?=\W|$)/gm, '$1$2').replace(/\r/g, '').trim();
  }

  const coverURL = (id, size) => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg?default=false`;
  return { ROOT, FIELDS, get, toBook, tidy, bare, search, isShort, description, coverURL };
})();
