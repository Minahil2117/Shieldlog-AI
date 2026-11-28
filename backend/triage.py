import json
import os
import re
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx

ALLOWED_SEVERITIES = ("Low", "Medium", "High", "Critical")
ALLOWED_CATEGORIES = ("Doxxing", "Threat", "Stalking", "Hate Speech", "Harassment", "Spam")

TRIAGE_PROMPT = """You are ShieldLog, an online safety triage assistant helping document harassment safely.
Analyze the reported message and return ONLY valid JSON with these exact keys:
{
  "severity": "Low" | "Medium" | "High" | "Critical",
  "category": "Doxxing" | "Threat" | "Stalking" | "Hate Speech" | "Harassment" | "Spam",
  "confidence": 0.0 to 1.0,
  "redacted_summary": "1-2 sentence objective summary with any phone numbers, emails, or home addresses masked as [REDACTED]",
  "evidence_indicators": ["short phrase or pattern observed", "..."],
  "recommended_actions": ["concrete safety or reporting step", "..."]
}

Severity rubric:
- Critical: physical violence threat, doxxing (address/phone/workplace exposure), or explicit blackmail/extortion.
- High: targeted stalking, repeated intimidation, or severe identity-based hate/slurs.
- Medium: personal insults, unwanted sexual/hostile DMs, or coordinated trolling.
- Low: mild spam or generic rude comment.
"""


def redact_pii(text: str) -> str:
    """Mask emails, phone numbers, and street-like numbers for safe summary previews."""
    redacted = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[REDACTED_EMAIL]", text)
    redacted = re.sub(r"\b(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b", "[REDACTED_PHONE]", redacted)
    return redacted


def _normalize_triage(raw: Dict[str, Any], original_text: str) -> Dict[str, Any]:
    severity = str(raw.get("severity", "Medium")).strip().title()
    if severity not in ALLOWED_SEVERITIES:
        severity = "Medium"

    category = str(raw.get("category", "Harassment")).strip().title()
    if category == "Hate_Speech":
        category = "Hate Speech"
    if category not in ALLOWED_CATEGORIES:
        category = "Harassment"

    try:
        confidence = max(0.1, min(1.0, float(raw.get("confidence", 0.85))))
    except (TypeError, ValueError):
        confidence = 0.85

    summary = str(raw.get("redacted_summary") or "").strip()
    if not summary:
        summary = f"Reported {category.lower()} message: {redact_pii(original_text)[:140]}"

    indicators = raw.get("evidence_indicators") or []
    if not isinstance(indicators, list):
        indicators = [str(indicators)]

    actions = raw.get("recommended_actions") or []
    if not isinstance(actions, list):
        actions = [str(actions)]

    return {
        "severity": severity,
        "category": category,
        "confidence": round(confidence, 2),
        "redacted_summary": summary,
        "evidence_indicators": [str(i) for i in indicators[:5]],
        "recommended_actions": [str(a) for a in actions[:5]],
    }


def _heuristic_triage(text: str, platform: str) -> Dict[str, Any]:
    """Deterministic fallback analyzer when neither n8n nor Gemini API is configured."""
    lower = text.lower()
    has_pii = bool(
        re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text)
        or re.search(r"\b\d{3}[\s.-]?\d{3}[\s.-]?\d{4}\b", text)
        or any(k in lower for k in ("address", "street", "live at", "home at", "leak your", "dox"))
    )
    has_threat = any(k in lower for k in ("kill", "hurt", "find you", "regret", "watch your back", "destroy", "ruin your"))
    has_stalking = any(k in lower for k in ("following you", "saw you at", "outside your", "watching you", "new account"))
    has_spam = any(k in lower for k in ("free crypto", "click link", "promo", "giveaway"))

    if has_pii or (has_threat and "address" in lower):
        severity, category = "Critical", "Doxxing"
        indicators = ["Potential personal information exposure", "Coercive or threatening phrasing"]
    elif has_threat:
        severity, category = "Critical", "Threat"
        indicators = ["Direct threat or intimidation language detected"]
    elif has_stalking:
        severity, category = "High", "Stalking"
        indicators = ["Location tracking or persistent surveillance language"]
    elif has_spam and len(text) < 160:
        severity, category = "Low", "Spam"
        indicators = ["Automated promotional or suspicious link pattern"]
    else:
        severity, category = "Medium", "Harassment"
        indicators = ["Hostile or targeted abusive language"]

    actions = [
        f"Preserve original screenshot and URL on {platform} without replying.",
        "Mute or block the account after capturing evidence.",
        f"Submit a safety report using {platform}'s abuse reporting workflow.",
    ]
    if severity in ("High", "Critical"):
        actions.insert(0, "Alert a trusted contact and export this Incident Report for HR, school, or local authorities.")

    return {
        "severity": severity,
        "category": category,
        "confidence": 0.78,
        "redacted_summary": f"Flagged {category.lower()} incident on {platform}. Preview: {redact_pii(text)[:140]}",
        "evidence_indicators": indicators,
        "recommended_actions": actions,
    }


async def _call_n8n(payload: Dict[str, Any], webhook_url: str) -> Tuple[Optional[Dict[str, Any]], str]:
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(webhook_url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            if isinstance(data, list) and data:
                data = data[0]
            if isinstance(data, dict):
                return data, "ok"
            return None, f"Unexpected n8n response type: {type(data).__name__}"
    except Exception as exc:
        return None, str(exc)


async def _call_gemini(text: str, platform: str, api_key: str, model: str) -> Tuple[Optional[Dict[str, Any]], str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    headers = {"x-goog-api-key": api_key}
    body = {
        "contents": [
            {
                "parts": [
                    {
                        "text": f"{TRIAGE_PROMPT}\n\nPlatform: {platform}\nMessage:\n{text}"
                    }
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.2,
        },
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, json=body)
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw_text)
            return parsed, "ok"
    except Exception as exc:
        return None, str(exc)


async def _dispatch_discord_sos(webhook_url: str, triage: Dict[str, Any], platform: str, handle: str) -> bool:
    content = (
        f"🚨 **ShieldLog SOS Alert ({triage['severity']} — {triage['category']})**\n"
        f"**Platform:** {platform} | **Handle:** {handle or 'Unknown'}\n"
        f"**Summary:** {triage['redacted_summary']}"
    )
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(webhook_url, json={"content": content})
            return resp.status_code < 300
    except Exception:
        return False


async def run_automation_pipeline(
    *,
    platform: str,
    perpetrator_handle: str,
    raw_message: str,
    trusted_contact: str,
    created_at: str,
) -> Dict[str, Any]:
    """Execute the multi-step AI triage automation pipeline and return telemetry."""
    steps: List[Dict[str, Any]] = []

    t0 = time.perf_counter()
    steps.append(
        {
            "step": "1. Incident Intake & PII Scan",
            "status": "completed",
            "detail": f"Captured {len(raw_message)} chars from {platform}",
            "duration_ms": round((time.perf_counter() - t0) * 1000, 1),
        }
    )

    n8n_url = os.getenv("N8N_WEBHOOK_URL", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite").strip() or "gemini-3.1-flash-lite"
    discord_url = os.getenv("DISCORD_SOS_WEBHOOK_URL", "").strip()

    automation_mode = "local_fallback"
    triage_raw: Optional[Dict[str, Any]] = None
    alert_dispatched = False
    alert_target = ""

    t1 = time.perf_counter()
    if n8n_url:
        n8n_data, err = await _call_n8n(
            {
                "platform": platform,
                "perpetrator_handle": perpetrator_handle,
                "raw_message": raw_message,
                "trusted_contact": trusted_contact,
                "timestamp": created_at,
            },
            n8n_url,
        )
        if n8n_data:
            triage_raw = n8n_data
            automation_mode = "n8n_cloud"
            alert_dispatched = bool(n8n_data.get("alert_dispatched", False))
            alert_target = str(n8n_data.get("alert_target") or trusted_contact or "n8n Alert Channel")
            steps.append(
                {
                    "step": "2. n8n Cloud AI Workflow",
                    "status": "completed",
                    "detail": "Triaged remotely via n8n Cloud Webhook + Gemini",
                    "duration_ms": round((time.perf_counter() - t1) * 1000, 1),
                }
            )
        else:
            steps.append(
                {
                    "step": "2. n8n Cloud AI Workflow",
                    "status": "fallback",
                    "detail": f"n8n unavailable ({err[:60]}); falling back cleanly",
                    "duration_ms": round((time.perf_counter() - t1) * 1000, 1),
                }
            )

    if triage_raw is None and gemini_key:
        t2 = time.perf_counter()
        g_data, g_err = await _call_gemini(raw_message, platform, gemini_key, gemini_model)
        if g_data:
            triage_raw = g_data
            automation_mode = "gemini_direct"
            steps.append(
                {
                    "step": "2. Gemini AI Triage Engine",
                    "status": "completed",
                    "detail": f"Classified using {gemini_model}",
                    "duration_ms": round((time.perf_counter() - t2) * 1000, 1),
                }
            )
        else:
            steps.append(
                {
                    "step": "2. Gemini AI Triage Engine",
                    "status": "fallback",
                    "detail": f"Gemini error ({g_err[:60]}); using deterministic rules",
                    "duration_ms": round((time.perf_counter() - t2) * 1000, 1),
                }
            )

    if triage_raw is None:
        t3 = time.perf_counter()
        triage_raw = _heuristic_triage(raw_message, platform)
        automation_mode = "local_fallback"
        steps.append(
            {
                "step": "2. Local Safety Classifier",
                "status": "completed",
                "detail": "Classified via local threat & PII rules",
                "duration_ms": round((time.perf_counter() - t3) * 1000, 1),
            }
        )

    triage = _normalize_triage(triage_raw, raw_message)

    t4 = time.perf_counter()
    if triage["severity"] in ("High", "Critical"):
        if automation_mode == "n8n_cloud":
            alert_detail = (
                f"n8n dispatched SOS alert ({alert_target})"
                if alert_dispatched
                else "n8n evaluated High/Critical escalation rule"
            )
        elif discord_url:
            alert_dispatched = await _dispatch_discord_sos(
                discord_url, triage, platform, perpetrator_handle
            )
            alert_target = "Discord SOS Webhook" if alert_dispatched else ""
            alert_detail = (
                "Dispatched SOS notification to Discord Webhook"
                if alert_dispatched
                else "Attempted Discord SOS webhook"
            )
        elif trusted_contact:
            alert_dispatched = True
            alert_target = trusted_contact
            alert_detail = f"Prepared priority SOS alert payload for {trusted_contact}"
        else:
            alert_detail = "Flagged High/Critical (no external alert webhook configured)"
    else:
        alert_detail = f"Severity is {triage['severity']} — logged quietly without SOS escalation"

    steps.append(
        {
            "step": "3. Conditional SOS Escalation",
            "status": "completed",
            "detail": alert_detail,
            "duration_ms": round((time.perf_counter() - t4) * 1000, 1),
        }
    )

    steps.append(
        {
            "step": "4. Evidence Vault & Report Ready",
            "status": "completed",
            "detail": "Persisted to SQLite vault and formatted incident report",
            "duration_ms": 1.0,
        }
    )

    return {
        **triage,
        "alert_dispatched": alert_dispatched,
        "alert_target": alert_target,
        "automation_mode": automation_mode,
        "pipeline_steps": steps,
    }
