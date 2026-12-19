/* Draft persistence: image blobs in IndexedDB, the tour structure in
   localStorage. Nothing is uploaded until Publish. */
(function () {
  var DB_NAME = 'tourstudio';
  var STORE = 'blobs';
  // Legacy drafts did not record an owner. Never show or adopt them for a
  // different sign-in. Retain the v1 keys untouched for owner-led recovery.
  var KEY = 'ts.draft.v2.';
  function owner() {
    var u = TS.auth && TS.auth.user && TS.auth.user();
    return u && /^[0-9a-f-]{36}$/i.test(u.id || '') ? String(u.id).toLowerCase() : null;
  }
  function storageKey(id) { return id === null ? null : KEY + id; }
  function blobKey(id, entry) { return id === null ? null : KEY + id + ':' + entry; }
  var dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function store(mode) {
    return open().then(function (db) { return db.transaction(STORE, mode).objectStore(STORE); });
  }

  function wrap(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  TS.draft = {
    putBlob: function (id, blob) {
      var key = blobKey(owner(), id);
      return key ? store('readwrite').then(function (s) { return wrap(s.put(blob, key)); }) : Promise.resolve(null);
    },
    getBlob: function (id) {
      var key = blobKey(owner(), id);
      return key ? store('readonly').then(function (s) { return wrap(s.get(key)); }) : Promise.resolve(null);
    },
    delBlob: function (id) {
      var key = blobKey(owner(), id);
      return key ? store('readwrite').then(function (s) { return wrap(s.delete(key)); }) : Promise.resolve(null);
    },
    load: function () {
      var key = storageKey(owner());
      try { return key ? JSON.parse(localStorage.getItem(key) || 'null') : null; } catch (e) { return null; }
    },
    save: function (state) {
      var key = storageKey(owner());
      try { if (key) localStorage.setItem(key, JSON.stringify(state)); } catch (e) {}
    },
    clear: function () {
      var key = storageKey(owner());
      try { if (key) localStorage.removeItem(key); } catch (e) {}
    }
  };
})();
