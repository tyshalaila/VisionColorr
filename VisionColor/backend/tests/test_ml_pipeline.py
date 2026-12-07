"""
Tes mekanik pipeline ML. Data di sini SINTETIS dan hanya dipakai untuk memastikan kode
berjalan benar (tidak ada kebocoran grup, ambang kesiapan bekerja). Data ini tidak pernah
disimpan, ditampilkan di website, atau dilaporkan sebagai hasil.
"""
import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold

import config
from ml import pipeline
from ml.features import FEATURE_COLUMNS, features_from_responses, to_model_frame


def _synthetic(n_per_class=20, seed=0):
    rng = np.random.default_rng(seed)
    rows = []
    for label, p_correct in (("normal", 0.95), ("protan", 0.35)):
        for i in range(n_per_class):
            pid = f"{label}-{i:03d}-participant"
            for rep in range(2):                      # tiap peserta 2 tes -> uji kebocoran grup
                correct = rng.random(len(config.PLATE_BANK)) < p_correct
                resp = [{"plate_id": p["id"], "answer": p["answer"] if c else config.NO_NUMBER_OPTION,
                         "response_time_ms": float(rng.normal(1500, 300))} for p, c in zip(config.PLATE_BANK, correct)]
                row = {"submission_id": f"{pid}-{rep}", "participant_id": pid, "created_at": "2026-01-01",
                       "reference_label": label, "label_source": "Ishihara 38 plate oleh pemeriksa"}
                row.update(features_from_responses(resp))
                rows.append(row)
    return pd.DataFrame(rows)


def test_not_ready_without_labels():
    df = _synthetic(); df["reference_label"] = None
    r = pipeline.data_readiness(df)
    assert r["ready"] is False and r["labeled_participants"] == 0
    out = pipeline.evaluate_models(df)
    assert out["status"] == "data_belum_cukup" and "results" not in out


def test_not_ready_with_too_few_participants():
    assert pipeline.data_readiness(_synthetic(n_per_class=5))["ready"] is False


def test_forbidden_label_sources_are_dropped():
    df = _synthetic(); df["label_source"] = "website"
    X, y, g = to_model_frame(df)
    assert len(y) == 0


def test_group_split_has_no_participant_in_both_sets():
    df = _synthetic()
    X, y, g = to_model_frame(df)
    for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=0).split(X, y, g):
        assert not (set(g.iloc[tr]) & set(g.iloc[te]))


def test_evaluation_runs_and_reports_baselines():
    out = pipeline.evaluate_models(_synthetic())
    assert out["status"] == "selesai"
    assert {"KNN", "SVM", "Random Forest", "Pembanding: kelas mayoritas", "Pembanding: aturan skor < 5"} <= set(out["results"])
    assert out["results"]["Pembanding: kelas mayoritas"]["balanced_accuracy"] == 0.5
    assert out["best_model"] in {"KNN", "SVM", "Random Forest"}


def test_feature_columns_are_response_only():
    assert all(not c.startswith(("rgb", "lab", "fg_")) for c in FEATURE_COLUMNS)
