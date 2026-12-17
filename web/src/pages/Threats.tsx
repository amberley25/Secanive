import clsx from 'clsx'
import { ArrowUpRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { HBar, SERIES, Trend } from '../components/charts'
import { Async, Card, EmptyState, Notice, PageHeader, Segmented, VERDICT_COLOR } from '../components/ui'
import { useApi } from '../lib/api'
import { splitLabel } from '../lib/format'
import type { FamilyCount } from '../lib/types'

interface ThreatFamily extends FamilyCount { splits: string[]; example_evidence: string | null; example_window: string | null; example_redacted: string | null; summary: string }
interface ThreatData { categories: { category: string; windows: number }[]; families: ThreatFamily[]; timeline: { month: string; malicious: number; insufficient_evidence: number }[]; sources: { source: string; lines: number }[]; note: string; mapping_note: string }

export default function Threats() {
  const [params, setParams] = useSearchParams()
  const [split, setSplit] = useState<string>('all')
  const [cat, setCat] = useState<string>('all')
  const [q, setQ] = useState('')
  const s = useApi<ThreatData>(`/threats${split === 'all' ? '' : `?split=${split}`}`)
  const sel = params.get('family')
  const fams = useMemo(() => (s.data?.families ?? []).filter(f => (cat === 'all' || f.category === cat) &&
    (!q || `${f.title} ${f.technique} ${f.technique_name} ${f.id}`.toLowerCase().includes(q.toLowerCase()))), [s.data, cat, q])
  const selected = s.data?.families.find(f => f.id === sel)
  return (
    <>
      <PageHeader eyebrow="Operate" title="Threat Intelligence"
        desc="Attack techniques represented in the SentinelAI corpus, how often they appear, where their evidence comes from, and what an analyst needs to see to confirm them."
        actions={<Segmented value={split} onChange={setSplit} options={[{ value: 'all', label: 'All' }, { value: 'train', label: 'Train' }, { value: 'test_id', label: 'Test·known' }, { value: 'test_ood', label: 'Test·unseen' }]} />} />
      <Notice kind="info">Built from the synthetic, re-dated dataset windows (real data, synthetic origin). Trends reflect how the corpus was constructed, not live incidents. ATT&CK mappings are SentinelAI's own reading of each template.</Notice>
      <Async state={s} rows={8}>{d => <>
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Card title="Threat categories" subtitle="Malicious + insufficient-evidence windows by tactic" provenance="real">
            <HBar data={d.categories} x="windows" y="category" color={SERIES[0]} height={Math.max(180, d.categories.length * 34)} />
          </Card>
          <Card title="Threat source distribution" subtitle="Log source of each cited evidence line" provenance="real">
            <HBar data={d.sources} x="lines" y="source" color={SERIES[2]} height={Math.max(180, d.sources.length * 34)} />
          </Card>
        </div>
        <Card className="mt-6" title="Suspicious event timeline" subtitle="Evidence lines per month (timestamps were re-dated during canonicalisation)" provenance="real">
          {d.timeline.length ? <Trend area data={d.timeline} x="month" series={[{ key: 'malicious', name: 'Malicious', color: VERDICT_COLOR.malicious }, { key: 'insufficient_evidence', name: 'Insufficient evidence', color: VERDICT_COLOR.insufficient_evidence }]} />
            : <EmptyState title="No timestamps in this split" />}
        </Card>

        <div className="mt-6 grid gap-6 xl:grid-cols-5">
          <Card title="Investigation summaries" subtitle={`${fams.length} of ${d.families.length} techniques`} className="xl:col-span-2" pad={false}
            actions={<select aria-label="Category" value={cat} onChange={e => setCat(e.target.value)} className="input !w-auto !py-1 text-xs">
              <option value="all">All categories</option>{[...new Set(d.families.map(f => f.category))].sort().map(c => <option key={c}>{c}</option>)}</select>}>
            <div className="border-b border-line/70 p-3"><div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input aria-label="Filter techniques" value={q} onChange={e => setQ(e.target.value)} placeholder="Filter by name or technique…" className="input !py-1.5 pl-8 text-xs" /></div></div>
            <ul className="max-h-[560px] divide-y divide-line/60 overflow-y-auto">
              {fams.map(f => (
                <li key={f.id}><button onClick={() => setParams({ family: f.id })} className={clsx('w-full px-4 py-3 text-left transition hover:bg-surface-2/60', sel === f.id && 'bg-violet/[0.07]')}>
                  <div className="flex items-center gap-2"><span className="text-sm font-medium text-ink">{f.title}</span><span className="ml-auto mono text-[11px] text-ins">{f.technique}</span></div>
                  <div className="mt-1 flex items-center gap-3 text-[11px] text-ink-3"><span>{f.category}</span><span>{f.source}</span>
                    <span className="ml-auto tabular-nums"><span className="text-mal">{f.malicious}</span> / <span className="text-ins">{f.insufficient_evidence}</span> / <span className="text-ben">{f.benign}</span></span></div>
                </button></li>))}
              {!fams.length && <li className="p-4"><EmptyState title="No techniques match" /></li>}
            </ul>
          </Card>
          <div className="xl:col-span-3">
            {selected ? <FamilyDetail f={selected} /> : <Card title="Select a technique"><EmptyState title="Pick a technique on the left">See the evidence that confirms it, what an analyst would be missing in insufficient-evidence cases, and which splits contain it.</EmptyState></Card>}
          </div>
        </div>
      </>}</Async>
    </>
  )
}

function FamilyDetail({ f }: { f: ThreatFamily }) {
  return (
    <Card title={f.title} subtitle={`${f.category} · ${f.technique} ${f.technique_name}`} provenance="real"
      actions={f.technique && <a className="inline-flex items-center gap-1 text-xs text-violet hover:underline" target="_blank" rel="noreferrer"
        href={`https://attack.mitre.org/techniques/${f.technique.replace('.', '/')}/`}>ATT&CK<ArrowUpRight size={12} /></a>}>
      <p className="text-sm leading-relaxed text-ink-2">{f.summary}</p>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {([['Malicious', f.malicious, 'text-mal'], ['Insufficient', f.insufficient_evidence, 'text-ins'], ['Benign twins', f.benign, 'text-ben']] as const).map(([l, v, c]) => (
          <div key={l} className="rounded-lg border border-line bg-surface-2/60 p-3"><div className="label !text-[10px]">{l}</div><div className={clsx('mt-1 text-lg font-semibold tabular-nums', c)}>{v}</div></div>))}
      </div>
      <div className="mt-5 space-y-4">
        <div><div className="label mb-1.5">Decisive evidence</div><p className="text-sm text-ink">{f.decisive}</p></div>
        {f.example_evidence && <div><div className="label mb-1.5">Example evidence line</div><code className="mono block whitespace-pre-wrap break-all rounded-lg border border-mal/30 bg-mal/[0.06] p-3 text-ink-2">{f.example_evidence}</code></div>}
        {f.example_redacted && <div><div className="label mb-1.5">Same pattern, decisive fields not collected → insufficient evidence</div><code className="mono block whitespace-pre-wrap break-all rounded-lg border border-ins/30 bg-ins/[0.06] p-3 text-ink-2">{f.example_redacted}</code></div>}
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">Appears in: {f.splits.map(s => <span key={s} className="rounded-full border border-line px-2 py-0.5 text-ink-2">{splitLabel(s)}</span>)}</div>
        {f.example_window && <Link to={`/evidence/${f.example_window}`} className="btn-ghost text-xs">Open example in Evidence Explorer<ArrowUpRight size={12} /></Link>}
      </div>
    </Card>
  )
}
