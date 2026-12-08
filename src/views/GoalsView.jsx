import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Sheet from '../components/Sheet'
import { Icon } from '../components/Icon'
import { addGoal, db, deleteGoal, setCompletion, toggleCompletion, updateGoal } from '../lib/db'
import { compareGoals, goalStatus, goalStreaks, intervalLabel, statusText } from '../lib/goals'
import { addDays, dayKey, formatDay, parseDayKey } from '../lib/dates'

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
          streaks: goalStreaks(goal.intervalDays, done, today),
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
  const dueCount = items.filter((i) => TO_DO.has(i.status.state)).length

  return (
    <div>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Goals</h1>
          <p className="text-sm text-ink-2">
            {items.length === 0 ? 'Things you want to keep doing' : dueCount ? `${dueCount} to do today` : 'All caught up for today'}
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
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <GoalCard
                key={item.goal.id}
                item={item}
                today={today}
                expanded={open === item.goal.id}
                onToggleExpand={() => setOpen(open === item.goal.id ? null : item.goal.id)}
                onEdit={() => setEditing(item.goal)}
              />
            ))}
          </ul>
          <p className="mt-4 px-1 text-center text-xs text-ink-2">Tap a circle to check it off · press and hold for “not today”</p>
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
  overdue: 'text-danger',
  unaccounted: 'text-warn',
  upcoming: 'text-ink-2',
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
  const { goal, status, streaks, marks, doneCount } = item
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
          className="shrink-0 touch-manipulation select-none rounded-full [-webkit-touch-callout:none]"
        >
          <CircleMark state={status.state} />
        </button>

        <button type="button" onClick={onToggleExpand} aria-expanded={expanded} className="min-w-0 flex-1 text-left">
          <div className={`truncate font-semibold ${done || skipped ? 'text-ink-2 line-through decoration-ink-2/50' : ''}`}>{goal.name}</div>
          <div className="text-sm">
            <span className={STATUS_STYLE[status.state]}>{statusText(status)}</span>
            <span className="text-ink-2"> · {intervalLabel(goal.intervalDays)}</span>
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

      {expanded && <GoalDetails goal={goal} marks={marks} doneCount={doneCount} streaks={streaks} today={today} onEdit={onEdit} />}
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

function GoalDetails({ goal, marks, doneCount, streaks, today, onEdit }) {
  return (
    <div className="border-t border-line p-4">
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Current streak" value={streaks.current} />
        <Stat label="Best streak" value={streaks.best} />
        <Stat label="Times done" value={doneCount} />
      </div>

      <GoalCalendar goal={goal} marks={marks} today={today} />

      <div className="mt-4 flex justify-end">
        <button type="button" onClick={onEdit} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-4 py-2 text-sm">
          <Icon name="edit" className="h-4 w-4" /> Edit goal
        </button>
      </div>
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
          const label = `${formatDay(d)}: ${mark === 'done' ? 'done' : mark === 'skipped' ? 'not today' : 'no mark'}`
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

const PRESETS = [
  { n: 1, label: 'Daily' },
  { n: 2, label: 'Every 2 days' },
  { n: 3, label: 'Every 3 days' },
  { n: 7, label: 'Weekly' },
]

function GoalEditor({ goal, onClose }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [interval, setIntervalDays] = useState(goal?.intervalDays ?? 1)
  const [custom, setCustom] = useState(goal ? !PRESETS.some((p) => p.n === goal.intervalDays) : false)

  const valid = name.trim() && Number.isInteger(interval) && interval >= 1 && interval <= 365

  async function save(e) {
    e.preventDefault()
    if (!valid) return
    const data = { name: name.trim(), intervalDays: interval }
    if (goal) await updateGoal(goal.id, data)
    else await addGoal(data)
    onClose()
  }

  async function remove() {
    if (confirm(`Delete “${goal.name}” and all of its history? This can't be undone.`)) {
      await deleteGoal(goal.id)
      onClose()
    }
  }

  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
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
          <span className="mb-1.5 block text-sm text-ink-2">How often?</span>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Chip key={p.n} active={!custom && interval === p.n} onClick={() => { setCustom(false); setIntervalDays(p.n) }}>
                {p.label}
              </Chip>
            ))}
            <Chip active={custom} onClick={() => setCustom(true)}>Custom</Chip>
          </div>
          {custom && (
            <label className="mt-3 flex items-center gap-2 text-sm">
              Every
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                value={Number.isNaN(interval) ? '' : interval}
                onChange={(e) => setIntervalDays(parseInt(e.target.value, 10))}
                className="w-20 rounded-xl bg-surface-2 p-2.5 text-center text-base focus:outline-2 focus:outline-accent"
              />
              days
            </label>
          )}
          <p className="mt-2 text-xs text-ink-2">The countdown starts from the last time you check it off.</p>
        </div>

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
