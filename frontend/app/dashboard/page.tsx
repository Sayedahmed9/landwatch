"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ProjectTable } from "@/components/ProjectTable";
import { RISK_ORDER } from "@/components/RiskBadge";
import { fetchModelInfo, fetchProjects } from "@/lib/api";
import type { ModelInfo, Project } from "@/lib/types";

export default function RiskDashboard() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [source, setSource] = useState<"api" | "mock" | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterSector, setFilterSector] = useState<string>("all");
  const [filterStage, setFilterStage] = useState<string>("all");
  const [filterLocation, setFilterLocation] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"risk" | "created_at" | "name">("risk");

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchProjects(), fetchModelInfo()])
      .then(([{ projects, source }, info]) => {
        if (!cancelled) {
          setProjects(projects);
          setSource(source);
          setModelInfo(info);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sectors = useMemo(
    () => Array.from(new Set((projects ?? []).map((p) => p.sector))).sort(),
    [projects]
  );
  const stages = useMemo(
    () => Array.from(new Set((projects ?? []).map((p) => p.current_stage))).sort(),
    [projects]
  );
  const locations = useMemo(
    () => Array.from(new Set((projects ?? []).map((p) => p.location))).sort(),
    [projects]
  );

  const summary = useMemo(() => {
    const list = projects ?? [];
    const total = list.length;
    const highRisk = list.filter(
      (p) => p.prediction.risk_class === "Critical" || p.prediction.risk_class === "High"
    ).length;
    const avgProb = total
      ? Math.round((list.reduce((acc, p) => acc + p.prediction.probability, 0) / total) * 100)
      : 0;
    const totalPafs = list.reduce((acc, p) => acc + (p.paf_count ?? 0), 0);
    return { total, highRisk, avgProb, totalPafs };
  }, [projects]);

  const filteredAndSorted = useMemo(() => {
    if (!projects) return [];
    const q = search.trim().toLowerCase();
    let out = [...projects];
    if (q) {
      out = out.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          p.sector.toLowerCase().includes(q)
      );
    }
    if (filterSector !== "all") out = out.filter((p) => p.sector === filterSector);
    if (filterStage !== "all") out = out.filter((p) => p.current_stage === filterStage);
    if (filterLocation !== "all") out = out.filter((p) => p.location === filterLocation);

    if (sortBy === "risk") {
      out.sort(
        (a, b) =>
          (RISK_ORDER[b.prediction.risk_class] ?? 0) -
            (RISK_ORDER[a.prediction.risk_class] ?? 0) ||
          b.prediction.probability - a.prediction.probability
      );
    } else if (sortBy === "created_at") {
      out.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } else if (sortBy === "name") {
      out.sort((a, b) => a.name.localeCompare(b.name));
    }
    return out;
  }, [projects, search, filterSector, filterStage, filterLocation, sortBy]);

  if (error) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          <p className="font-semibold">Failed to load projects</p>
          <p className="mt-1">{error}</p>
          <p className="mt-3 text-xs text-red-600">
            Expected: <code>GET /projects</code>. Check FastAPI is running or verify{" "}
            <code>/mock-projects.json</code> exists.
          </p>
        </div>
      </main>
    );
  }

  if (projects === null) {
    return (
      <main className="mx-auto max-w-6xl space-y-4 px-6 py-8">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
      </main>
    );
  }

  const selectedMetrics = modelInfo?.metrics?.selected;
  const dbLabel =
    modelInfo?.database_mode === "postgresql"
      ? "PostgreSQL"
      : modelInfo?.database_mode === "sqlite-local"
      ? "Local SQLite demo DB"
      : null;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Risk Dashboard</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Ranked list of acquisition projects with current delay risk. Data is{" "}
            <span className="font-medium text-amber-700">synthetic/demo</span> until validated
            records are ingested (PRD §8).
          </p>
          <p className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {source === "api" ? "Live API" : "Mock JSON"}
            {dbLabel ? ` · ${dbLabel}` : ""}
            {modelInfo ? ` · Model: ${modelInfo.model_version}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Link
            href="/projects/new"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            + Assess a new site
          </Link>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{filteredAndSorted.length} shown</span>
            <span className="h-3 w-px bg-slate-200" />
            <a href="/mock-projects.json" target="_blank" className="underline hover:text-slate-700">
              View mock JSON
            </a>
          </div>
        </div>
      </div>

      {/* Summary KPI cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Tracked projects</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{summary.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Critical / High risk</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-orange-600">{summary.highRisk}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Average risk score</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{summary.avgProb}%</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Affected families</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {summary.totalPafs.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="flex min-w-[190px] flex-1 flex-col gap-1 text-xs font-medium text-slate-600">
          Search
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, district, or sector…"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Sector
          <select
            value={filterSector}
            onChange={(e) => setFilterSector(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="all">All sectors</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Stage (3A→3E)
          <select
            value={filterStage}
            onChange={(e) => setFilterStage(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="all">All stages</option>
            {stages.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Location
          <select
            value={filterLocation}
            onChange={(e) => setFilterLocation(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="all">All locations</option>
            {locations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Sort by
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="risk">Risk (Critical → Low)</option>
            <option value="created_at">Newest</option>
            <option value="name">Name (A→Z)</option>
          </select>
        </label>
        {(search || filterSector !== "all" || filterStage !== "all" || filterLocation !== "all") && (
          <button
            onClick={() => {
              setSearch("");
              setFilterSector("all");
              setFilterStage("all");
              setFilterLocation("all");
            }}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            Clear
          </button>
        )}
      </div>

      <ProjectTable projects={filteredAndSorted} />

      {/* Dynamic model disclosure footnote */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600">
        <p className="font-semibold text-slate-800">About the risk scores</p>
        <p className="mt-1">
          {modelInfo?.status === "loaded" && selectedMetrics ? (
            <>
              Currently served by{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5">{modelInfo.model_version}</code>{" "}
              (ROC-AUC {selectedMetrics.roc_auc.toFixed(3)}, delayed-class recall{" "}
              {(selectedMetrics.recall_delayed * 100).toFixed(1)}%) with SHAP factor explanations.{" "}
            </>
          ) : (
            <>
              Currently served by{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5">
                {modelInfo?.model_version ?? "mock fallback"}
              </code>
              .{" "}
            </>
          )}
          All models and project records use <strong>synthetic data</strong> — they demonstrate the
          end-to-end pipeline and do not claim real-world predictive accuracy (PRD §8).
        </p>
      </div>
    </main>
  );
}
