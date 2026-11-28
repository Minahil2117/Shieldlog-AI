"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Workflow,
} from "lucide-react";
import ReportDialog from "../components/ReportDialog";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const SAMPLE_CASES = [
  {
    label: "Critical Doxxing Threat",
    platform: "Instagram",
    perpetrator_handle: "@throwaway_992",
    raw_message:
      "Delete your post tonight or I am leaking your home address and phone number 555-234-8891 to everyone. Watch your back.",
  },
  {
    label: "High Stalking Alert",
    platform: "X (Twitter)",
    perpetrator_handle: "@watcher_x",
    raw_message:
      "I saw you leaving the engineering building at 6pm. Making a new account every time you block me won't stop me from following you.",
  },
  {
    label: "Medium Hostile DM",
    platform: "LinkedIn",
    perpetrator_handle: "@toxic_recruiter",
    raw_message:
      "Women do not belong in AI engineering, stop applying to roles you are clearly unqualified for.",
  },
];

const SEVERITY_BADGE = {
  Critical: {
    classes: "bg-rose-100 text-rose-800 border-rose-300",
    label: "Critical",
  },
  High: {
    classes: "bg-amber-100 text-amber-900 border-amber-300",
    label: "High",
  },
  Medium: {
    classes: "bg-sky-100 text-sky-900 border-sky-300",
    label: "Medium",
  },
  Low: {
    classes: "bg-slate-100 text-slate-800 border-slate-300",
    label: "Low",
  },
};

export default function HomePage() {
  const [platform, setPlatform] = useState("Instagram");
  const [perpetratorHandle, setPerpetratorHandle] = useState("");
  const [rawMessage, setRawMessage] = useState("");
  const [trustedContact, setTrustedContact] = useState("");

  const [incidents, setIncidents] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    alerts_sent: 0,
    by_severity: { Critical: 0, High: 0, Medium: 0, Low: 0 },
  });
  const [severityFilter, setSeverityFilter] = useState("All");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [latestIncident, setLatestIncident] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);

  const loadVault = useCallback(async (filter = severityFilter) => {
    try {
      const query = filter !== "All" ? `?severity=${encodeURIComponent(filter)}` : "";
      const [incRes, statsRes] = await Promise.all([
        fetch(`${API_BASE}/api/incidents${query}`),
        fetch(`${API_BASE}/api/stats`),
      ]);
      if (incRes.ok) {
        const incData = await incRes.json();
        setIncidents(incData.incidents || []);
      }
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }
    } catch {
      setErrorMessage("Could not connect to FastAPI backend on port 8000. Start uvicorn first.");
    }
  }, [severityFilter]);

  useEffect(() => {
    loadVault(severityFilter);
  }, [loadVault, severityFilter]);

  const applySample = (sample) => {
    setPlatform(sample.platform);
    setPerpetratorHandle(sample.perpetrator_handle);
    setRawMessage(sample.raw_message);
    setErrorMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    if (!rawMessage.trim() || rawMessage.trim().length < 5) {
      setErrorMessage("Please enter at least 5 characters of the message to analyze.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/incidents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          perpetrator_handle: perpetratorHandle,
          raw_message: rawMessage,
          trusted_contact: trustedContact,
        }),
      });

      if (!res.ok) {
        throw new Error(`Server responded with ${res.status}`);
      }

      const created = await res.json();
      setLatestIncident(created);
      setStatusMessage(
        `Automation completed (${created.automation_mode}): Classified as ${created.severity} ${created.category}.`
      );
      setRawMessage("");
      setPerpetratorHandle("");
      await loadVault(severityFilter);
    } catch (err) {
      setErrorMessage(`Failed to run triage automation: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/api/incidents/${id}`, { method: "DELETE" });
      if (res.ok) {
        if (latestIncident?.id === id) setLatestIncident(null);
        await loadVault(severityFilter);
      }
    } catch {
      setErrorMessage("Failed to delete incident.");
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="visually-hidden">
        Skip to main content
      </a>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                ShieldLog AI
              </h1>
              <p className="text-xs text-slate-500">
                Automated Harassment Triage, SOS Escalation &amp; Evidence Vault
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-medium text-indigo-800">
            <Workflow className="h-4 w-4" aria-hidden="true" />
            <span>n8n Cloud + Gemini + FastAPI</span>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        {/* Live status announcer */}
        <div aria-live="polite" className="visually-hidden">
          {statusMessage}
        </div>

        {/* Summary KPI Cards */}
        <section aria-label="Vault statistics" className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Total Logged</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
            <p className="text-xs font-medium text-rose-700">Critical Threats</p>
            <p className="mt-1 text-2xl font-bold text-rose-900">
              {stats.by_severity?.Critical || 0}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
            <p className="text-xs font-medium text-amber-800">High Severity</p>
            <p className="mt-1 text-2xl font-bold text-amber-900">
              {stats.by_severity?.High || 0}
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
            <p className="text-xs font-medium text-indigo-700">SOS Alerts Triggered</p>
            <p className="mt-1 text-2xl font-bold text-indigo-900">{stats.alerts_sent}</p>
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Column: Intake Form */}
          <section className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-lg font-bold text-slate-900">Log &amp; Triage Incident</h2>
              <p className="mt-1 text-sm text-slate-600">
                Paste an abusive message to run automated AI classification, PII redaction, and SOS routing.
              </p>

              {/* Quick demo test samples */}
              <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Quick Demo Samples
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {SAMPLE_CASES.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => applySample(sample)}
                      className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="platform" className="block text-sm font-medium text-slate-800">
                    Platform <span aria-hidden="true" className="text-rose-600">*</span>
                  </label>
                  <select
                    id="platform"
                    name="platform"
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    required
                    className="mt-1 block w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="X (Twitter)">X (Twitter)</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Email">Email</option>
                    <option value="Discord">Discord</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="handle" className="block text-sm font-medium text-slate-800">
                    Perpetrator Handle (optional)
                  </label>
                  <span id="handle-hint" className="block text-xs text-slate-500 mt-0.5">
                    Example: @username or sender email
                  </span>
                  <input
                    id="handle"
                    name="perpetrator_handle"
                    type="text"
                    value={perpetratorHandle}
                    onChange={(e) => setPerpetratorHandle(e.target.value)}
                    aria-describedby="handle-hint"
                    autocorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="mt-1 block w-full min-h-11 rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900"
                    placeholder="@account_handle"
                  />
                </div>

                <div>
                  <label htmlFor="raw-message" className="block text-sm font-medium text-slate-800">
                    Reported Message <span aria-hidden="true" className="text-rose-600">*</span>
                  </label>
                  <span id="msg-hint" className="block text-xs text-slate-500 mt-0.5">
                    Minimum 5 characters. Personal phone numbers and emails are automatically redacted in summaries.
                  </span>
                  <textarea
                    id="raw-message"
                    name="raw_message"
                    rows={4}
                    required
                    minLength={5}
                    aria-describedby="msg-hint"
                    value={rawMessage}
                    onChange={(e) => setRawMessage(e.target.value)}
                    className="field-input mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base text-slate-900"
                    placeholder="Paste the message or threat here..."
                  />
                  <p className="field-error mt-1 text-xs font-medium text-rose-600">
                    Error: Enter at least 5 characters so the AI automation can analyze it.
                  </p>
                </div>

                <div>
                  <label htmlFor="trusted-contact" className="block text-sm font-medium text-slate-800">
                    Trusted Contact for High/Critical SOS Alerts (optional)
                  </label>
                  <span id="contact-hint" className="block text-xs text-slate-500 mt-0.5">
                    Format: friend@example.com — notified only if threat is High or Critical.
                  </span>
                  <input
                    id="trusted-contact"
                    name="trusted_contact"
                    type="email"
                    autoComplete="email"
                    aria-describedby="contact-hint"
                    value={trustedContact}
                    onChange={(e) => setTrustedContact(e.target.value)}
                    className="field-input mt-1 block w-full min-h-11 rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900"
                    placeholder="trusted.contact@example.com"
                  />
                  <p className="field-error mt-1 text-xs font-medium text-rose-600">
                    Error: Enter a valid email address like name@example.com.
                  </p>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex w-full min-h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {isSubmitting ? "Running AI Automation..." : "Run AI Triage & Log Evidence"}
                </button>
              </form>
            </div>
          </section>

          {/* Right Column: Live Pipeline Execution + Evidence Vault */}
          <section className="lg:col-span-7 space-y-6">
            {/* Live Pipeline Execution Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Live Automation Pipeline Trace
                </h2>
                {latestIncident && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                    Mode: {latestIncident.automation_mode}
                  </span>
                )}
              </div>

              {!latestIncident ? (
                <p className="mt-3 text-sm text-slate-500">
                  Submit an incident or click a demo sample on the left to watch each automated workflow step execute in real time.
                </p>
              ) : (
                <ol className="mt-4 space-y-3">
                  {latestIncident.pipeline_steps.map((step, index) => (
                    <li
                      key={index}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                    >
                      <div className="flex items-start gap-3">
                        <CheckCircle2
                          className={`h-5 w-5 shrink-0 mt-0.5 ${
                            step.status === "completed" ? "text-emerald-600" : "text-amber-600"
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{step.step}</p>
                          <p className="text-xs text-slate-600">{step.detail}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 shrink-0">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {step.duration_ms} ms
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Evidence Vault */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">Evidence Vault</h2>

                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by severity">
                  {["All", "Critical", "High", "Medium", "Low"].map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setSeverityFilter(level)}
                      aria-pressed={severityFilter === level}
                      className={`min-h-9 rounded-lg px-3 py-1 text-xs font-semibold border ${
                        severityFilter === level
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              {incidents.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <ShieldAlert className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-slate-700">No logged incidents yet</p>
                  <p className="text-xs text-slate-500">
                    Your automated triage results and downloadable reports will appear here.
                  </p>
                </div>
              ) : (
                <ul className="mt-4 space-y-4">
                  {incidents.map((item) => {
                    const badge = SEVERITY_BADGE[item.severity] || SEVERITY_BADGE.Medium;
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl border border-slate-200 p-4 hover:border-slate-300 transition-colors"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {item.category}
                            </span>
                            <span className="text-xs text-slate-500">
                              {item.platform} • {item.perpetrator_handle || "Unknown handle"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {item.alert_dispatched && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                                SOS Sent
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedReport(item)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              Report
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              aria-label={`Delete incident ${item.id}`}
                              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <p className="mt-2.5 text-sm text-slate-800">{item.redacted_summary}</p>
                        <p className="mt-1.5 text-xs text-slate-500">
                          Logged: {item.created_at} • Confidence: {Math.round(item.confidence * 100)}%
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        ShieldLog — Built for InnovateHER Hackathon: Girls Who Code (Safety &amp; Accessibility Track)
      </footer>

      <ReportDialog incident={selectedReport} onClose={() => setSelectedReport(null)} />
    </div>
  );
}
