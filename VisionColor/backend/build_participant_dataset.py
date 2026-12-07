
import csv
import json
import sqlite3
import sys
from pathlib import Path


# =========================================================
# PATH
# =========================================================

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config

DATASET_DIR = config.DATASET_DIR
FEATURES_FILE = config.FEATURES_CSV
DATABASE_FILE = config.DB_PATH
OUTPUT_FILE = config.PARTICIPANT_CSV
PARTICIPANT_LEVEL_FILE = DATASET_DIR / "participant_features.csv"


# =========================================================
# KUNCI JAWABAN STIMULUS
# =========================================================

ANSWER_KEY = config.ANSWER_KEY


# =========================================================
# LOAD COMPUTER VISION FEATURES
# =========================================================

def load_image_features():
    if not FEATURES_FILE.exists():
        raise FileNotFoundError(
            f"File fitur tidak ditemukan: {FEATURES_FILE}"
        )

    features = {}

    with open(
        FEATURES_FILE,
        "r",
        newline="",
        encoding="utf-8"
    ) as file:

        reader = csv.DictReader(file)

        for row in reader:
            plate_id = Path(row["image"]).stem
            features[plate_id] = row

    return features


# =========================================================
# LOAD PARTICIPANT RESPONSES FROM SQLITE
# =========================================================

def load_submissions():
    if not DATABASE_FILE.exists():
        raise FileNotFoundError(
            f"Database tidak ditemukan: {DATABASE_FILE}"
        )

    connection = sqlite3.connect(DATABASE_FILE)
    connection.row_factory = sqlite3.Row

    try:
        submissions = connection.execute("""
            SELECT
                id,
                participant_id,
                responses,
                created_at
            FROM submissions
            ORDER BY created_at ASC
        """).fetchall()

    finally:
        connection.close()

    return submissions


# =========================================================
# MERGE FEATURES + RESPONSES
# =========================================================

def build_dataset():
    image_features = load_image_features()
    submissions = load_submissions()

    dataset = []

    for submission in submissions:
        responses = json.loads(submission["responses"])

        for index, response in enumerate(responses, start=1):
            plate_id = response.get("plate_id")
            answer = response.get("answer")

            if plate_id not in image_features:
                print(
                    f"[SKIP] Fitur tidak ditemukan: {plate_id}"
                )
                continue

            if plate_id not in ANSWER_KEY:
                print(
                    f"[SKIP] Kunci jawaban tidak ditemukan: {plate_id}"
                )
                continue

            answer_key = ANSWER_KEY[plate_id]

            feature = image_features[plate_id]

            row = {
                "submission_id": submission["id"],
                "participant_id": submission["participant_id"],
                "created_at": submission["created_at"],
                "response_index": index,
                "plate_id": plate_id,
                "answer": answer,
                "answer_key": answer_key,
                "is_correct": int(answer == answer_key),
                "data_status": "belum_divalidasi"
            }

            row.update(feature)

            dataset.append(row)

    return dataset


# =========================================================
# SAVE CSV
# =========================================================

def save_dataset(dataset):
    if not dataset:
        print("Tidak ada data yang dapat digabungkan.")
        return

    columns = [
        "submission_id",
        "participant_id",
        "created_at",
        "response_index",
        "plate_id",
        "answer",
        "answer_key",
        "is_correct",
        "data_status"
    ]

    feature_columns = [
        column
        for column in dataset[0].keys()
        if column not in columns
    ]

    fieldnames = columns + feature_columns

    with open(
        OUTPUT_FILE,
        "w",
        newline="",
        encoding="utf-8-sig"
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=fieldnames
        )

        writer.writeheader()
        writer.writerows(dataset)

    print("\n=== DATASET BERHASIL DIBUAT ===")
    print(f"Total submission : {len(set(row['submission_id'] for row in dataset))}")
    print(f"Total baris      : {len(dataset)}")
    print(f"Total fitur      : {len(feature_columns)}")
    print(f"Lokasi output    : {OUTPUT_FILE}")


# =========================================================
# MAIN
# =========================================================

def save_participant_level():
    """Tabel fitur per tes (dipakai ML) + label referensi bila ada. Lihat ml/features.py."""
    import database
    from ml.features import load_submission_table

    database.initialize()
    df = load_submission_table()
    df.to_csv(PARTICIPANT_LEVEL_FILE, index=False, encoding="utf-8-sig")
    labeled = int(df["reference_label"].notna().sum()) if len(df) else 0
    print(f"Tabel level-peserta: {len(df)} tes, {labeled} berlabel -> {PARTICIPANT_LEVEL_FILE}")


if __name__ == "__main__":
    dataset = build_dataset()
    save_dataset(dataset)
    save_participant_level()
