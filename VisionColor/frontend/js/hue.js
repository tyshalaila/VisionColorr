(() => {
  'use strict';
  const { api, esc, participantId } = window.VC;
  let caps = [], order = [], selected = null;
  const box = document.getElementById('caps');

  const shuffleRest = () => {
    const rest = caps.slice(1).map(c => c.index);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    return [0, ...rest];
  };
  const hexOf = i => caps.find(c => c.index === i).hex;

  function draw(wrong = []) {
    box.innerHTML = order.map((idx, pos) => `<button class="cap${pos === 0 ? ' pilot' : ''}${wrong.includes(pos) ? ' wrong' : ''}" role="listitem" draggable="${pos !== 0}" data-pos="${pos}" aria-pressed="${selected === pos}" aria-label="Warna posisi ${pos + 1}" style="background:${hexOf(idx)}"></button>`).join('');
  }
  function swap(a, b) { if (a === 0 || b === 0 || a === b) return; [order[a], order[b]] = [order[b], order[a]]; selected = b; draw(); box.querySelector(`[data-pos="${b}"]`)?.focus(); }

  box.addEventListener('click', e => {
    const c = e.target.closest('.cap'); if (!c) return; const pos = +c.dataset.pos;
    if (pos === 0) return;
    if (selected === null) { selected = pos; draw(); box.querySelector(`[data-pos="${pos}"]`).focus(); }
    else if (selected === pos) { selected = null; draw(); }
    else { swap(selected, pos); selected = null; draw(); }
  });
  box.addEventListener('keydown', e => {
    const c = e.target.closest('.cap'); if (!c || selected === null || selected !== +c.dataset.pos) return;
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d && selected + d >= 1 && selected + d < order.length) { e.preventDefault(); swap(selected, selected + d); }
  });
  let dragPos = null;
  box.addEventListener('dragstart', e => { const c = e.target.closest('.cap'); if (c) { dragPos = +c.dataset.pos; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); } });
  box.addEventListener('dragover', e => { const c = e.target.closest('.cap'); if (c && +c.dataset.pos !== 0) { e.preventDefault(); c.classList.add('drag-over'); } });
  box.addEventListener('dragleave', e => e.target.closest('.cap')?.classList.remove('drag-over'));
  box.addEventListener('drop', e => { e.preventDefault(); const c = e.target.closest('.cap'); if (c && dragPos !== null) { swap(dragPos, +c.dataset.pos); selected = null; draw(); } dragPos = null; });

  document.getElementById('shuffle').addEventListener('click', () => { order = shuffleRest(); selected = null; draw(); document.getElementById('result').hidden = true; });

  document.getElementById('check').addEventListener('click', async () => {
    const res = document.getElementById('result');
    try {
      const r = (await api('/api/hue/analyze', { method: 'POST', json: { order } })).analysis;
      const wrong = order.map((v, i) => v !== i ? i : -1).filter(i => i >= 0);
      draw(wrong);
      const badge = { tertata_benar: 'ok', salah_kecil: 'warn', salah_besar: 'bad' }[r.verdict];
      const fit = Object.entries(r.model_fit);
      res.hidden = false;
      res.innerHTML = `<div class="grid g2">
        <div class="panel"><span class="badge ${badge}">${esc(r.verdict_text)}</span>
          <div class="grid g2" style="margin-top:18px"><div class="kpi"><b>${r.total_error_score}</b><span>skor kesalahan total (0 = sempurna)</span></div><div class="kpi"><b>${Math.round(r.inversion_ratio * 100)}%</b><span>pasangan terbalik (${r.inversions})</span></div></div>
          <div class="caps-label" style="margin-top:24px">Urutan benar</div>
          <div class="caps" style="grid-template-columns:repeat(15,1fr)">${caps.map(c => `<div class="cap-ref" style="background:${c.hex}"></div>`).join('')}</div>
          ${r.crossings.length ? `<p style="margin-top:14px">Pertukaran jauh: ${r.crossings.map(c => `warna ${c.caps[0] + 1} dan ${c.caps[1] + 1} (jarak ${c.hue_gap_steps} langkah)`).join('; ')}.</p>` : ''}</div>
        <div class="panel panel--tint"><h3>Cocokkah dengan prediksi simulasi?</h3>
          <p>Warna yang hampir identik setelah simulasi tiap tipe dihitung dengan CIEDE2000. Kolom kanan menghitung berapa pasangan bertetangga di urutanmu yang termasuk pasangan itu.</p>
          <div class="table-wrap"><table class="table"><thead><tr><th>Tipe</th><th class="num">Pasangan prediksi</th><th class="num">Cocok</th></tr></thead><tbody>${fit.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v.predicted_confusable_pairs}</td><td class="num">${v.participant_adjacent_pairs_matching}</td></tr>`).join('')}</tbody></table></div>
          <p class="panel-sub">Deskriptif saja. Dengan satu urutan acak, angka ini tidak cukup untuk menyimpulkan tipe apa pun.</p></div></div>
        <div class="note" style="margin-top:20px"><strong>${esc(r.disclaimer)}</strong></div>
        <div class="panel" style="margin-top:20px"><label class="check"><input type="checkbox" id="hc"> Saya setuju menyimpan hasil ini secara anonim di server.</label>
          <div class="btn-row" style="margin-top:12px"><button class="button button-ghost button-sm" id="hs" disabled>Simpan hasil</button></div><p class="panel-sub" id="hst" role="status" style="margin-top:8px"></p></div>`;
      const hc = document.getElementById('hc'), hs = document.getElementById('hs');
      hc.addEventListener('change', () => { hs.disabled = !hc.checked; });
      hs.addEventListener('click', async () => {
        try { await api('/api/hue/analyze', { method: 'POST', json: { order, consent: true, participant_id: participantId() } }); hs.disabled = true; document.getElementById('hst').textContent = 'Tersimpan.'; }
        catch (e) { document.getElementById('hst').textContent = e.message; }
      });
      res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { res.hidden = false; res.innerHTML = `<div class="panel state">${esc(e.message)}</div>`; }
  });

  document.addEventListener('DOMContentLoaded', async () => {
    try { caps = (await api('/api/hue/caps')).caps; order = shuffleRest(); draw(); }
    catch (e) { box.innerHTML = `<div class="state" style="grid-column:1/-1">${esc(e.message)}</div>`; }
  });
})();
