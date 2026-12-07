/* VisionColor — simulator penglihatan warna.
 * Filter memakai matriks Machado, Oliveira & Fernandes (2009) severity 1.0,
 * diterapkan di ruang linearRGB (lihat <svg class="sim-filters"> di informasi.html dan design.md §7).
 * Hanya memengaruhi gambar sampel di halaman ini, tidak pernah plate tes.
 */
(() => {
  const root = document.querySelector('.simulator-container');
  if (!root) return;
  const $ = s => root.querySelector(s);

  const MODES = {
    normal: { label: 'Normal', filter: 'none' },
    protanopia: { label: 'Protanopia', filter: 'url(#cs-protanopia)' },
    deuteranopia: { label: 'Deuteranopia', filter: 'url(#cs-deuteranopia)' },
    tritanopia: { label: 'Tritanopia', filter: 'url(#cs-tritanopia)' },
    monokromasi: { label: 'Monokromasi', filter: 'url(#cs-monokromasi)' }
  };

  const tabs = [...root.querySelectorAll('[data-sim-mode]')];
  const layers = [...root.querySelectorAll('.sim-layer')];
  const modeLabel = $('#sim-mode-label'), status = $('#sim-status');
  let front = 0;

  const setMode = key => {
    const m = MODES[key]; if (!m) return;
    tabs.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.simMode === key)));
    // cross-fade: layer belakang menerima filter baru lalu tampil di depan.
    const back = layers[1 - front];
    back.style.filter = m.filter;
    back.classList.add('is-front'); layers[front].classList.remove('is-front');
    front = 1 - front;
    modeLabel.textContent = m.label;
    status.textContent = `Mode simulasi: ${m.label}`;
    handle.setAttribute('aria-valuetext', valueText());
  };
  tabs.forEach(t => t.addEventListener('click', () => setMode(t.dataset.simMode)));

  /* ---------- before/after slider: mouse, touch (pointer events) & keyboard ---------- */
  const stage = $('.sim-stage'), handle = $('.sim-handle');
  let pos = 50;
  const valueText = () => `${Math.round(pos)}% sisi kiri Normal, ${100 - Math.round(pos)}% sisi kanan ${modeLabel.textContent}`;
  const set = v => {
    pos = Math.max(0, Math.min(100, v));
    stage.style.setProperty('--split', pos + '%');
    handle.setAttribute('aria-valuenow', String(Math.round(pos)));
    handle.setAttribute('aria-valuetext', valueText());
  };
  const fromX = x => { const r = stage.getBoundingClientRect(); set((x - r.left) / r.width * 100); };

  let drag = null;
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    drag = e.pointerId; try { stage.setPointerCapture(e.pointerId); } catch { /* pointer sudah dilepas */ }
    stage.classList.add('is-dragging');
    fromX(e.clientX);
    if (e.pointerType === 'mouse') { e.preventDefault(); handle.focus({ preventScroll: true }); }
  });
  stage.addEventListener('pointermove', e => { if (e.pointerId === drag) fromX(e.clientX); });
  const end = e => { if (e.pointerId !== drag) return; drag = null; stage.classList.remove('is-dragging'); };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);

  handle.addEventListener('keydown', e => {
    const step = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, PageDown: -10, PageUp: 10 }[e.key];
    if (step) set(pos + step);
    else if (e.key === 'Home') set(0);
    else if (e.key === 'End') set(100);
    else return;
    e.preventDefault();
  });

  set(50);
  handle.setAttribute('aria-valuetext', valueText()); // mode awal (Deuteranopia) sudah ada di HTML
})();
