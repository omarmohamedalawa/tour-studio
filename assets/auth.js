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
          var msg = (data && (data.msg || data.error_description || data.message || data.error)) || ('Request failed (' + res.status + ')');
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

  function friendly(err) {
    var m = String((err && err.message) || '');
    if (/Invalid login credentials/i.test(m)) return new Error('That email and password do not match an account.');
    if (/already registered|already been registered|User already/i.test(m)) return new Error('That email already has an account. Sign in instead.');
    if (/Email not confirmed/i.test(m)) return new Error('Check your inbox and confirm the email, then sign in.');
    if (/at least 6 characters|Password should be/i.test(m)) return new Error('Use a password of at least 6 characters.');
    if (/Unable to validate email|invalid format/i.test(m)) return new Error('That email address does not look valid.');
    if (/rate limit|too many/i.test(m)) return new Error('Too many tries. Wait a minute and try again.');
    if (/signups not allowed/i.test(m)) return new Error('New accounts are switched off right now.');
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
