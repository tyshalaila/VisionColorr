import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config
from utils.color_analysis import analyze_image

image_path = config.PLATES_DIR / "Ishihara_12.png"

result = analyze_image(image_path)

print("=== HASIL ANALISIS COMPUTER VISION ===")
print("Ukuran gambar:", result["image_size"])
print("Rata-rata RGB:", result["rgb_mean"])
print("Standar deviasi RGB:", result["rgb_std"])
print("Rata-rata CIELAB:", result["lab_mean"])
print("Standar deviasi CIELAB:", result["lab_std"])

print("\nJumlah bin histogram:")
for channel, values in result["histograms"].items():
    print(channel, len(values))

print("\n=== ANALISIS KELOMPOK WARNA ===")

for cluster in result["color_clusters"]:
    print(
        f"Cluster {cluster['cluster']}: "
        f"Lab={cluster['lab']}, "
        f"Proporsi={cluster['proportion_percent']}%"
    )

print("\n=== PERBEDAAN WARNA (DELTA E 76) ===")

for distance in result["color_distances"]:
    print(
        f"Cluster {distance['cluster_1']} - "
        f"Cluster {distance['cluster_2']}: "
        f"Delta E = {distance['delta_e_76']}"
    )

print("\n=== ANALISIS AREA GAMBAR (4x4) ===")

for region in result["regional_lab"]:
    print(
        f"Area ({region['row']}, {region['column']}): "
        f"{region['mean_lab']}"
    )