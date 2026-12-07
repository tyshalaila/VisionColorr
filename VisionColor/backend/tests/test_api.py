import io

import cv2
import numpy as np
import pytest

import config
from app import app


@pytest.fixture()
def client():
    return app.test_client()


def _payload():
    return [{"plate_id": p["id"], "answer": p["answer"], "response_time_ms": 800} for p in config.PLATE_BANK]


def test_health_and_static(client):
    assert client.get("/api/health").json["status"] == "online"
    assert client.get("/").status_code == 200
    for page in ("tes", "riwayat", "dashboard", "cv-lab", "alat-warna", "hue", "edukasi"):
        assert client.get(f"/{page}.html").status_code == 200


def test_submit_requires_consent_and_valid_data(client):
    assert client.post("/api/submit-test", json={"consent": False, "responses": _payload()}).status_code == 400
    assert client.post("/api/submit-test", json={"consent": True, "responses": []}).status_code == 400
    assert client.post("/api/submit-test", data="bukan json").status_code == 400
    bad = _payload(); bad[0]["answer"] = "999"
    assert client.post("/api/submit-test", json={"consent": True, "responses": bad}).status_code == 400


def test_submit_history_dashboard_delete(client):
    pid = "pytest-participant-0001"
    r = client.post("/api/submit-test", json={"consent": True, "participant_id": pid, "responses": _payload(), "duration_ms": 5000})
    assert r.status_code == 201 and r.json["analysis"]["score"] == 6
    h = client.get(f"/api/history/{pid}").json
    assert len(h["ishihara"]) == 1 and h["ishihara"][0]["score"] == 6
    d = client.get("/api/dashboard").json
    assert d["totals"]["tests"] >= 1 and d["ml"]["readiness"]["ready"] is False
    assert client.delete(f"/api/participant/{pid}").json["deleted"]["ishihara"] == 1
    assert client.get(f"/api/history/{pid}").json["ishihara"] == []


def test_analyze_does_not_store(client):
    before = client.get("/api/health").json["tests_stored"]
    assert client.post("/api/analyze", json={"responses": _payload()}).status_code == 200
    assert client.get("/api/health").json["tests_stored"] == before


def test_color_tools(client):
    r = client.post("/api/color/compare", json={"a": "#d2824a", "b": "#8aa65c"}).json
    assert r["delta_e"]["ciede2000"] > 5
    assert set(r["simulations"]) == {"protanopia", "deuteranopia", "tritanopia", "achromatopsia"}
    assert client.post("/api/color/compare", json={"a": "merah", "b": "#fff"}).status_code == 400
    info = client.post("/api/color/info", json={"hex": "#ffffff"}).json["color"]
    assert info["lab"][0] > 99.9


def test_hue_endpoints(client):
    assert len(client.get("/api/hue/caps").json["caps"]) == 15
    ok = client.post("/api/hue/analyze", json={"order": list(range(15))}).json["analysis"]
    assert ok["total_error_score"] == 0
    assert client.post("/api/hue/analyze", json={"order": [0, 0, 1]}).status_code == 400


def test_upload_analysis(client):
    img = np.zeros((60, 80, 3), np.uint8); img[:, :40] = (40, 60, 200); img[:, 40:] = (60, 200, 80)
    ok, buf = cv2.imencode(".png", img)
    r = client.post("/api/lab/analyze-image", data={"image": (io.BytesIO(buf.tobytes()), "x.png")}, content_type="multipart/form-data")
    assert r.status_code == 200 and r.json["result"]["palette"]
    bad = client.post("/api/lab/analyze-image", data={"image": (io.BytesIO(b"bukan gambar"), "x.png")}, content_type="multipart/form-data")
    assert bad.status_code == 400


def test_admin_requires_key_and_rejects_website_labels(client):
    assert client.get("/api/admin/submissions").status_code == 403
    pid = "pytest-participant-0002"
    client.post("/api/submit-test", json={"consent": True, "participant_id": pid, "responses": _payload()})
    h = {"X-Admin-Key": config.ADMIN_KEY}
    assert client.post("/api/admin/labels", headers=h, json={"participant_id": pid, "label": "normal", "source": "website"}).status_code == 400
    assert client.post("/api/admin/labels", headers=h, json={"participant_id": pid, "label": "normal", "source": "Ishihara 38 plate oleh optometris"}).status_code == 200
    client.delete(f"/api/participant/{pid}")
