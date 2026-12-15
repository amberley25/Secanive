import clsx from 'clsx'
import { ArrowUpRight, Cloud, Database, FileJson, GitBranch, GitCommit, HardDrive, Loader2, Lock, ShieldCheck, XCircle } from 'lucide-react'
import { useState } from 'react'
import { StackedBar, HBar, SERIES } from '../components/charts'
import { Async, Card, Code, CopyButton, ErrorState, KV, Notice, PageHeader, ProvenanceBadge, Segmented, Stat, StatusPill, Table, Td, VERDICT_COLOR } from '../components/ui'
import { api, ApiError, DATASET, useApi } from '../lib/api'
import { bytes, f3, fmt, shortSha, splitLabel, when } from '../lib/format'
import type { DatasetSummary, Distributions } from '../lib/types'

interface StorageFile { path: string; kind: string; description: string; location: 'git' | 'local' | 'external' | 'missing'; exists_locally: boolean; committed: boolean; bytes: number | null; external_url: string | null }
interface Storage { repository: { remote: string | null; branch: string | null; head: string | null; frozen_commit: string | null }; files: StorageFile[]; rebuild: { step: string; cmd: string }[]; policy: string }
interface Audit {
  threshold: number; gated_splits: string[]; gate_failed: Record<string, unknown>; rules: ({ rule: string } & Record<string, number>)[]
  leakage: { shared_line_texts_with_train: Record<string, number>; ood_families_seen_in_train: string[] }
  rule_sweep: { windows: number; disagreements: { window_id: string; label: string; demo: string; rules: string[]; lines: string[] }[]; note: string }
}
interface Verify { all_ok: boolean; files: { file: string; status: string; expected: string; actual: string | null; rows?: number; expected_rows?: number }[] }

const LOC: Record<StorageFile['location'], { label: string; icon: typeof Cloud; cls: string }> = {
  git: { label: 'Committed to Git', icon: GitCommit, cls: 'text-cyan border-cyan/30 bg-cyan/10' },
  local: { label: 'Local only', icon: HardDrive, cls: 'text-blue border-blue/30 bg-blue/10' },
  external: { label: 'External', icon: Cloud, cls: 'text-violet border-violet/30 bg-violet/10' },
  missing: { label: 'Not on this machine', icon: XCircle, cls: 'text-ins border-ins/30 bg-ins/10' },
}

export default function Datasets() {
  const summary = useApi<DatasetSummary>(`/datasets/${DATASET}`)
  const storage = useApi<Storage>(`/datasets/${DATASET}/storage`)
  const audit = useApi<Audit>(`/datasets/${DATASET}/audit`)
  const history = useApi<{ commit: string; date: string; message: string }[]>(`/datasets/${DATASET}/history`)
  const manifest = useApi<Record<string, unknown>>(`/datasets/${DATASET}/manifest`)
  const [distSplit, setDistSplit] = useState('all')
  const dist = useApi<Distributions>(`/datasets/${DATASET}/distributions${distSplit === 'all' ? '' : `?split=${distSplit}`}`)

  return (
    <>
      <PageHeader eyebrow="Data & Models" title="Dataset Management"
        desc="Where the SentinelAI dataset comes from, where every file lives, how it was split and audited, and how to rebuild it byte-for-byte." />
      <Async state={summary} rows={6}>{s => <>
        <div className="card fade-in relative overflow-hidden p-6">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-violet/10 blur-3xl" />
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><Database size={18} className="text-violet" /><h2 className="text-lg font-semibold">{s.name}</h2><ProvenanceBadge kind="real" /></div>
              <p className="mt-1 text-sm text-ink-2">Initial dataset: <span className="text-ink">{s.upstream.name}</span> · licence {s.upstream.license} · <span className="text-ins">synthetic telemetry</span>, no real-world SOC data</p>
              <div className="mt-4"><KV items={[
                ['Dataset id', <span className="mono">{s.id}</span>],
                ['Version', <span><span className="mono">{s.version.id}</span> · frozen {s.version.frozen_on}{s.version.commit && <> · commit <span className="mono">{s.version.commit}</span></>}</span>],
                ['Upstream source', <a href={s.upstream.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-violet hover:underline">{s.upstream.hf_id}<ArrowUpRight size={12} /></a>],
                ['Pinned revision', <span className="flex items-center gap-1"><span className="mono">{s.upstream.revision}</span><CopyButton text={s.upstream.revision} /></span>],
                ['Config hash', <span className="mono">{shortSha(s.version.config_sha256, 16)}…</span>],
                ['Download', <span className="mono text-xs">python scripts/00_download.py --revision {shortSha(s.upstream.revision, 7)}…</span>],
              ]} /></div>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-3 lg:w-80">
              <Mini label="Windows" v={fmt(s.totals.windows)} /><Mini label="Log lines" v={fmt(s.totals.lines)} />
              <Mini label="Upstream rows read" v={fmt(Number(s.pipeline_stats.rows_in))} /><Mini label="Evident attack lines" v={fmt(Number(s.pipeline_stats.malicious_lines) - Number(s.pipeline_stats.malicious_not_evident_dropped))} />
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {s.splits.map(sp => (
            <Stat key={sp.split} label={splitLabel(sp.split)} value={fmt(sp.windows)} accent={sp.split === 'test_ood' ? 'cyan' : sp.split === 'test_id' ? 'blue' : sp.split === 'dev' ? 'pending' : 'violet'}
              sub={<span title={sp.desc}>{sp.domain}</span>} />))}
        </div>
      </>}</Async>

      <section id="storage" className="mt-6 space-y-6">
        <Card title="Where the data is stored" subtitle="Live check of this machine and the Git index" provenance="real" pad={false}>
          <Async state={storage}>{st => <>
            <Table head={['Path', 'Kind', 'Location', 'Size', 'What it is']}>
              {st.files.map(f => {
                const L = LOC[f.location]
                return (
                  <tr key={f.path} className="hover:bg-surface-2/40">
                    <Td mono className="whitespace-nowrap text-ink">{f.external_url ? <a href={f.external_url} target="_blank" rel="noreferrer" className="hover:text-violet">{f.path}</a> : f.path}</Td>
                    <Td><span className={clsx('rounded px-1.5 py-0.5 text-[11px] font-medium', f.kind === 'raw' ? 'bg-ins/10 text-ins' : f.kind === 'frozen' ? 'bg-cyan/10 text-cyan' : 'bg-surface-3 text-ink-2')}>{f.kind}</span></Td>
                    <Td><span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px]', L.cls)}><L.icon size={11} />{L.label}</span></Td>
                    <Td className="whitespace-nowrap tabular-nums">{bytes(f.bytes)}</Td>
                    <Td className="min-w-[260px] text-xs leading-relaxed">{f.description}</Td>
                  </tr>)
              })}
            </Table>
            <div className="border-t border-line/70 p-4"><Notice kind="info" title="Raw vs frozen.">{st.policy} Raw parquet is never uploaded anywhere by SentinelAI; it is re-downloaded from the pinned upstream revision when needed.</Notice></div>
          </>}</Async>
        </Card>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Git repository" provenance="real">
            <Async state={storage}>{st => <KV items={[
              ['Remote', st.repository.remote ? <a href={st.repository.remote} target="_blank" rel="noreferrer" className="break-all text-violet hover:underline">{st.repository.remote.replace('https://', '')}</a> : '—'],
              ['Branch', <span className="mono inline-flex items-center gap-1"><GitBranch size={12} />{st.repository.branch}</span>],
              ['HEAD', <span className="mono">{st.repository.head}</span>],
              ['Frozen data commit', <span className="text-xs">{st.repository.frozen_commit}</span>],
              ['Visibility', <span className="inline-flex items-center gap-1 text-xs"><Lock size={12} />Private repository</span>],
            ]} />}</Async>
          </Card>
          <IntegrityCard />
        </div>
      </section>

      <div className="mt-6 grid gap-6">
        <Card title="Training, development and testing splits" provenance="real" pad={false}>
          <Async state={summary}>{s => <Table head={['Split', 'Purpose', 'Windows', 'Malicious', 'Insufficient', 'Benign', 'Templates']}>
            {s.splits.map(sp => (
              <tr key={sp.split}>
                <Td className="whitespace-nowrap font-medium text-ink">{splitLabel(sp.split)}</Td>
                <Td className="min-w-[180px] text-xs">{sp.desc}{sp.planned && sp.planned !== sp.windows && <span className="block text-ink-3">planned {sp.planned}; fewer evident lines available</span>}</Td>
                <Td className="tabular-nums text-ink">{fmt(sp.windows)}</Td>
                <Td className="tabular-nums text-mal">{sp.verdicts.malicious}</Td><Td className="tabular-nums text-ins">{sp.verdicts.insufficient_evidence}</Td><Td className="tabular-nums text-ben">{sp.verdicts.benign}</Td>
                <Td className="tabular-nums">{sp.families.length}</Td>
              </tr>))}
          </Table>}</Async>
          <div className="grid gap-3 border-t border-line/70 p-4 text-xs text-ink-2 sm:grid-cols-2">
            <div className="rounded-lg border border-blue/25 bg-blue/5 p-3"><div className="font-medium text-ink">Known-source testing (test_id)</div>Templates never seen in training, from log sources that are. Measures generalisation to new attack patterns.</div>
            <div className="rounded-lg border border-cyan/25 bg-cyan/5 p-3"><div className="font-medium text-ink">Unseen-source testing (test_ood)</div>EDR and Kubernetes log sources held out entirely. Measures transfer to log formats the model never saw.</div>
          </div>
        </Card>
        <Card title="Class distribution" provenance="real" actions={<Segmented size="xs" value={distSplit} onChange={setDistSplit} options={[{ value: 'all', label: 'All' }, { value: 'train', label: 'Train' }, { value: 'dev', label: 'Dev' }, { value: 'test_id', label: 'ID' }, { value: 'test_ood', label: 'OOD' }]} />}>
          <div className="grid gap-6 lg:grid-cols-2"><div><div className="label mb-2">Verdicts per split</div><Async state={summary}>{s => <StackedBar height={240} data={(distSplit === 'all' ? s.splits : s.splits.filter(x => x.split === distSplit)).map(x => ({ split: splitLabel(x.split), ...x.verdicts }))} x="split"
            series={[{ key: 'malicious', name: 'Malicious', color: VERDICT_COLOR.malicious }, { key: 'insufficient_evidence', name: 'Insufficient', color: VERDICT_COLOR.insufficient_evidence }, { key: 'benign', name: 'Benign', color: VERDICT_COLOR.benign }]} />}</Async></div>
          <Async state={dist}>{d => <div><div className="label mb-2">Log sources (all lines{distSplit !== 'all' ? `, ${splitLabel(distSplit)}` : ''})</div>
            <HBar data={d.sources_all_lines.slice().sort((a, b) => b.lines - a.lines).slice(0, 10)} x="lines" y="source" color={SERIES[0]} height={300} /></div>}</Async></div>
        </Card>
      </div>

      <section id="audit" className="mt-6">
        <Card title="Data quality and leakage audit" subtitle="Shortcut gate: every rule below must score at most the threshold macro-F1 on dev and both test sets" provenance="real" pad={false}>
          <Async state={audit}>{a => <>
            <div className="flex flex-wrap items-center gap-3 border-b border-line/70 px-5 py-3 text-sm">
              {Object.keys(a.gate_failed).length === 0 ? <span className="inline-flex items-center gap-1.5 text-ben"><ShieldCheck size={16} />Gate passed on {a.gated_splits.map(splitLabel).join(', ')}</span> : <span className="text-mal">Gate failed</span>}
              <span className="text-ink-3">threshold {a.threshold} · constant predictor ≈ 0.19</span>
              <span className="ml-auto text-xs text-ink-3">Shared line texts with train: {Object.entries(a.leakage.shared_line_texts_with_train).map(([k, v]) => `${splitLabel(k)} ${v}`).join(' · ')}</span>
            </div>
            <Table head={['Shortcut probe', 'Train', 'Dev', 'Test · known', 'Test · unseen']}>
              {a.rules.map(r => (
                <tr key={r.rule}>
                  <Td mono className="text-ink">{r.rule}</Td>
                  {['train', 'dev', 'test_id', 'test_ood'].map(sp => (
                    <Td key={sp} className="tabular-nums"><div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-3"><div className={clsx('h-full', sp === 'train' ? 'bg-pending' : r[sp] > a.threshold ? 'bg-mal' : 'bg-ben')} style={{ width: `${Math.min(100, (r[sp] / 0.6) * 100)}%` }} /></div>
                      <span className={clsx(sp !== 'train' && r[sp] > a.threshold && 'text-mal')}>{f3(r[sp])}</span></div></Td>))}
                </tr>))}
            </Table>
            <div className="grid gap-4 border-t border-line/70 p-5 lg:grid-cols-2">
              <Notice kind="info" title="Train column is informational.">The gate applies to evaluation splits. format_keyset reaches 0.456 on train because the probe is fitted on train itself; on held-out splits it stays ≤ 0.33.</Notice>
              <Notice kind="info" title="Leakage checks.">Zero line texts shared between train and any evaluation split. OOD families seen in training: {a.leakage.ood_families_seen_in_train.length ? a.leakage.ood_families_seen_in_train.join(', ') : 'none'}. Splits are by template signature, so test_id templates are unseen in training.</Notice>
            </div>
            <div className="border-t border-line/70 p-5">
              <div className="mb-2 flex items-center gap-2"><span className="text-sm font-medium text-ink">Demo-rule sweep</span><ProvenanceBadge kind="demo" /><span className="text-xs text-ink-3">{a.rule_sweep.disagreements.length} of {fmt(a.rule_sweep.windows)} windows disagree with the gold label</span></div>
              <p className="mb-3 text-xs leading-relaxed text-ink-3">{a.rule_sweep.note} These are open data-quality leads in the upstream benign context lines. The frozen data is unchanged.</p>
              <div className="space-y-2">{a.rule_sweep.disagreements.map(x => (
                <div key={x.window_id} className="rounded-lg border border-line bg-surface-2/50 p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2"><a href={`/evidence/${x.window_id}`} className="mono text-violet hover:underline">{x.window_id}</a><span className="text-ink-3">gold <b className="text-ink-2">{x.label}</b> · demo <b className="text-ink-2">{x.demo}</b> · {x.rules.join(', ')}</span></div>
                  {x.lines.map((l, k) => <code key={k} className="mono mt-1.5 block truncate !text-[11px] text-ink-3">{l}</code>)}
                </div>))}</div>
            </div>
          </>}</Async>
        </Card>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Rebuild instructions" subtitle="Deterministic: the rebuild is byte-identical to the committed files">
          <Async state={storage}>{st => <ol className="space-y-3">{st.rebuild.map((r, i) => (
            <li key={r.step} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-violet/15 text-[11px] font-semibold text-violet">{i + 1}</span>
              <div className="min-w-0 flex-1"><div className="mb-1 text-sm text-ink">{r.step}</div><Code>{r.cmd}</Code></div></li>))}</ol>}</Async>
          <p className="mt-3 text-xs text-ink-3">The app treats data/frozen as read-only. Rebuilding never runs from the website.</p>
        </Card>
        <Card title="Dataset update history" subtitle="Git commits touching data, configs and data code" provenance="real" pad={false}>
          <Async state={history}>{h => <ol className="relative space-y-0 p-5">
            {h.map((c, i) => (
              <li key={c.commit} className="relative pb-5 pl-6 last:pb-0">
                {i < h.length - 1 && <span className="absolute left-[5px] top-3 h-full w-px bg-line" />}
                <span className={clsx('absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2', i === 0 ? 'border-violet bg-violet/30' : 'border-line-strong bg-surface-1')} />
                <div className="flex flex-wrap items-center gap-2 text-xs"><span className="mono text-violet">{c.commit}</span><span className="text-ink-3">{when(c.date)}</span></div>
                <p className="mt-0.5 text-sm text-ink">{c.message}</p>
              </li>))}
          </ol>}</Async>
        </Card>
      </div>

      <Card className="mt-6" title="Dataset manifest" subtitle="data/frozen/manifest.json" provenance="real" actions={<FileJson size={15} className="text-ink-3" />}>
        <Async state={manifest}>{m => <ManifestView m={m} />}</Async>
      </Card>
    </>
  )
}

const Mini = ({ label, v }: { label: string; v: string }) => <div className="rounded-lg border border-line bg-surface-2/60 p-3"><div className="label !text-[10px]">{label}</div><div className="mt-1 text-lg font-semibold tabular-nums">{v}</div></div>

function IntegrityCard() {
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<Verify | null>(null)
  const [err, setErr] = useState<ApiError | null>(null)
  return (
    <Card title="Integrity check" subtitle="Recompute sha256 + row counts against the manifest">
      <div id="integrity" />
      <button className="btn-primary w-full" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null)
        try { setRes(await api.post<Verify>(`/datasets/${DATASET}/verify`)) } catch (e) { setErr(e as ApiError) } finally { setBusy(false) }
      }}>{busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}{busy ? 'Hashing…' : 'Verify frozen files'}</button>
      {err && <div className="mt-3"><ErrorState error={err} /></div>}
      {res && <ul className="mt-3 space-y-1.5 text-xs">
        <li className={clsx('font-medium', res.all_ok ? 'text-ben' : 'text-mal')}>{res.all_ok ? 'All files match the manifest' : 'Mismatch detected'}</li>
        {res.files.map(f => <li key={f.file} className="flex items-center gap-2"><span className="mono text-ink-2">{f.file}</span><span className="text-ink-3">{f.rows} rows</span><span className="ml-auto"><StatusPill status={f.status} /></span></li>)}
      </ul>}
    </Card>
  )
}

function ManifestView({ m }: { m: Record<string, unknown> }) {
  const [tab, setTab] = useState<'files' | 'stats' | 'config' | 'raw'>('files')
  const files = (m.files ?? {}) as Record<string, { sha256: string; rows: number }>
  const stats = (m.stats ?? {}) as Record<string, unknown>
  return (
    <>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'files', label: 'Files' }, { value: 'stats', label: 'Pipeline stats' }, { value: 'config', label: 'Config' }, { value: 'raw', label: 'Raw JSON' }]} />
      <div className="mt-4">
        {tab === 'files' && <Table head={['File', 'Rows', 'sha256']}>{Object.entries(files).map(([k, v]) => <tr key={k}><Td mono className="text-ink">{k}</Td><Td className="tabular-nums">{v.rows}</Td><Td mono className="break-all text-xs">{v.sha256}</Td></tr>)}</Table>}
        {tab === 'stats' && <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(stats).filter(([, v]) => typeof v === 'number').map(([k, v]) => (
          <div key={k} className="flex items-center justify-between rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-sm"><span className="mono text-ink-3">{k}</span><span className="tabular-nums text-ink">{fmt(v as number)}</span></div>))}</div>}
        {tab === 'config' && <Code>{JSON.stringify(m.config, null, 2)}</Code>}
        {tab === 'raw' && <Code className="max-h-[480px] overflow-y-auto">{JSON.stringify(m, null, 2)}</Code>}
      </div>
    </>
  )
}
