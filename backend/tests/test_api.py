import os
import sys

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import main as backend_main


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test_shieldlog.db"))
    monkeypatch.setenv("N8N_WEBHOOK_URL", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("DISCORD_SOS_WEBHOOK_URL", "")
    return TestClient(backend_main.app)


def test_incident_pipeline_and_report(client):
    resp = client.post(
        "/api/incidents",
        json={
            "platform": "Instagram",
            "perpetrator_handle": "@anon_user99",
            "raw_message": "I know your address and will find you if you do not delete your post. Call 555-123-4567.",
            "trusted_contact": "sister@example.com",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["severity"] == "Critical"
    assert data["category"] == "Doxxing"
    assert data["alert_dispatched"] is True
    assert "[REDACTED_PHONE]" in data["redacted_summary"]
    assert len(data["pipeline_steps"]) == 4

    list_resp = client.get("/api/incidents")
    assert list_resp.status_code == 200
    assert list_resp.json()["count"] == 1

    stats_resp = client.get("/api/stats")
    assert stats_resp.status_code == 200
    assert stats_resp.json()["by_severity"]["Critical"] == 1

    report_resp = client.get(f"/api/incidents/{data['id']}/report")
    assert report_resp.status_code == 200
    assert "ShieldLog Incident Evidence Report" in report_resp.text

    del_resp = client.delete(f"/api/incidents/{data['id']}")
    assert del_resp.status_code == 200
    assert client.get("/api/incidents").json()["count"] == 0
