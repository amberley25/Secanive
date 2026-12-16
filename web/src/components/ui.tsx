import clsx from 'clsx'
import { AlertTriangle, CheckCircle2, CircleDashed, Copy, Check, FlaskConical, Inbox, RefreshCw, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { ApiError } from '../lib/api'
import { verdictLabel } from '../lib/format'
import type { Verdict } from '../lib/types'

export function Card({ title, subtitle, actions, children, className, provenance, pad = true }: {
  title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; provenance?: Provenance; pad?: boolean
}) {
  return (
    <section className={clsx('card fade-in flex min-w-0 flex-col', className)}>
      {(title || actions || provenance) && (
        <header className="flex items-start justify-between gap-3 border-b border-line/70 px-5 py-3.5">
          <div className="min-w-0">
            {title && <h3 className="text-[14px] font-semibold tracking-tight text-ink">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">{actions}{provenance && <ProvenanceBadge kind={provenance} />}</div>
        </header>
      )}
      <div className={clsx('min-h-0 flex-1', pad && 'p-5')}>{children}</div>
    </section>
  )
}

export type Provenance = 'real' | 'demo' | 'pending' | 'sample'
const PROV: Record<Provenance, { label: string; cls: string; icon: ReactNode; tip: string }> = {
  real: { label: 'Real data', cls: 'text-cyan border-cyan/30 bg-cyan/10', icon: <CheckCircle2 size={12} />, tip: 'Computed live from committed project files.' },
  demo: { label: 'Demo', cls: 'text-violet border-violet/35 bg-violet/10', icon: <FlaskConical size={12} />, tip: 'Rule-based demo analyzer. Not a model prediction.' },
  pending: { label: 'Pending', cls: 'text-pending border-pending/30 bg-pending/10', icon: <CircleDashed size={12} />, tip: 'Not available until the experiment runs.' },
  sample: { label: 'Sample data', cls: 'text-ins border-ins/35 bg-ins/10', icon: <AlertTriangle size={12} />, tip: 'Illustrative placeholder values. Not results.' },
}
export function ProvenanceBadge({ kind, className }: { kind: Provenance; className?: string }) {
  const p = PROV[kind]
  return (
    <span title={p.tip} className={clsx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide', p.cls, className)}>
      {p.icon}{p.label}
    </span>
  )
}

const VCLS: Record<Verdict, string> = {
  malicious: 'text-mal bg-mal/10 border-mal/30',
  insufficient_evidence: 'text-ins bg-ins/10 border-ins/30',
  benign: 'text-ben bg-ben/10 border-ben/30',
}
export const VERDICT_COLOR: Record<Verdict, string> = { malicious: '#f26b6e', insufficient_evidence: '#e3a33b', benign: '#2fc6a1' }
export function VerdictIcon({ v, size = 14 }: { v: Verdict; size?: number }) {
  return v === 'malicious' ? <ShieldAlert size={size} /> : v === 'benign' ? <ShieldCheck size={size} /> : <ShieldQuestion size={size} />
}
export function VerdictBadge({ v, large }: { v: Verdict; large?: boolean }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-md border font-medium', VCLS[v], large ? 'px-3 py-1.5 text-sm' : 'px-2 py-0.5 text-xs')}>
      <VerdictIcon v={v} size={large ? 16 : 12} />{verdictLabel(v)}
    </span>
  )
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    completed: 'text-ben bg-ben/10 border-ben/30', ok: 'text-ben bg-ben/10 border-ben/30', implemented: 'text-ben bg-ben/10 border-ben/30',
    planned: 'text-blue bg-blue/10 border-blue/30', pending: 'text-pending bg-pending/10 border-pending/30',
    pending_evaluation: 'text-blue bg-blue/10 border-blue/30', not_trained: 'text-pending bg-pending/10 border-pending/30',
    not_deployed: 'text-pending bg-pending/10 border-pending/30', blocked: 'text-ins bg-ins/10 border-ins/30',
    demo: 'text-violet bg-violet/10 border-violet/30', running: 'text-cyan bg-cyan/10 border-cyan/30',
    failed: 'text-mal bg-mal/10 border-mal/30', rejected: 'text-mal bg-mal/10 border-mal/30', evaluated: 'text-ben bg-ben/10 border-ben/30',
    evaluation_running: 'text-cyan bg-cyan/10 border-cyan/30', training_running: 'text-cyan bg-cyan/10 border-cyan/30', not_run: 'text-pending bg-pending/10 border-pending/30', mismatch: 'text-mal bg-mal/10 border-mal/30', missing: 'text-ins bg-ins/10 border-ins/30',
  }
  return (
    <span className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium', map[status] ?? 'text-ink-2 border-line bg-surface-2')}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />{status.replace(/_/g, ' ')}
    </span>
  )
}

export function Stat({ label, value, sub, accent = 'violet', icon, provenance }: {
  label: string; value: ReactNode; sub?: ReactNode; accent?: 'violet' | 'blue' | 'cyan' | 'mal' | 'ins' | 'ben' | 'pending'; icon?: ReactNode; provenance?: Provenance
}) {
  const bar: Record<string, string> = { violet: 'bg-violet', blue: 'bg-blue', cyan: 'bg-cyan', mal: 'bg-mal', ins: 'bg-ins', ben: 'bg-ben', pending: 'bg-pending' }
  const txt: Record<string, string> = { violet: 'text-violet', blue: 'text-blue', cyan: 'text-cyan', mal: 'text-mal', ins: 'text-ins', ben: 'text-ben', pending: 'text-pending' }
  return (
    <div className="card fade-in relative overflow-hidden p-4">
      <span className={clsx('absolute inset-y-0 left-0 w-[3px]', bar[accent])} />
      <div className="flex items-center justify-between">
        <span className="label">{label}</span>
        <span className={txt[accent]}>{icon}</span>
      </div>
      <div className="mt-2 text-[26px] font-semibold leading-none tracking-tight tabular-nums">{value}</div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ink-3">
        <span className="truncate">{sub}</span>
        {provenance && <ProvenanceBadge kind={provenance} className="hidden shrink-0 sm:inline-flex" />}
      </div>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) { return <div className={clsx('skeleton', className)} /> }
export function LoadingBlock({ rows = 4 }: { rows?: number }) {
  return <div className="space-y-2.5" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className={clsx('h-4', i % 3 === 2 ? 'w-2/3' : 'w-full')} />)}</div>
}
export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-6 py-10 text-center">
      <div className="mb-3 rounded-full bg-surface-3 p-3 text-ink-3">{icon ?? <Inbox size={20} />}</div>
      <p className="text-sm font-medium text-ink">{title}</p>
      {children && <div className="mt-1 max-w-md text-xs leading-relaxed text-ink-3">{children}</div>}
    </div>
  )
}
export function ErrorState({ error, onRetry }: { error: ApiError | Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-mal/30 bg-mal/5 p-4 text-sm">
      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-mal" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">Couldn't load this section</p>
        <p className="mt-0.5 break-words text-xs text-ink-2">{error.message}</p>
      </div>
      {onRetry && <button className="btn-ghost !py-1 text-xs" onClick={onRetry}><RefreshCw size={12} />Retry</button>}
    </div>
  )
}
/** Renders loading / error / content for a useApi state. */
export function Async<T>({ state, children, rows }: { state: { data?: T; error?: ApiError; loading: boolean; reload: () => void }; children: (d: T) => ReactNode; rows?: number }) {
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />
  if (state.loading && state.data === undefined) return <LoadingBlock rows={rows} />
  if (state.data === undefined) return null
  return <>{children(state.data)}</>
}

export function Segmented<T extends string>({ value, options, onChange, size = 'sm' }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; size?: 'sm' | 'xs' }) {
  return (
    <div role="tablist" className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
      {options.map(o => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={clsx('focus-ring rounded-md px-2.5 font-medium transition', size === 'xs' ? 'py-0.5 text-[11px]' : 'py-1 text-xs',
            value === o.value ? 'bg-surface-3 text-ink shadow-sm' : 'text-ink-3 hover:text-ink-2')}>{o.label}</button>
      ))}
    </div>
  )
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button aria-label={label ?? 'Copy'} title="Copy" className="focus-ring inline-flex items-center gap-1 rounded p-1 text-ink-3 hover:bg-surface-3 hover:text-ink"
      onClick={() => { navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1200) }) }}>
      {done ? <Check size={13} className="text-ben" /> : <Copy size={13} />}{label && <span className="text-xs">{label}</span>}
    </button>
  )
}

export function Code({ children, className }: { children: string; className?: string }) {
  return (
    <div className={clsx('group relative rounded-lg border border-line bg-[#060a14] ', className)}>
      <pre className="mono overflow-x-auto whitespace-pre-wrap break-words p-3 pr-9 leading-relaxed text-ink-2">{children}</pre>
      <div className="absolute right-1.5 top-1.5 opacity-60 group-hover:opacity-100"><CopyButton text={children} /></div>
    </div>
  )
}

export function PageHeader({ title, desc, actions, eyebrow }: { title: string; desc?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <div className="label mb-1.5 !text-violet">{eyebrow}</div>}
        <h1 className="text-[22px] font-semibold tracking-tight text-ink md:text-[26px]">{title}</h1>
        {desc && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Notice({ kind = 'info', children, title }: { kind?: 'info' | 'demo' | 'warn' | 'pending'; children: ReactNode; title?: string }) {
  const cls = { info: 'border-blue/30 bg-blue/5', demo: 'border-violet/35 bg-violet/[0.06]', warn: 'border-ins/35 bg-ins/[0.06]', pending: 'border-pending/30 bg-pending/[0.06]' }[kind]
  const ic = { info: 'text-blue', demo: 'text-violet', warn: 'text-ins', pending: 'text-pending' }[kind]
  const Icon = kind === 'demo' ? FlaskConical : kind === 'pending' ? CircleDashed : AlertTriangle
  return (
    <div className={clsx('flex gap-3 rounded-lg border px-4 py-3 text-sm', cls)}>
      <Icon size={16} className={clsx('mt-0.5 shrink-0', ic)} />
      <div className="text-ink-2">{title && <span className="font-medium text-ink">{title} </span>}{children}</div>
    </div>
  )
}

export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('overflow-x-auto', className)}>
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-line">{head.map((h, i) => <th key={i} className="label whitespace-nowrap px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line/60">{children}</tbody>
      </table>
    </div>
  )
}
export const Td = ({ children, className, mono }: { children?: ReactNode; className?: string; mono?: boolean }) =>
  <td className={clsx('px-3 py-2.5 align-top text-ink-2', mono && 'mono', className)}>{children}</td>

export function KV({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[max-content_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="label pt-0.5">{k}</dt>
          <dd className="min-w-0 break-words text-sm text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="label">{label}</span>
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className="input !py-1.5 pr-8">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}
