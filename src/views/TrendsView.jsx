import { useMemo, useState } from 'react'
import LineChart from '../components/LineChart'
import Heatmap from '../components/Heatmap'
import CheckinCard from '../components/CheckinCard'
import Patterns from '../components/Patterns'
import MonthView from '../components/MonthView'
import Journal from '../components/Journal'
import { Icon } from '../components/Icon'
import { useCategories, useCheckins } from '../lib/hooks'
import { addDays, dayBounds, dayKey, formatDay, formatTime, parseDayKey, relativeDay, startOfWeek, weekDays } from '../lib/dates'
import { average, groupByDay, ratingOf } from '../lib/stats'

export default function TrendsView() {
  const [mode, setMode] = useState('day')
  const [day, setDay] = useState(dayKey())
  const today = dayKey()

  const canGoForward =
    mode === 'day' ? day < today : mode === 'week' ? startOfWeek(day) < startOfWeek(today) : day.slice(0, 7) < today.slice(0, 7)
  const go = (dir) => {
    const next = mode === 'day' ? addDays(day, dir) : mode === 'week' ? addDays(day, 7 * dir) : shiftMonth(day, dir)
    setDay(next > today ? today : next)
  }
  const title = mode === 'day' ? dayTitle(day, today) : mode === 'week' ? weekTitle(day, today) : monthTitle(day, today)

  return (
    <div>
      <header className="mb-4">
        <h1 className="mb-3 text-2xl font-bold">Trends</h1>
        <div className="flex rounded-full bg-surface p-1 text-sm" role="tablist">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`flex-1 rounded-full px-1 py-1.5 ${mode === m.id ? 'bg-surface-2 font-semibold text-ink' : 'text-ink-2'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </header>

      {mode === 'patterns' ? (
        <WithCategories render={(cats) => <Patterns categories={cats.active} />} />
      ) : mode === 'notes' ? (
        <WithCategories render={(cats) => <Journal categories={cats.active} allCategories={cats.all} />} />
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between rounded-2xl bg-surface px-2 py-1">
            <button type="button" aria-label={`Previous ${mode}`} onClick={() => go(-1)} className="rounded-full p-2.5 active:bg-surface-2">
              <Icon name="left" />
            </button>
            <span className="font-semibold">{title}</span>
            <button
              type="button"
              aria-label={`Next ${mode}`}
              disabled={!canGoForward}
              onClick={() => go(1)}
              className="rounded-full p-2.5 active:bg-surface-2 disabled:opacity-25"
            >
              <Icon name="right" />
            </button>
          </div>

          {mode === 'day' ? (
            <DayView day={day} />
          ) : mode === 'week' ? (
            <WeekView monday={startOfWeek(day)} today={today} />
          ) : (
            <WithCategories
              render={(cats) => (
                <MonthView
                  day={day}
                  today={today}
                  categories={cats.active}
                  allCategories={cats.all}
                  onPickDay={(d) => {
                    setDay(d)
                    setMode('day')
                  }}
                />
              )}
            />
          )}
        </>
      )}
    </div>
  )
}

const MODES = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'patterns', label: 'Patterns' },
  { id: 'notes', label: 'Notes' },
]

function WithCategories({ render }) {
  const cats = useAllCategories()
  return cats && render(cats)
}

/** Same day-of-month in another month (clamped), as a day key. */
function shiftMonth(day, n) {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(y, m - 1 + n + 1, 0).getDate()
  const t = new Date(y, m - 1 + n, Math.min(d, last))
  return dayKey(t)
}

function monthTitle(day, today) {
  if (day.slice(0, 7) === today.slice(0, 7)) return 'This month'
  return parseDayKey(day).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

function dayTitle(day, today) {
  const rel = relativeDay(day, today)
  return rel === 'Today' || rel === 'Yesterday' ? `${rel}, ${formatDay(day, { month: 'short', day: 'numeric' })}` : formatDay(day)
}

function weekTitle(day, today) {
  const mon = startOfWeek(day)
  if (mon === startOfWeek(today)) return 'This week'
  if (mon === startOfWeek(addDays(today, -7))) return 'Last week'
  const fmt = (k) => formatDay(k, { month: 'short', day: 'numeric' })
  return `${fmt(mon)} – ${fmt(addDays(mon, 6))}`
}

function useAllCategories() {
  const all = useCategories({ includeArchived: true })
  return useMemo(() => {
    if (!all) return null
    return { all, active: all.filter((c) => !c.archived) }
  }, [all])
}

/** Categories worth charting: active ones, plus archived ones with data in range. */
function chartable(cats, checkins) {
  return cats.all.filter((c) => !c.archived || checkins.some((ci) => ratingOf(ci, c.id) !== null))
}

function Empty({ children }) {
  return <div className="rounded-2xl bg-surface p-8 text-center text-ink-2">{children}</div>
}

function DayView({ day }) {
  const [start, end] = dayBounds(day)
  const checkins = useCheckins(start, end)
  const cats = useAllCategories()
  if (!checkins || !cats) return null
  if (checkins.length === 0) return <Empty>No check-ins this day.</Empty>

  const shown = chartable(cats, checkins)
  const hourTicks = [0, 6, 12, 18, 24].map((h) => ({
    x: start + h * 3_600_000,
    label: h === 0 || h === 24 ? '12a' : h === 12 ? '12p' : h < 12 ? `${h}a` : `${h - 12}p`,
  }))

  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="mb-3 text-sm text-ink-2">
          Day average · {checkins.length} check-in{checkins.length > 1 ? 's' : ''}
        </h2>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
          {shown.map((c) => {
            const a = average(checkins, c.id)
            return (
              <li key={c.id}>
                <div className="text-xs text-ink-2">{c.name}</div>
                <div className="text-2xl font-semibold">{a ? (Math.round(a.avg * 10) / 10).toString() : '–'}</div>
              </li>
            )
          })}
        </ul>
      </section>

      {checkins.length > 1 &&
        shown.map((c) => (
          <LineChart
            key={c.id}
            title={c.name}
            xMin={start}
            xMax={end}
            xTicks={hourTicks}
            points={checkins.map((ci) => ({ x: ci.createdAt, y: ratingOf(ci, c.id), title: formatTime(ci.createdAt) }))
              .filter((p) => p.y !== null)}
          />
        ))}

      <h2 className="mt-2 px-1 text-sm font-semibold text-ink-2">Check-ins</h2>
      {[...checkins].reverse().map((ci) => (
        <CheckinCard key={ci.id} checkin={ci} categories={cats.active} allCategories={cats.all} />
      ))}
    </div>
  )
}

function WeekView({ monday, today }) {
  const days = weekDays(monday)
  const [start] = dayBounds(monday)
  const [, end] = dayBounds(days[6])
  const checkins = useCheckins(start, end)
  const cats = useAllCategories()
  if (!checkins || !cats) return null
  if (checkins.length === 0) return <Empty>No check-ins this week.</Empty>

  const byDay = groupByDay(checkins)
  const shown = chartable(cats, checkins)
  const notes = checkins.filter((c) => c.note).reverse()
  const dayIndex = (k) => days.indexOf(k)
  const xTicks = days.map((d, i) => ({ x: i, label: parseDayKey(d).toLocaleDateString(undefined, { weekday: 'narrow' }) }))

  return (
    <div className="flex flex-col gap-3">
      <Heatmap categories={shown} days={days} byDay={byDay} today={today} />

      {shown.map((c) => (
        <LineChart
          key={c.id}
          title={c.name}
          xMin={0}
          xMax={6}
          xTicks={xTicks}
          points={days
            .filter((d) => d <= today)
            .map((d) => {
              const a = average(byDay.get(d) ?? [], c.id)
              return {
                x: dayIndex(d),
                y: a ? a.avg : null,
                title: formatDay(d, { weekday: 'short', month: 'short', day: 'numeric' }),
                detail: a ? `${a.n} check-in${a.n > 1 ? 's' : ''}` : null,
              }
            })}
        />
      ))}

      {notes.length > 0 && (
        <section className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 text-sm font-semibold text-ink-2">Notes this week</h2>
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className="py-2.5">
                <div className="mb-0.5 text-xs text-ink-2">
                  {formatDay(dayKey(n.createdAt), { weekday: 'short', month: 'short', day: 'numeric' })} · {formatTime(n.createdAt)}
                </div>
                <p className="whitespace-pre-wrap text-sm">{n.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
