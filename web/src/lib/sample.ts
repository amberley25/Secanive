/**
 * ILLUSTRATIVE SAMPLE DATA. Not results. Used only to preview chart layouts
 * before any experiment has run; every view that uses it shows a "Sample data"
 * badge and a watermark. Values are deliberately round and labelled.
 */
export const SAMPLE_ARMS = [
  { arm: 'A', name: 'Base' },
  { arm: 'B', name: 'Standard SFT' },
  { arm: 'C', name: 'Adaption SFT' },
]
export const SAMPLE_METRICS = [
  { metric: 'Macro-F1', A: 0.3, B: 0.6, C: 0.7 },
  { metric: 'Evidence acc.', A: 0.2, B: 0.5, C: 0.6 },
  { metric: 'Valid JSON', A: 0.5, B: 0.9, C: 0.9 },
  { metric: 'Insufficient F1', A: 0.1, B: 0.4, C: 0.5 },
]
export const SAMPLE_ID_OOD = [
  { split: 'Test · known', A: 0.3, B: 0.6, C: 0.7 },
  { split: 'Test · unseen', A: 0.3, B: 0.5, C: 0.6 },
]
export const SAMPLE_CONFUSION = { labels: ['Malicious', 'Insufficient', 'Benign'], matrix: [[80, 10, 10], [15, 70, 15], [5, 5, 90]] }
export const SAMPLE_TREND = [
  { step: '0', B: 0.3, C: 0.3 }, { step: '100', B: 0.45, C: 0.5 }, { step: '200', B: 0.55, C: 0.6 }, { step: '300', B: 0.6, C: 0.7 },
]
export const SAMPLE_ERRORS = [
  { type: 'Wrong evidence line', count: 30 }, { type: 'Missed insufficient', count: 25 }, { type: 'False malicious', count: 20 },
  { type: 'Invalid JSON', count: 10 }, { type: 'Quote not verbatim', count: 15 },
]
