import { useState } from 'react'
import { ARM_COLOR, Confusion, GroupedBar } from '../components/charts'
import { SampleFrame } from '../components/SampleFrame'
import { Async, Card, EmptyState, Notice, PageHeader, ProvenanceBadge, Table, Td } from '../components/ui'
import { DATASET, useApi } from '../lib/api'
import { f3 } from '../lib/format'
import { SAMPLE_CONFUSION, SAMPLE_ID_OOD, SAMPLE_METRICS } from '../lib/sample'
import type { Evaluation as Ev } from '../lib/types'

const ARMS = [{ key: 'A', name: 'A · Base', color: ARM_COLOR.A }, { key: 'B', name: 'B · Standard SFT', color: ARM_COLOR.B }, { key: 'C', name: 'C · Adaption SFT', color: ARM_COLOR.C }]

export default function Evaluation() {
  const ev = useApi<Ev>('/evaluation')
  const audit = useApi<{ rules: ({ rule: string } & Record<string, number>)[]; threshold: number }>(`/datasets/${DATASET}/audit`)
  const [preview, setPreview] = useState(false)
  return (
    <>
      <PageHeader eyebrow="Data & Models" title="Evaluation & Benchmarking"
        desc="How each arm is scored on the frozen test sets: classification, evidence citation, output validity and the insufficient-evidence class, in known and unseen log sources."
        actions={<label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-2"><input type="checkbox" checked={preview} onChange={e => setPreview(e.target.checked)} className="accent-[#e3a33b]" />Preview layouts with sample data</label>} />
      <Async state={ev}>{e => e.has_results ? <Notice kind="info">Showing measured results from results/.</Notice> : <Notice kind="pending" title="No scores yet.">{e.note}</Notice>}</Async>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Async state={ev}>{e => <>{e.metrics.map(m => (
          <div key={m.id} className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-1"><span className="label">{m.name}</span><ProvenanceBadge kind="pending" /></div>
            <div className="mt-2 text-[26px] font-semibold text-ink-3">—</div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-3">{m.desc}</p>
          </div>))}</>}</Async>
      </div>

      <Card className="mt-6" title="Reference floor: shortcut baselines" subtitle="Real macro-F1 of rule probes on the frozen test sets. A model must clearly beat these." provenance="real" pad={false}>
        <Async state={audit}>{a => <Table head={['Baseline', 'Dev', 'Test · known', 'Test · unseen']}>
          <tr><Td className="text-ink">Constant predictor (any one class)</Td><Td>≈ 0.19</Td><Td>≈ 0.19</Td><Td>≈ 0.19</Td></tr>
          {a.rules.map(r => <tr key={r.rule}><Td mono className="text-ink">{r.rule}</Td><Td className="tabular-nums">{f3(r.dev)}</Td><Td className="tabular-nums">{f3(r.test_id)}</Td><Td className="tabular-nums">{f3(r.test_ood)}</Td></tr>)}
        </Table>}</Async>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Metric comparison by arm" provenance={preview ? 'sample' : 'pending'}>
          {preview ? <SampleFrame><GroupedBar data={SAMPLE_METRICS} x="metric" series={ARMS} domain={[0, 1]} /></SampleFrame>
            : <EmptyState title="Waiting for evaluation runs">Macro-F1, evidence accuracy, valid JSON and insufficient-evidence F1 for arms A, B and C appear here.</EmptyState>}
        </Card>
        <Card title="In-domain vs out-of-domain" subtitle="Macro-F1 on known-source vs unseen-source tests" provenance={preview ? 'sample' : 'pending'}>
          {preview ? <SampleFrame><GroupedBar data={SAMPLE_ID_OOD} x="split" series={ARMS} domain={[0, 1]} /></SampleFrame>
            : <EmptyState title="Waiting for evaluation runs">Shows how much each arm drops when the log source was never seen in training (EDR, Kubernetes).</EmptyState>}
        </Card>
        <Card title="Confusion matrix" subtitle="Rows gold, columns predicted" provenance={preview ? 'sample' : 'pending'}>
          {preview ? <SampleFrame><Confusion labels={SAMPLE_CONFUSION.labels} matrix={SAMPLE_CONFUSION.matrix} sample /></SampleFrame>
            : <EmptyState title="Waiting for evaluation runs">Highlights the costly confusions: malicious called benign, and insufficient evidence called malicious.</EmptyState>}
        </Card>
        <Card title="How scoring works">
          <ul className="space-y-2.5 text-sm text-ink-2">
            <li><b className="text-ink">Same prompt for every arm</b> (sentinel.schema), greedy decoding.</li>
            <li><b className="text-ink">Unparseable output counts as wrong</b>, never skipped (sentinel.eval.parse).</li>
            <li><b className="text-ink">Evidence accuracy</b> requires the right line numbers and verbatim quotes.</li>
            <li><b className="text-ink">Insufficient evidence</b> is scored as its own class; calling it malicious is an error.</li>
            <li><b className="text-ink">Confidence intervals</b> by bootstrap over test windows (one seed per arm).</li>
          </ul>
        </Card>
      </div>
    </>
  )
}
