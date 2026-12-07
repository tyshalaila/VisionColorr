import json

import config
from utils.plate_profile import profile_plate
from utils.segmentation import load_plate, stimulus_mask


def test_alpha_is_used_for_rgba_plates():
    plate = load_plate(config.PLATES_DIR / "Ishihara_74.png")
    assert plate.has_alpha
    share = stimulus_mask(plate).mean()
    # Versi lama melaporkan ~94% karena membaca RGB tersembunyi di area transparan.
    assert share < 0.6


def test_plate_without_alpha_removes_outer_background_and_gaps():
    plate = load_plate(config.PLATES_DIR / "Ishihara_96.png")
    assert not plate.has_alpha
    assert 0.2 < stimulus_mask(plate).mean() < 0.6


def test_profile_fields_and_ranges():
    profile, _ = profile_plate(config.PLATES_DIR / "Ishihara_42.png", "Ishihara_42", "42")
    fg = profile["figure_ground"]
    assert 5 < fg["figure_share_of_stimulus"] < 60
    assert fg["delta_e_2000"] > 10
    for kind in ("protanopia", "deuteranopia", "tritanopia", "achromatopsia"):
        assert kind in profile["simulations"]
    assert profile["probe_axis"] in {"merah–hijau", "biru–kuning", "campuran", "tidak spesifik"}


def test_profile_is_deterministic():
    p = config.PLATES_DIR / "Ishihara_12.png"
    a, _ = profile_plate(p, "x", "12")
    b, _ = profile_plate(p, "x", "12")
    assert a["figure_ground"] == b["figure_ground"]
    assert a["simulations"] == b["simulations"]


def test_saved_profiles_cover_all_plates():
    data = json.loads(config.PLATE_PROFILES_JSON.read_text(encoding="utf-8"))
    assert {p["plate_id"] for p in data["plates"]} == set(config.PLATE_INDEX)
