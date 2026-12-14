/* Hotspot label sprites, drawn on a canvas so the text is crisp at any distance
   and readable on a phone. Cached per label string. */
(function () {
  var cache = {};

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  TS.labelSprite = function (text) {
    var key = String(text || '');
    if (cache[key]) return cache[key];

    var font = '600 64px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
    var pad = 30;
    var measure = document.createElement('canvas').getContext('2d');
    measure.font = font;
    var textW = Math.ceil(measure.measureText(key).width);

    var w = Math.min(1400, textW + pad * 2);
    var h = 128;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');

    roundRect(ctx, 4, 4, w - 8, h - 8, (h - 8) / 2);
    ctx.fillStyle = 'rgba(12, 12, 14, 0.74)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(226, 193, 120, 0.92)';
    ctx.stroke();

    ctx.font = font;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(key, w / 2, h / 2 + 2, w - pad * 2);

    var out = { url: canvas.toDataURL('image/png'), ratio: h / w };
    cache[key] = out;
    return out;
  };
})();
