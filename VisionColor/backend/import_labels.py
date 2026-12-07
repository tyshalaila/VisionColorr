"""
Muat label referensi dari CSV ke database.

Format kolom: participant_id, reference_label, label_source, note(opsional)
Baris dengan label kosong dilewati. Sumber yang berasal dari skor website ditolak
karena akan menyebabkan kebocoran label pada model ML.

    python backend/import_labels.py dataset/labeled_participants.csv
"""
import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import database
from ml.features import FORBIDDEN_LABEL_SOURCES, LABEL_MAP_BINARY


def main(path):
    database.initialize()
    ok = skipped = 0
    with open(path, newline="", encoding="utf-8-sig") as handle, database.connect() as db:
        for row in csv.DictReader(handle):
            pid = (row.get("participant_id") or "").strip()
            label = (row.get("reference_label") or "").strip().lower()
            source = (row.get("label_source") or "").strip()
            if not pid or not label:
                continue
            if label not in LABEL_MAP_BINARY or not source or source.lower() in FORBIDDEN_LABEL_SOURCES:
                print(f"[LEWATI] {pid}: label/sumber tidak valid ({label!r}, {source!r})")
                skipped += 1
                continue
            exists = db.execute("SELECT 1 FROM submissions WHERE participant_id=? LIMIT 1", (pid,)).fetchone()
            if not exists:
                print(f"[LEWATI] {pid}: peserta tidak ada di database")
                skipped += 1
                continue
            db.execute(
                """INSERT INTO reference_labels (participant_id, label, source, note) VALUES (?,?,?,?)
                   ON CONFLICT(participant_id) DO UPDATE SET label=excluded.label, source=excluded.source,
                   note=excluded.note, labeled_at=CURRENT_TIMESTAMP""",
                (pid, label, source[:80], (row.get("note") or "")[:200]),
            )
            ok += 1
    print(f"Label dimuat: {ok} · dilewati: {skipped}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Pemakaian: python backend/import_labels.py <file.csv>")
    main(sys.argv[1])
