/* Small shared helpers. */
(function () {
  window.TS = window.TS || {};

  TS.$ = function (sel, root) { return (root || document).querySelector(sel); };
  TS.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  TS.el = function (tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  };

  var toastEl = null, toastTimer = null;
  TS.toast = function (msg, ms) {
    if (!toastEl) toastEl = TS.$('#studio-toast') || TS.$('#v-toast');
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 3400);
  };

  /* A background image from the tour storage: the bucket is private, so the URL
     is signed first and the element is left empty if that fails. */
  TS.thumb = function (el, url) {
    if (!el || !url) return;
    if (!TS.store || !TS.store.signImage) { el.style.backgroundImage = 'url("' + url + '")'; return; }
    TS.store.signImage(url).then(function (src) { if (!src) return; el.style.backgroundImage = 'url("' + src + '")'; });
  };

  /* The same for an <img src>: signed first, set when it arrives. */
  TS.img = function (el, url, publicOnly) {
    if (!el || !url) return el;
    if (!TS.store || !TS.store.signImage) { el.src = url; return el; }
    TS.store.signImage(url, publicOnly).then(function (src) { if (src) el.src = src; });
    return el;
  };

  /* A-Frame is loaded on demand: the studio list does not need WebGL. */
  function registerComponents() {
    if (!window.AFRAME || AFRAME.components['tex-src']) return;
    /* Loads a texture from a URL or a blob: URL ourselves and puts it on the
       material. A-Frame's own loader asks for the image in CORS mode, which
       blob URLs from the uploader refuse, so a room preview would render white. */
    AFRAME.registerComponent('tex-src', {
      schema: { type: 'string' },
      update: function (oldData) {
        var url = this.data;
        if (!url || url === this.current) return;
        this.current = url;
        var el = this.el;
        var self = this;
        /* A texture built from an image the browser has not finished decoding
           uploads as an empty (black) texture in Safari, so wait for decode()
           before handing the image to three. */
        function ready(img) {
          if (img.decode) return img.decode().catch(function () {});
          return Promise.resolve();
        }
        function apply(img) {
          if (self.current !== url) return;
          var matComp = el.components && el.components.material;
          if (!matComp || !matComp.material) {
            /* the material component is not up yet: wait for the entity and try
               once more instead of leaving the sky black forever */
            if (!self.waiting) {
              self.waiting = true;
              el.addEventListener('loaded', function () {
                self.waiting = false;
                apply(img);
              }, { once: true });
            }
            return;
          }
          var THREE = AFRAME.THREE;
          var tex = new THREE.Texture(img);
          if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          tex.anisotropy = 4;
          var m = matComp.material;
          if (m.map && m.map !== tex) m.map.dispose();
          m.map = tex;
          if (m.color) m.color.set('#FFFFFF');
          m.needsUpdate = true;
          el.emit('tex-loaded');
        }
        var img = new Image();
        /* cross-origin images need CORS mode or WebGL refuses to upload them;
           blob URLs from the uploader must stay untouched. */
        if (/^https?:/i.test(url)) img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = function () {
          ready(img).then(function () { apply(img); });
        };
        img.onerror = function () {
          if (self.current !== url) return;
          el.emit('tex-error', { url: url });
        };
        img.src = url;
      }
    });
  }

  var aframePromise = null;
  TS.loadAframe = function () {
    if (window.AFRAME) { registerComponents(); return Promise.resolve(window.AFRAME); }
    if (aframePromise) return aframePromise;
    aframePromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'assets/aframe-1.7.0.min.js';
      s.integrity = 'sha384-mzEldVf82LXCZ7TOokas1koqdfQw19mpQnDHzgbu5IAPbBMSMqeIBZwCxF5KlnAq';
      s.crossOrigin = 'anonymous';
      s.onload = function () { registerComponents(); resolve(window.AFRAME); };
      s.onerror = function () { reject(new Error('Could not load the 360 renderer. Check your connection and reload.')); };
      document.head.appendChild(s);
    });
    return aframePromise;
  };

  TS.uid = function (n) {
    var chars = 'abcdefghijkmnpqrstuvwxyz23456789';
    var out = '';
    var buf = new Uint8Array(n || 8);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : buf.forEach(function (_, i) { buf[i] = Math.floor(Math.random() * 256); });
    for (var i = 0; i < buf.length; i++) out += chars[buf[i] % chars.length];
    return out;
  };

  TS.slugify = function (text, fallback) {
    var s = String(text || '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return s || (fallback || 'room');
  };

  TS.titleCase = function (text) {
    return String(text || '').replace(/\s+/g, ' ').trim().replace(/\S+/g, function (w) {
      if (w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w)) return w; // keep acronyms
      return w.charAt(0).toUpperCase() + w.slice(1);
    });
  };

  TS.deg = function (rad) { return rad * 180 / Math.PI; };
  TS.rad = function (deg) { return deg * Math.PI / 180; };

  /* yaw/pitch in degrees -> cartesian on a sphere of radius r (camera space) */
  TS.spherical = function (yawDeg, pitchDeg, r) {
    var y = TS.rad(yawDeg), p = TS.rad(pitchDeg);
    return {
      x: r * Math.cos(p) * Math.sin(y),
      y: r * Math.sin(p),
      z: -r * Math.cos(p) * Math.cos(y)
    };
  };

  TS.wrapDeg = function (d) {
    d = ((d + 180) % 360 + 360) % 360 - 180;
    return d;
  };
})();
