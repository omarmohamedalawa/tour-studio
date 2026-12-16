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

  /* -------------------------------------------------------- strings */
  /* The account screen's site-side wording lives with the screen; the studio
     dictionary stays the app's own. */
  var STRINGS = {
    en: {
      eyebrow: 'OWS TOUR · Account',
      h1: 'Sign in to Tour Studio',
      google: 'Continue with Google',
      or: 'or',
      back_site: 'Back to the site',
      legal: 'OWS Tour is a product of OWS Solutions.',
      google_off: 'Google sign-in is not switched on yet. Use your email and password.'
    },
    ar: {
      eyebrow: 'OWS TOUR · الحساب',
      h1: 'تسجيل الدخول إلى تور ستوديو',
      google: 'كمّل بحساب جوجل',
      or: 'أو',
      back_site: 'رجوع للموقع',
      legal: 'OWS Tour منتج من OWS Solutions.',
      google_off: 'الدخول بجوجل لسه متفعّلش. استخدم إيميلك والباسورد.'
    }
  };
  function paintStrings() {
    var table = STRINGS[TS.i18n.lang()] || STRINGS.en;
    TS.$$('[data-a-t]').forEach(function (el) {
      var v = table[el.getAttribute('data-a-t')];
      if (v) el.textContent = v;
    });
  }
  paintStrings();
  document.addEventListener('ts:lang', paintStrings);
  TS.acctText = function (key) {
    var table = STRINGS[TS.i18n.lang()] || STRINGS.en;
    return table[key] || STRINGS.en[key] || key;
  };

  /* ------------------------------------------------------- language */
  /* The site hands the studio ts.lang when its account button is used, so that
     wins; owstour-lang covers a visitor who only ever changed it on the site. */
  /* the site is the outer shell, so its key wins when both exist; the studio's
     own switch writes both, so they agree after any change made here */
  var saved = read(LKEY) || read('ts.lang');
  if (saved === 'ar' || saved === 'en') TS.i18n.set(saved, { silent: true });
  paintStrings();   /* the wording follows the language just adopted */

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
