import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config
import pandas as pd
from pathlib import Path

DATASET_PATH = config.PARTICIPANT_CSV

df = pd.read_csv(DATASET_PATH)

print("\n=== PEMERIKSAAN DATASET VISIONCOLOR ===")

print("\n1. DIMENSI DATA")
print(f"Jumlah baris   : {len(df)}")
print(f"Jumlah kolom   : {len(df.columns)}")
print(f"Jumlah peserta : {df['participant_id'].nunique()}")
print(f"Jumlah gambar  : {df['plate_id'].nunique()}")

print("\n2. NILAI KOSONG")
missing = df.isnull().sum()
print(missing[missing > 0] if missing.any() else "Tidak ada nilai kosong.")

print("\n3. DUPLIKASI")
print("Baris duplikat:", df.duplicated().sum())

print("\n4. DISTRIBUSI JAWABAN")
print(df["answer"].value_counts())

print("\n5. DISTRIBUSI STATUS DATA")
print(df["data_status"].value_counts())

print("\n6. DISTRIBUSI KEBENARAN JAWABAN")
print(df["is_correct"].value_counts(dropna=False))

print("\n7. FITUR COMPUTER VISION")
features = [
    "colored_percentage",
    "rgb_mean_r",
    "rgb_mean_g",
    "rgb_mean_b",
    "lab_mean_l",
    "lab_mean_a",
    "lab_mean_b",
    "lab_std_l",
    "lab_std_a",
    "lab_std_b"
]

print(df[features].describe().round(2))

print("\n=== PEMERIKSAAN SELESAI ===")
