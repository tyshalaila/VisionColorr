"""
VisionColor — server Flask.

Menyajikan frontend statis sekaligus API:
    python backend/app.py        ->  http://127.0.0.1:5000

Struktur API (ringkas)
  GET  /api/health                  status sistem
  GET  /api/plate-profiles          profil Computer Vision stimulus
  POST /api/analyze                 nilai & analisis jawaban (tanpa menyimpan)
  POST /api/submit-test             simpan jawaban (wajib consent) + analisis
  GET  /api/history/<participant>   riwayat tes yang tersimpan di server
  DELETE /api/participant/<id>      hapus seluruh data peserta
  GET  /api/dashboard               agregasi, grafik, status ML
  GET  /api/ml/status               kesiapan data & evaluasi model
  POST /api/color/info|compare      alat warna (Lab, ΔE, simulasi)
  GET  /api/hue/caps, POST /api/hue/analyze   Hue Arrangement eksperimental
  POST /api/lab/analyze-image       analisis gambar unggahan
  admin (header X-Admin-Key): /api/admin/submissions, /api/admin/labels, /api/admin/train
"""

import hmac
import json
import re
import sys
import uuid
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

import config
import database
from ml import pipeline as ml_pipeline
from ml.features import load_submission_table
from utils import hue_test
from utils.color_science import (
    CVD_LABELS, delta_e_2000, delta_e_76, delta_e_94, describe_delta_e, hex_to_rgb,
    lab_to_lch, rgb_to_hex, rgb_to_lab, simulate_cvd,
)
from utils.image_lab import analyze_upload
from utils.response_analysis import analyze_responses, validate_responses

app = Flask(__name__, static_folder=str(config.FRONTEND_DIR), static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024
app.config["JSON_AS_ASCII"] = False
CORS(app)

database.initialize()

PARTICIPANT_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def error(message, status=400):
    return jsonify({"status": "error", "message": message}), status


def read_json():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


def participant_id_from(data):
    pid = data.get("participant_id")
    if pid is None or pid == "":
        return str(uuid.uuid4())
    if isinstance(pid, str) and PARTICIPANT_RE.match(pid):
        return pid
    return None


def require_admin():
    supplied = request.headers.get("X-Admin-Key", "")
    return hmac.compare_digest(supplied.encode(), config.ADMIN_KEY.encode())


def load_profiles():
    try:
        return json.loads(config.PLATE_PROFILES_JSON.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


# ---------------------------------------------------------------------------
# Halaman statis & status
# ---------------------------------------------------------------------------

@app.route("/")
def home():
    return send_from_directory(config.FRONTEND_DIR, "index.html")


@app.route("/api")
def api_root():
    return jsonify({"status": "success", "message": "VisionColor Backend berhasil dijalankan!"})


@app.route("/api/health")
def health():
    profiles = load_profiles()
    with database.connect() as db:
        tests = db.execute("SELECT COUNT(*) AS n FROM submissions").fetchone()["n"]
    readiness = ml_pipeline.data_readiness(load_submission_table())
    return jsonify({
        "status": "online",
        "database": "ok",
        "tests_stored": tests,
        "computer_vision": "ready" if profiles else "belum dibangun (jalankan backend/build_plate_profiles.py)",
        "plates_profiled": len(profiles["plates"]) if profiles else 0,
        "machine_learning": "siap dilatih" if readiness["ready"] else "menunggu data berlabel referensi",
        "labeled_participants": readiness["labeled_participants"],
    })


@app.route("/api/plate-profiles")
def plate_profiles():
    profiles = load_profiles()
    if not profiles:
        return error("Profil plate belum dibangun. Jalankan: python backend/build_plate_profiles.py", 503)
    return jsonify(profiles)


# ---------------------------------------------------------------------------
# Tes Ishihara
# ---------------------------------------------------------------------------

@app.route("/api/analyze", methods=["POST"])
def analyze():
    data = read_json()
    if data is None:
        return error("Data JSON tidak valid.")
    problem = validate_responses(data.get("responses"))
    if problem:
        return error(problem)
    analysis = analyze_responses(data["responses"])
    experimental = ml_pipeline.predict_with_saved_model(data["responses"])
    return jsonify({"status": "success", "analysis": analysis, "ml_prediction": experimental})


@app.route("/api/submit-test", methods=["POST"])
def submit_test():
    data = read_json()
    if data is None:
        return error("Data JSON tidak valid.")
    if data.get("consent") is not True:
        return error("Persetujuan pengiriman data diperlukan.")

    problem = validate_responses(data.get("responses"))
    if problem:
        return error(problem)

    participant_id = participant_id_from(data)
    if participant_id is None:
        return error("participant_id tidak valid (8-64 karakter huruf/angka/-/_).")

    responses = [
        {"plate_id": r["plate_id"], "answer": r["answer"], "response_time_ms": r.get("response_time_ms")}
        for r in data["responses"]
    ]
    analysis = analyze_responses(responses)
    duration = data.get("duration_ms")
    duration = int(duration) if isinstance(duration, (int, float)) and 0 <= duration < 3_600_000 else None
    meta = data.get("client_meta") if isinstance(data.get("client_meta"), dict) else None
    if meta:
        meta = {k: str(v)[:60] for k, v in list(meta.items())[:8]}

    submission_id = str(uuid.uuid4())
    with database.connect() as db:
        db.execute(
            """INSERT INTO submissions
               (id, participant_id, responses, test_type, score, total, category, analysis, duration_ms, client_meta)
               VALUES (?, ?, ?, 'ishihara', ?, ?, ?, ?, ?, ?)""",
            (submission_id, participant_id, json.dumps(responses), analysis["score"], analysis["total"],
             analysis["category"], json.dumps(analysis, ensure_ascii=False), duration,
             json.dumps(meta) if meta else None),
        )

    return jsonify({
        "status": "success",
        "message": "Respons tes berhasil disimpan.",
        "submission_id": submission_id,
        "participant_id": participant_id,
        "analysis": analysis,
    }), 201


@app.route("/api/history/<participant_id>")
def history(participant_id):
    if not PARTICIPANT_RE.match(participant_id):
        return error("participant_id tidak valid.")
    with database.connect() as db:
        rows = db.execute(
            """SELECT id, created_at, test_type, score, total, category, duration_ms
               FROM submissions WHERE participant_id = ? ORDER BY created_at DESC LIMIT 50""",
            (participant_id,),
        ).fetchall()
        hue = db.execute(
            "SELECT id, created_at, metrics FROM hue_results WHERE participant_id = ? ORDER BY created_at DESC LIMIT 50",
            (participant_id,),
        ).fetchall()
    return jsonify({
        "status": "success",
        "ishihara": [dict(r) for r in rows],
        "hue": [{"id": r["id"], "created_at": r["created_at"], **json.loads(r["metrics"])} for r in hue],
    })


@app.route("/api/participant/<participant_id>", methods=["DELETE"])
def delete_participant(participant_id):
    if not PARTICIPANT_RE.match(participant_id):
        return error("participant_id tidak valid.")
    with database.connect() as db:
        a = db.execute("DELETE FROM submissions WHERE participant_id = ?", (participant_id,)).rowcount
        b = db.execute("DELETE FROM hue_results WHERE participant_id = ?", (participant_id,)).rowcount
        db.execute("DELETE FROM reference_labels WHERE participant_id = ?", (participant_id,))
    return jsonify({"status": "success", "deleted": {"ishihara": a, "hue": b}})


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------

@app.route("/api/dashboard")
def dashboard():
    profiles = load_profiles()
    profile_by_id = {p["plate_id"]: p for p in profiles["plates"]} if profiles else {}

    with database.connect() as db:
        rows = db.execute("SELECT id, participant_id, responses, created_at FROM submissions ORDER BY created_at").fetchall()
        hue_n = db.execute("SELECT COUNT(*) AS n FROM hue_results").fetchone()["n"]

    scores, categories, timeline = [], Counter(), Counter()
    plate_stats = {p["id"]: {"n": 0, "correct": 0, "times": []} for p in config.PLATE_BANK}
    participants = set()

    for row in rows:
        responses = json.loads(row["responses"])
        if validate_responses(responses):      # abaikan baris lama yang tidak valid
            continue
        analysis = analyze_responses(responses)
        scores.append(analysis["score"])
        categories[analysis["category"]] += 1
        timeline[(row["created_at"] or "")[:10]] += 1
        participants.add(row["participant_id"])
        for r in analysis["per_plate"]:
            s = plate_stats[r["plate_id"]]
            s["n"] += 1
            s["correct"] += int(r["is_correct"])
            if r["response_time_ms"] is not None:
                s["times"].append(r["response_time_ms"])

    plate_accuracy = []
    for plate in config.PLATE_BANK:
        s = plate_stats[plate["id"]]
        prof = profile_by_id.get(plate["id"], {})
        plate_accuracy.append({
            "plate_id": plate["id"],
            "answer_key": plate["answer"],
            "n": s["n"],
            "correct": s["correct"],
            "accuracy": round(s["correct"] / s["n"], 3) if s["n"] else None,
            "mean_rt_ms": round(sum(s["times"]) / len(s["times"])) if s["times"] else None,
            "screening_strength": prof.get("screening_strength"),
            "probe_axis": prof.get("probe_axis"),
            "figure_ground_delta_e": (prof.get("figure_ground") or {}).get("delta_e_2000"),
        })

    total = len(config.PLATE_BANK)
    readiness = ml_pipeline.data_readiness(load_submission_table())

    return jsonify({
        "status": "success",
        "totals": {"tests": len(scores), "participants": len(participants), "hue_tests": hue_n},
        "mean_score": round(sum(scores) / len(scores), 2) if scores else None,
        "score_distribution": {
            "labels": [str(i) for i in range(total + 1)],
            "counts": [scores.count(i) for i in range(total + 1)],
            "total_plates": total,
        },
        "category_distribution": dict(categories),
        "plate_accuracy": plate_accuracy,
        "timeline": [{"date": d, "count": c} for d, c in sorted(timeline.items())],
        "data_notice": (
            "Data di sini adalah jawaban peserta tanpa label klinis. Skor hanya menunjukkan kesesuaian dengan kunci, "
            "bukan prevalensi buta warna. Data uji pengembangan dapat ikut tersimpan."
        ),
        "ml": {
            "readiness": readiness,
            "report": ml_pipeline.load_saved_report(),
            "saved_model_available": (config.MODELS_DIR / "best_model.joblib").exists(),
        },
    })


@app.route("/api/ml/status")
def ml_status():
    readiness = ml_pipeline.data_readiness(load_submission_table())
    return jsonify({"status": "success", "readiness": readiness, "report": ml_pipeline.load_saved_report()})


# ---------------------------------------------------------------------------
# Admin (peneliti)
# ---------------------------------------------------------------------------

@app.route("/api/admin/submissions")
def admin_submissions():
    if not require_admin():
        return error("Kunci admin salah.", 403)
    with database.connect() as db:
        rows = db.execute("""
            SELECT s.participant_id, COUNT(*) AS tests, MAX(s.created_at) AS last_test,
                   l.label, l.source, l.note
            FROM submissions s LEFT JOIN reference_labels l ON l.participant_id = s.participant_id
            GROUP BY s.participant_id ORDER BY last_test DESC LIMIT 200
        """).fetchall()
    return jsonify({"status": "success", "participants": [dict(r) for r in rows]})


@app.route("/api/admin/labels", methods=["POST"])
def admin_label():
    if not require_admin():
        return error("Kunci admin salah.", 403)
    data = read_json() or {}
    pid, label, source = data.get("participant_id"), str(data.get("label", "")).lower(), str(data.get("source", "")).strip()
    from ml.features import FORBIDDEN_LABEL_SOURCES, LABEL_MAP_BINARY
    if not isinstance(pid, str) or not PARTICIPANT_RE.match(pid):
        return error("participant_id tidak valid.")
    if label not in LABEL_MAP_BINARY:
        return error(f"Label harus salah satu dari: {', '.join(sorted(LABEL_MAP_BINARY))}.")
    if not source or source.lower() in FORBIDDEN_LABEL_SOURCES:
        return error("Sumber label wajib diisi dan harus berupa pemeriksaan independen (bukan skor website).")
    with database.connect() as db:
        exists = db.execute("SELECT 1 FROM submissions WHERE participant_id = ? LIMIT 1", (pid,)).fetchone()
        if not exists:
            return error("Peserta tidak ditemukan.", 404)
        db.execute(
            """INSERT INTO reference_labels (participant_id, label, source, note) VALUES (?, ?, ?, ?)
               ON CONFLICT(participant_id) DO UPDATE SET label=excluded.label, source=excluded.source,
               note=excluded.note, labeled_at=CURRENT_TIMESTAMP""",
            (pid, label, source[:80], str(data.get("note", ""))[:200]),
        )
    return jsonify({"status": "success", "message": "Label referensi disimpan."})


@app.route("/api/admin/train", methods=["POST"])
def admin_train():
    if not require_admin():
        return error("Kunci admin salah.", 403)
    report = ml_pipeline.train_and_save()
    return jsonify({"status": "success", "report": report})


# ---------------------------------------------------------------------------
# Alat warna
# ---------------------------------------------------------------------------

def _color_card(rgb):
    lab = rgb_to_lab(rgb)
    lch = lab_to_lch(lab)
    r, g, b = [float(v) for v in rgb]
    mx, mn = max(r, g, b) / 255, min(r, g, b) / 255
    delta = mx - mn
    if delta == 0:
        hue = 0.0
    elif mx == r / 255:
        hue = (60 * (((g - b) / 255) / delta)) % 360
    elif mx == g / 255:
        hue = 60 * (((b - r) / 255) / delta + 2)
    else:
        hue = 60 * (((r - g) / 255) / delta + 4)
    return {
        "hex": rgb_to_hex(rgb),
        "rgb": [int(round(v)) for v in rgb],
        "hsv": [round(hue, 1), round((delta / mx * 100) if mx else 0, 1), round(mx * 100, 1)],
        "lab": [round(float(v), 2) for v in lab],
        "lch": [round(float(v), 2) for v in lch],
    }


def _parse_hex(value):
    try:
        return hex_to_rgb(str(value))
    except (ValueError, TypeError):
        return None


@app.route("/api/color/info", methods=["POST"])
def color_info():
    data = read_json() or {}
    rgb = _parse_hex(data.get("hex"))
    if rgb is None:
        return error("Kode warna harus berformat #RRGGBB.")
    card = _color_card(rgb)
    card["simulations"] = {
        kind: {"label": CVD_LABELS[kind], "hex": rgb_to_hex(simulate_cvd(rgb, kind))}
        for kind in ("protanopia", "deuteranopia", "tritanopia", "achromatopsia")
    }
    return jsonify({"status": "success", "color": card})


@app.route("/api/color/compare", methods=["POST"])
def color_compare():
    data = read_json() or {}
    a, b = _parse_hex(data.get("a")), _parse_hex(data.get("b"))
    if a is None or b is None:
        return error("Kedua warna harus berformat #RRGGBB.")
    lab_a, lab_b = rgb_to_lab(a), rgb_to_lab(b)

    simulations = {}
    for kind in ("protanopia", "deuteranopia", "tritanopia", "achromatopsia"):
        sa, sb = simulate_cvd(a, kind), simulate_cvd(b, kind)
        de = float(delta_e_2000(rgb_to_lab(sa), rgb_to_lab(sb)))
        simulations[kind] = {
            "label": CVD_LABELS[kind], "a": rgb_to_hex(sa), "b": rgb_to_hex(sb),
            "delta_e_2000": round(de, 2), "description": describe_delta_e(de),
            "confusable": de < 6.0,
        }

    de00 = float(delta_e_2000(lab_a, lab_b))
    return jsonify({
        "status": "success",
        "a": _color_card(a), "b": _color_card(b),
        "delta_e": {
            "cie76": round(float(delta_e_76(lab_a, lab_b)), 2),
            "cie94": round(float(delta_e_94(lab_a, lab_b)), 2),
            "ciede2000": round(de00, 2),
            "description": describe_delta_e(de00),
        },
        "simulations": simulations,
        "note": "Ambang 'membingungkan' (ΔE00 < 6) adalah acuan edukatif, bukan standar klinis.",
    })


# ---------------------------------------------------------------------------
# Hue Arrangement (eksperimental)
# ---------------------------------------------------------------------------

@app.route("/api/hue/caps")
def hue_caps():
    caps = hue_test.generate_caps()
    return jsonify({"status": "success", "caps": [{"index": c["index"], "hex": c["hex"]} for c in caps],
                    "experimental": True,
                    "note": "Deret warna dibuat di CIELAB (L* dan C* tetap). Bukan Farnsworth D-15 klinis."})


@app.route("/api/hue/analyze", methods=["POST"])
def hue_analyze():
    data = read_json() or {}
    try:
        result = hue_test.analyze_order(data.get("order"))
    except ValueError as exc:
        return error(str(exc))

    response = {"status": "success", "analysis": result}
    if data.get("consent") is True:
        pid = participant_id_from(data)
        if pid is None:
            return error("participant_id tidak valid.")
        rid = str(uuid.uuid4())
        metrics = {"total_error_score": result["total_error_score"], "inversions": result["inversions"],
                   "verdict": result["verdict"]}
        with database.connect() as db:
            db.execute("INSERT INTO hue_results (id, participant_id, order_json, metrics) VALUES (?, ?, ?, ?)",
                       (rid, pid, json.dumps(data["order"]), json.dumps(metrics)))
        response.update({"saved": True, "result_id": rid, "participant_id": pid})
    return jsonify(response)


# ---------------------------------------------------------------------------
# CV Lab: analisis gambar unggahan
# ---------------------------------------------------------------------------

@app.route("/api/lab/analyze-image", methods=["POST"])
def lab_analyze_image():
    upload = request.files.get("image")
    if upload is None:
        return error("Unggah file gambar pada field 'image'.")
    try:
        result = analyze_upload(upload.read())
    except ValueError as exc:
        return error(str(exc))
    return jsonify({"status": "success", "result": result})


# ---------------------------------------------------------------------------
# Penanganan galat
# ---------------------------------------------------------------------------

@app.errorhandler(404)
def not_found(_):
    if request.path.startswith("/api/"):
        return error("Endpoint tidak ditemukan.", 404)
    return send_from_directory(config.FRONTEND_DIR, "index.html"), 404


@app.errorhandler(413)
def too_large(_):
    return error("Ukuran file melebihi 5 MB.", 413)


@app.errorhandler(500)
def server_error(_):
    return error("Terjadi kesalahan pada server.", 500)


if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)
