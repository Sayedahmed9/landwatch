"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FactorPanel } from "@/components/FactorPanel";
import { FlagButton } from "@/components/FlagButton";
import { RecommendationPanel } from "@/components/RecommendationPanel";
import { RecordPanel } from "@/components/RecordPanel";
import { RiskBadge } from "@/components/RiskBadge";
import { StageTracker } from "@/components/StageTracker";
import { WhatIfPanel } from "@/components/WhatIfPanel";
import { fetchFlags, fetchProject } from "@/lib/api";
import type { Flag, ProjectDetail } from "@/lib/types";

function formatDate(iso: string) {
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

export default function ProjectDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const validId = Number.isInteger(id) && id > 0;

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [error, setError] = useState<string | null>(validId ? null : `Invalid project ID: "${params.id}"`);

  const load = useCallback(async () => {
    if (!validId) return;
    try {
      const [detail, projectFlags] = await Promise.all([fetchProject(id), fetchFlags(id)]);
      setProject(detail);
      setFlags(projectFlags);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id, validId]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <main className="mx-auto max-w-6xl space-y-4 px-6 py-8">
        <Link href="/dashboard" className="text-sm text-slate-600 underline hover:text-slate-900">
          ← Back to dashboard
        </Link>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          <p className="font-semibold">Could not load project</p>
          <p className="mt-1">{error}</p>
          <p className="mt-3 text-xs text-red-600">
            This view needs the live API — start it with{" "}
            <code>uvicorn app.main:app --reload --port 8000</code>.
          </p>
        </div>
      </main>
    );
  }

  if (!project) {
    return (
      <main className="mx-auto max-w-6xl space-y-4 px-6 py-8">
        <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
        <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </main>
    );
  }

  const openLitigation = project.litigations.filter((l) => l.status === "pending");

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-6 py-8">
      <Link href="/dashboard" className="inline-block text-sm text-slate-600 underline hover:text-slate-900">
        ← Back to dashboard
      </Link>

      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{project.name}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {project.location} · {project.sector} · ID #{project.project_id}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-700">
                Stage <span className="font-mono font-semibold">{project.current_stage}</span>
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-700">
                {project.paf_count ?? "—"} PAFs
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-700">
                {project.area != null ? `${project.area} ha` : "—"}
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-700">
                Opened {formatDate(project.created_at)}
              </span>
              {project.latitude != null && project.longitude != null && (
                <span className="rounded bg-slate-100 px-2 py-1 font-mono text-slate-600">
                  {project.latitude.toFixed(3)}, {project.longitude.toFixed(3)}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <RiskBadge level={project.prediction.risk_class} probability={project.prediction.probability} />
            <span className="text-[11px] text-slate-400">{project.prediction.model_version}</span>
            {project.prediction.missing_inputs?.length > 0 && (
              <span className="max-w-xs rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-600 ring-1 ring-slate-200 sm:text-right">
                No data yet for {project.prediction.missing_inputs.join(", ")} — neutral value
                assumed.
              </span>
            )}
            <FlagButton
              projectId={project.project_id}
              prediction={project.prediction}
              onFlagged={(flag) => setFlags((prev) => [flag, ...prev])}
            />
          </div>
        </div>
      </div>

      {/* Saved review flags */}
      {flags.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <p className="text-xs font-semibold text-amber-900">
            Review flags ({flags.length})
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-amber-900/90">
            {flags.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                    {f.status}
                  </span>{" "}
                  {f.note || "Flagged for officer review (no note added)"}
                </span>
                <span className="text-[11px] text-amber-800/70">{formatDate(f.created_at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <StageTracker history={project.stage_history} currentStage={project.current_stage} />
        <div className="space-y-5">
          <FactorPanel prediction={project.prediction} />
          <RecommendationPanel recommendations={project.prediction.recommendations} />
          <WhatIfPanel projectId={project.project_id} baseline={project.current_features} />
          <RecordPanel project={project} onUpdated={load} />
        </div>
      </div>

      {/* Supporting records */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">
            Litigation{" "}
            <span className="font-normal text-slate-500">
              ({openLitigation.length} open of {project.litigations.length})
            </span>
          </h2>
          {project.litigations.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No litigation recorded.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {project.litigations.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-slate-700">{l.type ?? "Unspecified"}</span>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${
                      l.status === "pending"
                        ? "bg-orange-100 text-orange-800"
                        : "bg-teal-100 text-teal-800"
                    }`}
                  >
                    {l.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Compensation</h2>
          {project.compensation_records.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No compensation recorded.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {project.compensation_records.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-slate-700">{c.compensation_pct}% disbursed</span>
                  <span className="text-xs text-slate-500">{formatDate(c.updated_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
