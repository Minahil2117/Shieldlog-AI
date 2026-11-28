"use client";

import { useEffect, useRef } from "react";
import { Download, FileText, X } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function ReportDialog({ incident, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (incident && !dialog.open) {
      dialog.showModal();
    } else if (!incident && dialog.open) {
      dialog.close();
    }
  }, [incident]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    dialog.addEventListener("close", handleClose);

    // Light-dismiss fallback for browsers lacking <dialog closedby="any">
    let pressedOutside = false;
    const isOutside = (e) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onPointerDown = (e) => {
      if (!("closedBy" in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };
    const onPointerUp = (e) => {
      if (!("closedBy" in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) {
        dialog.close("dismiss");
      }
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="report-dialog-title"
      className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      {incident && (
        <div className="flex flex-col max-h-[85vh]">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <h1 id="report-dialog-title" className="text-lg font-bold text-slate-900">
                Incident Evidence Report #{incident.id}
              </h1>
            </div>
            <form method="dialog">
              <button
                type="submit"
                value="close"
                aria-label="Close report dialog"
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          <div className="overflow-y-auto px-6 py-5 space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
              <div>
                <p className="text-xs font-medium text-slate-500">Severity & Category</p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {incident.severity} — {incident.category} ({Math.round(incident.confidence * 100)}%)
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Platform & Handle</p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {incident.platform} ({incident.perpetrator_handle || "Unknown handle"})
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Captured (UTC)</p>
                <p className="mt-0.5 text-slate-800">{incident.created_at}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">SOS Escalation</p>
                <p className="mt-0.5 text-slate-800">
                  {incident.alert_dispatched
                    ? `Dispatched (${incident.alert_target || "Alert Channel"})`
                    : "Not triggered"}
                </p>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Redacted Summary
              </h2>
              <p className="mt-1.5 rounded-lg bg-indigo-50/70 p-3 text-slate-800 border border-indigo-100">
                {incident.redacted_summary}
              </p>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Extracted Threat Indicators
              </h2>
              <ul className="mt-1.5 list-disc pl-5 space-y-1 text-slate-700">
                {(incident.evidence_indicators || []).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Verbatim Preserved Message
              </h2>
              <blockquote className="mt-1.5 rounded-lg border-l-4 border-slate-400 bg-slate-100 p-3 text-slate-800 whitespace-pre-wrap">
                {incident.raw_message}
              </blockquote>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Recommended Next Steps
              </h2>
              <ul className="mt-1.5 list-disc pl-5 space-y-1 text-slate-700">
                {(incident.recommended_actions || []).map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50 rounded-b-2xl">
            <form method="dialog">
              <button
                type="submit"
                value="close"
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Close
              </button>
            </form>
            <a
              href={`${API_BASE}/api/incidents/${incident.id}/report`}
              download
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Markdown Report
            </a>
          </div>
        </div>
      )}
    </dialog>
  );
}
