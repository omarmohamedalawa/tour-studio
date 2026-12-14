/* Draft persistence: image blobs in IndexedDB, the tour structure in
   localStorage. Nothing is uploaded until Publish. */
(function () {
  var DB_NAME = 'tourstudio';
  var STORE = 'blobs';
  var KEY = 'ts.draft.v1';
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
      return store('readwrite').then(function (s) { return wrap(s.put(blob, id)); });
    },
    getBlob: function (id) {
      return store('readonly').then(function (s) { return wrap(s.get(id)); });
    },
    delBlob: function (id) {
      return store('readwrite').then(function (s) { return wrap(s.delete(id)); });
    },
    load: function () {
      try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
    },
    save: function (state) {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    },
    clear: function () {
      try { localStorage.removeItem(KEY); } catch (e) {}
    }
  };
})();
