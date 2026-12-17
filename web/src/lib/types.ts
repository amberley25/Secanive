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
  output: TriageOut | null; contract_valid: boolean; contract_errors: string[]; rules_fired: RuleFired[]; lines: LineInfo[]; explanation: string[]
  // model mode only
  raw_output?: string; seconds?: number; evidence_check?: { line: number; quote: string; verified: boolean }[]; model?: { model: string | null; arm: string | null; adapter: boolean }
}
export interface AnalysisRow { id: string; created_at: string; input_kind: string; filename: string | null; n_lines: number; n_windows: number; verdict: Verdict; analyzer: string; mode: string }
export interface AnalysisFull extends Omit<AnalysisRow, 'id' | 'verdict' | 'created_at'> {
  id: string | null; verdict: Verdict | null; created_at: string | null; windows: WindowAnalysis[]; store?: string | null; saved?: boolean
}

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

export interface ModelResult { n: number; macro_f1: number; evidence_accuracy: number; valid_json_rate: number; invalid_outputs: number; insufficient_recall: number; confident_wrong_on_insufficient: number | null; complete: boolean }
export interface Model {
  id: string; arm: string; name: string; base_model: string; version: string | null; training: string; status: string; status_note: string
  artifact: { location: string; uri: string; verified: boolean } | null; config: Record<string, unknown>; deployment: string
  results?: Partial<Record<Split, ModelResult>>
}
export interface LiveModelInfo { state: 'not_configured' | 'not_loaded' | 'loading' | 'ready' | 'error'; model: string | null; adapter: boolean; arm: string | null; device: string | null; error: string | null; prompt_version: string; decoding: string; max_new_tokens: number }
export interface ModelsResponse { updated: string; models: Model[]; rejected?: { id: string; arm: string; name: string; reason: string }[]; live_model: LiveModelInfo }
export interface Experiment {
  id: string; name: string; kind: string; status: string; date?: string; commit?: string; command?: string; outcome: string | null
  gate?: string; blocked_by?: string; credits?: number; config?: Record<string, unknown>; resources?: Record<string, unknown>
}
export interface Metric { id: string; name: string; desc: string }
export type PredLabel = Verdict | 'invalid'
export interface ClassScores { precision: number; recall: number; f1: number; support: number }
export interface Summary {
  n: number; macro_f1: number; per_class: Record<Verdict, ClassScores>
  insufficient_precision: number; insufficient_recall: number; evidence_accuracy: number; quote_verbatim_rate: number | null
  valid_json_rate: number; invalid_output_rate: number; invalid_outputs: number; confident_wrong_on_insufficient: number | null
  confusion: Record<Verdict, Record<PredLabel, number>>
}
export interface Coverage { predicted: number; split_size: number; unknown_ids: number; missing: number; complete: boolean }
export interface ArmResult {
  arm: string; name: string; split: Split; path: string; metrics: Summary | null; ci95: Record<string, [number, number]>
  coverage: Coverage; harness_metrics: Record<string, unknown> | null
  derived: { n: number; invalid_count: number; invalid_rate: number | null; insufficient_n: number; confident_wrong_on_insufficient: number; confident_wrong_rate_on_insufficient: number | null }
}
export interface Comparison { a: string; b: string; n: number; metrics: Record<string, { delta: number; ci95: [number, number]; p_le_0: number }> }
export interface Evaluation {
  metrics: Metric[]; results: ArmResult[]; has_results: boolean; has_dev_only: boolean; status: string; note: string | null
  comparisons: Partial<Record<Split, Comparison>>
  by_family?: Partial<Record<Split, FamilyBreakdown>>
}
export interface FamilyArmCounts { malicious: { n: number; correct: number }; insufficient_evidence: { n: number; correct: number }; benign: { n: number; correct: number }; called_benign_on_malicious: number }
export interface FamilyBreakdown {
  split: Split; arms: string[]
  families: { family: string; title: string; in_train: boolean; arms: Record<string, FamilyArmCounts> }[]
  summary: Record<string, { unseen_malicious_n: number; unseen_malicious_detected: number; seen_malicious_n: number; seen_malicious_detected: number }>
}
export interface QuoteCheck { line: number; quote: string; in_range: boolean; verified: boolean; is_gold_line: boolean }
export interface ArmPrediction {
  arm: string; name: string; short: string; pred: PredLabel; gold: Verdict; correct: boolean; valid_json: boolean; errors: string[]
  evidence_correct: boolean | null; quotes_verbatim: boolean | null
  output: { verdict: string; rationale: string; missing_evidence: string | null; evidence: QuoteCheck[] } | null
  raw: string
}
export interface ResultWindow { window_id: string; gold: Verdict; family: string; preds: Record<string, PredLabel | null> }
export interface ResultPage { split: Split; arms: string[]; total: number; page: number; page_size: number; items: ResultWindow[] }
