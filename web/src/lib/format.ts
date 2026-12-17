export const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('en-US'))
export const pct = (n: number, d: number, digits = 1) => (d ? `${((100 * n) / d).toFixed(digits)}%` : '—')
export const f3 = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(3))
export const bytes = (n: number | null | undefined) => {
  if (n == null) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 ** 2).toFixed(1)} MB`
}
export const shortSha = (s?: string | null, n = 12) => (s ? s.slice(0, n) : '—')
export const when = (iso: string) => {
  const d = new Date(iso)
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
export const verdictLabel = (v: string) =>
  ({ malicious: 'Malicious', benign: 'Benign', insufficient_evidence: 'Insufficient evidence' } as Record<string, string>)[v] ?? v
export const splitLabel = (s: string) =>
  ({ train: 'Train', dev: 'Dev', test_id: 'Test · known sources', test_ood: 'Test · unseen sources', all: 'All splits' } as Record<string, string>)[s] ?? s
