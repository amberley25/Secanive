import type { ReactNode } from 'react'

/** Wraps a chart that uses illustrative sample data with an unmissable watermark. */
export function SampleFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
        <span className="rotate-[-12deg] select-none rounded-md border-2 border-dashed border-ins/40 px-4 py-1 text-xl font-bold uppercase tracking-[0.25em] text-ins/30">Sample data</span>
      </div>
      <div className="opacity-80">{children}</div>
    </div>
  )
}
