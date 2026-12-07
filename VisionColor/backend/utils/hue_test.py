"""
VisionColor — Hue Arrangement (eksperimental).

PENTING: ini BUKAN Farnsworth D-15 / FM-100 klinis. Tes klinis memakai topi
warna Munsell fisik di bawah iluminasi terstandar; tampilan layar tidak
terkalibrasi. Modul ini membuat deret warna sendiri di CIELAB (L* dan C*
konstan, hue berurutan) agar urutan hue dapat dipelajari dan dianalisis secara
metodologis, tanpa mengklaim kesetaraan dengan tes klinis.

Keluaran analisis:
  * skor kesalahan total (TES): jumlah (|selisih posisi tetangga| - 1)
  * jumlah inversi (Kendall tau distance)
  * pasangan tertukar jauh ("crossing") beserta jarak hue-nya
  * kecocokan dengan prediksi pasangan membingungkan hasil SIMULASI CVD:
    dua warna disebut "membingungkan menurut model" jika ΔE00 setelah simulasi
    di bawah ambang. Peserta yang menukar pasangan itu mendapat kecocokan tinggi
    terhadap tipe tersebut. Ini deskriptif, bukan diagnosis.
"""

from __future__ import annotations

import numpy as np

from .color_science import delta_e_2000, lab_to_rgb, rgb_to_lab, rgb_to_hex, simulate_cvd

N_CAPS = 15            # sama dengan jumlah topi D-15, hanya sebagai ukuran
LIGHTNESS = 62.0
CHROMA = 38.0
HUE_START = 20.0       # derajat, titik awal deret (ujung merah muda)
HUE_SPAN = 320.0       # deret terbuka, bukan lingkaran penuh
CONFUSION_DELTA_E = 6.0


def generate_caps(n: int = N_CAPS):
    """Deret warna pada L*/C* konstan. Indeks 0 = pilot (acuan awal)."""
    hues = HUE_START + np.arange(n) * (HUE_SPAN / (n - 1))
    caps = []
    for index, hue in enumerate(hues):
        lab = np.array([LIGHTNESS, CHROMA * np.cos(np.radians(hue)), CHROMA * np.sin(np.radians(hue))])
        rgb = lab_to_rgb(lab)
        # Pastikan berada dalam gamut sRGB; bila tidak, turunkan kroma.
        scale = 1.0
        while (rgb.min() < 0 or rgb.max() > 255) and scale > 0.3:
            scale -= 0.05
            lab = np.array([LIGHTNESS, scale * CHROMA * np.cos(np.radians(hue)), scale * CHROMA * np.sin(np.radians(hue))])
            rgb = lab_to_rgb(lab)
        caps.append({
            "index": index,
            "hue_deg": round(float(hue % 360), 1),
            "lab": lab.round(2).tolist(),
            "hex": rgb_to_hex(rgb),
        })
    return caps


def predicted_confusions(caps=None, threshold: float = CONFUSION_DELTA_E):
    """Pasangan topi yang menjadi nyaris identik setelah simulasi tiap tipe CVD."""
    caps = caps or generate_caps()
    rgb = np.array([[int(c["hex"][i:i + 2], 16) for i in (1, 3, 5)] for c in caps], dtype=float)
    result = {}
    for kind in ("protanopia", "deuteranopia", "tritanopia"):
        sim_lab = rgb_to_lab(np.clip(simulate_cvd(rgb, kind), 0, 255))
        pairs = []
        for i in range(len(caps)):
            for j in range(i + 1, len(caps)):
                de = float(delta_e_2000(sim_lab[i], sim_lab[j]))
                if de < threshold:
                    pairs.append({"a": i, "b": j, "delta_e_sim": round(de, 2)})
        result[kind] = pairs
    return result


def _is_permutation(order, n):
    return isinstance(order, list) and len(order) == n and sorted(order) == list(range(n))


def analyze_order(order, caps=None):
    """
    `order` = daftar indeks topi sesuai urutan yang disusun peserta (posisi 0..n-1).
    Urutan benar adalah 0,1,2,...,n-1.
    """
    caps = caps or generate_caps()
    n = len(caps)
    if not _is_permutation(order, n):
        raise ValueError(f"Urutan harus permutasi dari 0..{n - 1}.")

    # Skor kesalahan total gaya D-15: selisih antar tetangga dalam urutan peserta
    tes = sum(abs(order[i] - order[i + 1]) - 1 for i in range(n - 1))
    perfect_tes = 0

    inversions = sum(1 for i in range(n) for j in range(i + 1, n) if order[i] > order[j])
    max_inv = n * (n - 1) // 2

    # Pasangan bersebelahan di jawaban peserta yang sebenarnya berjauhan di deret asli
    crossings = []
    for i in range(n - 1):
        gap = abs(order[i] - order[i + 1])
        if gap >= 3:
            crossings.append({"caps": [int(order[i]), int(order[i + 1])], "hue_gap_steps": int(gap)})

    # Kecocokan dengan pasangan membingungkan prediksi simulasi
    predicted = predicted_confusions(caps)
    adjacent_pairs = {tuple(sorted((order[i], order[i + 1]))) for i in range(n - 1)}
    fit = {}
    for kind, pairs in predicted.items():
        pair_set = {(p["a"], p["b"]) for p in pairs if abs(p["a"] - p["b"]) >= 2}
        hit = len(adjacent_pairs & pair_set)
        fit[kind] = {
            "predicted_confusable_pairs": len(pair_set),
            "participant_adjacent_pairs_matching": hit,
        }

    if tes == 0:
        verdict = "tertata_benar"
        text = "Urutan hue sesuai deret asli."
    elif tes <= 6 and not crossings:
        verdict = "salah_kecil"
        text = "Ada beberapa pertukaran kecil pada warna bertetangga. Ini umum dan belum menunjukkan pola."
    else:
        verdict = "salah_besar"
        text = "Ada pertukaran antarwarna yang berjauhan. Ulangi di kondisi layar dan cahaya baik sebelum menyimpulkan apa pun."

    return {
        "total_error_score": int(tes),
        "perfect_score": perfect_tes,
        "inversions": int(inversions),
        "inversion_ratio": round(inversions / max_inv, 3),
        "crossings": crossings,
        "verdict": verdict,
        "verdict_text": text,
        "model_fit": fit,
        "experimental": True,
        "disclaimer": "Tes eksperimental pada layar tidak terkalibrasi. Bukan Farnsworth D-15 klinis dan bukan diagnosis.",
    }
