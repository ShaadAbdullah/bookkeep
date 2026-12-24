# Bookkeep

A personal reading journal. Keep the books you've read, the ones you're reading and the ones you plan to read, with your notes, saved passages and ratings.

Add `?demo` to the site address to browse a sample library. Changes made there disappear when the tab closes.

## Running it

There is nothing to install or build. Open `index.html` in a browser. Book search needs an internet connection. Sign-in only works on the published site.

## Putting it online with GitHub Pages

1. Create a public repository called `bookkeep`.
2. Upload everything in this folder, including `fonts`, so that `index.html` sits at the top level.
3. Go to Settings, then Pages. Choose "Deploy from a branch", then `main` and `/ (root)`, and save.

The address will be `https://YOUR-USERNAME.github.io/bookkeep/`.

## Turning on Google sign-in

The database already exists. Until these steps are done, the site hides its sign-in button.

1. In the [Google Auth Platform](https://console.cloud.google.com/auth/overview), create a project, name the app Bookkeep and choose External as the audience.
2. Under Clients, create a client of type "Web application".
   - Authorized JavaScript origin: `https://YOUR-USERNAME.github.io`
   - Authorized redirect URI: `https://lrovidvfmadbeneacwvg.supabase.co/auth/v1/callback`
3. In Supabase, open Authentication, then Sign In / Providers, then Google. Switch it on and paste the client ID and client secret. The secret goes here and nowhere else.
4. On the same page, switch the Email provider off, since the site doesn't use it.
5. In Authentication, then URL Configuration, set the Site URL to `https://YOUR-USERNAME.github.io/bookkeep/` and add the same address under Redirect URLs.
6. Back in Google, under Audience, publish the app. Before that, only test users you list can sign in.

## Turning on author news

Author pages link to Google News for living authors. To list recent Guardian articles as well:

1. Register for a free developer key at [Guardian Open Platform](https://open-platform.theguardian.com/access/). It is for non-commercial use.
2. In Supabase, open Edge Functions, then Secrets, and add it as `GUARDIAN_API_KEY`.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page frame, dialogs, footer |
| `styles.css` | All styling |
| `app.js` | Screens and interactions |
| `store.js` | Saves and loads the library in the browser, goals and backups |
| `cloud.js` | Google sign-in, and copying changes to and from the account |
| `config.js` | Which Supabase project to use |
| `supabase/schema.sql` | Database tables and privacy rules |
| `supabase/shares.sql` | Shared shelves: who can make links, and exactly what visitors can see |
| `books-api.js` | Search, descriptions and covers from Open Library |
| `authors.js` | Author pages: works, dates, introduction and news |
| `supabase/functions/author-news` | Fetches recent Guardian articles about an author, keeping the key private |
| `sample.js` | The library shown at `?demo` |

## Decisions

- **Open Library for book data.** It needs no key, so nothing secret sits in the code. Its records are sometimes wrong or incomplete, so books can also be added by hand.
- **Accounts are optional.** Without one, a library stays in the browser. After signing in, those books move to the account and sync across devices. If the same book is edited on two devices, the last edit wins.
- **Supabase for accounts and data.** The site talks to the database directly, and row level security in the database limits each reader to their own rows.
- **Removing is instant, with Undo.** Dragging a book off a shelf deletes it, along with its notes, and the message offers to bring it back.
- **Plain JavaScript.** The app has a handful of screens, and going without a framework means no build step.

## Credits

Book data and covers: [Open Library](https://openlibrary.org). Author introductions: [Wikipedia](https://en.wikipedia.org), CC BY-SA. Typefaces: Gelasio and Fira Sans, both under the SIL Open Font License (see `fonts`).
