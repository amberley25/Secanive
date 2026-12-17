import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'sentinel-theme'
const Ctx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'dark', toggle: () => {} })

function initial(): Theme {
  try { const t = localStorage.getItem(KEY); if (t === 'light' || t === 'dark') return t } catch { /* storage blocked */ }
  return 'dark'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initial)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem(KEY, theme) } catch { /* storage blocked */ }
  }, [theme])
  return <Ctx.Provider value={{ theme, toggle: () => setTheme(t => (t === 'dark' ? 'light' : 'dark')) }}>{children}</Ctx.Provider>
}

export const useTheme = () => useContext(Ctx)

/** Colours SVG charts need as literal values (presentation attributes cannot read CSS variables). */
export const CHART = {
  dark: { axis: '#323a47', tick: '#717b8c', tickStrong: '#a7afbd', grid: '#242a34', surface: '#12151b', good: '109 158 235', bad: '229 83 75', cellText: '#a7afbd', cellTextStrong: '#ffffff' },
  light: { axis: '#c9ced7', tick: '#6b7482', tickStrong: '#4a5361', grid: '#e4e7ec', surface: '#ffffff', good: '47 111 214', bad: '201 60 55', cellText: '#4a5361', cellTextStrong: '#ffffff' },
} as const
export const useChart = () => CHART[useTheme().theme]
