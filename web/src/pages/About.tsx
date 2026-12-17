import { ArrowRight, GitBranch } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, Code, PageHeader, StatusPill } from '../components/ui'

const CONTRACT = `{
  "verdict": "malicious" | "benign" | "insufficient_evidence",
  "evidence": [{ "line": 3, "quote": "<exact text of line 3>" }],
  "rationale": "one or two sentences",
  "missing_evidence": "what is needed"   // only for insufficient_evidence
}`

function Box({ title, sub, tone = 'violet' }: { title: string; sub: string; tone?: 'violet' | 'blue' | 'cyan' | 'pending' }) {
  const c = { violet: 'border-violet/40 bg-violet/[0.07]', blue: 'border-blue/40 bg-blue/[0.07]', cyan: 'border-cyan/40 bg-cyan/[0.07]', pending: 'border-dashed border-pending/50 bg-surface-2/50' }[tone]
  return <div className={`rounded-lg border px-3 py-2.5 ${c}`}><div className="text-sm font-medium text-ink">{title}</div><div className="mt-0.5 text-[11px] text-ink-3">{sub}</div></div>
}
const Arrow = () => <ArrowRight size={16} className="mx-auto shrink-0 rotate-90 text-ink-3 md:rotate-0" />

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return <Card title={title}><div id={id} className="space-y-3 text-sm leading-relaxed text-ink-2">{children}</div></Card>
}

export default function About() {
  return (
    <>
      <PageHeader eyebrow="Project" title="About SentinelAI"
        desc="An evidence-aware security log triage model and platform, built for the Adaption Adaptive Intelligence Challenge 2026." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="What SentinelAI does">
          <p>SentinelAI reads a short window of security log lines and returns one of three verdicts: <b className="text-mal">malicious</b>, <b className="text-ben">benign</b> or <b className="text-ins">insufficient evidence</b>. Every non-benign verdict cites the exact lines that support it.</p>
          <p>The third verdict matters: when the field that would decide the case was never collected, a responsible analyst says so instead of guessing. SentinelAI is trained and scored to do the same.</p>
          <p>The research question: once known dataset shortcuts are removed, how much does a standard LoRA fine-tune improve a compact model (Qwen3.5-2B) at this over the same model with prompting alone? An Adaption Adaptive Data refinement of the training set was also tried and rejected after validation (1 of 2,000 rows passed), so it is reported as a data-quality finding, not a model arm.</p>
        </Section>
        <Section title="Status">
          <ul className="space-y-2">
            {[['Data audit and frozen splits', 'completed'], ['Website, API and demo analyzer', 'implemented'], ['Adaption Adaptive Data refinement', 'rejected'], ['Arm A evaluation and arm B LoRA training (Kaggle)', 'completed'], ['Adapter uploaded privately (Hugging Face, Kaggle)', 'completed'], ['Public release', 'pending']].map(([k, s]) => (
              <li key={k} className="flex items-center justify-between gap-3"><span>{k}</span><StatusPill status={s} /></li>))}
          </ul>
        </Section>
      </div>

      <Card className="mt-6" title="Architecture">
        <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <div className="space-y-2"><Box title="Web app" sub="React · TypeScript · Vite · Tailwind · Recharts" /><Box title="Browser" sub="talks only to /api, holds no keys" tone="pending" /></div>
          <Arrow />
          <div className="space-y-2"><Box title="SentinelAI API" sub="FastAPI · src/sentinel/api" tone="blue" /><Box title="Demo analyzer" sub="rules from the data audit" tone="blue" /><Box title="Model answers" sub="recorded Kaggle outputs · optional live model" tone="blue" /></div>
          <Arrow />
          <div className="space-y-2"><Box title="Frozen dataset" sub="data/frozen · Git · read-only" tone="cyan" /><Box title="App database" sub="SQLite local · Supabase migration ready" tone="cyan" /><Box title="Model + experiment registries" sub="models/ · experiments/ · results/" tone="cyan" /></div>
        </div>
        <p className="mt-4 text-xs text-ink-3">Raw upstream data stays external (Hugging Face, pinned revision). Model weights and checkpoints are never committed. Secrets live only in a local <span className="mono">.env</span>.</p>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Section title="Dataset">
          <p>Derived from the <a className="text-violet hover:underline" href="https://huggingface.co/datasets/auren-research/astraea-unified-threat" target="_blank" rel="noreferrer">Astraea Unified Threat Dataset</a> (synthetic, Apache-2.0) at a pinned revision. The audit found that line format and label narrative alone gave away the answer, so SentinelAI keeps only 17 attack templates where the line itself shows the attack, pairs each with a benign twin of identical format, and builds insufficient-evidence cases by redacting exactly the decisive fields.</p>
          <p>Splits are by template, with EDR and Kubernetes sources held out entirely for the unseen-source test. A shortcut gate keeps every rule probe at or below macro-F1 0.40.</p>
        </Section>
        <Section title="Adaptive intelligence methodology">
          <p><b className="text-ink">Arm A</b>: base Qwen3.5-2B, prompt only. <b className="text-ink">Arm B</b>: the same model with a LoRA fine-tune (r 16, 2 epochs, lr 2e-4) on the 2,000 audited training windows. Both use the same prompt (v2), output schema, greedy decoding and evaluation code.</p>
          <p>Adaption Adaptive Data was run once on the training set (20 credits). Its output changed 38% of verdicts and wrote line numbers as text, so only 1 of 2,000 rows passed validation and it was not used. Details: <span className="mono">docs/adaptive_data_experiment.md</span>.</p>
        </Section>
        <Section title="Evaluation methodology">
          <p>Macro-F1 across the three verdicts, evidence accuracy (right lines, verbatim quotes), valid-JSON rate, insufficient-evidence F1, and the gap between known-source and unseen-source tests. Unparseable outputs count as errors and stay in the denominator. The app re-scores every recorded answer itself. Results appear only after runs complete.</p>
        </Section>
        <Section id="contract" title="Output contract">
          <p>All arms and the demo analyzer produce the same JSON, validated by <span className="mono">sentinel.schema.check_contract</span>:</p>
          <Code>{CONTRACT}</Code>
        </Section>
        <Section title="Technology stack">
          <ul className="grid grid-cols-2 gap-1.5">{['Python 3.13 · pandas · scikit-learn', 'FastAPI · Uvicorn · Pydantic', 'SQLite (local) · Supabase Postgres (ready)', 'React 19 · TypeScript · Vite', 'Tailwind CSS 4 · Recharts · lucide', 'pytest · Vitest', 'Qwen3.5-2B · LoRA (PEFT) on Kaggle T4', 'Adaption Adaptive Data (tested, rejected)'].map(t => <li key={t} className="rounded-md border border-line bg-surface-2/50 px-2.5 py-1.5 text-xs">{t}</li>)}</ul>
        </Section>
        <Section title="Links">
          <ul className="space-y-2">
            <li className="flex items-center gap-2"><GitBranch size={15} /><a href="https://github.com/amberley25/SentinelAI" target="_blank" rel="noreferrer" className="text-violet hover:underline">github.com/amberley25/SentinelAI</a><span className="text-xs text-ink-3">(private)</span></li>
            <li className="flex items-center gap-2"><span className="w-[15px] text-center">🤗</span><span>Hugging Face model</span><StatusPill status="pending" /><span className="text-xs text-ink-3">uploaded privately; public after owner approval</span></li>
            <li className="flex items-center gap-2"><span className="w-[15px] text-center">K</span><span>Kaggle notebook</span><StatusPill status="pending" /></li>
          </ul>
        </Section>
      </div>
    </>
  )
}
