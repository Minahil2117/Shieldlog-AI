import json
import os
import sqlite3
from contextlib import contextmanager
from typing import Any, Dict, List, Optional

DEFAULT_DB_PATH = os.path.join(os.path.dirname(__file__), "shieldlog.db")


def get_db_path() -> str:
    return os.getenv("DB_PATH", DEFAULT_DB_PATH)


@contextmanager
def get_conn():
    conn = sqlite3.connect(get_db_path())
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    """Create the incidents table if it does not already exist."""
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS incidents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                platform TEXT NOT NULL,
                perpetrator_handle TEXT,
                raw_message TEXT NOT NULL,
                redacted_summary TEXT NOT NULL,
                severity TEXT NOT NULL,
                category TEXT NOT NULL,
                confidence REAL NOT NULL,
                evidence_indicators TEXT NOT NULL,
                recommended_actions TEXT NOT NULL,
                alert_dispatched INTEGER NOT NULL DEFAULT 0,
                alert_target TEXT,
                automation_mode TEXT NOT NULL,
                pipeline_steps TEXT NOT NULL
            )
            """
        )


def _row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    data = dict(row)
    data["evidence_indicators"] = json.loads(data["evidence_indicators"])
    data["recommended_actions"] = json.loads(data["recommended_actions"])
    data["pipeline_steps"] = json.loads(data["pipeline_steps"])
    data["alert_dispatched"] = bool(data["alert_dispatched"])
    return data


def insert_incident(record: Dict[str, Any]) -> Dict[str, Any]:
    """Persist a triaged incident and return the stored row."""
    with get_conn() as conn:
        cursor = conn.execute(
            """
            INSERT INTO incidents (
                created_at, platform, perpetrator_handle, raw_message,
                redacted_summary, severity, category, confidence,
                evidence_indicators, recommended_actions,
                alert_dispatched, alert_target, automation_mode, pipeline_steps
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["created_at"],
                record["platform"],
                record.get("perpetrator_handle", ""),
                record["raw_message"],
                record["redacted_summary"],
                record["severity"],
                record["category"],
                float(record["confidence"]),
                json.dumps(record["evidence_indicators"]),
                json.dumps(record["recommended_actions"]),
                1 if record.get("alert_dispatched") else 0,
                record.get("alert_target", ""),
                record["automation_mode"],
                json.dumps(record["pipeline_steps"]),
            ),
        )
        new_id = cursor.lastrowid
        row = conn.execute("SELECT * FROM incidents WHERE id = ?", (new_id,)).fetchone()
        return _row_to_dict(row)


def list_incidents(severity: Optional[str] = None) -> List[Dict[str, Any]]:
    """Return all incidents ordered newest-first, optionally filtered by severity."""
    with get_conn() as conn:
        if severity and severity.lower() != "all":
            rows = conn.execute(
                "SELECT * FROM incidents WHERE LOWER(severity) = LOWER(?) ORDER BY id DESC",
                (severity,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM incidents ORDER BY id DESC").fetchall()
        return [_row_to_dict(r) for r in rows]


def get_incident(incident_id: int) -> Optional[Dict[str, Any]]:
    """Fetch a single incident by ID."""
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
        return _row_to_dict(row) if row else None


def delete_incident(incident_id: int) -> bool:
    """Delete an incident by ID; returns True if a row was removed."""
    with get_conn() as conn:
        cursor = conn.execute("DELETE FROM incidents WHERE id = ?", (incident_id,))
        return cursor.rowcount > 0
