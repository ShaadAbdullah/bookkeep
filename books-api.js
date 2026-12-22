/* Open Library: free, no key, and it allows calls straight from the browser.
   It asks anonymous apps to stay at one request a second, so requests are spaced
   out here and answers are kept for the visit. */
const BooksAPI = (() => {
  const ROOT = 'https://openlibrary.org';
  const FIELDS = 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,editions,editions.title,editions.publisher,editions.cover_i';
  const cache = new Map();
  let nextSlot = 0;

  const wait = (ms, signal) => new Promise((ok, no) => {
    const stop = () => { clearTimeout(t); no(new DOMException('Aborted', 'AbortError')); };
    const t = setTimeout(() => { signal && signal.removeEventListener('abort', stop); ok(); }, ms);
    if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); }
  });

  async function get(url, signal) {
    if (cache.has(url)) return cache.get(url);
    await wait(Math.max(0, nextSlot - Date.now()), signal);
    nextSlot = Date.now() + 1000;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    cache.set(url, json);
    return json;
  }

  async function search(q, signal) {
    const data = await get(`${ROOT}/search.json?q=${encodeURIComponent(q)}&limit=12&lang=en&fields=${FIELDS}`, signal);
    // A work groups every edition; lang=en asks for the English one, so its title and cover come first.
    return (data.docs || []).map(d => {
      const ed = (d.editions && d.editions.docs && d.editions.docs[0]) || {};
      return {
        key: d.key,
        title: ed.title || d.title || 'Untitled',
        author: (d.author_name || []).slice(0, 1).join(''),
        cover: ed.cover_i || d.cover_i || null,
        year: d.first_publish_year || null,
        publisher: (ed.publisher || [])[0] || '',
        pages: d.number_of_pages_median || null,
      };
    });
  }

  async function description(key, signal) {
    if (!/^\/works\/OL\d+W$/.test(key)) return '';
    const w = await get(`${ROOT}${key}.json`, signal);
    const raw = typeof w.description === 'string' ? w.description : (w.description && w.description.value) || '';
    return raw.split(/\n-{4,}/)[0]
      .replace(/\(?\[[^\]]*\]\[\d+\]\)?/g, '').replace(/^\s*\[\d+\]:.*$/gm, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '')
      .replace(/\*+/g, '').replace(/(^|\s)_+(\S[^_\n]*?)_+(?=\W|$)/gm, '$1$2').replace(/\r/g, '').trim();
  }

  const coverURL = (id, size) => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg?default=false`;
  return { search, description, coverURL };
})();
