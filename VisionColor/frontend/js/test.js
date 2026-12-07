/* Tes Ishihara: intro -> 6 plate (dengan waktu respons) -> hasil + analisis server. */
(() => {
  'use strict';
  const { api, esc, participantId } = window.VC;
  const BANK = window.PLATE_BANK, NONE = window.NO_NUMBER_OPTION;
  const HISTORY_KEY = 'visioncolor:test-history';
  const stage = document.getElementById('stage');

  let index = 0, answers = [], times = [], choices = [], shownAt = 0, startedAt = 0, result = null, saved = false;

  const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const strengthText = { tinggi: 'plate penguji kuat', sedang: 'plate penguji sedang', rendah: 'plate kontrol' };

  function intro() {
    stage.innerHTML = `
      <div class="panel reveal">
        <span class="badge muted">Skrining edukatif</span>
        <h1 class="page-title" style="font-size:clamp(34px,4.6vw,54px)">Tes Ishihara <span class="accent">enam plate</span></h1>
        <p class="page-lead" style="font-size:15px">Kamu akan melihat enam pola titik berwarna. Pilih angka yang terlihat. Jika tidak ada angka yang terlihat, pilih “${NONE}”. Tidak ada jawaban yang perlu ditebak.</p>
        <ul class="checklist">
          <li>Matikan mode malam, filter cahaya biru, atau filter warna di perangkatmu.</li>
          <li>Atur kecerahan layar ke tingkat nyaman dan gunakan ruangan dengan cahaya cukup.</li>
          <li>Jika memakai kacamata atau lensa kontak, pakai seperti biasa.</li>
          <li>Jawab secara spontan. Waktu respons dicatat untuk analisis, bukan untuk menghukum.</li>
        </ul>
        <label class="check"><input type="checkbox" id="ready"> Filter warna di perangkatku sudah dimatikan.</label>
        <div class="btn-row" style="margin-top:24px">
          <button class="button button-primary" id="startBtn" disabled>Mulai tes <span>↗</span></button>
          <a class="text-link" href="riwayat.html"><span>Lihat riwayat</span></a>
        </div>
        <div class="note info" style="margin-top:24px"><strong>Batas tes ini.</strong> Keenam plate menguji sumbu merah–hijau saja. Tes ini tidak bisa menentukan jenis atau tingkat buta warna.</div>
      </div>`;
    window.VC.observeReveal(stage);
    const ready = document.getElementById('ready'), btn = document.getElementById('startBtn');
    ready.addEventListener('change', () => { btn.disabled = !ready.checked; });
    btn.addEventListener('click', start);
  }

  function start() {
    index = 0; saved = false; result = null;
    answers = Array(BANK.length).fill(null);
    times = Array(BANK.length).fill(null);
    choices = BANK.map(p => shuffle([...p.options, p.answer, NONE]));
    startedAt = performance.now();
    question();
  }

  function question() {
    const p = BANK[index], sel = answers[index];
    shownAt = performance.now();
    const last = index === BANK.length - 1;
    stage.innerHTML = `
      <div class="panel">
        <div class="test-top"><span>Plate</span><span><b>${String(index + 1).padStart(2, '0')}</b> / ${String(BANK.length).padStart(2, '0')}</span></div>
        <div class="test-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${BANK.length}" aria-valuenow="${index + 1}"><i style="width:${(index + 1) / BANK.length * 100}%"></i></div>
        <h1 class="block-title" style="margin-top:22px;text-align:center">Angka apa yang kamu lihat?</h1>
        <div class="plate-stage"><img src="assets/plates/${p.file}" alt="Pola titik berwarna nomor ${index + 1}" draggable="false"></div>
        <div class="options" role="group" aria-label="Pilihan jawaban">
          ${choices[index].map((o, i) => `<button type="button" class="option${o === NONE ? ' is-none' : ''}" data-answer="${esc(o)}" aria-pressed="${sel === o}"><kbd>${i + 1}</kbd>${esc(o)}</button>`).join('')}
        </div>
        <div class="test-nav">
          <button class="button button-ghost button-sm" id="prev" ${index === 0 ? 'disabled' : ''}>← Sebelumnya</button>
          <button class="button button-primary button-sm" id="next" ${sel === null ? 'disabled' : ''}>${last ? 'Lihat hasil' : 'Selanjutnya'} <span>↗</span></button>
        </div>
      </div>`;
    stage.querySelectorAll('.option').forEach(b => b.addEventListener('click', () => choose(b.dataset.answer)));
    document.getElementById('prev').addEventListener('click', () => { if (index > 0) { index--; question(); } });
    document.getElementById('next').addEventListener('click', advance);
  }

  function choose(value) {
    if (times[index] === null) times[index] = Math.round(performance.now() - shownAt);
    answers[index] = value;
    stage.querySelectorAll('.option').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.answer === value)));
    document.getElementById('next').disabled = false;
  }

  function advance() {
    if (answers[index] === null) return;
    if (index === BANK.length - 1) return finish();
    index++; question();
  }

  document.addEventListener('keydown', e => {
    if (!document.querySelector('.options')) return;
    if (/^[1-4]$/.test(e.key)) { const b = document.querySelectorAll('.option')[+e.key - 1]; if (b) choose(b.dataset.answer); }
    else if (e.key === 'Enter' && answers[index] !== null && document.activeElement.tagName !== 'BUTTON') advance();
  });

  function payload() {
    return BANK.map((p, i) => ({ plate_id: p.id, answer: answers[i], response_time_ms: times[i] }));
  }

  function localHistory() { try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY)); return Array.isArray(h) ? h : []; } catch (_) { return []; } }
  function saveLocal(score, total, category) {
    try {
      const h = localHistory();
      h.unshift({ date: new Date().toISOString(), score, total, category, duration_ms: Math.round(performance.now() - startedAt) });
      localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 30)));
    } catch (e) { console.warn('Riwayat tidak dapat disimpan', e); }
  }

  async function finish() {
    stage.innerHTML = `<div class="panel"><div class="state"><div class="spinner"></div>Menganalisis jawabanmu…</div></div>`;
    try {
      const r = await api('/api/analyze', { method: 'POST', json: { responses: payload() } });
      result = r.analysis;
      saveLocal(result.score, result.total, result.category);
      showResult(r.ml_prediction);
    } catch (err) {
      // Cadangan offline: nilai sederhana tanpa analisis mendalam
      const score = BANK.reduce((s, p, i) => s + (answers[i] === p.answer ? 1 : 0), 0);
      saveLocal(score, BANK.length, null);
      stage.innerHTML = `<div class="panel"><h1 class="block-title">Skor sementara: ${score} / ${BANK.length}</h1>
        <p style="margin-top:12px">${esc(err.message)}</p>
        <div class="note" style="margin-top:18px"><strong>Analisis mendalam tidak tersedia.</strong> Skor ini hanya kesesuaian dengan kunci jawaban dan bukan diagnosis.</div>
        <div class="btn-row" style="margin-top:22px"><button class="button button-primary" id="again">Ulangi tes <span>↗</span></button></div></div>`;
      document.getElementById('again').addEventListener('click', start);
    }
  }

  function showResult(ml) {
    const a = result, circ = 2 * Math.PI * 62, off = circ * (1 - a.score / a.total);
    const badge = { tidak_terindikasi: 'ok', perlu_tinjauan: 'warn', indikasi_kuat: 'bad' }[a.category];
    stage.innerHTML = `
      <div class="panel">
        <div class="result-head">
          <div class="score-ring"><svg viewBox="0 0 150 150"><circle class="track" cx="75" cy="75" r="62" fill="none" stroke-width="12"/><circle class="bar" cx="75" cy="75" r="62" fill="none" stroke-width="12" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" id="ringBar"/></svg><b>${a.score}<small>/ ${a.total}</small></b></div>
          <div style="flex:1;min-width:240px">
            <span class="badge ${badge}">${esc(a.category_title)}</span>
            <h1 class="block-title" style="margin-top:12px">${a.score} dari ${a.total} jawaban sesuai kunci</h1>
            <p style="margin-top:10px">${esc(a.summary)}</p>
          </div>
        </div>
        <p class="panel-sub" style="margin-top:18px">${esc(a.guess_probability.meaning)}</p>
      </div>

      <div class="panel" style="margin-top:20px">
        <h3>Jawaban per plate</h3>
        <div class="table-wrap"><table class="table"><thead><tr><th>Plate</th><th>Jawabanmu</th><th>Kunci</th><th>Status</th><th>Sifat plate (dari analisis gambar)</th><th class="num">Waktu</th></tr></thead><tbody>
        ${a.per_plate.map((r, i) => `<tr>
          <td><img class="plate-thumb" src="assets/plates/${BANK.find(b => b.id === r.plate_id).file}" alt="Plate ${i + 1}"></td>
          <td><b>${esc(r.answer)}</b></td><td>${esc(r.answer_key)}</td>
          <td><span class="badge ${r.is_correct ? 'ok' : 'bad'}">${r.is_correct ? 'Sesuai' : 'Berbeda'}</span></td>
          <td>${strengthText[r.screening_strength] || '—'}${r.luminance_cue ? ' · ada isyarat kecerahan' : ''}</td>
          <td class="num">${r.response_time_ms ? (r.response_time_ms / 1000).toFixed(1) + ' dtk' : '—'}</td></tr>`).join('')}
        </tbody></table></div>
        ${a.notes.length ? `<div class="note info" style="margin-top:16px"><strong>Catatan pola.</strong><ul style="margin:6px 0 0 18px">${a.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
      </div>

      <div class="panel panel--tint" style="margin-top:20px">
        <h3>Apa yang tidak bisa disimpulkan</h3>
        <p style="margin-top:8px">${esc(a.scope.reason)}</p>
        <p>Ambang kategori adalah aturan heuristik dan belum divalidasi dengan data berlabel klinis. ${esc(a.disclaimer)}</p>
        ${ml ? `<p><span class="badge muted">Eksperimental</span> Model ML (${esc(ml.model)}) memperkirakan kelas “${esc(ml.predicted_class)}”. Ini bukan diagnosis.</p>` : ''}
      </div>

      <div class="panel" style="margin-top:20px">
        <h3>Simpan untuk penelitian (opsional)</h3>
        <p style="margin:8px 0 14px">Jawaban dikirim tanpa nama atau email, memakai ID acak di perangkatmu. Kamu bisa menghapusnya kapan saja dari halaman Riwayat.</p>
        <label class="check"><input type="checkbox" id="consent"> Saya setuju mengirim enam jawaban dan waktu respons secara anonim ke server VisionColor.</label>
        <div class="btn-row" style="margin-top:16px"><button class="button button-burgundy button-sm" id="submitBtn" disabled>Kirim jawaban <span>↗</span></button></div>
        <p class="panel-sub" id="submitStatus" role="status" style="margin-top:12px"></p>
      </div>

      <div class="btn-row" style="margin-top:26px">
        <button class="button button-primary" id="again">Ulangi tes <span>↗</span></button>
        <a class="button button-ghost" href="riwayat.html">Riwayat <span>↗</span></a>
        <a class="button button-ghost" href="cv-lab.html">Lihat bagaimana sistem membaca plate <span>↗</span></a>
      </div>`;
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = document.getElementById('ringBar'); if (b) b.style.strokeDashoffset = off; }));
    document.getElementById('again').addEventListener('click', start);
    const consent = document.getElementById('consent'), btn = document.getElementById('submitBtn');
    consent.addEventListener('change', () => { btn.disabled = !consent.checked || saved; });
    btn.addEventListener('click', submit);
  }

  async function submit() {
    const btn = document.getElementById('submitBtn'), status = document.getElementById('submitStatus');
    btn.disabled = true; btn.textContent = 'Mengirim…';
    try {
      const r = await api('/api/submit-test', { method: 'POST', json: {
        consent: true, participant_id: participantId(), responses: payload(),
        duration_ms: Math.round(performance.now() - startedAt),
        client_meta: { viewport: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio }
      } });
      saved = true; btn.textContent = 'Jawaban terkirim ✓';
      status.textContent = 'Tersimpan. Kamu bisa menghapusnya dari halaman Riwayat.';
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Coba kirim lagi'; status.textContent = e.message;
    }
  }

  intro();
})();
