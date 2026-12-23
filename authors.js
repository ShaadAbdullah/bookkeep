/* Everything an author page needs:
   Open Library for the works, Wikidata for dates, Wikipedia for the introduction,
   and our own small Supabase function for recent articles. */
const Authors = (() => {
  const { ROOT, FIELDS, get, toBook, tidy, bare } = BooksAPI;
  const KEY = /^OL\d+A$/, PAGE = 100;
  const pages = new Map();       // author key -> what we know so far
  const json = async (url, options) => { const r = await fetch(url, options); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

  /* Links on books don't carry the author's key, so it's looked up when the link is used:
     by-OL123W starts from a book, named-Some%20Name from a name. */
  const link = b => '#/author/' + (b.key ? 'by-' + b.key.replace('/works/', '') : 'named-' + encodeURIComponent(b.author));
  async function find(ref, name) {
    if (KEY.test(ref)) return ref;
    const work = (ref.match(/^by-(OL\d+W)$/) || [])[1];
    if (work) {
      const w = await get(`${ROOT}/works/${work}.json`);
      const key = (((w.authors || [])[0] || {}).author || {}).key || '';
      if (/^\/authors\/OL\d+A$/.test(key)) return key.slice(9);
    } else if (ref.startsWith('named-')) { try { name = decodeURIComponent(ref.slice(6)); } catch (e) { return ''; } }
    if (!name) return '';
    const { docs = [] } = await get(`${ROOT}/search/authors.json?q=${encodeURIComponent(name)}&limit=10`);
    const same = docs.filter(d => bare(d.name) === bare(name));
    const best = (same.length ? same : docs.slice(0, 1)).sort((a, b) => (b.work_count || 0) - (a.work_count || 0))[0];
    return best && KEY.test(best.key) ? best.key : '';
  }

  const yearOf = text => +(String(text || '').match(/\b(\d{4})\b/) || [])[1] || null;
  const wiki = params => json('https://www.wikidata.org/w/api.php?' + new URLSearchParams({ ...params, format: 'json', origin: '*' }));
  // The year in a Wikidata date, null if there is none, or 'unknown' if it is known to exist but not when.
  async function claimYear(q, property) {
    const list = ((await wiki({ action: 'wbgetclaims', entity: q, property, props: '' })).claims || {})[property] || [];
    const c = list.find(x => x.rank === 'preferred') || list.find(x => x.rank !== 'deprecated');
    if (!c) return null;
    const time = c.mainsnak.datavalue && c.mainsnak.datavalue.value.time;
    const y = time && time.match(/^([+-])(\d+)-/);
    return y ? (y[1] === '-' ? -y[2] : +y[2]) : 'unknown';
  }

  async function person(key) {
    const a = await get(`${ROOT}/authors/${key}.json`);
    const p = { key, name: a.name || 'Unknown author', bio: tidy(a.bio), born: yearOf(a.birth_date), died: yearOf(a.death_date), living: false, photo: '', wikipedia: '', about: '' };
    try {
      let q = (a.remote_ids || {}).wikidata;
      if (!/^Q\d+$/.test(q || '')) {
        const r = await wiki({ action: 'query', list: 'search', srsearch: 'haswbstatement:P648=' + key, srlimit: 1, srprop: '' });
        q = ((r.query && r.query.search[0]) || {}).title;
      }
      if (!/^Q\d+$/.test(q || '')) return p;
      const [born, died, entity] = await Promise.all([claimYear(q, 'P569'), claimYear(q, 'P570'), wiki({ action: 'wbgetentities', ids: q, props: 'sitelinks', sitefilter: 'enwiki' })]);
      if (Number.isFinite(born)) p.born = born;
      if (died != null) p.died = died;
      // Only call someone living when there's a birth year, no sign of a death, and the sums make sense.
      p.living = !p.died && Number.isFinite(p.born) && new Date().getFullYear() - p.born <= 105;
      const title = (((entity.entities || {})[q] || {}).sitelinks || {}).enwiki;
      if (title) {
        const w = await json('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.title.replace(/ /g, '_')));
        if (w.type === 'standard') {
          p.bio = w.extract || p.bio; p.about = w.description || '';
          p.wikipedia = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title.title.replace(/ /g, '_'));
          const src = (w.thumbnail || {}).source || '';
          if (/^https:\/\/[a-z]+\.wikimedia\.org\//.test(src)) p.photo = src;
        }
      }
    } catch (e) { console.warn('Author details:', e.message); }   // the page still works without these
    return p;
  }

  async function works(key, offset) {
    const d = await get(`${ROOT}/search.json?q=author_key:${key}&limit=${PAGE}&offset=${offset}&lang=en&fields=${FIELDS},language,edition_count`);
    return { total: d.numFound || 0, list: (d.docs || []).map(x => ({ ...toBook(x), editions: x.edition_count || 0, english: !x.language || x.language.includes('eng') })) };
  }
  // The catalogue lists some books twice, so keep the fuller record of each title.
  function merge(list) {
    const best = new Map();
    list.forEach(b => { const t = bare(b.title), had = best.get(t); if (!had || b.editions > had.editions) best.set(t, b); });
    return [...best.values()];
  }

  async function news(name) {
    const cfg = window.BOOKKEEP_CONFIG || {};
    if (!cfg.supabaseUrl || !cfg.supabaseKey) return [];
    const d = await json(`${cfg.supabaseUrl}/functions/v1/author-news?name=${encodeURIComponent(name)}`, { headers: { apikey: cfg.supabaseKey } });
    return (d.articles || []).filter(a => /^https:\/\/www\.theguardian\.com\//.test(a.url) && /^\d{4}-\d{2}-\d{2}$/.test(a.date)).slice(0, 6);
  }

  // Loads the parts side by side and calls changed() as each arrives.
  function open(key, changed, again) {
    let a = pages.get(key);
    if (a && !again) return a;
    a = { person: null, raw: [], works: null, total: 0, news: null, failed: '' };
    pages.set(key, a);
    person(key).then(p => {
      a.person = p; changed();
      if (p.living) news(p.name).then(n => { a.news = n; changed(); }, () => { a.news = []; });
    }, () => { a.failed = 'person'; changed(); });
    a.more = () => works(key, a.raw.length).then(w => { a.raw.push(...w.list); a.end = !w.list.length || a.raw.length >= w.total; a.works = merge(a.raw); a.total = w.total; changed(); });
    a.more().catch(() => { a.failed = a.failed || 'works'; changed(); });
    return a;
  }
  return { link, find, open, known: key => (pages.get(key) || {}).person, isKey: k => KEY.test(k) };
})();
