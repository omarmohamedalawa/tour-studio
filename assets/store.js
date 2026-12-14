/* Storage layer: Supabase Storage (images) + a PostgREST table (tour data).
   Only the public anon key lives in the browser; nothing here is a secret. */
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

  function headers(extra) {
    var h = { apikey: key(), Authorization: 'Bearer ' + key() };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  function fail(what, res, body) {
    var detail = '';
    try { detail = JSON.parse(body).message || body; } catch (e) { detail = body; }
    detail = String(detail || '').slice(0, 240);
    return new Error(what + ' (' + res.status + ')' + (detail ? ': ' + detail : ''));
  }

  TS.store = {
    configured: function () { return !!(base() && key()); },
    base: base,

    publicUrl: function (path) {
      return base() + '/storage/v1/object/public/' + bucket() + '/' + path;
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
        if (!res.ok) return res.text().then(function (t) { throw fail('Could not upload the photo', res, t); });
        return TS.store.publicUrl(path);
      });
    },

    saveTour: function (tour) {
      var row = {
        id: tour.id,
        title: tour.title,
        data: tour.data,
        updated_at: new Date().toISOString()
      };
      return fetch(base() + '/rest/v1/' + table(), {
        method: 'POST',
        headers: headers({
          'content-type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        }),
        body: JSON.stringify([row])
      }).then(function (res) {
        if (!res.ok) return res.text().then(function (t) { throw fail('Could not save the tour', res, t); });
        return true;
      });
    },

    getTour: function (id) {
      var url = base() + '/rest/v1/' + table() + '?id=eq.' + encodeURIComponent(id) + '&select=id,title,data&limit=1';
      return fetch(url, { headers: headers() }).then(function (res) {
        if (!res.ok) return res.text().then(function (t) { throw fail('Could not load the tour', res, t); });
        return res.json().then(function (rows) { return (rows && rows[0]) || null; });
      });
    }
  };
})();
