import { ArrowUpRight, Box, Cpu, Rocket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Async, Card, Code, Notice, PageHeader, ProvenanceBadge, StatusPill, Table, Td } from '../components/ui'
import { ARM_COLOR } from '../components/charts'
import { useApi } from '../lib/api'
import type { Model, ModelResult, ModelsResponse } from '../lib/types'

const PIPE: [string, string][] = [['Data frozen and audited', 'completed'], ['Adaption refinement tested', 'rejected'], ['Arm A evaluated, arm B trained (Kaggle)', 'completed'], ['Results re-scored in the app', 'completed'], ['Adapter uploaded privately (HF, Kaggle)', 'completed'], ['Public release (awaits approval)', 'pending']]
const pctv = (x?: number | null) => (x == null ? '—' : `${(100 * x).toFixed(1)}%`)
const res = (m: Model, sp: 'test_id' | 'test_ood', k: keyof ModelResult) => { const r = m.results?.[sp]; return r && r.complete ? pctv(r[k] as number) : '—' }

export default function Models() {
  const s = useApi<ModelsResponse>('/models')
  return (
    <>
      <PageHeader eyebrow="Data & Models" title="Model Laboratory"
        desc="The two experiment arms: the base Qwen3.5-2B with prompting only, and the same model with a LoRA fine-tune on the audited training set. Same prompt, schema, decoding and evaluation." />
      <Async state={s} rows={6}>{d => <>
        {d.models.some(m => m.status === 'evaluated')
          ? <Notice kind="info" title="Measured scores.">Scores come from recorded test-set answers, re-scored by this app. Details on the <Link to="/evaluation" className="text-violet">Evaluation</Link> page.</Notice>
          : <Notice kind="pending" title="No test-set scores yet.">A model shows scores only after its recorded test-set answers are committed to results/ and re-scored here. Nothing on this page is simulated.</Notice>}
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {d.models.map(m => (
            <Card key={m.id} title={<span className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-md text-xs font-bold text-bg" style={{ background: ARM_COLOR[m.arm] }}>{m.arm}</span>{m.name}</span>}
              provenance={m.status === 'evaluated' ? 'real' : 'pending'}>
              <div className="flex flex-wrap gap-2"><StatusPill status={m.status} /><StatusPill status={m.deployment} /></div>
              <p className="mt-3 text-xs leading-relaxed text-ink-3">{m.status_note}</p>
              <dl className="mt-4 space-y-2.5 text-sm">
                <Row k="Base model" v={<a href={`https://huggingface.co/${m.base_model}`} target="_blank" rel="noreferrer" className="mono inline-flex items-center gap-1 text-violet hover:underline">{m.base_model}<ArrowUpRight size={11} /></a>} />
                <Row k="Version" v={m.version ?? <span className="text-ink-3">none yet</span>} />
                <Row k="Training" v={m.training} />
                <Row k="Artifact" v={m.artifact ? <span className="text-xs">{m.artifact.location} · {m.artifact.verified ? 'verified' : 'unverified'}</span> : <span className="text-ink-3">none</span>} />
                <Row k="Macro-F1 · known sources" v={res(m, 'test_id', 'macro_f1')} />
                <Row k="Macro-F1 · unseen sources" v={res(m, 'test_ood', 'macro_f1')} />
              </dl>
              <details className="mt-4 group"><summary className="cursor-pointer text-xs text-violet">Configuration</summary><Code className="mt-2">{JSON.stringify(m.config, null, 2)}</Code></details>
            </Card>))}
        </div>

        <Card className="mt-6" title="Model comparison" subtitle="Configuration side by side; scores are measured on the test sets and re-scored by this app" pad={false} provenance={d.models.some(m => m.status === 'evaluated') ? 'real' : 'pending'}>
          <Table head={['', ...d.models.map(m => `Arm ${m.arm}`)]}>
            {[['Name', (m: Model) => m.name], ['Base', (m: Model) => m.base_model], ['Method', (m: Model) => String(m.config.method ?? 'none')],
              ['Train rows', (m: Model) => String(m.config.train_rows ?? '—')], ['Data', (m: Model) => (m.arm === 'B' ? 'audited train set as-is' : 'none (prompt only)')],
              ['Status', (m: Model) => <StatusPill status={m.status} />], ['Macro-F1 (test · known)', (m: Model) => res(m, 'test_id', 'macro_f1')], ['Macro-F1 (test · unseen)', (m: Model) => res(m, 'test_ood', 'macro_f1')],
              ['Evidence accuracy (known)', (m: Model) => res(m, 'test_id', 'evidence_accuracy')], ['Valid JSON (known)', (m: Model) => res(m, 'test_id', 'valid_json_rate')], ['Insufficient recall (known)', (m: Model) => res(m, 'test_id', 'insufficient_recall')]].map(([k, f]) => (
              <tr key={k as string}><Td className="label whitespace-nowrap !text-ink-3">{k as string}</Td>{d.models.map(m => <Td key={m.id} className="text-ink">{(f as (m: Model) => React.ReactNode)(m)}</Td>)}</tr>))}
          </Table>
        </Card>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Release pipeline" subtitle="Every step is gated on owner approval">
            <ol className="space-y-3">{PIPE.map(([p, st0], i) => {
              const st = i === 3 && d.models.some(m => m.status === 'evaluated') ? 'completed' : st0
              return <li key={p} className="flex items-center gap-3 text-sm">
                <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold ${st === 'completed' ? 'bg-ben/20 text-ben' : 'bg-surface-3 text-ink-3'}`}>{st === 'completed' ? '✓' : i + 1}</span>
                <span className={st === 'completed' ? 'text-ink' : 'text-ink-2'}>{p}</span>
                <span className="ml-auto"><StatusPill status={st} /></span>
              </li>
            })}</ol>
            {d.rejected?.map(r => <p key={r.id} className="mt-4 rounded-md border border-mal/30 bg-mal/[0.05] p-3 text-xs leading-relaxed text-ink-2"><b className="text-ink">{r.name}.</b> {r.reason}</p>)}
          </Card>
          <Card title="Deployment status" provenance="real">
            <div className="grid gap-3 sm:grid-cols-3">
              {[[Box, 'Model registry', 'models/registry.json'], [Cpu, 'Live inference', d.live_model.state === 'ready' ? `${d.live_model.model}${d.live_model.adapter ? ' + LoRA' : ''}` : d.live_model.state === 'not_configured' ? 'Not configured (demo only)' : d.live_model.state.replace('_', ' ')], [Rocket, 'Hugging Face', 'Uploaded, private']].map(([I, k, v]) => {
                const Icon = I as typeof Box
                return <div key={k as string} className="rounded-lg border border-line bg-surface-2/60 p-3"><Icon size={16} className="text-ink-3" /><div className="label mt-2 !text-[10px]">{k as string}</div><div className="mt-0.5 break-words text-sm text-ink [overflow-wrap:anywhere]">{v as string}</div></div>
              })}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ink-3">There is no hosted model. Recorded test-set answers are shown in the Evidence Explorer. A server started with <span className="mono">SENTINEL_MODEL</span> (and <span className="mono">SENTINEL_ADAPTER</span> for arm B) offers live answers on the Event Analysis page; otherwise it offers only the <ProvenanceBadge kind="demo" /> analyzer. Registry updated {d.updated}. <Link to="/experiments" className="text-violet">Experiments</Link></p>
          </Card>
        </div>
      </>}</Async>
    </>
  )
}
const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex items-start justify-between gap-3"><dt className="label pt-0.5 !text-[10px]">{k}</dt><dd className="text-right text-ink-2">{v}</dd></div>
