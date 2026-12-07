"""
Proses seluruh plate Ishihara dan tulis fitur ke ishihara_features.csv.
Sekarang mendelegasikan ke build_plate_profiles.py (alpha-aware, plus profil CVD).
Jalankan: python backend/test_all_plates.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_plate_profiles import main

if __name__ == "__main__":
    main()
