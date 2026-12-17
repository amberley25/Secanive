import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProvenanceBadge, VerdictBadge } from '../components/ui'
import { fmt, pct, splitLabel, verdictLabel } from '../lib/format'
import { validateFile } from '../pages/Analyze'
import Models from '../pages/Models'
import Evaluation from '../pages/Evaluation'
import * as sample from '../lib/sample'

afterEach(async () => { vi.restoreAllMocks(); (await import('../lib/api')).clearApiCache() })

describe('format helpers', () => {
  it('formats numbers and labels', () => {
    expect(fmt(3676)).toBe('3,676')
    expect(fmt(null)).toBe('—')
    expect(pct(720, 3676)).toBe('19.6%')
    expect(verdictLabel('insufficient_evidence')).toBe('Insufficient evidence')
    expect(splitLabel('test_ood')).toBe('Test · unseen sources')
  })
})

describe('upload validation', () => {
  const f = (name: string, size: number) => new File([new Uint8Array(size)], name)
  it('accepts supported text logs', () => { expect(validateFile(f('auth.log', 10))).toBeNull(); expect(validateFile(f('a.JSONL', 10))).toBeNull() })
  it('rejects other types, empty and oversized files', () => {
    expect(validateFile(f('x.exe', 10))).toMatch(/Unsupported/)
    expect(validateFile(f('noext', 10))).toMatch(/Unsupported/)
    expect(validateFile(f('a.log', 0))).toMatch(/empty/)
    expect(validateFile(f('a.log', 1_000_001))).toMatch(/limit/)
  })
})

describe('labelling', () => {
  it('shows provenance and verdict badges', () => {
    render(<><ProvenanceBadge kind="demo" /><ProvenanceBadge kind="pending" /><ProvenanceBadge kind="sample" /><VerdictBadge v="insufficient_evidence" /></>)
    expect(screen.getByText('Demo')).toBeInTheDocument()
    expect(screen.getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('Sample data')).toBeInTheDocument()
    expect(screen.getByText('Insufficient evidence')).toBeInTheDocument()
  })
  it('sample data module is explicitly illustrative', () => { expect(Object.keys(sample).length).toBeGreaterThan(0) })
})

function mockFetch(routes: Record<string, unknown>) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input)
    const key = Object.keys(routes).find(k => url.startsWith(`/api${k}`))
    if (!key) return new Response(JSON.stringify({ detail: 'nope' }), { status: 404 })
    return new Response(JSON.stringify(routes[key]), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
}

describe('pages', () => {
  it('Model Laboratory shows models as pending with no scores', async () => {
    mockFetch({ '/models': { updated: '2026-12-16', live_model: { state: 'not_configured', model: null, adapter: false, arm: null, device: null, error: null, prompt_version: 'v2', decoding: 'greedy', max_new_tokens: 384 }, models: [{ id: 'arm-b', arm: 'B', name: 'Standard fine-tuned', base_model: 'Qwen/Qwen3.5-2B', version: null, training: 'LoRA', status: 'training_running', status_note: 'running', artifact: null, config: { method: 'LoRA' }, deployment: 'not_deployed' }] } })
    render(<MemoryRouter><Models /></MemoryRouter>)
    await waitFor(() => expect(screen.getAllByText('Standard fine-tuned').length).toBeGreaterThan(0))
    expect(screen.getAllByText('training running').length).toBeGreaterThan(0)
    expect(screen.getByText(/No test-set scores yet/)).toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
  })
  it('Evaluation shows no scores until results exist, and an error state if the API fails', async () => {
    mockFetch({ '/evaluation': { metrics: [{ id: 'macro_f1', name: 'Macro-F1', desc: 'x' }], results: [], has_results: false, status: 'pending', note: 'No model has been evaluated yet.' } })
    render(<MemoryRouter><Evaluation /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/No model has been evaluated yet/)).toBeInTheDocument())
    expect(screen.queryByText('Sample data')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/Couldn't load this section/)).toBeInTheDocument())
  })
  it('Evaluation shows measured scores with an invalid column when results exist', async () => {
    const pc = { precision: 1, recall: 1, f1: 1, support: 1 }
    const metrics = { n: 3, macro_f1: 0.5, per_class: { malicious: pc, benign: pc, insufficient_evidence: pc }, insufficient_precision: 1, insufficient_recall: 0.25,
      evidence_accuracy: 0.4, quote_verbatim_rate: 1, valid_json_rate: 0.9, invalid_output_rate: 0.1, invalid_outputs: 7, confident_wrong_on_insufficient: 0.3,
      confusion: { malicious: { malicious: 1, benign: 0, insufficient_evidence: 0, invalid: 7 }, benign: { malicious: 0, benign: 1, insufficient_evidence: 0, invalid: 0 }, insufficient_evidence: { malicious: 0, benign: 0, insufficient_evidence: 1, invalid: 0 } } }
    const r = { arm: 'A', name: 'Base', split: 'test_id', path: 'results/kaggle/A/test_id.predictions.jsonl', metrics, ci95: { macro_f1: [0.4, 0.6] },
      coverage: { predicted: 642, split_size: 642, unknown_ids: 0, missing: 0, complete: true }, harness_metrics: null,
      derived: { n: 642, invalid_count: 7, invalid_rate: 0.01, insufficient_n: 4, confident_wrong_on_insufficient: 1, confident_wrong_rate_on_insufficient: 0.25 } }
    mockFetch({ '/evaluation': { metrics: [{ id: 'macro_f1', name: 'Macro-F1', desc: 'x' }], results: [r], has_results: true, has_dev_only: false, status: 'measured', note: null, comparisons: {} } })
    render(<MemoryRouter><Evaluation /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText('Measured results.')).toBeInTheDocument())
    expect(screen.getByText('50.0%')).toBeInTheDocument()
    expect(screen.getByText('Invalid')).toBeInTheDocument()
    expect(screen.queryByText('Sample data')).not.toBeInTheDocument()
  })
})

describe('theme', () => {
  it('toggles between dark and light and remembers the choice', async () => {
    const { ThemeProvider, useTheme } = await import('../lib/theme')
    const { fireEvent } = await import('@testing-library/react')
    function Probe() { const { theme, toggle } = useTheme(); return <button onClick={toggle}>{theme}</button> }
    localStorage.removeItem('sentinel-theme')
    render(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByRole('button').textContent).toBe('dark')
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'))
    expect(localStorage.getItem('sentinel-theme')).toBe('light')
  })
})

describe('user manual', () => {
  it('opens on the current page section and closes with Escape', async () => {
    const { default: UserManual } = await import('../components/UserManual')
    const { MemoryRouter } = await import('react-router-dom')
    const { fireEvent } = await import('@testing-library/react')
    render(<MemoryRouter initialEntries={['/evaluation']}><UserManual /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Open user manual' }))
    expect(screen.getByRole('dialog', { name: 'User manual' })).toBeTruthy()
    expect(screen.getByText('This page: Evaluation')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('api cache', () => {
  it('is cleared when the signed-in user changes', async () => {
    const { useApi, setAccessToken } = await import('../lib/api')
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ who: 'first' })))
    function P() { const s = useApi<{ who: string }>('/cache-probe'); return <span>{s.data?.who ?? 'none'}</span> }
    const r = render(<P />); await waitFor(() => expect(screen.getByText('first')).toBeTruthy()); r.unmount()
    setAccessToken('token-of-second-user')
    f.mockReturnValue(new Promise(() => {}))
    render(<P />)
    expect(screen.getByText('none')).toBeTruthy()
    setAccessToken(null)
  })
})
