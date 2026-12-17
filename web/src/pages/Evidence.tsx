import clsx from 'clsx'
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, GitBranch, Search, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { IndicatorChips, LogView } from '../components/LogLine'
import { Async, Card, Code, EmptyState, ErrorState, KV, LoadingBlock, Notice, PageHeader, ProvenanceBadge, Select, StatusPill, VerdictBadge } from '../components/ui'
import { DATASET, useApi } from '../lib/api'
import { fmt, splitLabel, verdictLabel } from '../lib/format'
import { ARM_COLOR } from '../components/charts'
import type { ArmPrediction, ArmResult, Family, LineInfo, Page, PredLabel, ResultPage, TriageOut, Verdict, WindowBrief } from '../lib/types'

interface WindowDetail {
  window_id: string; split: string; family: Family; verdict: Verdict; evidence_lines: number[]; synthetic: boolean; lines: LineInfo[]
  gold: TriageOut | null; gold_contract_errors: string[]; prompt: { role: string; content: string }[]
  demo_analysis: { verdict: Verdict; agrees_with_label: boolean; rules_fired: { line: number; title?: string; rule: string; layer: string }[] }
  trace: { special_line_id: string | null; benign_line_ids: string[]; file: string; manifest: string }
  model_predictions: ArmPrediction[]
}

export default function Evidence() {
  const { windowId } = useParams()
  const [sp, setSp] = useSearchParams()
  const nav = useNavigate()
  const [q, setQ] = useState(sp.get('q') ?? '')
  // No split chosen: open on Test · known sources, where recorded A/B answers exist ('all' = every split; a text search defaults to all).
  const splitSel = sp.get('split') ?? (sp.get('q') ? 'all' : 'test_id'), split = splitSel === 'all' ? '' : splitSel, verdict = sp.get('verdict') ?? '', source = sp.get('source') ?? '', page = Number(sp.get('page') ?? 1)
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n, { replace: true }) }
  useEffect(() => { const t = setTimeout(() => { if ((sp.get('q') ?? '') !== q) set('q', q) }, 300); return () => clearTimeout(t) }, [q]) // eslint-disable-line
  const qs = new URLSearchParams({ page: String(page), page_size: '20' })
  if (split) qs.set('split', split); if (verdict) qs.set('verdict', verdict); if (source) qs.set('source', source); if (sp.get('q')) qs.set('q', sp.get('q')!)
  const arm = sp.get('arm') ?? '', outcome = sp.get('outcome') ?? ''
  const results = useApi<ArmResult[]>('/results')
  const resultSplits = [...new Set((results.data ?? []).map(r => r.split))]
  const modelMode = !!(arm && outcome)
  const rsplit = resultSplits.includes(split as never) ? split : (resultSplits.find(s => s !== 'dev') ?? resultSplits[0] ?? 'test_id')
  const rqs = new URLSearchParams({ split: rsplit, arm, outcome, page: String(page), page_size: '20' })
  if (verdict) rqs.set('gold', verdict)
  const list = useApi<Page<WindowBrief>>(modelMode ? null : `/datasets/${DATASET}/windows?${qs}`)
  const rlist = useApi<ResultPage>(modelMode ? `/results/windows?${rqs}` : null)
  const detail = useApi<WindowDetail>(windowId ? `/datasets/${DATASET}/windows/${windowId}` : null)
  const sources = useApi<{ sources_all_lines: { source: string }[] }>(`/datasets/${DATASET}/distributions`)
  const cur = modelMode ? rlist : list
  const pages = cur.data ? Math.max(1, Math.ceil(cur.data.total / cur.data.page_size)) : 1
  const keep = sp.toString() ? `?${sp}` : ''

  return (
    <>
      <PageHeader eyebrow="Operate" title="Evidence Explorer" desc="Browse every frozen window: the original log lines, extracted indicators, the gold evidence and rationale, what is missing, and where each line came from." />
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <Card className="xl:sticky xl:top-20 xl:self-start" title="Windows" subtitle={cur.data ? `${fmt(cur.data.total)} match${modelMode ? ` · ${splitLabel(rsplit)}` : ''}` : 'Loading…'} pad={false} provenance="real">
          <div className="space-y-3 border-b border-line/70 p-4">
            <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input aria-label="Search windows" value={q} onChange={e => setQ(e.target.value)} placeholder="Search text, IP, process, window id…" className="input !py-1.5 pl-8 text-xs" /></div>
            <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-2">
              <Select label="Split" value={splitSel} onChange={v => set('split', v)} options={[{ value: 'all', label: 'All' }, ...['train', 'dev', 'test_id', 'test_ood'].map(s => ({ value: s, label: splitLabel(s).replace(' sources', '') }))]} />
              <Select label="Label" value={verdict} onChange={v => set('verdict', v)} options={[{ value: '', label: 'All' }, { value: 'malicious', label: 'Malicious' }, { value: 'insufficient_evidence', label: 'Insufficient' }, { value: 'benign', label: 'Benign' }]} />
              <Select label="Source" value={source} onChange={v => set('source', v)} options={[{ value: '', label: 'All' }, ...(sources.data?.sources_all_lines ?? []).map(s => ({ value: s.source, label: s.source }))]} />
            </div>
            {resultSplits.length > 0 && <div className="grid grid-cols-2 gap-2 border-t border-line/60 pt-3">
              <Select label="Model answer of" value={arm} onChange={v => set('arm', v)} options={[{ value: '', label: 'Any (off)' }, ...[...new Set(results.data!.map(r => r.arm))].map(a => ({ value: a, label: `Arm ${a}` }))]} />
              <Select label="Outcome" value={outcome} onChange={v => set('outcome', v)} options={[{ value: '', label: 'Any (off)' }, { value: 'correct', label: 'Correct' }, { value: 'wrong', label: 'Wrong' }, { value: 'invalid', label: 'Invalid output' }, { value: 'disagree', label: 'A and B disagree' }]} />
              {!modelMode && <p className="col-span-2 text-[11px] text-ink-3">Recorded A and B answers exist for {resultSplits.map(splitLabel).join(', ')}; training windows have none.</p>}
              {modelMode && <p className="col-span-2 text-[11px] text-ink-3">Filtering recorded model answers on {splitLabel(rsplit)}; text and source filters are off.</p>}
            </div>}
          </div>
          {modelMode ? (rlist.error ? <div className="p-4"><ErrorState error={rlist.error} onRetry={rlist.reload} /></div>
            : !rlist.data ? <div className="p-4"><LoadingBlock rows={8} /></div>
            : !rlist.data.items.length ? <div className="p-4"><EmptyState title="No recorded answers match" /></div>
            : <ul className={clsx('max-h-[calc(100vh-380px)] min-h-[300px] divide-y divide-line/60 overflow-y-auto', rlist.loading && 'opacity-60')}>
                {rlist.data.items.map(w => (
                  <li key={w.window_id}><Link to={`/evidence/${w.window_id}${keep}`} className={clsx('block px-4 py-2.5 transition hover:bg-surface-2/60', windowId === w.window_id && 'bg-violet/[0.08]')}>
                    <div className="flex items-center gap-2"><span className="mono text-ink">{w.window_id}</span><span className="ml-auto"><VerdictBadge v={w.gold} /></span></div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-ink-3">{Object.entries(w.preds).map(([a, p]) => <span key={a} className="flex items-center gap-1"><ArmChip a={a} />{p ? <PredText p={p} gold={w.gold} /> : '—'}</span>)}</div>
                  </Link></li>))}
              </ul>)
            : list.error ? <div className="p-4"><ErrorState error={list.error} onRetry={list.reload} /></div>
            : !list.data ? <div className="p-4"><LoadingBlock rows={8} /></div>
            : !list.data.items.length ? <div className="p-4"><EmptyState title="No windows match these filters" /></div>
            : <ul className={clsx('max-h-[calc(100vh-330px)] min-h-[300px] divide-y divide-line/60 overflow-y-auto', list.loading && 'opacity-60')}>
                {list.data.items.map(w => (
                  <li key={w.window_id}><Link to={`/evidence/${w.window_id}${keep}`} className={clsx('block px-4 py-2.5 transition hover:bg-surface-2/60', windowId === w.window_id && 'bg-violet/[0.08]')}>
                    <div className="flex items-center gap-2"><span className="mono text-ink">{w.window_id}</span><span className="ml-auto"><VerdictBadge v={w.verdict} /></span></div>
                    <p className="mono mt-1 truncate !text-[11px] text-ink-3">{w.preview}</p>
                  </Link></li>))}
              </ul>}
          {cur.data && pages > 1 && <div className="flex items-center justify-between border-t border-line/70 px-4 py-2 text-xs text-ink-3">
            <button disabled={page <= 1} onClick={() => set('page', String(page - 1))} className="btn-ghost !px-2 !py-1"><ChevronLeft size={14} /></button>
            Page {page} of {pages}
            <button disabled={page >= pages} onClick={() => set('page', String(page + 1))} className="btn-ghost !px-2 !py-1"><ChevronRight size={14} /></button>
          </div>}
        </Card>

        <div className="min-w-0 space-y-6">
          {!windowId && <Card title="Select a window"><EmptyState title="Choose a window to inspect">Each window has 4-8 log lines with exactly one decisive line. Try filtering by label “Insufficient” to see how missing fields are handled.</EmptyState></Card>}
          {windowId && <Async state={detail} rows={10}>{d => <WindowView d={d} onNav={id => nav(`/evidence/${id}${keep}`)} items={(modelMode ? rlist.data?.items : list.data?.items) ?? []} />}</Async>}
        </div>
      </div>
    </>
  )
}

function WindowView({ d, items, onNav }: { d: WindowDetail; items: { window_id: string }[]; onNav: (id: string) => void }) {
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
      <ModelAnswers preds={d.model_predictions} split={d.split} />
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
      <Card title="Prompt as seen by every model arm" subtitle="Prompt v2, built by sentinel.schema.build_messages, identical for arms A and B"><Code>{d.prompt.map(m => `[${m.role}]\n${m.content}`).join('\n\n')}</Code></Card>
    </>
  )
}

const ArmChip = ({ a }: { a: string }) => <span className="grid h-4 w-4 place-items-center rounded text-[9px] font-bold text-bg" style={{ background: ARM_COLOR[a] ?? '#7c8aa8' }}>{a}</span>

function PredText({ p, gold }: { p: PredLabel; gold: Verdict }) {
  if (p === 'invalid') return <span className="text-ins">invalid</span>
  return <span className={p === gold ? 'text-ben' : 'text-mal'}>{verdictLabel(p)}</span>
}

function ModelAnswers({ preds, split }: { preds: ArmPrediction[]; split: string }) {
  if (!preds.length) return <Card title="Recorded model answers" provenance="pending">
    <p className="text-sm text-ink-3">No recorded model output for this window. Model answers exist only for the splits the evaluation harness ran on{split === 'train' ? '; training windows are never evaluated' : ''}.</p>
  </Card>
  return <Card title="Recorded model answers" subtitle={`Real outputs from the evaluation run on ${splitLabel(split)}, re-checked here against the log lines${split === 'dev' ? ' (dev split, not a test result)' : ''}`} provenance="real">
    <div className="grid gap-4 lg:grid-cols-2">
      {preds.map(p => <div key={p.arm} className="min-w-0 rounded-lg border border-line bg-surface-2/40 p-4">
        <div className="flex flex-wrap items-center gap-2"><ArmChip a={p.arm} /><span className="text-sm font-medium text-ink">{p.name}</span>
          <span className="ml-auto flex items-center gap-1 text-xs">{!p.valid_json ? <><AlertTriangle size={13} className="text-ins" /><span className="text-ins">Invalid output</span></>
            : p.correct ? <><CheckCircle2 size={13} className="text-ben" /><span className="text-ben">Correct</span></> : <><XCircle size={13} className="text-mal" /><span className="text-mal">Wrong</span></>}</span></div>
        {p.valid_json && p.output ? <div className="mt-3 space-y-3 text-sm">
          <div className="flex items-center gap-2"><span className="label">Verdict</span><VerdictBadge v={p.output.verdict as Verdict} /></div>
          <div><div className="label mb-1">Evidence cited</div>
            {p.output.evidence.length ? p.output.evidence.map((e, k) => <div key={k} className="mb-1.5 rounded-md border border-line bg-bg/50 p-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px]"><span className="mono text-ink">L{e.line}</span>
                {e.verified ? <span className="text-ben">quote verified verbatim</span> : <span className="text-mal">{e.in_range ? 'quote NOT found in that line' : 'line number out of range'}</span>}
                <span className={e.is_gold_line ? 'text-ink-3' : 'text-ins'}>{e.is_gold_line ? 'gold evidence line' : 'not a gold evidence line'}</span></div>
              <code className="mono mt-1 block whitespace-pre-wrap break-all text-xs text-ink-2">{e.quote}</code></div>)
              : <p className="text-xs text-ink-3">No evidence cited.</p>}</div>
          <div><div className="label mb-1">Rationale (model's words, not verified)</div><p className="text-ink-2">{p.output.rationale}</p></div>
          {p.output.missing_evidence && <div><div className="label mb-1">Missing evidence</div><p className="text-ink-2">{p.output.missing_evidence}</p></div>}
        </div> : <div className="mt-3 space-y-2 text-sm">
          <Notice kind="warn" title="Not a usable answer.">The output could not be parsed or broke the output contract, so it is scored as wrong. Shown unrepaired.</Notice>
          {p.errors.length > 0 && <ul className="list-disc pl-5 text-xs text-ink-3">{p.errors.map((e, k) => <li key={k}>{e}</li>)}</ul>}
        </div>}
        <details className="mt-3"><summary className="cursor-pointer text-xs text-violet">Raw model output</summary><Code className="mt-2 max-h-72 overflow-auto">{p.raw || '(empty)'}</Code></details>
      </div>)}
    </div>
  </Card>
}
