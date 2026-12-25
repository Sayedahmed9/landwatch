// Mirrors datamodel.md — see app/models/ (DB) and app/schemas/project.py (API shape)

export type AcquisitionStage = "3A" | "3C" | "3D" | "3G" | "3H" | "3E";

export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export interface RiskFactor {
  feature: string;
  value: number;
  contribution: number;
  explanation: string;
}

export interface DelayEstimate {
  lower_days: number;
  median_days: number;
  upper_days: number;
  mae_days: number | null;
  interval_coverage: number | null;
}

export interface Recommendation {
  id: string;
  action: string;
  detail: string;
  owner: string;
  severity: number;
  triggered_by: string;
}

export interface Prediction {
  risk_class: RiskLevel;
  probability: number;
  factors: RiskFactor[];
  model_version: string;
  is_mock_prediction: boolean;
  missing_inputs: string[];
  recommendations: Recommendation[];
  delay_estimate?: DelayEstimate | null;
}

export interface Project {
  project_id: number;
  name: string;
  location: string;
  sector: string;
  area: number | null;
  paf_count: number | null;
  current_stage: AcquisitionStage | string;
  latitude: number | null;
  longitude: number | null;
  rehabilitation_progress_pct: number | null;
  created_at: string;
  prediction: Prediction;
}

export interface CurrentFeatures {
  days_in_current_stage: number;
  open_litigations: number;
  compensation_pct: number;
  rehabilitation_progress_pct?: number;
}

export interface StageHistoryRow {
  id: number;
  stage: string;
  label: string;
  entered_at: string;
  exited_at: string | null;
  days_in_stage: number | null;
  expected_days: number;
  elapsed_days: number;
  days_vs_baseline: number;
}

export interface LitigationRow {
  id: number;
  status: string;
  type: string | null;
  filed_at: string;
  resolved_at: string | null;
}

export interface CompensationRow {
  id: number;
  compensation_pct: number;
  updated_at: string;
}

export interface ProjectDetail extends Project {
  current_features: CurrentFeatures;
  stage_history: StageHistoryRow[];
  litigations: LitigationRow[];
  compensation_records: CompensationRow[];
}

export interface WhatIfResponse {
  scenario_id: number;
  baseline: Prediction;
  scenario: Prediction;
  modified_features: Record<string, number>;
  probability_delta: number;
  is_scenario: boolean;
  disclaimer: string;
}

export interface Flag {
  id: number;
  project_id: number;
  note: string | null;
  status: string;
  created_at: string;
}

export interface NewProjectEstimate {
  prediction: Prediction;
  inputs: Record<string, unknown>;
  assumed_inputs: string[];
  is_estimate: boolean;
  disclaimer: string;
}

export interface ProjectCreatePayload {
  name: string;
  location: string;
  sector?: string;
  area?: number | null;
  paf_count?: number | null;
  current_stage?: string;
  latitude?: number | null;
  longitude?: number | null;
  rehabilitation_progress_pct?: number | null;
}

export interface ModelMetricsSummary {
  model: string;
  roc_auc: number;
  pr_auc: number;
  recall_delayed: number;
  precision_delayed: number;
  f1_delayed: number;
}

export interface ModelInfo {
  status: "loaded" | "no_model";
  model_version: string;
  model_name?: string;
  database_mode?: string;
  trained_at?: string;
  trained_on?: string | null;
  n_train?: number;
  features?: string[];
  stage_baselines?: Record<string, number>;
  baseline_source?: string;
  regression_metrics?: {
    mae_days?: number;
    interval_coverage?: number;
  } | null;
  metrics?: {
    selected?: ModelMetricsSummary;
    baseline?: ModelMetricsSummary;
    all_results?: ModelMetricsSummary[];
  } | null;
  disclaimer?: string;
  note?: string;
}

export interface AdminFlag {
  id: number;
  project_id: number;
  project_name: string;
  location: string;
  current_stage: string;
  note: string | null;
  status: "open" | "resolved" | string;
  created_at: string | null;
}

export interface AuditEntry {
  id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown> | null;
  timestamp: string | null;
}

export interface DataSourceItem {
  id: number;
  name: string;
  type: string;
  last_validated_at: string | null;
  coverage_notes: string | null;
}
