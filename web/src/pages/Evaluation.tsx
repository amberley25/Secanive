import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ARM_COLOR, Confusion, GroupedBar } from '../components/charts'
import { SampleFrame } from '../components/SampleFrame'
import { Async, Card, EmptyState, Notice, PageHeader, ProvenanceBadge, Segmented, Table, Td } from '../components/ui'
import { DATASET, useApi } from '../lib/api'
import { f3, splitLabel, verdictLabel } from '../lib/format'
import { SAMPLE_CONFUSION, SAMPLE_ID_OOD, SAMPLE_METRICS } from '../lib/sample'
import { VERDICTS, type ArmResult, type Evaluation as Ev, type FamilyBreakdown, type Split, type Summary } from '../lib/types'

const SAMPLE_ARMS = [{ key: 'A', name: 'A · Base', color: ARM_COLOR.A }, { key: 'B', name: 'B · Fine-tuned', color: ARM_COLOR.B }]
const pctv = (x: number | null | undefined) => (x == null ? '—' : `${(100 * x).toFixed(1)}%`)
const CHART_METRICS: [keyof Summary, string][] = [['macro_f1', 'Macro-F1'], ['evidence_accuracy', 'Evidence acc.'], ['valid_json_rate', 'Valid JSON'], ['insufficient_recall', 'Insufficient recall']]
// lower is better for these
const LOWER_BETTER = new Set(['confident_wrong_on_insufficient', 'invalid_output_rate'])

export default function Evaluation() {
  const ev = useApi<Ev>('/evaluation')
  return (
    <>
      <PageHeader eyebrow="Data & Models" title="Evaluation & Benchmarking"
        desc="Arm A (base Qwen3.5-2B) against arm B (the same model fine-tuned with LoRA) on the frozen test sets: classification, evidence citation, output validity and the insufficient-evidence class, in known and unseen log sources." />
      <Async state={ev} rows={8}>{e => e.has_results ? <Measured e={e} /> : <Pending e={e} />}</Async>
      <Baselines />
      <Card className="mt-6" title="How scoring works">
        <ul className="space-y-2.5 text-sm text-ink-2">
          <li><b className="text-ink">Same prompt, schema and greedy decoding for both arms</b> (prompt v2, sentinel.schema).</li>
          <li><b className="text-ink">Re-scored here from the raw generations.</b> The app parses every recorded answer again against the frozen window; the notebook's own summary is kept only for reference.</li>
          <li><b className="text-ink">Invalid output counts as wrong</b> and stays in the denominator, shown as its own "invalid" column.</li>
          <li><b className="text-ink">Evidence accuracy</b> requires exactly the gold line numbers; quotes are checked verbatim separately.</li>
          <li><b className="text-ink">Insufficient evidence</b> is its own class; calling it malicious or benign is a confident wrong call.</li>
          <li><b className="text-ink">95% intervals</b> by bootstrap over test windows; A vs B by paired bootstrap on the same windows.</li>
          <li><b className="text-ink">Dev is never shown as a test result.</b></li>
        </ul>
      </Card>
    </>
  )
}

function Pending({ e }: { e: Ev }) {
  const [preview, setPreview] = useState(false)
  return <>
    <Notice kind="pending" title="No test-set scores yet.">{e.note} {e.has_dev_only && 'Development-split results exist but are not test results, so they are not shown as scores here.'}</Notice>
    <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
      {e.metrics.map(m => (
        <div key={m.id} className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-1"><span className="label">{m.name}</span><ProvenanceBadge kind="pending" /></div>
          <div className="mt-2 text-[26px] font-semibold text-ink-3">—</div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-3">{m.desc}</p>
        </div>))}
    </div>
    <label className="mt-6 inline-flex cursor-pointer items-center gap-2 text-xs text-ink-2"><input type="checkbox" checked={preview} onChange={x => setPreview(x.target.checked)} className="accent-[#d4a72c]" />Preview layouts with sample data</label>
    <div className="mt-3 grid gap-6 xl:grid-cols-2">
      <Card title="Metric comparison by arm" provenance={preview ? 'sample' : 'pending'}>
        {preview ? <SampleFrame><GroupedBar data={SAMPLE_METRICS} x="metric" series={SAMPLE_ARMS} domain={[0, 1]} /></SampleFrame>
          : <EmptyState title="Waiting for evaluation runs">Macro-F1, evidence accuracy, valid JSON and insufficient-evidence recall for arms A and B.</EmptyState>}
      </Card>
      <Card title="Known vs unseen log sources" provenance={preview ? 'sample' : 'pending'}>
        {preview ? <SampleFrame><GroupedBar data={SAMPLE_ID_OOD} x="split" series={SAMPLE_ARMS} domain={[0, 1]} /></SampleFrame>
          : <EmptyState title="Waiting for evaluation runs">How much each arm drops on log sources never seen in training (EDR, Kubernetes).</EmptyState>}
      </Card>
      <Card title="Confusion matrix" subtitle="Rows gold, columns predicted" provenance={preview ? 'sample' : 'pending'}>
        {preview ? <SampleFrame><Confusion labels={SAMPLE_CONFUSION.labels} matrix={SAMPLE_CONFUSION.matrix} sample /></SampleFrame>
          : <EmptyState title="Waiting for evaluation runs">Highlights malicious called benign, and insufficient evidence called malicious.</EmptyState>}
      </Card>
    </div>
  </>
}

function Measured({ e }: { e: Ev }) {
  const tests = (['test_id', 'test_ood'] as Split[]).filter(s => e.results.some(r => r.split === s))
  const [split, setSplit] = useState<Split>(tests[0])
  const rows = e.results.filter(r => r.split === split && r.metrics)
  const cmp = e.comparisons[split]
  const incomplete = e.results.filter(r => !r.coverage.complete)
  const idood = ['A', 'B'].some(a => tests.every(s => e.results.some(r => r.arm === a && r.split === s)))
  return <>
    <Notice kind="info" title="Measured results.">Scores below are recomputed by this app from the recorded raw model outputs in <span className="mono">results/</span>. Browse individual answers in the <Link to="/evidence" className="text-violet">Evidence Explorer</Link>.</Notice>
    {(['A', 'B'] as const).filter(a => !e.results.some(r => r.arm === a && r.split !== 'dev')).map(a => <div key={a} className="mt-3"><Notice kind="pending" title={`Arm ${a} has no test-set results yet.`}>{a === 'B' ? 'The fine-tuned model is still training or being evaluated. Its scores and the A vs B comparison appear here when its raw outputs are committed.' : 'Base-model results appear here when its raw outputs are committed.'}</Notice></div>)}
    <GeneralisationCaveat e={e} />
    {incomplete.length > 0 && <div className="mt-3"><Notice kind="warn" title="Incomplete prediction files.">{incomplete.map(r => `${r.arm}/${r.split}: ${r.coverage.predicted} of ${r.coverage.split_size} windows`).join('; ')}. These are not compared.</Notice></div>}

    <div className="mt-6 flex flex-wrap items-center gap-3">
      <span className="label">Test set</span>
      <Segmented value={split} onChange={setSplit} options={tests.map(s => ({ value: s, label: splitLabel(s) }))} />
      <span className="text-xs text-ink-3">{rows[0]?.metrics?.n ?? 0} windows</span>
    </div>

    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {e.metrics.map(m => (
        <div key={m.id} className="card p-4">
          <div className="flex items-center justify-between gap-1"><span className="label">{m.name}</span><ProvenanceBadge kind="real" /></div>
          <div className="mt-3 space-y-1.5">
            {rows.map(r => {
              const v = r.metrics![m.id as keyof Summary] as number | null
              const ci = r.ci95[m.id]
              return <div key={r.arm} className="flex items-baseline gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded text-[10px] font-bold text-bg" style={{ background: ARM_COLOR[r.arm] }}>{r.arm}</span>
                <span className="text-xl font-semibold tabular-nums text-ink">{pctv(v)}</span>
                {ci && <span className="text-[11px] tabular-nums text-ink-3">95% CI {pctv(ci[0])}–{pctv(ci[1])}</span>}
              </div>
            })}
          </div>
          {cmp?.metrics[m.id] && <Delta id={m.id} d={cmp.metrics[m.id]} />}
          <p className="mt-2 text-[11px] leading-relaxed text-ink-3">{m.desc}</p>
        </div>))}
    </div>

    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      <Card title="Metric comparison by arm" subtitle={splitLabel(split)} provenance="real">
        <GroupedBar domain={[0, 1]} x="metric"
          data={CHART_METRICS.map(([k, label]) => ({ metric: label, ...Object.fromEntries(rows.map(r => [r.arm, r.metrics![k] as number])) }))}
          series={rows.map(r => ({ key: r.arm, name: `${r.arm} · ${r.arm === 'A' ? 'Base' : 'Fine-tuned'}`, color: ARM_COLOR[r.arm] }))} />
      </Card>
      <Card title="Known vs unseen log sources" subtitle="Macro-F1: test · known sources vs test · unseen sources (EDR, Kubernetes)" provenance={idood ? 'real' : 'pending'}>
        {idood ? <GroupedBar domain={[0, 1]} x="split"
          data={tests.map(s => ({ split: splitLabel(s), ...Object.fromEntries(e.results.filter(r => r.split === s && r.metrics).map(r => [r.arm, r.metrics!.macro_f1])) }))}
          series={['A', 'B'].filter(a => e.results.some(r => r.arm === a)).map(a => ({ key: a, name: a === 'A' ? 'A · Base' : 'B · Fine-tuned', color: ARM_COLOR[a] }))} />
          : <EmptyState title="Needs both test sets">Appears when both test sets have results.</EmptyState>}
      </Card>
    </div>

    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      {rows.map(r => <ConfusionCard key={r.arm} r={r} />)}
    </div>

    {e.by_family?.[split] && <FamilyCard b={e.by_family[split]!} />}

    <Card className="mt-6" title="Per-class scores" subtitle={splitLabel(split)} provenance="real" pad={false}>
      <Table head={['Arm', 'Class', 'Support', 'Precision', 'Recall', 'F1']}>
        {rows.flatMap(r => VERDICTS.map(v => {
          const c = r.metrics!.per_class[v]
          return <tr key={r.arm + v}><Td className="text-ink">{r.arm}</Td><Td>{verdictLabel(v)}</Td><Td className="tabular-nums">{c.support}</Td>
            <Td className="tabular-nums">{f3(c.precision)}</Td><Td className="tabular-nums">{f3(c.recall)}</Td><Td className="tabular-nums text-ink">{f3(c.f1)}</Td></tr>
        }))}
      </Table>
    </Card>

    {cmp && <Card className="mt-6" title="Paired comparison: B minus A" subtitle={`Same ${cmp.n} windows resampled together, 2,000 bootstrap draws`} provenance="real" pad={false}>
      <Table head={['Metric', 'B − A', '95% CI', 'P(Δ ≤ 0)', 'Reading']}>
        {Object.entries(cmp.metrics).map(([k, d]) => {
          const name = e.metrics.find(m => m.id === k)?.name ?? k
          const lower = LOWER_BETTER.has(k)
          const sig = d.ci95[0] > 0 || d.ci95[1] < 0
          const better = lower ? d.delta < 0 : d.delta > 0
          return <tr key={k}><Td className="text-ink">{name}</Td><Td className="tabular-nums text-ink">{d.delta >= 0 ? '+' : ''}{(100 * d.delta).toFixed(1)} pts</Td>
            <Td className="tabular-nums">{(100 * d.ci95[0]).toFixed(1)} to {(100 * d.ci95[1]).toFixed(1)}</Td><Td className="tabular-nums">{d.p_le_0.toFixed(3)}</Td>
            <Td>{sig ? (better ? 'B better (CI excludes 0)' : 'B worse (CI excludes 0)') : 'No clear difference (CI includes 0)'}</Td></tr>
        })}
      </Table>
    </Card>}

    <Card className="mt-6" title="Result files" subtitle="Where every number on this page comes from" pad={false}>
      <Table head={['Arm', 'Split', 'File', 'Windows', 'Invalid outputs', 'Notebook summary macro-F1']}>
        {e.results.map(r => <tr key={r.arm + r.split}><Td className="text-ink">{r.arm}</Td><Td>{splitLabel(r.split)}{r.split === 'dev' && <span className="ml-1 text-[10px] text-ins">(dev, not a test)</span>}</Td>
          <Td mono>{r.path}</Td><Td className="tabular-nums">{r.coverage.predicted}/{r.coverage.split_size}</Td><Td className="tabular-nums">{r.derived.invalid_count}</Td>
          <Td className="tabular-nums">{f3(r.harness_metrics?.macro_f1 as number | undefined)}</Td></tr>)}
      </Table>
    </Card>
  </>
}

const frac = (k: number, n: number) => (n ? `${k}/${n} (${Math.round((100 * k) / n)}%)` : '—')

function GeneralisationCaveat({ e }: { e: Ev }) {
  // Data-driven: shown whenever an arm detects under half of the malicious windows from attack families absent in training.
  const lines = (['test_id', 'test_ood'] as Split[]).flatMap(sp => {
    const b = e.by_family?.[sp]
    if (!b) return []
    return Object.entries(b.summary).filter(([, v]) => v.unseen_malicious_n > 0 && v.unseen_malicious_detected / v.unseen_malicious_n < 0.5)
      .map(([a, v]) => `Arm ${a}, ${splitLabel(sp)}: ${frac(v.unseen_malicious_detected, v.unseen_malicious_n)} of malicious windows from attack families absent in training detected` +
        (v.seen_malicious_n ? `, vs ${frac(v.seen_malicious_detected, v.seen_malicious_n)} for families seen in training` : ''))
  })
  if (!lines.length) return null
  return <div className="mt-3"><Notice kind="warn" title="Key finding: valid, evidence-formatted output is not the same as detecting new attacks.">
    <ul className="mt-1 list-disc space-y-0.5 pl-5">{lines.map(l => <li key={l}>{l}.</li>)}</ul>
    <p className="mt-1.5">Fine-tuning improved output compliance and familiar attack families, but not generalisation to unfamiliar threats. On new families the macro-F1 gain comes from valid output and benign answers, not from detecting attacks. This negative result is a central finding, not a footnote: see the per-family table below and <span className="mono">docs/results.md</span>.</p>
  </Notice></div>
}

function FamilyCard({ b }: { b: FamilyBreakdown }) {
  return <Card className="mt-6" title="Detection by attack family" subtitle={`${splitLabel(b.split)} · malicious windows called malicious, per arm; families absent from training are marked`} provenance="real" pad={false}>
    <Table head={['Attack family', 'In training?', ...b.arms.flatMap(a => [`${a}: malicious detected`, `${a}: insufficient found`])]}>
      {b.families.filter(f => Object.values(f.arms).some(c => c.malicious.n || c.insufficient_evidence.n)).map(f => <tr key={f.family} className={f.in_train ? '' : 'bg-ins/[0.04]'}>
        <Td className="text-ink">{f.title} <span className="mono text-[10px] text-ink-3">{f.family}</span></Td>
        <Td>{f.in_train ? 'yes' : <span className="font-medium text-ins">no (new family)</span>}</Td>
        {b.arms.flatMap(a => { const c = f.arms[a]; return [
          <Td key={a + 'm'} className={`tabular-nums ${c && c.malicious.n && c.malicious.correct / c.malicious.n < 0.5 ? 'text-mal' : ''}`}>{c ? frac(c.malicious.correct, c.malicious.n) : '—'}</Td>,
          <Td key={a + 'i'} className="tabular-nums">{c ? frac(c.insufficient_evidence.correct, c.insufficient_evidence.n) : '—'}</Td>] })}
      </tr>)}
    </Table>
  </Card>
}

function Delta({ id, d }: { id: string; d: { delta: number; ci95: [number, number] } }) {
  const lower = LOWER_BETTER.has(id)
  const sig = d.ci95[0] > 0 || d.ci95[1] < 0
  const good = lower ? d.delta < 0 : d.delta > 0
  const cls = !sig ? 'text-ink-3' : good ? 'text-ben' : 'text-mal'
  return <div className={`mt-2 text-xs tabular-nums ${cls}`}>B − A: {d.delta >= 0 ? '+' : ''}{(100 * d.delta).toFixed(1)} pts {sig ? '' : '(CI includes 0)'}</div>
}

function ConfusionCard({ r }: { r: ArmResult }) {
  const m = r.metrics!
  const cols = [...VERDICTS, 'invalid'] as const
  return <Card title={`Confusion matrix · arm ${r.arm}`} subtitle="Rows gold, columns predicted; invalid = unparseable or contract broken" provenance="real">
    <Confusion labels={VERDICTS.map(v => verdictLabel(v))} cols={cols.map(c => c === 'invalid' ? 'Invalid' : verdictLabel(c))}
      matrix={VERDICTS.map(g => cols.map(p => m.confusion[g]?.[p] ?? 0))} />
    <p className="mt-3 text-xs text-ink-3">Confident wrong calls on insufficient evidence: <b className="text-ink">{r.derived.confident_wrong_on_insufficient}</b> of {r.derived.insufficient_n}. Invalid outputs: <b className="text-ink">{r.derived.invalid_count}</b>.</p>
  </Card>
}

function Baselines() {
  const audit = useApi<{ rules: ({ rule: string } & Record<string, number>)[]; threshold: number }>(`/datasets/${DATASET}/audit`)
  return <Card className="mt-6" title="Reference floor: shortcut baselines" subtitle="Real macro-F1 of rule probes on the frozen test sets. A model must clearly beat these." provenance="real" pad={false}>
    <Async state={audit}>{a => <Table head={['Baseline', 'Dev', 'Test · known', 'Test · unseen']}>
      <tr><Td className="text-ink">Constant predictor (any one class)</Td><Td>≈ 0.19</Td><Td>≈ 0.19</Td><Td>≈ 0.19</Td></tr>
      {a.rules.map(r => <tr key={r.rule}><Td mono className="text-ink">{r.rule}</Td><Td className="tabular-nums">{f3(r.dev)}</Td><Td className="tabular-nums">{f3(r.test_id)}</Td><Td className="tabular-nums">{f3(r.test_ood)}</Td></tr>)}
    </Table>}</Async>
  </Card>
}
