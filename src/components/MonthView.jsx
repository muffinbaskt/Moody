import { useState } from 'react'
import { useCheckins } from '../lib/hooks'
import { addDays, dayBounds, formatDay, parseDayKey } from '../lib/dates'
import { average, formatScore, groupByDay } from '../lib/stats'
import { SCORE_FILL, fillFor, inkOn } from '../lib/score'

const round1 = (v) => Math.round(v * 10) / 10

/**
 * A month calendar where each day is colored by its average for one category.
 * Values are printed in the cells, so it reads without color too.
 * Tap a day to open it in the Day view.
 */
export default function MonthView({ day, today, categories, allCategories, onPickDay }) {
  const first = `${day.slice(0, 7)}-01`
  const [y, m] = first.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const last = addDays(first, daysInMonth - 1)
  const [start] = dayBounds(first)
  const [, end] = dayBounds(last)
  const checkins = useCheckins(start, end)
  const [catId, setCatId] = useState(null)

  if (!checkins) return null
  if (checkins.length === 0) {
    return <div className="rounded-2xl bg-surface p-8 text-center text-ink-2">No check-ins this month.</div>
  }

  const byDay = groupByDay(checkins)
  // Active categories, plus removed ones that have ratings this month.
  const shown = allCategories.filter((c) => !c.archived || checkins.some((ci) => typeof ci.ratings?.[c.id] === 'number'))
  const cat = shown.find((c) => c.id === catId) ?? shown[0] ?? categories[0]
  const lead = (parseDayKey(first).getDay() + 6) % 7 // Monday-first blanks

  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="mb-3 text-sm text-ink-2">
          Month average · {checkins.length} check-in{checkins.length > 1 ? 's' : ''} on {byDay.size} day{byDay.size > 1 ? 's' : ''}
        </h2>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
          {shown.map((c) => {
            const a = average(checkins, c.id)
            return (
              <li key={c.id}>
                <div className="text-xs text-ink-2">{c.name}</div>
                <div className="text-2xl font-semibold">{a ? formatScore(round1(a.avg)) : '–'}</div>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="rounded-2xl bg-surface p-4">
        <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Category">
          {shown.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={c.id === cat.id}
              onClick={() => setCatId(c.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${c.id === cat.id ? 'bg-surface-2 font-semibold text-ink' : 'text-ink-2'}`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
            <span key={i} className="pb-1 text-[11px] text-ink-2">{l}</span>
          ))}
          {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const d = addDays(first, i)
            const a = average(byDay.get(d) ?? [], cat.id)
            const future = d > today
            if (future) {
              return <span key={d} className="flex aspect-square items-start justify-start rounded-lg p-1 text-[10px] text-ink-2/30">{i + 1}</span>
            }
            return (
              <button
                key={d}
                type="button"
                onClick={() => onPickDay(d)}
                aria-label={`${formatDay(d)}: ${a ? `${cat.name} ${formatScore(round1(a.avg))}` : 'no check-ins'}. Open day`}
                className={`relative flex aspect-square flex-col rounded-lg p-1 ${a ? '' : 'border border-line'} ${d === today ? 'outline-2 outline-offset-1 outline-ink-2' : ''}`}
                style={a ? { background: fillFor(a.avg), color: inkOn(a.avg) } : undefined}
              >
                <span className={`text-left text-[10px] leading-none ${a ? 'opacity-80' : 'text-ink-2'}`}>{i + 1}</span>
                {a && <span className="tabular m-auto text-sm font-semibold leading-none">{formatScore(round1(a.avg))}</span>}
              </button>
            )
          })}
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-ink-2">
          <span className="flex items-center gap-1" aria-hidden="true">
            {cat.low || 1}
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n} className="h-3 w-4 rounded-sm" style={{ background: SCORE_FILL[n] }} />
            ))}
            {cat.high || 5}
          </span>
          <span>Tap a day to open it</span>
        </div>
      </section>
    </div>
  )
}
