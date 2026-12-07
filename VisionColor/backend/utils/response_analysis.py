"""
VisionColor — analisis RESPONS peserta pada tes Ishihara.

FUNGSI MODUL INI: menafsirkan jawaban peserta. Modul ini tidak membaca piksel
gambar. Satu-satunya hubungan dengan Computer Vision adalah memakai
`screening_strength` dan `probe_axis` dari profil plate (plate_profile.py) —
sifat plate yang dihitung dari gambar, bukan dari jawaban siapa pun.

Yang dihitung
-------------
 * skor (jumlah jawaban sesuai kunci) dan peluang skor sebesar itu terjadi
   jika peserta hanya menebak (binomial, p = 1 / jumlah pilihan);
 * jawaban "Tidak melihat angka" vs jawaban angka yang salah;
 * konsistensi pola dengan model CV: plate 'tinggi' (kontras runtuh pada
   simulasi merah-hijau) vs plate 'rendah' (tetap terbaca = kontrol);
 * waktu respons per plate bila tersedia.

Yang TIDAK dihitung
-------------------
 * jenis atau tingkat defisiensi (protan/deutan/tritan): enam plate ini
   semuanya menguji sumbu merah-hijau dan tidak memiliki jawaban diferensial.
 * diagnosis apa pun.

Kategori hasil memakai ambang heuristik yang BELUM divalidasi dengan data
berlabel klinis. Ambang dipusatkan di THRESHOLDS agar mudah dikalibrasi ulang.
"""

from __future__ import annotations

import json
from math import comb

import config

NO_NUMBER = config.NO_NUMBER_OPTION

# Ambang heuristik (jumlah jawaban sesuai kunci dari 6 plate)
THRESHOLDS = {
    "no_indication_min_correct": 5,     # 5-6 benar
    "follow_up_min_correct": 3,         # 3-4 benar
}

CATEGORY_TEXT = {
    "tidak_terindikasi": {
        "title": "Tidak terindikasi kesulitan",
        "summary": "Jawabanmu sesuai kunci pada hampir semua plate. Tidak ada indikasi kuat kesulitan membedakan merah–hijau pada tes singkat ini.",
    },
    "perlu_tinjauan": {
        "title": "Ada indikasi, perlu dicek lanjut",
        "summary": "Beberapa jawaban berbeda dari kunci. Ini bisa terjadi karena kesulitan membedakan warna, tetapi juga karena layar, cahaya, atau salah klik. Ulangi tes di kondisi yang baik dan pertimbangkan pemeriksaan oleh tenaga kesehatan mata.",
    },
    "indikasi_kuat": {
        "title": "Indikasi kuat, disarankan pemeriksaan",
        "summary": "Sebagian besar jawabanmu berbeda dari kunci. Ini bukan diagnosis. Pemeriksaan oleh dokter mata atau optometris diperlukan untuk memastikan.",
    },
}


def binomial_tail(correct: int, total: int, p: float) -> float:
    """P(X >= correct) untuk X ~ Binomial(total, p)."""
    return sum(comb(total, k) * p ** k * (1 - p) ** (total - k) for k in range(correct, total + 1))


def categorize(correct: int) -> str:
    if correct >= THRESHOLDS["no_indication_min_correct"]:
        return "tidak_terindikasi"
    if correct >= THRESHOLDS["follow_up_min_correct"]:
        return "perlu_tinjauan"
    return "indikasi_kuat"


def _load_profiles():
    try:
        with open(config.PLATE_PROFILES_JSON, encoding="utf-8") as handle:
            return {p["plate_id"]: p for p in json.load(handle)["plates"]}
    except FileNotFoundError:
        return {}


def validate_responses(responses):
    """Kembalikan pesan galat (str) atau None bila valid."""
    if not isinstance(responses, list) or len(responses) != len(config.PLATE_BANK):
        return f"Tes harus memiliki {len(config.PLATE_BANK)} respons."

    seen = set()
    for item in responses:
        if not isinstance(item, dict):
            return "Format respons tidak valid."
        plate_id, answer = item.get("plate_id"), item.get("answer")
        if plate_id not in config.PLATE_INDEX:
            return f"Plate tidak dikenal: {plate_id}"
        if plate_id in seen:
            return f"Plate dikirim lebih dari sekali: {plate_id}"
        seen.add(plate_id)
        if not isinstance(answer, str) or not answer.strip():
            return "Identitas gambar dan jawaban wajib diisi."
        allowed = set(config.PLATE_INDEX[plate_id]["options"]) | {config.PLATE_INDEX[plate_id]["answer"], NO_NUMBER}
        if answer not in allowed:
            return f"Jawaban tidak valid untuk {plate_id}."
        rt = item.get("response_time_ms")
        if rt is not None and (not isinstance(rt, (int, float)) or rt < 0 or rt > 3_600_000):
            return "Waktu respons tidak valid."
    return None


def analyze_responses(responses):
    """Nilai jawaban di server (kunci tidak dipercayakan ke klien) dan susun analisis."""
    profiles = _load_profiles()
    total = len(config.PLATE_BANK)
    guess_p = 1.0 / (len(config.PLATE_BANK[0]["options"]) + 2)   # 2 pengecoh + kunci + "tidak melihat"

    rows = []
    for item in responses:
        plate_id = item["plate_id"]
        plate = config.PLATE_INDEX[plate_id]
        profile = profiles.get(plate_id, {})
        correct = item["answer"] == plate["answer"]
        rows.append({
            "plate_id": plate_id,
            "answer": item["answer"],
            "answer_key": plate["answer"],
            "is_correct": correct,
            "no_number": item["answer"] == NO_NUMBER,
            "response_time_ms": item.get("response_time_ms"),
            "screening_strength": profile.get("screening_strength"),
            "probe_axis": profile.get("probe_axis"),
            "luminance_cue": profile.get("luminance_cue"),
            "figure_ground_delta_e": (profile.get("figure_ground") or {}).get("delta_e_2000"),
        })

    score = sum(r["is_correct"] for r in rows)
    category = categorize(score)
    chance = binomial_tail(score, total, guess_p)

    strong = [r for r in rows if r["screening_strength"] == "tinggi"]
    control = [r for r in rows if r["screening_strength"] == "rendah"]
    strong_missed = sum(not r["is_correct"] for r in strong)
    control_missed = sum(not r["is_correct"] for r in control)

    notes = []
    if control and control_missed and strong and strong_missed < len(strong):
        notes.append(
            "Plate yang tetap terbaca pada simulasi (plate kontrol) salah dijawab, "
            "padahal sebagian plate sulit dijawab benar. Pola ini kurang konsisten dengan "
            "kesulitan merah–hijau dan lebih mungkin karena salah klik, layar, atau menebak."
        )
    if strong and strong_missed == len(strong) and not control_missed:
        notes.append(
            "Semua plate yang kontrasnya runtuh pada simulasi merah–hijau dijawab berbeda dari kunci, "
            "sementara plate kontrol benar. Pola ini konsisten dengan kesulitan merah–hijau, tetapi bukan diagnosis."
        )
    if any(r["luminance_cue"] and not r["is_correct"] for r in rows):
        notes.append(
            "Salah satu plate yang salah dijawab memiliki isyarat kecerahan (angka bisa terbaca dari terang-gelap). "
            "Kesalahan di plate itu lebih sulit ditafsirkan."
        )
    no_number_count = sum(r["no_number"] for r in rows)
    if no_number_count:
        notes.append(f"{no_number_count} plate dijawab 'Tidak melihat angka'. Jawaban ini bukan tebakan angka yang salah.")

    times = [r["response_time_ms"] for r in rows if r["response_time_ms"] is not None]

    return {
        "score": score,
        "total": total,
        "category": category,
        "category_title": CATEGORY_TEXT[category]["title"],
        "summary": CATEGORY_TEXT[category]["summary"],
        "guess_probability": {
            "per_plate": round(guess_p, 3),
            "p_value_at_least_score": round(chance, 5),
            "meaning": f"Peluang menjawab benar ≥ {score} dari {total} plate hanya dengan menebak acak ≈ {chance * 100:.2f}%.",
        },
        "pattern": {
            "discriminative_plates": len(strong),
            "discriminative_missed": strong_missed,
            "control_like_plates": len(control),
            "control_like_missed": control_missed,
            "no_number_answers": no_number_count,
            "mean_response_time_ms": round(sum(times) / len(times)) if times else None,
        },
        "notes": notes,
        "scope": {
            "axis_probed": "merah–hijau",
            "can_estimate_type": False,
            "reason": "Keenam plate menguji sumbu merah–hijau dan tidak memiliki jawaban diferensial protan/deutan, "
                      "sehingga jenis dan tingkat defisiensi tidak dapat ditentukan. Sumbu biru–kuning tidak diuji.",
        },
        "thresholds": THRESHOLDS,
        "thresholds_validated": False,
        "disclaimer": "Hasil ini adalah skrining edukatif, bukan diagnosis medis.",
        "per_plate": rows,
    }
