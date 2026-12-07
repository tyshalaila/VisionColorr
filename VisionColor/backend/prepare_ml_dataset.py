"""
Buat TEMPLATE dataset label referensi untuk peneliti.

Template berisi satu baris per peserta yang ada di database dan kolom yang
harus diisi dari pemeriksaan independen. Isi `reference_label` dan
`label_source`, lalu muat dengan:  python backend/import_labels.py <file.csv>

Label yang valid: normal, protan, deutan, tritan, merah_hijau, defisiensi, total.
Sumber tidak boleh 'visioncolor'/'website'/'rule'/'auto'/'model'.
"""
import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config
import database

OUTPUT_FILE = config.LABELED_IMPORT_DIR / "labeled_participants_template.csv"


def main():
    database.initialize()
    config.LABELED_IMPORT_DIR.mkdir(parents=True, exist_ok=True)
    with database.connect() as db:
        rows = db.execute(
            "SELECT participant_id, COUNT(*) AS tests, MAX(created_at) AS last_test "
            "FROM submissions GROUP BY participant_id ORDER BY last_test"
        ).fetchall()

    with open(OUTPUT_FILE, "w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.writer(handle)
        writer.writerow(["participant_id", "reference_label", "label_source", "note", "tests", "last_test"])
        for r in rows:
            writer.writerow([r["participant_id"], "", "", "", r["tests"], r["last_test"]])

    print("=== TEMPLATE LABEL REFERENSI ===")
    print("Peserta di database:", len(rows))
    print("File:", OUTPUT_FILE)


if __name__ == "__main__":
    main()
