
const { api, participantId, esc } = window.VC;

const ishiharaContainer = document.getElementById("ishiharaHistory");
const hueContainer = document.getElementById("hueHistory");

function formatDate(value) {
  if (!value) return "Tanggal tidak tersedia";

  const date = new Date(value.replace(" ", "T"));

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderIshihara(items) {
  if (!items.length) {
    ishiharaContainer.innerHTML =
      "<p>Belum ada riwayat tes Ishihara yang tersimpan.</p>";
    return;
  }

  ishiharaContainer.innerHTML = items.map(item => `
    <article class="history-card">
      <div>
        <h3>Tes Ishihara</h3>
        <p>${esc(formatDate(item.created_at))}</p>
      </div>

      <div class="history-result">
        <strong>${item.score ?? 0} / ${item.total ?? 0}</strong>
        <span>${esc(item.category || "Hasil tersedia")}</span>
      </div>
    </article>
  `).join("");
}

function renderHue(items) {
  if (!items.length) {
    hueContainer.innerHTML =
      "<p>Belum ada riwayat tes Hue Arrangement.</p>";
    return;
  }

  hueContainer.innerHTML = items.map(item => `
    <article class="history-card">
      <div>
        <h3>Hue Arrangement</h3>
        <p>${esc(formatDate(item.created_at))}</p>
      </div>

      <div class="history-result">
        <strong>${item.total_error_score ?? 0}</strong>
        <span>Skor kesalahan urutan</span>
      </div>
    </article>
  `).join("");
}

async function loadHistory() {
  try {
    const id = participantId();
    const result = await api(`/api/history/${encodeURIComponent(id)}`);

    if (result.status !== "success") {
      throw new Error("Riwayat tidak dapat dimuat.");
    }

    const ishihara = result.ishihara || [];
    const hue = result.hue || [];

    document.getElementById("totalIshihara").textContent =
      ishihara.length;

    document.getElementById("totalHue").textContent =
      hue.length;

    document.getElementById("lastTest").textContent =
      ishihara.length
        ? formatDate(ishihara[0].created_at)
        : "Belum ada";

    renderIshihara(ishihara);
    renderHue(hue);

  } catch (error) {
    ishiharaContainer.innerHTML =
      "<p>Riwayat belum dapat dimuat. Pastikan backend VisionColor sedang berjalan.</p>";

    hueContainer.innerHTML = "";
    console.error(error);
  }
}

document.addEventListener("DOMContentLoaded", loadHistory);
