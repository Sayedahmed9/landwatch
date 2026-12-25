"use client";

import { useEffect, useState } from "react";
import { fetchModelInfo } from "@/lib/api";
import { STAGE_LABELS } from "@/lib/stages";
import type { ModelInfo } from "@/lib/types";

const PREFS_KEY = "landwatch_officer_prefs";

interface Prefs {
  defaultAlertThreshold: "High" | "Medium" | "Critical";
  density: "comfortable" | "compact";
}

function formatDate(iso?: string) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function SettingsPage() {
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<Prefs>({
    defaultAlertThreshold: "High",
    density: "comfortable",
  });
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) setPrefs((p) => ({ ...p, ...JSON.parse(raw) }));
    } catch {
      // ignore storage errors
    }
    fetchModelInfo()
      .then((info) => setModelInfo(info))
      .finally(() => setLoading(false));
  }, []);

  function savePrefs() {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch {
      // ignore storage errors
    }
  }

  const allModels = modelInfo?.metrics?.all_results ?? [];
  const baselines = modelInfo?.stage_baselines ?? {};
  const dbLabel =
    modelInfo?.database_mode === "postgresql"
      ? "PostgreSQL (primary)"
      : modelInfo?.database_mode === "sqlite-local"
      ? "Local SQLite demo fallback"
      : modelInfo?.database_mode ?? "Unknown";

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      <header>
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-forest-700">
          Operations · Configuration
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Settings &amp; Model Status</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-2">
          Live runtime status, trained model evaluation metrics, statutory stage baselines, and
          local officer display preferences.
        </p>
      </header>

      {/* Runtime health */}
      <section className="rounded-card border border-line bg-cream-surface p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Runtime &amp; model status</h2>
        {loading ? (
          <div className="mt-4 h-20 animate-pulse rounded bg-cream-deep" />
        ) : (
          <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-line-soft bg-cream-alt p-3.5">
              <dt className="text-[11px] text-ink-3">Model status</dt>
              <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-ink">
                <span
                  className={`h-2 w-2 rounded-full ${
                    modelInfo?.status === "loaded" ? "bg-risk-low" : "bg-risk-medium"
                  }`}
                />
                {modelInfo?.status === "loaded" ? "Loaded" : "Rule fallback"}
              </dd>
            </div>
            <div className="rounded-lg border border-line-soft bg-cream-alt p-3.5">
              <dt className="text-[11px] text-ink-3">Active version</dt>
              <dd className="mt-1 font-mono text-xs font-semibold text-ink">
                {modelInfo?.model_version ?? "unavailable"}
              </dd>
            </div>
            <div className="rounded-lg border border-line-soft bg-cream-alt p-3.5">
              <dt className="text-[11px] text-ink-3">Database mode</dt>
              <dd className="mt-1 text-xs font-semibold text-ink">{dbLabel}</dd>
            </div>
            <div className="rounded-lg border border-line-soft bg-cream-alt p-3.5">
              <dt className="text-[11px] text-ink-3">Trained at</dt>
              <dd className="mt-1 text-xs font-medium text-ink">
                {formatDate(modelInfo?.trained_at)}
              </dd>
            </div>
          </dl>
        )}

        {modelInfo?.regression_metrics && (
          <p className="mt-4 text-xs text-ink-2">
            Delay-days quantile regressor: MAE{" "}
            <strong className="font-mono">{modelInfo.regression_metrics.mae_days} days</strong> ·
            interval coverage{" "}
            <strong className="font-mono">
              {((modelInfo.regression_metrics.interval_coverage ?? 0) * 100).toFixed(1)}%
            </strong>{" "}
            (target ~80%).
          </p>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Model comparison */}
        <section className="overflow-hidden rounded-card border border-line bg-cream-surface shadow-card">
          <div className="border-b border-line-soft px-5 py-3.5">
            <h2 className="text-sm font-semibold text-ink">Candidate model evaluation</h2>
            <p className="text-[11px] text-ink-3">
              Selected by delayed-class recall (tie-break ROC-AUC). Synthetic dataset — not
              real-world accuracy.
            </p>
          </div>
          {allModels.length === 0 ? (
            <p className="p-5 text-xs text-ink-3">No evaluation metrics available.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-alt text-[11px] uppercase tracking-wider text-ink-3">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Model</th>
                    <th className="px-4 py-2.5 font-medium">ROC-AUC</th>
                    <th className="px-4 py-2.5 font-medium">PR-AUC</th>
                    <th className="px-4 py-2.5 font-medium">Recall</th>
                    <th className="px-4 py-2.5 font-medium">Precision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {allModels.map((m) => {
                    const selected = modelInfo?.metrics?.selected?.model === m.model;
                    return (
                      <tr key={m.model} className={selected ? "bg-risk-lowBg/40" : ""}>
                        <td className="px-4 py-2.5 font-mono font-medium text-ink">
                          {m.model}
                          {selected && (
                            <span className="ml-2 rounded bg-forest-800 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-cream-surface">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-ink-2">{m.roc_auc.toFixed(3)}</td>
                        <td className="px-4 py-2.5 font-mono text-ink-2">{m.pr_auc.toFixed(3)}</td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-ink">
                          {(m.recall_delayed * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-2.5 font-mono text-ink-2">
                          {(m.precision_delayed * 100).toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Statutory baselines */}
        <section className="overflow-hidden rounded-card border border-line bg-cream-surface shadow-card">
          <div className="border-b border-line-soft px-5 py-3.5">
            <h2 className="text-sm font-semibold text-ink">Statutory stage baselines</h2>
            <p className="text-[11px] text-ink-3">
              {modelInfo?.baseline_source ?? "Loaded from app/stages.py (read-only)."}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-alt text-[11px] uppercase tracking-wider text-ink-3">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Stage</th>
                  <th className="px-4 py-2.5 font-medium">Meaning</th>
                  <th className="px-4 py-2.5 font-medium">Expected duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {Object.entries(baselines).map(([code, days]) => (
                  <tr key={code}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-ink">{code}</td>
                    <td className="px-4 py-2.5 text-ink-2">{STAGE_LABELS[code] ?? code}</td>
                    <td className="px-4 py-2.5 font-mono text-ink">{days} days</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Officer display preferences */}
      <section className="rounded-card border border-line bg-cream-surface p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Officer preferences</h2>
        <p className="mt-0.5 text-xs text-ink-3">
          Saved locally in this browser. Authentication and role-based access are out of scope for
          this prototype.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
            Alert escalation threshold
            <select
              value={prefs.defaultAlertThreshold}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  defaultAlertThreshold: e.target.value as Prefs["defaultAlertThreshold"],
                })
              }
              className="rounded border border-line bg-cream-alt px-2.5 py-2 text-sm text-ink"
            >
              <option value="Critical">Critical only</option>
              <option value="High">High &amp; Critical (recommended)</option>
              <option value="Medium">Medium and above</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-2">
            Table density
            <select
              value={prefs.density}
              onChange={(e) =>
                setPrefs({ ...prefs, density: e.target.value as Prefs["density"] })
              }
              className="rounded border border-line bg-cream-alt px-2.5 py-2 text-sm text-ink"
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </label>

          <div className="flex flex-col justify-between gap-1.5 rounded border border-risk-medium/25 bg-risk-mediumBg p-3 text-xs">
            <span className="font-semibold text-risk-medium">Synthetic data disclosure</span>
            <span className="text-[11px] text-ink-2">
              Locked ON per PRD §6 — synthetic records must always be clearly labelled.
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={savePrefs}
            className="rounded bg-forest-800 px-4 py-2 text-xs font-semibold text-cream-surface hover:bg-forest-700"
          >
            Save preferences
          </button>
          {savedNotice && (
            <span className="text-xs font-medium text-risk-low">✓ Saved locally</span>
          )}
        </div>
      </section>
    </main>
  );
}
