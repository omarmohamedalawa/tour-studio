/* Published tour viewer: one link, room to room, phone or headset. */
(function () {
  var tourId = new URLSearchParams(location.search).get('t');
  if (!tourId) return;

  TS.$('#studio').hidden = true;
  var viewer = TS.$('#viewer');
  viewer.hidden = false;

  var ROOMS = {};     // slug -> {id, name, img, view}
  var ORDER = [];
  var HOTSPOTS = {};  // room id -> [{yaw, pitch, to, label}]
  var BY_ID = {};     // room id -> slug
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
    if (brand.lang === 'ar' || brand.lang === 'en') {
      TS.i18n.adopt(brand.lang);
      TS.i18n.apply();
      var n = ((tour.data || {}).rooms || []).length;
      var subEl = TS.$('#v-intro-sub');
      if (subEl) subEl.textContent = n === 1 ? TS.t('v.sub1') : TS.t('v.sub', { n: n });
      TS.$('#v-title').textContent = tour.title || TS.t('v.title');
      TS.$('#v-intro-title').textContent = tour.title || TS.t('v.title');
    }
    var mark = document.querySelector('#viewer .brand-mark');
    if (mark && brand.logo_url) {
      mark.innerHTML = '';
      var im = document.createElement('img');
      im.src = brand.logo_url;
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
        i2.src = brand.logo_url;
        i2.alt = brand.name;
        intro.appendChild(i2);
      }
      var sp = document.createElement('span');
      sp.textContent = brand.name;
      intro.appendChild(sp);
      intro.hidden = false;
    }
    document.title = (tour.title || 'Walkthrough') + ' \u2014 ' + brand.name;
  }

  function buildModel(tour) {
    var data = tour.data || {};
    var rooms = data.rooms || [];
    rooms.forEach(function (r) {
      ROOMS[r.slug] = { id: r.id, name: r.name, img: r.img, view: r.view || 0 };
      BY_ID[r.id] = r.slug;
      ORDER.push(r.slug);
      HOTSPOTS[r.id] = (data.hotspots && data.hotspots[r.id]) || [];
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
  }

  function buildHotspots(slug) {
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    var room = ROOMS[slug];
    var list = HOTSPOTS[room.id] || [];
    list.forEach(function (h) {
      var targetSlug = BY_ID[h.to];
      if (!targetSlug) return;

      var p = TS.spherical(h.yaw - room.view, h.pitch, 8);
      var el = document.createElement('a-entity');
      el.setAttribute('position', p.x + ' ' + (1.6 + p.y) + ' ' + p.z);
      el.setAttribute('look-at', '#v-cam');
      el.setAttribute('data-room', targetSlug);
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
      label.setAttribute('position', '0 -0.62 0');
      label.setAttribute('width', 2.9);
      label.setAttribute('height', 2.9 * sprite.ratio);
      label.setAttribute('material', 'transparent: true; alphaTest: 0.02; depthTest: false; shader: flat; color: #ffffff');

      el.appendChild(disc);
      el.appendChild(ring);
      el.appendChild(dot);
      el.appendChild(label);

      el.addEventListener('click', function (evt) {
        evt.stopPropagation();
        goTo(targetSlug);
      });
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
      document.title = ROOMS[slug].name + ' — ' + (TS.$('#v-title').textContent || 'walkthrough');
      renderStrip();
      if (location.hash.slice(1) !== slug) history.replaceState(null, '', '#' + slug);

      var finished = false;
      var done = function () {
        if (finished) return;
        finished = true;
        if (my !== token) return;
        buildHotspots(slug);
        hideLoader();
        fade.classList.remove('on');
        switching = false;
        firstLoad = true;
        preloadRest();
      };

      var img = ROOMS[slug].img;
      sky.setAttribute('rotation', '0 ' + ROOMS[slug].view + ' 0');
      sky.addEventListener('tex-loaded', done);
      sky.setAttribute('tex-src', img);

      // separate probe so a broken photo reports an error instead of a black room
      var probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onerror = function () {
        showError(TS.t('v.failed'));
        switching = false;
      };
      probe.src = img;
      window.setTimeout(done, 12000);
    }, 200);
  }

  function preloadRest() {
    if (preloadRest.done) return;
    preloadRest.done = true;
    ORDER.forEach(function (slug) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.src = ROOMS[slug].img;
    });
  }

  /* ------------------------------------------------------------------- VR */

  function vrUnavailable(text) {
    vrBtn.classList.add('off');
    vrBtn.setAttribute('aria-disabled', 'true');
    vrLabel.textContent = text;
  }

  function detectVR() {
    if (!navigator.xr || !navigator.xr.isSessionSupported) {
      vrUnavailable(TS.t('v.no_headset'));
      return;
    }
    navigator.xr.isSessionSupported('immersive-vr').then(function (ok) {
      vrSupported = !!ok;
      if (ok) {
        vrBtn.classList.remove('off');
        vrLabel.textContent = TS.t('v.enter_vr');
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
    TS.store.getTour(tourId).then(function (tour) {
      if (!tour) {
        showError(TS.t('v.unavailable_text'));
        return;
      }
      buildModel(tour);
      if (!ORDER.length) {
        showError(TS.t('v.no_rooms'));
        return;
      }
      var title = tour.title || 'Walkthrough';
      TS.$('#v-title').textContent = title;
      TS.$('#v-intro-title').textContent = title;
      TS.$('#v-intro-sub').textContent = ORDER.length === 1 ? TS.t('v.sub1') : TS.t('v.sub', { n: ORDER.length });
      document.title = title + ' — 360 walkthrough';
      if (tour.company_slug) {
        TS.store.getBrand(tour.company_slug).then(function (b) { applyBrand(tour, b); }).catch(function () {});
      }

      return TS.loadAframe().then(function () {
        renderStrip();
        var startSlug = location.hash.slice(1);
        goTo(ROOMS[startSlug] ? startSlug : ORDER[0], { force: true });
        detectVR();
      });
    }).catch(function (err) {
      showError(err.message || TS.t('v.failed'));
    });
  }

  boot();
})();
