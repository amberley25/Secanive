import clsx from 'clsx'
import { ChevronLeft, ChevronRight, GitBranch, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { IndicatorChips, LogView } from '../components/LogLine'
import { Async, Card, Code, EmptyState, ErrorState, KV, LoadingBlock, Notice, PageHeader, ProvenanceBadge, Select, StatusPill, VerdictBadge } from '../components/ui'
import { DATASET, useApi } from '../lib/api'
import { fmt, splitLabel } from '../lib/format'
import type { Family, LineInfo, Page, TriageOut, Verdict, WindowBrief } from '../lib/types'

interface WindowDetail {
  window_id: string; split: string; family: Family; verdict: Verdict; evidence_lines: number[]; synthetic: boolean; lines: LineInfo[]
  gold: TriageOut | null; gold_contract_errors: string[]; prompt: { role: string; content: string }[]
  demo_analysis: { verdict: Verdict; agrees_with_label: boolean; rules_fired: { line: number; title?: string; rule: string; layer: string }[] }
  trace: { special_line_id: string | null; benign_line_ids: string[]; file: string; manifest: string }
}

export default function Evidence() {
  const { windowId } = useParams()
  const [sp, setSp] = useSearchParams()
  const nav = useNavigate()
  const [q, setQ] = useState(sp.get('q') ?? '')
  const split = sp.get('split') ?? '', verdict = sp.get('verdict') ?? '', source = sp.get('source') ?? '', page = Number(sp.get('page') ?? 1)
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n, { replace: true }) }
  useEffect(() => { const t = setTimeout(() => { if ((sp.get('q') ?? '') !== q) set('q', q) }, 300); return () => clearTimeout(t) }, [q]) // eslint-disable-line
  const qs = new URLSearchParams({ page: String(page), page_size: '20' })
  if (split) qs.set('split', split); if (verdict) qs.set('verdict', verdict); if (source) qs.set('source', source); if (sp.get('q')) qs.set('q', sp.get('q')!)
  const list = useApi<Page<WindowBrief>>(`/datasets/${DATASET}/windows?${qs}`)
  const detail = useApi<WindowDetail>(windowId ? `/datasets/${DATASET}/windows/${windowId}` : null)
  const sources = useApi<{ sources_all_lines: { source: string }[] }>(`/datasets/${DATASET}/distributions`)
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.page_size)) : 1
  const keep = sp.toString() ? `?${sp}` : ''

  return (
    <>
      <PageHeader eyebrow="Operate" title="Evidence Explorer" desc="Browse every frozen window: the original log lines, extracted indicators, the gold evidence and rationale, what is missing, and where each line came from." />
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <Card className="xl:sticky xl:top-20 xl:self-start" title="Windows" subtitle={list.data ? `${fmt(list.data.total)} match` : 'Loading…'} pad={false} provenance="real">
          <div className="space-y-3 border-b border-line/70 p-4">
            <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input aria-label="Search windows" value={q} onChange={e => setQ(e.target.value)} placeholder="Search text, IP, process, window id…" className="input !py-1.5 pl-8 text-xs" /></div>
            <div className="grid grid-cols-3 gap-2">
              <Select label="Split" value={split} onChange={v => set('split', v)} options={[{ value: '', label: 'All' }, ...['train', 'dev', 'test_id', 'test_ood'].map(s => ({ value: s, label: splitLabel(s) }))]} />
              <Select label="Label" value={verdict} onChange={v => set('verdict', v)} options={[{ value: '', label: 'All' }, { value: 'malicious', label: 'Malicious' }, { value: 'insufficient_evidence', label: 'Insufficient' }, { value: 'benign', label: 'Benign' }]} />
              <Select label="Source" value={source} onChange={v => set('source', v)} options={[{ value: '', label: 'All' }, ...(sources.data?.sources_all_lines ?? []).map(s => ({ value: s.source, label: s.source }))]} />
            </div>
          </div>
          {list.error ? <div className="p-4"><ErrorState error={list.error} onRetry={list.reload} /></div>
            : !list.data ? <div className="p-4"><LoadingBlock rows={8} /></div>
            : !list.data.items.length ? <div className="p-4"><EmptyState title="No windows match these filters" /></div>
            : <ul className={clsx('max-h-[calc(100vh-330px)] min-h-[300px] divide-y divide-line/60 overflow-y-auto', list.loading && 'opacity-60')}>
                {list.data.items.map(w => (
                  <li key={w.window_id}><Link to={`/evidence/${w.window_id}${keep}`} className={clsx('block px-4 py-2.5 transition hover:bg-surface-2/60', windowId === w.window_id && 'bg-violet/[0.08]')}>
                    <div className="flex items-center gap-2"><span className="mono text-ink">{w.window_id}</span><span className="ml-auto"><VerdictBadge v={w.verdict} /></span></div>
                    <p className="mono mt-1 truncate !text-[11px] text-ink-3">{w.preview}</p>
                  </Link></li>))}
              </ul>}
          {list.data && pages > 1 && <div className="flex items-center justify-between border-t border-line/70 px-4 py-2 text-xs text-ink-3">
            <button disabled={page <= 1} onClick={() => set('page', String(page - 1))} className="btn-ghost !px-2 !py-1"><ChevronLeft size={14} /></button>
            Page {page} of {pages}
            <button disabled={page >= pages} onClick={() => set('page', String(page + 1))} className="btn-ghost !px-2 !py-1"><ChevronRight size={14} /></button>
          </div>}
        </Card>

        <div className="min-w-0 space-y-6">
          {!windowId && <Card title="Select a window"><EmptyState title="Choose a window to inspect">Each window has 4-8 log lines with exactly one decisive line. Try filtering by label “Insufficient” to see how missing fields are handled.</EmptyState></Card>}
          {windowId && <Async state={detail} rows={10}>{d => <WindowView d={d} onNav={id => nav(`/evidence/${id}${keep}`)} items={list.data?.items ?? []} />}</Async>}
        </div>
      </div>
    </>
  )
}

function WindowView({ d, items, onNav }: { d: WindowDetail; items: WindowBrief[]; onNav: (id: string) => void }) {
  const idx = items.findIndex(i => i.window_id === d.window_id)
  const missing = d.lines.flatMap(l => l.redactions.map(r => ({ line: l.n, field: r.field, decisive: l.is_evidence })))
  return (
    <>
      <Card title={<span className="mono text-base">{d.window_id}</span>} subtitle={`${splitLabel(d.split)} · ${d.lines.length} lines · template: ${d.family.title}`} provenance="real"
        actions={<div className="flex gap-1">
          <button aria-label="Previous window" disabled={idx <= 0} onClick={() => onNav(items[idx - 1].window_id)} className="btn-ghost !p-1.5"><ChevronLeft size={14} /></button>
          <button aria-label="Next window" disabled={idx < 0 || idx >= items.length - 1} onClick={() => onNav(items[idx + 1].window_id)} className="btn-ghost !p-1.5"><ChevronRight size={14} /></button></div>}>
        <div className="flex flex-wrap items-center gap-3"><span className="label">Gold label</span><VerdictBadge v={d.verdict} large />
          <span className="ml-auto flex items-center gap-2 text-xs text-ink-3">Demo rules say <VerdictBadge v={d.demo_analysis.verdict} />{d.demo_analysis.agrees_with_label ? <StatusPill status="ok" /> : <StatusPill status="mismatch" />}</span></div>
        <div className="mt-4"><LogView lines={d.lines} /></div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Classification rationale" subtitle="Gold target the model is trained to produce">
          {d.gold ? <div className="space-y-3 text-sm">
            <p className="text-ink-2">{d.gold.rationale}</p>
            <div><div className="label mb-1.5">Supporting evidence</div>
              {d.gold.evidence.length ? d.gold.evidence.map(e => <code key={e.line} className="mono block whitespace-pre-wrap break-all rounded-md border border-mal/30 bg-mal/[0.06] p-2 text-ink-2"><span className="text-mal">L{e.line}</span> {e.quote}</code>)
                : <p className="text-xs text-ink-3">Benign windows cite no evidence by contract.</p>}</div>
          </div> : <ErrorState error={new Error(d.gold_contract_errors.join('; ') || 'Target did not parse')} />}
        </Card>
        <Card title="Missing evidence">
          {d.verdict === 'insufficient_evidence' && d.gold?.missing_evidence && <Notice kind="warn">{d.gold.missing_evidence}</Notice>}
          {missing.length ? <ul className="mt-3 space-y-1.5 text-sm">{missing.map((m, k) => (
            <li key={k} className="flex items-center gap-2"><span className="mono text-ink-3">L{m.line}</span><span className="mono text-ins">{m.field ?? '(free text)'}</span>
              <span className="ml-auto text-xs text-ink-3">{m.decisive ? 'decisive field' : 'decoy (not decisive)'}</span></li>))}</ul>
            : <p className="text-xs text-ink-3">No fields are redacted in this window.</p>}
          <p className="mt-3 text-xs leading-relaxed text-ink-3">80% of windows of every class carry a decoy redaction on a non-decisive field, so “something is missing” alone never gives away the label.</p>
        </Card>
      </div>
      <Card title="Extracted indicators"><IndicatorChips lines={d.lines} /></Card>
      <Card title="Evidence traceability" subtitle="From upstream source to this window" actions={<GitBranch size={15} className="text-ink-3" />}>
        <KV items={[
          ['Upstream', <a className="text-violet hover:underline" href="https://huggingface.co/datasets/auren-research/astraea-unified-threat" target="_blank" rel="noreferrer">auren-research/astraea-unified-threat</a>],
          ['Decisive line id', <span className="mono">{d.trace.special_line_id ?? '—'}</span>],
          ['Context line ids', <span className="mono text-xs text-ink-2">{d.trace.benign_line_ids.join(', ') || '—'}</span>],
          ['Template', <span>{d.family.title} <span className="mono text-xs text-ink-3">({d.family.id})</span></span>],
          ['Stored in', <span className="mono">{d.trace.file}</span>],
          ['Integrity', <span className="mono">{d.trace.manifest} <Link to="/datasets#integrity" className="ml-1 font-sans text-xs text-violet">verify</Link></span>],
          ['Origin', <span className="flex items-center gap-2">Synthetic <ProvenanceBadge kind="real" /></span>],
        ]} />
        <p className="mt-3 text-xs text-ink-3">Line ids read <span className="mono">file:row_id:line_index</span> in the pinned upstream parquet; twin and redacted lines carry a suffix.</p>
      </Card>
      <Card title="Prompt as seen by every model arm"><Code>{d.prompt.map(m => `[${m.role}]\n${m.content}`).join('\n\n')}</Code></Card>
    </>
  )
}
