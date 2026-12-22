/* The library shown at ?demo. The books are real; the ratings and notes are made up. */
function sampleLibrary() {
  const now = new Date(), start = new Date(now.getFullYear(), 0, 1);
  const elapsed = Math.floor((now - start) / 864e5);
  const at = f => { const d = new Date(start); d.setDate(1 + Math.floor(elapsed * f)); return iso(d); };
  function iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  const y = now.getFullYear();
  const b = (n, key, title, author, cover, year, pages, rest) => ({ id: 'sample-' + n, key: '/works/' + key, title, author, cover, year, pages, ...rest });
  const read = (from, to, rating, format, thoughts = '', entries = []) => ({ status: 'read', started: at(from), finished: at(to), rating, format, thoughts, entries });
  return {
    goals: { [y]: 15 },
    books: [
      b(1, 'OL59048W', 'The Remains of the Day', 'Kazuo Ishiguro', 95742, 1989, 253, read(.01, .06, 5, 'physical', 'Stevens tells you everything by refusing to say it. I finished the pier scene and sat there for a while.')),
      b(2, 'OL19744024W', 'Convenience Store Woman', 'Sayaka Murata', 9315164, 2018, 163, read(.07, .1, 4, 'ebook', 'Read in one sitting. Funny until it suddenly was not.')),
      b(3, 'OL450063W', 'Frankenstein', 'Mary Shelley', 12513880, 1818, 240, read(.11, .19, 4, 'audiobook')),
      b(4, 'OL17762217W', 'Pachinko', 'Min Jin Lee', 8044605, 2017, 560, read(.2, .36, 5, 'physical', 'Sunja is the reason to read this. The later chapters move too fast after so much patience early on.')),
      b(5, 'OL39379W', "A Room of One's Own", 'Virginia Woolf', 6559057, 1929, 144, read(.37, .42, 4, 'physical')),
      b(6, 'OL17202418W', 'Station Eleven', 'Emily St. John Mandel', 7369961, 2014, 352, read(.43, .53, 4, 'ebook')),
      b(7, 'OL1052133W', 'The God of Small Things', 'Arundhati Roy', 10513792, 1997, 356, read(.54, .66, 5, 'physical', 'I had to slow down for this one. The order it is told in is the whole point.')),
      b(8, 'OL2001058W', 'Interpreter of Maladies', 'Jhumpa Lahiri', 393245, 1999, 211, read(.67, .74, 4, 'physical')),
      b(9, 'OL20893680W', 'Piranesi', 'Susanna Clarke', 10226290, 2020, 272, read(.75, .87, 5, 'physical',
        'I want to go back to the House. What stayed with me is how content he is there, and how sad it is to learn why.',
        [{ id: 'e1', kind: 'note', page: 60, date: at(.79), text: 'Started keeping a list of the statues. The faun is my favourite so far.' }])),
      b(10, 'OL20867W', 'Middlemarch', 'George Eliot', 252882, 1871, 783, { status: 'reading', started: at(.7), page: 412, format: 'physical', publisher: '',
        entries: [
          { id: 'e2', kind: 'note', page: 398, date: at(.97), text: 'Bulstrode is getting worse and I cannot look away. Dorothea has barely appeared for fifty pages and I miss her.' },
          { id: 'e3', kind: 'passage', page: 194, date: at(.84), text: 'If we had a keen vision and feeling of all ordinary human life, it would be like hearing the grass grow and the squirrel\'s heart beat.' }] }),
      b(11, 'OL1879162W', 'The Design of Everyday Things', 'Don Norman', 7018325, 1988, 271, { status: 'reading', started: at(.92), page: 58, format: 'ebook',
        entries: [{ id: 'e4', kind: 'note', page: 41, date: at(.95), text: 'Now I notice every badly labelled door in my building.' }] }),
      b(12, 'OL59800W', 'The Left Hand of Darkness', 'Ursula K. Le Guin', 10618463, 1969, 304, { status: 'want', planYear: y, format: 'physical' }),
      b(13, 'OL15297W', 'Invisible Cities', 'Italo Calvino', 11712441, 1972, 165, { status: 'want', planYear: y, format: 'physical' }),
      b(14, 'OL50548W', 'Beloved', 'Toni Morrison', 8261367, 1987, 321, { status: 'want', planYear: y, format: 'audiobook' }),
      b(15, 'OL20883297W', 'Klara and the Sun', 'Kazuo Ishiguro', 10648686, 2021, 330, { status: 'want', planYear: null, format: 'ebook' }),
      b(16, 'OL457179W', "Midnight's Children", 'Salman Rushdie', 12001965, 1981, 580, { status: 'read', finished: String(y - 1), rating: 5, format: 'physical' }),
      b(17, 'OL59038W', 'Never Let Me Go', 'Kazuo Ishiguro', 13160732, 2005, 319, { status: 'read', finished: String(y - 1), rating: 5, format: 'physical' }),
      b(18, 'OL2625457W', 'Norwegian Wood', 'Haruki Murakami', 6391163, 1987, 390, { status: 'read', finished: String(y - 1), rating: 3, format: 'physical' }),
      b(19, 'OL2001056W', 'The Namesake', 'Jhumpa Lahiri', 10790063, 2003, 301, { status: 'read', finished: String(y - 4), rating: 4, format: 'physical' }),
      b(20, 'OL891786W', 'Things Fall Apart', 'Chinua Achebe', 14553587, 1958, 192, { status: 'read', finished: String(y - 4), rating: 4, format: 'physical' }),
      b(21, 'OL3140822W', 'To Kill a Mockingbird', 'Harper Lee', 15153500, 1960, 320, { status: 'read', finished: '', rating: 4, format: 'physical' }),
      b(22, 'OL66554W', 'Pride and Prejudice', 'Jane Austen', 8090214, 1813, 352, { status: 'read', finished: '', rating: 5, format: 'physical' }),
      b(23, 'OL1095427W', 'Jane Eyre', 'Charlotte Brontë', 12752089, 1847, 484, { status: 'read', finished: '', rating: 4, format: 'physical' }),
    ],
  };
}

/* Books on the front page shelf: a new mix on every refresh, never repeating
   a book from the visit before. To add one, give its Open Library cover number and
   work number, then the title, author, year and pages. */
const FRONT_EXTRA = [
  [10454740, 'OL274505W', 'One Hundred Years of Solitude', 'Gabriel García Márquez', 1967, 432],
  [2787359, 'OL9740815W', 'The White Tiger', 'Aravind Adiga', 2008, 304],
  [8348310, 'OL2980902W', 'A Fine Balance', 'Rohinton Mistry', 1995, 719],
  [14635758, 'OL468431W', 'The Great Gatsby', 'F. Scott Fitzgerald', 1925, 187],
  [9705237, 'OL893414W', 'Dune', 'Frank Herbert', 1965, 604],
  [12627263, 'OL16805415W', 'Americanah', 'Chimamanda Ngozi Adichie', 2013, 592],
  [15277502, 'OL5781992W', 'The Kite Runner', 'Khaled Hosseini', 2003, 371],
  [15213474, 'OL20150260W', 'Normal People', 'Sally Rooney', 2018, 304],
  [15256044, 'OL1168083W', 'Nineteen Eighty-Four', 'George Orwell', 1949, 314],
  [15268526, 'OL5819456W', 'The Book Thief', 'Markus Zusak', 2005, 556],
].map(([cover, key, title, author, year, pages]) => ({ cover, key: '/works/' + key, title, author, year, pages }));

const frontShelf = (() => {
  const count = 8, KEY = 'bookkeep.front';
  let picked = null;        // chosen once per page load, so it stays put while you look around
  return () => {
    if (picked) return picked;
    let last = [];
    try { last = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { /* storage is off */ }
    const plain = [8090214, 12752089];   // covers that look too bare for the front page
    const pool = [...sampleLibrary().books, ...FRONT_EXTRA].filter(b => !plain.includes(b.cover) && !last.includes(b.cover));
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    picked = pool.slice(0, count).map(({ cover, key, title, author, year, pages }) => ({ cover, key, title, author, year, pages }));
    try { localStorage.setItem(KEY, JSON.stringify(picked.map(b => b.cover))); } catch (e) { /* storage is off */ }
    return picked;
  };
})();
