import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Sheet from '../components/Sheet'
import { Icon } from '../components/Icon'
import { addGoal, db, deleteGoal, toggleCompletion, updateGoal } from '../lib/db'
import { compareGoals, goalStatus, goalStreaks, intervalLabel, statusText } from '../lib/goals'
import { addDays, dayKey, formatDay, startOfWeek } from '../lib/dates'

function useGoals(today) {
  return useLiveQuery(async () => {
    const [goals, completions] = await Promise.all([db.goals.toArray(), db.completions.toArray()])
    const byGoal = new Map(goals.map((g) => [g.id, []]))
    for (const c of completions) byGoal.get(c.goalId)?.push(c.day)
    return goals
      .map((goal) => {
        const days = [...new Set(byGoal.get(goal.id))].sort()
        return {
          goal,
          days,
          status: goalStatus(goal, days, today),
          streaks: goalStreaks(goal.intervalDays, days, today),
        }
      })
      .sort(compareGoals)
  }, [today])
}

export default function GoalsView() {
  const today = dayKey()
  const items = useGoals(today)
  const [editing, setEditing] = useState(null) // null | 'new' | goal
  const [open, setOpen] = useState(null)

  if (!items) return null
  const dueCount = items.filter((i) => i.status.state === 'due' || i.status.state === 'overdue').length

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
      )}

      {editing && <GoalEditor goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

const STATUS_STYLE = {
  done: 'text-good',
  due: 'text-accent',
  overdue: 'text-danger',
  upcoming: 'text-ink-2',
}

function GoalCard({ item, today, expanded, onToggleExpand, onEdit }) {
  const { goal, status, streaks, days } = item
  const done = status.state === 'done'

  return (
    <li className="rounded-2xl bg-surface">
      <div className="flex items-center gap-3 p-4">
        <button
          type="button"
          onClick={() => toggleCompletion(goal.id, today)}
          aria-pressed={done}
          aria-label={done ? `Undo ${goal.name} for today` : `Mark ${goal.name} done today`}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
            done ? 'border-good bg-good text-white' : 'border-line text-transparent active:border-accent'
          }`}
        >
          <Icon name="check" className="h-6 w-6" strokeWidth={3} />
        </button>

        <button type="button" onClick={onToggleExpand} aria-expanded={expanded} className="min-w-0 flex-1 text-left">
          <div className={`truncate font-semibold ${done ? 'text-ink-2 line-through decoration-ink-2/50' : ''}`}>{goal.name}</div>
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

      {expanded && <GoalHistory goal={goal} days={days} streaks={streaks} today={today} onEdit={onEdit} />}
    </li>
  )
}

const HISTORY_WEEKS = 10

function GoalHistory({ goal, days, streaks, today, onEdit }) {
  const doneSet = new Set(days)
  const first = addDays(startOfWeek(today), -(HISTORY_WEEKS - 1) * 7)
  const weeks = Array.from({ length: HISTORY_WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)))

  return (
    <div className="border-t border-line p-4">
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="Current streak" value={streaks.current} />
        <Stat label="Best streak" value={streaks.best} />
        <Stat label="Times done" value={days.length} />
      </div>

      <p className="mb-2 text-xs text-ink-2">Last {HISTORY_WEEKS} weeks · tap a day to fix a missed check-off</p>
      <div className="flex gap-1">
        <div className="flex flex-col gap-1 pr-1 text-[10px] leading-none text-ink-2">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
            <span key={i} className="flex h-5 items-center">{i % 2 === 0 ? l : ''}</span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} className="flex flex-1 flex-col gap-1">
            {week.map((d) => {
              const future = d > today
              const isDone = doneSet.has(d)
              return (
                <button
                  key={d}
                  type="button"
                  disabled={future}
                  onClick={() => toggleCompletion(goal.id, d)}
                  aria-label={`${formatDay(d)}: ${isDone ? 'done' : 'not done'}`}
                  aria-pressed={isDone}
                  className={`h-5 rounded-[4px] ${future ? 'invisible' : isDone ? 'bg-good' : 'bg-surface-2'} ${
                    d === today ? 'outline-1 outline-offset-1 outline-ink-2' : ''
                  }`}
                />
              )
            })}
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-end">
        <button type="button" onClick={onEdit} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-4 py-2 text-sm">
          <Icon name="edit" className="h-4 w-4" /> Edit goal
        </button>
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
