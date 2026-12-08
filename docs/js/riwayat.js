(() => {
  'use strict';
  const { api, esc, participantId, PALETTE } = window.VC;
  const KEY = 'visioncolor:test-history';
  const CAT = { tidak_terindikasi: 'Tidak terindikasi', perlu_tinjauan: 'Perlu dicek lanjut', indikasi_kuat: 'Indikasi kuat' };
  let chart;
  const hist = () => { try { const h = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(h) ? h : []; } catch (_) { return []; } };
  const fmt = d => new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  function renderLocal() {
    const h = hist();
    document.getElementById('kTests').textContent = h.length;
    document.getElementById('kBest').textContent = h.length ? Math.max(...h.map(x => x.score)) : '–';
    document.getElementById('localRows').innerHTML = h.length ? h.map(x => `<tr><td>${fmt(x.date)}</td><td><b>${x.score} / ${x.total}</b></td><td>${esc(CAT[x.category] || '—')}</td><td class="num">${x.duration_ms ? Math.round(x.duration_ms / 1000) + ' dtk' : '—'}</td></tr>`).join('')
      : '<tr><td colspan="4" class="state">Belum ada riwayat tes.</td></tr>';
    const box = document.getElementById('trend').parentElement, empty = document.getElementById('trendEmpty');
    box.hidden = !h.length; empty.hidden = !!h.length;
    if (chart) chart.destroy();
    if (h.length) {
      const d = [...h].reverse();
      chart = new Chart(document.getElementById('trend'), { type: 'line',
        data: { labels: d.map(x => new Date(x.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })),
          datasets: [{ label: 'Skor', data: d.map(x => x.score), borderColor: PALETTE.burgundy, backgroundColor: 'rgba(229,154,181,.3)', fill: true, tension: .3, pointRadius: 5 }] },
        options: { maintainAspectRatio: false, scales: { y: { min: 0, max: d[0].total || 6, ticks: { stepSize: 1 } } }, plugins: { legend: { display: false } } } });
    }
  }

  async function renderServer() {
    const note = document.getElementById('serverNote'), rows = document.getElementById('serverRows');
    try {
      const r = await api('/api/history/' + encodeURIComponent(participantId()));
      const items = [...r.ishihara.map(x => ({ d: x.created_at, t: 'Ishihara', v: `${x.score} / ${x.total}` })),
        ...r.hue.map(x => ({ d: x.created_at, t: 'Hue (eksperimental)', v: `Skor kesalahan ${x.total_error_score}` }))].sort((a, b) => b.d.localeCompare(a.d));
      note.textContent = items.length ? `${items.length} entri tersimpan dengan ID acak perangkat ini.` : 'Belum ada yang dikirim ke server.';
      rows.innerHTML = items.length ? items.map(i => `<tr><td>${esc(i.d)}</td><td>${i.t}</td><td>${esc(i.v)}</td></tr>`).join('') : '<tr><td colspan="3" class="state">Kosong.</td></tr>';
    } catch (e) { note.textContent = e.message; rows.innerHTML = ''; }
  }

  document.getElementById('clearLocal').addEventListener('click', () => {
    if (!confirm('Hapus semua riwayat tes di perangkat ini?')) return;
    localStorage.removeItem(KEY); renderLocal();
    document.getElementById('actionStatus').textContent = 'Riwayat di perangkat dihapus.';
  });
  document.getElementById('clearServer').addEventListener('click', async () => {
    if (!confirm('Hapus semua data yang pernah kamu kirim ke server?')) return;
    try { const r = await api('/api/participant/' + encodeURIComponent(participantId()), { method: 'DELETE' });
      document.getElementById('actionStatus').textContent = `Terhapus: ${r.deleted.ishihara} tes Ishihara, ${r.deleted.hue} tes Hue.`; renderServer();
    } catch (e) { document.getElementById('actionStatus').textContent = e.message; }
  });
  document.addEventListener('DOMContentLoaded', () => { renderLocal(); renderServer(); });
})();
