"""
VisionColor — analisis gambar unggahan untuk halaman CV Lab.

Menerima byte gambar apa pun (PNG/JPG/WEBP), lalu menghasilkan:
  * statistik RGB & CIELAB, histogram RGB, palet dominan (k-means di Lab)
  * pratinjau simulasi CVD (base64 PNG)
  * pasangan warna palet yang MENJADI MIRIP setelah simulasi (potensi masalah
    aksesibilitas desain) — dihitung dengan CIEDE2000.

Fungsi ini untuk alat bantu/edukasi; tidak dipakai untuk menilai peserta tes.
"""

from __future__ import annotations

import base64

import cv2
import numpy as np
from sklearn.cluster import KMeans

from .color_science import (
    CVD_LABELS, delta_e_2000, lab_to_rgb, rgb_to_hex, rgb_to_lab, simulate_cvd,
)

MAX_SIDE = 360
ALLOWED_KINDS = ["protanopia", "deuteranopia", "tritanopia", "achromatopsia"]


def _encode_png(rgb):
    ok, buffer = cv2.imencode(".png", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    if not ok:
        raise ValueError("Gagal mengenkode gambar.")
    return "data:image/png;base64," + base64.b64encode(buffer).decode("ascii")


def decode_image(data: bytes):
    """Decode byte -> (rgb uint8, alpha float|None). Melempar ValueError bila bukan gambar."""
    array = np.frombuffer(data, dtype=np.uint8)
    raw = cv2.imdecode(array, cv2.IMREAD_UNCHANGED)
    if raw is None:
        raise ValueError("File bukan gambar yang dapat dibaca (gunakan PNG, JPG, atau WEBP).")
    if raw.ndim == 2:
        raw = cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR)
    alpha = None
    if raw.shape[2] == 4:
        alpha = raw[:, :, 3].astype(np.float32) / 255.0
        raw = raw[:, :, :3]
    rgb = cv2.cvtColor(raw, cv2.COLOR_BGR2RGB)
    scale = MAX_SIDE / max(rgb.shape[:2])
    if scale < 1:
        rgb = cv2.resize(rgb, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        if alpha is not None:
            alpha = cv2.resize(alpha, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_AREA)
    return rgb, alpha


def analyze_upload(data: bytes, palette_size: int = 5, confusion_threshold: float = 6.0):
    rgb, alpha = decode_image(data)
    valid = np.ones(rgb.shape[:2], bool) if alpha is None else alpha >= 0.5
    if valid.sum() < 50:
        raise ValueError("Gambar hampir seluruhnya transparan.")

    pixels = rgb[valid].astype(np.float64)
    lab = rgb_to_lab(pixels)

    rng = np.random.default_rng(42)
    sample = lab[rng.choice(len(lab), min(15000, len(lab)), replace=False)]
    k = int(min(palette_size, len(np.unique(sample.round(1), axis=0))))
    model = KMeans(k, n_init=4, random_state=42).fit(sample)
    share = np.bincount(model.predict(lab), minlength=k) / len(lab) * 100
    order = np.argsort(-share)
    centers = model.cluster_centers_[order]
    centers_rgb = np.clip(lab_to_rgb(centers), 0, 255)

    palette = [{"hex": rgb_to_hex(centers_rgb[i]), "lab": centers[i].round(1).tolist(),
                "percent": round(float(share[order[i]]), 1)} for i in range(k)]

    histograms = {}
    for index, name in enumerate(["red", "green", "blue"]):
        counts, _ = np.histogram(pixels[:, index], bins=16, range=(0, 256))
        histograms[name] = (counts / counts.sum() * 100).round(2).tolist()

    previews = {}
    confusable = {}
    for kind in ALLOWED_KINDS:
        sim = np.clip(simulate_cvd(rgb, kind), 0, 255).astype(np.uint8)
        if alpha is not None:
            sim = np.where(valid[..., None], sim, 255).astype(np.uint8)
        previews[kind] = {"label": CVD_LABELS[kind], "image": _encode_png(sim)}

        sim_centers = rgb_to_lab(np.clip(simulate_cvd(centers_rgb, kind), 0, 255))
        pairs = []
        for i in range(k):
            for j in range(i + 1, k):
                normal = float(delta_e_2000(centers[i], centers[j]))
                simulated = float(delta_e_2000(sim_centers[i], sim_centers[j]))
                if simulated < confusion_threshold <= normal:
                    pairs.append({"a": palette[i]["hex"], "b": palette[j]["hex"],
                                  "delta_e_normal": round(normal, 1),
                                  "delta_e_simulated": round(simulated, 1)})
        confusable[kind] = pairs

    height, width = rgb.shape[:2]
    return {
        "size": {"width": int(width), "height": int(height)},
        "has_alpha": alpha is not None,
        "original": _encode_png(rgb if alpha is None else np.where(valid[..., None], rgb, 255).astype(np.uint8)),
        "stats": {
            "rgb_mean": pixels.mean(axis=0).round(1).tolist(),
            "rgb_std": pixels.std(axis=0).round(1).tolist(),
            "lab_mean": lab.mean(axis=0).round(1).tolist(),
            "lab_std": lab.std(axis=0).round(1).tolist(),
        },
        "histograms_percent": histograms,
        "palette": palette,
        "previews": previews,
        "confusable_pairs": confusable,
        "confusion_threshold": confusion_threshold,
    }
