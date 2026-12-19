/* Published tour viewer: one link, room to room, phone or headset. */
(function () {
  var tourId = new URLSearchParams(location.search).get('t');
  if (!tourId) return;

  TS.$('#studio').hidden = true;
  var viewer = TS.$('#viewer');
  viewer.hidden = false;

  var ROOMS = Object.create(null);     // slug -> {id, name, img, view}
  var ORDER = [];
  var HOTSPOTS = Object.create(null);  // room id -> [{yaw, pitch, to, label}]
  var BY_ID = Object.create(null);     // room id -> slug
  var current = null;
  var switching = false;
  var token = 0;
  var firstLoad = false;
  var vrSupported = false;

  var scene = TS.$('#v-scene');
  var sky = TS.$('#v-sky');
  var layer = TS.$('#v-hotspots');
  var fade = TS.$('#v-fade');
  var loader = TS.$('#v-loader');
  var loaderText = TS.$('#v-loader-text');
  var sceneName = TS.$('#v-room-name');
  var strip = TS.$('#v-strip');
  var vrBtn = TS.$('#v-vr');
  var vrLabel = TS.$('#v-vr-label');
  var fineprint = document.querySelector('#v-intro .fineprint');
  var edgeL = TS.$('#v-edge-l');
  var edgeR = TS.$('#v-edge-r');
  var hsEls = [];     // [{el, slug, name}]
  var edgeTimer = 0;
  var tmpV = null;
  var turning = false;

  function V3() {
    if (!tmpV) tmpV = new THREE.Vector3();
    return tmpV;
  }

  /* Billboard for hotspot groups: keeps every ring and label facing the
     viewer, so a label can never be seen from behind and read backwards. */
  function registerComponents() {
    if (AFRAME.components['ts-face-camera']) return;
    AFRAME.registerComponent('ts-face-camera', {
      init: function () { this.v = new THREE.Vector3(); },
      tick: function () {
        var cam = this.el.sceneEl && this.el.sceneEl.camera;
        if (!cam) return;
        this.el.object3D.lookAt(cam.getWorldPosition(this.v));
      }
    });
  }

  /* Point the camera at a doorway that is off screen, so the visitor can see
     it and tap it. Feeds back on its own screen position, so it does not
     depend on the sign convention of look-controls. */
  function turnTo(entry) {
    var camEl = TS.$('#v-cam');
    var lc = camEl && camEl.components['look-controls'];
    if (!lc || turning) return;
    turning = true;
    var sign = 1, prev = null, n = 0;
    function ndc() {
      var cam = scene.camera;
      if (!cam || !entry.el.object3D) return null;
      var v = entry.el.object3D.getWorldPosition(V3()).project(cam);
      return { x: v.x, z: v.z };
    }
    function step() {
      var p = ndc();
      if (!p || n > 90) { turning = false; return; }
      if (p.z < 1 && Math.abs(p.x) < 0.12) { turning = false; return; }
      var mag = p.z < 1 ? Math.abs(p.x) : 1;
      if (prev !== null && mag > prev + 0.001) sign = -sign;
      prev = mag;
      var dir = p.z < 1 ? (p.x > 0 ? 1 : -1) : (p.x >= 0 ? 1 : -1);
      lc.yaw += 0.06 * sign * dir;
      n++;
      window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  /* A door that is out of view gets a hint at the screen edge, so a room
     always shows that there is a way out in both directions. */
  function updateEdges() {
    if (!scene.camera || !hsEls.length) { edgeL.hidden = true; edgeR.hidden = true; return; }
    var cam = scene.camera;
    var pickL = null, pickR = null;
    hsEls.forEach(function (h) {
      if (!h.el.object3D) return;
      var world = h.el.object3D.getWorldPosition(V3());
      var p = world.clone().project(cam);
      var onScreen = p.z < 1 && Math.abs(p.x) < 0.86;
      /* The label is wide, so near the edge it would be cut off by the screen.
         Hide it there and let the edge hint carry the door instead. */
      if (h.labelEl && h.labelEl.object3D) h.labelEl.object3D.visible = onScreen;
      if (onScreen) return;
      var local = cam.worldToLocal(world.clone());
      var right = local.x > 0;
      if (right) { if (!pickR || Math.abs(p.x) < Math.abs(pickR.x)) pickR = { h: h, x: p.x }; }
      else { if (!pickL || Math.abs(p.x) < Math.abs(pickL.x)) pickL = { h: h, x: p.x }; }
    });
    setEdge(edgeL, pickL, '\u2039');
    setEdge(edgeR, pickR, '\u203a');
  }

  function setEdge(btn, pick, glyph) {
    if (!pick) { btn.hidden = true; btn.onclick = null; btn.textContent = ''; return; }
    btn.hidden = false;
    btn.textContent = glyph === '\u2039' ? glyph + ' ' + pick.h.name : pick.h.name + ' ' + glyph;
    btn.onclick = function () { goTo(pick.h.slug); };
  }

  function showLoader(text) {
    if (text) loaderText.textContent = text;
    loader.classList.add('on');
  }
  function hideLoader() { loader.classList.remove('on'); }

  function showError(message) {
    TS.$('#v-error').hidden = false;
    TS.$('#v-intro').hidden = true;
    if (message) TS.$('#v-error-text').textContent = message;
    hideLoader();
  }

  function applyBrand(tour, brand) {
    if (!brand || !brand.name) return;
    var mark = document.querySelector('#viewer .brand-mark');
    if (mark && brand.logo_url) {
      mark.innerHTML = '';
      var im = document.createElement('img');
      TS.img(im, brand.logo_url, true);
      im.alt = brand.name;
      mark.appendChild(im);
    }
    var line = TS.$('#v-brand');
    if (line) { line.textContent = brand.name; line.hidden = false; }
    var intro = TS.$('#v-intro-company');
    if (intro) {
      intro.innerHTML = '';
      if (brand.logo_url) {
        var i2 = document.createElement('img');
        TS.img(i2, brand.logo_url, true);
        i2.alt = brand.name;
        intro.appendChild(i2);
      }
      var sp = document.createElement('span');
      sp.textContent = brand.name;
      intro.appendChild(sp);
      intro.hidden = false;
    }
    document.title = (tour.title || TS.t('v.title')) + ' \u2014 ' + brand.name;
  }

  function buildModel(tour) {
    var data = tour.data || {};
    var rooms = Array.isArray(data.rooms) ? data.rooms : [];
    rooms.forEach(function (r) {
      if (!r || typeof r.slug !== 'string' || !/^[a-z0-9-]+$/.test(r.slug) ||
          typeof r.id !== 'string' || !r.id || ROOMS[r.slug]) return;
      ROOMS[r.slug] = { id: r.id, name: r.name, img: r.img, view: r.view || 0 };
      BY_ID[r.id] = r.slug;
      ORDER.push(r.slug);
      var doors = data.hotspots && data.hotspots[r.id];
      HOTSPOTS[r.id] = Array.isArray(doors) ? doors : [];
    });
  }

  function renderStrip() {
    strip.innerHTML = '';
    if (ORDER.length < 2) { strip.hidden = true; return; }
    strip.hidden = false;
    ORDER.forEach(function (slug) {
      var b = TS.el('button', {
        class: 'room-chip' + (slug === current ? ' active' : ''),
        type: 'button',
        text: ROOMS[slug].name
      });
      b.setAttribute('aria-current', slug === current ? 'true' : 'false');
      b.addEventListener('click', function () { goTo(slug); });
      strip.appendChild(b);
    });
    if (TS.$('#v-map') && !TS.$('#v-map').hidden) buildMap();
  }

  function introLine() {
    var names = ORDER.map(function (s) { return ROOMS[s].name; });
    if (names.length === 1) return TS.t('v.sub1');
    var list = names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    return TS.t('v.sub_rooms', { list: list });
  }

  /* Room map: where you are and what else there is. */
  function buildMap() {
    var nodes = TS.$('#v-map-nodes');
    var here = TS.$('#v-map-here');
    if (!nodes) return;
    if (here) here.textContent = TS.t('v.map_here', { room: ROOMS[current] ? ROOMS[current].name : '' });
    nodes.innerHTML = '';
    ORDER.forEach(function (slug, i) {
      if (i) {
        var link = document.createElement('span');
        link.className = 'map-link';
        nodes.appendChild(link);
      }
      var b = TS.el('button', {
        class: 'map-node' + (slug === current ? ' on' : ''),
        type: 'button',
        text: ROOMS[slug].name
      });
      b.setAttribute('aria-current', slug === current ? 'true' : 'false');
      b.addEventListener('click', function () {
        TS.$('#v-map').hidden = true;
        goTo(slug);
      });
      nodes.appendChild(b);
    });
  }

  /* Closing state: only rendered when the tour actually carries a real
     contact path. Nothing is invented here. */
  function buildContact(tour) {
    var box = TS.$('#v-map-contact');
    if (!box) return;
    var c = (tour && tour.data && tour.data.contact) || null;
    box.innerHTML = '';
    if (!c || (!c.phone && !c.email)) { box.hidden = true; return; }
    var brand = TS.$('#v-brand');
    var name = (brand && !brand.hidden && brand.textContent) || '';
    var title = document.createElement('p');
    title.className = 'contact-title';
    title.textContent = name ? TS.t('v.contact', { brand: name }) : TS.t('v.contact', { brand: '' });
    box.appendChild(title);
    if (c.phone) {
      var tel = document.createElement('a');
      tel.className = 'btn gold contact-link';
      tel.href = 'tel:' + String(c.phone).replace(/[^+0-9]/g, '');
      tel.textContent = c.phone;
      box.appendChild(tel);
    }
    if (c.email) {
      var mail = document.createElement('a');
      mail.className = 'btn ghost contact-link';
      mail.href = 'mailto:' + c.email;
      mail.textContent = c.email;
      box.appendChild(mail);
    }
    box.hidden = false;
  }

  function buildHotspots(slug) {
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    hsEls = [];
    var room = ROOMS[slug];
    var list = HOTSPOTS[room.id] || [];
    list.forEach(function (h) {
      var targetSlug = BY_ID[h.to];
      if (!targetSlug) return;

      var p = TS.spherical(h.yaw - room.view, h.pitch, 8);
      var el = document.createElement('a-entity');
      el.setAttribute('position', p.x + ' ' + (1.6 + p.y) + ' ' + p.z);
      el.setAttribute('ts-face-camera', '');
      el.setAttribute('data-room', targetSlug);
      el.setAttribute('animation__in', 'property: scale; from: 0.72 0.72 0.72; to: 1 1 1; dur: 320; easing: easeOutCubic');
      el.classList.add('hs-entity');

      var disc = document.createElement('a-circle');
      disc.setAttribute('radius', '0.5');
      disc.setAttribute('segments', '32');
      disc.setAttribute('class', 'hotspot');
      disc.setAttribute('material', 'color: #000000; opacity: 0.28; transparent: true; shader: flat; depthTest: false');
      disc.setAttribute('position', '0 0 -0.01');

      var ring = document.createElement('a-ring');
      ring.setAttribute('radius-inner', '0.21');
      ring.setAttribute('radius-outer', '0.275');
      ring.setAttribute('segments-theta', '48');
      ring.setAttribute('class', 'hotspot');
      ring.setAttribute('material', 'color: #e2c178; shader: flat; depthTest: false');
      ring.setAttribute('animation', 'property: scale; to: 1.08 1.08 1.08; dir: alternate; dur: 1100; loop: true; easing: easeInOutSine');

      var dot = document.createElement('a-circle');
      dot.setAttribute('radius', '0.06');
      dot.setAttribute('class', 'hotspot');
      dot.setAttribute('material', 'color: #f4e2b4; shader: flat; depthTest: false');

      var sprite = TS.labelSprite(h.label || ROOMS[targetSlug].name);
      var label = document.createElement('a-image');
      label.setAttribute('tex-src', sprite.url);
      label.setAttribute('position', '0 -0.95 0');
      label.setAttribute('width', 2.1);
      label.setAttribute('height', 2.1 * sprite.ratio);
      label.setAttribute('material', 'transparent: true; alphaTest: 0.02; depthTest: false; shader: flat; color: #ffffff; side: double');
      label.setAttribute('class', 'hotspot');

      el.appendChild(disc);
      el.appendChild(ring);
      el.appendChild(dot);
      el.appendChild(label);

      var open = function (evt) {
        if (evt) evt.stopPropagation();
        goTo(targetSlug);
      };
      el.addEventListener('click', open);
      label.addEventListener('click', open);
      hsEls.push({ el: el, slug: targetSlug, name: ROOMS[targetSlug].name, labelEl: label });
      el.addEventListener('mouseenter', function () {
        ring.setAttribute('material', 'color: #ffffff; shader: flat; depthTest: false');
      });
      el.addEventListener('mouseleave', function () {
        ring.setAttribute('material', 'color: #e2c178; shader: flat; depthTest: false');
      });

      layer.appendChild(el);
    });

    Array.prototype.forEach.call(document.querySelectorAll('[raycaster]'), function (r) {
      var c = r.components.raycaster;
      if (c && c.refreshObjects) c.refreshObjects();
    });
  }

  /* A room change should feel like a move, not a cut: the camera settles
     from a slightly wider lens onto the room. Hotspots share the camera, so
     they stay on their doors throughout. */
  function settleIn() {
    var camEl = TS.$('#v-cam');
    if (!camEl) return;
    var from = 80, to = 72, t0 = 0;
    function ease(t) { return 1 - Math.pow(1 - t, 3); }
    function step(ts) {
      if (!t0) t0 = ts;
      var k = Math.min(1, (ts - t0) / 560);
      camEl.setAttribute('fov', (from + (to - from) * ease(k)).toFixed(2));
      if (k < 1) window.requestAnimationFrame(step);
    }
    camEl.setAttribute('fov', from);
    window.requestAnimationFrame(step);
  }

  function goTo(slug, opts) {
    opts = opts || {};
    if (!ROOMS[slug] || switching) return;
    if (slug === current && !opts.force) return;
    switching = true;
    var my = ++token;

    fade.classList.add('on');
    if (!firstLoad) showLoader(TS.t('v.loading_room', { room: ROOMS[slug].name }));

    window.setTimeout(function () {
      current = slug;
      sceneName.textContent = ROOMS[slug].name;
      document.title = ROOMS[slug].name + ' — ' + (TS.$('#v-title').textContent || TS.t('v.title'));
      renderStrip();
      if (location.hash.slice(1) !== slug) history.replaceState(null, '', '#' + slug);

      var finished = false;
      var done = function () {
        if (finished) return;
        finished = true;
        if (my !== token) return;
        buildHotspots(slug);
        settleIn();
        hideLoader();
        fade.classList.remove('on');
        switching = false;
        firstLoad = true;
        preloadRest();
      };

      var img = ROOMS[slug].img;
      sky.setAttribute('rotation', '0 ' + ROOMS[slug].view + ' 0');
      sky.addEventListener('tex-loaded', done);

      // separate probe so a broken photo reports an error instead of a black room
      var probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onerror = function () {
        showError(TS.t('v.failed'));
        switching = false;
      };
      /* the bucket is private: the photo is fetched through a short-lived signed
         URL, and the room still loads if signing is refused */
      TS.store.signImage(img, true).then(function (src) {
        if (!src) { probe.onerror(); return; }
        sky.setAttribute('tex-src', src);
        probe.src = src;
      });
      window.setTimeout(done, 12000);
    }, 200);
  }

  function preloadRest() {
    if (preloadRest.done) return;
    preloadRest.done = true;
    ORDER.forEach(function (slug) {
      TS.store.signImage(ROOMS[slug].img, true).then(function (src) {
        if (!src) return;
        var im = new Image();
        im.crossOrigin = 'anonymous';
        im.src = src;
      });
    });
  }

  /* ------------------------------------------------------------------- VR */

  function vrUnavailable(text) {
    /* No headset: take the VR control and the Quest line off the screen
       entirely instead of leaving dead chrome in the two best spots. */
    vrBtn.hidden = true;
    vrBtn.classList.add('off');
    vrBtn.setAttribute('aria-disabled', 'true');
    vrLabel.textContent = text;
    if (fineprint) fineprint.hidden = true;
  }

  function detectVR() {
    if (!navigator.xr || !navigator.xr.isSessionSupported) {
      vrUnavailable(TS.t('v.no_headset'));
      return;
    }
    navigator.xr.isSessionSupported('immersive-vr').then(function (ok) {
      vrSupported = !!ok;
      if (ok) {
        vrBtn.hidden = false;
        vrBtn.classList.remove('off');
        vrLabel.textContent = TS.t('v.enter_vr');
        if (fineprint) fineprint.hidden = false;
      } else {
        vrUnavailable(TS.t('v.no_headset'));
      }
    }).catch(function () { vrUnavailable(TS.t('v.no_headset')); });
  }

  vrBtn.addEventListener('click', function () {
    if (!vrSupported) {
      TS.toast(TS.t('v.no_vr_toast'));
      return;
    }
    if (scene.is('vr-mode')) {
      scene.exitVR();
      return;
    }
    showLoader(TS.t('v.entering'));
    scene.enterVR().then(hideLoader).catch(function () {
      hideLoader();
      TS.toast(TS.t('v.vr_failed'));
    });
  });

  scene.addEventListener('enter-vr', function () {
    TS.$('#v-intro').hidden = true;
    strip.hidden = true;
    vrLabel.textContent = TS.t('v.exit_vr');
  });
  scene.addEventListener('exit-vr', function () {
    vrLabel.textContent = TS.t('v.enter_vr');
    renderStrip();
  });

  /* ----------------------------------------------------------------- boot */

  TS.$('#v-start').addEventListener('click', function () {
    TS.$('#v-intro').hidden = true;
    TS.toast(TS.t('v.start_toast'));
  });

  var mapBtn = TS.$('#v-map-btn');
  if (mapBtn) {
    mapBtn.addEventListener('click', function () {
      var panel = TS.$('#v-map');
      if (!panel) return;
      panel.hidden = !panel.hidden;
      if (!panel.hidden) buildMap();
    });
  }
  var mapPanel = TS.$('#v-map');
  if (mapPanel) {
    mapPanel.addEventListener('click', function (evt) {
      if (evt.target === mapPanel) mapPanel.hidden = true;
    });
  }

  TS.$('#v-retry').addEventListener('click', function () {
    location.reload();
  });

  window.addEventListener('hashchange', function () {
    var slug = location.hash.slice(1);
    if (ROOMS[slug]) goTo(slug);
  });

  function boot() {
    TS.i18n.apply();
    showLoader(TS.t('v.loading_tour'));
    if (!TS.store.configured()) {
      showError(TS.t('v.no_storage'));
      return;
    }
    TS.store.getPublishedTour(tourId).then(function (tour) {
      if (!tour) {
        showError(TS.t('v.unavailable_text'));
        return;
      }
      buildModel(tour);
      if (!ORDER.length) {
        showError(TS.t('v.no_rooms'));
        return;
      }
      var title = tour.title || TS.t('v.title');
      TS.$('#v-title').textContent = title;
      TS.$('#v-intro-title').textContent = title;
      TS.$('#v-intro-sub').textContent = introLine();
      buildContact(tour);
      document.title = title + ' | ' + TS.t('pub.default_title');
      if (tour.brand) applyBrand(tour, tour.brand);
      else if (tour.company_slug) {
        TS.store.getBrand(tour.company_slug).then(function (b) { applyBrand(tour, b); }).catch(function () {});
      }

      return TS.loadAframe().then(function () {
        registerComponents();
        renderStrip();
        window.setInterval(updateEdges, 250);
        var startSlug = location.hash.slice(1);
        /* the tour records the room a visitor lands in; older tours start at
           their first room */
        var stored = tour.data && tour.data.start ? BY_ID[tour.data.start] : null;
        goTo(ROOMS[startSlug] ? startSlug : (stored || ORDER[0]), { force: true });
        detectVR();
      });
    }).catch(function (err) {
      showError(TS.userError(err, 'v.failed'));
    });
  }

  boot();
})();
