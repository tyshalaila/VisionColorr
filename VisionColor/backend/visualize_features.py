import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config
import pandas as pd
import matplotlib.pyplot as plt
from pathlib import Path

DATA_PATH = config.FEATURES_CSV
OUTPUT_DIR = config.DATASET_DIR / "visualizations"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

df = pd.read_csv(DATA_PATH)

# 1. Persentase area berwarna
plt.figure(figsize=(10, 5))
plt.bar(df["image"], df["colored_percentage"])
plt.title("Persentase Area Berwarna Setiap Stimulus")
plt.xlabel("Gambar Ishihara")
plt.ylabel("Area Berwarna (%)")
plt.xticks(rotation=30)
plt.tight_layout()
plt.savefig(OUTPUT_DIR / "colored_percentage.png", dpi=200)
plt.close()

# 2. Rata-rata kanal RGB
rgb_columns = ["rgb_mean_r", "rgb_mean_g", "rgb_mean_b"]

ax = df.set_index("image")[rgb_columns].plot(
    kind="bar",
    figsize=(10, 5)
)
ax.set_title("Perbandingan Rata-rata Kanal RGB")
ax.set_xlabel("Gambar Ishihara")
ax.set_ylabel("Intensitas Warna")
ax.legend(["Red", "Green", "Blue"])
plt.xticks(rotation=30)
plt.tight_layout()
plt.savefig(OUTPUT_DIR / "rgb_comparison.png", dpi=200)
plt.close()

# 3. Rata-rata komponen CIELAB
lab_columns = ["lab_mean_l", "lab_mean_a", "lab_mean_b"]

ax = df.set_index("image")[lab_columns].plot(
    kind="bar",
    figsize=(10, 5)
)
ax.set_title("Distribusi Rata-rata Komponen CIELAB")
ax.set_xlabel("Gambar Ishihara")
ax.set_ylabel("Nilai CIELAB")
ax.legend(["L*", "a*", "b*"])
plt.xticks(rotation=30)
plt.tight_layout()
plt.savefig(OUTPUT_DIR / "lab_comparison.png", dpi=200)
plt.close()

# 4. Kontras figure-ground dan retensi pada simulasi (profil CV baru)
if "fg_delta_e2000" in df.columns:
    ax = df.set_index("image")[["retention_protan", "retention_deutan", "retention_tritan", "retention_achroma"]].plot(
        kind="bar", figsize=(10, 5))
    ax.set_title("Retensi Kontras Figure-Ground pada Simulasi CVD")
    ax.set_ylabel("Retensi (1.0 = kontras asli)")
    ax.legend(["Protan", "Deutan", "Tritan", "Akromat"])
    plt.xticks(rotation=30)
    plt.tight_layout()
    plt.savefig(OUTPUT_DIR / "cvd_retention.png", dpi=200)
    plt.close()

print("=== VISUALISASI SELESAI ===")
print("Lokasi:", OUTPUT_DIR.resolve())

for file in OUTPUT_DIR.glob("*.png"):
    print("-", file.name)
