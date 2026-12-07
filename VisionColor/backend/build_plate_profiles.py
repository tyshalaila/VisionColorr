"""
Bangun profil Computer Vision seluruh plate Ishihara.

Keluaran
--------
  backend/dataset/plate_profiles.json     profil lengkap (dipakai API & halaman CV Lab)
  backend/dataset/ishihara_features.csv   fitur ringkas per plate (kolom lama dipertahankan)
  frontend/assets/generated/<plate>/*.png peta figure-ground, mask, simulasi CVD

Jalankan dari folder mana pun:
    python backend/build_plate_profiles.py
"""

import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config
from utils.plate_profile import profile_plate, save_visuals


def main():
    profiles = []

    for plate in config.PLATE_BANK:
        path = config.PLATES_DIR / plate["file"]
        print(f"Memproses {plate['id']} ...", end=" ", flush=True)
        profile, visuals = profile_plate(path, plate["id"], plate["answer"], with_visuals=True)
        save_visuals(config.GENERATED_DIR / plate["id"], visuals)
        profile["assets"] = {
            "original": f"assets/generated/{plate['id']}/original.png",
            "figure_map": f"assets/generated/{plate['id']}/figure_map.png",
            "mask": f"assets/generated/{plate['id']}/mask.png",
            **{f"sim_{k}": f"assets/generated/{plate['id']}/sim_{k}.png" for k in profile["simulations"]},
        }
        profiles.append(profile)
        fg = profile["figure_ground"]
        print(f"ΔE00={fg['delta_e_2000']:.1f}  segregasi={fg['segregation_index']:.2f}  "
              f"sumbu={profile['probe_axis']}")

    config.PLATE_PROFILES_JSON.write_text(
        json.dumps({"version": 2, "plates": profiles}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )

    columns = [
        "image", "total_pixels", "colored_pixels", "colored_percentage",
        "rgb_mean_r", "rgb_mean_g", "rgb_mean_b",
        "lab_mean_l", "lab_mean_a", "lab_mean_b",
        "lab_std_l", "lab_std_a", "lab_std_b",
        "fg_delta_e2000", "fg_delta_l", "fg_delta_a", "fg_delta_b",
        "lightness_separability", "retention_protan", "retention_deutan",
        "retention_tritan", "retention_achroma", "probe_axis", "screening_strength", "luminance_cue", "figure_reliability",
    ]
    with open(config.FEATURES_CSV, "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        for p in profiles:
            total = p["original_size"]["height"] * p["original_size"]["width"]
            share = p["stimulus"]["percent_of_image"]
            fg, st, sim = p["figure_ground"], p["color_stats"], p["simulations"]
            writer.writerow({
                "image": p["file"], "total_pixels": total,
                "colored_pixels": round(total * share / 100), "colored_percentage": share,
                "rgb_mean_r": st["rgb_mean"][0], "rgb_mean_g": st["rgb_mean"][1], "rgb_mean_b": st["rgb_mean"][2],
                "lab_mean_l": st["lab_mean"][0], "lab_mean_a": st["lab_mean"][1], "lab_mean_b": st["lab_mean"][2],
                "lab_std_l": st["lab_std"][0], "lab_std_a": st["lab_std"][1], "lab_std_b": st["lab_std"][2],
                "fg_delta_e2000": fg["delta_e_2000"], "fg_delta_l": fg["delta_L"],
                "fg_delta_a": fg["delta_a"], "fg_delta_b": fg["delta_b"],
                "lightness_separability": fg["lightness_separability"],
                "retention_protan": sim["protanopia"]["retention"],
                "retention_deutan": sim["deuteranopia"]["retention"],
                "retention_tritan": sim["tritanopia"]["retention"],
                "retention_achroma": sim["achromatopsia"]["retention"],
                "probe_axis": p["probe_axis"], "screening_strength": p["screening_strength"],
                "luminance_cue": int(p["luminance_cue"]), "figure_reliability": fg["reliability"],
            })

    print(f"\nSelesai: {len(profiles)} plate -> {config.PLATE_PROFILES_JSON.name}, {config.FEATURES_CSV.name}")


if __name__ == "__main__":
    main()
