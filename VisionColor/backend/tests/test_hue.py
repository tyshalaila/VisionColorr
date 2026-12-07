import random

import pytest

from utils.hue_test import analyze_order, generate_caps, predicted_confusions


def test_caps_are_in_gamut_and_ordered():
    caps = generate_caps()
    assert len(caps) == 15
    assert all(c["hex"].startswith("#") and len(c["hex"]) == 7 for c in caps)
    assert [c["index"] for c in caps] == list(range(15))


def test_perfect_and_reversed_orders():
    assert analyze_order(list(range(15)))["total_error_score"] == 0
    rev = analyze_order(list(reversed(range(15))))
    assert rev["inversions"] == 15 * 14 // 2


def test_random_order_scores_worse_than_perfect():
    o = list(range(15)); random.Random(3).shuffle(o)
    assert analyze_order(o)["total_error_score"] > 10


def test_invalid_order_rejected():
    with pytest.raises(ValueError):
        analyze_order([0, 1, 1])


def test_predicted_confusions_exist_for_red_green_types():
    c = predicted_confusions()
    assert len(c["deuteranopia"]) > 0 and len(c["protanopia"]) > 0
