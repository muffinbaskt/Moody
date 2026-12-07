import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatScore } from '../lib/stats'

const H = 120
const PAD = { left: 22, right: 10, top: 10, bottom: 22 }
const SERIES = 'var(--color-accent)'
const SURFACE = 'var(--color-surface)'
const GRID = 'var(--color-line)'

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    setWidth(el.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

/**
 * Single-series 1–5 line chart, built for small multiples (title names the
 * series, so no legend). Null y values break the line. Tap/hover a point for details.
 *
 * points: [{ x, y|null, title, detail }]
 * xTicks: [{ x, label }]
 */
export default function LineChart({ title, points, xMin, xMax, xTicks, ariaLabel }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)

  // Tapping anywhere outside the chart dismisses the tooltip.
  useEffect(() => {
    if (!active) return
    const close = (e) => !ref.current?.contains(e.target) && setActive(null)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [active, ref])

  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = H - PAD.top - PAD.bottom
  const sx = (x) => PAD.left + (xMax === xMin ? plotW / 2 : ((x - xMin) / (xMax - xMin)) * plotW)
  const sy = (y) => PAD.top + ((5 - y) / 4) * plotH

  // Split into runs of consecutive non-null points.
  const runs = []
  let run = []
  for (const p of points) {
    if (p.y === null) {
      if (run.length) runs.push(run)
      run = []
    } else run.push(p)
  }
  if (run.length) runs.push(run)

  const real = points.filter((p) => p.y !== null)

  function pick(clientX) {
    if (!real.length) return
    const rect = ref.current.getBoundingClientRect()
    const x = clientX - rect.left
    let best = real[0]
    for (const p of real) if (Math.abs(sx(p.x) - x) < Math.abs(sx(best.x) - x)) best = p
    setActive(best)
  }

  const activeX = active ? sx(active.x) : 0
  const tipLeft = Math.min(Math.max(activeX, 70), width - 70)

  return (
    <figure className="rounded-2xl bg-surface p-3">
      <figcaption className="mb-1 flex items-baseline justify-between px-1">
        <span className="font-semibold">{title}</span>
        {real.length > 0 && (
          <span className="text-xs text-ink-2">
            avg {formatScore(real.reduce((s, p) => s + p.y, 0) / real.length)}
          </span>
        )}
      </figcaption>
      <div ref={ref} className="relative" onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label={ariaLabel ?? `${title} chart`} className="block touch-pan-y">
            {[1, 2, 3, 4, 5].map((y) => (
              <g key={y}>
                <line x1={PAD.left} x2={width - PAD.right} y1={sy(y)} y2={sy(y)} stroke={GRID} strokeWidth="1" />
                {y % 2 === 1 && (
                  <text x={PAD.left - 8} y={sy(y)} dy="0.32em" textAnchor="end" className="tabular fill-ink-2 text-[11px]">
                    {y}
                  </text>
                )}
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={t.x} x={sx(t.x)} y={H - 6} textAnchor="middle" className="fill-ink-2 text-[11px]">
                {t.label}
              </text>
            ))}

            {active && <line x1={activeX} x2={activeX} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--color-ink-2)" strokeWidth="1" />}

            {runs.map((r, i) =>
              r.length > 1 ? (
                <polyline
                  key={i}
                  points={r.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')}
                  fill="none"
                  stroke={SERIES}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null,
            )}
            {real.map((p) => (
              <circle
                key={p.x}
                cx={sx(p.x)}
                cy={sy(p.y)}
                r={active === p ? 6 : 4}
                fill={SERIES}
                stroke={SURFACE}
                strokeWidth="2"
              />
            ))}

            {/* Hit area larger than the marks */}
            <rect
              x={0}
              y={0}
              width={width}
              height={H}
              fill="transparent"
              onPointerDown={(e) => pick(e.clientX)}
              onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && pick(e.clientX)}
            />
          </svg>
        )}
        {active && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left: tipLeft }}
          >
            <div className="text-ink-2">{active.title}</div>
            <div className="font-semibold text-ink">
              {formatScore(active.y)}
              {active.detail && <span className="font-normal text-ink-2"> · {active.detail}</span>}
            </div>
          </div>
        )}
      </div>
    </figure>
  )
}
