/* Everything Bookkeep remembers lives behind this file.
   Changes are written to the browser first, so the app is quick and works offline.
   When someone is signed in, each change is also noted in `pending` until cloud.js
   has copied it to their account. */
const Store = (() => {
  const demo = new URLSearchParams(location.search).has('demo');
  const GUEST = 'bookkeep.v1', WHO = 'bookkeep.account';
  let account = null;       // { id, name, email } when signed in
  const key = () => (demo ? 'bookkeep.demo' : account ? 'bookkeep.user.' + account.id : GUEST);
  // Reading storage can throw (private modes, blocked cookies), so it is always wrapped.
  const area = () => (demo ? sessionStorage : localStorage);
  const STATUSES = ['want', 'reading', 'read'];
  const FORMATS = ['physical', 'ebook', 'audiobook'];

  const pad = n => String(n).padStart(2, '0');
  const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoDate(new Date());
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const str = (v, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const int = (v, min, max) => {
    const n = Math.round(Number(v));
    return v !== '' && v != null && Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const date = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  const yearOrDate = v => (/^\d{4}$/.test(v) ? v : date(v));   // older books often have only a year
  const pick = (v, list) => (list.includes(v) ? v : list[0]);

  // Every book passes through here, including ones from a restored backup.
  function clean(b = {}) {
    return {
      id: /^[\w-]{1,40}$/.test(b.id) ? b.id : id(),
      key: /^\/works\/OL\d+W$/.test(b.key) ? b.key : '',
      title: str(b.title, 500).trim() || 'Untitled',
      author: str(b.author, 500).trim(),
      cover: int(b.cover, 1, 1e12),
      year: int(b.year, -3000, 3000),
      publisher: str(b.publisher, 300),
      pages: int(b.pages, 1, 50000),
      description: str(b.description),
      status: pick(b.status, STATUSES),
      format: pick(b.format, FORMATS),
      planYear: int(b.planYear, 1900, 3000),
      rating: int(b.rating, 1, 5) || 0,
      page: int(b.page, 0, 50000) || 0,
      added: date(b.added) || today(),
      started: date(b.started),
      finished: yearOrDate(b.finished),
      thoughts: str(b.thoughts, 200000),
      entries: (Array.isArray(b.entries) ? b.entries : []).filter(e => e && str(e.text)).map(e => ({
        id: /^[\w-]{1,40}$/.test(e.id) ? e.id : id(),
        kind: pick(e.kind, ['note', 'passage']),
        text: str(e.text, 50000),
        page: int(e.page, 1, 50000),
        date: date(e.date) || today(),
      })),
    };
  }
  function cleanAll(raw) {
    const goals = {};
    for (const [y, n] of Object.entries((raw && raw.goals) || {})) {
      if (/^\d{4}$/.test(y) && int(n, 1, 1000)) goals[y] = int(n, 1, 1000);
    }
    const p = (raw && raw.pending) || {};
    return { version: 1, goals, books: (raw && Array.isArray(raw.books) ? raw.books : []).map(clean),
      pending: { books: { ...p.books }, gone: { ...p.gone }, goals: { ...p.goals } } };
  }

  let data = cleanAll({});
  let onError = () => {}, onChange = () => {};
  let tick = Date.now();
  // Each mark gets a new number, so cloud.js can tell if a book changed again while it was being sent.
  function mark(kind, k) {
    if (!account) return;
    const p = data.pending;
    if (kind === 'books') delete p.gone[k];
    if (kind === 'gone') delete p.books[k];
    p[kind][k] = ++tick;
  }

  function load() {
    try {
      const saved = area().getItem(key());
      data = cleanAll(saved ? JSON.parse(saved) : demo ? sampleLibrary() : {});
    } catch (e) {
      data = cleanAll(demo ? sampleLibrary() : {});
      onError('load');
    }
  }
  function save() {
    let ok = true;
    try { area().setItem(key(), JSON.stringify(data)); }
    catch (e) { onError('save'); ok = false; }
    if (account) onChange();
    return ok;
  }
  const small = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* storage is off */ } };

  function add(book) { const b = clean({ ...book, id: id(), added: today() }); data.books.push(b); mark('books', b.id); save(); return b; }
  function update(bookId, changes) {
    const b = data.books.find(x => x.id === bookId);
    if (b) { Object.assign(b, clean({ ...b, ...changes })); mark('books', b.id); save(); }
    return b;
  }
  // Moving a book between statuses keeps its dates sensible.
  function setStatus(bookId, status) {
    const b = data.books.find(x => x.id === bookId);
    if (!b || b.status === status) return b;
    const c = { status };
    if (status === 'reading') { c.started = b.started || today(); c.finished = ''; if (b.status === 'read') c.page = 0; }
    if (status === 'read') { c.finished = today(); c.page = b.pages || b.page; }
    if (status === 'want') { c.started = ''; c.finished = ''; c.page = 0; }
    return update(bookId, c);
  }

  // Start on the last account used here, so its library shows straight away.
  if (!demo) {
    try { const w = JSON.parse(localStorage.getItem(WHO)); if (w && /^[\w-]+$/.test(w.id)) account = w; } catch (e) { /* no account */ }
  }

  return {
    demo, tidyBook: clean, FORMATS, STATUSES, today, isoDate, load, save, add, update, setStatus,
    get key() { return key(); },
    get account() { return account; },
    get books() { return data.books; },
    book: bookId => data.books.find(b => b.id === bookId),
    // Returns a function that puts the book back where it was.
    remove(bookId) {
      const at = data.books.findIndex(b => b.id === bookId);
      if (at < 0) return () => {};
      const [b] = data.books.splice(at, 1);
      mark('gone', bookId); save();
      return () => { if (!this.book(bookId)) { data.books.splice(at, 0, b); mark('books', bookId); save(); } };
    },
    addEntry(bookId, e) { const b = this.book(bookId); return update(bookId, { entries: [{ ...e, id: id(), date: today() }, ...b.entries] }); },
    editEntry(bookId, entryId, c) { const b = this.book(bookId); return update(bookId, { entries: b.entries.map(e => e.id === entryId ? { ...e, ...c } : e) }); },
    removeEntry(bookId, entryId) {
      const before = this.book(bookId).entries;
      update(bookId, { entries: before.filter(e => e.id !== entryId) });
      return () => { const b = this.book(bookId); if (b) { const now = new Set(b.entries.map(e => e.id)); update(bookId, { entries: before.filter(e => e.id === entryId || now.has(e.id)).concat(b.entries.filter(e => !before.some(x => x.id === e.id))) }); } };
    },
    goal: y => data.goals[y] || 0,
    setGoal(y, n) { if (int(n, 1, 1000)) data.goals[y] = int(n, 1, 1000); else delete data.goals[y]; mark('goals', y); save(); },
    exportText: () => { const { pending, ...rest } = data; return JSON.stringify(rest, null, 2); },
    parse(text) { const raw = JSON.parse(text); if (!raw || !Array.isArray(raw.books)) throw new Error('not a backup'); delete raw.pending; return cleanAll(raw); },
    replace(next) {
      const old = data; data = next; data.pending = old.pending;
      old.books.forEach(b => mark('gone', b.id)); next.books.forEach(b => mark('books', b.id));
      Object.keys({ ...old.goals, ...next.goals }).forEach(y => mark('goals', y));
      return save();
    },

    /* ---- used by cloud.js ---- */
    useAccount(who) { account = who; small(WHO, who && JSON.stringify(who)); load(); },
    forgetAccount() { small('bookkeep.user.' + account.id, null); this.useAccount(null); },
    get pending() { return data.pending; },
    get hasPending() { return Object.values(data.pending).some(p => Object.keys(p).length); },
    // Forget the marks that were sent, unless the book changed again in the meantime.
    settle(sent) {
      for (const kind of Object.keys(sent)) for (const k of Object.keys(sent[kind])) if (data.pending[kind][k] === sent[kind][k]) delete data.pending[kind][k];
      try { area().setItem(key(), JSON.stringify(data)); } catch (e) { onError('save'); }
    },
    // Take the account's copy, keeping anything here that hasn't been sent yet.
    applyRemote(books, goals) {
      const p = data.pending, before = JSON.stringify([data.books, data.goals]);
      const local = new Map(data.books.map(b => [b.id, b]));
      const next = books.filter(b => !p.gone[b.id]).map(b => (p.books[b.id] && local.get(b.id)) || clean(b));
      const have = new Set(next.map(b => b.id));
      data.books.forEach(b => { if (p.books[b.id] && !have.has(b.id)) next.push(b); });
      const g = cleanAll({ goals }).goals;
      Object.keys(p.goals).forEach(y => { if (data.goals[y]) g[y] = data.goals[y]; else delete g[y]; });
      data.books = next; data.goals = g;
      try { area().setItem(key(), JSON.stringify(data)); } catch (e) { onError('save'); }
      return JSON.stringify([data.books, data.goals]) !== before;
    },
    // Books added before signing in move into the account.
    absorbGuest() {
      let guest;
      try { guest = cleanAll(JSON.parse(localStorage.getItem(GUEST))); } catch (e) { return 0; }
      let moved = 0;
      guest.books.forEach(b => {
        const same = data.books.some(x => x.id === b.id || (b.key && x.key === b.key && !b.thoughts && !b.entries.length));
        if (!same) { data.books.push(b); mark('books', b.id); moved++; }
      });
      Object.entries(guest.goals).forEach(([y, n]) => { if (!data.goals[y]) { data.goals[y] = n; mark('goals', y); } });
      if (save()) small(GUEST, null);   // only once the copy is safely stored
      return moved;
    },
    set onError(fn) { onError = fn; },
    set onChange(fn) { onChange = fn; },
  };
})();
