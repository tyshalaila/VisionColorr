"""
VisionColor — konfigurasi terpusat.

Semua path dihitung dari lokasi file ini, sehingga backend dapat dijalankan dari
folder mana pun (termasuk lewat tombol Run di VS Code).
"""

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"

DATASET_DIR = BACKEND_DIR / "dataset"
DB_PATH = Path(os.environ["VISIONCOLOR_DB"]) if os.environ.get("VISIONCOLOR_DB") else DATASET_DIR / "visioncolor.db"
FEATURES_CSV = DATASET_DIR / "ishihara_features.csv"
PLATE_PROFILES_JSON = DATASET_DIR / "plate_profiles.json"
PARTICIPANT_CSV = DATASET_DIR / "participant_dataset.csv"
LABELED_IMPORT_DIR = ROOT_DIR / "dataset"          # tempat CSV label referensi dari peneliti
MODELS_DIR = ROOT_DIR / "models"
REPORTS_DIR = ROOT_DIR / "reports"

PLATES_DIR = FRONTEND_DIR / "assets" / "plates"
GENERATED_DIR = FRONTEND_DIR / "assets" / "generated"

# ---------------------------------------------------------------------------
# Bank stimulus Ishihara (urutan = urutan tampil default)
# `answer`   : jawaban sesuai kunci proyek
# `options`  : pengecoh yang dipakai antarmuka tes (selain "Tidak melihat angka")
# Daftar ini harus sama dengan frontend/js/plate-bank.js (dicek oleh tests).
# ---------------------------------------------------------------------------
NO_NUMBER_OPTION = "Tidak melihat angka"

PLATE_BANK = [
    {"id": "Ishihara_12", "file": "Ishihara_12.png", "answer": "12", "options": ["17", "13"]},
    {"id": "Ishihara_27", "file": "Ishihara_27.png", "answer": "27", "options": ["25", "41"]},
    {"id": "Ishihara_6",  "file": "Ishihara_6.png",  "answer": "6",  "options": ["8", "5"]},
    {"id": "Ishihara_96", "file": "Ishihara_96.png", "answer": "96", "options": ["98", "76"]},
    {"id": "Ishihara_74", "file": "Ishihara_74.png", "answer": "74", "options": ["21", "71"]},
    {"id": "Ishihara_42", "file": "Ishihara_42.png", "answer": "42", "options": ["43", "29"]},
]
PLATE_INDEX = {plate["id"]: plate for plate in PLATE_BANK}
ANSWER_KEY = {plate["id"]: plate["answer"] for plate in PLATE_BANK}

# ---------------------------------------------------------------------------
# Ambang kelayakan Machine Learning (lihat ml/pipeline.py)
# ---------------------------------------------------------------------------
ML_MIN_LABELED_PARTICIPANTS = 30     # total peserta berlabel referensi
ML_MIN_PER_CLASS = 8                 # minimal peserta per kelas
ML_RANDOM_STATE = 42

# Kunci admin untuk endpoint pelabelan (ubah lewat environment variable).
import os
ADMIN_KEY = os.environ.get("VISIONCOLOR_ADMIN_KEY", "visioncolor-dev")
