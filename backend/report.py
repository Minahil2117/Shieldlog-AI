from typing import Any, Dict


def build_markdown_report(incident: Dict[str, Any]) -> str:
    """Format a logged incident into a clean, shareable Markdown evidence report."""
    indicators = "\n".join(f"- {item}" for item in incident.get("evidence_indicators", [])) or "- None extracted"
    actions = "\n".join(f"- [ ] {step}" for step in incident.get("recommended_actions", [])) or "- [ ] Review with support contact"

    return f"""# ShieldLog Incident Evidence Report #{incident['id']}

- **Timestamp (UTC):** {incident['created_at']}
- **Platform:** {incident['platform']}
- **Reported Account / Handle:** {incident.get('perpetrator_handle') or 'Not specified'}
- **Severity:** `{incident['severity']}`
- **Category:** `{incident['category']}` (Confidence: {int(float(incident['confidence']) * 100)}%)
- **Automation Mode:** `{incident['automation_mode']}`
- **SOS Alert Dispatched:** {'Yes (' + (incident.get('alert_target') or 'Configured Channel') + ')' if incident.get('alert_dispatched') else 'No'}

---

## 1. Redacted Executive Summary
{incident['redacted_summary']}

## 2. Extracted Threat & Evidence Indicators
{indicators}

## 3. Verbatim Preserved Message
> {incident['raw_message']}

## 4. Recommended Next Steps
{actions}

---
*Generated automatically by ShieldLog AI Harassment Triage & Evidence Vault.*
"""
