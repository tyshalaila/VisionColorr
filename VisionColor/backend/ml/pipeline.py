"""
VisionColor — pipeline Machine Learning: KNN vs SVM vs Random Forest.

Aturan yang dijaga
------------------
 * Tidak ada data dan label buatan. Jika data berlabel belum memenuhi ambang
   (config.ML_MIN_LABELED_PARTICIPANTS dan ML_MIN_PER_CLASS), fungsi hanya
   mengembalikan status "data_belum_cukup" + laporan kesiapan data. Tidak ada
   akurasi yang dilaporkan.
 * Validasi bersarang (nested CV) dengan StratifiedGroupKFold: partisi per
   participant_id. Imputer dan scaler berada DI DALAM Pipeline, jadi hanya
   dilatih pada fold latih (tanpa kebocoran statistik).
 * Pemilihan hyperparameter terjadi pada lipatan dalam; lipatan luar hanya
   untuk evaluasi.
 * Pembanding wajib: tebakan kelas mayoritas dan aturan ambang skor
   (n_correct < 5 -> defisiensi). Model ML baru bermakna jika mengalahkan
   aturan sederhana itu.
 * Metrik seimbang (balanced accuracy, F1 makro, AUC) selain akurasi.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

import joblib
import numpy as np
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score, balanced_accuracy_score, confusion_matrix, f1_score, roc_auc_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

import config
from .features import FEATURE_COLUMNS, load_submission_table, to_model_frame

MODEL_SPECS = {
    "KNN": (
        KNeighborsClassifier(),
        {"clf__n_neighbors": [3, 5, 7], "clf__weights": ["uniform", "distance"]},
    ),
    "SVM": (
        SVC(kernel="rbf", class_weight="balanced"),
        {"clf__C": [0.5, 1, 4], "clf__gamma": ["scale", 0.1]},
    ),
    "Random Forest": (
        RandomForestClassifier(n_estimators=200, class_weight="balanced",
                               random_state=config.ML_RANDOM_STATE),
        {"clf__max_depth": [None, 4], "clf__min_samples_leaf": [1, 3]},
    ),
}


def _pipeline(estimator):
    return Pipeline([
        ("impute", SimpleImputer(strategy="median")),
        ("scale", StandardScaler()),
        ("clf", estimator),
    ])


# ---------------------------------------------------------------------------
# Kesiapan data
# ---------------------------------------------------------------------------

def data_readiness(df):
    """Laporan kesiapan data berlabel. Tidak melatih apa pun."""
    total_tests = int(len(df))
    X, y, groups = to_model_frame(df)

    per_class = y.value_counts().to_dict() if len(y) else {}
    participants = int(groups.nunique()) if len(groups) else 0
    participants_per_class = (
        {k: int(groups[y == k].nunique()) for k in per_class} if len(y) else {}
    )

    reasons = []
    if participants < config.ML_MIN_LABELED_PARTICIPANTS:
        reasons.append(
            f"Peserta berlabel referensi baru {participants}; dibutuhkan minimal "
            f"{config.ML_MIN_LABELED_PARTICIPANTS}."
        )
    classes_ok = len(participants_per_class) >= 2 and all(
        v >= config.ML_MIN_PER_CLASS for v in participants_per_class.values()
    )
    if not classes_ok:
        reasons.append(
            f"Setiap kelas butuh minimal {config.ML_MIN_PER_CLASS} peserta berlabel "
            f"dan harus ada dua kelas atau lebih (saat ini: {participants_per_class or 'belum ada'})."
        )

    return {
        "ready": not reasons,
        "total_tests_in_database": total_tests,
        "labeled_tests": int(len(y)),
        "labeled_participants": participants,
        "participants_per_class": participants_per_class,
        "min_participants_required": config.ML_MIN_LABELED_PARTICIPANTS,
        "min_per_class_required": config.ML_MIN_PER_CLASS,
        "reasons": reasons,
    }


# ---------------------------------------------------------------------------
# Evaluasi bersarang
# ---------------------------------------------------------------------------

def _binary_auc(y_true, scores, positive):
    y_bin = (np.asarray(y_true) == positive).astype(int)
    if y_bin.min() == y_bin.max():
        return None
    return float(roc_auc_score(y_bin, scores))


def _scores(model, X):
    if hasattr(model, "predict_proba"):
        return model.predict_proba(X)[:, 1]
    return model.decision_function(X)


def evaluate_models(df, outer_splits=5, inner_splits=3):
    """Bandingkan KNN, SVM, RF + dua pembanding dengan nested group CV."""
    readiness = data_readiness(df)
    if not readiness["ready"]:
        return {
            "status": "data_belum_cukup",
            "message": "Evaluasi model tidak dijalankan karena data berlabel referensi belum memadai. "
                       "Tidak ada akurasi yang dilaporkan.",
            "readiness": readiness,
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }

    X, y, groups = to_model_frame(df)
    X = X.reset_index(drop=True)
    y = y.reset_index(drop=True)
    groups = groups.reset_index(drop=True)
    classes = sorted(y.unique())
    positive = classes[-1]            # kelas "positif" untuk AUC (urut alfabet: 'normal' < 'defisiensi'? lihat bawah)
    positive = "defisiensi" if "defisiensi" in classes else classes[-1]

    smallest = min(groups[y == c].nunique() for c in classes)
    outer_k = max(2, min(outer_splits, smallest))
    inner_k = max(2, min(inner_splits, smallest - 1)) if smallest > 2 else 2

    outer = StratifiedGroupKFold(n_splits=outer_k, shuffle=True, random_state=config.ML_RANDOM_STATE)
    folds = list(outer.split(X, y, groups))

    results = {}
    all_names = list(MODEL_SPECS) + ["Pembanding: kelas mayoritas", "Pembanding: aturan skor < 5"]
    store = {n: {"y_true": [], "y_pred": [], "score": [], "folds": []} for n in all_names}

    for train_idx, test_idx in folds:
        Xtr, Xte = X.iloc[train_idx], X.iloc[test_idx]
        ytr, yte = y.iloc[train_idx], y.iloc[test_idx]
        gtr = groups.iloc[train_idx]

        for name, (estimator, grid) in MODEL_SPECS.items():
            inner = StratifiedGroupKFold(n_splits=inner_k, shuffle=True, random_state=config.ML_RANDOM_STATE)
            search = GridSearchCV(_pipeline(estimator), grid, cv=inner, scoring="balanced_accuracy",
                                  n_jobs=1, error_score=np.nan)
            search.fit(Xtr, ytr, groups=gtr)
            pred = search.predict(Xte)
            score = _scores(search.best_estimator_, Xte)
            store[name]["y_true"] += yte.tolist()
            store[name]["y_pred"] += pred.tolist()
            store[name]["score"] += score.tolist()
            store[name]["folds"].append(float(balanced_accuracy_score(yte, pred)))

        dummy = DummyClassifier(strategy="most_frequent").fit(Xtr, ytr)
        pred = dummy.predict(Xte)
        store["Pembanding: kelas mayoritas"]["y_true"] += yte.tolist()
        store["Pembanding: kelas mayoritas"]["y_pred"] += pred.tolist()
        store["Pembanding: kelas mayoritas"]["score"] += [0.0] * len(yte)
        store["Pembanding: kelas mayoritas"]["folds"].append(float(balanced_accuracy_score(yte, pred)))

        negative = [c for c in classes if c != positive][0]
        rule_pred = np.where(Xte["n_correct"].values < 5, positive, negative)
        store["Pembanding: aturan skor < 5"]["y_true"] += yte.tolist()
        store["Pembanding: aturan skor < 5"]["y_pred"] += rule_pred.tolist()
        store["Pembanding: aturan skor < 5"]["score"] += (6 - Xte["n_correct"].values).tolist()
        store["Pembanding: aturan skor < 5"]["folds"].append(float(balanced_accuracy_score(yte, rule_pred)))

    for name, s in store.items():
        yt, yp = np.array(s["y_true"]), np.array(s["y_pred"])
        results[name] = {
            "accuracy": round(float(accuracy_score(yt, yp)), 4),
            "balanced_accuracy": round(float(balanced_accuracy_score(yt, yp)), 4),
            "f1_macro": round(float(f1_score(yt, yp, average="macro", zero_division=0)), 4),
            "roc_auc": None if name == "Pembanding: kelas mayoritas" else (
                None if _binary_auc(yt, s["score"], positive) is None
                else round(_binary_auc(yt, s["score"], positive), 4)),
            "fold_balanced_accuracy_mean": round(float(np.mean(s["folds"])), 4),
            "fold_balanced_accuracy_std": round(float(np.std(s["folds"])), 4),
            "confusion_matrix": {"labels": classes,
                                 "matrix": confusion_matrix(yt, yp, labels=classes).tolist()},
        }

    ml_names = list(MODEL_SPECS)
    best = max(ml_names, key=lambda n: results[n]["balanced_accuracy"])
    rule_ba = results["Pembanding: aturan skor < 5"]["balanced_accuracy"]
    beats_rule = results[best]["balanced_accuracy"] > rule_ba

    return {
        "status": "selesai",
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "readiness": readiness,
        "design": {
            "validation": f"Nested CV: lipatan luar {outer_k} (StratifiedGroupKFold per participant_id), "
                          f"lipatan dalam {inner_k} untuk memilih hyperparameter.",
            "features": FEATURE_COLUMNS,
            "target": f"Kelas biner dari label referensi independen; positif = '{positive}'.",
            "preprocessing_inside_cv": ["median imputer", "standard scaler"],
        },
        "results": results,
        "best_model": best,
        "beats_score_rule": bool(beats_rule),
        "interpretation": (
            f"{best} memperoleh balanced accuracy tertinggi, "
            + ("dan melampaui aturan ambang skor sederhana."
               if beats_rule else
               "tetapi TIDAK melampaui aturan ambang skor sederhana, sehingga model ML belum memberi nilai tambah.")
        ),
        "caveats": [
            "Jumlah data kecil; estimasi memiliki ketidakpastian besar (lihat simpangan baku antar-lipatan).",
            "Label referensi dianggap benar; kualitas label menentukan kualitas model.",
            "Hasil tidak dapat digeneralisasi ke populasi lain tanpa validasi eksternal.",
            "Model adalah alat bantu skrining, bukan diagnosis.",
        ],
    }


# ---------------------------------------------------------------------------
# Latih model akhir + simpan (hanya bila data cukup)
# ---------------------------------------------------------------------------

def train_and_save(df=None):
    """Evaluasi, lalu latih ulang model terbaik pada seluruh data berlabel dan simpan."""
    df = df if df is not None else load_submission_table()
    report = evaluate_models(df)

    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    config.MODELS_DIR.mkdir(parents=True, exist_ok=True)

    if report["status"] == "selesai":
        X, y, groups = to_model_frame(df)
        name = report["best_model"]
        estimator, grid = MODEL_SPECS[name]
        inner_k = max(2, min(3, min(groups[y == c].nunique() for c in y.unique())))
        search = GridSearchCV(
            _pipeline(estimator), grid,
            cv=StratifiedGroupKFold(n_splits=inner_k, shuffle=True, random_state=config.ML_RANDOM_STATE),
            scoring="balanced_accuracy", error_score=np.nan,
        ).fit(X, y, groups=groups)
        joblib.dump({"model": search.best_estimator_, "features": FEATURE_COLUMNS, "name": name,
                     "classes": list(search.best_estimator_.classes_)},
                    config.MODELS_DIR / "best_model.joblib")
        report["saved_model"] = {"name": name, "best_params": search.best_params_,
                                 "path": "models/best_model.joblib"}

    (config.REPORTS_DIR / "ml_evaluation.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    return report


def load_saved_report():
    path = config.REPORTS_DIR / "ml_evaluation.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return None


def predict_with_saved_model(responses):
    """Prediksi eksperimental bila model tersimpan ada; selain itu None."""
    path = config.MODELS_DIR / "best_model.joblib"
    if not path.exists():
        return None
    import pandas as pd
    from .features import features_from_responses
    bundle = joblib.load(path)
    row = pd.DataFrame([features_from_responses(responses)])[bundle["features"]]
    model = bundle["model"]
    pred = model.predict(row)[0]
    out = {"model": bundle["name"], "predicted_class": str(pred), "experimental": True}
    if hasattr(model, "predict_proba"):
        proba = model.predict_proba(row)[0]
        out["probabilities"] = {str(c): round(float(p), 3) for c, p in zip(model.classes_, proba)}
    return out
