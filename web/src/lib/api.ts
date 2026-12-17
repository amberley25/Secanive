import { useCallback, useEffect, useRef, useState } from 'react'

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

let accessToken: string | null = null
// Last response per path: a page you return to shows its data at once while it refreshes. Cleared whenever the signed-in user (token) changes.
const cache = new Map<string, unknown>()
/** Set by the auth provider: signed-in requests use the user's Supabase history (row-level security). */
export function setAccessToken(t: string | null) { if (t !== accessToken) cache.clear(); accessToken = t }

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  const headers = new Headers(init?.headers)
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  try {
    res = await fetch(`/api${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0, 'Cannot reach the SentinelAI API. Is the backend running on port 8000?')
  }
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') msg = body.detail
      else if (Array.isArray(body?.detail)) msg = body.detail.map((d: { msg: string }) => d.msg).join('; ')
    } catch { /* not JSON */ }
    throw new ApiError(res.status, msg)
  }
  return res.json() as Promise<T>
}

export const api = {
  get: <T,>(p: string) => request<T>(p),
  post: <T,>(p: string, body?: unknown) =>
    request<T>(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }),
  upload: <T,>(p: string, file: File, fields: Record<string, string> = {}) => {
    const fd = new FormData()
    fd.append('file', file)
    for (const [k, v] of Object.entries(fields)) fd.append(k, v)
    return request<T>(p, { method: 'POST', body: fd })
  },
  del: <T,>(p: string) => request<T>(p, { method: 'DELETE' }),
}

export const DATASET = 'astraea-sentinel-v1'

export interface AsyncState<T> { data: T | undefined; error: ApiError | undefined; loading: boolean; reload: () => void }

const key = (p: string) => `${accessToken ? 'u' : 'a'}:${p}`
export function clearApiCache() { cache.clear() }

/** GET with loading/error state. Re-fetches when `path` changes; pass null to skip. */
export function useApi<T>(path: string | null): AsyncState<T> {
  const [data, setData] = useState<T | undefined>(() => (path === null ? undefined : cache.get(key(path)) as T | undefined))
  const [error, setError] = useState<ApiError>()
  const [loading, setLoading] = useState(path !== null)
  const [tick, setTick] = useState(0)
  const seq = useRef(0)
  useEffect(() => {
    if (path === null) { setLoading(false); return }
    const my = ++seq.current
    setLoading(true); setError(undefined)
    if (cache.has(key(path))) setData(cache.get(key(path)) as T)
    const k = key(path)
    api.get<T>(path)
      .then(d => { cache.set(k, d); if (my === seq.current) setData(d) })
      .catch(e => { if (my === seq.current) setError(e instanceof ApiError ? e : new ApiError(0, String(e))) })
      .finally(() => { if (my === seq.current) setLoading(false) })
  }, [path, tick])
  const reload = useCallback(() => setTick(t => t + 1), [])
  return { data, error, loading, reload }
}
