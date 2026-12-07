"""
VisionColor — profil Computer Vision untuk stimulus Ishihara.

FUNGSI MODUL INI: mengkarakterisasi GAMBAR stimulus (bukan peserta).
Hasilnya adalah "profil plate" yang bersifat deterministik: hanya bergantung pada
piksel gambar, tidak pada jawaban siapa pun, dan tidak memakai label medis.

Alur
----
 1. Muat plate dengan alpha -> ambil piksel stimulus (segmentation.py).
 2. Ubah ke CIELAB. Cari pemisahan figure-ground TANPA label:
      k-means pada (a*, b*, 0,5 L*) dengan k = 2..4, lalu pilih klaster yang
      sebarannya paling terkelompok secara spasial (indeks segregasi tertinggi).
    Angka tersembunyi pada plate Ishihara adalah kelompok titik yang
    terkumpul membentuk bentuk, sedangkan klaster warna acak tersebar merata.
 3. Hitung kontras figure-ground (CIEDE2000, selisih L*/a*/b*).
 4. Simulasikan defisiensi warna (Machado 2009) pada piksel yang SAMA, lalu
    ukur seberapa besar kontras figure-ground bertahan ("retensi").
 5. Ukur apakah angka dapat dibaca dari kecerahan saja (isyarat luminans).

Keterbatasan yang jujur
-----------------------
 * Figure-ground diperkirakan secara unsupervised dan diperiksa secara visual
   (peta figure ditampilkan di halaman CV Lab). Tidak ada ground-truth bentuk
   angka yang ditandai manual, jadi tidak ada akurasi segmentasi yang dilaporkan.
 * Simulasi CVD adalah model, bukan pengukuran pada orang. Retensi rendah
   berarti "plate ini secara fisik sulit bagi tipe tersebut menurut model",
   bukan bukti bahwa seseorang mengalami kondisi itu.
"""

from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from sklearn.cluster import KMeans
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
from sklearn.metrics import roc_auc_score

from .color_science import (
    CVD_LABELS,
    delta_e_2000,
    lab_to_rgb,
    rgb_to_hex,
    rgb_to_lab,
    simulate_cvd,
)
from .segmentation import DEFAULT_SIZE, denoise, load_plate, stimulus_mask

SIMULATIONS = ["protanopia", "deuteranopia", "tritanopia", "achromatopsia"]
RANDOM_STATE = 42
SEGREGATION_WINDOW = 15

# Kriteria deskriptif (heuristik, tidak divalidasi klinis)
CRITERIA = {
    "reliability_high": {"segregation_min": 0.60, "delta_e_min": 15.0},
    "reliability_medium": {"segregation_min": 0.40, "delta_e_min": 10.0},
    "axis_loss_below": 0.60,
    "axis_keep_above": 0.75,
    "luminance_cue_above": 0.60,
    # Kekuatan skrining: ΔE00 figure-ground terkecil pada simulasi protan/deutan
    "strength_high_below": 10.0,
    "strength_medium_below": 20.0,
}


# ---------------------------------------------------------------------------
# Figure-ground tanpa label
# ---------------------------------------------------------------------------

def _segregation_index(indicator, mask_f, window=SEGREGATION_WINDOW):
    """Varians indikator yang dihaluskan / varians maksimum (p(1-p))."""
    p = float(indicator[mask_f > 0].mean())
    smooth = cv2.blur(indicator * mask_f, (window, window)) / np.maximum(
        cv2.blur(mask_f, (window, window)), 1e-3
    )
    return float(smooth[mask_f > 0].var() / (p * (1 - p) + 1e-9)), p


def estimate_figure_ground(lab, mask, ks=(2, 3, 4), min_share=0.06, max_share=0.60):
    """
    Kembalikan (figure_mask, info). Figure = klaster warna dengan koherensi
    spasial tertinggi; ground = piksel stimulus lainnya.
    """
    mask_f = mask.astype(np.float32)
    pixels = lab[mask]
    features = np.c_[pixels[:, 1], pixels[:, 2], 0.5 * pixels[:, 0]]

    best = None
    for k in ks:
        model = KMeans(k, n_init=5, random_state=RANDOM_STATE).fit(features)
        for cluster in range(k):
            indicator = np.zeros(mask.shape, np.float32)
            indicator[mask] = model.labels_ == cluster
            index, share = _segregation_index(indicator, mask_f)
            if not (min_share <= share <= max_share):
                continue
            if best is None or index > best["segregation"]:
                best = {"segregation": index, "k": k, "cluster": cluster,
                        "share": share, "indicator": indicator}

    if best is None:
        raise ValueError("Pemisahan figure-ground tidak dapat diperkirakan.")

    figure = best["indicator"] > 0
    # Tutup lubang kecil (mis. bintik putih pada Ishihara_96)
    figure_closed = cv2.morphologyEx(
        figure.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)
    ).astype(bool) & mask

    info = {
        "k": int(best["k"]),
        "segregation_index": round(best["segregation"], 3),
        "figure_share_of_stimulus": round(best["share"] * 100, 2),
    }
    return figure_closed, info


# ---------------------------------------------------------------------------
# Ukuran kontras
# ---------------------------------------------------------------------------

def _group_color(rgb_pixels):
    mean_rgb = rgb_pixels.astype(np.float64).mean(axis=0)
    return mean_rgb, rgb_to_lab(mean_rgb)


def _auc_lightness(lab_a, lab_b, rng, n=6000):
    """Keterpisahan kelompok dari L* saja: |2*AUC - 1| (0 = tak terpisah, 1 = sempurna)."""
    a = lab_a[rng.choice(len(lab_a), min(n, len(lab_a)), replace=False), 0]
    b = lab_b[rng.choice(len(lab_b), min(n, len(lab_b)), replace=False), 0]
    y = np.r_[np.ones(len(a)), np.zeros(len(b))]
    return float(abs(2 * roc_auc_score(y, np.r_[a, b]) - 1))


def _auc_lda(lab_a, lab_b, rng, n=6000):
    """Keterpisahan kelompok dari seluruh L*a*b* (LDA, in-sample, deskriptif)."""
    a = lab_a[rng.choice(len(lab_a), min(n, len(lab_a)), replace=False)]
    b = lab_b[rng.choice(len(lab_b), min(n, len(lab_b)), replace=False)]
    X = np.r_[a, b]
    y = np.r_[np.ones(len(a)), np.zeros(len(b))]
    lda = LinearDiscriminantAnalysis().fit(X, y)
    return float(roc_auc_score(y, lda.decision_function(X)))


def _classify_axis(retention):
    c = CRITERIA
    red_green = min(retention["protanopia"], retention["deuteranopia"])
    blue_yellow = retention["tritanopia"]

    if red_green < c["axis_loss_below"] and blue_yellow >= c["axis_keep_above"]:
        return "merah–hijau"
    if blue_yellow < c["axis_loss_below"] and red_green >= c["axis_keep_above"]:
        return "biru–kuning"
    if red_green < c["axis_loss_below"] and blue_yellow < c["axis_loss_below"]:
        return "campuran"
    if red_green >= c["axis_keep_above"] and blue_yellow >= c["axis_keep_above"]:
        return "tidak spesifik"
    return "campuran"


def _screening_strength(simulations):
    """
    Seberapa besar plate ini 'dipersulit' oleh simulasi merah-hijau.
    tinggi : kontras figure-ground runtuh (ΔE00 < 10) -> plate diskriminatif
    sedang : kontras menurun sebagian
    rendah : angka tetap terbaca pada simulasi -> berperilaku seperti plate
             kontrol/demonstrasi, bukan penguji yang kuat
    """
    c = CRITERIA
    worst = min(simulations["protanopia"]["delta_e_2000"],
                simulations["deuteranopia"]["delta_e_2000"])
    if worst < c["strength_high_below"]:
        return "tinggi"
    if worst < c["strength_medium_below"]:
        return "sedang"
    return "rendah"


def _reliability(segregation, delta_e):
    h, m = CRITERIA["reliability_high"], CRITERIA["reliability_medium"]
    if segregation >= h["segregation_min"] and delta_e >= h["delta_e_min"]:
        return "tinggi"
    if segregation >= m["segregation_min"] and delta_e >= m["delta_e_min"]:
        return "sedang"
    return "rendah"


# ---------------------------------------------------------------------------
# Profil lengkap satu plate
# ---------------------------------------------------------------------------

def profile_plate(image_path, plate_id=None, answer_key=None, with_visuals=False):
    """
    Hitung profil CV satu plate.
    Mengembalikan (profile_dict, visuals_dict). `visuals` hanya terisi bila
    with_visuals=True (array untuk disimpan sebagai gambar).
    """
    plate = load_plate(image_path, DEFAULT_SIZE)
    plate_id = plate_id or Path(image_path).stem
    mask = stimulus_mask(plate)
    clean_rgb = denoise(plate.rgb)
    lab = rgb_to_lab(clean_rgb)
    rng = np.random.default_rng(RANDOM_STATE)

    figure, fg_info = estimate_figure_ground(lab, mask)
    ground = mask & ~figure

    rgb_pixels = clean_rgb[mask].astype(np.float64)
    lab_pixels = lab[mask]

    # --- statistik warna (piksel stimulus saja) ---
    stats = {
        "rgb_mean": rgb_pixels.mean(axis=0).round(2).tolist(),
        "rgb_std": rgb_pixels.std(axis=0).round(2).tolist(),
        "lab_mean": lab_pixels.mean(axis=0).round(2).tolist(),
        "lab_std": lab_pixels.std(axis=0).round(2).tolist(),
    }

    histograms = {}
    for index, channel in enumerate(["red", "green", "blue"]):
        counts, _ = np.histogram(rgb_pixels[:, index], bins=16, range=(0, 256))
        histograms[channel] = (counts / counts.sum() * 100).round(3).tolist()

    # --- palet dominan ---
    sample = lab_pixels[rng.choice(len(lab_pixels), min(20000, len(lab_pixels)), replace=False)]
    palette_model = KMeans(5, n_init=4, random_state=RANDOM_STATE).fit(sample)
    labels = palette_model.predict(lab_pixels)
    share = np.bincount(labels, minlength=5) / len(labels) * 100
    palette = []
    for idx in np.argsort(-share):
        center = palette_model.cluster_centers_[idx]
        palette.append({
            "hex": rgb_to_hex(lab_to_rgb(center)),
            "lab": center.round(2).tolist(),
            "percent": round(float(share[idx]), 2),
        })

    # --- kontras figure-ground ---
    fg_rgb, fg_lab_mean = _group_color(clean_rgb[figure])
    gd_rgb, gd_lab_mean = _group_color(clean_rgb[ground])
    delta_e = float(delta_e_2000(fg_lab_mean, gd_lab_mean))
    d_l, d_a, d_b = (fg_lab_mean - gd_lab_mean).tolist()

    fg_lab_px, gd_lab_px = lab[figure], lab[ground]
    lum_sep = _auc_lightness(fg_lab_px, gd_lab_px, rng)
    chroma_diff = float(np.hypot(*fg_lab_mean[1:]) - np.hypot(*gd_lab_mean[1:]))

    # --- simulasi CVD pada piksel yang sama ---
    simulations = {}
    retention = {}
    sim_images = {}

    base_auc = _auc_lda(fg_lab_px, gd_lab_px, rng)

    for kind in SIMULATIONS:
        sim_rgb = np.clip(simulate_cvd(clean_rgb, kind), 0, 255)
        sim_lab = rgb_to_lab(sim_rgb)
        _, sim_fg_lab = _group_color(sim_rgb[figure])
        _, sim_gd_lab = _group_color(sim_rgb[ground])
        sim_de = float(delta_e_2000(sim_fg_lab, sim_gd_lab))
        ratio = sim_de / delta_e if delta_e > 0 else 0.0
        retention[kind] = ratio
        simulations[kind] = {
            "label": CVD_LABELS[kind],
            "delta_e_2000": round(sim_de, 2),
            "retention": round(ratio, 3),
            "pixel_separability_auc": round(
                _auc_lda(sim_lab[figure], sim_lab[ground], rng), 3
            ),
            "figure_hex": rgb_to_hex(simulate_cvd(fg_rgb, kind)),
            "ground_hex": rgb_to_hex(simulate_cvd(gd_rgb, kind)),
        }
        if with_visuals:
            sim_images[kind] = sim_rgb.astype(np.uint8)

    axis = _classify_axis(retention)

    profile = {
        "plate_id": plate_id,
        "answer_key": answer_key,
        "file": Path(image_path).name,
        "original_size": {"height": int(plate.original_size[0]), "width": int(plate.original_size[1])},
        "analysis_size": {"height": int(plate.shape[0]), "width": int(plate.shape[1])},
        "has_alpha": plate.has_alpha,
        "preprocessing": [
            "Pemuatan dengan channel alpha (piksel transparan tidak dianalisis)"
            if plate.has_alpha else
            "Latar luar & celah putih dibuang lewat kriteria CIELAB (tanpa alpha)",
            f"Resize ke {DEFAULT_SIZE}px sisi terpanjang (INTER_AREA)",
            "Bilateral filter ringan untuk menekan artefak kompresi",
            "Konversi sRGB → CIELAB (D65)",
        ],
        "stimulus": {
            "percent_of_image": round(float(mask.mean()) * 100, 2),
            "pixels_at_analysis_size": int(mask.sum()),
        },
        "color_stats": stats,
        "histograms_percent": histograms,
        "palette": palette,
        "figure_ground": {
            **fg_info,
            "reliability": _reliability(fg_info["segregation_index"], delta_e),
            "figure": {"hex": rgb_to_hex(fg_rgb), "lab_mean": fg_lab_mean.round(2).tolist()},
            "ground": {"hex": rgb_to_hex(gd_rgb), "lab_mean": gd_lab_mean.round(2).tolist()},
            "delta_e_2000": round(delta_e, 2),
            "delta_L": round(d_l, 2),
            "delta_a": round(d_a, 2),
            "delta_b": round(d_b, 2),
            "delta_chroma": round(chroma_diff, 2),
            "lightness_separability": round(lum_sep, 3),
            "pixel_separability_auc_normal": round(base_auc, 3),
        },
        "simulations": simulations,
        "probe_axis": axis,
        "screening_strength": _screening_strength(simulations),
        "luminance_cue": bool(lum_sep >= CRITERIA["luminance_cue_above"]),
        "criteria": CRITERIA,
        "scatter": {
            "figure": _sample_points(fg_lab_px, rng),
            "ground": _sample_points(gd_lab_px, rng),
        },
    }

    visuals = {}
    if with_visuals:
        visuals = {"plate": plate, "mask": mask, "figure": figure, "ground": ground,
                   "simulations": sim_images}
    return profile, visuals


def _sample_points(lab_pixels, rng, n=350):
    idx = rng.choice(len(lab_pixels), min(n, len(lab_pixels)), replace=False)
    return lab_pixels[idx].round(1).tolist()


# ---------------------------------------------------------------------------
# Penyimpanan gambar hasil CV
# ---------------------------------------------------------------------------

_IVORY = np.array([255, 249, 241], dtype=np.uint8)
_FIGURE_COLOR = np.array([128, 33, 62], dtype=np.uint8)     # soft burgundy
_GROUND_COLOR = np.array([247, 214, 200], dtype=np.uint8)   # blush/peach


def _composite(rgb, alpha):
    if alpha is None:
        return rgb
    a = np.clip(alpha, 0, 1)[..., None]
    return (rgb * a + _IVORY * (1 - a)).astype(np.uint8)


def save_visuals(plate_dir, visuals):
    """Simpan peta figure-ground, mask, dan simulasi CVD sebagai PNG."""
    plate_dir = Path(plate_dir)
    plate_dir.mkdir(parents=True, exist_ok=True)

    plate = visuals["plate"]
    mask, figure, ground = visuals["mask"], visuals["figure"], visuals["ground"]

    def write(name, rgb):
        cv2.imwrite(str(plate_dir / name), cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))

    base = np.tile(_IVORY, (*mask.shape, 1))
    base[ground] = _GROUND_COLOR
    base[figure] = _FIGURE_COLOR
    write("figure_map.png", base)

    stim = np.where(mask[..., None], 255, 0).astype(np.uint8)
    write("mask.png", np.repeat(stim, 3, axis=2))

    write("original.png", _composite(plate.rgb, plate.alpha))
    for kind, image in visuals["simulations"].items():
        write(f"sim_{kind}.png", _composite(image, plate.alpha))
