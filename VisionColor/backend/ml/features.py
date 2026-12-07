"""
VisionColor — pembentukan tabel fitur ML dari database.

Prinsip metodologis
-------------------
 * Unit analisis = SATU TES (satu submission). Kelompok validasi = participant_id,
   sehingga tes ulang oleh orang yang sama tidak pernah terbagi ke train dan test
   sekaligus (mencegah kebocoran antar-peserta).
 * Fitur HANYA berasal dari respons peserta (benar/salah per plate, jenis salah,
   waktu respons). Fitur CV per plate (mis. rata-rata Lab gambar) tidak dimasukkan
   sebagai kolom karena nilainya konstan untuk semua peserta pada plate yang
   sama dan tidak membawa informasi tentang peserta.
 * Label berasal dari tabel `reference_labels` yang diisi dari pemeriksaan
   independen (dokter mata, anomaloskop, Ishihara 38 plate oleh pemeriksa, dll).
   Label TIDAK BOLEH diturunkan dari skor website ini, karena itu membuat model
   hanya mempelajari aturan ambang yang sama (kebocoran label).
"""

from __future__ import annotations

import json

import pandas as pd

import config
import database
from utils.response_analysis import NO_NUMBER

FORBIDDEN_LABEL_SOURCES = {"visioncolor", "website", "skor_website", "rule", "auto", "model"}

# Pemetaan label referensi -> kelas model. Default: biner.
LABEL_MAP_BINARY = {
    "normal": "normal",
    "protan": "defisiensi", "deutan": "defisiensi", "tritan": "defisiensi",
    "merah_hijau": "defisiensi", "defisiensi": "defisiensi", "total": "defisiensi",
}

PLATE_IDS = [p["id"] for p in config.PLATE_BANK]
FEATURE_COLUMNS = (
    [f"correct_{pid}" for pid in PLATE_IDS]
    + ["n_correct", "n_no_number", "n_wrong_number", "mean_rt_ms"]
)


def _profiles():
    try:
        with open(config.PLATE_PROFILES_JSON, encoding="utf-8") as handle:
            return {p["plate_id"]: p for p in json.load(handle)["plates"]}
    except FileNotFoundError:
        return {}


def features_from_responses(responses):
    """Vektor fitur (dict) dari daftar respons satu tes."""
    row = {}
    by_id = {r["plate_id"]: r for r in responses}
    n_correct = n_no_number = n_wrong = 0
    times = []

    for pid in PLATE_IDS:
        r = by_id.get(pid)
        correct = int(r is not None and r.get("answer") == config.ANSWER_KEY[pid])
        row[f"correct_{pid}"] = correct
        n_correct += correct
        if r is not None and not correct:
            if r.get("answer") == NO_NUMBER:
                n_no_number += 1
            else:
                n_wrong += 1
        if r is not None and r.get("response_time_ms") is not None:
            times.append(float(r["response_time_ms"]))

    row["n_correct"] = n_correct
    row["n_no_number"] = n_no_number
    row["n_wrong_number"] = n_wrong
    row["mean_rt_ms"] = (sum(times) / len(times)) if times else float("nan")
    return row


def load_submission_table(include_unlabeled=True):
    """DataFrame: satu baris per tes dengan fitur + label referensi (bila ada)."""
    rows = []
    with database.connect() as db:
        query = """
            SELECT s.id, s.participant_id, s.responses, s.created_at,
                   l.label AS reference_label, l.source AS label_source
            FROM submissions s
            LEFT JOIN reference_labels l ON l.participant_id = s.participant_id
            ORDER BY s.created_at ASC
        """
        for r in db.execute(query):
            responses = json.loads(r["responses"])
            row = {
                "submission_id": r["id"],
                "participant_id": r["participant_id"],
                "created_at": r["created_at"],
                "reference_label": r["reference_label"],
                "label_source": r["label_source"],
            }
            row.update(features_from_responses(responses))
            rows.append(row)

    df = pd.DataFrame(rows)
    if df.empty:
        df = pd.DataFrame(columns=["submission_id", "participant_id", "created_at",
                                   "reference_label", "label_source"] + FEATURE_COLUMNS)
    if not include_unlabeled:
        df = df[df["reference_label"].notna()]
    return df


def to_model_frame(df):
    """Hanya baris berlabel valid; kelas = pemetaan biner. Mengembalikan (X, y, groups)."""
    labeled = df[df["reference_label"].notna()].copy()
    labeled = labeled[~labeled["label_source"].str.lower().isin(FORBIDDEN_LABEL_SOURCES)]
    labeled["target"] = labeled["reference_label"].str.lower().map(LABEL_MAP_BINARY)
    labeled = labeled[labeled["target"].notna()]
    return labeled[FEATURE_COLUMNS], labeled["target"], labeled["participant_id"]
