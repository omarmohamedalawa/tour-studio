/* The account screen keeps the site's own behaviour: the same storage keys, the
   same toggle labels, the same dark default, so the choice a visitor made on
   the site carries in and back out. */
(function () {
  var TKEY = 'owstour-theme', LKEY = 'owstour-lang';
  var root = document.documentElement;

  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function store(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

  /* ---------------------------------------------------------- theme */
  var theme = read(TKEY) === 'light' ? 'light' : 'dark';
  function paintTheme() {
    root.setAttribute('data-theme', theme);
    var btn = document.getElementById('theme');
    if (btn) btn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f5f0e8' : '#0b0b0c');
  }
  paintTheme();
  var themeBtn = document.getElementById('theme');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    theme = theme === 'dark' ? 'light' : 'dark';
    paintTheme();
    store(TKEY, theme);
  });

  /* ------------------------------------------------------- language */
  /* The site hands the studio ts.lang when its account button is used, so that
     wins; owstour-lang covers a visitor who only ever changed it on the site. */
  var saved = read('ts.lang') || read(LKEY);
  if (saved === 'ar' || saved === 'en') TS.i18n.set(saved, { silent: true });

  function paintLang() {
    var en = TS.i18n.lang() === 'en';
    var btn = document.getElementById('lang');
    if (!btn) return;
    var label = btn.firstElementChild || btn;
    label.textContent = en ? 'AR' : 'EN';
    btn.setAttribute('aria-label', en ? 'Switch to Arabic' : 'Switch to English');
  }
  paintLang();

  var langBtn = document.getElementById('lang');
  if (langBtn) langBtn.addEventListener('click', function () {
    var next = TS.i18n.lang() === 'en' ? 'ar' : 'en';
    TS.i18n.set(next);
    store(LKEY, next);
    store('ts.lang', next);
    paintLang();
  });
})();
