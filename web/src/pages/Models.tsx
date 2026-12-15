import { ArrowUpRight, Box, Cpu, Rocket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Async, Card, Code, Notice, PageHeader, ProvenanceBadge, StatusPill, Table, Td } from '../components/ui'
import { ARM_COLOR } from '../components/charts'
import { useApi } from '../lib/api'
import type { Model } from '../lib/types'

const PIPE = ['Data frozen', 'Arm A evaluated', 'Refinement (Adaption)', 'Arms B & C trained', 'Evaluated', 'Published']

export default function Models() {
  const s = useApi<{ updated: string; models: Model[] }>('/models')
  return (
    <>
      <PageHeader eyebrow="Data & Models" title="Model Laboratory"
        desc="The three experiment arms: the base model, a standard fine-tune, and an Adaption-refined fine-tune trained on the same number of rows with identical hyperparameters." />
      <Notice kind="pending" title="No trained artifacts yet.">Training is paused by project policy. Each model stays pending until a real artifact exists and has been evaluated; nothing here is simulated.</Notice>
      <Async state={s} rows={6}>{d => <>
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {d.models.map(m => (
            <Card key={m.id} title={<span className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-md text-xs font-bold text-bg" style={{ background: ARM_COLOR[m.arm] }}>{m.arm}</span>{m.name}</span>}
              provenance="pending">
              <div className="flex flex-wrap gap-2"><StatusPill status={m.status} /><StatusPill status={m.deployment} /></div>
              <p className="mt-3 text-xs leading-relaxed text-ink-3">{m.status_note}</p>
              <dl className="mt-4 space-y-2.5 text-sm">
                <Row k="Base model" v={<a href={`https://huggingface.co/${m.base_model}`} target="_blank" rel="noreferrer" className="mono inline-flex items-center gap-1 text-violet hover:underline">{m.base_model}<ArrowUpRight size={11} /></a>} />
                <Row k="Version" v={m.version ?? <span className="text-ink-3">none yet</span>} />
                <Row k="Training" v={m.training} />
                <Row k="Artifact" v={m.artifact ? <span className="text-xs">{m.artifact.location} · {m.artifact.verified ? 'verified' : 'unverified'}</span> : <span className="text-ink-3">none</span>} />
                <Row k="Macro-F1" v={<span className="text-ink-3">— pending</span>} />
              </dl>
              <details className="mt-4 group"><summary className="cursor-pointer text-xs text-violet">Configuration</summary><Code className="mt-2">{JSON.stringify(m.config, null, 2)}</Code></details>
            </Card>))}
        </div>

        <Card className="mt-6" title="Model comparison" subtitle="Side-by-side configuration; scores fill in from evaluation results" pad={false} provenance="pending">
          <Table head={['', ...d.models.map(m => `Arm ${m.arm}`)]}>
            {[['Name', (m: Model) => m.name], ['Base', (m: Model) => m.base_model], ['Method', (m: Model) => String(m.config.method ?? 'none')],
              ['Train rows', (m: Model) => String(m.config.train_rows ?? '—')], ['Data', (m: Model) => String(m.config.refinement ?? (m.arm === 'B' ? 'frozen train as-is' : '—'))],
              ['Status', (m: Model) => <StatusPill status={m.status} />], ['Macro-F1 (test·known)', () => '—'], ['Macro-F1 (test·unseen)', () => '—'], ['Evidence accuracy', () => '—'], ['Valid JSON', () => '—']].map(([k, f]) => (
              <tr key={k as string}><Td className="label whitespace-nowrap !text-ink-3">{k as string}</Td>{d.models.map(m => <Td key={m.id} className="text-ink">{(f as (m: Model) => React.ReactNode)(m)}</Td>)}</tr>))}
          </Table>
        </Card>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Release pipeline" subtitle="Every step is gated on owner approval">
            <ol className="space-y-3">{PIPE.map((p, i) => (
              <li key={p} className="flex items-center gap-3 text-sm">
                <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold ${i === 0 ? 'bg-ben/20 text-ben' : 'bg-surface-3 text-ink-3'}`}>{i === 0 ? '✓' : i + 1}</span>
                <span className={i === 0 ? 'text-ink' : 'text-ink-2'}>{p}</span>
                <span className="ml-auto">{i === 0 ? <StatusPill status="completed" /> : <StatusPill status="pending" />}</span>
              </li>))}</ol>
          </Card>
          <Card title="Deployment status" provenance="pending">
            <div className="grid gap-3 sm:grid-cols-3">
              {[[Box, 'Model registry', 'models/registry.json'], [Cpu, 'Inference', 'Demo rules only'], [Rocket, 'Hugging Face', 'Not published']].map(([I, k, v]) => {
                const Icon = I as typeof Box
                return <div key={k as string} className="rounded-lg border border-line bg-surface-2/60 p-3"><Icon size={16} className="text-ink-3" /><div className="label mt-2 !text-[10px]">{k as string}</div><div className="mt-0.5 text-sm text-ink">{v as string}</div></div>
              })}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ink-3">When an evaluated model exists, the API will serve it behind the same output contract the demo analyzer uses, and the Event Analysis page will switch from <ProvenanceBadge kind="demo" /> to model predictions. Registry updated {d.updated}. <Link to="/experiments" className="text-violet">Experiments</Link></p>
          </Card>
        </div>
      </>}</Async>
    </>
  )
}
const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex items-start justify-between gap-3"><dt className="label pt-0.5 !text-[10px]">{k}</dt><dd className="text-right text-ink-2">{v}</dd></div>
