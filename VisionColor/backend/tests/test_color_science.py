import cv2
import numpy as np

from utils.color_science import (
    delta_e_2000, delta_e_76, lab_to_rgb, rgb_to_lab, simulate_cvd, hex_to_rgb, rgb_to_hex,
)

# Pasangan uji resmi Sharma, Wu & Dalal (2005)
SHARMA = [
    ((50.0, 2.6772, -79.7751), (50.0, 0.0, -82.7485), 2.0425),
    ((50.0, 3.1571, -77.2803), (50.0, 0.0, -82.7485), 2.8615),
    ((50.0, 2.8361, -74.0200), (50.0, 0.0, -82.7485), 3.4412),
    ((50.0, 2.5, 0.0), (50.0, 0.0, -2.5), 4.3065),
    ((50.0, 2.5, 0.0), (73.0, 25.0, -18.0), 27.1492),
    ((50.0, 2.5, 0.0), (61.0, -5.0, 29.0), 22.8977),
    ((50.0, 2.5, 0.0), (56.0, -27.0, -3.0), 31.9030),
    ((60.2574, -34.0099, 36.2677), (60.4626, -34.1751, 39.4387), 1.2644),
]


def test_ciede2000_matches_sharma_reference():
    for a, b, expected in SHARMA:
        assert abs(float(delta_e_2000(np.array(a), np.array(b))) - expected) < 1e-3


def test_known_lab_values():
    red = rgb_to_lab(np.array([255, 0, 0]))
    assert np.allclose(red, [53.2408, 80.0925, 67.2032], atol=0.01)
    assert np.allclose(rgb_to_lab(np.array([255, 255, 255])), [100, 0, 0], atol=1e-3)


def test_lab_roundtrip():
    rng = np.random.default_rng(0)
    rgb = rng.integers(0, 256, (500, 3))
    assert np.abs(lab_to_rgb(rgb_to_lab(rgb)) - rgb).max() < 1e-6


def test_close_to_opencv():
    rng = np.random.default_rng(1)
    img = rng.integers(0, 256, (32, 32, 3), dtype=np.uint8)
    ours = rgb_to_lab(img)
    cv = cv2.cvtColor(img, cv2.COLOR_RGB2LAB).astype(float)
    cv[..., 0] *= 100 / 255
    cv[..., 1:] -= 128
    assert np.abs(ours - cv).mean() < 0.5   # OpenCV 8-bit mengkuantisasi


def test_deltae_zero_for_same_and_symmetric():
    a, b = np.array([50, 10, 10.0]), np.array([60, -5, 20.0])
    assert float(delta_e_2000(a, a)) == 0
    assert abs(float(delta_e_2000(a, b)) - float(delta_e_2000(b, a))) < 1e-9
    assert float(delta_e_76(a, b)) > 0


def test_cvd_severity_zero_is_identity_and_gray_is_preserved():
    rgb = np.array([[200.0, 80.0, 40.0], [128, 128, 128]])
    assert np.allclose(simulate_cvd(rgb, "protanopia", 0.0), rgb, atol=1e-6)
    gray = np.array([128.0, 128.0, 128.0])
    for kind in ("protanopia", "deuteranopia", "tritanopia"):
        assert np.allclose(simulate_cvd(gray, kind), gray, atol=0.6)   # baris matriks berjumlah ~1


def test_achromatopsia_outputs_gray():
    out = simulate_cvd(np.array([220.0, 40.0, 90.0]), "achromatopsia")
    assert np.ptp(out) < 1e-6


def test_red_green_pair_collapses_under_deuteranopia():
    red, green = np.array([200.0, 60.0, 40.0]), np.array([120.0, 150.0, 40.0])
    normal = float(delta_e_2000(rgb_to_lab(red), rgb_to_lab(green)))
    sim = float(delta_e_2000(rgb_to_lab(simulate_cvd(red, "deuteranopia")), rgb_to_lab(simulate_cvd(green, "deuteranopia"))))
    assert sim < normal


def test_hex_helpers():
    assert rgb_to_hex(hex_to_rgb("#d2824a")) == "#d2824a"
    assert rgb_to_hex(hex_to_rgb("abc")) == "#aabbcc"
