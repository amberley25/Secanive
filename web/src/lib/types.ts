export type Verdict = 'benign' | 'malicious' | 'insufficient_evidence'
export const VERDICTS: Verdict[] = ['malicious', 'insufficient_evidence', 'benign']
export const SPLITS = ['train', 'dev', 'test_id', 'test_ood'] as const
export type Split = (typeof SPLITS)[number]

export interface Indicator { type: string; value: string; start: number; end: number; internal?: boolean }
export interface Redaction { field: string | null; start: number; end: number }
export interface LineInfo { n: number; text: string; source: string; indicators: Indicator[]; redactions: Redaction[]; is_evidence: boolean }
export interface TriageOut { verdict: Verdict; evidence: { line: number; quote: string }[]; rationale: string; missing_evidence: string | null }
export interface RuleFired { line: number; layer: 'dataset' | 'dataset-redacted' | 'heuristic'; rule: string; title?: string; technique?: string; category?: string; decisive?: string; pattern: string }
export interface WindowAnalysis {
  analyzer: string; mode: 'demo' | 'model'; is_model_prediction: boolean; confidence: number | null
  output: TriageOut; contract_valid: boolean; contract_errors: string[]; rules_fired: RuleFired[]; lines: LineInfo[]; explanation: string[]
}
export interface AnalysisRow { id: string; created_at: string; input_kind: string; filename: string | null; n_lines: number; n_windows: number; verdict: Verdict; analyzer: string; mode: string }
export interface AnalysisFull extends AnalysisRow { windows: WindowAnalysis[] }

export interface Family { id: string; title: string; category: string; source: string; technique: string | null; technique_name: string | null; decisive: string | null }
export interface FamilyCount extends Family { windows: number; benign: number; malicious: number; insufficient_evidence: number }

export interface SplitSummary { split: Split; role: string; domain: string; desc: string; windows: number; lines: number; verdicts: Record<Verdict, number>; families: string[]; planned: number | null }
export interface DatasetSummary {
  id: string; name: string; synthetic: boolean
  upstream: { name: string; hf_id: string; revision: string; url: string; license: string; synthetic: boolean }
  version: { id: string; config_sha256: string; frozen_on: string; commit: string | null }
  totals: { windows: number; lines: number; verdicts: Record<Verdict, number> }
  splits: SplitSummary[]
  pipeline_stats: Record<string, unknown>
}
export interface Distributions {
  split: string; windows: number
  verdicts: { verdict: Verdict; count: number }[]
  families: FamilyCount[]
  sources_all_lines: { source: string; lines: number }[]
  sources_evidence_lines: { source: string; lines: number }[]
  lines_per_window: { lines: number; windows: number }[]
  redaction_windows: Record<Verdict, number>
  timeline: ({ month: string } & Record<Verdict, number>)[]
}
export interface WindowBrief { window_id: string; split: Split; verdict: Verdict; family: string; n_lines: number; evidence_lines: number[]; preview: string; sources: string[] }
export interface Page<T> { total: number; page: number; page_size: number; items: T[] }

export interface Model {
  id: string; arm: string; name: string; base_model: string; version: string | null; training: string; status: string; status_note: string
  artifact: { location: string; uri: string; verified: boolean } | null; config: Record<string, unknown>; deployment: string
}
export interface Experiment {
  id: string; name: string; kind: string; status: string; date?: string; commit?: string; command?: string; outcome: string | null
  gate?: string; blocked_by?: string; credits?: number; config?: Record<string, unknown>; resources?: Record<string, unknown>
}
export interface Metric { id: string; name: string; desc: string }
export interface Evaluation { metrics: Metric[]; results: Record<string, unknown>[]; has_results: boolean; status: string; note: string | null }
