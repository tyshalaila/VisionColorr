"""Uji cepat segmentasi satu plate (alpha-aware). Jalankan: python backend/test_segmentation.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config
from utils.segmentation import segment_ishihara

image_path = config.PLATES_DIR / "Ishihara_12.png"
result = segment_ishihara(image_path)

print("=== HASIL SEGMENTASI ISHIHARA ===")
print("Total piksel (file asli):", result["total_pixels"])
print("Piksel stimulus:", result["colored_pixels"])
print("Persentase area stimulus:", result["colored_percentage"], "%")
print("Memakai alpha:", result["has_alpha"])
print("Rata-rata RGB:", result["rgb_mean"])
print("Rata-rata CIELAB:", result["lab_mean"])
print("Standar deviasi CIELAB:", result["lab_std"])
