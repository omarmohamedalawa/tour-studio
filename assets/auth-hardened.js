/* Supabase Auth: email + password. The session lives in localStorage and is
   refreshed before it expires; every other call in the app uses its token. */
(function () {
  var cfg = window.TS_CONFIG || {};
  var KEY = 'ts.session.v1';

  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function write(s) { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) {} }
  function url(path) { return String(cfg.supabaseUrl || '').replace(/\/+$/, '') + path; }

  function post(path, body) {
    var s = read();
    var h = { apikey: cfg.anonKey, 'content-type': 'application/json' };
    if (s && s.access_token) h.Authorization = 'Bearer ' + s.access_token;
    return fetch(url(path), { method: 'POST', headers: h, body: JSON.stringify(body) }).then(function (res) {
      return res.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) {}
        if (!res.ok) {
          var msg = (data && (data.msg || data.error_description || data.message || data.error)) || TS.t('auth.failed', { status: res.status });
          var err = new Error(msg); err.status = res.status; throw err;
        }
        return data;
      });
    });
  }

  function keep(data) {
    if (!data || !data.access_token) return null;
    var s = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + ((data.expires_in || 3600) * 1000) - 60000,
      user: data.user || (read() && read().user) || null
    };
    write(s);
    return s;
  }

  function localized(message) { var e = new Error(message); e.localized = true; return e; }

  var CALLBACK_KEY = 'ts.oauth.callback.v2';
  function toBase64Url(bytes) {
    return btoa(Array.from(bytes, function (b) { return String.fromCharCode(b); }).join(''))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function clearCallback(p) {
    ['code','error','error_code','error_description'].forEach(function (k) { p.delete(k); });
    var q = p.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '')); }
    catch (e) { location.hash = ''; }
  }

  function friendly(err) {
    var m = String((err && err.message) || '');
    if (/Invalid login credentials/i.test(m)) return localized(TS.t('auth.invalid'));
    if (/already registered|already been registered|User already/i.test(m)) return localized(TS.t('auth.exists'));
    if (/Email not confirmed/i.test(m)) return localized(TS.t('auth.unconfirmed'));
    if (/at least [0-9]+ characters|Password should be/i.test(m)) return localized(TS.t('auth.short'));
    if (/Unable to validate email|invalid format/i.test(m)) return localized(TS.t('auth.bademail'));
    if (/rate limit|too many/i.test(m)) return localized(TS.t('auth.rate'));
    if (/signups not allowed/i.test(m)) return localized(TS.t('auth.off'));
    return err;
  }

  TS.auth = {
    session: read,
    user: function () { var s = read(); return (s && s.user) || null; },
    token: function () { var s = read(); return s ? s.access_token : null; },
    signedIn: function () { return !!read(); },

    signUp: function (email, password) {
      return post('/auth/v1/signup', { email: email, password: password }).then(keep).catch(function (e) { throw friendly(e); });
    },
    signIn: function (email, password) {
      return post('/auth/v1/token?grant_type=password', { email: email, password: password }).then(keep).catch(function (e) { throw friendly(e); });
    },
    signOut: function () {
      var current = read();
      write(null);
      if (!current || !current.access_token) return Promise.resolve(true);
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 4000);
      return fetch(url('/auth/v1/logout?scope=local'), {
        method: 'POST', cache: 'no-store', redirect: 'error', credentials: 'omit',
        keepalive: true, signal: controller.signal,
        headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + current.access_token }
      }).then(function (res) { return res.ok; }).catch(function () { return false; })
        .finally(function () { clearTimeout(timeout); });
    },

    mfaFactors: function () {
      var token = TS.auth.token();
      if (!token) return Promise.reject(localized(TS.t('auth.failed')));
      return fetch(url('/auth/v1/user'), {
        method: 'GET', cache: 'no-store', redirect: 'error', credentials: 'omit',
        headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + token }
      }).then(function (res) {
        if (!res.ok) throw localized(TS.t('auth.failed', { status: res.status }));
        return res.json();
      }).then(function (user) {
        return (user.factors || []).filter(function (factor) {
          return factor.factor_type === 'totp' && factor.status === 'verified';
        });
      });
    },

    mfaEnroll: function () {
      return post('/auth/v1/factors', { factor_type: 'totp', issuer: 'OWS Tour' });
    },

    mfaVerify: function (factor, code) {
      if (!/^[0-9a-f-]{36}$/i.test(factor || '') || !/^[0-9]{6}$/.test(code || '')) {
        return Promise.reject(localized(TS.t('a.mfa_bad_code')));
      }
      var path = '/auth/v1/factors/' + factor;
      return post(path + '/challenge', {}).then(function (challenge) {
        if (!challenge || !challenge.id) throw localized(TS.t('a.mfa_bad_code'));
        return post(path + '/verify', { challenge_id: challenge.id, code: code });
      }).then(function (data) {
        var upgraded = keep(data);
        if (!upgraded) throw localized(TS.t('a.mfa_bad_code'));
        return upgraded;
      });
    },

    // A browser-only OAuth session binds the authorization code to a verifier
    // created on the same tab. Do not trust OAuth tokens from URL fragments.
    finishGoogle: function () {
      var p = new URLSearchParams(location.search);
      var code = p.get('code');
      var failed = p.get('error_description') || p.get('error');
      var rawHash = location.hash || '';
      var legacyFragment = /(?:^#|&)(?:access_token|refresh_token|error_description|error)=/.test(rawHash);
      var emailReturn = new URLSearchParams(rawHash.slice(1)).get('type') === 'signup';
      if (!code && !failed && !legacyFragment) return null;
      clearCallback(p);
      var attempt;
      try {
        attempt = JSON.parse(sessionStorage.getItem(CALLBACK_KEY) || 'null');
        sessionStorage.removeItem(CALLBACK_KEY);
      } catch (e) { attempt = null; }
      if (failed || !code || !attempt || !attempt.verifier || Date.now() > attempt.expiresAt) {
        return Promise.reject(localized(TS.t(emailReturn ? 'l.err_confirm' : 'auth.google')));
      }
      return post('/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: attempt.verifier })
        .then(function (data) {
          if (!data || !data.access_token || !data.user || !data.user.id) throw localized(TS.t('auth.google'));
          return { session: keep(data), next: attempt.next };
        }).catch(function () { throw localized(TS.t('auth.google')); });
    },

    googleUrl: function (next) {
      var verifier = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
      var here = location.origin + location.pathname.replace(/[^\/]*$/, '');
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (bytes) {
        sessionStorage.setItem(CALLBACK_KEY, JSON.stringify({ verifier: verifier, expiresAt: Date.now() + 900000, next: next }));
        return url('/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(here + 'login.html') +
          '&code_challenge_method=s256&code_challenge=' + encodeURIComponent(toBase64Url(new Uint8Array(bytes))));
      });
    },

    /* Refresh when close to expiry. Resolves to the session or null. */
    ensure: function () {
      var s = read();
      if (!s) return Promise.resolve(null);
      if (Date.now() < s.expires_at) return Promise.resolve(s);
      if (!s.refresh_token) { write(null); return Promise.resolve(null); }
      return post('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token })
        .then(keep)
        .catch(function () { write(null); return null; });
    }
  };
})();
