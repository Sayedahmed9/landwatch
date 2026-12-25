"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiskBadge, RISK_ORDER } from "@/components/RiskBadge";
import { fetchAllFlags, fetchProjects, updateFlagStatus } from "@/lib/api";
import { STAGE_LABELS } from "@/lib/stages";
import type { AdminFlag, Project } from "@/lib/types";

type Tab = "all" | "risk" | "actions" | "flags";

function formatDate(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function AlertsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [flags, setFlags] = useState<AdminFlag[]>([]);
  const [tab, setTab] = useState<Tab>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [{ projects }, allFlags] = await Promise.all([fetchProjects(), fetchAllFlags()]);
      setProjects(projects);
      setFlags(allFlags);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const riskAlerts = useMemo(() => {
    if (!projects) return [];
    return [...projects]
      .filter((p) => p.prediction.risk_class === "Critical" || p.prediction.risk_class === "High")
      .sort(
        (a, b) =>
          (RISK_ORDER[b.prediction.risk_class] ?? 0) -
            (RISK_ORDER[a.prediction.risk_class] ?? 0) ||
          b.prediction.probability - a.prediction.probability
      );
  }, [projects]);

  const urgentActions = useMemo(() => {
    if (!projects) return [];
    return projects.flatMap((p) =>
      (p.prediction.recommendations ?? [])
        .filter((r) => r.severity === 1)
        .map((r) => ({ project: p, rec: r }))
    );
  }, [projects]);

  const openFlags = useMemo(() => flags.filter((f) => f.status === "open"), [flags]);

  async function toggleFlag(flag: AdminFlag) {
    const next = flag.status === "open" ? "resolved" : "open";
    setBusyId(flag.id);
    setError(null);
    try {
      await updateFlagStatus(flag.id, next);
      setFlags((prev) => prev.map((f) => (f.id === flag.id ? { ...f, status: next } : f)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-forest-700">
            Operations · Escalations
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Alerts &amp; Review Queue</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            High/Critical delay predictions, urgent rule triggers, and officer-flagged reviews.
            Every alert requires human action — LANDWATCH never escalates automatically.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded bg-risk-mediumBg px-2.5 py-1 text-[11px] font-medium text-risk-medium ring-1 ring-risk-medium/20">
          <span className="h-1.5 w-1.5 rounded-full bg-risk-medium" />
          Synthetic data
        </span>
      </header>

      {error && (
        <div className="rounded-card border border-risk-critical/30 bg-risk-criticalBg p-4 text-xs text-risk-critical">
          {error}
        </div>
      )}

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-card border border-line bg-cream-surface p-4 shadow-card">
          <p className="text-xs text-ink-3">Critical / High</p>
          <p className="mt-1 text-2xl font-bold text-risk-critical">{riskAlerts.length}</p>
        </div>
        <div className="rounded-card border border-line bg-cream-surface p-4 shadow-card">
          <p className="text-xs text-ink-3">Act-now actions</p>
          <p className="mt-1 text-2xl font-bold text-risk-high">{urgentActions.length}</p>
        </div>
        <div className="rounded-card border border-line bg-cream-surface p-4 shadow-card">
          <p className="text-xs text-ink-3">Open review flags</p>
          <p className="mt-1 text-2xl font-bold text-forest-800">{openFlags.length}</p>
        </div>
        <div className="rounded-card border border-line bg-cream-surface p-4 shadow-card">
          <p className="text-xs text-ink-3">Total flags logged</p>
          <p className="mt-1 text-2xl font-bold text-ink">{flags.length}</p>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {(
          [
            ["all", "All alerts"],
            ["risk", `High / Critical (${riskAlerts.length})`],
            ["actions", `Act-now actions (${urgentActions.length})`],
            ["flags", `Review flags (${flags.length})`],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === key
                ? "bg-forest-800 text-cream-surface"
                : "border border-line bg-cream-surface text-ink-2 hover:bg-cream-alt"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {projects === null ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-card bg-cream-deep" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* High / Critical risk alerts */}
          {(tab === "all" || tab === "risk") && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">High &amp; Critical risk projects</h2>
              {riskAlerts.length === 0 ? (
                <p className="rounded-card border border-dashed border-line bg-cream-surface p-6 text-xs text-ink-3">
                  No projects are currently rated High or Critical.
                </p>
              ) : (
                <div className="divide-y divide-line-soft overflow-hidden rounded-card border border-line bg-cream-surface shadow-card">
                  {riskAlerts.map((p) => {
                    const topFactor = p.prediction.factors[0];
                    const delay = p.prediction.delay_estimate;
                    return (
                      <div
                        key={p.project_id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/projects/${p.project_id}`}
                              className="font-semibold text-ink hover:text-forest-700 hover:underline"
                            >
                              {p.name}
                            </Link>
                            <span className="rounded bg-cream-deep px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-2">
                              {p.current_stage}
                            </span>
                          </div>
                          <p className="text-xs text-ink-3">
                            {p.location} · {STAGE_LABELS[p.current_stage] ?? p.current_stage}
                            {delay ? ` · est. ${delay.lower_days}–${delay.upper_days}d overrun` : ""}
                          </p>
                          {topFactor && (
                            <p className="text-xs text-ink-2">
                              Top driver: <span className="font-medium">{topFactor.explanation}</span>
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <RiskBadge
                            level={p.prediction.risk_class}
                            probability={p.prediction.probability}
                          />
                          <Link
                            href={`/projects/${p.project_id}`}
                            className="rounded border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-cream-alt"
                          >
                            Review →
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Urgent rule triggers */}
          {(tab === "all" || tab === "actions") && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">
                Urgent administrative actions{" "}
                <span className="font-normal text-ink-3">(rule-based · severity 1)</span>
              </h2>
              {urgentActions.length === 0 ? (
                <p className="rounded-card border border-dashed border-line bg-cream-surface p-6 text-xs text-ink-3">
                  No severity-1 actions are currently triggered.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {urgentActions.map(({ project, rec }, idx) => (
                    <div
                      key={`${project.project_id}-${rec.id}-${idx}`}
                      className="rounded-card border border-line bg-cream-surface p-4 shadow-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded bg-risk-criticalBg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-risk-critical">
                          Act now
                        </span>
                        <span className="text-[11px] font-medium text-ink-3">{rec.owner}</span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-ink">{rec.action}</p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-2">{rec.detail}</p>
                      <div className="mt-3 flex items-center justify-between border-t border-line-soft pt-2.5 text-xs">
                        <Link
                          href={`/projects/${project.project_id}`}
                          className="font-medium text-forest-700 hover:underline"
                        >
                          {project.name} →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Officer review flags */}
          {(tab === "all" || tab === "flags") && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">Officer review flags</h2>
              {flags.length === 0 ? (
                <p className="rounded-card border border-dashed border-line bg-cream-surface p-6 text-xs text-ink-3">
                  No projects have been flagged yet. Open any project detail page and click{" "}
                  <strong>Flag for review</strong> to log one here.
                </p>
              ) : (
                <div className="divide-y divide-line-soft overflow-hidden rounded-card border border-line bg-cream-surface shadow-card">
                  {flags.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              f.status === "open"
                                ? "bg-risk-mediumBg text-risk-medium"
                                : "bg-risk-lowBg text-risk-low"
                            }`}
                          >
                            {f.status}
                          </span>
                          <Link
                            href={`/projects/${f.project_id}`}
                            className="font-semibold text-ink hover:text-forest-700 hover:underline"
                          >
                            {f.project_name}
                          </Link>
                          <span className="font-mono text-[10px] text-ink-3">
                            Stage {f.current_stage}
                          </span>
                        </div>
                        <p className="text-xs text-ink-2">
                          {f.note || "Flagged for investigation (no note provided)."}
                        </p>
                        <p className="text-[11px] text-ink-3">
                          {f.location} · Flagged {formatDate(f.created_at)}
                        </p>
                      </div>
                      <button
                        onClick={() => toggleFlag(f)}
                        disabled={busyId === f.id}
                        className="shrink-0 rounded border border-line px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-cream-alt disabled:opacity-50"
                      >
                        {busyId === f.id
                          ? "Updating…"
                          : f.status === "open"
                          ? "Mark resolved"
                          : "Reopen"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </main>
  );
}
