(() => {
  'use strict';
  const { api, esc } = window.VC;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const debounce = (fn, ms = 180) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const $ = id => document.getElementById(id);

  /* ---------- picker ---------- */
  const PRESET = [['#d2824a', 'Oranye'], ['#8aa65c', 'Hijau zaitun'], ['#c9786a', 'Terakota'], ['#2a9d8f', 'Teal'], ['#e63946', 'Merah'], ['#4f8a6a', 'Hijau'], ['#7d68b4', 'Lavender'], ['#f4c9d6', 'Blush']];
  $('presets').innerHTML = PRESET.map(([h, n]) => `<button class="chip" data-hex="${h}" style="display:flex;gap:8px;align-items:center"><i class="dot" style="background:${h};width:16px;height:16px"></i>${n}</button>`).join('');
  $('presets').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) setPicker(b.dataset.hex); });
  if ('EyeDropper' in window) { $('eye').hidden = false; $('eye').addEventListener('click', async () => { try { setPicker((await new EyeDropper().open()).sRGBHex); } catch (_) { /* dibatalkan */ } }); }

  async function renderPicker(hex) {
    try {
      const c = (await api('/api/color/info', { method: 'POST', json: { hex } })).color;
      $('pkRead').innerHTML = [['HEX', c.hex], ['RGB', c.rgb.join(', ')], ['HSV', `${c.hsv[0]}°, ${c.hsv[1]}%, ${c.hsv[2]}%`],
        ['CIELAB', c.lab.join(', ')], ['LCh', `${c.lch[0]}, ${c.lch[1]}, ${c.lch[2]}°`]].map(([k, v]) => `<div><small>${k}</small><span>${v}</span></div>`).join('');
      $('pkSim').innerHTML = Object.values(c.simulations).map(s => `<div><div class="swatch" style="background:${s.hex};aspect-ratio:16/8"></div><p class="panel-sub" style="margin-top:6px">${esc(s.label.split(' (')[0])} · ${s.hex}</p></div>`).join('');
    } catch (e) { $('pkRead').innerHTML = `<div style="grid-column:1/-1">${esc(e.message)}</div>`; }
  }
  const renderPickerD = debounce(renderPicker);
  function setPicker(hex) { hex = hex.toLowerCase(); $('pk').value = hex; $('pkHex').value = hex; $('pkSwatch').style.background = hex; renderPickerD(hex); }
  $('pk').addEventListener('input', e => setPicker(e.target.value));
  $('pkHex').addEventListener('input', e => { let v = e.target.value.trim(); if (v && v[0] !== '#') v = '#' + v; if (HEX.test(v)) setPicker(v); });

  /* ---------- compare ---------- */
  const PAIRS = [['#d2824a', '#8aa65c', 'Oranye vs hijau'], ['#e63946', '#4f8a6a', 'Merah vs hijau'], ['#2a9d8f', '#6a5acd', 'Teal vs ungu'], ['#f4c9d6', '#cfd8dc', 'Blush vs abu muda'], ['#7b2d48', '#2b2b2b', 'Burgundy vs hitam']];
  $('pairs').innerHTML = PAIRS.map(([a, b, n], i) => `<button class="chip" data-i="${i}">${n}</button>`).join('');
  $('pairs').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { const [x, y] = PAIRS[+b.dataset.i]; setPair(x, y); } });

  async function renderCompare() {
    const a = $('ca').value, b = $('cb').value;
    $('sa').style.background = a; $('sb').style.background = b;
    try {
      const r = await api('/api/color/compare', { method: 'POST', json: { a, b } });
      $('de').textContent = r.delta_e.ciede2000.toFixed(1);
      $('deText').textContent = r.delta_e.description + '.';
      $('deAll').innerHTML = [['CIE76', r.delta_e.cie76], ['CIE94', r.delta_e.cie94], ['CIEDE2000', r.delta_e.ciede2000]].map(([k, v]) => `<div><small>${k}</small><span>${v}</span></div>`).join('');
      $('cmpSim').innerHTML = Object.values(r.simulations).map(s => `<div class="panel" style="padding:16px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><div class="swatch" style="background:${s.a};aspect-ratio:1"></div><div class="swatch" style="background:${s.b};aspect-ratio:1"></div></div>
        <p style="margin-top:10px;font-weight:700;color:#49344f;font-size:13.5px">${esc(s.label.split(' (')[0])}</p><p class="panel-sub">ΔE00 ${s.delta_e_2000}</p>${s.confusable ? '<span class="badge bad">Membingungkan</span>' : '<span class="badge ok">Masih terbedakan</span>'}</div>`).join('');
    } catch (e) { $('deText').textContent = e.message; }
  }
  const renderCompareD = debounce(renderCompare);
  function setPair(a, b) { for (const [id, v] of [['ca', a], ['cb', b]]) { $(id).value = v; $(id + 'Hex').value = v; } renderCompareD(); }
  for (const id of ['ca', 'cb']) {
    $(id).addEventListener('input', e => { $(id + 'Hex').value = e.target.value; renderCompareD(); });
    $(id + 'Hex').addEventListener('input', e => { let v = e.target.value.trim(); if (v && v[0] !== '#') v = '#' + v; if (HEX.test(v)) { $(id).value = v; renderCompareD(); } });
  }
  $('swap').addEventListener('click', () => setPair($('cb').value, $('ca').value));

  document.addEventListener('DOMContentLoaded', () => { setPicker('#d2824a'); renderCompare(); });
})();
