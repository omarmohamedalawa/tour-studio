/* Theme: the same choice the site keeps, in the same storage key, applied to the
   app's pages. Dark unless the visitor chose light on the site. */
(function () {
  var KEY = 'owstour-theme';
  var root = document.documentElement;

  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function paint(theme) {
    root.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f5f0e8' : '#0b0b0c');
    var btns = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
      btns[i].setAttribute('aria-label', theme === 'light' ? 'Dark mode' : 'Light mode');
    }
  }
  /* A published tour is a presentation the studio made for its client, so the
     viewer is always dark: it ignores the stored choice and cannot be flipped. */
  var viewerMode = /(^|[?&])t=/.test(location.search);
  var theme = viewerMode ? 'dark' : (read() === 'light' ? 'light' : 'dark');
  paint(theme);

  TS.theme = {
    get: function () { return root.getAttribute('data-theme') || 'dark'; },
    set: function (t) { theme = t === 'light' ? 'light' : 'dark'; paint(theme); write(theme); },
    toggle: function () { TS.theme.set(TS.theme.get() === 'light' ? 'dark' : 'light'); }
  };

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-theme-toggle]');
    if (btn) { e.preventDefault(); TS.theme.toggle(); }
  });
})();
