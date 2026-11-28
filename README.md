# ShieldLog AI — Automated Harassment Triage & Evidence Vault

**Built for InnovateHER Hackathon: Girls Who Code** | **Track:** Safety & Accessibility

ShieldLog AI is an end-to-end **AI automation platform** designed to reduce the emotional and administrative burden of documenting online harassment. Users submit abusive messages or threats, an **n8n Cloud + Google Gemini** workflow classifies severity and redacts personal details, high-risk threats trigger automated SOS alerts, and everything is stored in a structured Evidence Vault with one-click Markdown report exports.

---

## Key Features

- **n8n Cloud AI Automation Workflow (`n8n/shieldlog-workflow.json`):** Webhook-triggered pipeline using `gemini-3.1-flash-lite` for structured JSON classification, PII masking, and conditional `High`/`Critical` SOS routing.
- **Resilient Multi-Mode Orchestration:** Automatically routes through **n8n Cloud** first, with seamless fallback to **Direct Gemini REST API** or **Deterministic Safety Rules** if offline.
- **Live Automation Pipeline Trace:** Visualizes every workflow stage (`Incident Intake` → `AI Triage` → `Conditional SOS Escalation` → `Vault & Report`) with execution mode and timing in real time.
- **Evidence Vault & Filtering:** Persists incidents in SQLite with severity badges (`Critical`, `High`, `Medium`, `Low`), category tags (`Doxxing`, `Threat`, `Stalking`, `Hate Speech`, `Harassment`, `Spam`), and instant filtering.
- **One-Click Incident Reports:** Accessible native modal report viewer with downloadable `.md` evidence reports containing redacted summaries, threat indicators, verbatim text, and platform safety actions.

---

## Architecture

```text
Next.js Dashboard (Frontend UI)
        │  POST /api/incidents
        ▼
Python FastAPI + SQLite (API & Evidence Vault)
        │  Webhook POST
        ▼
n8n Cloud Workflow (n8n/shieldlog-workflow.json)
   ├─ 1. Webhook Trigger
   ├─ 2. Gemini 3.1 Flash Lite Triage (JSON classification + PII redaction)
   ├─ 3. Parse AI Output (Code node normalization)
   ├─ 4. IF Severity == High or Critical
   │      ├─ True  ──► Prepare SOS Alert
   │      └─ False ──► Standard Vault Log
   └─ 5. Respond to Webhook ──► Structured Triage JSON
```

---

## Project Structure

```text
shieldlog/
├── backend/
│   ├── main.py              # FastAPI endpoints & CORS
│   ├── triage.py            # n8n Cloud / Gemini / local triage pipeline
│   ├── db.py                # SQLite persistence layer
│   ├── report.py            # Markdown incident report builder
│   ├── tests/test_api.py    # FastAPI TestClient verification suite
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/app/page.js      # Dashboard, intake form, pipeline trace & vault
│   ├── src/app/layout.js
│   ├── src/app/globals.css
│   ├── src/components/ReportDialog.js
│   └── package.json
└── n8n/
    └── shieldlog-workflow.json  # Ready-to-import n8n Cloud workflow
```

---

## Quick Start

### 1. Import the n8n Cloud Workflow
1. Sign in to [app.n8n.cloud](https://app.n8n.cloud) and create a new workflow.
2. Open **⋯ (Menu) → Import from File** and select `n8n/shieldlog-workflow.json`.
3. Open the **Gemini AI Triage** node and set the `x-goog-api-key` header to your Gemini API key.
4. Click **Publish**, then copy the **Production URL** from the **Webhook** node.

### 2. Run the FastAPI Backend
```powershell
cd backend
pip install -r requirements.txt
copy .env.example .env
```
Update `backend/.env` with your `N8N_WEBHOOK_URL` (and optionally `GEMINI_API_KEY` / `DISCORD_SOS_WEBHOOK_URL`), then run:
```powershell
python -m uvicorn main:app --reload --port 8000
```

Run backend tests:
```powershell
python -m pytest -v
```

### 3. Run the Next.js Frontend
```powershell
cd frontend
npm install
npm run dev
```
*(If your backend runs on a custom port, create `frontend/.env.local` with `NEXT_PUBLIC_API_URL=http://127.0.0.1:8001` before starting.)*

Open **http://localhost:3000** in your browser.

---

## AI Disclosure
This project uses **Google Gemini (`gemini-3.1-flash-lite`)** orchestrated via **n8n Cloud** (with an optional direct REST fallback in FastAPI) to classify harassment severity, redact personal contact details in summaries, extract threat indicators, and suggest platform-specific safety actions.
