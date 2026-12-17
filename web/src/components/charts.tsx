import type { ReactNode } from 'react'
import { useChart } from '../lib/theme'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts'

// Dark-mode categorical slots (validated reference palette, dark steps). Fixed order, never cycled.
export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
export const ARM_COLOR: Record<string, string> = { A: '#8a93a3', B: '#6d9eeb', C: '#9887ef' }
const axis = (c: ReturnType<typeof useChart>) => ({ stroke: c.axis, tick: { fill: c.tick, fontSize: 11 }, tickLine: false })
const grid = (c: ReturnType<typeof useChart>) => <CartesianGrid stroke={c.grid} strokeDasharray="0" vertical={false} />

export function ChartTooltip({ active, payload, label, unit }: { active?: boolean; payload?: { name: string; value: number; color: string; payload?: Record<string, unknown> }[]; label?: string | number; unit?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md border border-line-strong bg-surface-2 px-3 py-2 text-xs shadow-lg">
      {label !== undefined && <div className="mb-1 font-medium text-ink">{label}</div>}
      {payload.map(p => (
        <div key={p.name} className="flex items-center gap-2 text-ink-2">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          <span>{p.name}</span><span className="ml-auto pl-3 font-medium tabular-nums text-ink">{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}{unit}</span>
        </div>
      ))}
    </div>
  )
}

const legendEl = (c: ReturnType<typeof useChart>) => <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: c.tickStrong, paddingTop: 8 }} />

export function HBar({ data, x, y, color = SERIES[0], height = 260, colors, unit }: { data: object[]; x: string; y: string; color?: string; height?: number; colors?: string[]; unit?: string }) {
  const c = useChart(), AXIS = axis(c), GRID = grid(c), legend = legendEl(c)
  void AXIS; void GRID; void legend
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 4, right: 24, top: 4, bottom: 4 }} barCategoryGap={6}>
        <CartesianGrid stroke={c.grid} horizontal={false} />
        <XAxis type="number" {...AXIS} allowDecimals={false} />
        <YAxis type="category" dataKey={y} {...AXIS} width={150} tick={{ fill: c.tickStrong, fontSize: 11.5 }} />
        <Tooltip cursor={{ fill: 'rgb(255 255 255 / 0.03)' }} content={<ChartTooltip unit={unit} />} />
        <Bar dataKey={x} name={String(x)} fill={color} radius={[0, 4, 4, 0]} maxBarSize={18}>
          {colors && data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function StackedBar({ data, x, series, height = 280, horizontal }: { data: object[]; x: string; series: { key: string; name: string; color: string }[]; height?: number; horizontal?: boolean }) {
  const c = useChart(), AXIS = axis(c), GRID = grid(c), legend = legendEl(c)
  void AXIS; void GRID; void legend
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: 4, right: 16, top: 8, bottom: 4 }} barCategoryGap="22%">
        {horizontal ? <CartesianGrid stroke={c.grid} horizontal={false} /> : GRID}
        {horizontal ? <XAxis type="number" {...AXIS} /> : <XAxis dataKey={x} {...AXIS} />}
        {horizontal ? <YAxis type="category" dataKey={x} {...AXIS} width={170} tick={{ fill: c.tickStrong, fontSize: 11.5 }} /> : <YAxis {...AXIS} allowDecimals={false} />}
        <Tooltip cursor={{ fill: 'rgb(255 255 255 / 0.03)' }} content={<ChartTooltip />} />
        {legend}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} stackId="a" fill={s.color} stroke={c.surface} strokeWidth={1}
            radius={i === series.length - 1 ? (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0} maxBarSize={horizontal ? 18 : 48} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

function WrapTick({ x, y, payload, fill }: { x?: number; y?: number; payload?: { value: string }; fill: string }) {
  const words = String(payload?.value ?? '').split(' ')
  const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words
  return <text x={x} y={y} textAnchor="middle" fill={fill} fontSize={11}>{lines.map((l, i) => <tspan key={i} x={x} dy={i === 0 ? 12 : 13}>{l}</tspan>)}</text>
}

export function GroupedBar({ data, x, series, height = 280, domain, unit, wrap }: { data: object[]; x: string; series: { key: string; name: string; color: string }[]; height?: number; domain?: [number, number]; unit?: string; wrap?: boolean }) {
  const c = useChart(), AXIS = axis(c), GRID = grid(c), legend = legendEl(c)
  void AXIS; void GRID; void legend
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 4 }} barGap={3} barCategoryGap="24%">
        {GRID}
        <XAxis dataKey={x} {...AXIS} interval={0} height={wrap ? 34 : 30} tick={wrap ? <WrapTick fill={c.tick} /> : AXIS.tick} />
        <YAxis {...AXIS} domain={domain} />
        <Tooltip cursor={{ fill: 'rgb(255 255 255 / 0.03)' }} content={<ChartTooltip unit={unit} />} />
        {legend}
        {series.map(s => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={28} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}

export function Trend({ data, x, series, height = 260, area, domain }: { data: object[]; x: string; series: { key: string; name: string; color: string; dashed?: boolean }[]; height?: number; area?: boolean; domain?: [number, number] }) {
  const c = useChart(), AXIS = axis(c), GRID = grid(c), legend = legendEl(c)
  void AXIS; void GRID; void legend
  if (area) return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 4 }}>
        <defs>{series.map(s => (
          <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity={0.35} /><stop offset="1" stopColor={s.color} stopOpacity={0} /></linearGradient>
        ))}</defs>
        {GRID}
        <XAxis dataKey={x} {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} allowDecimals={false} domain={domain} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: c.axis }} />
        {legend}
        {series.map(s => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} fill={`url(#g-${s.key})`} stackId="1" />)}
      </AreaChart>
    </ResponsiveContainer>
  )
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 4 }}>
        {GRID}
        <XAxis dataKey={x} {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} domain={domain} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: c.axis }} />
        {legend}
        {series.map(s => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} dot={{ r: 3, strokeWidth: 0, fill: s.color }} activeDot={{ r: 5 }} />)}
      </LineChart>
    </ResponsiveContainer>
  )
}

export function Donut({ data, height = 220, center }: { data: { name: string; value: number; color: string }[]; height?: number; center?: ReactNode }) {
  const c = useChart(), AXIS = axis(c), GRID = grid(c), legend = legendEl(c)
  void AXIS; void GRID; void legend
  const total = data.reduce((a, d) => a + d.value, 0)
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative w-full max-w-[240px]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="94%" paddingAngle={2} stroke={c.surface} strokeWidth={2}>
              {data.map(d => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        {center && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
      </div>
      <ul className="w-full space-y-2 text-sm">
        {data.map(d => (
          <li key={d.name} className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
            <span className="text-ink-2">{d.name}</span>
            <span className="ml-auto tabular-nums text-ink">{d.value.toLocaleString()}</span>
            <span className="w-12 text-right text-xs tabular-nums text-ink-3">{total ? ((100 * d.value) / total).toFixed(1) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Confusion matrix heat grid (rows = gold, cols = predicted). */
export function Confusion({ labels, matrix, sample, cols }: { labels: string[]; matrix: number[][]; sample?: boolean; cols?: string[] }) {
  const c = useChart(), AXIS = axis(c), GRID = grid(c), legend = legendEl(c)
  void AXIS; void GRID; void legend
  const colLabels = cols ?? labels
  const max = Math.max(1, ...matrix.flat())
  return (
    <div className="overflow-x-auto">
      <table className="mx-auto border-separate border-spacing-1 text-xs">
        <thead>
          <tr><th /><th colSpan={colLabels.length} className="label pb-1 text-center">Predicted</th></tr>
          <tr><th className="label pr-2 text-right">Gold</th>{colLabels.map(l => <th key={l} className="px-1 pb-1 font-medium text-ink-2">{l}</th>)}</tr>
        </thead>
        <tbody>
          {matrix.map((row, i) => (
            <tr key={i}>
              <th className="pr-2 text-right font-medium text-ink-2">{labels[i]}</th>
              {row.map((v, j) => {
                const a = v / max
                return (
                  <td key={j} title={`${labels[i]} → ${colLabels[j]}: ${v}`} className="h-14 w-20 rounded-md text-center font-semibold tabular-nums"
                    style={{ background: `rgb(${labels[i] === colLabels[j] ? c.good : c.bad} / ${0.08 + a * 0.6})`, color: a > 0.55 ? c.cellTextStrong : c.cellText, outline: sample ? '1px dashed #e3a33b55' : undefined }}>
                    {v}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
