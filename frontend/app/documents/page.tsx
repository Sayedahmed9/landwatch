"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchDataSources, fetchProjects } from "@/lib/api";
import type { DataSourceItem, Project } from "@/lib/types";

const STAGE_DOCS = [
  {
    code: "3A",
    title: "Section 3A — Notification of Intent",
    authority: "MoRTH / NHAI",
    docs: [
      "Gazette notification of intent to acquire land",
      "Alignment map and corridor survey sheet",
      "Preliminary land schedule (survey numbers & village list)",
    ],
  },
  {
    code: "3C",
    title: "Section 3C — Hearing of Objections",
    authority: "Competent Authority (LA)",
    docs: [
      "Objection register within statutory window",
      "Hearing notices and attendance records",
      "Reasoned disposal orders for each objection",
    ],
  },
  {
    code: "3D",
    title: "Section 3D — Declaration of Acquisition",
    authority: "Central Government / Gazette",
    docs: [
      "Published 3D gazette declaration",
      "Verified record of rights (RoR) & joint measurement survey",
      "Title verification sheet for affected parcels",
    ],
  },
  {
    code: "3G",
    title: "Section 3G — Determination of Compensation",
    authority: "Competent Authority (LA)",
    docs: [
      "Market value assessment & circle-rate worksheet",
      "Solatium, asset valuation & structure inventory",
      "Signed compensation award and beneficiary list",
    ],
  },
  {
    code: "3H",
    title: "Section 3H — Deposit & Disbursement",
    authority: "NHAI / CALA / Bank",
    docs: [
      "Proof of fund deposit with Competent Authority",
      "PFMS / DBT beneficiary disbursement ledger",
      "Dispute / escrow register for withheld payments",
    ],
  },
  {
    code: "3E",
    title: "Section 3E — Taking Possession",
    authority: "Competent Authority / R&R",
    docs: [
      "Possession notice & panchnama handover record",
      "Rehabilitation & resettlement (R&R) compliance certificate",
      "Encumbrance-free corridor clearance memo",
    ],
  },
];

export default function DocumentsPage() {
  const [sources, setSources] = useState<DataSourceItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    Promise.all([fetchDataSources(), fetchProjects()])
      .then(([src, { projects }]) => {
        setSources(src);
        setProjects(projects);
      })
      .catch(() => {});
  }, []);

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-forest-700">
            Operations · Statutory &amp; Data Register
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Documents &amp; Sources</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Required statutory records for each National Highways Act stage (3A → 3E) and the
            registered data sources feeding LANDWATCH.
          </p>
        </div>
        <Link
          href="/projects"
          className="w-fit rounded border border-line bg-cream-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-cream-alt"
        >
          Browse projects →
        </Link>
      </header>

      {/* Stage checklist */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">Statutory document checklist (3A → 3E)</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {STAGE_DOCS.map((s) => {
            const count = projects.filter((p) => p.current_stage === s.code).length;
            return (
              <div
                key={s.code}
                className="flex flex-col rounded-card border border-line bg-cream-surface p-5 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded bg-forest-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-cream-surface">
                    {s.code}
                  </span>
                  <span className="rounded bg-cream-deep px-2 py-0.5 text-[10px] font-medium text-ink-2">
                    {count} active
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-ink">{s.title}</h3>
                <p className="mt-0.5 text-[11px] text-ink-3">Owner: {s.authority}</p>
                <ul className="mt-3 flex-1 space-y-1.5 border-t border-line-soft pt-3 text-xs text-ink-2">
                  {s.docs.map((d) => (
                    <li key={d} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-forest-600/60" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live data source register */}
      <section className="overflow-hidden rounded-card border border-line bg-cream-surface shadow-card">
        <div className="border-b border-line-soft px-5 py-3.5">
          <h2 className="text-sm font-semibold text-ink">Registered data sources</h2>
          <p className="text-[11px] text-ink-3">
            Loaded live from <code className="rounded bg-cream-deep px-1 py-0.5">GET /admin/data-sources</code>{" "}
            (per <code>datasources.md</code>).
          </p>
        </div>
        {sources.length === 0 ? (
          <p className="p-5 text-xs text-ink-3">No data sources returned from the API.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-alt text-[11px] uppercase tracking-wider text-ink-3">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Source</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">Status &amp; coverage notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {sources.map((src) => (
                  <tr key={src.id}>
                    <td className="px-4 py-3 font-medium text-ink">{src.name}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          src.type === "synthetic"
                            ? "bg-risk-mediumBg text-risk-medium"
                            : "bg-cream-deep text-ink-2"
                        }`}
                      >
                        {src.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-2">{src.coverage_notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Governance / model policy card */}
      <section className="rounded-card border border-line bg-cream-surface p-5 shadow-card">
        <h2 className="text-sm font-semibold text-ink">Documented system boundaries</h2>
        <div className="mt-3 grid gap-4 text-xs leading-relaxed text-ink-2 sm:grid-cols-3">
          <div>
            <p className="font-semibold text-ink">Prediction vs. rules</p>
            <p className="mt-1">
              Risk probabilities come from the trained model. Recommended actions come from a
              deterministic, human-reviewable rule table in{" "}
              <code className="rounded bg-cream-deep px-1 py-0.5">app/factor_config.py</code>.
            </p>
          </div>
          <div>
            <p className="font-semibold text-ink">No causal claim</p>
            <p className="mt-1">
              SHAP values show which features moved a score — they do not prove causation or
              guarantee that changing a field will eliminate a delay.
            </p>
          </div>
          <div>
            <p className="font-semibold text-ink">Synthetic disclosure</p>
            <p className="mt-1">
              All records and training data are synthetic until validated NHAI / Bhoomi Rashi
              ground-truth labels are connected (PRD §8).
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
