/* Theme and language for the legal pages. Both choices are remembered the same
   way the rest of the studio remembers them: the theme under 'owstour-theme',
   the language under 'ts.legal.lang'. */
(function () {
  var root = document.documentElement;

  function store(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  /* theme */
  var themeBtn = document.getElementById('theme');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      store('owstour-theme', next);
    });
  }

  /* title follows the language */
  var TITLES = {
    privacy: { ar: 'الخصوصية — Tour Studio', en: 'Privacy — Tour Studio' },
    terms: { ar: 'الشروط — Tour Studio', en: 'Terms — Tour Studio' }
  };
  function setTitle(lang) {
    var page = document.body.getAttribute('data-page');
    var t = TITLES[page];
    if (t) document.title = t[lang] || t.ar;
  }

  /* language */
  var langBtn = document.getElementById('lang');
  if (langBtn) {
    langBtn.addEventListener('click', function () {
      var toEnglish = root.getAttribute('lang') !== 'en';
      root.setAttribute('lang', toEnglish ? 'en' : 'ar');
      root.setAttribute('dir', toEnglish ? 'ltr' : 'rtl');
      langBtn.setAttribute('aria-label', toEnglish ? 'Switch to Arabic' : 'Switch to English');
      setTitle(toEnglish ? 'en' : 'ar');
      store('ts.legal.lang', toEnglish ? 'en' : 'ar');
    });
    if (root.getAttribute('lang') === 'en') {
      langBtn.setAttribute('aria-label', 'Switch to Arabic');
      setTitle('en');
    }
  }
})();
