import config
from utils.response_analysis import analyze_responses, binomial_tail, categorize, validate_responses, NO_NUMBER


def _responses(wrong=()):
    out = []
    for p in config.PLATE_BANK:
        ans = p["answer"] if p["id"] not in wrong else NO_NUMBER
        out.append({"plate_id": p["id"], "answer": ans, "response_time_ms": 900})
    return out


def test_all_correct():
    a = analyze_responses(_responses())
    assert a["score"] == 6 and a["category"] == "tidak_terindikasi"
    assert a["scope"]["can_estimate_type"] is False


def test_server_grades_not_client():
    r = _responses()
    for item in r:
        item["is_correct"] = True            # field palsu dari klien diabaikan
    r[0]["answer"] = NO_NUMBER
    assert analyze_responses(r)["score"] == 5


def test_categories():
    assert categorize(6) == categorize(5) == "tidak_terindikasi"
    assert categorize(4) == categorize(3) == "perlu_tinjauan"
    assert categorize(2) == categorize(0) == "indikasi_kuat"


def test_binomial_tail_basic():
    assert abs(binomial_tail(0, 6, 0.25) - 1.0) < 1e-12
    assert abs(binomial_tail(6, 6, 0.25) - 0.25 ** 6) < 1e-12


def test_control_plate_missed_but_hard_correct_is_flagged_inconsistent():
    a = analyze_responses(_responses(wrong={"Ishihara_12"}))
    assert any("kontrol" in n for n in a["notes"])


def test_validation_rejects_bad_input():
    assert validate_responses([]) is not None
    r = _responses(); r[0]["answer"] = "999"
    assert validate_responses(r) is not None
    r = _responses(); r[1]["plate_id"] = r[0]["plate_id"]
    assert validate_responses(r) is not None
    r = _responses(); r[0]["response_time_ms"] = -5
    assert validate_responses(r) is not None
    assert validate_responses(_responses()) is None
