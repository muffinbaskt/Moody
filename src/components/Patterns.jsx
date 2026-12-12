import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useCheckins, useTags } from '../lib/hooks'
import { addDays, dayBounds, dayKey } from '../lib/dates'
import { MIN_DAYS, SLOTS, byTimeOfDay, compareDays, tagDays } from '../lib/insights'
import { fillFor, inkOn } from '../lib/score'
import { formatScore } from '../lib/stats'

const RANGES = [
  { id: 30, label: '30 days' },
  { id: 90, label: '90 days' },
  { id: 0, label: 'All time' },
]

const round1 = (v) => Math.round(v * 10) / 10

/** Longer-term patterns: ratings by time of day, and goals vs. how you felt. */
export default function Patterns({ categories }) {
  const [range, setRange] = useState(90)
  const today = dayKey()
  const fromDay = range ? addDays(today, -(range - 1)) : '0000-01-01'
  const [start] = range ? dayBounds(fromDay) : [0]
  const [, end] = dayBounds(today)
  const checkins = useCheckins(start, end)
  const tags = useTags({ includeArchived: true })
  const goals = useLiveQuery(async () => {
    const [goals, done] = await Promise.all([
      db.goals.orderBy('order').toArray(),
      db.completions.filter((c) => (c.status ?? 'done') === 'done').toArray(),
    ])
    return goals.map((g) => ({ goal: g, done: new Set(done.filter((c) => c.goalId === g.id).map((c) => c.day)) }))
  }, [])

  if (!checkins || !goals || !tags) return null

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1 self-start rounded-full bg-surface p-1 text-sm" role="radiogroup" aria-label="Time range">
        {RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={range === r.id}
            onClick={() => setRange(r.id)}
            className={`rounded-full px-3.5 py-1.5 ${range === r.id ? 'bg-surface-2 font-semibold text-ink' : 'text-ink-2'}`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <TimeOfDay checkins={checkins} categories={categories} />
      <TagsVsRatings checkins={checkins} categories={categories} tags={tags} />
      <GoalsVsRatings checkins={checkins} categories={categories} goals={goals} fromDay={fromDay} />

      <p className="px-1 text-xs text-ink-2">These are patterns, not causes. They get more reliable the more you check in.</p>
    </div>
  )
}

function Card({ title, subtitle, children }) {
  return (
    <section className="rounded-2xl bg-surface p-4">
      <h2 className="font-semibold">{title}</h2>
      {subtitle && <p className="mb-3 text-xs text-ink-2">{subtitle}</p>}
      {children}
    </section>
  )
}

// ---- Time of day -----------------------------------------------------------

function TimeOfDay({ checkins, categories }) {
  const t = byTimeOfDay(checkins)
  const slots = SLOTS.filter((s) => t.counts[s.id] > 0)

  if (slots.length < 2) {
    return (
      <Card title="Time of day">
        <p className="text-sm text-ink-2">Check in at different times of day (morning, afternoon, evening) to see how you change through the day.</p>
      </Card>
    )
  }

  return (
    <Card title="Time of day" subtitle="Average rating by when you checked in">
      <table className="w-full table-fixed border-separate" style={{ borderSpacing: 2 }}>
        <thead>
          <tr>
            <th className="w-24" />
            {slots.map((s) => (
              <th key={s.id} scope="col" className="pb-1 text-center font-normal">
                <div className="text-xs text-ink">{s.label}</div>
                <div className="text-[10px] text-ink-2">{s.hours}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.id}>
              <th scope="row" className="truncate pr-2 text-left text-xs font-normal text-ink-2">{c.name}</th>
              {slots.map((s) => {
                const a = t.avg(c.id, s.id)
                return (
                  <td key={s.id} className="p-0">
                    <div
                      className={`tabular flex h-9 items-center justify-center rounded text-xs font-semibold ${a ? '' : 'border border-line'}`}
                      style={a ? { background: fillFor(a.avg), color: inkOn(a.avg) } : undefined}
                      aria-label={`${c.name}, ${s.label}: ${a ? `${formatScore(round1(a.avg))} average` : 'no data'}`}
                    >
                      {a ? formatScore(round1(a.avg)) : ''}
                    </div>
                  </td>
                )
              })}
            </tr>
          ))}
          <tr>
            <th scope="row" className="pt-1 text-left text-[10px] font-normal text-ink-2">Check-ins</th>
            {slots.map((s) => (
              <td key={s.id} className="tabular pt-1 text-center text-[10px] text-ink-2">{t.counts[s.id]}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </Card>
  )
}

// ---- Goals & tags vs ratings -------------------------------------------------

function GoalsVsRatings({ checkins, categories, goals, fromDay }) {
  // Compare from when each goal was created (schedule changes don't matter here).
  const results = goals.map(({ goal, done }) => {
    const created = dayKey(goal.createdAt)
    return { goal, result: compare(checkins, categories, done, created > fromDay ? created : fromDay) }
  })
  if (goals.length === 0) {
    return (
      <Card title="Goals and how you feel">
        <p className="text-sm text-ink-2">Add a goal to see how your ratings compare on days you do it.</p>
      </Card>
    )
  }
  return (
    <Card title="Goals and how you feel" subtitle="Average rating on days you did each goal vs. other days">
      {results.some((x) => x.result.enough) && <Legend inLabel="Days done" />}
      <div className="flex flex-col divide-y divide-line">
        {results.map(({ goal, result }) => (
          <Comparison key={goal.id} name={goal.name} result={result} inWord="done" needIn="doing it" needOther="not doing it" />
        ))}
      </div>
    </Card>
  )
}

function TagsVsRatings({ checkins, categories, tags }) {
  const byTag = tagDays(checkins)
  const used = tags.filter((t) => byTag.has(t.id)).sort((a, b) => byTag.get(b.id).size - byTag.get(a.id).size)
  const results = used.map((tag) => ({ tag, result: compare(checkins, categories, byTag.get(tag.id), '') }))
  if (used.length === 0) {
    return (
      <Card title="Tags and how you feel">
        <p className="text-sm text-ink-2">Add tags to your check-ins (like “Slept badly” or “Outside”) to see how they line up with your ratings.</p>
      </Card>
    )
  }
  return (
    <Card title="Tags and how you feel" subtitle="Average rating on days with each tag vs. days without">
      {results.some((x) => x.result.enough) && <Legend inLabel="With tag" />}
      <div className="flex flex-col divide-y divide-line">
        {results.map(({ tag, result }) => (
          <Comparison key={tag.id} name={tag.name} result={result} inWord="with" needIn="with it" needOther="without it" />
        ))}
      </div>
    </Card>
  )
}

/** Per-category comparisons plus how many days are on each side. */
function compare(checkins, categories, days, from) {
  const rows = categories.map((c) => ({ c, r: compareDays(checkins, days, c.id, from) }))
  const nIn = Math.max(0, ...rows.map(({ r }) => r.done?.n ?? 0))
  const nOther = Math.max(0, ...rows.map(({ r }) => r.other?.n ?? 0))
  return { rows, nIn, nOther, enough: nIn >= MIN_DAYS && nOther >= MIN_DAYS }
}

const days = (n) => (n === 1 ? '1 more day' : `${n} more days`)

function Legend({ inLabel }) {
  return (
    <div className="mb-3 flex gap-4 text-xs text-ink-2">
      <span className="flex items-center gap-1.5"><Dot done /> {inLabel}</span>
      <span className="flex items-center gap-1.5"><Dot /> Other days</span>
    </div>
  )
}

function Comparison({ name, result, inWord, needIn, needOther }) {
  const { rows, nIn, nOther, enough } = result
  const missing = [
    nIn < MIN_DAYS && days(MIN_DAYS - nIn) + ' ' + needIn,
    nOther < MIN_DAYS && days(MIN_DAYS - nOther) + ' ' + needOther,
  ].filter(Boolean)

  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">{name}</h3>
        <span className="shrink-0 text-[11px] text-ink-2">{nIn} {inWord} · {nOther} other</span>
      </div>
      {!enough ? (
        <p className="text-xs text-ink-2">Needs {missing.join(' and ')} (with a check-in) to compare.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map(({ c, r }) =>
            r.done && r.other ? <Dumbbell key={c.id} name={c.name} done={r.done.avg} other={r.other.avg} /> : null,
          )}
        </ul>
      )}
    </div>
  )
}

function Dot({ done }) {
  return done ? (
    <span className="inline-block h-2.5 w-2.5 rounded-full bg-accent" />
  ) : (
    <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-ink-2" />
  )
}

/** Two dots on a 1–5 track: other days (hollow) and done days (filled). */
function Dumbbell({ name, done, other }) {
  const pos = (v) => `${((v - 1) / 4) * 100}%`
  const diff = round1(done - other)
  const lo = Math.min(done, other)
  const hi = Math.max(done, other)
  return (
    <li
      className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-2"
      aria-label={`${name}: ${formatScore(round1(done))} on days done, ${formatScore(round1(other))} other days`}
    >
      <span className="truncate text-xs text-ink-2">{name}</span>
      <div className="relative h-5" aria-hidden="true">
        <div className="absolute inset-x-0 top-1/2 h-px bg-line" />
        {[1, 2, 3, 4, 5].map((t) => (
          <div key={t} className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-line" style={{ left: pos(t) }} />
        ))}
        <div className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-ink-2/60" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
        <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-2 bg-surface" style={{ left: pos(other) }} />
        <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-surface" style={{ left: pos(done) }} />
      </div>
      <span className="tabular text-right text-xs">
        {done.toFixed(1)}
        <span className={`ml-1 ${diff === 0 ? 'text-ink-2' : 'text-ink'}`}>
          {diff > 0 ? `+${diff.toFixed(1)}` : diff === 0 ? '±0' : diff.toFixed(1)}
        </span>
      </span>
    </li>
  )
}
