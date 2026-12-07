"""
Evaluasi & latih KNN / SVM / Random Forest dari data berlabel referensi.

Jika data belum memenuhi ambang (lihat config.py), skrip hanya menulis laporan
kesiapan data dan TIDAK melaporkan akurasi apa pun.

    python backend/train_models.py
Keluaran: reports/ml_evaluation.json (+ models/best_model.joblib bila data cukup)
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import database
from ml.pipeline import train_and_save


def main():
    database.initialize()
    report = train_and_save()
    print("=== EVALUASI MODEL VISIONCOLOR ===")
    print("Status:", report["status"])
    if report["status"] != "selesai":
        print(report["message"])
        for reason in report["readiness"]["reasons"]:
            print(" -", reason)
        return
    for name, m in report["results"].items():
        print(f"{name:32s} bal.acc={m['balanced_accuracy']:.3f}  F1={m['f1_macro']:.3f}  AUC={m['roc_auc']}")
    print(report["interpretation"])


if __name__ == "__main__":
    main()
