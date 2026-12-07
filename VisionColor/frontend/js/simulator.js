/* Simulator CVD berbasis canvas. Matriks & langkah sama dengan backend/utils/color_science.py
   (Machado 2009, RGB linear, interpolasi linear untuk severity < 1). */
(() => {
  'use strict';
  const M = {
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
    achromatopsia: [[0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722]]
  };
  const LABEL = { protanopia: 'Protanopia', deuteranopia: 'Deuteranopia', tritanopia: 'Tritanopia', achromatopsia: 'Akromatopsia' };
  const toLin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; toLin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const toSrgb = v => { v = Math.min(1, Math.max(0, v)); return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); };

  window.VCSim = { simulate(r, g, b, kind, sev) { // 0-255 -> [r,g,b]
    const m = M[kind], s = sev, R = toLin[r], G = toLin[g], B = toLin[b], out = [];
    for (let i = 0; i < 3; i++) { const row = m[i]; const id = [0, 0, 0]; id[i] = 1;
      const mix = [0, 1, 2].map(j => (1 - s) * id[j] + s * row[j]);
      out.push(toSrgb(mix[0] * R + mix[1] * G + mix[2] * B)); }
    return out; } };

  document.addEventListener('DOMContentLoaded', () => {
    const base = document.getElementById('cBase'), sim = document.getElementById('cSim');
    if (!base) return;
    const bctx = base.getContext('2d'), sctx = sim.getContext('2d', { willReadFrequently: true });
    const stage = document.getElementById('simStage'), handle = document.getElementById('simHandle'), tag = document.getElementById('simTag');
    let kind = 'deuteranopia', sev = 1, pos = 50, source = null;

    const chips = document.getElementById('simModes');
    chips.innerHTML = Object.entries(LABEL).map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${k === kind}">${l}</button>`).join('');
    chips.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; kind = b.dataset.k; chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); tag.textContent = LABEL[kind]; render(); });

    function render() {
      if (!source) return;
      const img = bctx.getImageData(0, 0, base.width, base.height), d = img.data;
      const m = M[kind], mix = m.map((row, i) => row.map((v, j) => (1 - sev) * (i === j ? 1 : 0) + sev * v));
      for (let i = 0; i < d.length; i += 4) {
        const R = toLin[d[i]], G = toLin[d[i + 1]], B = toLin[d[i + 2]];
        d[i] = toSrgb(mix[0][0] * R + mix[0][1] * G + mix[0][2] * B);
        d[i + 1] = toSrgb(mix[1][0] * R + mix[1][1] * G + mix[1][2] * B);
        d[i + 2] = toSrgb(mix[2][0] * R + mix[2][1] * G + mix[2][2] * B);
      }
      sctx.putImageData(img, 0, 0);
    }
    function load(src) {
      const im = new Image();
      im.onload = () => {
        const w = 800, h = Math.round(w * im.naturalHeight / im.naturalWidth);
        for (const c of [base, sim]) { c.width = w; c.height = h; }
        bctx.fillStyle = '#fffaf3'; bctx.fillRect(0, 0, w, h); bctx.drawImage(im, 0, 0, w, h);
        source = im; render();
      };
      im.src = src;
    }
    load('assets/garden.jpg');
    document.getElementById('simFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) { const u = URL.createObjectURL(f); load(u); } });
    const sevEl = document.getElementById('sev'), sevOut = document.getElementById('sevOut');
    let raf; sevEl.addEventListener('input', () => { sev = sevEl.value / 100; sevOut.textContent = sevEl.value + '%'; cancelAnimationFrame(raf); raf = requestAnimationFrame(render); });

    const set = v => { pos = Math.max(0, Math.min(100, v)); stage.style.setProperty('--split', pos + '%'); handle.setAttribute('aria-valuenow', Math.round(pos)); };
    let drag = null;
    stage.addEventListener('pointerdown', e => { drag = e.pointerId; stage.setPointerCapture(e.pointerId); const r = stage.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); });
    stage.addEventListener('pointermove', e => { if (e.pointerId === drag) { const r = stage.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); } });
    stage.addEventListener('pointerup', () => { drag = null; }); stage.addEventListener('pointercancel', () => { drag = null; });
    handle.addEventListener('keydown', e => { const s = { ArrowLeft: -3, ArrowRight: 3, PageDown: -10, PageUp: 10 }[e.key]; if (s) { set(pos + s); e.preventDefault(); } else if (e.key === 'Home') set(0); else if (e.key === 'End') set(100); });
    set(50);
  });
})();
