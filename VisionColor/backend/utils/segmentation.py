"""
VisionColor — pemuatan dan segmentasi stimulus Ishihara.

Temuan audit yang mendasari modul ini
-------------------------------------
Lima dari enam plate adalah PNG RGBA. Area transparan (alpha = 0) pada plate
tersebut menyimpan nilai RGB sisa yang TIDAK pernah dilihat peserta (misalnya
pada Ishihara_74 sekitar 51% piksel). Segmentasi lama memakai cv2.imread tanpa
alpha dan ambang HSV tetap, sehingga:
  * piksel tersembunyi ikut dianalisis (colored_percentage Ishihara_74 = 93,96%
    adalah artefak), dan
  * titik-titik abu-abu pada Ishihara_42 ikut terbuang karena saturasinya rendah.

Pendekatan baru
---------------
  1. Plate dimuat dengan alpha, lalu diubah ke resolusi analisis tetap
     (default 480 px sisi terpanjang) agar fitur antarplate sebanding.
  2. Jika ada alpha: piksel stimulus = alpha penuh (>= 0,98). Tepi anti-alias
     dibuang agar warnanya tidak bercampur dengan latar.
  3. Jika tidak ada alpha (Ishihara_96): latar luar diduga dari warna tepi
     gambar, dan celah putih antartitik dibuang lewat kriteria L* tinggi &
     kroma rendah di CIELAB.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from .color_science import delta_e_76, rgb_to_lab

DEFAULT_SIZE = 480


@dataclass
class Plate:
    path: Path
    rgb: np.ndarray                 # uint8 (H, W, 3), RGB
    alpha: np.ndarray | None        # float32 (H, W) 0-1, atau None
    original_size: tuple            # (tinggi, lebar) file asli

    @property
    def has_alpha(self) -> bool:
        return self.alpha is not None

    @property
    def shape(self):
        return self.rgb.shape[:2]


def load_plate(image_path, size: int = DEFAULT_SIZE) -> Plate:
    """Muat gambar (dengan alpha bila ada) dan ubah ke resolusi analisis."""
    path = Path(image_path)
    raw = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)

    if raw is None:
        raise FileNotFoundError(f"Gambar tidak ditemukan atau tidak terbaca: {path}")

    if raw.ndim == 2:
        raw = cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR)

    original_size = raw.shape[:2]
    alpha = None

    if raw.shape[2] == 4:
        alpha = raw[:, :, 3].astype(np.float32) / 255.0
        bgr = raw[:, :, :3]
    else:
        bgr = raw

    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    scale = size / max(rgb.shape[:2])

    if abs(scale - 1.0) > 1e-6:
        interpolation = cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC
        rgb = cv2.resize(rgb, None, fx=scale, fy=scale, interpolation=interpolation)
        if alpha is not None:
            alpha = cv2.resize(alpha, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_AREA)

    return Plate(path=path, rgb=rgb, alpha=alpha, original_size=original_size)


def stimulus_mask(plate: Plate) -> np.ndarray:
    """Mask boolean piksel yang benar-benar merupakan titik stimulus."""
    if plate.has_alpha:
        mask = plate.alpha >= 0.98
    else:
        lab = rgb_to_lab(plate.rgb)
        chroma = np.hypot(lab[..., 1], lab[..., 2])
        white_gap = (lab[..., 0] > 95.0) & (chroma < 6.0)

        border = np.concatenate([
            plate.rgb[:3].reshape(-1, 3),
            plate.rgb[-3:].reshape(-1, 3),
            plate.rgb[:, :3].reshape(-1, 3),
            plate.rgb[:, -3:].reshape(-1, 3),
        ])
        outer_color = np.median(border, axis=0)
        outer = delta_e_76(lab, rgb_to_lab(outer_color)) < 6.0
        mask = ~(white_gap | outer)

    mask = mask.astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    return mask.astype(bool)


def denoise(rgb: np.ndarray) -> np.ndarray:
    """Penghalusan ringan penjaga tepi untuk menekan artefak kompresi."""
    return cv2.bilateralFilter(rgb, d=5, sigmaColor=18, sigmaSpace=5)


def segment_ishihara(image_path, output_dir=None):
    """
    Segmentasi stimulus dan ringkasan statistik warna.

    Kompatibel dengan versi lama (kunci hasil sama). Perbedaannya: alpha-aware
    dan statistik dihitung pada resolusi analisis tetap. `output_dir` bersifat
    opsional; bila diisi, mask dan citra tersegmentasi disimpan di sana.
    """
    plate = load_plate(image_path)
    mask = stimulus_mask(plate)

    if not mask.any():
        raise ValueError("Tidak ditemukan area stimulus.")

    rgb_pixels = plate.rgb[mask].astype(np.float64)
    lab_pixels = rgb_to_lab(rgb_pixels)

    if output_dir is not None:
        out = Path(output_dir)
        out.mkdir(parents=True, exist_ok=True)
        name = Path(image_path).stem
        cv2.imwrite(str(out / f"{name}_mask.png"), mask.astype(np.uint8) * 255)
        segmented = np.where(mask[..., None], plate.rgb, 255).astype(np.uint8)
        cv2.imwrite(str(out / f"{name}_segmented.png"), cv2.cvtColor(segmented, cv2.COLOR_RGB2BGR))

    original_total = int(plate.original_size[0] * plate.original_size[1])
    fraction = float(mask.mean())

    return {
        "total_pixels": original_total,
        "colored_pixels": int(round(fraction * original_total)),
        "colored_percentage": round(fraction * 100, 2),
        "rgb_mean": rgb_pixels.mean(axis=0).round(2).tolist(),
        "lab_mean": lab_pixels.mean(axis=0).round(2).tolist(),
        "lab_std": lab_pixels.std(axis=0).round(2).tolist(),
        "has_alpha": plate.has_alpha,
    }
