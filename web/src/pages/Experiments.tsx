import clsx from 'clsx'
import { Lock, Play } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { Async, Card, Code, Notice, PageHeader, ProvenanceBadge, Segmented, Stat, StatusPill, Table, Td } from '../components/ui'
import { useApi } from '../lib/api'
import type { Experiment } from '../lib/types'

export default function Experiments() {
  const s = useApi<{ updated: string; training_enabled_in_app: boolean; experiments: Experiment[] }>('/experiments')
  const [kind, setKind] = useState('all')
  const [open, setOpen] = useState<string | null>(null)
  const list = useMemo(() => (s.data?.experiments ?? []).filter(e => kind === 'all' || e.status === kind || e.kind === kind), [s.data, kind])
  return (
    <>
      <PageHeader eyebrow="Data & Models" title="Adaptive Training & Experiments"
        desc="Every run, planned or completed, with its exact command, commit, configuration and cost. Completed entries mirror docs/experiment_log.md."
        actions={<button className="btn-ghost" disabled title="Training cannot be started from the website"><Lock size={14} />Start run (disabled)</button>} />
      <Notice kind="pending" title="Training is disabled in the app.">Runs are started outside the website (Kaggle notebooks, command line) and only after owner approval. Adaption credits spent so far: 20, on one Adaptive Data run that was rejected.</Notice>
      <Async state={s} rows={8}>{d => {
        const done = d.experiments.filter(e => e.status === 'completed').length
        return <>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Completed runs" value={done} sub="data pipeline + tests" accent="ben" provenance="real" />
            <Stat label="Running" value={d.experiments.filter(e => e.status === 'running').length} sub="Kaggle notebooks" accent="blue" />
            <Stat label="Rejected / not run" value={d.experiments.filter(e => e.status === 'rejected' || e.status === 'not_run').length} sub="documented, not used" accent="ins" />
            <Stat label="Adaption credits spent" value={String(d.experiments.reduce((t, e) => t + (typeof e.credits === 'number' ? e.credits : 0), 0))} sub="from the experiment registry" accent="violet" provenance="real" />
          </div>
          <Card className="mt-6" title="Experiment history" pad={false} actions={<Segmented size="xs" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, { value: 'completed', label: 'Completed' }, { value: 'running', label: 'Running' }, { value: 'rejected', label: 'Rejected' }]} />}>
            <Table head={['ID', 'Run', 'Kind', 'Status', 'Gate', 'Commit', 'Outcome / blocker', '']}>
              {list.map(e => (<Fragment key={e.id}>
                <tr className={clsx('cursor-pointer hover:bg-surface-2/50', open === e.id && 'bg-surface-2/40')} onClick={() => setOpen(open === e.id ? null : e.id)}>
                  <Td mono className="text-ink-3">{e.id}</Td><Td className="text-ink">{e.name}</Td><Td>{e.kind}</Td><Td><StatusPill status={e.status} /></Td>
                  <Td mono>{e.gate ?? '—'}</Td><Td mono>{e.commit ?? '—'}</Td>
                  <Td className="max-w-[340px] text-xs">{e.outcome ?? e.blocked_by ?? <span className="text-ink-3">no results yet</span>}</Td>
                  <Td><span className="text-xs text-violet">{open === e.id ? 'Hide' : 'Details'}</span></Td>
                </tr>
                {open === e.id && <tr><td colSpan={8} className="bg-surface-2/30 px-5 py-4"><div className="grid gap-4 lg:grid-cols-3">
                  <div><div className="label mb-1.5">Reproduce</div>{e.command ? <Code>{e.command}</Code> : <p className="text-xs text-ink-3">Command recorded when the run starts.</p>}</div>
                  <div><div className="label mb-1.5">Configuration</div>{e.config ? <Code>{JSON.stringify(e.config, null, 2)}</Code> : <p className="text-xs text-ink-3">Data pipeline config: configs/data.yaml (hash in manifest).</p>}</div>
                  <div><div className="label mb-1.5">Resources / credits</div>{e.resources ? <Code>{JSON.stringify(e.resources, null, 2)}</Code> : <p className="text-xs text-ink-3">CPU only · 0 credits</p>}</div>
                </div></td></tr>}
              </Fragment>))}
            </Table>
          </Card>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card title="Compute and credits" provenance="real">
              <Table head={['Run', 'Compute', 'Adaption credits']}>
                {d.experiments.filter(e => e.resources).map(e => <tr key={e.id}><Td className="text-ink">{e.name}</Td><Td className="text-xs">{String(e.resources!.compute)}</Td><Td className="text-xs">{String(e.resources!.adaption_credits)}</Td></tr>)}
              </Table>
              <p className="mt-3 text-xs text-ink-3">The Adaptive Data run was quoted at 20 credits by a free estimate before it was approved. AutoScientist has no estimate mode, so it has not been run.</p>
            </Card>
            <Card title="Reproducibility" subtitle="What every run records">
              <ul className="space-y-2 text-sm text-ink-2">
                {['Git commit and branch', 'configs/data.yaml hash (config_sha256)', 'Frozen data manifest sha256 per split', 'Exact command line', 'Seed 20261214 (data) and 20261216 (training)', 'Same prompt v2, schema and greedy decoding for arms A and B', 'Raw generations saved and re-scored by the app', 'Checkpoint location (never committed)'].map(x => <li key={x} className="flex gap-2"><span className="text-ben">•</span>{x}</li>)}
              </ul>
            </Card>
          </div>
          <Card className="mt-6" title="Model checkpoints" provenance="pending">
            <div className="flex items-center gap-3 text-sm text-ink-3"><Play size={16} />The arm B LoRA adapter is produced inside the private Kaggle notebook and is not published. It will be listed here with its location once it is saved and published with the owner's approval.</div>
            <div className="mt-3"><ProvenanceBadge kind="pending" /></div>
          </Card>
        </>
      }}</Async>
    </>
  )
}
