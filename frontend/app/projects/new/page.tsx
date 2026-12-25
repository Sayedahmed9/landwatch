"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { RiskBadge } from "@/components/RiskBadge";
import { FactorPanel } from "@/components/FactorPanel";
import { RecommendationPanel } from "@/components/RecommendationPanel";
import { createProject, estimateNewProject, fetchProjects } from "@/lib/api";
import type { NewProjectEstimate, Project } from "@/lib/types";

const SiteMap = dynamic(() => import("@/components/SiteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-[#f4f7f9] text-sm text-slate-500">
      Loading interactive map…
    </div>
  ),
});

const STAGES = [
  { code: "3A", label: "3A — Notification" },
  { code: "3C", label: "3C — Declaration" },
  { code: "3D", label: "3D — Land vested" },
  { code: "3G", label: "3G — Award set" },
  { code: "3H", label: "3H — Deposited" },
  { code: "3E", label: "3E — Possession" },
];

const QUICK_SITES = [
  { label: "Pune Corridor", location: "Pune, Maharashtra", lat: 18.5204, lng: 73.8567 },
  { label: "Jaipur Ring", location: "Jaipur, Rajasthan", lat: 26.9124, lng: 75.7873 },
  { label: "Hyderabad ORR", location: "Hyderabad, Telangana", lat: 17.385, lng: 78.4867 },
  { label: "Hubballi Bypass", location: "Hubballi, Karnataka", lat: 15.3647, lng: 75.124 },
  { label: "Guwahati Link", location: "Guwahati, Assam", lat: 26.1445, lng: 91.7362 },
];

const TYPICAL = {
  area: 60,
  paf_count: 133,
  expected_litigations: 1,
  planned_compensation_pct: 58,
};

const FIELD_LABELS: Record<string, string> = {
  area: "land area",
  paf_count: "affected families",
  days_in_current_stage: "time in stage",
  expected_litigations: "anticipated disputes",
  planned_compensation_pct: "compensation ready",
};

const RISK_BAR_COLOR: Record<string, string> = {
  Low: "bg-teal-500",
  Medium: "bg-amber-500",
  High: "bg-orange-500",
  Critical: "bg-red-600",
};

type Blank = number | "";

export default function AssessSitePage() {
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(
    null
  );
  const [existing, setExisting] = useState<Project[]>([]);
  const [result, setResult] = useState<NewProjectEstimate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<number | null>(null);

  const [location, setLocation] = useState("");
  const [name, setName] = useState("");
  const [stage, setStage] = useState("3A");
  const [form, setForm] = useState<Record<string, Blank>>({
    area: "",
    paf_count: "",
    expected_litigations: "",
    planned_compensation_pct: "",
  });

  useEffect(() => {
    fetchProjects()
      .then(({ projects }) => setExisting(projects))
      .catch(() => setExisting([]));
  }, []);

  const canScore = picked !== null && location.trim().length > 0;
  const set = (key: string, value: Blank) => setForm((f) => ({ ...f, [key]: value }));

  const currentStep = result ? 3 : canScore ? 2 : 1;

  function applyQuickSite(site: (typeof QUICK_SITES)[number]) {
    setLocation(site.location);
    setPicked({ lat: site.lat, lng: site.lng });
    setFocusTarget({ lat: site.lat, lng: site.lng, zoom: 8 });
    setError(null);
  }

  function filledOnly() {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(form)) if (v !== "") out[k] = v;
    return out;
  }

  async function score() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      setResult(
        await estimateNewProject({
          location,
          latitude: picked.lat,
          longitude: picked.lng,
          current_stage: stage,
          ...filledOnly(),
        })
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveAsProject() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const created = await createProject({
        name: name.trim() || `Proposed site — ${location}`,
        location,
        sector: "National Highway",
        area: form.area === "" ? null : Number(form.area),
        paf_count: form.paf_count === "" ? null : Number(form.paf_count),
        current_stage: stage,
        latitude: picked.lat,
        longitude: picked.lng,
      });
      setSaved(created.project_id);
      setExisting((prev) => [...prev, created]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/15";
  const labelCls = "block text-xs font-medium text-slate-700";

  const legend = useMemo(
    () => [
      ["Low", "#0d9488"],
      ["Medium", "#d97706"],
      ["High", "#ea580c"],
      ["Critical", "#dc2626"],
    ],
    []
  );

  return (
    <div className="min-h-screen bg-[#f4f7f8]">
      <main className="mx-auto max-w-6xl space-y-6 px-6 py-7">
        {/* Distinct Daylight Cartographic Header */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-[#eef3f5] shadow-sm">
          <Image
            src="/images/site-survey-banner.jpg"
            alt="Stylized aerial highway corridor and topographic land survey map"
            fill
            priority
            sizes="(max-width: 1152px) 100vw, 1152px"
            className="pointer-events-none object-cover object-right opacity-95"
          />
          <div className="relative bg-gradient-to-r from-[#f4f7f9]/95 via-[#f4f7f9]/85 to-transparent px-7 py-8 sm:max-w-[68%] sm:py-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-700/15 bg-white/80 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-800 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Site Assessment Studio
            </span>

            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Assess a proposed site
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
              Pin a highway location, add optional project details, and preview expected delay
              risk before committing it to the live dashboard.
            </p>

            {/* Simple 3-step indicator */}
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
              {[
                { n: 1, label: "Pin location" },
                { n: 2, label: "Add details" },
                { n: 3, label: "Review risk" },
              ].map((s, idx) => {
                const active = currentStep >= s.n;
                return (
                  <div key={s.n} className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
                        active
                          ? "bg-slate-900 text-white"
                          : "border border-slate-300/70 bg-white/75 text-slate-500"
                      }`}
                    >
                      <span className="font-mono text-[10px]">{s.n}</span>
                      {s.label}
                    </span>
                    {idx < 2 && <span className="text-slate-400">→</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Quiet honest notice */}
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <span className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-amber-500" />
          <p>
            <strong>Estimate only:</strong> Coordinates are stored for reference and{" "}
            <em>not</em> used by the model — blank fields fall back to typical training medians
            so every assumption stays visible.
          </p>
        </div>

        {/* Clean Split Workspace */}
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          {/* Left: Map Card */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-white px-5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">1. Choose corridor point</h2>
                  <p className="text-[11px] text-slate-500">
                    {picked
                      ? `Pinned at ${picked.lat}, ${picked.lng}`
                      : "Click anywhere on the map or pick a sample corridor below"}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  {legend.map(([label, colour]) => (
                    <span key={label} className="flex items-center gap-1 text-[10px] text-slate-500">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: colour }}
                        aria-hidden
                      />
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Quick-select Indian highway corridors */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {QUICK_SITES.map((site) => {
                  const selected = location === site.location;
                  return (
                    <button
                      key={site.label}
                      type="button"
                      onClick={() => applyQuickSite(site)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        selected
                          ? "bg-teal-700 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-300 hover:bg-teal-50/60 hover:text-teal-800"
                      }`}
                    >
                      {site.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-[27rem] flex-1">
              <SiteMap
                picked={picked}
                onPick={(lat, lng) => setPicked({ lat, lng })}
                existing={existing}
                focusTarget={focusTarget}
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[11px] text-slate-500">
              <span>Click any coloured pin to preview an existing project.</span>
              <span className="font-medium text-slate-600">{existing.length} tracked sites</span>
            </div>
          </div>

          {/* Right: Simplified Assessment Form */}
          <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">2. Site profile</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Only location is required. Leave other fields empty to use typical values.
              </p>
            </div>

            <div className="mt-5 flex-1 space-y-4">
              <div>
                <label className={labelCls} htmlFor="location">
                  Location / district <span className="text-red-500">*</span>
                </label>
                <input
                  id="location"
                  className={`mt-1.5 ${inputCls}`}
                  placeholder="e.g. Hubballi, Karnataka"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>

              <div>
                <label className={labelCls} htmlFor="stage">
                  Starting legal stage
                </label>
                <select
                  id="stage"
                  className={`mt-1.5 ${inputCls}`}
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                >
                  {STAGES.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Optional estimates
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls} htmlFor="area">
                      Area (ha)
                    </label>
                    <input
                      id="area"
                      type="number"
                      min={0}
                      className={`mt-1 ${inputCls} bg-white`}
                      placeholder={`~${TYPICAL.area}`}
                      value={form.area}
                      onChange={(e) =>
                        set("area", e.target.value === "" ? "" : Number(e.target.value))
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="paf">
                      Affected families
                    </label>
                    <input
                      id="paf"
                      type="number"
                      min={0}
                      className={`mt-1 ${inputCls} bg-white`}
                      placeholder={`~${TYPICAL.paf_count}`}
                      value={form.paf_count}
                      onChange={(e) =>
                        set("paf_count", e.target.value === "" ? "" : Number(e.target.value))
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="lit">
                      Expected disputes
                    </label>
                    <input
                      id="lit"
                      type="number"
                      min={0}
                      className={`mt-1 ${inputCls} bg-white`}
                      placeholder={`~${TYPICAL.expected_litigations}`}
                      value={form.expected_litigations}
                      onChange={(e) =>
                        set(
                          "expected_litigations",
                          e.target.value === "" ? "" : Number(e.target.value)
                        )
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="comp">
                      Comp. ready (%)
                    </label>
                    <input
                      id="comp"
                      type="number"
                      min={0}
                      max={100}
                      className={`mt-1 ${inputCls} bg-white`}
                      placeholder={`~${TYPICAL.planned_compensation_pct}`}
                      value={form.planned_compensation_pct}
                      onChange={(e) =>
                        set(
                          "planned_compensation_pct",
                          e.target.value === "" ? "" : Number(e.target.value)
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <button
                onClick={score}
                disabled={!canScore || busy}
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {busy ? "Calculating estimate…" : "Estimate delay risk"}
              </button>
              {!canScore && (
                <p className="mt-2 text-center text-xs text-slate-400">
                  {picked ? "Enter a location name to continue" : "Pick a point on the map first"}
                </p>
              )}
              {error && (
                <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Result Section */}
        {result && (
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                      3. Risk Estimate
                    </span>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">{location}</h2>
                  </div>
                  <RiskBadge
                    level={result.prediction.risk_class}
                    probability={result.prediction.probability}
                  />
                </div>

                {/* Probability gauge */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Estimated delay probability</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {Math.round(result.prediction.probability * 100)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        RISK_BAR_COLOR[result.prediction.risk_class] ?? "bg-slate-500"
                      }`}
                      style={{ width: `${Math.round(result.prediction.probability * 100)}%` }}
                    />
                  </div>
                </div>

                {result.assumed_inputs.length > 0 && (
                  <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                    Assumed typical values for{" "}
                    <strong>
                      {result.assumed_inputs.map((k) => FIELD_LABELS[k] ?? k).join(", ")}
                    </strong>
                    . Add values above to refine the estimate.
                  </p>
                )}

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-xs">
                  <dt className="text-slate-500">Coordinates</dt>
                  <dd className="font-mono text-slate-800">
                    {picked?.lat}, {picked?.lng}
                  </dd>
                  <dt className="text-slate-500">Model version</dt>
                  <dd className="font-mono text-slate-800">{result.prediction.model_version}</dd>
                </dl>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  {saved ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3">
                      <span className="text-xs font-semibold text-teal-900">
                        ✓ Saved to dashboard as project #{saved}
                      </span>
                      <Link
                        href={`/projects/${saved}`}
                        className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Open project →
                      </Link>
                    </div>
                  ) : (
                    <>
                      <label className={labelCls} htmlFor="pname">
                        Save &amp; track project (optional name)
                      </label>
                      <div className="mt-1.5 flex gap-2">
                        <input
                          id="pname"
                          className={inputCls}
                          placeholder={`Proposed site — ${location}`}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                        <button
                          onClick={saveAsProject}
                          disabled={busy}
                          className="shrink-0 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {busy ? "Saving…" : "Track site"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <RecommendationPanel recommendations={result.prediction.recommendations} />
            </div>

            <FactorPanel prediction={result.prediction} />
          </section>
        )}
      </main>
    </div>
  );
}
