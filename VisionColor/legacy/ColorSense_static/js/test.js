/* VisionColor — alur tes. Plate tidak pernah dianimasikan atau difilter. */
(() => {
  const canvas = document.getElementById('plate-canvas');
  if (!canvas || !window.PLATES) return;

  const $ = (s, r = document) => r.querySelector(s);
  const P = window.PLATES, PAL = window.PLATE_PALETTES, N = P.length, S = 400;
  const KEY = 'visioncolor:test';
  const NONE = 'Tidak melihat angka'; // nilai lama dipertahankan; label tampil "Tidak melihat"

  /* ---------- Plate prosedural (algoritma & seed identik dengan versi lama) ---------- */
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const generate = i => {
    const out = document.createElement('canvas'); out.width = out.height = S;
    const ctx = out.getContext('2d');
    const m = document.createElement('canvas'); m.width = m.height = S;
    const mx = m.getContext('2d'); mx.font = '700 230px Inter, Arial, sans-serif'; mx.textAlign = 'center'; mx.textBaseline = 'middle';
    mx.fillText(P[i].answer, S / 2, S / 2 + 8);
    const d = mx.getImageData(0, 0, S, S).data, r = rng(i * 97 + 13), pal = PAL[P[i].palette], dots = [];
    for (let t = 0; t < 9000; t++) {
      const rad = 3 + r() * 7, a = r() * 6.283, q = Math.sqrt(r()) * (190 - rad), x = S / 2 + Math.cos(a) * q, y = S / 2 + Math.sin(a) * q;
      if (dots.every(o => (o[0] - x) ** 2 + (o[1] - y) ** 2 >= (o[2] + rad + 1) ** 2)) dots.push([x, y, rad]);
    }
    dots.forEach(([x, y, rad]) => {
      const c = d[((y | 0) * S + (x | 0)) * 4 + 3] > 128 ? pal.f : pal.b;
      ctx.fillStyle = c[(r() * c.length) | 0]; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.283); ctx.fill();
    });
    return out;
  };
  const fromImage = src => new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const out = document.createElement('canvas'); out.width = out.height = S;
      const k = Math.min(S / img.naturalWidth, S / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      out.getContext('2d').drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      ok(out);
    };
    img.onerror = () => fail(new Error('Gagal memuat plate: ' + src));
    img.src = src;
  });

  // Plate disiapkan sebelum ditampilkan agar pergantian soal instan.
  // Gambar (src) dimuat paralel; plate prosedural dibuat satu per satu saat browser senggang.
  const cache = [];
  const plateFor = i => cache[i] || (cache[i] = generate(i));
  const fontReady = (document.fonts ? document.fonts.load('700 230px Inter') : Promise.resolve()).catch(() => {});
  const ready = fontReady.then(() => Promise.all(P.map((p, i) => p.src && fromImage(p.src).then(c => { cache[i] = c; }))));
  const idle = window.requestIdleCallback || (f => setTimeout(f, 60));
  const warm = k => k < N && idle(() => { if (!P[k].src) plateFor(k); warm(k + 1); });

  /* ---------- State sesi ---------- */
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } };
  const blank = () => ({ i: 0, answers: Array(N).fill(null), done: false });
  let st = load();
  if (!st || !Array.isArray(st.answers) || st.answers.length !== N) st = blank();
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(st)); } catch { /* mode privat: jawaban tetap tersimpan di memori */ } };

  /* ---------- Elemen ---------- */
  const shell = $('#test-shell'), done = $('#test-done');
  const form = $('.answer-form'), opts = $('#answer-options'), err = $('#answer-error');
  const prev = $('#btn-prev'), next = $('#btn-next'), finish = $('#btn-finish');
  const label = $('#progress-label'), prog = $('.test-progress'), segs = $('#progress-segments');
  const result = $('#result'), resultBody = $('#result-body');
  const ctx = canvas.getContext('2d');
  let plates = false; // true setelah font & gambar plate siap

  segs.innerHTML = P.map(() => '<li></li>').join('');

  const optionsFor = i => {
    const rr = rng(i + 7), list = [P[i].answer, ...P[i].options];
    list.sort(() => rr() - .5); // urutan acak terkunci seed (sama dengan versi lama)
    list.push(NONE);
    return list;
  };

  const render = () => {
    const i = st.i;
    if (plates) { ctx.clearRect(0, 0, S, S); ctx.drawImage(plateFor(i), 0, 0); }
    canvas.setAttribute('aria-label', `Plate tes ${i + 1} dari ${N}`);
    opts.innerHTML = optionsFor(i).map((v, k) => `
      <label class="answer-option">
        <input type="radio" name="answer" value="${v}" ${st.answers[i] === v ? 'checked' : ''} ${k === 0 ? 'aria-describedby="answer-error"' : ''}>
        <span class="answer-mark" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span>
        <span class="answer-text">${v === NONE ? 'Tidak melihat' : v}</span>
      </label>`).join('');
    label.textContent = `Soal ${i + 1} dari ${N}`;
    prog.setAttribute('aria-valuenow', i + 1);
    prog.setAttribute('aria-valuetext', `Soal ${i + 1} dari ${N}`);
    [...segs.children].forEach((li, k) => {
      li.classList.toggle('is-answered', st.answers[k] !== null);
      li.classList.toggle('is-current', k === i);
    });
    prev.disabled = i === 0;
    next.hidden = i === N - 1;
    finish.hidden = i !== N - 1;
    clearError();
  };

  const clearError = () => { err.hidden = true; err.textContent = ''; form.classList.remove('is-invalid'); };
  const showError = () => {
    err.textContent = 'Pilih salah satu jawaban terlebih dahulu. Jika kamu tidak melihat angka, pilih “Tidak melihat”.';
    err.hidden = false;
    form.classList.remove('is-invalid'); void form.offsetWidth; // ulangi animasi getar
    form.classList.add('is-invalid');
    $('input', opts).focus();
  };

  opts.addEventListener('change', e => {
    st.answers[st.i] = e.target.value; save(); clearError();
    segs.children[st.i].classList.add('is-answered');
  });

  const go = d => { st.i = Math.max(0, Math.min(N - 1, st.i + d)); save(); render(); };
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => (st.answers[st.i] === null ? showError() : go(1)));
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (st.i < N - 1) return next.click(); // Enter di soal tengah = Berikutnya
    if (st.answers[st.i] === null) return showError();
    const missing = st.answers.findIndex(a => a === null);
    if (missing !== -1) { st.i = missing; save(); render(); return showError(); }
    st.done = true; save(); showResult(true);
  });

  /* ---------- Hasil ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const showResult = jump => {
    const score = st.answers.filter((a, i) => a === P[i].answer).length;
    resultBody.innerHTML = `
      <p class="result-score"><span class="result-num">${score}</span><span class="result-of">dari ${N}</span></p>
      <p class="result-caption">jawaban sesuai dengan kunci jawaban tes ini.</p>
      <table class="result-table">
        <caption class="sr-only">Ringkasan jawaban per soal</caption>
        <thead><tr><th scope="col">Soal</th><th scope="col">Jawabanmu</th><th scope="col">Keterangan</th></tr></thead>
        <tbody>${st.answers.map((a, i) => {
          const ok = a === P[i].answer;
          return `<tr><th scope="row">${String(i + 1).padStart(2, '0')}</th><td>${esc(a === NONE ? 'Tidak melihat' : a)}</td>
            <td><span class="result-flag ${ok ? 'is-match' : 'is-diff'}"><span aria-hidden="true">${ok ? '=' : '≠'}</span> ${ok ? 'Sesuai kunci' : 'Berbeda dari kunci'}</span></td></tr>`;
        }).join('')}</tbody>
      </table>`;
    shell.hidden = true; done.hidden = false; result.hidden = false;
    window.csRefresh && window.csRefresh();
    if (jump) {
      window.csScrollTo ? window.csScrollTo(result) : result.scrollIntoView();
      setTimeout(() => $('#result-title').focus({ preventScroll: true }), 50);
    }
  };

  const restart = () => {
    st = blank(); save();
    shell.hidden = false; done.hidden = true; result.hidden = true;
    render();
    window.csRefresh && window.csRefresh();
    const t = document.getElementById('test');
    window.csScrollTo ? window.csScrollTo(t) : t.scrollIntoView();
    $('#progress-label').focus({ preventScroll: true });
  };
  document.querySelectorAll('[data-restart]').forEach(b => b.addEventListener('click', restart));

  ready.then(() => {
    plates = true;
    canvas.closest('.test-plate').removeAttribute('aria-busy');
    warm(0);
    if (st.done) showResult(false); else render();
  }, e => {
    console.error(e);
    $('#plate-error').hidden = false;
  });
  render(); // kontrol langsung tampil; plate digambar begitu siap
})();
