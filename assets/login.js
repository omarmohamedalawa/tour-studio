(function () {
  var params = new URLSearchParams(location.search);
  var next = params.get('next') || 'dashboard.html';
  var mode = 'in';

  function $(s) { return TS.$(s); }

  function target() {
    if (next === 'studio') return 'index.html';
    return next;
  }

  function setMode(m) {
    mode = m;
    $('#tab-in').classList.toggle('on', m === 'in');
    $('#tab-up').classList.toggle('on', m === 'up');
    $('#auth-submit').textContent = m === 'in' ? 'Sign in' : 'Create my account';
    $('#auth-password').setAttribute('autocomplete', m === 'in' ? 'current-password' : 'new-password');
    $('#auth-note').textContent = m === 'in'
      ? 'One account per company. Your tours, your logo, your link.'
      : 'Pick a password of at least 6 characters. You can set your company name and logo next.';
    $('#auth-error').hidden = true;
  }

  function error(msg) {
    var el = $('#auth-error');
    el.textContent = msg;
    el.hidden = false;
  }

  $('#tab-in').addEventListener('click', function () { setMode('in'); });
  $('#tab-up').addEventListener('click', function () { setMode('up'); });

  $('#auth-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#auth-email').value.trim();
    var password = $('#auth-password').value;
    if (!email || !password) return error('Email and password are both needed.');
    var btn = $('#auth-submit');
    btn.disabled = true;
    btn.textContent = mode === 'in' ? 'Signing in…' : 'Creating…';
    $('#auth-error').hidden = true;

    var work = mode === 'in' ? TS.auth.signIn(email, password) : TS.auth.signUp(email, password);
    work.then(function (session) {
      if (!session) {
        error('Account created. Check your email to confirm it, then sign in.');
        btn.disabled = false;
        setMode('in');
        return;
      }
      location.replace(target());
    }).catch(function (err) {
      btn.disabled = false;
      setMode(mode);
      error(err.message || 'That did not work. Try again.');
    });
  });

  TS.auth.ensure().then(function (s) {
    if (s) location.replace(target());
  });
})();
