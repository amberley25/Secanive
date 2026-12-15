import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProvenanceBadge, VerdictBadge } from '../components/ui'
import { fmt, pct, splitLabel, verdictLabel } from '../lib/format'
import { validateFile } from '../pages/Analyze'
import Models from '../pages/Models'
import Evaluation from '../pages/Evaluation'
import * as sample from '../lib/sample'

afterEach(() => vi.restoreAllMocks())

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
    mockFetch({ '/models': { updated: '2026-12-15', models: [{ id: 'arm-b', arm: 'B', name: 'Standard fine-tuned', base_model: 'Qwen/Qwen3.5-0.8B', version: null, training: 'planned', status: 'not_trained', status_note: 'paused', artifact: null, config: { method: 'LoRA' }, deployment: 'not_deployed' }] } })
    render(<MemoryRouter><Models /></MemoryRouter>)
    await waitFor(() => expect(screen.getAllByText('Standard fine-tuned').length).toBeGreaterThan(0))
    expect(screen.getAllByText('not trained').length).toBeGreaterThan(0)
    expect(screen.getByText(/No trained artifacts yet/)).toBeInTheDocument()
  })
  it('Evaluation shows no scores until results exist, and an error state if the API fails', async () => {
    mockFetch({ '/evaluation': { metrics: [{ id: 'macro_f1', name: 'Macro-F1', desc: 'x' }], results: [], has_results: false, status: 'pending', note: 'No model has been evaluated yet.' } })
    render(<MemoryRouter><Evaluation /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/No model has been evaluated yet/)).toBeInTheDocument())
    expect(screen.queryByText('Sample data')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/Couldn't load this section/)).toBeInTheDocument())
  })
})
