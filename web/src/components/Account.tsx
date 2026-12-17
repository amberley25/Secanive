import clsx from 'clsx'
import { Cloud, HardDrive, Loader2, LogOut, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../lib/auth'

export function AccountButton() {
  const { enabled, ready, session, signOut, publicDemo } = useAuth()
  const [open, setOpen] = useState(false)
  const local = <span title={publicDemo ? 'Public demo: analyses are not saved unless you sign in' : 'Signed out: your analyses are saved only in the local database on this machine'} className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-ink-3 lg:inline-flex"><HardDrive size={12} />{publicDemo ? 'Not saved (public demo)' : 'Saving on this device'}</span>
  if (!ready) return null
  if (!enabled) return local
  if (session) return (
    <div className="flex items-center gap-2">
      <span title="Signed in: your analyses are saved to your SentinelAI account (Supabase), visible only to you" className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-cyan/30 bg-cyan/10 px-2.5 py-1 text-[11px] text-cyan sm:inline-flex"><Cloud size={12} />Synced · {session.user.email}</span>
      <button aria-label="Sign out" title="Sign out" onClick={signOut} className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink"><LogOut size={16} /></button>
    </div>
  )
  return (<>
    {local}
    <button onClick={() => setOpen(true)} className="btn-ghost whitespace-nowrap !px-2.5 !py-1 text-xs"><UserRound size={13} />Sign in</button>
    {open && <SignInDialog onClose={() => setOpen(false)} />}
  </>)
}

function SignInDialog({ onClose }: { onClose: () => void }) {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    const r = mode === 'in' ? await signIn(email, pw) : await signUp(email, pw)
    setBusy(false)
    if (r === null) onClose()
    else if (r === 'CHECK_EMAIL') { setMode('in'); setMsg({ kind: 'ok', text: 'Account created. Open the confirmation email and click the link (if it opens a localhost:3000 error page, that is expected: your account is still confirmed). Then sign in here with the same email and password.' }) }
    else setMsg({ kind: 'err', text: r })
  }
  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Sign in">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <form onSubmit={submit} className="card relative w-full max-w-sm !bg-surface-1 p-6">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-3 top-3 rounded p-1 text-ink-3 hover:text-ink"><X size={16} /></button>
        <h2 className="text-lg font-semibold">{mode === 'in' ? 'Sign in' : 'Create account'}</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">Signed in, your analyses are saved to the SentinelAI Supabase database, visible only to you. Signed out, they stay in the local database on this machine.</p>
        <div className="mt-5 space-y-3">
          <label className="block"><span className="label">Email</span><input className="input mt-1" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label className="block"><span className="label">Password</span><input className="input mt-1" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={pw} onChange={e => setPw(e.target.value)} /></label>
        </div>
        {msg && <p role="alert" className={clsx('mt-3 text-xs', msg.kind === 'err' ? 'text-mal' : 'text-ben')}>{msg.text}</p>}
        <button disabled={busy} className="btn-primary mt-5 w-full">{busy && <Loader2 size={14} className="animate-spin" />}{mode === 'in' ? 'Sign in' : 'Create account'}</button>
        <p className="mt-3 text-center text-xs text-ink-3">{mode === 'in' ? 'No account yet? ' : 'Have an account? '}
          <button type="button" className="text-violet hover:underline" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>{mode === 'in' ? 'Create one' : 'Sign in'}</button></p>
      </form>
    </div>, document.body)
}

export function StoreBadge({ store }: { store?: string }) {
  if (!store) return null
  return store === 'supabase'
    ? <span className="inline-flex items-center gap-1 text-[11px] text-cyan"><Cloud size={11} />Saved to your Supabase account</span>
    : <span className="inline-flex items-center gap-1 text-[11px] text-ink-3"><HardDrive size={11} />Saved in the local database</span>
}
