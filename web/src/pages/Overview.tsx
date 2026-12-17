import { Activity, ArrowRight, Boxes, Database, FileSearch, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ARM_COLOR, GroupedBar, HBar, SERIES, Donut } from '../components/charts'
import { Async, Card, EmptyState, PageHeader, ProvenanceBadge, StatusPill, Table, Td, VerdictBadge, VERDICT_COLOR, LoadingBlock, ErrorState } from '../components/ui'
import { useApi } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmt, splitLabel, when } from '../lib/format'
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

const pc = (x: number | null | undefined) => (x == null ? null : Math.round(1000 * x) / 10)
function HowToRead({ children }: { children: ReactNode }) {
  return <p className="mt-3 flex gap-1.5 border-t border-line pt-2.5 text-xs leading-relaxed text-ink-3"><Info size={13} className="mt-[2px] shrink-0 text-ink-3" /><span><b className="font-medium text-ink-2">How to read: </b>{children}</span></p>
}
const ARMS = [{ key: 'A', name: 'A · Base model', color: ARM_COLOR.A }, { key: 'B', name: 'B · Fine-tuned', color: ARM_COLOR.B }]

function ResultsCharts({ e }: { e: Evaluation }) {
  const m = (arm: string, split: string) => e.results.find(r => r.arm === arm && r.split === split)?.metrics
  const metrics = ([['macro_f1', 'Macro F1'], ['evidence_accuracy', 'Evidence'], ['valid_json_rate', 'Valid JSON'], ['insufficient_recall', 'Gaps flagged']] as const)
    .map(([k, label]) => ({ metric: label, A: pc(m('A', 'test_id')?.[k]), B: pc(m('B', 'test_id')?.[k]) }))
  const sources = (['test_id', 'test_ood'] as const).map(sp => ({ split: sp === 'test_id' ? 'Known log sources' : 'Unseen log sources', A: pc(m('A', sp)?.macro_f1), B: pc(m('B', sp)?.macro_f1) }))
  const fam = (sp: 'test_id' | 'test_ood', arm: string, seen: boolean) => {
    const v = e.by_family?.[sp]?.summary?.[arm]; if (!v) return null
    const n = seen ? v.seen_malicious_n : v.unseen_malicious_n, k = seen ? v.seen_malicious_detected : v.unseen_malicious_detected
    return n ? Math.round(1000 * k / n) / 10 : null
  }
  const families = [
    { group: 'Trained families', A: fam('test_id', 'A', true), B: fam('test_id', 'B', true) },
    { group: 'New families', A: fam('test_id', 'A', false), B: fam('test_id', 'B', false) },
    { group: 'New families + sources', A: fam('test_ood', 'A', false), B: fam('test_ood', 'B', false) },
  ]
  const u = e.by_family?.test_ood?.summary?.B, k = e.by_family?.test_id?.summary?.B
  return <>
    <div className="grid gap-6 xl:grid-cols-3">
      <Card title="Base vs fine-tuned" subtitle="Test · known sources, % (higher is better)" provenance="real">
        <GroupedBar data={metrics} x="metric" series={ARMS} domain={[0, 100]} unit="%" height={270} wrap />
        <HowToRead>Grey is the untouched base model (A), blue is the same model after fine-tuning (B). Evidence = cited the right lines; Valid JSON = answer in the required format; Gaps flagged = correctly said "insufficient evidence". Fine-tuning lifts every score.</HowToRead>
      </Card>
      <Card title="Known vs unseen log sources" subtitle="Macro-F1, % (higher is better)" provenance="real">
        <GroupedBar data={sources} x="split" series={ARMS} domain={[0, 100]} unit="%" height={270} wrap />
        <HowToRead>Macro-F1 averages how well each verdict is caught. On log sources the model never trained on (EDR, Kubernetes) the fine-tuned score drops sharply.</HowToRead>
      </Card>
      <Card title="Attacks detected" subtitle="% of malicious windows called malicious" provenance="real">
        <GroupedBar data={families} x="group" series={ARMS} domain={[0, 100]} unit="%" height={270} wrap />
        <HowToRead>The key finding. The fine-tuned model catches attack families it was trained on, but almost none it never saw ({k && <>{k.unseen_malicious_detected} of {k.unseen_malicious_n} on known sources</>}{u && <>; {u.unseen_malicious_detected} of {u.unseen_malicious_n} when the log sources are new too</>}).</HowToRead>
      </Card>
    </div>
    <div className="mt-4 rounded-md border border-ins/35 bg-ins/[0.06] px-4 py-3 text-sm leading-relaxed text-ink-2">
      <span className="label mr-2 !text-ins">Key research finding</span>
      Fine-tuning substantially improved structured output and performance on familiar attack families without producing reliable generalisation to unfamiliar threats. A model that produces valid, evidence-formatted assessments is not necessarily one that can reliably identify malicious activity. This negative result is a central finding of the project. <Link to="/evaluation" className="text-violet">See the evidence</Link>
    </div>
  </>
}

export default function Overview() {
  const auth = useAuth()
  const s = useApi<OverviewData>(`/overview?v=${auth.version}`)
  const caps = useApi<{ capabilities: { id: string; name: string; state: string }[] }>('/status')
  const d = s.data
  return (
    <>
      <PageHeader eyebrow="Security operations" title="Overview"
        desc={<>Labels a window of log lines <b className="text-mal">malicious</b>, <b className="text-ben">benign</b> or <b className="text-ins">insufficient evidence</b> and cites the lines behind it. Research prototype on synthetic data.</>}
        actions={<Link to="/analyze" className="btn-primary"><Activity size={15} />Analyze events</Link>} />
      {s.error && <ErrorState error={s.error} onRetry={s.reload} />}
      {!d && !s.error && <div className="grid gap-6 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="card p-4"><LoadingBlock rows={6} /></div>)}</div>}
      {d && <>
        {d.evaluation.has_results ? <ResultsCharts e={d.evaluation} />
          : <Card title="Model results" provenance="pending"><EmptyState title="No evaluation results yet">Charts appear here once an evaluation run writes results.</EmptyState></Card>}

        <div className="mt-6 grid gap-6 xl:grid-cols-3">
          <Card title="Threat distribution" subtitle="Malicious + insufficient-evidence windows by ATT&CK tactic" provenance="real" className="xl:col-span-2">
            <HBar data={d.threat_distribution} x="windows" y="category" color={SERIES[0]} height={Math.max(200, d.threat_distribution.length * 30)} />
            <HowToRead>Each bar counts dataset windows whose attack (or suspected attack) belongs to that MITRE ATT&CK tactic. Longer bar = more examples of that behaviour in the data.</HowToRead>
          </Card>
          <Card title="Label mix" subtitle={`${fmt(d.dataset.windows)} windows · ${fmt(d.dataset.lines)} log lines`} provenance="real">
            <Donut data={(['malicious', 'insufficient_evidence', 'benign'] as Verdict[]).map(v => ({ name: v === 'insufficient_evidence' ? 'Insufficient' : v[0].toUpperCase() + v.slice(1), value: d.dataset.verdicts[v], color: VERDICT_COLOR[v] }))}
              center={<><div className="text-xl font-semibold tabular-nums">{fmt(d.dataset.windows)}</div><div className="text-[11px] text-ink-3">windows</div></>} />
            <HowToRead>Gold labels of the frozen, synthetic evaluation corpus (all splits). A <i>window</i> is a short run of log lines judged together.</HowToRead>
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
