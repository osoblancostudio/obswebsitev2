// Captions over pictures read the picture behind them and turn black on light areas, white on dark ones.
(() => {
  const sample = (img, el) => {
    try {
      const box = el.getBoundingClientRect(), host = el.closest('.media, .panel').getBoundingClientRect(), w = img.naturalWidth || img.videoWidth, h = img.naturalHeight || img.videoHeight;
      if (!w || !h || !host.width) return;
      // map the caption's box onto the picture, allowing for object-fit: cover
      const s = Math.max(host.width/w, host.height/h), ox = (host.width - w*s)/2, oy = (host.height - h*s)/2;
      const sx = (box.left - host.left - ox)/s, sy = (box.top - host.top - oy)/s, sw = Math.max(1, box.width/s), sh = Math.max(1, box.height/s);
      const c = document.createElement('canvas'); c.width = 24; c.height = 8; const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, sx, sy, sw, sh, 0, 0, 24, 8);
      const d = g.getImageData(0, 0, 24, 8).data; let L = 0; for (let i = 0; i < d.length; i += 4) L += 0.2126*d[i] + 0.7152*d[i + 1] + 0.0722*d[i + 2];
      el.classList.toggle('on-light', L/(d.length/4) > 150);
    } catch (e) {}
  };
  const run = () => document.querySelectorAll('.tag, .panel .lab, .panel .info, .panel .vert').forEach((el) => {
    const host = el.closest('.media, .panel'); if (!host) return;
    const img = host.querySelector('img'), vid = host.querySelector('video');
    if (img) { img.complete ? sample(img, el) : img.addEventListener('load', () => sample(img, el), { once: true }); }
    else if (vid && vid.poster) { const p = new Image(); p.onload = () => sample(p, el); p.src = vid.poster; }
  });
  addEventListener('load', run); addEventListener('resize', () => { clearTimeout(run.t); run.t = setTimeout(run, 200); });
  document.addEventListener('transitionend', (e) => { if (e.target.classList && e.target.classList.contains('panel')) run(); });
})();
