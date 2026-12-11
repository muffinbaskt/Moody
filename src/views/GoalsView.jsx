import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Sheet from '../components/Sheet'
import { Icon } from '../components/Icon'
import { addGoal, db, deleteGoal, markDays, pauseGoal, resumeGoal, setCompletion, toggleCompletion, updateGoal } from '../lib/db'
import {
  WEEK_ORDER, compareGoals, endLabel, goalStatus, goalStreaks, isFixed, isPausedOn, isScheduled, scheduleLabel, scheduleOf,
  startDay, statusText, unaccountedDays,
} from '../lib/goals'
import { addDays, dayKey, formatDay, parseDayKey } from '../lib/dates'
import { offerUndo } from '../lib/undo'

function useGoals(today) {
  return useLiveQuery(async () => {
    const [goals, completions] = await Promise.all([db.goals.toArray(), db.completions.toArray()])
    const marks = new Map(goals.map((g) => [g.id, new Map()]))
    for (const c of completions) marks.get(c.goalId)?.set(c.day, c.status ?? 'done')
    return goals
      .map((goal) => {
        const m = marks.get(goal.id)
        const done = [...m].filter(([, s]) => s === 'done').map(([d]) => d).sort()
        const skipped = [...m].filter(([, s]) => s === 'skipped').map(([d]) => d)
        return {
          goal,
          marks: m,
          doneCount: done.length,
          status: goalStatus(goal, done, today, skipped),
          streaks: goalStreaks(goal, done, today),
          unaccounted: unaccountedDays(goal, done, skipped, today),
        }
      })
      .sort(compareGoals)
  }, [today])
}

const TO_DO = new Set(['due', 'overdue', 'unaccounted'])

export default function GoalsView() {
  const today = dayKey()
  const items = useGoals(today)
  const [editing, setEditing] = useState(null) // null | 'new' | goal
  const [open, setOpen] = useState(null)

  if (!items) return null
  const active = items.filter((i) => i.status.state !== 'finished')
  const finished = items.filter((i) => i.status.state === 'finished')
  const dueCount = active.filter((i) => TO_DO.has(i.status.state)).length
  const card = (item) => (
    <GoalCard
      key={item.goal.id}
      item={item}
      today={today}
      expanded={open === item.goal.id}
      onToggleExpand={() => setOpen(open === item.goal.id ? null : item.goal.id)}
      onEdit={() => setEditing(item.goal)}
    />
  )

  return (
    <div>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Goals</h1>
          <p className="text-sm text-ink-2">
            {active.length === 0 ? 'Things you want to keep doing' : dueCount ? `${dueCount} to do today` : 'All caught up for today'}
          </p>
        </div>
        <button type="button" onClick={() => setEditing('new')} className="flex items-center gap-1 rounded-full bg-accent-strong px-4 py-2 text-sm font-semibold text-white">
          <Icon name="plus" className="h-4 w-4" /> New goal
        </button>
      </header>

      {items.length === 0 ? (
        <div className="rounded-2xl bg-surface p-8 text-center text-ink-2">
          Add a goal like “Go for a walk” every day, or “Call a friend” every 3 days.
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3">{active.map(card)}</ul>
          {active.length > 0 && (
            <p className="mt-4 px-1 text-center text-xs text-ink-2">Tap a circle to check it off · press and hold for “not today”</p>
          )}
          {finished.length > 0 && (
            <details className="mt-6">
              <summary className="cursor-pointer px-1 text-sm font-semibold text-ink-2">Finished ({finished.length})</summary>
              <ul className="mt-3 flex flex-col gap-3">{finished.map(card)}</ul>
            </details>
          )}
        </>
      )}

      {editing && <GoalEditor goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

const STATUS_STYLE = {
  done: 'text-good',
  skipped: 'text-danger',
  due: 'text-accent',
  overdue: 'text-accent',
  unaccounted: 'text-warn',
  upcoming: 'text-ink-2',
  paused: 'text-ink-2',
  finished: 'text-good',
}

const HOLD_MS = 450

/**
 * Tap → onTap. Press and hold (or right-click) → onHold.
 * Moving the finger (scrolling) cancels the hold.
 */
function useHold(onTap, onHold) {
  const timer = useRef(null)
  const start = useRef(null)
  const held = useRef(false)

  const cancel = () => {
    clearTimeout(timer.current)
    timer.current = null
  }

  return {
    onPointerDown(e) {
      if (e.button !== 0) return
      held.current = false
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = setTimeout(() => {
        held.current = true
        timer.current = null
        navigator.vibrate?.(15)
        onHold()
      }, HOLD_MS)
    },
    onPointerMove(e) {
      if (timer.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClick(e) {
      // A hold already did its thing; swallow the click that follows it.
      if (held.current) {
        held.current = false
        e.preventDefault()
        return
      }
      onTap()
    },
    onContextMenu(e) {
      e.preventDefault()
      if (!held.current) {
        cancel()
        held.current = true
        onHold()
      }
    },
  }
}

function CircleMark({ state }) {
  if (state === 'done') {
    return (
      <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-good bg-good text-white">
        <Icon name="check" className="h-6 w-6" strokeWidth={3} />
      </span>
    )
  }
  if (state === 'skipped') {
    return (
      <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-danger bg-danger text-white">
        <Icon name="close" className="h-5 w-5" strokeWidth={3} />
      </span>
    )
  }
  return <span className="block h-11 w-11 rounded-full border-2 border-line" />
}

function GoalCard({ item, today, expanded, onToggleExpand, onEdit }) {
  const { goal, status, streaks, marks, doneCount, unaccounted } = item
  const quiet = status.state === 'paused' || status.state === 'finished'
  const [menu, setMenu] = useState(false)
  const done = status.state === 'done'
  const skipped = status.state === 'skipped'
  const hold = useHold(() => toggleCompletion(goal.id, today), () => setMenu(true))

  const choose = async (s) => {
    setMenu(false)
    await setCompletion(goal.id, today, s)
  }

  return (
    <li className="relative rounded-2xl bg-surface">
      <div className="flex items-center gap-3 p-4">
        <button
          type="button"
          {...hold}
          aria-label={done ? `${goal.name}: done today. Tap to undo, hold for options` : `Mark ${goal.name} done today. Hold for options`}
          aria-haspopup="menu"
          className={`shrink-0 touch-manipulation select-none rounded-full [-webkit-touch-callout:none] ${quiet ? 'opacity-40' : ''}`}
        >
          <CircleMark state={status.state} />
        </button>

        <button type="button" onClick={onToggleExpand} aria-expanded={expanded} className="min-w-0 flex-1 text-left">
          <div className={`truncate font-semibold ${done || skipped ? 'text-ink-2 line-through decoration-ink-2/50' : ''}`}>{goal.name}</div>
          <div className="text-sm">
            <span className={STATUS_STYLE[status.state]}>{statusText(status)}</span>
            <span className="text-ink-2"> · {scheduleLabel(goal)}</span>
          </div>
        </button>

        {streaks.current > 0 && (
          <div className="flex items-center gap-0.5 text-sm font-semibold" aria-label={`${streaks.current} in a row`} title={`${streaks.current} in a row`}>
            <Icon name="flame" className="h-4 w-4 text-warn" />
            {streaks.current}
          </div>
        )}
      </div>

      {menu && <MarkMenu current={done ? 'done' : skipped ? 'skipped' : null} onChoose={choose} onClose={() => setMenu(false)} />}

      {expanded && (
        <GoalDetails goal={goal} status={status} marks={marks} doneCount={doneCount} streaks={streaks} unaccounted={unaccounted} today={today} onEdit={onEdit} />
      )}
    </li>
  )
}

/** The press-and-hold choice: ✓ done, ✗ not today, or clear. */
function MarkMenu({ current, onChoose, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && onClose()
    const esc = (e) => e.key === 'Escape' && onClose()
    // Defer so the pointerup that ended the hold doesn't close it.
    const t = setTimeout(() => document.addEventListener('pointerdown', close), 0)
    document.addEventListener('keydown', esc)
    ref.current?.querySelector('button')?.focus()
    return () => {
      clearTimeout(t)
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [onClose])

  const opt = (status, label, icon, color) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => onChoose(status)}
      className="flex flex-col items-center gap-1.5 rounded-xl px-3 py-2 active:bg-surface-2"
    >
      <span className={`flex h-12 w-12 items-center justify-center rounded-full text-white ${color} ${current === status ? 'ring-2 ring-ink ring-offset-2 ring-offset-bg' : ''}`}>
        <Icon name={icon} className="h-6 w-6" strokeWidth={3} />
      </span>
      <span className="text-xs">{label}</span>
    </button>
  )

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Mark today"
      className="absolute left-3 top-[4.25rem] z-20 flex items-end gap-1 rounded-2xl border border-line bg-bg p-2 shadow-2xl"
    >
      {opt('done', 'Done', 'check', 'bg-good')}
      {opt('skipped', 'Not today', 'close', 'bg-danger')}
      {current && (
        <button type="button" role="menuitem" onClick={() => onChoose(null)} className="self-center px-3 py-2 text-xs text-ink-2 underline">
          Clear
        </button>
      )}
    </div>
  )
}

const CYCLE = { undefined: 'done', done: 'skipped', skipped: null }

function GoalDetails({ goal, status, marks, doneCount, streaks, unaccounted, today, onEdit }) {
  const paused = isPausedOn(goal, today)
  const ends = endLabel(goal, doneCount)
  const n = unaccounted.length

  return (
    <div className="border-t border-line p-4">
      {n > 0 && (
        <div className="mb-4 rounded-xl border border-warn/40 p-3 text-sm">
          <p>
            {n === 1 ? '1 past day has' : `${n} past days have`} no mark yet. Tap {n === 1 ? 'it' : 'them'} on the calendar below,
            or:
          </p>
          <button
            type="button"
            onClick={async () => offerUndo(`${n} ${n === 1 ? 'day' : 'days'} marked “not today”`, await markDays(goal.id, unaccounted, 'skipped'))}
            className="mt-2 rounded-full bg-surface-2 px-4 py-2 font-medium"
          >
            Mark {n === 1 ? 'it' : `all ${n}`} as “not today”
          </button>
        </div>
      )}

      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Current streak" value={streaks.current} />
        <Stat label="Best streak" value={streaks.best} />
        <Stat label="Times done" value={doneCount} />
      </div>

      <GoalCalendar goal={goal} marks={marks} today={today} />

      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="text-xs text-ink-2">{ends}</span>
        <div className="flex gap-2">
          {status.state !== 'finished' && (
            <button
              type="button"
              onClick={() => (paused ? resumeGoal(goal.id, today) : pauseGoal(goal.id, today))}
              className="rounded-full bg-surface-2 px-4 py-2 text-sm"
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
          )}
          <button type="button" onClick={onEdit} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-4 py-2 text-sm">
            <Icon name="edit" className="h-4 w-4" /> Edit
          </button>
        </div>
      </div>
      {paused && <p className="mt-2 text-xs text-ink-2">Paused days don’t count against you or break your streak.</p>}
    </div>
  )
}

/** Month calendar. Tap a past day to cycle: done → not today → blank. */
function GoalCalendar({ goal, marks, today }) {
  const [month, setMonth] = useState(today.slice(0, 7)) // 'YYYY-MM'
  const first = `${month}-01`
  const [y, m] = month.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const lead = (parseDayKey(first).getDay() + 6) % 7 // Monday-first blanks
  const shift = (n) => {
    const d = new Date(y, m - 1 + n, 1)
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  const isCurrent = month === today.slice(0, 7)
  const s = scheduleOf(goal)
  const fixed = isFixed(s)
  const start = startDay(goal)

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className="rounded-full p-2 text-ink-2 active:bg-surface-2">
          <Icon name="left" className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold">{parseDayKey(first).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
        <button type="button" aria-label="Next month" disabled={isCurrent} onClick={() => shift(1)} className="rounded-full p-2 text-ink-2 active:bg-surface-2 disabled:opacity-25">
          <Icon name="right" className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
          <span key={i} className="pb-1 text-[11px] text-ink-2">{l}</span>
        ))}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const d = addDays(first, i)
          const mark = marks.get(d)
          const future = d > today
          const paused = isPausedOn(goal, d)
          // Days the goal wasn't scheduled (or was paused) are shown faded.
          const off = paused || (fixed && (d < start || !isScheduled(goal, s, d)))
          const label = `${formatDay(d)}: ${mark === 'done' ? 'done' : mark === 'skipped' ? 'not today' : paused ? 'paused' : 'no mark'}`
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              onClick={() => setCompletion(goal.id, d, CYCLE[mark])}
              aria-label={label}
              className={`tabular flex aspect-square items-center justify-center rounded-lg text-sm ${
                mark === 'done'
                  ? 'bg-good font-semibold text-white'
                  : mark === 'skipped'
                    ? 'border-2 border-danger text-ink-2 line-through decoration-danger decoration-2'
                    : future
                      ? 'text-ink-2/30'
                      : off
                        ? 'text-ink-2/50'
                        : 'bg-surface-2 text-ink'
              } ${d === today ? 'outline-2 outline-offset-2 outline-ink-2' : ''}`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-good" /> Done</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-danger" /> Not today</span>
        {fixed && s.unit === 'week' && (
          <span className="flex items-center gap-1.5"><span className="text-ink-2/50">12</span> Not scheduled</span>
        )}
        {goal.pauses?.length > 0 && (
          <span className="flex items-center gap-1.5"><span className="text-ink-2/50">12</span> Paused</span>
        )}
        <span>Tap a past day to change it</span>
      </div>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-surface-2 py-2">
      <div className="text-xl font-semibold">{value}</div>
      <div className="text-[11px] text-ink-2">{label}</div>
    </div>
  )
}

const QUICK = [
  { label: 'Every day', repeat: { every: 1, unit: 'day', weekdays: [] } },
  { label: 'Weekdays', repeat: { every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] } },
  { label: 'Every 3 days', repeat: { every: 3, unit: 'day', weekdays: [] } },
  { label: 'Once a week', repeat: { every: 1, unit: 'week', weekdays: [] } },
]
const UNITS = ['day', 'week', 'month']
const MAX_EVERY = { day: 365, week: 52, month: 24 }
const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const sameRepeat = (a, b) =>
  a.every === b.every && a.unit === b.unit && [...a.weekdays].sort().join() === [...b.weekdays].sort().join()

function GoalEditor({ goal, onClose }) {
  const today = dayKey()
  const initial = goal ? scheduleOf(goal) : QUICK[0].repeat
  const [name, setName] = useState(goal?.name ?? '')
  const [every, setEvery] = useState(String(initial.every))
  const [unit, setUnit] = useState(initial.unit)
  const [weekdays, setWeekdays] = useState(initial.weekdays)
  const [ends, setEnds] = useState(goal?.endsOn ? 'on' : goal?.endsAfter ? 'after' : 'never')
  const [endsOn, setEndsOn] = useState(goal?.endsOn ?? addDays(today, 30))
  const [endsAfter, setEndsAfter] = useState(String(goal?.endsAfter ?? 30))

  const n = parseInt(every, 10)
  const repeat = { every: n, unit, weekdays: unit === 'week' ? weekdays : [] }
  const after = parseInt(endsAfter, 10)
  const valid =
    name.trim() &&
    Number.isInteger(n) && n >= 1 && n <= MAX_EVERY[unit] &&
    (ends !== 'on' || endsOn >= today) &&
    (ends !== 'after' || (Number.isInteger(after) && after >= 1 && after <= 9999))

  const toggleDay = (d) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))
  const pickQuick = (q) => {
    setEvery(String(q.repeat.every))
    setUnit(q.repeat.unit)
    setWeekdays(q.repeat.weekdays)
  }

  async function save(e) {
    e.preventDefault()
    if (!valid) return
    const data = {
      name: name.trim(),
      repeat,
      endsOn: ends === 'on' ? endsOn : null,
      endsAfter: ends === 'after' ? after : null,
    }
    if (goal) {
      // A new schedule only applies from today, so past days aren't re-judged.
      if (!sameRepeat(scheduleOf(goal), repeat)) data.repeatSince = today
      await updateGoal(goal.id, data)
    } else {
      await addGoal(data)
    }
    onClose()
  }

  async function remove() {
    const undo = await deleteGoal(goal.id)
    onClose()
    offerUndo(`“${goal.name}” deleted`, undo)
  }

  const box = 'rounded-xl border border-line bg-surface-2 text-base focus:outline-2 focus:outline-accent'
  const fixed = isFixed(repeat)

  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-5">
        <label className="block">
          <span className="mb-1.5 block text-sm text-ink-2">Goal</span>
          <input
            autoFocus={!goal}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Go for a walk"
            maxLength={80}
            className="w-full rounded-xl bg-surface-2 p-3 text-base focus:outline-2 focus:outline-accent"
          />
        </label>

        <div>
          <span className="mb-1.5 block text-sm text-ink-2">Repeats every</span>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              aria-label="How many"
              min={1}
              max={MAX_EVERY[unit]}
              value={every}
              onChange={(e) => setEvery(e.target.value)}
              className={`${box} w-20 p-3 text-center`}
            />
            <select
              aria-label="Unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className={`${box} min-w-28 p-3 [color-scheme:dark]`}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>{n === 1 || !n ? u : `${u}s`}</option>
              ))}
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <Chip key={q.label} active={sameRepeat(repeat, q.repeat)} onClick={() => pickQuick(q)}>
                {q.label}
              </Chip>
            ))}
          </div>
        </div>

        {unit === 'week' && (
          <div>
            <span className="mb-1.5 block text-sm text-ink-2">On these days</span>
            <div className="flex justify-between">
              {WEEK_ORDER.map((d) => {
                const on = weekdays.includes(d)
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={parseDayKey(addDays('2026-12-06', d)).toLocaleDateString(undefined, { weekday: 'long' })}
                    onClick={() => toggleDay(d)}
                    className={`flex h-10 w-10 items-center justify-center rounded-full border text-sm ${
                      on ? 'border-accent-strong bg-accent-strong font-semibold text-white' : 'border-line text-ink'
                    }`}
                  >
                    {DAY_LETTER[d]}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <p className="-mt-2 text-xs text-ink-2">
          {fixed
            ? 'Each scheduled day is its own chance. Skipped days just need a ✓ or ✗.'
            : 'Counts from the last time you check it off.'}
          {unit === 'week' && !weekdays.length && ' Pick days above for a set schedule.'}
        </p>

        <fieldset>
          <legend className="mb-1.5 text-sm text-ink-2">Ends</legend>
          <div className="divide-y divide-line rounded-xl bg-surface-2">
            <Radio checked={ends === 'never'} onChange={() => setEnds('never')}>Never</Radio>
            <Radio checked={ends === 'on'} onChange={() => setEnds('on')}>
              On
              <input
                type="date"
                aria-label="End date"
                value={endsOn}
                min={today}
                onFocus={() => setEnds('on')}
                onChange={(e) => setEndsOn(e.target.value)}
                className="rounded-lg border border-line bg-surface px-2 py-1.5 text-base [color-scheme:dark]"
              />
            </Radio>
            <Radio checked={ends === 'after'} onChange={() => setEnds('after')}>
              After
              <input
                type="number"
                inputMode="numeric"
                aria-label="Number of check-offs"
                min={1}
                value={endsAfter}
                onFocus={() => setEnds('after')}
                onChange={(e) => setEndsAfter(e.target.value)}
                className="w-20 rounded-lg border border-line bg-surface px-2 py-1.5 text-center text-base"
              />
              check-offs
            </Radio>
          </div>
        </fieldset>

        {goal && !sameRepeat(scheduleOf(goal), repeat) && (
          <p className="-mt-2 text-xs text-ink-2">The new schedule starts today. Past days keep their marks.</p>
        )}

        <button type="submit" disabled={!valid} className="h-12 rounded-2xl bg-accent-strong font-semibold text-white disabled:opacity-40">
          {goal ? 'Save changes' : 'Add goal'}
        </button>
        {goal && (
          <button type="button" onClick={remove} className="h-12 rounded-2xl font-semibold text-danger active:bg-surface">
            Delete goal
          </button>
        )}
      </form>
    </Sheet>
  )
}

function Radio({ checked, onChange, children }) {
  return (
    <label className="flex min-h-13 items-center gap-3 px-3 py-2">
      <input type="radio" name="ends" checked={checked} onChange={onChange} className="h-5 w-5 accent-accent-strong" />
      <span className="flex items-center gap-2">{children}</span>
    </label>
  )
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3.5 py-2 text-sm ${active ? 'bg-accent-strong font-semibold text-white' : 'bg-surface-2 text-ink'}`}
    >
      {children}
    </button>
  )
}
