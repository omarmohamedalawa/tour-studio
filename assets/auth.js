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

  /* Google sign-in hands back tokens only, no user object, so the id and email
     come out of the token itself. */
  function jwtBody(token) {
    try {
      var part = String(token || '').split('.')[1];
      if (!part) return null;
      part = part.replace(/-/g, '+').replace(/_/g, '/');
      while (part.length % 4) part += '=';
      var bin = atob(part);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder('utf-8').decode(bytes));
    } catch (e) { return null; }
  }

  function friendly(err) {
    var m = String((err && err.message) || '');
    if (/Invalid login credentials/i.test(m)) return localized(TS.t('auth.invalid'));
    if (/already registered|already been registered|User already/i.test(m)) return localized(TS.t('auth.exists'));
    if (/Email not confirmed/i.test(m)) return localized(TS.t('auth.unconfirmed'));
    if (/at least 6 characters|Password should be/i.test(m)) return localized(TS.t('auth.short'));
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
    signOut: function () { write(null); },

    /* Google comes back with the session in the URL fragment. Adopt it once and
       tidy the address bar. Returns {session}, {error} or null. */
    adoptHash: function () {
      var raw = String(location.hash || '').replace(/^#/, '');
      if (!raw) return null;
      var p;
      try { p = new URLSearchParams(raw); } catch (e) { return null; }
      var token = p.get('access_token');
      var failed = p.get('error_description') || p.get('error');
      if (!token && !failed) return null;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
      if (failed) return { error: localized(TS.t('auth.google')) };
      var body = jwtBody(token);
      var s = keep({
        access_token: token,
        refresh_token: p.get('refresh_token'),
        expires_in: parseInt(p.get('expires_in'), 10) || 3600,
        user: body ? { id: body.sub, email: body.email || '' } : null
      });
      return s ? { session: s } : { error: localized(TS.t('auth.google')) };
    },

    /* Where Supabase sends the visitor to pick a Google account, and where it
       brings them back: this same sign-in screen, holding the return path. */
    googleUrl: function (next) {
      var here = location.origin + location.pathname.replace(/[^\/]*$/, '');
      var back = here + 'login.html?next=' + encodeURIComponent(next || 'dashboard.html');
      return url('/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back));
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
