  /* Same theme choice as the site, applied before first paint. */
  (function () {
    var t = null;
    try { t = localStorage.getItem('owstour-theme'); } catch (e) {}
    if (t === 'light') document.documentElement.setAttribute('data-theme', 'light');
  })();
