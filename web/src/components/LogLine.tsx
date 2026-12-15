import clsx from 'clsx'
import type { Indicator, LineInfo, Redaction } from '../lib/types'

const IND_CLS: Record<string, string> = {
  ipv4: 'text-cyan', email: 'text-blue', sha256: 'text-ink-3', md5: 'text-ink-3', windows_path: 'text-[#9887ef]', unix_path: 'text-[#9887ef]',
  process: 'text-[#e76624]', user: 'text-[#e24d8b]', event_id: 'text-blue', port: 'text-cyan', mitre_technique: 'text-ins',
}

type Span = { start: number; end: number; kind: 'ind' | 'red'; ind?: Indicator; red?: Redaction }

/** One numbered log line with indicator highlighting and redacted spans marked. */
export function LogLine({ line, highlight = true, onPick }: { line: LineInfo; highlight?: boolean; onPick?: (n: number) => void }) {
  const spans: Span[] = []
  if (highlight) {
    for (const r of line.redactions) spans.push({ start: r.start, end: r.end, kind: 'red', red: r })
    for (const i of line.indicators) if (!spans.some(s => i.start < s.end && i.end > s.start)) spans.push({ start: i.start, end: i.end, kind: 'ind', ind: i })
    spans.sort((a, b) => a.start - b.start)
  }
  const parts: React.ReactNode[] = []
  let pos = 0
  spans.forEach((s, k) => {
    if (s.start < pos) return
    if (s.start > pos) parts.push(line.text.slice(pos, s.start))
    const t = line.text.slice(s.start, s.end)
    parts.push(s.kind === 'red'
      ? <mark key={k} title={`Not collected${s.red?.field ? `: ${s.red.field}` : ''}`} className="rounded bg-ins/15 px-0.5 text-ins ring-1 ring-ins/40">{t}</mark>
      : <span key={k} title={s.ind?.type} className={clsx('underline decoration-dotted underline-offset-2', IND_CLS[s.ind!.type])}>{t}</span>)
    pos = s.end
  })
  parts.push(line.text.slice(pos))
  return (
    <div onClick={onPick ? () => onPick(line.n) : undefined}
      className={clsx('group grid grid-cols-[2.75rem_1fr] border-l-2 text-[12.5px] leading-relaxed', onPick && 'cursor-pointer',
        line.is_evidence ? 'border-l-mal bg-mal/[0.07]' : 'border-l-transparent hover:bg-surface-2/60')}>
      <span className={clsx('select-none py-1.5 pr-2 text-right font-mono', line.is_evidence ? 'text-mal' : 'text-ink-3')}>L{line.n}</span>
      <code className="min-w-0 whitespace-pre-wrap break-all py-1.5 pr-3 font-mono text-ink-2">{parts}</code>
    </div>
  )
}

export function LogView({ lines, onPick }: { lines: LineInfo[]; onPick?: (n: number) => void }) {
  return <div className="overflow-hidden rounded-lg border border-line bg-[#060a14] py-1">{lines.map(l => <LogLine key={l.n} line={l} onPick={onPick} />)}</div>
}

export function IndicatorChips({ lines }: { lines: LineInfo[] }) {
  const all = new Map<string, { type: string; value: string; lines: number[]; internal?: boolean }>()
  lines.forEach(l => l.indicators.forEach(i => {
    const k = `${i.type}:${i.value}`
    const cur = all.get(k) ?? { type: i.type, value: i.value, lines: [], internal: i.internal }
    cur.lines.push(l.n); all.set(k, cur)
  }))
  if (!all.size) return <p className="text-xs text-ink-3">No indicators extracted.</p>
  const byType = [...all.values()].reduce<Record<string, typeof all extends Map<string, infer V> ? V[] : never>>((a, v) => ((a[v.type] ??= []).push(v), a), {})
  return (
    <div className="space-y-3">
      {Object.entries(byType).map(([t, vs]) => (
        <div key={t}>
          <div className="label mb-1.5">{t.replace('_', ' ')} <span className="text-ink-3/70">· {vs.length}</span></div>
          <div className="flex flex-wrap gap-1.5">
            {vs.map(v => (
              <span key={v.value} className="mono inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2 py-0.5 text-ink-2">
                <span className={clsx('truncate', IND_CLS[t])}>{v.value}</span>
                {v.internal !== undefined && <span className="text-[10px] text-ink-3">{v.internal ? 'internal' : 'external'}</span>}
                <span className="text-[10px] text-ink-3">L{v.lines.join(',')}</span>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
