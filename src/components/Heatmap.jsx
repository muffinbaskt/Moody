import { useState } from 'react'
import { fillFor, inkOn } from '../lib/score'
import { average, formatScore } from '../lib/stats'
import { formatDay, parseDayKey } from '../lib/dates'

/**
 * Categories × days grid of daily averages. Every cell prints its value, so
 * the grid doubles as the table view. Tap a cell for the check-in count.
 */
export default function Heatmap({ categories, days, byDay, today }) {
  const [sel, setSel] = useState(null)

  const cell = (cat, day) => average(byDay.get(day) ?? [], cat.id)
  const selInfo = sel && cell(sel.cat, sel.day)

  return (
    <div className="rounded-2xl bg-surface p-3">
      <table className="w-full table-fixed border-separate" style={{ borderSpacing: 2 }}>
        <thead>
          <tr>
            <th className="w-24" />
            {days.map((d) => (
              <th key={d} scope="col" className="pb-1 text-center text-[11px] font-normal text-ink-2">
                {parseDayKey(d).toLocaleDateString(undefined, { weekday: 'narrow' })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categories.map((cat) => (
            <tr key={cat.id}>
              <th scope="row" className="truncate pr-2 text-left text-xs font-normal text-ink-2">
                {cat.name}
              </th>
              {days.map((d) => {
                const v = cell(cat, d)
                const isSel = sel?.cat.id === cat.id && sel?.day === d
                if (d > today) return <td key={d} className="p-0"><div className="h-9 rounded bg-surface-2/40" /></td>
                return (
                  <td key={d} className="p-0">
                    <button
                      type="button"
                      onClick={() => setSel(isSel ? null : { cat, day: d })}
                      aria-label={`${cat.name}, ${formatDay(d)}: ${v ? `${formatScore(v.avg)} average` : 'no data'}`}
                      className={`tabular flex h-9 w-full items-center justify-center rounded text-xs font-semibold ${
                        v ? '' : 'border border-line text-ink-2/50'
                      } ${isSel ? 'outline-2 outline-offset-1 outline-ink' : ''}`}
                      style={v ? { background: fillFor(v.avg), color: inkOn(v.avg) } : undefined}
                    >
                      {v ? formatScore(Math.round(v.avg * 10) / 10) : ''}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 min-h-5 px-1 text-xs text-ink-2" aria-live="polite">
        {sel
          ? `${sel.cat.name} · ${formatDay(sel.day, { weekday: 'short', month: 'short', day: 'numeric' })}: ${
              selInfo ? `${formatScore(Math.round(selInfo.avg * 10) / 10)} avg from ${selInfo.n} check-in${selInfo.n > 1 ? 's' : ''}` : 'no check-ins'
            }`
          : 'Daily averages · tap a cell for details'}
      </p>
    </div>
  )
}
