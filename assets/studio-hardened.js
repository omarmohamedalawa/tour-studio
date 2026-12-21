/* Tour Studio: upload renders, link doorways, publish a link. */
(function () {
  var params = new URLSearchParams(location.search);
  /* A published tour link (?t=...) opens the viewer above and never needs an
     account. Everything below is the studio, the editing surface, and it does. */
  if (params.get('t')) return;

  var studio = TS.$('#studio');

  /* No session, no studio. Sign in first, then come back to where they were
     going: the tour they opened, if the dashboard sent them to one. */
  function toSignIn() {
    var edit = params.get('edit');
    var want = edit ? '?edit=' + encodeURIComponent(edit) : (params.get('new') === '1' ? '?new=1' : '');
    var next = 'index.html' + want + (location.hash || '');
    location.replace('login.html?next=' + encodeURIComponent(next));
  }

  if (!TS.auth.signedIn()) { toSignIn(); return; }

  var state = { id: null, title: '', publishedUrl: '', rooms: [], start: null };
  var saveTimer = null;
  /* the guided first run opens once, on the upload that makes a tour possible */
  var guidedOpened = false;
  /* a #slug in the link he arrived on, opened once the tour has loaded */
  var deepSlug = '';

  /* -------------------------------------------------------------- history */

  /* Every step he can take inside the studio is a history entry of its own, so
     the phone's back gesture walks the studio one step at a time, and only from
     the room list does it leave. The room he is in is the URL's #slug, so a link
     to a room opens that room, and a reload puts him back in it. */

  var nav = { ready: false, applying: false, depth: 0, leaving: false };
  var publishing = false;
  var afterPop = null;

  function sheetOpen() {
    if (!TS.$('#hs-pick').hidden) return 'pick';
    if (!TS.$('#hs-sheet').hidden) return 'details';
    if (!TS.$('#hs-list').hidden) return 'list';
    if (!TS.$('#hs-next').hidden) return 'next';
    return null;
  }

  function modalOpen() {
    if (!TS.$('#start-modal').hidden) return 'start';
    if (!TS.$('#help-modal').hidden) return 'help';
    if (!TS.$('#publish-modal').hidden) return 'publish';
    return null;
  }

  /* the step on screen right now, in the shape the history carries */
  function curState() {
    return {
      i: nav.depth,
      room: ed.room ? ed.room.id : null,
      sheet: sheetOpen(),
      modal: modalOpen(),
      wiz: !!wiz.active,
      seen: Object.keys(wiz.visited)
    };
  }

  function urlFor(st) {
    var base = location.pathname + location.search;
    var room = st && st.room ? roomById(st.room) : null;
    return room ? base + '#' + room.slug : base;
  }

  function pushStep(st) {
    if (!nav.ready) return;
    st.i = nav.depth + 1;
    nav.depth = st.i;
    try { history.pushState(st, '', urlFor(st)); } catch (e) {}
  }

  function replaceStep(st) {
    if (!nav.ready) return;
    st.i = nav.depth;
    try { history.replaceState(st, '', urlFor(st)); } catch (e) {}
  }

  /* one step back, exactly as the phone's own gesture does it */
  function back() {
    if (!nav.ready) return;
    history.back();
  }

  /* all the way back to the room list, however deep he is, then maybe run
     something once it is on screen */
  function goList(then) {
    if (!nav.ready) { if (then) then(); return; }
    if (nav.leaving) return;
    var steps = nav.depth;
    if (steps <= 0) {
      applyState({ room: null });
      replaceStep(curState());
      if (then) then();
      return;
    }
    nav.leaving = true;
    afterPop = then || null;
    history.go(-steps);
    /* if the browser never answers, put the list up anyway rather than leave
       him stuck in a room with a dead button */
    setTimeout(function () {
      if (!ed.room) return;
      nav.leaving = false;
      var later = afterPop;
      afterPop = null;
      applyState({ room: null });
      replaceStep(curState());
      if (later) later();
    }, 900);
  }

  /* -------------------------------------------------- what a back must keep */

  /* Leaving a step must not throw away what he just typed. A room name typed
     into the field is kept, not dropped. A label typed onto a doorway that does
     not exist yet is his to keep or throw away, so he is asked. */
  function leaveOk() {
    if (publishing) {
      TS.toast(TS.t('t.publishing_wait'));
      return false;
    }
    var el = nameField();
    if (el && ed.room && el.value.trim() && el.value.trim() !== ed.room.name) commitName();
    if (!TS.$('#hs-sheet').hidden && ed.pending && !ed.editing) {
      var typed = TS.$('#hs-label').value.trim();
      var target = roomById(TS.$('#hs-target').value);
      var auto = target ? target.name : '';
      if (typed && typed !== auto && !window.confirm(TS.t('t.label_discard'))) return false;
    }
    return true;
  }

  /* put the studio on the step a history entry describes, without touching
     history itself */
  function applyState(st) {
    st = st || { room: null };
    nav.applying = true;
    try {
      wiz.active = !!st.wiz;
      wiz.visited = {};
      (st.seen || []).forEach(function (id) { wiz.visited[id] = true; });

      var room = st.room ? roomById(st.room) : null;
      if (room) {
        if (ed.room !== room) showRoom(room, { restore: true });
        else refreshEditorHeader();
      } else if (ed.room) {
        closeEditorQuiet();
      }

      TS.$('#hs-sheet').hidden = true;
      TS.$('#hs-list').hidden = true;
      TS.$('#hs-pick').hidden = true;
      TS.$('#hs-next').hidden = true;
      if (!st.sheet) {
        ed.pending = null;
        ed.editing = null;
        renderMarkers();
      } else if (st.sheet === 'pick') {
        openPickSheet(ed.pending);
      } else if (st.sheet === 'details') {
        openHotspotSheet(ed.editing, ed.pending);
      } else if (st.sheet === 'list') {
        renderHotspotList();
        TS.$('#hs-list').hidden = false;
      } else if (st.sheet === 'next') {
        TS.$('#hs-next').hidden = false;
        renderMarkers();
      }

      TS.$('#start-modal').hidden = st.modal !== 'start';
      TS.$('#help-modal').hidden = st.modal !== 'help';
      TS.$('#publish-modal').hidden = st.modal !== 'publish';
      if (st.modal === 'start') fillStartPicker();
    } finally {
      nav.applying = false;
    }
  }

  function onPop(e) {
    if (!nav.ready) return;
    var next = e.state || { room: null };
    nav.depth = typeof next.i === 'number' ? next.i : 0;
    nav.leaving = false;
    if (!nav.applying && !leaveOk()) {
      /* he said keep it: put the step back under him */
      var keep = curState();
      keep.i = nav.depth + 1;
      nav.depth = keep.i;
      try { history.pushState(keep, '', urlFor(keep)); } catch (err) {}
      return;
    }
    applyState(next);
    var then = afterPop;
    afterPop = null;
    if (then) then();
  }

  function startHistory() {
    nav.ready = true;
    nav.depth = 0;
    try { history.replaceState({ i: 0, room: null }, '', location.pathname + location.search); } catch (e) {}
  }

  /* ---------------------------------------------------------------- draft */

  function persistNow() {
    TS.draft.save({
      id: state.id,
      title: state.title,
      publishedUrl: state.publishedUrl,
      start: state.start,
      rooms: state.rooms.map(function (r) {
        return { id: r.id, name: r.name, slug: r.slug, view: r.view || 0, w: r.w, h: r.h, hotspots: r.hotspots };
      })
    });
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 300);
  }

  /* ------------------------------------------------------- which tour */

  /* A tour the account already has is named above the name field, so the studio
     always says which tour it has open, and a tour with no name yet says
     nothing at all rather than borrowing one. */
  function setEditing(tour) {
    var note = TS.$('#editing-note');
    if (!note) return;
    var title = TS.$('#editing-title');
    if (title) title.textContent = tour ? (tour.title || TS.t('d.untitled')) : '';
    note.hidden = !tour;
  }

  function roomById(id) {
    for (var i = 0; i < state.rooms.length; i++) if (state.rooms[i].id === id) return state.rooms[i];
    return null;
  }

  /* ---------------------------------------------------------- image intake */

  function loadBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file).catch(function () { return loadViaImg(file); });
    }
    return loadViaImg(file);
  }

  function loadViaImg(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        resolve({ width: im.naturalWidth, height: im.naturalHeight, _img: im, close: function () { URL.revokeObjectURL(url); } });
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
      im.src = url;
    });
  }

  function imageError(key, vars) { return Object.assign(new Error(TS.t(key, vars)), { localized: true }); }

  function prepareImage(file) {
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp)$/i.test(file.name || '')) {
      return Promise.reject(imageError('e.not_image'));
    }
    return loadBitmap(file).then(function (bmp) {
      var ratio = bmp.width / bmp.height;
      if (Math.abs(ratio - 2) > 0.1) {
        throw imageError('e.ratio', { w: bmp.width, h: bmp.height, r: ratio.toFixed(2) });
      }
      if (bmp.width < 1000) {
        throw imageError('e.small', { w: bmp.width });
      }
      var w = Math.min(bmp.width, 4096);
      var h = Math.round(w / 2);
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) return reject(imageError('e.process'));
          resolve({ blob: blob, w: w, h: h });
        }, 'image/jpeg', 0.86);
      });
    });
  }

  /* A file name is a file name, not a room. A phone camera writes
     "1000541019 2" and "IMG_20241214_103045"; neither says anything to the
     client walking the flat. Take the words out of it, and when there are none
     left, name the room by its place in the list. */
  var FILE_PREFIX = /^(?:img|image|dsc|dscf|dscn|pxl|mvimg|pano|photo|screenshot|screen ?shot|render|renders|untitled|whatsapp image|scan|export)[\s_-]*/i;

  function fileWords(filename) {
    var base = String(filename || '').replace(/\.[^.]+$/, '');
    /* the suffix a second download or a duplicate export adds */
    base = base.replace(/\s*\(\d+\)\s*$/, ' ').replace(/\s*[-–]?\s*copy\s*$/i, ' ');
    base = base.replace(/[_\-]+/g, ' ');
    var before;
    do { before = base; base = base.replace(FILE_PREFIX, ''); } while (base !== before);
    /* dates, clock times and long photo ids: numbers that name a file, not a room */
    base = base.replace(/\b\d{4}[-_.]?\d{2}[-_.]?\d{2}\b/g, ' ')
               .replace(/\b\d{1,2}[.:]\d{2}(?:[.:]\d{2})?\b/g, ' ')
               .replace(/\b\d{4,}\b/g, ' ')
               .replace(/\bat\b/gi, ' ');
    return base.replace(/\s+/g, ' ').trim();
  }

  function hasWords(s) { return /[A-Za-z\u0600-\u06FF]/.test(String(s || '')); }

  function nameTaken(name, except) {
    var low = String(name).toLowerCase();
    return state.rooms.some(function (r) { return r !== except && String(r.name).toLowerCase() === low; });
  }

  /* "Room 2" is the honest name for a photo whose file name was only a number:
     it counts the way the list counts, in both languages. */
  function numberedRoomName(except) {
    var n = 1, name;
    do { name = TS.t('st.room_word') + ' ' + n; n++; } while (nameTaken(name, except));
    return name;
  }

  function roomNameFromFile(filename) {
    var words = fileWords(filename);
    if (!hasWords(words)) return numberedRoomName(null);
    var base = TS.titleCase(words);
    var name = base, n = 2;
    while (nameTaken(name, null)) { name = base + ' ' + n; n++; }
    return name;
  }

  /* Rooms saved before the names were read for words still carry the file name.
     A name that says something is left exactly as it is; a file artifact is
     renamed, and any doorway label that mirrored it follows. */
  var IMAGE_EXT = /\.(?:jpe?g|png|webp|avif|heic)$/i;

  function tidyRoomNames(rooms) {
    var renamed = {};
    rooms.forEach(function (room) {
      var raw = String(room.name || '');
      /* a name still carrying the file's extension is a file name, not a room */
      var bare = raw.replace(IMAGE_EXT, '').trim();
      var next = null;
      if (/\d{6,}/.test(bare) || FILE_PREFIX.test(bare)) {
        var words = fileWords(bare);
        next = hasWords(words) ? TS.titleCase(words) : numberedRoomName(room);
      } else if (bare && bare !== raw) {
        next = bare;
      }
      if (!next || next === raw) return;
      renamed[raw] = next;
      room.name = next;
    });
    rooms.forEach(function (room) {
      (room.hotspots || []).forEach(function (h) {
        if (h.label && renamed[h.label]) h.label = renamed[h.label];
      });
    });
    return Object.keys(renamed).length > 0;
  }

  /* A photo that will not load says so: a signed link that fails leaves an
     empty black tile otherwise, which reads as a broken screen. */
  function roomThumb(cls, room) {
    var box = TS.el('div', { class: cls });
    if (!room.url) { box.classList.add('is-empty'); return box; }
    var im = document.createElement('img');
    im.alt = '';
    im.decoding = 'async';
    im.addEventListener('error', function () {
      box.classList.add('is-empty');
      if (im.parentNode) im.parentNode.removeChild(im);
    });
    if (TS.store && TS.store.signImage) {
      TS.store.signImage(room.url).then(function (src) { im.src = src; }, function () { im.src = room.url; });
    } else {
      im.src = room.url;
    }
    box.appendChild(im);
    return box;
  }

  function uniqueSlug(name, self) {
    var s = TS.slugify(name, 'room');
    var out = s, n = 2;
    while (state.rooms.some(function (r) { return r !== self && r.slug === out; })) { out = s + '-' + n; n++; }
    return out;
  }

  /* ------------------------------------------------------------- upload UI */

  var logEl = TS.$('#upload-log');

  function logReset() {
    logEl.innerHTML = '';
    logEl.hidden = true;
  }

  function logAdd(name, message, kind) {
    logEl.hidden = false;
    var item = TS.el('div', { class: 'log-item ' + (kind || '') });
    item.appendChild(TS.el('b', { text: name }));
    item.appendChild(document.createTextNode(' — ' + message));
    logEl.appendChild(item);
  }

  function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    logReset();
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return prepareImage(file).then(function (prep) {
          var name = roomNameFromFile(file.name);
          var room = {
            id: 'r' + TS.uid(6),
            name: name,
            /* named after the file, so the name field is worth opening on */
            auto: true,
            slug: uniqueSlug(name),
            view: 0,
            w: prep.w,
            h: prep.h,
            hotspots: [],
            blob: prep.blob,
            url: URL.createObjectURL(prep.blob)
          };
          state.rooms.push(room);
          logAdd(file.name, TS.t('st.uploaded', { name: name }), 'good');
          renderRooms();
          return TS.draft.putBlob(room.id, prep.blob).catch(function () {});
        }).catch(function (err) {
          logAdd(file.name, TS.userError(err, 'e.process'), 'bad');
        });
      });
    });
    chain.then(function () {
      persist();
      updatePublishState();
      openGuidedOnce();
    });
  }

  /* ------------------------------------------------ guided first run */

  function anyHotspots() {
    return state.rooms.some(function (r) { return r.hotspots.length > 0; });
  }

  /* The photos are in, so the next thing on screen is the tour itself: the
     first room, its name ready to type over, its doorways one tap away. */
  function openGuidedOnce() {
    if (guidedOpened) return;
    if (ed.room) return;
    if (state.rooms.length < 2) return;
    if (anyHotspots()) return;
    if (state.publishedUrl) return;
    guidedOpened = true;
    beginWizard(state.rooms[0].id);
    TS.toast(TS.t('t.guided'));
  }

  /* one place that renames a room: the list field and the editor field both
     come through here, so a doorway label that mirrored the name follows */
  function renameRoom(room, next) {
    var prev = room.name;
    room.name = next;
    room.slug = uniqueSlug(next, room);
    state.rooms.forEach(function (r) {
      r.hotspots.forEach(function (h) {
        if (h.to !== room.id) return;
        var bare = String(h.label || '').replace(/^\d+\s+/, '').trim();
        if (!h.label || h.label === prev || bare === prev) h.label = next;
      });
    });
  }

  /* ------------------------------------------------------------- room list */

  function renderRooms() {
    var list = TS.$('#room-list');
    list.innerHTML = '';
    var head = TS.$('#rooms-head');
    head.hidden = state.rooms.length === 0;
    TS.$('#rooms-empty').hidden = state.rooms.length > 0;
    TS.$('#room-count').textContent = String(state.rooms.length);

    state.rooms.forEach(function (room) {
      var thumb = roomThumb('room-thumb', room);

      var nameInput = TS.el('input', { class: 'room-name', type: 'text', value: room.name, 'aria-label': TS.t('st.room_name') });
      nameInput.addEventListener('click', function (e) { e.stopPropagation(); });
      nameInput.setAttribute('enterkeyhint', 'done');
      nameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); }
      });
      nameInput.addEventListener('change', function () {
        var next = nameInput.value.trim() || TS.t('st.room_word');
        if (next !== room.name) {
          renameRoom(room, next);
          room.auto = false;
        }
        renderRooms();
        persist();
        updatePublishState();
      });

      var count = room.hotspots.length;
      var sub = TS.el('div', {
        class: 'room-sub' + (count ? ' done' : ''),
        text: count ? (count === 1 ? TS.t('st.doorways_one', { n: count }) : TS.t('st.doorways_many', { n: count })) : TS.t('st.no_doorways')
      });

      var meta = TS.el('div', { class: 'room-meta' }, [nameInput, sub]);

      var openBtn = TS.el('button', {
        class: 'btn gold sm', type: 'button', 'aria-label': TS.t('c.open'),
        html: '<svg class="act-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 19.6l4.3-1 9.3-9.3a2.2 2.2 0 0 0-3.1-3.1L5.6 15.5z"/><path d="M13.6 7.1l3.3 3.3"/></svg>'
      });
      openBtn.appendChild(TS.el('span', { class: 'lbl', text: TS.t('c.open') }));
      openBtn.addEventListener('click', function (e) { e.stopPropagation(); openEditor(room); });

      var delBtn = TS.el('button', { class: 'icon-btn danger', type: 'button', text: '✕', 'aria-label': TS.t('st.delete_room', { room: room.name }) });
      delBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!window.confirm(TS.t('t.confirm_room', { room: room.name }))) return;
        removeRoom(room);
      });

      var card = TS.el('li', { class: 'room-card', 'data-room': room.id }, [
        thumb, meta, TS.el('div', { class: 'room-actions' }, [openBtn, delBtn])
      ]);
      card.addEventListener('click', function () { openEditor(room); });
      list.appendChild(card);
    });
  }

  function removeRoom(room) {
    state.rooms = state.rooms.filter(function (r) { return r.id !== room.id; });
    if (state.start === room.id) state.start = null;
    // drop doorways that pointed at it
    state.rooms.forEach(function (r) {
      r.hotspots = r.hotspots.filter(function (h) { return h.to !== room.id; });
    });
    if (room.url) URL.revokeObjectURL(room.url);
    TS.draft.delBlob(room.id).catch(function () {});
    renderRooms();
    persist();
    updatePublishState();
  }

  function updatePublishState() {
    var btn = TS.$('#btn-publish');
    var linkBtn = TS.$('#btn-link');
    var hint = TS.$('#publish-hint');
    var n = state.rooms.length;
    var linked = state.rooms.filter(function (r) { return r.hotspots.length > 0; }).length;
    var needsLinking = n >= 2 && linked < n;

    linkBtn.hidden = n < 2;
    linkBtn.textContent = linked ? TS.t('st.keep_linking') : TS.t('st.link');
    linkBtn.className = 'btn wide ' + (needsLinking ? 'gold' : 'ghost');

    btn.disabled = n === 0;
    btn.className = 'btn wide ' + (n && !needsLinking ? 'gold' : 'ghost');

    if (!n) {
      hint.textContent = TS.t('st.hint_noroom');
    } else if (state.publishedUrl) {
      hint.textContent = TS.t('st.hint_published');
    } else if (needsLinking) {
      hint.textContent = TS.t('st.hint_linked', { linked: linked, n: n });
    } else {
      /* one room is a room, two are a pair, three and up are rooms: the line
         counts the way the language counts, in both languages */
      var key = n === 1 ? 'st.hint_ready_one' : (n === 2 ? 'st.hint_ready_two' : 'st.hint_ready_many');
      hint.textContent = TS.t(key, { n: n });
    }
  }

  /* ----------------------------------------------------------- link wizard */

  var wiz = { active: false, startId: null, visited: {} };

  /* The same picker does two jobs: it starts the linking wizard, and it asks
     which room the visitor lands in before the tour is published. */
  var pick = { mode: 'link', then: null, chosen: null };

  function markStartChoice(list, chosenId) {
    [].forEach.call(list.children, function (c) {
      var on = c.getAttribute('data-room') === chosenId;
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      c.style.borderColor = on ? 'var(--gold)' : '';
      c.style.boxShadow = on ? '0 0 0 2px rgba(201, 162, 39, 0.35)' : '';
    });
  }

  function fillStartPicker() {
    var list = TS.$('#start-rooms');
    list.innerHTML = '';
    if (!pick.chosen) pick.chosen = (state.start && roomById(state.start)) ? state.start : (state.rooms[0] && state.rooms[0].id) || null;
    state.rooms.forEach(function (room) {
      var thumb = roomThumb('start-thumb', room);
      var b = TS.el('button', { class: 'start-room', type: 'button', 'data-room': room.id, 'aria-pressed': 'false' }, [
        thumb,
        TS.el('span', { class: 'start-name', text: room.name })
      ]);
      b.addEventListener('click', function () {
        if (pick.mode === 'confirm') {
          pick.chosen = room.id;
          markStartChoice(list, room.id);
          TS.$('#start-go').disabled = false;
          return;
        }
        state.start = room.id;
        TS.$('#start-modal').hidden = true;
        beginWizard(room.id, true);
      });
      list.appendChild(b);
    });
    markStartChoice(list, pick.mode === 'confirm' ? pick.chosen : null);
  }

  function openStartPicker(mode, then) {
    if (mode === 'confirm') {
      /* one room is its own start; nothing to ask */
      if (state.rooms.length < 2) {
        state.start = state.rooms[0] ? state.rooms[0].id : null;
        if (then) then();
        return;
      }
      pick.mode = 'confirm';
      pick.then = then || null;
      pick.chosen = (state.start && roomById(state.start)) ? state.start : state.rooms[0].id;
      fillStartPicker();
      TS.$('#start-go').hidden = false;
      TS.$('#start-go').disabled = !pick.chosen;
      TS.$('#start-modal').hidden = false;
      pushStep(curState());
      return;
    }
    if (state.rooms.length < 2) {
      TS.toast(TS.t('t.add_two'));
      return;
    }
    pick.mode = 'link';
    pick.then = null;
    pick.chosen = (state.start && roomById(state.start)) ? state.start : null;
    fillStartPicker();
    TS.$('#start-go').hidden = true;
    TS.$('#start-modal').hidden = false;
    pushStep(curState());
  }

  /* Publishing asks for the landing room when it is still unknown, so every
     published tour records one. */
  function confirmStartThen(then) {
    if (state.start && roomById(state.start)) { then(); return; }
    openStartPicker('confirm', then);
  }

  function beginWizard(startId, replace) {
    wiz.active = true;
    wiz.startId = startId;
    wiz.visited = {};
    wiz.visited[startId] = true;
    var room = roomById(startId);
    if (!room) return;
    openEditor(room, { wizard: true, replace: !!replace });
  }

  function nextRoomId() {
    if (ed.room) {
      for (var i = 0; i < ed.room.hotspots.length; i++) {
        var t = ed.room.hotspots[i].to;
        if (t && roomById(t) && !wiz.visited[t]) return t;
      }
    }
    return firstUnvisitedId();
  }

  function firstUnvisitedId() {
    for (var i = 0; i < state.rooms.length; i++) {
      if (!wiz.visited[state.rooms[i].id]) return state.rooms[i].id;
    }
    return null;
  }

  function showNextSheet(targetId) {
    var target = roomById(targetId);
    var room = ed.room;
    TS.$('#hs-sheet').hidden = true;
    TS.$('#hs-list').hidden = true;
    TS.$('#hs-next-title').textContent = TS.t('nx.saved_to', { room: target ? target.name : TS.t('nx.that_room') });

    var nextId = nextRoomId();
    var next = nextId ? roomById(nextId) : null;
    TS.$('#hs-next-text').textContent = next
      ? TS.t('nx.ask', { room: room ? room.name : TS.t('nx.that_room'), next: next.name })
      : TS.t('nx.done');
    TS.$('#hs-next-room').hidden = !next;
    TS.$('#hs-next-skip').hidden = !next;
    TS.$('#hs-next-finish').hidden = !!next;
    TS.$('#hs-next').hidden = false;
    renderMarkers();
  }

  function wizardGoToRoom(roomId) {
    if (!roomId) { wizardFinish(); return; }
    wiz.visited[roomId] = true;
    var room = roomById(roomId);
    if (!room) { wizardFinish(); return; }
    TS.$('#hs-next').hidden = true;
    /* the next room takes the place of the sheet that sent him there, so back
       from it is the room he came from, not the sheet again */
    openEditor(room, { wizard: true, replace: true });
  }

  function wizardFinish() {
    TS.$('#hs-next').hidden = true;
    goList(function () { publish(); });
  }

  /* ---------------------------------------------------------------- editor */

  var ed = { room: null, scene: null, ready: false, pending: null, editing: null, down: null };

  /* the DOM side of being in a room */
  function showRoom(room, opts) {
    opts = opts || {};
    ed.room = room;
    ed.pending = null;
    ed.editing = null;
    TS.$('#editor').hidden = false;
    refreshEditorHeader();
    closeSheets();
    /* focus while the tap that opened this room is still fresh, so a phone
       opens its keyboard; the scene's own callback below covers the rest */
    if (room.auto && !opts.restore) focusName(true);
    TS.$('#editor-hint').textContent = wiz.active
      ? TS.t('ed.hint_wizard')
      : (room.hotspots.length ? TS.t('ed.hint_more') : TS.t('ed.hint'));
    ensureEditorScene().then(function () {
      var cam = TS.$('#ed-cam');
      if (cam) cam.setAttribute('rotation', '0 0 0');
      var sky = TS.$('#ed-sky');
      sky.setAttribute('rotation', '0 ' + (room.view || 0) + ' 0');
      /* the bucket is private: sign the render before the scene loads it */
      loadRoomImage(sky, room);
      renderMarkers();
      /* a room still carrying its file name opens with the name ready to type
         over: focus and select, so one keystroke replaces it */
      if (room.auto && !opts.restore) focusName(true);
    }).catch(function (err) {
      TS.toast(TS.t('t.viewer_failed'));
      TS.$('#editor').hidden = true;
    });
  }

  /* A room image can fail three ways: the URL never resolves (no signed link,
     a dead blob from a cleared draft), the browser refuses the request, or the
     texture never reaches the material. All three used to end as a black scene
     with no explanation, which reads as "the studio is broken". Now the room
     either renders or says what happened and offers a retry. */
  function hideRoomImageError() {
    var box = TS.$('#ed-img-error');
    if (box) box.hidden = true;
  }

  function roomImageError(detail, retry) {
    var host = TS.$('#editor');
    if (!host) return;
    var box = TS.$('#ed-img-error');
    if (!box) {
      box = TS.el('div', { id: 'ed-img-error', class: 'editor-img-error' });
      host.appendChild(box);
    }
    box.innerHTML = '';
    box.appendChild(TS.el('p', { text: TS.t('ed.img_failed') }));
    if (detail) box.appendChild(TS.el('p', { class: 'editor-img-detail', text: String(detail) }));
    var btn = TS.el('button', { class: 'btn gold sm', type: 'button', text: TS.t('ed.img_retry') });
    btn.addEventListener('click', function () { box.hidden = true; retry(); });
    box.appendChild(btn);
    box.hidden = false;
  }

  function loadRoomImage(sky, room) {
    if (!sky || !room) return;
    hideRoomImageError();
    sky.addEventListener('tex-error', onTexError);
    function onTexError() {
      roomImageError('', function () { loadRoomImage(sky, room); });
    }
    function retrySign() {
      roomImageError(TS.t('ed.img_retry_hint'), function () { loadRoomImage(sky, room); });
    }
    if (!room.url) return retrySign();
    var pending;
    try { pending = TS.store.signImage(room.url); } catch (e) { return retrySign(); }
    Promise.resolve(pending).then(function (src) {
      if (!src) return retrySign();
      sky.setAttribute('tex-src', src);
    }).catch(function () { retrySign(); });
  }

  function refreshEditorHeader() {
    if (!ed.room) return;
    TS.$('#editor-room-name').textContent = ed.room.name;
    syncNameField();
    var n = ed.room.hotspots.length;
    var sub = TS.t(n === 1 ? 'st.doorways_one' : 'st.doorways_many', { n: n });
    if (wiz.active) {
      var seen = Object.keys(wiz.visited).length;
      sub = TS.t('ed.room_of', { i: seen, n: state.rooms.length }) + ' · ' + sub;
    }
    TS.$('#editor-room-sub').textContent = sub;
    TS.$('#doorway-count').textContent = String(n);
  }

  function ensureEditorScene() {
    if (ed.ready) return Promise.resolve();
    return TS.loadAframe().then(function () {
      if (ed.ready) return;
      var wrap = TS.$('#editor-scene');
      wrap.innerHTML = [
        '<a-scene id="ed-scene" embedded vr-mode-ui="enabled: false" loading-screen="enabled: false"',
        '  renderer="antialias: true; colorManagement: true" background="color: #000">',
        '  <a-sky id="ed-sky" rotation="0 0 0"></a-sky>',
        '  <a-camera id="ed-cam" position="0 1.6 0" fov="76" look-controls="pointerLockEnabled: false" wasd-controls="enabled: false"></a-camera>',
        '</a-scene>'
      ].join('');
      var scene = TS.$('#ed-scene');
      return new Promise(function (resolve) {
        if (scene.hasLoaded) return resolve();
        scene.addEventListener('loaded', function () { resolve(); });
      }).then(function () {
        ed.scene = scene;
        var canvas = scene.canvas;
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerup', onPointerUp);
        scene.addEventListener('tick', onTick);
        ed.ready = true;
      });
    });
  }

  /* ------------------------------------------------------- the name field */

  function nameField() { return TS.$('#editor-name-input'); }

  function syncNameField() {
    var el = nameField();
    if (!el) return;
    if (document.activeElement !== el && ed.room) el.value = ed.room.name;
  }

  function focusName(selectAll) {
    var el = nameField();
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
      if (selectAll) el.select();
    } catch (e) {}
  }

  function commitName() {
    var el = nameField();
    if (!el || !ed.room) return;
    var next = el.value.trim() || TS.t('st.room_word');
    if (next !== ed.room.name) {
      renameRoom(ed.room, next);
      ed.room.auto = false;
      persist();
      renderRooms();
      updatePublishState();
    }
    el.value = ed.room.name;
    TS.$('#editor-room-name').textContent = ed.room.name;
  }

  /* the room list is the top of the studio: from anywhere inside it, this walks
     all the way back there */
  function closeEditor() { goList(); }

  /* leaving a room on screen, without touching history */
  function closeEditorQuiet() {
    TS.$('#editor').hidden = true;
    TS.$('#hs-next').hidden = true;
    wiz.active = false;
    closeSheets();
    ed.room = null;
    renderRooms();
    updatePublishState();
  }

  /* going into a room is a step, so the back gesture returns to where he came
     from instead of out of the studio */
  function openEditor(room, opts) {
    opts = opts || {};
    wiz.active = !!opts.wizard;
    showRoom(room);
    if (opts.replace) replaceStep(curState());
    else pushStep(curState());
  }

  function closeSheets() {
    TS.$('#hs-sheet').hidden = true;
    TS.$('#hs-list').hidden = true;
    TS.$('#hs-pick').hidden = true;
    ed.pending = null;
    ed.editing = null;
    renderMarkers();
  }

  function onPointerDown(e) {
    ed.down = { x: e.clientX, y: e.clientY, t: Date.now() };
  }

  function onPointerUp(e) {
    var down = ed.down;
    ed.down = null;
    if (!down || !ed.room) return;
    var moved = Math.sqrt(Math.pow(e.clientX - down.x, 2) + Math.pow(e.clientY - down.y, 2));
    if (moved > 12 || Date.now() - down.t > 700) return; // that was a look-around drag
    if (!TS.$('#hs-sheet').hidden || !TS.$('#hs-list').hidden || !TS.$('#hs-pick').hidden) return;
    var hit = pointToYawPitch(e.clientX, e.clientY);
    if (!hit) return;
    openPickSheet(hit);
    pushStep(curState());
  }

  function pointToYawPitch(clientX, clientY) {
    var cam = TS.$('#ed-cam');
    if (!cam || !cam.components || !cam.components.camera || !ed.scene) return null;
    var canvas = ed.scene.canvas;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    var ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    var fov = cam.getAttribute('fov') || 76;
    var tanV = Math.tan(TS.rad(fov) / 2);
    var THREE = AFRAME.THREE;
    var v = new THREE.Vector3(ndcX * tanV * (rect.width / rect.height), ndcY * tanV, -1).normalize();
    v.applyQuaternion(cam.object3D.getWorldQuaternion(new THREE.Quaternion()));
    var worldYaw = TS.deg(Math.atan2(v.x, -v.z));
    var pitch = TS.deg(Math.asin(Math.max(-1, Math.min(1, v.y))));
    return {
      yaw: TS.wrapDeg(worldYaw + (ed.room.view || 0)),
      pitch: Math.round(pitch * 10) / 10
    };
  }

  function openHotspotSheet(existing, hit) {
    var room = ed.room;
    if (!room) return;
    if (!existing && !hit) return;
    if (!existing && state.rooms.length < 2) {
      TS.toast(TS.t('t.add_another'));
      return;
    }
    ed.editing = existing || null;
    ed.pending = hit || null;

    var sel = TS.$('#hs-target');
    sel.innerHTML = '';
    var others = state.rooms.filter(function (r) { return r.id !== room.id; });
    if (wiz.active) {
      others.sort(function (a, b) {
        var av = wiz.visited[a.id] ? 1 : 0;
        var bv = wiz.visited[b.id] ? 1 : 0;
        return av - bv;
      });
    }
    others.forEach(function (r) {
      var o = document.createElement('option');
      o.value = r.id;
      o.textContent = r.name;
      sel.appendChild(o);
    });

    var targetId = existing ? existing.to : sel.options[0].value;
    sel.value = targetId;
    var targetRoom = roomById(targetId);
    TS.$('#hs-label').value = existing ? existing.label : (targetRoom ? targetRoom.name : '');
    TS.$('#hs-title').textContent = existing ? TS.t('hs.edit') : TS.t('hs.link');
    TS.$('#hs-save').textContent = existing ? TS.t('hs.save') : TS.t('hs.add');
    TS.$('#hs-delete').hidden = !existing;
    TS.$('#hs-coords').textContent = existing
      ? TS.t('hs.coords_edit', { yaw: Math.round(existing.yaw), pitch: Math.round(existing.pitch) })
      : TS.t('hs.coords_new', { yaw: Math.round(hit.yaw), pitch: Math.round(hit.pitch) });

    TS.$('#hs-list').hidden = true;
    TS.$('#hs-sheet').hidden = false;
    renderMarkers();
  }

  /* ------------------------------------------- one tap: where does it lead */

  /* Tapping a doorway in the photo asks one question, with the answers as
     buttons: which room is behind it. Picking one saves the doorway with the
     room's own name on the marker, which is right almost every time. The full
     sheet (label, delete, coordinates) is one tap further, for the rest. */
  function openPickSheet(hit) {
    var room = ed.room;
    if (!room) return;
    if (!hit) hit = ed.pending;
    if (!hit) return;
    if (state.rooms.length < 2) {
      TS.toast(TS.t('t.add_another'));
      return;
    }
    ed.editing = null;
    ed.pending = hit;

    var host = TS.$('#hs-pick-rooms');
    host.innerHTML = '';
    var others = state.rooms.filter(function (r) { return r.id !== room.id; });
    if (wiz.active) {
      others.sort(function (a, b) {
        var av = wiz.visited[a.id] ? 1 : 0;
        var bv = wiz.visited[b.id] ? 1 : 0;
        return av - bv;
      });
    }
    others.forEach(function (r) {
      var thumb = TS.el('span', { class: 'start-thumb' });
      if (r.url) TS.thumb(thumb, r.url);
      var b = TS.el('button', { class: 'start-room', type: 'button' }, [
        thumb,
        TS.el('span', { class: 'start-name', text: r.name })
      ]);
      b.addEventListener('click', function () { addDoorwayTo(r.id); });
      host.appendChild(b);
    });

    TS.$('#hs-pick-coords').textContent = TS.t('hs.coords_new', {
      yaw: Math.round(hit.yaw),
      pitch: Math.round(hit.pitch)
    });
    TS.$('#hs-sheet').hidden = true;
    TS.$('#hs-list').hidden = true;
    TS.$('#hs-pick').hidden = false;
    renderMarkers();
  }

  function addDoorwayTo(toId) {
    var room = ed.room;
    if (!room || !ed.pending) return;
    var target = roomById(toId);
    room.hotspots.push({
      id: 'h' + TS.uid(6),
      yaw: Math.round(ed.pending.yaw * 10) / 10,
      pitch: Math.round(ed.pending.pitch * 10) / 10,
      to: toId,
      label: target ? target.name : TS.t('hs.fallback')
    });
    ed.pending = null;
    ed.editing = null;
    TS.$('#hs-pick').hidden = true;
    refreshEditorHeader();
    renderRooms();
    persist();
    updatePublishState();

    if (wiz.active) {
      renderMarkers();
      showNextSheet(toId);
      replaceStep(curState());
    } else {
      closeSheets();
      TS.toast(TS.t('t.doorway_saved'));
      back();
    }
  }

  function saveHotspot() {
    var room = ed.room;
    if (!room) return;
    var to = TS.$('#hs-target').value;
    var targetRoom = roomById(to);
    var label = TS.$('#hs-label').value.trim() || (targetRoom ? targetRoom.name : TS.t('hs.fallback'));
    var wasEditing = !!ed.editing;

    if (wasEditing) {
      ed.editing.to = to;
      ed.editing.label = label;
    } else if (ed.pending) {
      room.hotspots.push({
        id: 'h' + TS.uid(6),
        yaw: Math.round(ed.pending.yaw * 10) / 10,
        pitch: Math.round(ed.pending.pitch * 10) / 10,
        to: to,
        label: label
      });
    }

    ed.pending = null;
    ed.editing = null;
    TS.$('#hs-sheet').hidden = true;
    refreshEditorHeader();
    renderRooms();
    persist();
    updatePublishState();

    if (wiz.active && !wasEditing) {
      renderMarkers();
      showNextSheet(to);
      replaceStep(curState());
    } else {
      closeSheets();
      TS.toast(TS.t('t.doorway_saved'));
      back();
    }
  }

  function deleteHotspot() {
    if (!ed.editing || !ed.room) return;
    var id = ed.editing.id;
    ed.room.hotspots = ed.room.hotspots.filter(function (h) { return h.id !== id; });
    closeSheets();
    refreshEditorHeader();
    renderRooms();
    persist();
    updatePublishState();
    TS.toast(TS.t('t.doorway_deleted'));
    back();
  }

  function setEntryView() {
    var room = ed.room;
    if (!room) return;
    var cam = TS.$('#ed-cam');
    var THREE = AFRAME.THREE;
    var dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.object3D.getWorldQuaternion(new THREE.Quaternion()));
    var worldYaw = TS.deg(Math.atan2(dir.x, -dir.z));
    room.view = Math.round(TS.wrapDeg(worldYaw + (room.view || 0)));
    cam.setAttribute('rotation', '0 0 0');
    TS.$('#ed-sky').setAttribute('rotation', '0 ' + room.view + ' 0');
    persist();
    renderMarkers();
    TS.toast(TS.t('t.room_facing'));
  }

  /* doorway markers, projected from 3D to screen */
  var tickCount = 0;
  function onTick() {
    if (++tickCount % 3) return;
    updateMarkerPositions();
  }

  function renderMarkers() {
    var layer = TS.$('#editor-markers');
    if (!layer) return;
    layer.innerHTML = '';
    if (!ed.room) return;
    ed.room.hotspots.forEach(function (hs) {
      var btn = TS.el('button', { class: 'marker', type: 'button' }, [
        TS.el('span', { class: 'marker-dot' }),
        TS.el('span', { text: hs.label })
      ]);
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        openHotspotSheet(hs, null);
        pushStep(curState());
      });
      hs._el = btn;
      layer.appendChild(btn);
    });
    if (ed.pending && !ed.editing) {
      var pending = TS.el('div', { class: 'marker pending' }, [
        TS.el('span', { class: 'marker-dot' }),
        TS.el('span', { text: TS.t('hs.pending') })
      ]);
      pending._pending = ed.pending;
      layer.appendChild(pending);
      ed.pendingEl = pending;
    } else {
      ed.pendingEl = null;
    }
    updateMarkerPositions();
  }

  function updateMarkerPositions() {
    if (!ed.room || !ed.scene || !ed.scene.canvas) return;
    var cam = TS.$('#ed-cam');
    if (!cam || !cam.components || !cam.components.camera) return;
    var camera = cam.components.camera.camera;
    var canvas = ed.scene.canvas;
    var w = canvas.clientWidth || canvas.offsetWidth;
    var h = canvas.clientHeight || canvas.offsetHeight;
    if (!w || !h) return;
    var THREE = AFRAME.THREE;
    var v = new THREE.Vector3();

    function place(el, yaw, pitch) {
      var p = TS.spherical(yaw - (ed.room.view || 0), pitch, 8);
      v.set(p.x, 1.6 + p.y, p.z).project(camera);
      var visible = v.z < 1;
      el.style.display = visible ? '' : 'none';
      if (!visible) return;
      el.style.left = ((v.x * 0.5 + 0.5) * w) + 'px';
      el.style.top = ((-v.y * 0.5 + 0.5) * h) + 'px';
    }

    ed.room.hotspots.forEach(function (hs) {
      if (hs._el) place(hs._el, hs.yaw, hs.pitch);
    });
    if (ed.pendingEl && ed.pendingEl._pending) place(ed.pendingEl, ed.pendingEl._pending.yaw, ed.pendingEl._pending.pitch);
  }

  /* --------------------------------------------------------------- publish */

  function setProgress(fraction, step) {
    TS.$('#pub-bar').style.width = Math.max(4, Math.round(fraction * 100)) + '%';
    if (step) TS.$('#pub-step').textContent = step;
  }

  function showPublishModal() {
    TS.$('#publish-modal').hidden = false;
    TS.$('#pub-progress').hidden = false;
    TS.$('#pub-done').hidden = true;
    TS.$('#pub-error').hidden = true;
    TS.$('#pub-status').textContent = TS.t('pub.publishing');
    setProgress(0.05, TS.t('pub.ready'));
  }

  function showPublishError(message) {
    TS.$('#publish-modal').hidden = false;
    TS.$('#pub-progress').hidden = true;
    TS.$('#pub-done').hidden = true;
    TS.$('#pub-error').hidden = false;
    TS.$('#pub-error-text').textContent = message;
    publishing = false;
    if (!(history.state && history.state.modal === 'publish')) pushStep(curState());
  }

  function tourWarnings() {
    var out = [];
    var byId = {};
    state.rooms.forEach(function (r) { byId[r.id] = r; });
    state.rooms.forEach(function (r) {
      if (!r.hotspots.length) {
        out.push(TS.t('warn.no_doors', { room: r.name }));
        return;
      }
      r.hotspots.forEach(function (h) {
        var t = byId[h.to];
        if (!t) return;
        var back = t.hotspots.some(function (b) { return b.to === r.id; });
        if (!back) out.push(TS.t('warn.no_back', { to: t.name, from: r.name }));
      });
    });
    return out.filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 4);
  }

  function publish() {
    if (!state.rooms.length) return;
    if (!state.start || !roomById(state.start)) {
      confirmStartThen(publish);
      return;
    }
    if (!TS.store.configured()) {
      showPublishError(TS.t('e.no_storage'));
      return;
    }
    if (!TS.auth.signedIn()) {
      try { persistNow(); } catch (e) {}
      location.href = 'login.html?next=' + encodeURIComponent('index.html');
      return;
    }
    TS.auth.ensure().then(function (s) {
      if (!s) { location.href = 'login.html?next=' + encodeURIComponent('index.html'); return; }
      return TS.store.myCompany(s.user.id).then(function (c) {
        if (!c) { location.href = 'dashboard.html'; return; }
        if (c.status !== 'active') {
          showPublishError(TS.t('e.disabled'));
          return;
        }
        state.company = c;
        runPublish(c);
      });
    }).catch(function (e) { showPublishError(TS.userError(e, 'e.start_failed')); });
  }

  function runPublish(company) {
    var me = TS.auth.user() || {};
    var start = state.id
      ? TS.store.getTour(state.id).then(function (t) { return (t && t.owner_id === me.id) ? state.id : TS.uid(8); })
          .catch(function () { return TS.uid(8); })
      : Promise.resolve(TS.uid(8));
    start.then(function (newId) {
      state.id = newId;
      runPublishNow(company, newId);
    });
  }

  function runPublishNow(company, id) {
    showPublishModal();
    publishing = true;
    if (!(history.state && history.state.modal === 'publish')) pushStep(curState());

    /* The default title is generated at publish time, in the language the
       studio is in right then, and is never written back into the title field:
       a tour the owner left untitled stays untitled on this device, so the next
       publish names it in the language it is published from. */
    var typedTitle = (TS.$('#tour-title').value || '').trim();
    var title = typedTitle || TS.t('pub.default_title');
    var data = { title: title, rooms: [], hotspots: {}, start: state.start };
    var total = state.rooms.length;

    var chain = Promise.resolve();
    state.rooms.forEach(function (room, i) {
      chain = chain.then(function () {
        setProgress(0.05 + (i / total) * 0.85, TS.t('pub.uploading_one', { room: room.name, i: i + 1, n: total }));
        var path = TS.auth.user().id + '/tours/' + id + '/' + room.slug + '.jpg';
        var stored = room.blob ? TS.store.uploadImage(path, room.blob) : Promise.resolve(room.img);
        return stored.then(function (url) {
          data.rooms.push({
            id: room.id,
            name: room.name,
            slug: room.slug,
            view: room.view || 0,
            img: url,
            w: room.w,
            h: room.h
          });
          data.hotspots[room.id] = room.hotspots.map(function (h) {
            return { id: h.id, yaw: h.yaw, pitch: h.pitch, to: h.to, label: h.label };
          });
        });
      });
    });

    chain.then(function () {
      setProgress(0.94, TS.t('pub.saving'));
      var me = TS.auth.user() || {};
      return TS.store.saveTour({
        id: id, title: title, data: data,
        owner_id: me.id, company_slug: company.slug, published: true
      });
    }).then(function () {
      state.id = id;
      state.title = typedTitle;
      publishing = false;
      setEditing({ title: title });
      var link = location.origin + location.pathname + '?c=' + encodeURIComponent(company.slug) + '&t=' + id;
      state.publishedUrl = link;
      persistNow();
      setProgress(1, TS.t('c.done'));

      TS.$('#pub-progress').hidden = true;
      TS.$('#pub-done').hidden = false;
      TS.$('#pub-link').value = link;
      var startRoom = roomById(state.start);
      TS.$('#pub-open').href = link + '#' + (startRoom ? startRoom.slug : (data.rooms[0] ? data.rooms[0].slug : ''));
      var warn = tourWarnings();
      var warnEl = TS.$('#pub-warn');
      if (warn.length) {
        warnEl.hidden = false;
        warnEl.textContent = TS.t('pub.check') + ' ' + warn.join(' ');
      } else {
        warnEl.hidden = true;
      }
      updatePublishState();
    }).catch(function (err) {
      showPublishError(TS.userError(err, 'e.publish_failed'));
    });
  }

  function copyLink() {
    var input = TS.$('#pub-link');
    var text = input.value;
    function fallback() {
      input.select();
      input.setSelectionRange(0, text.length);
      try { document.execCommand('copy'); TS.toast(TS.t('t.link_copied')); } catch (e) { TS.toast(TS.t('t.copy_manual')); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { TS.toast(TS.t('t.link_copied')); }, fallback);
    } else {
      fallback();
    }
  }

  /* ------------------------------------------------------------------ boot */

  function loadForEdit(id) {
    TS.auth.ensure().then(function (s) {
      if (!s) { location.href = 'login.html?next=' + encodeURIComponent('index.html?edit=' + id); return; }
      return TS.store.getTour(id).then(function (tour) {
        if (!tour) {
          studio.hidden = false;
          setEditing(null);
          renderRooms();
          updatePublishState();
          TS.toast(TS.t('t.not_found'));
          return;
        }
        var d = tour.data || {};
        state.id = tour.id;
        state.title = tour.title || '';
        TS.$('#tour-title').value = state.title;
        setEditing(tour);
        studio.hidden = false;
        state.rooms = (d.rooms || []).map(function (r) {
          return {
            id: r.id, name: r.name, slug: r.slug, view: r.view || 0, w: r.w, h: r.h,
            hotspots: (d.hotspots && d.hotspots[r.id]) || [],
            img: r.img, url: r.img, blob: null
          };
        });
        tidyRoomNames(state.rooms);
        renderRooms();
        updatePublishState();
        /* a link that names a room opens that room, one step in from the list */
        if (deepSlug) {
          var target = state.rooms.filter(function (r) { return r.slug === deepSlug; })[0];
          if (target) openEditor(target);
        }
        TS.toast(TS.t('t.editing'));
      });
    }).catch(function (e) { TS.toast(TS.userError(e)); });
  }

  /* The lockup belongs to the company, not to the product: the name and the
     tile it carries are kept here so a language switch, which rewrites every
     translated label, puts the company back instead of leaving "Tour Studio"
     where the company's name was. */
  var brand = { name: '', logo: '' };

  function paintBrand() {
    var h1 = TS.$('#studio .brand h1');
    if (h1) h1.textContent = brand.name || TS.t('app.name');
    var mark = TS.$('#studio .brand-mark');
    if (!mark) return;
    mark.innerHTML = '';
    if (brand.logo) {
      var im = document.createElement('img');
      TS.img(im, brand.logo);
      im.alt = brand.name || '';
      mark.appendChild(im);
    } else {
      mark.textContent = 'OWS';
    }
  }

  function paintCompany() {
    TS.auth.ensure().then(function (s) {
      if (!s) return null;
      return TS.store.myCompany(s.user.id).then(function (c) {
        if (!c) return;
        brand.name = c.name || '';
        brand.logo = c.logo_url || '';
        paintBrand();
      });
    }).catch(function () {});
  }

  /* What the root page opens for a signed-in visitor with nothing local to
     resume. One tour opens the way ?edit= does; several go to the dashboard,
     where they are all listed; none starts a new tour. The root never shows an
     empty editor wearing a published tour's name. */
  function openOwnTour(session) {
    return TS.store.myCompany(session.user.id).then(function (c) {
      if (!c) { location.replace('dashboard.html'); return true; }
      return TS.store.listMine(session.user.id).then(function (rows) {
        var tours = rows || [];
        if (tours.length === 1) { loadForEdit(tours[0].id); return true; }
        if (tours.length > 1) { location.replace('dashboard.html'); return true; }
        return false;
      });
    });
  }

  /* Work he left on this device is his: it resumes as it was, and it is never
     dressed up as a published tour. */
  function restoreDraft(d) {
    state.id = d.id || null;
    state.title = d.title || '';
    state.publishedUrl = d.publishedUrl || '';
    state.start = d.start || null;
    TS.$('#tour-title').value = state.title;
    setEditing(null);

    var chain = Promise.resolve();
    d.rooms.forEach(function (saved) {
      chain = chain.then(function () {
        return TS.draft.getBlob(saved.id).catch(function () { return null; }).then(function (blob) {
          if (!blob) return;
          state.rooms.push({
            id: saved.id,
            name: saved.name,
            slug: saved.slug,
            view: saved.view || 0,
            w: saved.w,
            h: saved.h,
            hotspots: saved.hotspots || [],
            blob: blob,
            url: URL.createObjectURL(blob)
          });
        });
      });
    });
    chain.then(function () {
      /* A draft whose photos are gone (the browser cleared its storage) must not
         stand in for a tour the account still has: it would put an empty editor
         on screen wearing a real tour's name. The draft is left alone, so it can
         still come back if the photos do, and the account's own tour opens. */
      if (!state.rooms.length) {
        state.id = null;
        state.title = '';
        state.publishedUrl = '';
        state.start = null;
        TS.$('#tour-title').value = '';
        openOwnTour(TS.auth.session()).then(function (opened) {
          if (!opened) startNewTour();
        }).catch(function () { startNewTour(); });
        return;
      }
      if (tidyRoomNames(state.rooms)) persistNow();
      renderRooms();
      updatePublishState();
      TS.toast(TS.t('t.resumed'));
    });
  }

  /* A tour he asked to start, rather than one the account already has: an empty
     editor with an empty name field, which is what a new tour is. */
  function startNewTour() {
    studio.hidden = false;
    setEditing(null);
    renderRooms();
    updatePublishState();
  }

  function boot() {
    TS.i18n.apply();
    document.title = TS.t('doc.studio');
    document.addEventListener('ts:lang', function () {
      TS.i18n.apply();
      paintBrand();
      document.title = TS.t('doc.studio');
      logReset();
      TS.$('#studio-toast').classList.remove('on');
      renderRooms();
      updatePublishState();
      if (ed.room && !TS.$('#editor').hidden) refreshEditorHeader();
      if (!TS.$('#editor').hidden) {
        TS.$('#editor-hint').textContent = wiz.active ? TS.t('ed.hint_wizard')
          : (ed.room.hotspots.length ? TS.t('ed.hint_more') : TS.t('ed.hint'));
      }
    });
    var editId = params.get('edit');
    var wantsNew = params.get('new') === '1';
    deepSlug = decodeURIComponent(String(location.hash || '').replace(/^#/, ''));
    window.addEventListener('popstate', onPop);
    /* The studio stays hidden until the session is confirmed and, when there is
       nothing local to resume, until the account has said which tour the root
       page means. An expired or revoked session never puts the editor on screen,
       and a signed-in visitor never lands in an empty editor that looks like his
       own tour with its rooms missing. */
    TS.auth.ensure().then(function (s) {
      if (!s) { toSignIn(); return; }
      var draft = (editId || wantsNew) ? null : TS.draft.load();
      var hasDraft = !!(draft && draft.rooms && draft.rooms.length);
      startHistory();
      if (editId) { studio.hidden = false; loadForEdit(editId); return; }
      if (hasDraft) { studio.hidden = false; restoreDraft(draft); return; }
      if (wantsNew) { startNewTour(); return; }
      openOwnTour(s).then(function (opened) {
        if (!opened) startNewTour();
      }).catch(function (e) {
        startNewTour();
        TS.toast(TS.userError(e));
      });
    }).catch(function (e) {
      startNewTour();
      TS.toast(TS.userError(e));
    });
    paintCompany();

    var input = TS.$('#file-input');
    var drop = TS.$('#dropzone');

    drop.addEventListener('click', function () { input.click(); });
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    TS.$('#btn-add-more').addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      addFiles(input.files);
      input.value = '';
    });

    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });

    TS.$('#tour-title').addEventListener('input', function (e) {
      state.title = e.target.value;
      persist();
    });

    TS.$('#btn-publish').addEventListener('click', publish);
    TS.$('#pub-copy').addEventListener('click', copyLink);
    TS.$('#pub-close').addEventListener('click', back);
    TS.$('#pub-retry').addEventListener('click', publish);
    TS.$('#pub-error-close').addEventListener('click', back);

    TS.$('#btn-editor-back').addEventListener('click', closeEditor);
    TS.$('#btn-editor-doorways').addEventListener('click', function () {
      if (!ed.room) return;
      if (!TS.$('#hs-list').hidden) { back(); return; }
      closeSheets();
      renderHotspotList();
      TS.$('#hs-list').hidden = false;
      pushStep(curState());
    });
    TS.$('#hs-cancel').addEventListener('click', back);
    TS.$('#hs-save').addEventListener('click', saveHotspot);
    TS.$('#hs-delete').addEventListener('click', deleteHotspot);
    TS.$('#hs-list-close').addEventListener('click', back);
    TS.$('#hs-setview').addEventListener('click', setEntryView);

    var nameEl = TS.$('#editor-name-input');
    nameEl.addEventListener('change', commitName);
    nameEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); nameEl.blur(); }
    });
    TS.$('#editor-name-done').addEventListener('click', function () {
      commitName();
      nameEl.blur();
    });

    TS.$('#hs-pick-cancel').addEventListener('click', back);
    TS.$('#hs-pick-more').addEventListener('click', function () {
      var hit = ed.pending;
      TS.$('#hs-pick').hidden = true;
      if (hit) {
        openHotspotSheet(null, hit);
        replaceStep(curState());
      } else {
        closeSheets();
        back();
      }
    });

    TS.$('#hs-target').addEventListener('change', function (e) {
      var label = TS.$('#hs-label');
      var prevNames = state.rooms.map(function (r) { return r.name.toLowerCase(); });
      var current = label.value.trim().toLowerCase();
      var t = roomById(e.target.value);
      if (!current || prevNames.indexOf(current) !== -1) label.value = t ? t.name : '';
    });

    TS.$('#btn-help').addEventListener('click', function () {
      TS.$('#help-modal').hidden = false;
      pushStep(curState());
    });
    TS.$('#help-close').addEventListener('click', back);

    /* Leaving the account has to work from inside the studio, not only from the
       dashboard: keep whatever this account was working on as its draft, end the
       session, then land on the studio's sign-in screen. */
    TS.$('#btn-signout').addEventListener('click', function () {
      if (state.rooms.length) persistNow();
      TS.auth.signOut().finally(function () { location.replace('login.html'); });
    });

    TS.$('#btn-link').addEventListener('click', function () { openStartPicker('link'); });
    TS.$('#start-cancel').addEventListener('click', back);
    TS.$('#start-go').addEventListener('click', function () {
      var id = pick.chosen || (state.rooms[0] && state.rooms[0].id) || null;
      if (!id) return;
      state.start = id;
      persistNow();
      TS.$('#start-modal').hidden = true;
      var then = pick.then;
      pick.then = null;
      if (then) then();
    });

    TS.$('#hs-next-more').addEventListener('click', function () {
      TS.$('#hs-next').hidden = true;
      ed.pending = null;
      renderMarkers();
      TS.$('#editor-hint').textContent = TS.t('ed.hint_next');
      back();
    });
    TS.$('#hs-next-room').addEventListener('click', function () { wizardGoToRoom(nextRoomId()); });
    TS.$('#hs-next-skip').addEventListener('click', function () { wizardGoToRoom(firstUnvisitedId()); });
    TS.$('#hs-next-finish').addEventListener('click', function () { openStartPicker('confirm', wizardFinish); });

    window.addEventListener('beforeunload', function () { if (state.rooms.length) persistNow(); });
  }

  function renderHotspotList() {
    if (!ed.room) return;
    var list = TS.$('#hs-items');
    list.innerHTML = '';
    var none = TS.$('#hs-none');
    none.hidden = ed.room.hotspots.length > 0;

    ed.room.hotspots.forEach(function (hs) {
      var target = roomById(hs.to);
      var item = TS.el('li', { class: 'hs-item' }, [
        TS.el('div', { class: 'hs-text' }, [
          document.createTextNode(hs.label),
          TS.el('small', { text: TS.t('hs.to', { room: target ? target.name : TS.t('hs.gone') }) })
        ])
      ]);
      var edit = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('c.edit') });
      edit.addEventListener('click', function () {
        openHotspotSheet(hs, null);
        replaceStep(curState());
      });
      var del = TS.el('button', { class: 'icon-btn danger', type: 'button', text: '✕', 'aria-label': TS.t('hs.del_to', { room: hs.label }) });
      del.addEventListener('click', function () {
        ed.editing = hs;
        deleteHotspot();
      });
      item.appendChild(edit);
      item.appendChild(del);
      list.appendChild(item);
    });
  }

  boot();
})();
