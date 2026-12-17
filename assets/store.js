/* Storage layer: Supabase Storage (images) + PostgREST tables (tours, companies).
   The publishable key is public; the signed-in user's token is what the row level
   security policies check. */
(function () {
  function cfg() { return window.TS_CONFIG || {}; }

  function override() {
    try { return new URLSearchParams(location.search).get('store'); } catch (e) { return null; }
  }

  function base() {
    var o = override();
    if (o) return String(o).replace(/\/+$/, '');
    var stored = null;
    try { stored = localStorage.getItem('TS_STORE_URL'); } catch (e) {}
    return String(stored || cfg().supabaseUrl || '').replace(/\/+$/, '');
  }

  function key() {
    if (override()) return 'mock-anon-key';
    var stored = null;
    try { stored = localStorage.getItem('TS_STORE_KEY'); } catch (e) {}
    return String(stored || cfg().anonKey || '');
  }

  function bucket() { return cfg().bucket || 'tours'; }
  function table() { return cfg().table || 'tours'; }
  /* signed image URLs, kept for the life of the page */
  var signed = {};
  var SIGN_SECONDS = 3600;
  function authToken() { return (window.TS && TS.auth && TS.auth.token && TS.auth.token()) || null; }

  function headers(extra) {
    var t = authToken();
    var h = { apikey: key(), Authorization: 'Bearer ' + (t || key()) };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  /* A published tour is public, so a lapsed session must never be able to hide
     one: any read the visitor's token is refused for is retried with the
     publishable key alone. */
  function pubHeaders(extra) {
    var h = { apikey: key(), Authorization: 'Bearer ' + key() };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function refused(res) { return res && (res.status === 401 || res.status === 403); }

  var MESSAGES = [
    [/NOT_ADMIN/, function () { return TS.t('err.denied'); }],
    [/PLAN_LIMIT_TOURS:(\d+)/, function (m) { return TS.t(m[1] === '1' ? 'err.plan_tours' : 'err.plan_tours_pl', { n: m[1] }); }],
    [/PLAN_LIMIT_ROOMS:(\d+)/, function (m) { return TS.t('err.plan_rooms', { n: m[1] }); }],
    [/PLAN_NO_CREDITS/, function () { return TS.t('err.credits'); }],
    [/COMPANY_DISABLED/, function () { return TS.t('err.company_off'); }],
    [/NO_COMPANY/, function () { return TS.t('err.nocompany'); }],
    [/duplicate key|already exists/i, function () { return TS.t('err.dup'); }],
    [/row-level security/i, function () { return TS.t('err.rls'); }],
    [/permission denied|JWT|not authenticated/i, function () { return TS.t('err.session'); }]
  ];

  function fail(what, res, body) {
    var detail = '';
    try { detail = JSON.parse(body).message || body; } catch (e) { detail = body; }
    detail = String(detail || '');
    var msg = '';
    for (var i = 0; i < MESSAGES.length; i++) {
      var m = detail.match(MESSAGES[i][0]);
      if (m) { msg = MESSAGES[i][1](m); break; }
    }
    if (!msg) msg = what + ' (' + res.status + ')';
    var err = new Error(msg); err.status = res.status; err.detail = detail; err.localized = true; return err;
  }

  function json(res, what) {
    return res.text().then(function (t) {
      if (!res.ok) throw fail(what, res, t);
      try { return t ? JSON.parse(t) : null; } catch (e) { return null; }
    });
  }

  function rest(path, opts) {
    opts = opts || {};
    return fetch(base() + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers: headers(opts.headers),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      /* a disabled company must stop serving at once, so never read a cached row */
      cache: 'no-store'
    });
  }

  TS.store = {
    configured: function () { return !!(base() && key()); },
    base: base,

    publicUrl: function (path) { return base() + '/storage/v1/object/public/' + bucket() + '/' + path; },

    /* A published tour is read through one function that answers by id only, so
       a visitor holding the link gets that tour and nobody can list the table. */
    getPublishedTour: function (id) {
      var url = base() + '/rest/v1/rpc/get_published_tour';
      var body = JSON.stringify({ p_id: id });
      function attempt(h) { return fetch(url, { method: 'POST', headers: h, body: body }); }
      return attempt(headers({ 'content-type': 'application/json' })).then(function (res) {
        /* a lapsed token must not hide a public tour */
        if (refused(res)) return attempt(pubHeaders({ 'content-type': 'application/json' }));
        return res;
      }).then(function (res) {
        return json(res, TS.t('err.load'));
      }).then(function (rows) { return (rows && rows[0]) || null; });
    },

    /* The bucket is private, so an image URL is turned into a short-lived signed
       URL before anything loads it. If signing is refused the original URL is
       returned, which is what a public bucket needs. */
    signImage: function (url) {
      if (!url) return Promise.resolve(url);
      var m = String(url).match(/\/storage\/v1\/object\/public\/([^\/]+)\/(.+)$/);
      if (!m) return Promise.resolve(url);
      var b = m[1];
      var path = m[2].split('?')[0];
      var id = b + '/' + path;
      var hit = signed[id];
      if (hit && hit.until > Date.now()) return Promise.resolve(hit.url);
      var encoded = path.split('/').map(encodeURIComponent).join('/');
      var signUrl = base() + '/storage/v1/object/sign/' + b + '/' + encoded;
      var signBody = JSON.stringify({ expiresIn: SIGN_SECONDS });
      function attempt(h) { return fetch(signUrl, { method: 'POST', headers: h, body: signBody }); }
      return attempt(headers({ 'content-type': 'application/json' })).then(function (res) {
        /* storage answers a lapsed token with 400 InvalidJWT, not only 401: a
           public tour image is still signed with the publishable key alone */
        if (res.ok) return res;
        return attempt(pubHeaders({ 'content-type': 'application/json' }));
      }).then(function (res) {
        if (!res.ok) return url;
        return res.json().then(function (d) {
          if (!d || !d.signedURL) return url;
          var full = base() + '/storage/v1' + d.signedURL;
          signed[id] = { url: full, until: Date.now() + (SIGN_SECONDS - 120) * 1000 };
          return full;
        });
      }).catch(function () { return url; });
    },

    uploadImage: function (path, blob) {
      return fetch(base() + '/storage/v1/object/' + bucket() + '/' + path, {
        method: 'POST',
        headers: headers({
          'content-type': blob.type || 'image/jpeg',
          'cache-control': 'public, max-age=31536000',
          'x-upsert': 'true'
        }),
        body: blob
      }).then(function (res) {
        if (!res.ok) return res.text().then(function (t) { throw fail(TS.t('err.upload'), res, t); });
        return TS.store.publicUrl(path);
      });
    },

    saveTour: function (tour) {
      var row = {
        id: tour.id,
        title: tour.title,
        data: tour.data,
        updated_at: new Date().toISOString(),
        published: tour.published !== false,
        rooms_count: (tour.data && tour.data.rooms ? tour.data.rooms.length : null)
      };
      if (tour.owner_id) row.owner_id = tour.owner_id;
      if (tour.company_slug) row.company_slug = tour.company_slug;
      return rest(table(), {
        method: 'POST',
        headers: { 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: [row]
      }).then(function (res) { return json(res, TS.t('err.save')).then(function () { return true; }); });
    },

    getTour: function (id) {
      return rest(table() + '?id=eq.' + encodeURIComponent(id) + '&select=id,title,data,company_slug,published,owner_id&limit=1')
        .then(function (res) { return json(res, TS.t('err.load')); })
        .then(function (rows) { return (rows && rows[0]) || null; });
    },

    listMine: function (ownerId) {
      return rest(table() + '?owner_id=eq.' + encodeURIComponent(ownerId) + '&select=id,title,data,company_slug,published,updated_at&order=updated_at.desc')
        .then(function (res) { return json(res, TS.t('err.tours')); });
    },

    setPublished: function (id, on) {
      return rest(table() + '?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', Prefer: 'return=minimal' },
        body: { published: !!on, updated_at: new Date().toISOString() }
      }).then(function (res) { return json(res, TS.t('err.update')); });
    },

    deleteTour: function (id) {
      return rest(table() + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
        .then(function (res) { return json(res, TS.t('err.delete')); });
    },

    duplicateTour: function (tour, companySlug) {
      var copy = {
        id: TS.uid(8),
        title: TS.t('d.copy_title', { title: tour.title || TS.t('d.untitled') }),
        data: tour.data,
        updated_at: new Date().toISOString(),
        published: false,
        rooms_count: (tour.data && tour.data.rooms ? tour.data.rooms.length : null),
        owner_id: (TS.auth.user() || {}).id,
        company_slug: companySlug
      };
      return rest(table(), {
        method: 'POST',
        headers: { 'content-type': 'application/json', Prefer: 'return=representation' },
        body: [copy]
      }).then(function (res) { return json(res, TS.t('err.duplicate')); }).then(function (rows) { return rows && rows[0]; });
    },

    /* ------------------------------------------------------------- company */

    myCompany: function (uid) {
      return rest('companies?id=eq.' + encodeURIComponent(uid) + '&select=id,name,slug,logo_url,plan,tour_credits,status&limit=1')
        .then(function (res) { return json(res, TS.t('err.company_load')); })
        .then(function (rows) { return (rows && rows[0]) || null; });
    },

    /* A plain insert, not an upsert: the upsert form asks PostgREST for table
       level UPDATE on companies, and the role is only granted the columns a
       company owns, so it is refused. If the row is already there, finish the
       setup as an update instead. */
    saveCompany: function (row) {
      return rest('companies', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Prefer: 'return=representation' },
        body: [row]
      }).then(function (res) {
        if (res.status !== 409) return res;
        return rest('companies?id=eq.' + encodeURIComponent(row.id), {
          method: 'PATCH',
          headers: { 'content-type': 'application/json', Prefer: 'return=representation' },
          body: row
        });
      }).then(function (res) { return json(res, TS.t('err.company_save')); }).then(function (rows) { return rows && rows[0]; });
    },

    updateCompany: function (id, patch) {
      return rest('companies?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', Prefer: 'return=representation' },
        body: patch
      }).then(function (res) { return json(res, TS.t('err.company_save')); }).then(function (rows) { return rows && rows[0]; });
    },

    getBrand: function (slug) {
      return rest('company_brand?slug=eq.' + encodeURIComponent(slug) + '&select=slug,name,logo_url&limit=1')
        .then(function (res) { return json(res, TS.t('err.brand')); })
        .then(function (rows) { return (rows && rows[0]) || null; });
    },

    uploadLogo: function (uid, blob) {
      var ext = 'png';
      if (/jpeg|jpg/.test(blob.type)) ext = 'jpg';
      else if (/svg/.test(blob.type)) ext = 'svg';
      else if (/webp/.test(blob.type)) ext = 'webp';
      var path = uid + '/logos/' + Date.now()  + '.' + ext;
      return fetch(base() + '/storage/v1/object/' + bucket() + '/' + path, {
        method: 'POST',
        headers: headers({ 'content-type': blob.type || 'image/png', 'cache-control': 'public, max-age=31536000', 'x-upsert': 'true' }),
        body: blob
      }).then(function (res) {
        if (!res.ok) return res.text().then(function (t) { throw fail(TS.t('err.logo'), res, t); });
        return TS.store.publicUrl(path);
      });
    },

    /* --------------------------------------------------------------- admin */

    rpc: function (name, args) {
      return rest('rpc/' + name, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: args || {}
      }).then(function (res) { return json(res, TS.t('err.admin')); });
    }
  };
})();
