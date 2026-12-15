(function () {
  'use strict';
  var params = new URLSearchParams(location.hash.slice(1));
  if (location.hash) history.replaceState(null, '', location.pathname);
  var token = params.get('type') === 'invite' ? params.get('access_token') : null;
  params = null;
  var cfg = window.TS_CONFIG;
  var form = TS.$('#invite-form');
  var password = TS.$('#invite-password');
  var button = TS.$('#invite-submit');
  var signin = TS.$('#invite-signin');
  var statusKey = 'invite.check';
  var busy = false;

  function render() {
    TS.$('#invite-status').textContent = TS.t(statusKey);
    button.textContent = TS.t(busy ? 'invite.busy' : 'invite.set');
  }
  function status(key) { statusKey = key; render(); }
  function expire() {
    token = null;
    form.hidden = true;
    signin.hidden = false;
    status('invite.invalid');
  }
  function request(method, payload) {
    var options = { method: method, cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + token, 'content-type': 'application/json' } };
    if (payload) options.body = JSON.stringify(payload);
    return fetch(cfg.supabaseUrl + '/auth/v1/user', options);
  }

  TS.i18n.apply();
  document.addEventListener('ts:lang', render);
  render();
  if (!token) { expire(); return; }

  request('GET').then(function (r) {
    if (!r.ok) return expire();
    return r.json().then(function (user) {
      if (!user.id || !user.invited_at || !user.email_confirmed_at) return expire();
      form.hidden = false;
      status('invite.ready');
    });
  }).catch(expire);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!token || busy || form.hidden) return;
    if (password.value.length < 12) return status('invite.minimum');
    busy = true;
    button.disabled = true;
    status('invite.busy');
    request('PUT', { password: password.value }).then(function (r) {
      if (r.status === 401 || r.status === 403) return expire();
      if (!r.ok) return status('invite.failed');
      token = null;
      password.value = '';
      form.hidden = true;
      signin.hidden = false;
      status('invite.success');
    }).catch(function () { status('invite.failed'); }).finally(function () {
      busy = false;
      button.disabled = false;
      render();
    });
  });
})();
