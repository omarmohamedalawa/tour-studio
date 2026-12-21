(function () {
  var params = new URLSearchParams(location.search);
  var next = params.get('next') || 'dashboard.html';
  var mode = 'in';

  /* A successful Google callback exchanges a one-use code. */
  var callback = TS.auth.finishGoogle();

  function $(s) { return TS.$(s); }

  function target(requested) {
    var path = requested || next;
    if (path === 'studio') return 'index.html';
    return /^(dashboard\.html|plan\.html(?:\?plan=(?:starter|pro|agency))?|admin\.html(?:#setup-mfa)?|index\.html(?:\?edit=[a-z0-9-]+)?(?:#[a-z0-9-]*)?)$/.test(path) ? path : 'dashboard.html';
  }

  function setMode(m) {
    mode = m;
    $('#tab-in').classList.toggle('on', m === 'in');
    $('#tab-up').classList.toggle('on', m === 'up');
    $('#auth-submit').textContent = m === 'in' ? TS.t('l.submit_in') : TS.t('l.submit_up');
    $('#auth-password').setAttribute('autocomplete', m === 'in' ? 'current-password' : 'new-password');
    $('#auth-note').textContent = m === 'in' ? TS.t('l.note_in') : TS.t('l.note_up');
    $('#auth-error').hidden = true;
  }

  function error(msg) {
    var el = $('#auth-error');
    el.textContent = msg;
    el.hidden = false;
  }

  /* Google only exists once the provider is switched on in Supabase. Ask the
     project's public settings first, so a visitor never lands on a raw error
     page; if the check cannot run, let the sign-in try. */
  function googleReady() {
    var cfg = window.TS_CONFIG || {};
    return fetch(String(cfg.supabaseUrl).replace(/\/+$/, '') + '/auth/v1/settings', { headers: { apikey: cfg.anonKey } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return !d || !d.external ? true : d.external.google === true; })
      .catch(function () { return true; });
  }

  $('#auth-google').addEventListener('click', function () {
    var btn = $('#auth-google');
    btn.disabled = true;
    var label = btn.querySelector('span');
    if (label) label.textContent = TS.t('l.google_busy');
    googleReady().then(function (ready) {
      if (!ready) throw new Error(TS.acctText('google_off'));
      return TS.auth.googleUrl(target()).then(function (url) { location.href = url; });
    }).catch(function (e) {
      btn.disabled = false;
      if (label) label.textContent = TS.acctText('google');
      error(e && e.message === TS.acctText('google_off') ? e.message : TS.t('auth.google'));
    });
  });

  $('#tab-in').addEventListener('click', function () { setMode('in'); });
  $('#tab-up').addEventListener('click', function () { setMode('up'); });

  $('#auth-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#auth-email').value.trim();
    var password = $('#auth-password').value;
    if (!email || !password) return error(TS.t('l.err_required'));
    if (!$('#auth-email').validity.valid) return error(TS.t('auth.bademail'));
    if (password.length < 6) return error(TS.t('auth.short'));
    var btn = $('#auth-submit');
    btn.disabled = true;
    btn.textContent = mode === 'in' ? TS.t('l.busy_in') : TS.t('l.busy_up');
    $('#auth-error').hidden = true;

    var work = mode === 'in' ? TS.auth.signIn(email, password) : TS.auth.signUp(email, password);
    work.then(function (session) {
      if (!session) {
        btn.disabled = false;
        setMode('in');
        error(TS.t('l.err_confirm'));
        return;
      }
      location.replace(target());
    }).catch(function (err) {
      btn.disabled = false;
      setMode(mode);
      error(TS.userError(err, 'l.err_generic'));
    });
  });

  TS.i18n.apply();
  document.title = TS.t('doc.login');
  document.addEventListener('ts:lang', function () {
    TS.i18n.apply();
    document.title = TS.t('doc.login');
    setMode(mode);
  });

  if (callback) {
    callback.then(function (result) { location.replace(target(result.next)); })
      .catch(function (e) { error(TS.userError(e, 'auth.google')); });
  } else {
    TS.auth.ensure().then(function (s) { if (s) location.replace(target()); });
  }
})();
