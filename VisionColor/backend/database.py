"""
VisionColor — lapisan SQLite.

Tabel `submissions` dari versi awal dipertahankan apa adanya (data lama aman).
Kolom tambahan ditambahkan lewat migrasi ringan `ALTER TABLE ... ADD COLUMN`.
Tabel baru:
  reference_labels : label referensi dari pemeriksaan valid (diisi peneliti)
  hue_results      : hasil tes Hue Arrangement (eksperimental)
"""

import json
import sqlite3
from contextlib import contextmanager

import config

SUBMISSION_EXTRA_COLUMNS = {
    "test_type": "TEXT DEFAULT 'ishihara'",
    "score": "INTEGER",
    "total": "INTEGER",
    "category": "TEXT",
    "analysis": "TEXT",
    "duration_ms": "INTEGER",
    "client_meta": "TEXT",
}


@contextmanager
def connect():
    config.DATASET_DIR.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(config.DB_PATH)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    finally:
        connection.close()


def initialize():
    with connect() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS submissions (
                id TEXT PRIMARY KEY,
                participant_id TEXT NOT NULL,
                responses TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        existing = {row["name"] for row in db.execute("PRAGMA table_info(submissions)")}
        for name, definition in SUBMISSION_EXTRA_COLUMNS.items():
            if name not in existing:
                db.execute(f"ALTER TABLE submissions ADD COLUMN {name} {definition}")

        db.execute("""
            CREATE TABLE IF NOT EXISTS reference_labels (
                participant_id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                source TEXT NOT NULL,
                note TEXT,
                labeled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS hue_results (
                id TEXT PRIMARY KEY,
                participant_id TEXT NOT NULL,
                order_json TEXT NOT NULL,
                metrics TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        db.execute("CREATE INDEX IF NOT EXISTS idx_sub_participant ON submissions(participant_id)")


def row_to_submission(row):
    item = dict(row)
    item["responses"] = json.loads(item["responses"])
    item["analysis"] = json.loads(item["analysis"]) if item.get("analysis") else None
    item["client_meta"] = json.loads(item["client_meta"]) if item.get("client_meta") else None
    return item
