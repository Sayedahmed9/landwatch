"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiskBadge } from "@/components/RiskBadge";
import { fetchAuditLogs, fetchModelInfo, fetchProjects } from "@/lib/api";
import { STAGE_LABELS } from "@/lib/stages";
import type { AuditEntry, ModelInfo, Project, RiskLevel } from "@/lib/types";

const RISK_LEVELS: RiskLevel[] = ["Critical", "High", "Medium", "Low"];
const RISK_COLOR: Record<RiskLevel, string> = {
  Critical: "bg-risk-critical",
  High: "bg-risk-high",
  Medium: "bg-risk-medium",
  Low: "bg-risk-low",
};

function formatDateTime(iso: string | null) {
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

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchProjects(), fetchModelInfo(), fetchAuditLogs(25)])
      .then(([{ projects }, info, logs]) => {
        if (cancelled) return;
        setProjects(projects);
        setModelInfo(info);
        setAudit(logs);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, []);

  const riskBreakdown = useMemo(() => {
    const list = projects ?? [];
    const total = list.length || 1;
    return RISK_LEVELS.map((level) => {
      const count = list.filter((p) => p.prediction.risk_class === level).length;
      return { level, count, pct: Math.round((count / total) * 100) };
    });
  }, [projects]);

  const stageSummary = useMemo(() => {
    const list = projects ?? [];
    const order = ["3A", "3C", "3D", "3G", "3H", "3E"];
    return order.map((code) => {
      const items = list.filter((p) => p.current_stage === code);
      const baseline = modelInfo?.stage_baselines?.[code] ?? null;
      return { code, label: STAGE_LABELS[code] ?? code, count: items.length, baseline };
    });
  }, [projects, modelInfo]);

  function exportCsv() {
    if (!projects) return;
    const headers = [
      "project_id",
      "name",
      "location",
      "sector",
      "stage",
      "area_ha",
      "paf_count",
      "rehabilitation_pct",
      "risk_class",
      "probability",
      "delay_lower_days",
      "delay_upper_days",
      "top_factor",
      "model_version",
    ];
    const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = projects.map((p) =>
      [
        p.project_id,
        p.name,
        p.location,
        p.sector,
        p.current_stage,
        p.area,
        p.paf_count,
        p.rehabilitation_progress_pct,
        p.prediction.risk_class,
        p.prediction.probability,
        p.prediction.delay_estimate?.lower_days ?? "",
        p.prediction.delay_estimate?.upper_days ?? "",
        p.prediction.factors[0]?.explanation ?? "",
        p.prediction.model_version,
      ]
        .map(escape)
        .join(",")
    );
    downloadFile(
      "landwatch-portfolio-report.csv",
      [headers.join(","), ...rows].join("\n"),
      "text/csv;charset=utf-8"
    );
  }

  function exportJson() {
    if (!projects) return;
    const payload = {
      generated_at: new Date().toISOString(),
      synthetic_data: true,
      disclaimer:
        "Generated from synthetic demo data for prototype review — not validated real-world forecasts.",
      model: modelInfo
        ? {
            version: modelInfo.model_version,
            database_mode: modelInfo.database_mode,
            trained_on: modelInfo.trained_on,
          }
        : null,
      projects,
    };
    downloadFile(
      "landwatch-portfolio-report.json",
      JSON.stringify(payload, null, 2),
      "application/json"
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-forest-700">
            Operations · Reporting
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Reports &amp; Exports</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Portfolio-level risk summaries, stage distribution, audit trail, and downloadable
            snapshots for district review meetings.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            onClick={exportCsv}
            disabled={!projects}
            className="rounded bg-forest-800 px-3.5 py-2 text-xs font-semibold text-cream-surface hover:bg-forest-700 disabled:bg-line"
          >
            Export CSV
          </button>
          <button
            onClick={exportJson}
            disabled={!projects}
            className="rounded border border-line bg-cream-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-cream-alt disabled:opacity-50"
          >
            Export JSON
          </button>
          <button
            onClick={() => window.print()}
            className="rounded border border-line bg-cream-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-cream-alt"
          >
            Print / PDF
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-card border border-risk-critical/30 bg-risk-criticalBg p-4 text-xs text-risk-critical">
          {error}
        </div>
      )}

      {projects === null ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="h-56 animate-pulse rounded-card bg-cream-deep" />
          <div className="h-56 animate-pulse rounded-card bg-cream-deep" />
        </div>
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Risk breakdown */}
            <section className="rounded-card border border-line bg-cream-surface p-5 shadow-card">
              <h2 className="text-sm font-semibold text-ink">Risk distribution</h2>
              <p className="mt-0.5 text-xs text-ink-3">
                {projects.length} total projects · Model:{" "}
                <span className="font-mono">{modelInfo?.model_version ?? "unknown"}</span>
              </p>

              <div className="mt-5 space-y-3.5">
                {riskBreakdown.map((row) => (
                  <div key={row.level}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{row.level}</span>
                      <span className="font-mono text-ink-2">
                        {row.count} ({row.pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-cream-deep">
                      <div
                        className={`h-full rounded-full ${RISK_COLOR[row.level]}`}
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Stage distribution */}
            <section className="rounded-card border border-line bg-cream-surface p-5 shadow-card">
              <h2 className="text-sm font-semibold text-ink">Stage distribution &amp; baselines</h2>
              <p className="mt-0.5 text-xs text-ink-3">
                Active project count across statutory stages (3A → 3E).
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line-soft text-[11px] uppercase tracking-wider text-ink-3">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Stage</th>
                      <th className="py-2 pr-3 font-medium">Description</th>
                      <th className="py-2 pr-3 font-medium">Projects</th>
                      <th className="py-2 font-medium">Baseline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {stageSummary.map((s) => (
                      <tr key={s.code}>
                        <td className="py-2 pr-3 font-mono font-semibold text-ink">{s.code}</td>
                        <td className="py-2 pr-3 text-ink-2">{s.label}</td>
                        <td className="py-2 pr-3 font-mono text-ink">{s.count}</td>
                        <td className="py-2 font-mono text-ink-3">
                          {s.baseline != null ? `~${s.baseline}d` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Portfolio briefing table */}
          <section className="overflow-hidden rounded-card border border-line bg-cream-surface shadow-card">
            <div className="border-b border-line-soft px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink">Project summary brief</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-alt text-[11px] uppercase tracking-wider text-ink-3">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Project</th>
                    <th className="px-4 py-2.5 font-medium">Stage</th>
                    <th className="px-4 py-2.5 font-medium">PAFs</th>
                    <th className="px-4 py-2.5 font-medium">R&amp;R</th>
                    <th className="px-4 py-2.5 font-medium">Overrun range</th>
                    <th className="px-4 py-2.5 font-medium">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {projects.map((p) => (
                    <tr key={p.project_id}>
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/projects/${p.project_id}`}
                          className="font-medium text-ink hover:text-forest-700 hover:underline"
                        >
                          {p.name}
                        </Link>
                        <div className="text-[11px] text-ink-3">{p.location}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink">{p.current_stage}</td>
                      <td className="px-4 py-2.5 font-mono text-ink-2">{p.paf_count ?? "—"}</td>
                      <td className="px-4 py-2.5 font-mono text-ink-2">
                        {p.rehabilitation_progress_pct != null
                          ? `${Math.round(p.rehabilitation_progress_pct)}%`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink-2">
                        {p.prediction.delay_estimate
                          ? `${p.prediction.delay_estimate.lower_days}–${p.prediction.delay_estimate.upper_days}d`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <RiskBadge
                          level={p.prediction.risk_class}
                          probability={p.prediction.probability}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Recent audit log */}
          <section className="overflow-hidden rounded-card border border-line bg-cream-surface shadow-card">
            <div className="border-b border-line-soft px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink">Recent audit trail</h2>
              <p className="text-[11px] text-ink-3">
                Logged officer actions (what-if runs, review flags, updates, site estimates).
              </p>
            </div>
            {audit.length === 0 ? (
              <p className="p-5 text-xs text-ink-3">
                No audit entries recorded yet. Run a what-if simulation or flag a project to see
                actions logged here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-cream-alt text-[11px] uppercase tracking-wider text-ink-3">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Action</th>
                      <th className="px-4 py-2.5 font-medium">Entity</th>
                      <th className="px-4 py-2.5 font-medium">Details</th>
                      <th className="px-4 py-2.5 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {audit.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-2.5 font-mono font-medium text-ink">{a.action}</td>
                        <td className="px-4 py-2.5 text-ink-2">
                          {a.entity_type}
                          {a.entity_id != null ? ` #${a.entity_id}` : ""}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-ink-3">
                          {a.details ? JSON.stringify(a.details) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-ink-3">{formatDateTime(a.timestamp)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
