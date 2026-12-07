(() => {
  'use strict';
  const { api, esc, PALETTE: P } = window.VC;
  let profiles = [], current = null, charts = [];
  const SIMS = [['protanopia', 'Protanopia'], ['deuteranopia', 'Deuteranopia'], ['tritanopia', 'Tritanopia'], ['achromatopsia', 'Akromatopsia']];
  const f1 = v => (+v).toFixed(1);

  async function init() {
    const view = document.getElementById('plateView');
    try { profiles = (await api('/api/plate-profiles')).plates; }
    catch (e) { view.innerHTML = `<div class="panel state">${esc(e.message)}</div>`; return; }
    const chips = document.getElementById('plateChips');
    chips.innerHTML = profiles.map((p, i) => `<button class="chip" data-i="${i}" aria-pressed="${i === 0}">Plate ${p.answer_key}</button>`).join('');
    chips.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); show(+b.dataset.i); });
    show(0);
  }

  function show(i) {
    const p = profiles[i]; current = p;
    charts.forEach(c => c.destroy()); charts = [];
    const fg = p.figure_ground, sim = p.simulations;
    const rel = { tinggi: 'ok', sedang: 'warn', rendah: 'bad' }[fg.reliability];
    const str = { tinggi: 'ok', sedang: 'warn', rendah: 'muted' }[p.screening_strength];
    const strText = { tinggi: 'Plate penguji kuat: kontras runtuh pada simulasi merah–hijau', sedang: 'Plate penguji sedang', rendah: 'Berperilaku seperti plate kontrol: angka tetap terbaca pada simulasi' }[p.screening_strength];
    document.getElementById('plateView').innerHTML = `
      <div class="grid g-split">
        <section class="panel"><h3>Dari gambar ke figure–ground</h3>
          <div class="fig-trio" style="margin-top:14px">
            <figure><img src="${p.assets.original}" alt="Plate asli"><figcaption>Plate (piksel yang terlihat)</figcaption></figure>
            <figure><img src="${p.assets.mask}" alt="Mask stimulus"><figcaption>Mask titik stimulus</figcaption></figure>
            <figure><img src="${p.assets.figure_map}" alt="Perkiraan figure"><figcaption>Perkiraan angka (tanpa label)</figcaption></figure>
          </div>
          <p class="panel-sub" style="margin-top:12px">Stimulus: ${p.stimulus.percent_of_image}% dari gambar · ${p.has_alpha ? 'memakai alpha' : 'tanpa alpha, latar dibuang lewat CIELAB'} · k-means k=${fg.k} · indeks segregasi ${fg.segregation_index}.</p></section>
        <section class="panel"><h3>Ringkasan plate</h3>
          <div class="btn-row" style="margin:12px 0"><span class="badge ${rel}">Pemisahan: ${esc(fg.reliability)}</span><span class="badge ${str}">${esc(p.screening_strength)}</span><span class="badge muted">sumbu ${esc(p.probe_axis)}</span>${p.luminance_cue ? '<span class="badge warn">isyarat kecerahan</span>' : ''}</div>
          <p>${strText}.</p>
          ${p.luminance_cue ? `<p>Angka bisa dipisahkan dari latar lewat kecerahan saja (keterpisahan ${fg.lightness_separability}), sehingga orang dengan defisiensi warna pun masih bisa membacanya. Plate ini kurang ideal untuk menguji.</p>` : ''}
          <div class="readout" style="margin-top:14px"><div><small>ΔE00 figure–ground</small><span>${f1(fg.delta_e_2000)}</span></div><div><small>ΔL* / Δa* / Δb*</small><span>${f1(fg.delta_L)} / ${f1(fg.delta_a)} / ${f1(fg.delta_b)}</span></div>
            <div><small>Warna figure</small><span><i class="dot" style="background:${fg.figure.hex};width:16px;height:16px;vertical-align:-3px"></i> ${fg.figure.hex}</span></div><div><small>Warna latar</small><span><i class="dot" style="background:${fg.ground.hex};width:16px;height:16px;vertical-align:-3px"></i> ${fg.ground.hex}</span></div></div></section>
      </div>

      <section class="panel block" style="margin-top:22px"><h3>Plate di bawah simulasi buta warna</h3>
        <p class="panel-sub">Angka retensi = ΔE00 figure–ground setelah simulasi ÷ ΔE00 asli. Makin kecil, makin sulit.</p>
        <div class="sim-strip" style="margin-top:14px">${SIMS.map(([k, l]) => `<figure><img src="${p.assets['sim_' + k]}" alt="${l}"><figcaption>${l}<br><span style="font-weight:600;color:#8a7590">ΔE00 ${f1(sim[k].delta_e_2000)} · retensi ${Math.round(sim[k].retention * 100)}%</span></figcaption></figure>`).join('')}</div>
        <div class="chart-box short" style="margin-top:18px"><canvas id="cRet"></canvas></div></section>

      <div class="grid g2" style="margin-top:22px">
        <section class="panel"><h3>Sebaran warna di bidang a*–b*</h3><p class="panel-sub">Titik figure dan latar dari sampel piksel (CIELAB).</p><div class="chart-box tall"><canvas id="cScatter"></canvas></div></section>
        <section class="panel"><h3>Histogram RGB &amp; palet</h3><p class="panel-sub">Hanya piksel stimulus, persen per 16 bin.</p><div class="chart-box"><canvas id="cHist"></canvas></div>
          <div class="swatch-row" style="margin-top:14px">${p.palette.map(c => `<div title="L*a*b* ${c.lab.join(', ')}" style="text-align:center;font-size:11.5px;color:#6b5872"><i class="dot" style="background:${c.hex};width:44px;height:44px"></i><br>${c.percent}%</div>`).join('')}</div></section>
      </div>

      <section class="panel block" style="margin-top:22px"><h3>Perbandingan semua plate</h3><div class="table-wrap" style="margin-top:10px"><table class="table"><thead><tr><th>Plate</th><th class="num">ΔE00</th><th class="num">Retensi P</th><th class="num">D</th><th class="num">T</th><th class="num">A</th><th>Kekuatan</th><th>Isyarat kecerahan</th></tr></thead><tbody>
      ${profiles.map(q => `<tr><td><b>${esc(q.answer_key)}</b></td><td class="num">${f1(q.figure_ground.delta_e_2000)}</td>${['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'].map(k => `<td class="num">${Math.round(q.simulations[k].retention * 100)}%</td>`).join('')}<td>${esc(q.screening_strength)}</td><td>${q.luminance_cue ? 'ya' : 'tidak'}</td></tr>`).join('')}
      </tbody></table></div><p class="panel-sub" style="margin-top:10px">Retensi di atas 100% pada tritanopia wajar: simulasi tritan tidak mengubah sumbu merah–hijau.</p></section>`;

    window.VC.chartDefaults();
    charts.push(new Chart(document.getElementById('cRet'), { type: 'bar', data: { labels: SIMS.map(s => s[1]), datasets: [{ data: SIMS.map(([k]) => Math.round(sim[k].retention * 100)), backgroundColor: [P.burgundy, P.blush, P.lavender, P.champagne], borderRadius: 8 }] },
      options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { min: 0, title: { display: true, text: 'Retensi kontras (%)' } } } } }));
    charts.push(new Chart(document.getElementById('cScatter'), { type: 'scatter', data: { datasets: [
      { label: 'Latar', data: p.scatter.ground.map(v => ({ x: v[1], y: v[2] })), backgroundColor: 'rgba(169,152,214,.55)', pointRadius: 3 },
      { label: 'Figure', data: p.scatter.figure.map(v => ({ x: v[1], y: v[2] })), backgroundColor: 'rgba(123,45,72,.7)', pointRadius: 3 }] },
      options: { maintainAspectRatio: false, scales: { x: { title: { display: true, text: 'a* (hijau ← → merah)' } }, y: { title: { display: true, text: 'b* (biru ← → kuning)' } } } } }));
    const bins = Array.from({ length: 16 }, (_, i) => i * 16);
    charts.push(new Chart(document.getElementById('cHist'), { type: 'line', data: { labels: bins, datasets: [
      { label: 'R', data: p.histograms_percent.red, borderColor: '#c4506c', tension: .3, pointRadius: 0 },
      { label: 'G', data: p.histograms_percent.green, borderColor: '#6fa57e', tension: .3, pointRadius: 0 },
      { label: 'B', data: p.histograms_percent.blue, borderColor: '#7d68b4', tension: .3, pointRadius: 0 }] },
      options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true } } } }));
  }

  /* unggah gambar */
  const drop = document.getElementById('drop'), file = document.getElementById('file'), status = document.getElementById('upStatus');
  drop.addEventListener('click', e => { if (e.target !== file) file.click(); });
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]); });
  file.addEventListener('change', () => { if (file.files[0]) upload(file.files[0]); });

  let upCharts = [];
  async function upload(f) {
    status.textContent = 'Menganalisis…';
    const fd = new FormData(); fd.append('image', f);
    try {
      const r = (await api('/api/lab/analyze-image', { method: 'POST', form: fd })).result;
      status.textContent = `Selesai: ${r.size.width}×${r.size.height}px.`;
      upCharts.forEach(c => c.destroy()); upCharts = [];
      const pairs = Object.entries(r.confusable_pairs);
      document.getElementById('upResult').innerHTML = `
        <div class="grid g2"><section class="panel"><h3>Gambar &amp; palet</h3><img src="${r.original}" alt="Gambar unggahan" style="width:100%;border-radius:18px;margin-top:12px">
          <div class="swatch-row" style="margin-top:14px">${r.palette.map(c => `<div style="text-align:center;font-size:11.5px"><i class="dot" style="background:${c.hex};width:46px;height:46px"></i><br>${c.hex}<br>${c.percent}%</div>`).join('')}</div>
          <div class="readout" style="margin-top:14px"><div><small>RGB rata-rata</small><span>${r.stats.rgb_mean.join(', ')}</span></div><div><small>L*a*b* rata-rata</small><span>${r.stats.lab_mean.join(', ')}</span></div></div></section>
        <section class="panel"><h3>Histogram RGB</h3><div class="chart-box"><canvas id="uHist"></canvas></div></section></div>
        <section class="panel" style="margin-top:22px"><h3>Simulasi &amp; warna yang jadi mirip</h3><div class="sim-strip" style="margin-top:14px">${pairs.map(([k]) => `<figure><img src="${r.previews[k].image}" alt="${esc(r.previews[k].label)}"><figcaption>${esc(r.previews[k].label.split(' (')[0])}</figcaption></figure>`).join('')}</div>
          <div style="margin-top:18px">${pairs.map(([k, list]) => `<p style="margin-top:8px"><b>${esc(r.previews[k].label.split(' (')[0])}:</b> ${list.length ? list.map(x => `<span style="white-space:nowrap"><i class="dot" style="background:${x.a};width:18px;height:18px;vertical-align:-4px"></i> vs <i class="dot" style="background:${x.b};width:18px;height:18px;vertical-align:-4px"></i> (ΔE ${x.delta_e_normal} → ${x.delta_e_simulated})</span>`).join(' · ') : 'tidak ada pasangan palet yang runtuh.'}</p>`).join('')}</div></section>`;
      window.VC.chartDefaults();
      upCharts.push(new Chart(document.getElementById('uHist'), { type: 'line', data: { labels: Array.from({ length: 16 }, (_, i) => i * 16), datasets: [
        { label: 'R', data: r.histograms_percent.red, borderColor: '#c4506c', pointRadius: 0, tension: .3 },
        { label: 'G', data: r.histograms_percent.green, borderColor: '#6fa57e', pointRadius: 0, tension: .3 },
        { label: 'B', data: r.histograms_percent.blue, borderColor: '#7d68b4', pointRadius: 0, tension: .3 }] }, options: { maintainAspectRatio: false } }));
    } catch (e) { status.textContent = e.message; }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
