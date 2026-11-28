from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from db import delete_incident, get_incident, init_db, insert_incident, list_incidents
from report import build_markdown_report
from triage import run_automation_pipeline

load_dotenv()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="ShieldLog AI Automation API",
    description="Automated online harassment triage, SOS routing, and evidence vault.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class IncidentCreate(BaseModel):
    platform: str = Field(..., min_length=1, max_length=60)
    perpetrator_handle: str = Field(default="", max_length=120)
    raw_message: str = Field(..., min_length=3, max_length=5000)
    trusted_contact: str = Field(default="", max_length=160)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "shieldlog-api"}


@app.get("/api/incidents")
def get_all_incidents(severity: Optional[str] = Query(default=None)):
    init_db()
    items = list_incidents(severity=severity)
    return {"incidents": items, "count": len(items)}


@app.get("/api/stats")
def get_stats():
    init_db()
    items = list_incidents()
    by_severity = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    alerts_sent = 0
    for item in items:
        sev = item.get("severity", "Medium")
        if sev in by_severity:
            by_severity[sev] += 1
        if item.get("alert_dispatched"):
            alerts_sent += 1
    return {
        "total": len(items),
        "alerts_sent": alerts_sent,
        "by_severity": by_severity,
    }


@app.post("/api/incidents", status_code=201)
async def create_incident(payload: IncidentCreate):
    init_db()
    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    triage_result = await run_automation_pipeline(
        platform=payload.platform.strip(),
        perpetrator_handle=payload.perpetrator_handle.strip(),
        raw_message=payload.raw_message.strip(),
        trusted_contact=payload.trusted_contact.strip(),
        created_at=created_at,
    )

    stored = insert_incident(
        {
            "created_at": created_at,
            "platform": payload.platform.strip(),
            "perpetrator_handle": payload.perpetrator_handle.strip(),
            "raw_message": payload.raw_message.strip(),
            **triage_result,
        }
    )
    return stored


@app.get("/api/incidents/{incident_id}/report")
def export_incident_report(incident_id: int):
    init_db()
    incident = get_incident(incident_id)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    markdown = build_markdown_report(incident)
    return PlainTextResponse(
        content=markdown,
        media_type="text/markdown",
        headers={
            "Content-Disposition": f'attachment; filename="shieldlog-report-{incident_id}.md"'
        },
    )


@app.delete("/api/incidents/{incident_id}")
def remove_incident(incident_id: int):
    init_db()
    deleted = delete_incident(incident_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Incident not found")
    return {"deleted": True, "id": incident_id}
