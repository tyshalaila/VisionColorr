"""
VisionColor — ilmu warna dasar (tanpa ketergantungan OpenCV).

Isi modul:
  * konversi sRGB <-> linear RGB <-> XYZ (D65) <-> CIELAB
  * selisih warna CIE76, CIE94, dan CIEDE2000 (vektorisasi NumPy)
  * simulasi defisiensi penglihatan warna (Machado, Oliveira & Fernandes, 2009)

Semua fungsi menerima array NumPy dengan sumbu terakhir berukuran 3.
Nilai RGB berada pada skala 0-255 (float atau uint8). Lab memakai skala CIELAB
standar: L* 0-100, a* dan b* kira-kira -128..127, iluminan D65.

Catatan penting: simulasi CVD bersifat pendekatan edukatif, bukan representasi
persis pengalaman visual seseorang, dan hasilnya bergantung pada kalibrasi layar.
"""

from __future__ import annotations

import numpy as np

# ---------------------------------------------------------------------------
# Konstanta
# ---------------------------------------------------------------------------

# Matriks sRGB (linear) -> XYZ, iluminan D65 (IEC 61966-2-1)
_RGB_TO_XYZ = np.array(
    [
        [0.4124564, 0.3575761, 0.1804375],
        [0.2126729, 0.7151522, 0.0721750],
        [0.0193339, 0.1191920, 0.9503041],
    ]
)
_XYZ_TO_RGB = np.linalg.inv(_RGB_TO_XYZ)

# Titik putih D65 (Y = 1)
_WHITE_D65 = np.array([0.95047, 1.00000, 1.08883])

_EPS = 216.0 / 24389.0      # (6/29)^3
_KAPPA = 24389.0 / 27.0     # (29/3)^3

# Matriks Machado et al. (2009), severity 1.0, dipakai pada RGB linear.
CVD_MATRICES = {
    "protanopia": np.array(
        [
            [0.152286, 1.052583, -0.204868],
            [0.114503, 0.786281, 0.099216],
            [-0.003882, -0.048116, 1.051998],
        ]
    ),
    "deuteranopia": np.array(
        [
            [0.367322, 0.860646, -0.227968],
            [0.280085, 0.672501, 0.047413],
            [-0.011820, 0.042940, 0.968881],
        ]
    ),
    "tritanopia": np.array(
        [
            [1.255528, -0.076749, -0.178779],
            [-0.078411, 0.930809, 0.147602],
            [0.004733, 0.691367, 0.303900],
        ]
    ),
}

# Monokromasi: luminans relatif Rec. 709 pada RGB linear.
_LUMA = np.array([0.2126, 0.7152, 0.0722])

CVD_LABELS = {
    "normal": "Penglihatan normal",
    "protanopia": "Protanopia (tanpa kerucut L/merah)",
    "deuteranopia": "Deuteranopia (tanpa kerucut M/hijau)",
    "tritanopia": "Tritanopia (tanpa kerucut S/biru)",
    "achromatopsia": "Akromatopsia (monokromasi)",
}


# ---------------------------------------------------------------------------
# Konversi ruang warna
# ---------------------------------------------------------------------------

def srgb_to_linear(rgb):
    """sRGB 0-255 -> linear RGB 0-1."""
    c = np.asarray(rgb, dtype=np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(linear):
    """Linear RGB 0-1 -> sRGB 0-255 (float, sudah di-clip)."""
    c = np.clip(np.asarray(linear, dtype=np.float64), 0.0, 1.0)
    s = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    return s * 255.0


def rgb_to_xyz(rgb):
    return srgb_to_linear(rgb) @ _RGB_TO_XYZ.T


def xyz_to_rgb(xyz):
    return linear_to_srgb(np.asarray(xyz, dtype=np.float64) @ _XYZ_TO_RGB.T)


def xyz_to_lab(xyz):
    t = np.asarray(xyz, dtype=np.float64) / _WHITE_D65
    f = np.where(t > _EPS, np.cbrt(t), (_KAPPA * t + 16.0) / 116.0)
    L = 116.0 * f[..., 1] - 16.0
    a = 500.0 * (f[..., 0] - f[..., 1])
    b = 200.0 * (f[..., 1] - f[..., 2])
    return np.stack([L, a, b], axis=-1)


def lab_to_xyz(lab):
    lab = np.asarray(lab, dtype=np.float64)
    fy = (lab[..., 0] + 16.0) / 116.0
    fx = fy + lab[..., 1] / 500.0
    fz = fy - lab[..., 2] / 200.0
    f = np.stack([fx, fy, fz], axis=-1)
    f3 = f ** 3
    t = np.where(f3 > _EPS, f3, (116.0 * f - 16.0) / _KAPPA)
    return t * _WHITE_D65


def rgb_to_lab(rgb):
    """sRGB 0-255 -> CIELAB (D65)."""
    return xyz_to_lab(rgb_to_xyz(rgb))


def lab_to_rgb(lab):
    """CIELAB (D65) -> sRGB 0-255 (float, di-clip)."""
    return xyz_to_rgb(lab_to_xyz(lab))


def lab_to_lch(lab):
    lab = np.asarray(lab, dtype=np.float64)
    c = np.hypot(lab[..., 1], lab[..., 2])
    h = np.degrees(np.arctan2(lab[..., 2], lab[..., 1])) % 360.0
    return np.stack([lab[..., 0], c, h], axis=-1)


def hex_to_rgb(value: str):
    value = value.strip().lstrip("#")
    if len(value) == 3:
        value = "".join(ch * 2 for ch in value)
    if len(value) != 6:
        raise ValueError("Kode warna harus berformat #RRGGBB.")
    return np.array([int(value[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)


def rgb_to_hex(rgb) -> str:
    r, g, b = (int(round(float(v))) for v in np.clip(rgb, 0, 255))
    return f"#{r:02x}{g:02x}{b:02x}"


# ---------------------------------------------------------------------------
# Selisih warna
# ---------------------------------------------------------------------------

def delta_e_76(lab1, lab2):
    """CIE76: jarak Euclidean pada CIELAB."""
    d = np.asarray(lab1, dtype=np.float64) - np.asarray(lab2, dtype=np.float64)
    return np.sqrt(np.sum(d * d, axis=-1))


def delta_e_94(lab1, lab2, kL=1.0, K1=0.045, K2=0.015):
    """CIE94 (aplikasi grafis)."""
    lab1 = np.asarray(lab1, dtype=np.float64)
    lab2 = np.asarray(lab2, dtype=np.float64)
    dL = lab1[..., 0] - lab2[..., 0]
    C1 = np.hypot(lab1[..., 1], lab1[..., 2])
    C2 = np.hypot(lab2[..., 1], lab2[..., 2])
    dC = C1 - C2
    da = lab1[..., 1] - lab2[..., 1]
    db = lab1[..., 2] - lab2[..., 2]
    dH2 = np.maximum(da * da + db * db - dC * dC, 0.0)
    sC = 1.0 + K1 * C1
    sH = 1.0 + K2 * C1
    return np.sqrt((dL / kL) ** 2 + (dC / sC) ** 2 + dH2 / (sH ** 2))


def delta_e_2000(lab1, lab2, kL=1.0, kC=1.0, kH=1.0):
    """CIEDE2000 mengikuti Sharma, Wu & Dalal (2005)."""
    lab1 = np.asarray(lab1, dtype=np.float64)
    lab2 = np.asarray(lab2, dtype=np.float64)
    L1, a1, b1 = lab1[..., 0], lab1[..., 1], lab1[..., 2]
    L2, a2, b2 = lab2[..., 0], lab2[..., 1], lab2[..., 2]

    C1 = np.hypot(a1, b1)
    C2 = np.hypot(a2, b2)
    Cbar = (C1 + C2) / 2.0
    G = 0.5 * (1.0 - np.sqrt(Cbar ** 7 / (Cbar ** 7 + 25.0 ** 7)))
    a1p = (1.0 + G) * a1
    a2p = (1.0 + G) * a2
    C1p = np.hypot(a1p, b1)
    C2p = np.hypot(a2p, b2)

    h1p = np.degrees(np.arctan2(b1, a1p)) % 360.0
    h2p = np.degrees(np.arctan2(b2, a2p)) % 360.0
    h1p = np.where((a1p == 0) & (b1 == 0), 0.0, h1p)
    h2p = np.where((a2p == 0) & (b2 == 0), 0.0, h2p)

    dLp = L2 - L1
    dCp = C2p - C1p

    dh = h2p - h1p
    dh = np.where(dh > 180.0, dh - 360.0, dh)
    dh = np.where(dh < -180.0, dh + 360.0, dh)
    dh = np.where(C1p * C2p == 0, 0.0, dh)
    dHp = 2.0 * np.sqrt(C1p * C2p) * np.sin(np.radians(dh) / 2.0)

    Lbarp = (L1 + L2) / 2.0
    Cbarp = (C1p + C2p) / 2.0

    hsum = h1p + h2p
    hbarp = np.where(
        np.abs(h1p - h2p) <= 180.0,
        hsum / 2.0,
        np.where(hsum < 360.0, (hsum + 360.0) / 2.0, (hsum - 360.0) / 2.0),
    )
    hbarp = np.where(C1p * C2p == 0, hsum, hbarp)

    T = (
        1.0
        - 0.17 * np.cos(np.radians(hbarp - 30.0))
        + 0.24 * np.cos(np.radians(2.0 * hbarp))
        + 0.32 * np.cos(np.radians(3.0 * hbarp + 6.0))
        - 0.20 * np.cos(np.radians(4.0 * hbarp - 63.0))
    )
    d_theta = 30.0 * np.exp(-(((hbarp - 275.0) / 25.0) ** 2))
    Rc = 2.0 * np.sqrt(Cbarp ** 7 / (Cbarp ** 7 + 25.0 ** 7))
    Sl = 1.0 + (0.015 * (Lbarp - 50.0) ** 2) / np.sqrt(20.0 + (Lbarp - 50.0) ** 2)
    Sc = 1.0 + 0.045 * Cbarp
    Sh = 1.0 + 0.015 * Cbarp * T
    Rt = -np.sin(np.radians(2.0 * d_theta)) * Rc

    return np.sqrt(
        (dLp / (kL * Sl)) ** 2
        + (dCp / (kC * Sc)) ** 2
        + (dHp / (kH * Sh)) ** 2
        + Rt * (dCp / (kC * Sc)) * (dHp / (kH * Sh))
    )


def describe_delta_e(value: float) -> str:
    """Interpretasi ringkas selisih warna (acuan umum, bukan standar klinis)."""
    if value < 1.0:
        return "Hampir tidak terlihat berbeda"
    if value < 2.0:
        return "Berbeda tipis, terlihat jika diamati dekat"
    if value < 10.0:
        return "Berbeda, terlihat sekilas"
    if value < 25.0:
        return "Berbeda jelas"
    if value < 50.0:
        return "Berbeda sangat jelas"
    return "Sangat kontras"


# ---------------------------------------------------------------------------
# Simulasi defisiensi penglihatan warna
# ---------------------------------------------------------------------------

def simulate_cvd(rgb, kind: str, severity: float = 1.0):
    """
    Simulasikan defisiensi warna pada array RGB (0-255, sumbu terakhir = 3).

    kind      : 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia'
    severity  : 0-1. Nilai 1 = matriks Machado penuh. Nilai antara memakai
                interpolasi linear terhadap matriks identitas (pendekatan untuk
                tipe anomali seperti protanomali/deuteranomali/tritanomali).
    Mengembalikan array float 0-255 dengan bentuk yang sama.
    """
    rgb = np.asarray(rgb, dtype=np.float64)
    if kind == "normal":
        return rgb.copy()
    severity = float(np.clip(severity, 0.0, 1.0))

    if kind == "achromatopsia":
        matrix = np.tile(_LUMA, (3, 1))
    elif kind in CVD_MATRICES:
        matrix = CVD_MATRICES[kind]
    else:
        raise ValueError(f"Jenis simulasi tidak dikenal: {kind}")

    matrix = (1.0 - severity) * np.eye(3) + severity * matrix
    linear = srgb_to_linear(rgb)
    return linear_to_srgb(linear @ matrix.T)
