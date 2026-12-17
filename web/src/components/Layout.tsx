import clsx from 'clsx'
import { Activity, BarChart3, BookOpen, Boxes, Database, FlaskConical, Gauge, LayoutDashboard, Menu, Microscope, Moon, Radar, Search, ShieldHalf, Sun, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useApi } from '../lib/api'
import type { Experiment, Family, Model, Page, WindowBrief } from '../lib/types'
import { VerdictBadge } from './ui'
import { AccountButton } from './Account'
import { useTheme } from '../lib/theme'
import UserManual from './UserManual'

export const NAV = [
  { group: 'Operate', items: [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/analyze', label: 'Event Analysis', icon: Activity },
    { to: '/threats', label: 'Threat Intelligence', icon: Radar },
    { to: '/evidence', label: 'Evidence Explorer', icon: Microscope },
  ] },
  { group: 'Data & Models', items: [
    { to: '/datasets', label: 'Dataset Management', icon: Database },
    { to: '/models', label: 'Model Laboratory', icon: Boxes },
    { to: '/experiments', label: 'Training & Experiments', icon: FlaskConical },
    { to: '/evaluation', label: 'Evaluation', icon: Gauge },
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  ] },
  { group: 'Project', items: [{ to: '/about', label: 'About & Docs', icon: BookOpen }] },
]

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <div className="grid h-8 w-8 place-items-center rounded-md border border-line-strong bg-surface-2 text-violet">
        <ShieldHalf size={17} strokeWidth={2.2} />
      </div>
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-[0.08em]">SECA<span className="text-violet">NIVE</span></div>
        <div className="text-[10.5px] text-ink-3">Evidence-aware triage</div>
      </div>
    </div>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const status = useApi<{ analyzer: { mode: string }; live_model: { state: string; arm: string | null }; recorded_predictions: { arm: string; split: string }[] }>('/status')
  return (
    <nav aria-label="Main" className="flex h-full flex-col gap-6 px-3 py-5">
      <Brand />
      <div className="flex-1 space-y-6 overflow-y-auto">
        {NAV.map(g => (
          <div key={g.group}>
            <div className="label mb-2 px-3 !text-[10px]">{g.group}</div>
            <ul className="space-y-0.5">
              {g.items.map(it => (
                <li key={it.to}>
                  <NavLink to={it.to} end={it.to === '/'} onClick={onNavigate}
                    className={({ isActive }) => clsx('focus-ring group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition',
                      isActive ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink')}>
                    {({ isActive }) => (<>
                      {isActive && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-violet" />}
                      <it.icon size={16} className={isActive ? 'text-violet' : 'text-ink-3 group-hover:text-ink-2'} />{it.label}
                    </>)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-line bg-surface-2/60 p-3 text-xs">
        <div className="flex items-center gap-2 font-medium text-ink">
          <span className={clsx('h-2 w-2 rounded-full', status.error ? 'bg-mal' : status.data ? 'bg-ben' : 'bg-pending')} />
          {status.error ? 'API offline' : status.data ? 'API connected' : 'Connecting…'}
        </div>
        <p className="mt-1 leading-relaxed text-ink-3">Live analyzer: <span className="text-violet">{status.data?.live_model.state === 'ready' ? `model (arm ${status.data.live_model.arm})` : 'demo rules'}</span>. Training disabled. {(() => { const t = (status.data?.recorded_predictions ?? []).filter(r => r.split !== 'dev'); return t.length ? `Recorded model results: ${[...new Set(t.map(r => r.arm))].join(', ')}.` : 'Model results pending.' })()}</p>
      </div>
    </nav>
  )
}

interface SearchRes { families: Family[]; models: Model[]; experiments: Experiment[]; windows: Page<WindowBrief> }

function GlobalSearch() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [deb, setDeb] = useState('')
  const nav = useNavigate()
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { const t = setTimeout(() => setDeb(q.trim()), 220); return () => clearTimeout(t) }, [q])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus() } if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [])
  const res = useApi<SearchRes>(deb.length >= 2 ? `/search?q=${encodeURIComponent(deb)}` : null)
  const pages = NAV.flatMap(g => g.items).filter(p => deb && p.label.toLowerCase().includes(deb.toLowerCase()))
  const go = (to: string) => { nav(to); setOpen(false); setQ('') }
  const d = res.data
  const empty = d && !pages.length && !d.families.length && !d.models.length && !d.experiments.length && !d.windows.total
  return (
    <div className="relative w-full max-w-xl">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
      <input ref={ref} value={q} onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search windows, IPs, techniques…" aria-label="Global search" className="input !rounded-full !py-2 pl-9 pr-4 xl:pr-16" />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface-1 px-1.5 text-[10px] text-ink-3 xl:block">Ctrl K</kbd>
      {open && deb.length >= 2 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-line-strong bg-surface-1 p-2 shadow-2xl">
          {res.loading && !d && <p className="px-3 py-2 text-xs text-ink-3">Searching…</p>}
          {res.error && <p className="px-3 py-2 text-xs text-mal">{res.error.message}</p>}
          {empty && <p className="px-3 py-2 text-xs text-ink-3">No matches for “{deb}”.</p>}
          {pages.length > 0 && <Group title="Pages">{pages.map(p => <Item key={p.to} onClick={() => go(p.to)}><p.icon size={14} className="text-ink-3" />{p.label}</Item>)}</Group>}
          {d && d.families.length > 0 && <Group title="Threat families">{d.families.map(f => <Item key={f.id} onClick={() => go(`/threats?family=${f.id}`)}><span className="text-ink">{f.title}</span><span className="ml-auto text-[11px] text-ink-3">{f.technique}</span></Item>)}</Group>}
          {d && d.windows.total > 0 && <Group title={`Dataset windows · ${d.windows.total.toLocaleString()} matches`}>
            {d.windows.items.map(w => <Item key={w.window_id} onClick={() => go(`/evidence/${w.window_id}`)}><span className="mono text-ink">{w.window_id}</span><span className="truncate text-xs text-ink-3">{w.preview}</span><span className="ml-auto"><VerdictBadge v={w.verdict} /></span></Item>)}
            {d.windows.total > d.windows.items.length && <Item onClick={() => go(`/evidence?q=${encodeURIComponent(deb)}`)}><span className="text-xs text-violet">See all {d.windows.total.toLocaleString()} in Evidence Explorer →</span></Item>}
          </Group>}
          {d && d.models.length > 0 && <Group title="Models">{d.models.map(m => <Item key={m.id} onClick={() => go('/models')}>{m.name}<span className="ml-auto text-[11px] text-ink-3">{m.status.replace(/_/g, ' ')}</span></Item>)}</Group>}
          {d && d.experiments.length > 0 && <Group title="Experiments">{d.experiments.map(e => <Item key={e.id} onClick={() => go('/experiments')}>{e.name}<span className="ml-auto text-[11px] text-ink-3">{e.status}</span></Item>)}</Group>}
        </div>
      )}
    </div>
  )
}
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="py-1"><div className="label px-3 py-1.5 !text-[10px]">{title}</div>{children}</div>
const Item = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) =>
  <button onMouseDown={e => e.preventDefault()} onClick={onClick} className="focus-ring flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink-2 hover:bg-surface-3">{children}</button>

export default function Layout() {
  const [mobile, setMobile] = useState(false)
  const loc = useLocation()
  useEffect(() => { setMobile(false); window.scrollTo?.({ top: 0 }) }, [loc.pathname])
  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-line bg-surface-1 lg:block"><Sidebar /></aside>
      {mobile && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobile(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-line bg-surface-1 shadow-2xl">
            <button className="absolute right-3 top-4 rounded p-1 text-ink-3 hover:text-ink" aria-label="Close menu" onClick={() => setMobile(false)}><X size={18} /></button>
            <Sidebar onNavigate={() => setMobile(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-line bg-bg px-4 py-3 md:px-8">
          <button className="rounded-lg p-1.5 text-ink-2 hover:bg-surface-2 lg:hidden" aria-label="Open menu" onClick={() => setMobile(true)}><Menu size={19} /></button>
          <GlobalSearch />
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <span title="Pasted logs are analysed by demo rules unless a model is loaded" className="hidden items-center gap-1.5 whitespace-nowrap rounded border border-demo/35 bg-demo/10 px-2.5 py-1 text-[11px] font-medium text-demo xl:inline-flex"><FlaskConical size={12} />Pasted logs: demo rules</span>
            <span className="whitespace-nowrap rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-ink-3">dataset v1-frozen</span>
          </div>
          <div className="ml-auto flex items-center gap-2 md:ml-0"><ThemeToggle /><AccountButton /></div>
        </header>
        <main id="main" className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto max-w-[1400px] pb-12"><Outlet /></div>
        </main>
        <UserManual />
      </div>
    </div>
  )
}

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const light = theme === 'light'
  return (
    <button type="button" role="switch" aria-checked={light} aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
      title={light ? 'Light theme (click for dark)' : 'Dark theme (click for light)'} onClick={toggle}
      className="focus-ring relative inline-flex h-7 w-[52px] shrink-0 items-center rounded-full border border-line-strong bg-surface-2 transition">
      {light ? <Moon size={12} className="absolute left-[8px] text-ink-3" /> : <Sun size={12} className="absolute right-[8px] text-ink-3" />}
      <span className={clsx('absolute top-[3px] grid h-5 w-5 place-items-center rounded-full border border-line-strong bg-surface-1 text-violet shadow-sm transition-transform', light ? 'translate-x-[27px]' : 'translate-x-[3px]')}>
        {light ? <Sun size={12} /> : <Moon size={12} />}
      </span>
    </button>
  )
}
