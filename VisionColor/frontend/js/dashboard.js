(() => {
  'use strict';
  const { api, esc, PALETTE: P } = window.VC;
  const charts = [];
  const mk = (id, cfg) => { const c = new Chart(document.getElementById(id), cfg); charts.push(c); return c; };
  const CATL = { tidak_terindikasi: 'Tidak terindikasi', perlu_tinjauan: 'Perlu dicek lanjut', indikasi_kuat: 'Indikasi kuat' };
  const pct = v => v == null ? '—' : Math.round(v * 100) + '%';

  async function load() {
    let d;
    try { d = await api('/api/dashboard'); } catch (e) {
      document.getElementById('kpis').innerHTML = `<div class="panel state" style="grid-column:1/-1">${esc(e.message)}</div>`; return;
    }
    document.getElementById('dataNotice').innerHTML = `<strong>Baca dengan hati-hati.</strong> ${esc(d.data_notice)}`;
    const r = d.ml.readiness;
    document.getElementById('kpis').innerHTML = [
      [d.totals.tests, 'tes tersimpan'], [d.totals.participants, 'peserta unik'],
      [d.mean_score == null ? '–' : d.mean_score.toFixed(1), `rata-rata skor dari ${d.score_distribution.total_plates}`],
      [r.labeled_participants, 'peserta berlabel referensi']
    ].map(([b, s]) => `<div class="panel kpi"><b>${b}</b><span>${s}</span></div>`).join('');

    mk('cScore', { type: 'bar', data: { labels: d.score_distribution.labels, datasets: [{ data: d.score_distribution.counts, backgroundColor: P.blush, borderColor: P.burgundy, borderWidth: 1.5, borderRadius: 8 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { title: { display: true, text: 'Jawaban sesuai kunci' } } } } });
    mk('cPlate', { type: 'bar', data: { labels: d.plate_accuracy.map(p => p.answer_key), datasets: [{ data: d.plate_accuracy.map(p => p.accuracy == null ? 0 : Math.round(p.accuracy * 100)), backgroundColor: P.lavender, borderRadius: 8 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } }, x: { title: { display: true, text: 'Angka pada plate' } } } } });
    const cats = Object.entries(d.category_distribution);
    if (cats.length) mk('cCat', { type: 'doughnut', data: { labels: cats.map(([k]) => CATL[k] || k), datasets: [{ data: cats.map(([, v]) => v), backgroundColor: [P.sage, P.peach, P.burgundy], borderWidth: 0 }] },
      options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom' } } } });
    else document.getElementById('cCat').parentElement.innerHTML = '<div class="state">Belum ada data.</div>';
    if (d.timeline.length) mk('cTime', { type: 'line', data: { labels: d.timeline.map(t => t.date), datasets: [{ data: d.timeline.map(t => t.count), borderColor: P.burgundy, backgroundColor: 'rgba(229,154,181,.3)', fill: true, tension: .3, pointRadius: 4 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
    else document.getElementById('cTime').parentElement.innerHTML = '<div class="state">Belum ada data.</div>';

    document.getElementById('plateRows').innerHTML = d.plate_accuracy.map(p => `<tr><td><b>${esc(p.plate_id)}</b></td><td class="num">${p.n}</td><td class="num">${p.correct} (${pct(p.accuracy)})</td><td class="num">${p.mean_rt_ms ? (p.mean_rt_ms / 1000).toFixed(1) + ' dtk' : '—'}</td><td>${esc(p.screening_strength || '—')} · ${esc(p.probe_axis || '—')}</td><td class="num">${p.figure_ground_delta_e ?? '—'}</td></tr>`).join('');
    renderML(d.ml);
  }

  function renderML(ml) {
    const r = ml.readiness, box = document.getElementById('mlBox');
    const need = r.min_participants_required, have = r.labeled_participants;
    const perClass = Object.entries(r.participants_per_class);
    let html = `<section class="panel"><h3>Kesiapan data</h3>
      <p class="panel-sub">Peserta berlabel referensi</p>
      <div class="meter" style="margin:10px 0 6px"><i style="width:${Math.min(100, have / need * 100)}%"></i></div>
      <p><b>${have}</b> dari minimal <b>${need}</b> peserta · minimal <b>${r.min_per_class_required}</b> per kelas</p>
      <p>${perClass.length ? 'Per kelas: ' + perClass.map(([k, v]) => `${esc(k)} ${v}`).join(', ') : 'Belum ada kelas berlabel.'}</p>
      ${r.ready ? '<span class="badge ok">Data memenuhi ambang</span>' : `<span class="badge warn">Belum cukup</span><ul style="margin:12px 0 0 18px;color:#6f5d75;font-size:14px;line-height:1.7">${r.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`}
    </section>
    <section class="panel panel--tint"><h3>Cara pipeline menjaga validitas</h3><ul class="steps" style="margin-top:14px">
      <li>Label dari pemeriksaan independen, bukan dari skor website.</li>
      <li>Validasi bersarang dipartisi per peserta agar tidak ada kebocoran antar-tes.</li>
      <li>Imputer dan scaler berada di dalam fold, bukan di seluruh data.</li>
      <li>Model harus mengalahkan aturan skor sederhana dan tebakan mayoritas.</li></ul></section>`;
    const rep = ml.report;
    if (rep && rep.status === 'selesai') {
      html += `<section class="panel" style="grid-column:1/-1"><h3>Hasil evaluasi (${esc(rep.generated_at)})</h3><p class="panel-sub">${esc(rep.design.validation)}</p>
        <div class="chart-box tall"><canvas id="cML"></canvas></div>
        <div class="note ${rep.beats_score_rule ? 'info' : ''}" style="margin-top:14px"><strong>Tafsiran.</strong> ${esc(rep.interpretation)}</div>
        <ul style="margin:12px 0 0 18px;font-size:13.5px;color:#6f5d75;line-height:1.7">${rep.caveats.map(c => `<li>${esc(c)}</li>`).join('')}</ul></section>`;
      box.innerHTML = html;
      const names = Object.keys(rep.results);
      mk('cML', { type: 'bar', data: { labels: names, datasets: [
        { label: 'Balanced accuracy', data: names.map(n => rep.results[n].balanced_accuracy), backgroundColor: P.burgundy, borderRadius: 6 },
        { label: 'F1 makro', data: names.map(n => rep.results[n].f1_macro), backgroundColor: P.lavender, borderRadius: 6 },
        { label: 'ROC AUC', data: names.map(n => rep.results[n].roc_auc ?? 0), backgroundColor: P.peach, borderRadius: 6 }] },
        options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 1 } } } });
    } else {
      html += `<section class="panel" style="grid-column:1/-1"><h3>Evaluasi model</h3><div class="state">Belum ada hasil evaluasi. Tidak ada akurasi KNN, SVM, atau Random Forest yang ditampilkan karena belum ada data berlabel yang memadai, dan angka tidak dikarang.</div></section>`;
      box.innerHTML = html;
    }
  }

  /* panel peneliti */
  const key = () => document.getElementById('akey').value;
  const st = t => { document.getElementById('astatus').textContent = t; };
  document.getElementById('aload').addEventListener('click', async () => {
    try {
      const r = await api('/api/admin/submissions', { headers: { 'X-Admin-Key': key() } });
      document.getElementById('arows').innerHTML = r.participants.map(p => `<tr data-pid="${esc(p.participant_id)}"><td title="${esc(p.participant_id)}">${esc(p.participant_id.slice(0, 8))}…</td><td class="num">${p.tests}</td><td>${esc(p.label || '—')}${p.source ? ' · ' + esc(p.source) : ''}</td>
        <td><select class="input" style="min-height:38px"><option value="normal">normal</option><option value="protan">protan</option><option value="deutan">deutan</option><option value="tritan">tritan</option><option value="merah_hijau">merah_hijau</option><option value="total">total</option></select></td>
        <td><input class="input" style="min-height:38px" placeholder="mis. Ishihara 38 oleh pemeriksa"></td><td><button class="button button-ghost button-sm">Simpan</button></td></tr>`).join('') || '<tr><td colspan="6" class="state">Belum ada peserta.</td></tr>';
      st(`${r.participants.length} peserta dimuat.`);
    } catch (e) { st(e.message); }
  });
  document.getElementById('arows').addEventListener('click', async e => {
    const btn = e.target.closest('button'); if (!btn) return;
    const tr = btn.closest('tr');
    try { await api('/api/admin/labels', { method: 'POST', headers: { 'X-Admin-Key': key() }, json: { participant_id: tr.dataset.pid, label: tr.querySelector('select').value, source: tr.querySelector('input').value } });
      st('Label disimpan.'); document.getElementById('aload').click(); } catch (er) { st(er.message); }
  });
  document.getElementById('atrain').addEventListener('click', async () => {
    st('Melatih…');
    try { const r = await api('/api/admin/train', { method: 'POST', headers: { 'X-Admin-Key': key() } });
      st(r.report.status === 'selesai' ? 'Evaluasi selesai.' : r.report.message); charts.forEach(c => c.destroy()); charts.length = 0; load(); } catch (er) { st(er.message); }
  });

  document.addEventListener('DOMContentLoaded', load);
})();
