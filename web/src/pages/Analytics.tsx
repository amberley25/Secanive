import { useState } from 'react'
import { ARM_COLOR, GroupedBar, HBar, SERIES, StackedBar, Trend } from '../components/charts'
import { SampleFrame } from '../components/SampleFrame'
import { Async, Card, PageHeader, Segmented, Table, Td, VERDICT_COLOR } from '../components/ui'
import { DATASET, useApi } from '../lib/api'
import { fmt, splitLabel } from '../lib/format'
import { SAMPLE_ERRORS, SAMPLE_METRICS, SAMPLE_TREND } from '../lib/sample'
import type { Distributions } from '../lib/types'

const VSER = [{ key: 'malicious', name: 'Malicious', color: VERDICT_COLOR.malicious }, { key: 'insufficient_evidence', name: 'Insufficient', color: VERDICT_COLOR.insufficient_evidence }, { key: 'benign', name: 'Benign', color: VERDICT_COLOR.benign }]

export default function Analytics() {
  const [split, setSplit] = useState('all')
  const [table, setTable] = useState(false)
  const d = useApi<Distributions>(`/datasets/${DATASET}/distributions${split === 'all' ? '' : `?split=${split}`}`)
  return (
    <>
      <PageHeader eyebrow="Data & Models" title="Analytics"
        desc="Interactive views of the corpus and, once experiments run, of model behaviour. Real dataset views and sample-data previews are badged separately."
        actions={<>
          <Segmented value={split} onChange={setSplit} options={[{ value: 'all', label: 'All' }, { value: 'train', label: 'Train' }, { value: 'dev', label: 'Dev' }, { value: 'test_id', label: 'Test·known' }, { value: 'test_ood', label: 'Test·unseen' }]} />
          <button className="btn-ghost !py-1.5 text-xs" onClick={() => setTable(t => !t)}>{table ? 'Charts' : 'Table view'}</button>
        </>} />
      <Async state={d} rows={8}>{x => <>
        <div className="grid gap-6 xl:grid-cols-2">
          <Card title="Class distribution by template" subtitle={`${splitLabel(split)} · ${fmt(x.windows)} windows`} provenance="real">
            {table ? <Table head={['Template', 'Malicious', 'Insufficient', 'Benign']}>{x.families.map(f => <tr key={f.id}><Td className="text-ink">{f.title}</Td><Td>{f.malicious}</Td><Td>{f.insufficient_evidence}</Td><Td>{f.benign}</Td></tr>)}</Table>
              : <StackedBar horizontal height={Math.max(260, x.families.length * 26)} data={x.families.map(f => ({ ...f, name: f.title }))} x="name" series={VSER} />}
          </Card>
          <Card title="Log source distribution" subtitle="All lines in the selected split" provenance="real">
            {table ? <Table head={['Source', 'Lines']}>{x.sources_all_lines.map(s => <tr key={s.source}><Td className="text-ink">{s.source}</Td><Td>{fmt(s.lines)}</Td></tr>)}</Table>
              : <HBar data={[...x.sources_all_lines].sort((a, b) => b.lines - a.lines)} x="lines" y="source" color={SERIES[0]} height={Math.max(260, x.sources_all_lines.length * 26)} />}
          </Card>
          <Card title="Window length" subtitle="Lines per window" provenance="real">
            <HBar data={x.lines_per_window.map(l => ({ ...l, label: `${l.lines} lines` }))} x="windows" y="label" color={SERIES[6]} height={220} />
          </Card>
          <Card title="Redaction exposure by class" subtitle="Windows containing any <not collected> field" provenance="real">
            <StackedBar height={220} data={[{ k: 'Windows with redactions', ...x.redaction_windows }]} x="k" series={VSER} horizontal />
            <p className="mt-2 text-xs text-ink-3">Decoy redactions appear in every class, so the presence of a redaction does not reveal the label.</p>
          </Card>
        </div>
      </>}</Async>

      <h2 className="mb-4 mt-10 flex items-center gap-2 text-sm font-semibold text-ink-2">Model behaviour <span className="text-xs font-normal text-ink-3">· previews with sample data until experiments run</span></h2>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Error analysis" provenance="sample"><SampleFrame><HBar data={SAMPLE_ERRORS} x="count" y="type" color={SERIES[1]} height={220} /></SampleFrame></Card>
        <Card title="Model comparison" provenance="sample"><SampleFrame><GroupedBar data={SAMPLE_METRICS} x="metric" height={220} domain={[0, 1]} series={[{ key: 'A', name: 'A', color: ARM_COLOR.A }, { key: 'B', name: 'B', color: ARM_COLOR.B }, { key: 'C', name: 'C', color: ARM_COLOR.C }]} /></SampleFrame></Card>
        <Card title="Evaluation trend (dev macro-F1 by step)" provenance="sample"><SampleFrame><Trend data={SAMPLE_TREND} x="step" height={220} domain={[0, 1]} series={[{ key: 'B', name: 'B', color: ARM_COLOR.B }, { key: 'C', name: 'C', color: ARM_COLOR.C }]} /></SampleFrame></Card>
      </div>
    </>
  )
}
