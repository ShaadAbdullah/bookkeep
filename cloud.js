/* Accounts and sync, using Supabase.
   The browser signs in with Google through Supabase, then reads and writes the
   reader's own rows. The rules in supabase/schema.sql decide what each person can reach. */
const Cloud = (() => {
  const cfg = window.BOOKKEEP_CONFIG || {};
  const url = String(cfg.supabaseUrl || '').trim(), apiKey = String(cfg.supabaseKey || '').trim();
  const secret = apiKey.startsWith('sb_secret_');
  if (secret) console.error('config.js holds a secret key. Delete that key in Supabase now and use the publishable one.');
  const enabled = !Store.demo && !secret && /^https:\/\/\S+$/.test(url) && !!apiKey && location.protocol !== 'file:';

  let open = false;         // true once we know Google sign-in is switched on
  let client = null, user = null, state = 'idle', timer, retry, running = null, wantPull = false, again = false, lastPull = 0;
  let tell = () => {};      // app.js listens here: tell('state' | 'library' | 'moved' | 'failed', detail)
  const setState = s => { if (state !== s) { state = s; tell('state'); } };

  const loadLibrary = () => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    s.onload = ok; s.onerror = () => no(new Error('sign-in library did not load'));
    document.head.append(s);
  });

  const toRow = (b, uid) => ({ user_id: uid, id: b.id, work_key: b.key, title: b.title, author: b.author, cover: b.cover, published: b.year,
    publisher: b.publisher, pages: b.pages, description: b.description, status: b.status, format: b.format, plan_year: b.planYear,
    rating: b.rating, page: b.page, added: b.added, started: b.started, finished: b.finished, thoughts: b.thoughts, entries: b.entries });
  const fromRow = r => ({ ...r, key: r.work_key, year: r.published, planYear: r.plan_year });

  // Every answer is checked: did it work, and is the same person still signed in?
  async function run(query, uid) {
    const { data, error } = await query;
    if (error) throw error;
    if (!user || user.id !== uid) throw new Error('account changed');
    return data;
  }
  async function push(uid) {
    const p = JSON.parse(JSON.stringify(Store.pending));
    const rows = Object.keys(p.books).map(id => Store.book(id)).filter(Boolean).map(b => toRow(b, uid));
    for (let i = 0; i < rows.length; i += 100) await run(client.from('books').upsert(rows.slice(i, i + 100), { onConflict: 'user_id,id' }), uid);
    const gone = Object.keys(p.gone);
    for (let i = 0; i < gone.length; i += 100) await run(client.from('books').delete().eq('user_id', uid).in('id', gone.slice(i, i + 100)), uid);
    for (const y of Object.keys(p.goals)) {
      const goal = Store.goal(y);
      await run(goal ? client.from('goals').upsert({ user_id: uid, year: +y, goal }, { onConflict: 'user_id,year' }) : client.from('goals').delete().eq('user_id', uid).eq('year', +y), uid);
    }
    Store.settle(p);
  }
  async function pull(uid) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const page = await run(client.from('books').select('*').order('id').range(from, from + 999), uid);
      rows.push(...page);
      if (page.length < 1000) break;
    }
    const goals = await run(client.from('goals').select('year,goal'), uid);
    lastPull = Date.now();
    const changed = Store.applyRemote(rows.map(fromRow), Object.fromEntries(goals.map(g => [g.year, g.goal])));
    const moved = Store.absorbGuest();
    if (changed || moved) tell('library');
    if (moved) tell('moved', moved);
  }
  function sync(withPull) {
    if (!client || !user) return Promise.resolve();
    wantPull = wantPull || !!withPull; again = true;
    if (!running) running = (async () => {
      clearTimeout(retry); setState('saving');
      try {
        while (again) {
          again = false;
          const uid = user.id, p = wantPull; wantPull = false;
          await push(uid);
          if (p) { try { await pull(uid); } catch (e) { wantPull = true; throw e; } if (Store.hasPending) again = true; }
        }
        setState('saved');
      } catch (e) {
        if (user) { console.warn('Bookkeep sync:', e.message || e); setState('waiting'); retry = setTimeout(() => sync(), 30000); }
      } finally { running = null; }
    })();
    return running;
  }

  function onSession(session) {
    const u = session && session.user;
    if (!u) {
      if (user || Store.account) { user = null; if (Store.account) { Store.useAccount(null); tell('library'); } }
      return setState('idle');
    }
    if (user && user.id === u.id) return;
    const m = u.user_metadata || {};
    user = { id: u.id, name: String(m.full_name || m.name || u.email || 'Reader').slice(0, 100), email: String(u.email || '') };
    Store.useAccount(user); tell('library'); tell('state');
    sync(true);
  }

  // The sign-in button only appears if the project is awake and Google is switched on.
  async function checkOpen() {
    try {
      const res = await fetch(url + '/auth/v1/settings', { headers: { apikey: apiKey } });
      open = res.ok && !!(await res.json()).external.google;
    } catch (e) { open = false; }
    tell('state');
  }

  async function start() {
    if (!enabled) { if (Store.account) { Store.useAccount(null); tell('library'); } return; }
    const back = new URLSearchParams(location.search + '&' + location.hash.replace(/^#\/?/, ''));
    if (back.has('error')) { history.replaceState(null, '', location.pathname); tell('library'); tell('failed', "Google sign-in didn't go through. Try again."); }
    try {
      await loadLibrary();
      client = window.supabase.createClient(url, apiKey, { auth: { flowType: 'pkce' } });
    } catch (e) { if (Store.account) setState('waiting'); return; }
    checkOpen();
    // Supabase asks that its own methods aren't awaited inside this callback, hence the timeout.
    client.auth.onAuthStateChange((event, session) => setTimeout(() => onSession(session), 0));
    Store.onChange = () => { clearTimeout(timer); timer = setTimeout(() => sync(), 1200); };
    window.addEventListener('online', () => sync(true));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { if (Store.hasPending) sync(); }
      else if (Date.now() - lastPull > 30000) sync(true);
    });
  }

  // Links to a shelf. The database makes the code and checks that each link is the reader's own.
  const FIELDS = 'token,scope,year,name,show_ratings';
  const links = {
    get: (scope, year) => run(client.from('shares').select(FIELDS).eq('scope', scope).eq('year', year), user.id).then(r => r[0] || null),
    make: (scope, year, name, ratings) => run(client.from('shares').insert({ scope, year, name, show_ratings: ratings }).select(FIELDS), user.id).then(r => r[0]),
    change: (token, name, ratings) => run(client.from('shares').update({ name, show_ratings: ratings }).eq('token', token).select(FIELDS), user.id).then(r => r[0]),
    stop: token => run(client.from('shares').delete().eq('token', token), user.id),
  };
  // Opening someone's link. This runs as a plain visitor, signed in or not, and can only read that one shelf.
  async function sharedShelf(token) {
    if (!/^[0-9a-f]{32}$/.test(token) || !url || !apiKey || secret) return null;
    const res = await fetch(url + '/rest/v1/rpc/shared_shelf', { method: 'POST', cache: 'no-store', headers: { apikey: apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ share_token: token }) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  return {
    enabled, start, sync, links, sharedShelf,
    get ready() { return !!(client && user); },
    get open() { return open; },
    get state() { return state; },
    set onTell(fn) { tell = fn; },
    async signIn() {
      if (!client) return tell('failed', "Sign-in isn't available right now. Check your connection and reload.");
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (error) tell('failed', "Google sign-in didn't start. Try again.");
    },
    // Returns false if some changes haven't reached the account yet.
    async flush() { clearTimeout(timer); if (Store.hasPending) await sync(); return !Store.hasPending; },
    async signOut() {
      user = null; clearTimeout(timer); clearTimeout(retry);
      if (Store.account) Store.forgetAccount();
      if (client) await client.auth.signOut({ scope: 'local' });
      setState('idle'); tell('library');
    },
    async deleteAccount() {
      if (!client || !user) return false;
      const { error } = await client.rpc('delete_my_account');
      if (error) return false;
      await this.signOut();
      return true;
    },
  };
})();
