import { Activity, ArrowRight, Boxes, Database, FileSearch, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'
import { Link } from 'react-router-dom'
import { HBar, SERIES, Donut } from '../components/charts'
import { Async, Card, EmptyState, PageHeader, ProvenanceBadge, Stat, StatusPill, Table, Td, VerdictBadge, VERDICT_COLOR, LoadingBlock, ErrorState } from '../components/ui'
import { useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmt, pct, splitLabel, when } from '../lib/format'
import type { AnalysisRow, Evaluation, Experiment, Verdict } from '../lib/types'

interface OverviewData {
  dataset: { id: string; windows: number; lines: number; verdicts: Record<Verdict, number>; splits: { split: string; windows: number }[]; families: number; sources: number }
  threat_distribution: { category: string; windows: number }[]
  analyses: { counts: Partial<Record<Verdict, number>>; recent: AnalysisRow[] }
  evaluation: Evaluation
  models: { id: string; arm: string; name: string; status: string; macro_f1: Partial<Record<'test_id' | 'test_ood', number>> }[]
  experiments: Experiment[]
  history: { commit: string; date: string; message: string }[]
}

export default function Overview() {
  const auth = useAuth()
  const s = useApi<OverviewData>(`/overview?v=${auth.version}`)
  const caps = useApi<{ capabilities: { id: string; name: string; state: string }[] }>('/status')
  const d = s.data
  return (
    <>
      <PageHeader eyebrow="Security operations" title="Overview"
        desc={<>SentinelAI classifies a window of security log lines as <b className="text-mal">malicious</b>, <b className="text-ben">benign</b> or <b className="text-ins">insufficient evidence</b>, cites the exact lines behind each decision, and says what is missing when the logs cannot decide. Research prototype on synthetic data; not a production security product.</>}
        actions={<Link to="/analyze" className="btn-primary"><Activity size={15} />Analyze events</Link>} />
      {d?.evaluation.has_results && <div className="mb-6 rounded-md border border-line bg-surface-1 px-4 py-3 text-sm leading-relaxed text-ink-2">
        <span className="label mr-2 !text-ins">Key research finding</span>
        Fine-tuning substantially improved structured output and performance on familiar attack families without producing reliable generalisation to unfamiliar threats. A model that produces valid, evidence-formatted assessments is not necessarily one that can reliably identify malicious activity. This negative result is a central finding of the project. <Link to="/evaluation" className="text-violet">See the evidence</Link>
      </div>}
      {s.error && <ErrorState error={s.error} onRetry={s.reload} />}
      {!d && !s.error && <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="card p-4"><LoadingBlock rows={3} /></div>)}</div>}
      {d && <>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Security events (windows)" value={fmt(d.dataset.windows)} sub={`${fmt(d.dataset.lines)} log lines`} accent="violet" icon={<Database size={16} />} provenance="real" />
          <Stat label="Malicious" value={fmt(d.dataset.verdicts.malicious)} sub={`${pct(d.dataset.verdicts.malicious, d.dataset.windows)} of windows`} accent="mal" icon={<ShieldAlert size={16} />} provenance="real" />
          <Stat label="Benign" value={fmt(d.dataset.verdicts.benign)} sub={`${pct(d.dataset.verdicts.benign, d.dataset.windows)} of windows`} accent="ben" icon={<ShieldCheck size={16} />} provenance="real" />
          <Stat label="Insufficient evidence" value={fmt(d.dataset.verdicts.insufficient_evidence)} sub={`${pct(d.dataset.verdicts.insufficient_evidence, d.dataset.windows)} of windows`} accent="ins" icon={<ShieldQuestion size={16} />} provenance="real" />
        </div>
        <p className="mt-2 text-xs text-ink-3">Counts are gold labels of the frozen, synthetic SentinelAI evaluation corpus (all splits). Your own analyses are counted separately below.</p>

        <div className="mt-6 grid gap-6 xl:grid-cols-3">
          <Card title="Threat distribution" subtitle="Malicious + insufficient-evidence windows by ATT&CK tactic" provenance="real" className="xl:col-span-2">
            <HBar data={d.threat_distribution} x="windows" y="category" color={SERIES[0]} height={Math.max(200, d.threat_distribution.length * 34)} />
          </Card>
          <Card title="Label mix" subtitle="All frozen splits" provenance="real">
            <Donut data={(['malicious', 'insufficient_evidence', 'benign'] as Verdict[]).map(v => ({ name: v === 'insufficient_evidence' ? 'Insufficient' : v[0].toUpperCase() + v.slice(1), value: d.dataset.verdicts[v], color: VERDICT_COLOR[v] }))}
              center={<><div className="text-xl font-semibold tabular-nums">{fmt(d.dataset.windows)}</div><div className="text-[11px] text-ink-3">windows</div></>} />
          </Card>
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-3">
          <Card title="Recent security activity" subtitle={auth.session ? "Your analyses (Supabase account)" : "Your analyses (local database)"} provenance="demo" className="xl:col-span-2" pad={false}
            actions={<Link to="/analyze" className="text-xs text-violet hover:underline">New analysis</Link>}>
            {d.analyses.recent.length === 0
              ? <div className="p-5"><EmptyState title="No analyses yet" icon={<FileSearch size={20} />}>Paste logs or upload a file on <Link className="text-violet" to="/analyze">Event Analysis</Link>. Results come from the demo analyzer and are labelled as such.</EmptyState></div>
              : <Table head={['When', 'Input', 'Lines', 'Verdict', 'Analyzer']}>
                  {d.analyses.recent.map(a => (
                    <tr key={a.id} className="hover:bg-surface-2/50">
                      <Td className="whitespace-nowrap">{when(a.created_at)}</Td>
                      <Td><Link to={`/analyze?id=${a.id}`} className="text-ink hover:text-violet">{a.filename ?? (a.input_kind === 'paste' ? 'Pasted logs' : a.input_kind)}</Link></Td>
                      <Td className="tabular-nums">{a.n_lines}</Td>
                      <Td><VerdictBadge v={a.verdict} /></Td>
                      <Td><span className="text-xs text-violet">{a.analyzer}</span></Td>
                    </tr>))}
                </Table>}
          </Card>
          <Card title="Model performance" subtitle="Macro-F1 on held-out tests" provenance={d.evaluation.has_results ? 'real' : 'pending'}>
            <ul className="space-y-3">
              {d.models.map(m => (
                <li key={m.id} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface-3 text-xs font-semibold text-ink-2">{m.arm}</span>
                  <div className="min-w-0 flex-1"><div className="text-sm leading-snug text-ink">{m.name}</div><div className="text-xs text-ink-3">Macro-F1: known {m.macro_f1.test_id != null ? m.macro_f1.test_id.toFixed(3) : '—'} · unseen {m.macro_f1.test_ood != null ? m.macro_f1.test_ood.toFixed(3) : '—'}</div></div>
                  <StatusPill status={m.status} />
                </li>))}
            </ul>
            {(() => { const u = d.evaluation.by_family?.test_ood?.summary?.B; return u && u.unseen_malicious_n > 0 && u.unseen_malicious_detected / u.unseen_malicious_n < 0.5
              ? <p className="mt-4 rounded-md border border-ins/35 bg-ins/[0.06] px-3 py-2 text-xs leading-relaxed text-ink-2"><b className="text-ink">Key finding:</b> fine-tuning fixed the output format and familiar attack families, but the fine-tuned model detected only {u.unseen_malicious_detected} of {u.unseen_malicious_n} attacks from families it never saw in training (unseen sources).</p> : null })()}
            <p className="mt-3 text-xs leading-relaxed text-ink-3">{d.evaluation.has_results ? 'Measured on the frozen test sets and re-scored by this app.' : 'No scores are shown until an evaluation run writes results.'} <Link to="/evaluation" className="text-violet">Evaluation</Link></p>
          </Card>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Dataset statistics" provenance="real" actions={<Link to="/datasets" className="text-xs text-violet hover:underline">Manage</Link>}>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {d.dataset.splits.map(sp => (
                <div key={sp.split} className="rounded-lg border border-line bg-surface-2/60 p-3">
                  <div className="label !text-[10px]">{splitLabel(sp.split)}</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums">{fmt(sp.windows)}</div>
                </div>))}
            </div>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-3">
              <span><span className="text-ink">{d.dataset.families}</span> attack templates</span>
              <span><span className="text-ink">{d.dataset.sources}</span> log source types</span>
              <span>Source: Astraea Unified Threat (synthetic)</span>
            </div>
          </Card>
          <Card title="Recent experiment status" pad={false} actions={<Link to="/experiments" className="text-xs text-violet hover:underline">All</Link>}>
            <ul className="divide-y divide-line/60">
              {[...d.experiments].reverse().map(e => (
                <li key={e.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                  <span className="mono text-ink-3">{e.id}</span><span className="min-w-0 flex-1 truncate text-ink">{e.name}</span><StatusPill status={e.status} />
                </li>))}
            </ul>
          </Card>
        </div>

        <Card className="mt-6" title="What is live, demo or pending" subtitle="Every panel carries one of these badges">
          <Async state={caps}>
            {st => <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{st.capabilities.map(c => (
              <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-sm">
                <span className="text-ink-2">{c.name}</span>
                {c.state === 'implemented' ? <ProvenanceBadge kind="real" /> : c.state === 'demo' ? <ProvenanceBadge kind="demo" /> : <ProvenanceBadge kind="pending" />}
              </div>))}</div>}
          </Async>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/models" className="btn-ghost text-xs"><Boxes size={13} />Model laboratory<ArrowRight size={12} /></Link>
            <Link to="/datasets" className="btn-ghost text-xs"><Database size={13} />Where the data lives<ArrowRight size={12} /></Link>
          </div>
        </Card>
      </>}
    </>
  )
}
