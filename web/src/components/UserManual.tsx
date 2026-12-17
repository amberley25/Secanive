import clsx from 'clsx'
import { BookOpen, ChevronDown, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ProvenanceBadge, type Provenance } from './ui'

// In-app user manual: a floating button (bottom right) that opens a side panel.
// The section for the page you are on opens first.
const PAGES: { path: string; title: string; body: ReactNode }[] = [
  { path: '/', title: 'Overview', body: <>The landing page. The top row compares the base model (A, grey) with the fine-tuned model (B, blue) on the frozen test sets. Below it are the dataset's attack tactics and label mix, your own recent analyses and the experiment status.</> },
  { path: '/analyze', title: 'Event Analysis', body: <>Paste log lines or upload a .log, .txt, .jsonl, .json or .csv file, then press <b>Analyze</b>. Unless a model is loaded on the server, the answer comes from transparent <b>demo rules</b> and is labelled DEMO. It is never presented as a model prediction. The <i>Try a dataset sample</i> buttons load example windows.</> },
  { path: '/threats', title: 'Threat Intelligence', body: <>The attack families in the dataset, with their MITRE ATT&CK technique, log source and how many windows of each are in every split.</> },
  { path: '/evidence', title: 'Evidence Explorer', body: <>Browse every dataset window. Open one to see its log lines, the gold label, the evidence lines, and the recorded answers of models A and B, with each cited quote checked against the log.</> },
  { path: '/datasets', title: 'Dataset Management', body: <>Where the data comes from (Astraea, synthetic), how it was audited and frozen, split sizes and checksums. The frozen data is never changed by the app.</> },
  { path: '/models', title: 'Model Laboratory', body: <>The model arms (A base Qwen3.5-2B, B LoRA fine-tune), their configuration, where the weights live and whether a live model is loaded.</> },
  { path: '/experiments', title: 'Training & Experiments', body: <>Every experiment that was run or rejected, with its command, commit, outcome and credits used. Training is disabled in the app.</> },
  { path: '/evaluation', title: 'Evaluation', body: <>Full results per test set with 95% confidence intervals, confusion matrices and the per-family table that shows which attack families each model detects.</> },
  { path: '/analytics', title: 'Analytics', body: <>Charts of the dataset itself: log sources, lines per window, redactions and time spread.</> },
  { path: '/about', title: 'About & Docs', body: <>What the project is, its limitations and links to the code, model and documentation.</> },
]

const GLOSSARY: [string, ReactNode][] = [
  ['Window', 'A short run of log lines judged together. Each window gets one verdict.'],
  ['Malicious', 'The cited lines show attacker activity.'],
  ['Benign', 'Nothing in the window points to an attack.'],
  ['Insufficient evidence', 'A line looks suspicious but the fields that would decide it (for example the command line) are missing, so the honest answer is "cannot tell".'],
  ['Macro-F1', 'The average of the F1 score for each of the three verdicts, so a model cannot score well by only predicting the common one. 100% is perfect.'],
  ['Evidence accuracy', 'Share of windows where the model cited exactly the right log lines.'],
  ['Valid JSON', 'Share of answers that follow the required output format. Invalid answers are counted as wrong, never dropped.'],
  ['Spots missing evidence', 'Insufficient-evidence recall: share of "cannot tell" windows the model correctly flagged as such.'],
  ['Known / unseen sources', 'Test · known sources uses log types seen in training. Test · unseen sources uses EDR and Kubernetes logs the model never saw.'],
  ['95% CI', 'The range the score would likely fall in if the test were repeated on similar data (bootstrap, 2,000 draws).'],
]

const BADGES: [Provenance, string][] = [
  ['real', 'Computed from the frozen dataset or recorded model outputs.'],
  ['demo', 'Produced by the rule-based demo analyzer, not a trained model.'],
  ['pending', 'Not available yet; nothing is shown until real results exist.'],
  ['sample', 'Illustrative placeholder layout, never results.'],
]

function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="border-b border-line">
      <button type="button" onClick={onToggle} aria-expanded={open} className="focus-ring flex w-full items-center justify-between py-3 text-left text-sm font-medium text-ink">
        {title}<ChevronDown size={15} className={clsx('text-ink-3 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="pb-4 text-[13px] leading-relaxed text-ink-2">{children}</div>}
    </div>
  )
}

export default function UserManual() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const here = PAGES.find(p => p.path !== '/' && loc.pathname.startsWith(p.path)) ?? PAGES[0]
  const [sec, setSec] = useState<string>('page')
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open])
  const t = (id: string) => setSec(s => (s === id ? '' : id))
  return <>
    <button type="button" onClick={() => { setSec('page'); setOpen(true) }} aria-label="Open user manual"
      className="focus-ring fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface-1 px-4 py-2.5 text-sm font-medium text-ink shadow-lg hover:bg-surface-2">
      <BookOpen size={16} className="text-violet" />User manual
    </button>
    {open && (
      <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="User manual">
        <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
        <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-surface-1 shadow-2xl">
          <div className="flex items-center gap-2 border-b border-line px-5 py-4">
            <BookOpen size={17} className="text-violet" /><h2 className="text-base font-semibold">User manual</h2>
            <button type="button" className="ml-auto rounded p-1 text-ink-3 hover:text-ink" aria-label="Close user manual" onClick={() => setOpen(false)}><X size={18} /></button>
          </div>
          <div className="flex-1 overflow-y-auto px-5">
            <Section title={`This page: ${here.title}`} open={sec === 'page'} onToggle={() => t('page')}>{here.body}</Section>
            <Section title="Quick start" open={sec === 'start'} onToggle={() => t('start')}>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li>Read the three charts on <b>Overview</b>: they are the project's results.</li>
                <li>Open <b>Evaluation</b> for exact scores, confidence intervals and the per-family table.</li>
                <li>Open <b>Evidence Explorer</b> and click any window to see the log lines and both models' recorded answers.</li>
                <li>Use <b>Event Analysis</b> to paste your own synthetic logs (answers there are DEMO unless a model is loaded).</li>
                <li>Sign in (top right) only if you want your analyses saved to your account; otherwise they are kept locally.</li>
              </ol>
            </Section>
            <Section title="What the verdicts and scores mean" open={sec === 'glossary'} onToggle={() => t('glossary')}>
              <dl className="space-y-2.5">{GLOSSARY.map(([k, v]) => <div key={k}><dt className="font-medium text-ink">{k}</dt><dd>{v}</dd></div>)}</dl>
            </Section>
            <Section title="What the badges mean" open={sec === 'badges'} onToggle={() => t('badges')}>
              <ul className="space-y-2">{BADGES.map(([b, d]) => <li key={b} className="flex items-start gap-3"><ProvenanceBadge kind={b} className="mt-0.5 shrink-0" /><span>{d}</span></li>)}</ul>
            </Section>
            <Section title="All pages" open={sec === 'pages'} onToggle={() => t('pages')}>
              <dl className="space-y-2.5">{PAGES.map(p => <div key={p.path}><dt className="font-medium text-ink">{p.title}</dt><dd>{p.body}</dd></div>)}</dl>
            </Section>
            <Section title="Troubleshooting" open={sec === 'help'} onToggle={() => t('help')}>
              <ul className="list-disc space-y-1.5 pl-5">
                <li><b>Evaluation takes a few seconds to appear</b> right after the server starts, while confidence intervals are computed. Refresh after about 30 seconds.</li>
                <li><b>"API offline"</b> (bottom of the menu): the local server is not running. Start it again (scripts/serve.ps1 on Windows, scripts/dev.sh on Linux/macOS).</li>
                <li><b>Sign-up email link opens localhost:3000</b>: a known setting in the account service; you can still sign in with the same email and password after confirming.</li>
                <li><b>Light or dark</b>: use the switch in the top bar; your choice is remembered in this browser.</li>
              </ul>
            </Section>
            <p className="py-4 text-xs leading-relaxed text-ink-3">SentinelAI is a research prototype trained and tested on synthetic logs. It is not a production security product and should not be used to make real security decisions.</p>
          </div>
        </aside>
      </div>
    )}
  </>
}
