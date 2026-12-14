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
  function authToken() { return (window.TS && TS.auth && TS.auth.token && TS.auth.token()) || null; }

  function headers(extra) {
    var t = authToken();
    var h = { apikey: key(), Authorization: 'Bearer ' + (t || key()) };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  var MESSAGES = [
    [/PLAN_LIMIT_TOURS:(\d+)/, function (m) { return 'Your plan allows ' + m[1] + ' tour' + (m[1] === '1' ? '' : 's') + '. Delete one, or raise the plan.'; }],
    [/PLAN_LIMIT_ROOMS:(\d+)/, function (m) { return 'Your plan allows ' + m[1] + ' rooms in one tour.'; }],
    [/PLAN_NO_CREDITS/, function () { return 'No tour credits left on this account.'; }],
    [/COMPANY_DISABLED/, function () { return 'This company account is disabled. Contact the operator.'; }],
    [/NO_COMPANY/, function () { return 'Set up your company before publishing.'; }],
    [/duplicate key|already exists/i, function () { return 'That link name is already taken. Pick another one.'; }],
    [/row-level security/i, function () { return 'That tour link belongs to another account. Publish again and you get a fresh one.'; }],
    [/permission denied|JWT|not authenticated/i, function () { return 'You are signed out, or the session expired. Sign in again.'; }]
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
    if (!msg) msg = what + ' (' + res.status + ')' + (detail ? ': ' + detail.slice(0, 160) : '');
    var err = new Error(msg); err.status = res.status; err.detail = detail; return err;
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
        if (!res.ok) return res.text().then(function (t) { throw fail('Could not upload the photo', res, t); });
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
      }).then(function (res) { return json(res, 'Could not save the tour').then(function () { return true; }); });
    },

    getTour: function (id) {
      return rest(table() + '?id=eq.' + encodeURIComponent(id) + '&select=id,title,data,company_slug,published,owner_id&limit=1')
        .then(function (res) { return json(res, 'Could not load the tour'); })
        .then(function (rows) { return (rows && rows[0]) || null; });
    },

    listMine: function (ownerId) {
      return rest(table() + '?owner_id=eq.' + encodeURIComponent(ownerId) + '&select=id,title,data,company_slug,published,updated_at&order=updated_at.desc')
        .then(function (res) { return json(res, 'Could not load your tours'); });
    },

    setPublished: function (id, on) {
      return rest(table() + '?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', Prefer: 'return=minimal' },
        body: { published: !!on, updated_at: new Date().toISOString() }
      }).then(function (res) { return json(res, 'Could not update the tour'); });
    },

    deleteTour: function (id) {
      return rest(table() + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
        .then(function (res) { return json(res, 'Could not delete the tour'); });
    },

    duplicateTour: function (tour, companySlug) {
      var copy = {
        id: TS.uid(8),
        title: (tour.title || 'Tour') + ' copy',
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
      }).then(function (res) { return json(res, 'Could not duplicate the tour'); }).then(function (rows) { return rows && rows[0]; });
    },

    /* ------------------------------------------------------------- company */

    myCompany: function (uid) {
      return rest('companies?id=eq.' + encodeURIComponent(uid) + '&select=id,name,slug,logo_url,plan,tour_credits,status&limit=1')
        .then(function (res) { return json(res, 'Could not load your company'); })
        .then(function (rows) { return (rows && rows[0]) || null; });
    },

    saveCompany: function (row) {
      return rest('companies', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: [row]
      }).then(function (res) { return json(res, 'Could not save your company'); }).then(function (rows) { return rows && rows[0]; });
    },

    updateCompany: function (id, patch) {
      return rest('companies?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', Prefer: 'return=representation' },
        body: patch
      }).then(function (res) { return json(res, 'Could not save your company'); }).then(function (rows) { return rows && rows[0]; });
    },

    getBrand: function (slug) {
      return rest('company_brand?slug=eq.' + encodeURIComponent(slug) + '&select=slug,name,logo_url&limit=1')
        .then(function (res) { return json(res, 'Could not load the company'); })
        .then(function (rows) { return (rows && rows[0]) || null; });
    },

    uploadLogo: function (uid, blob) {
      var ext = 'png';
      if (/jpeg|jpg/.test(blob.type)) ext = 'jpg';
      else if (/svg/.test(blob.type)) ext = 'svg';
      else if (/webp/.test(blob.type)) ext = 'webp';
      var path = 'logos/' + uid + '-' + Date.now() + '.' + ext;
      return fetch(base() + '/storage/v1/object/' + bucket() + '/' + path, {
        method: 'POST',
        headers: headers({ 'content-type': blob.type || 'image/png', 'cache-control': 'public, max-age=31536000', 'x-upsert': 'true' }),
        body: blob
      }).then(function (res) {
        if (!res.ok) return res.text().then(function (t) { throw fail('Could not upload the logo', res, t); });
        return TS.store.publicUrl(path);
      });
    },

    /* --------------------------------------------------------------- admin */

    rpc: function (name, args) {
      return rest('rpc/' + name, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: args || {}
      }).then(function (res) { return json(res, 'Admin request failed'); });
    }
  };
})();
