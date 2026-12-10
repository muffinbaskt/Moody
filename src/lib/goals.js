// Goal scheduling. A goal repeats every `intervalDays`, counted from the most
// recent check-off: done Monday with a 3-day interval → due again Thursday.
// Checking off late or early simply restarts the countdown from that day.

import { addDays, daysBetween, dayKey, formatDay } from './dates.js'

export function intervalLabel(n) {
  if (n === 1) return 'Every day'
  if (n === 7) return 'Every week'
  return `Every ${n} days`
}

/**
 * @param goal        { intervalDays, createdAt }
 * @param completions sorted ascending, unique day keys the goal was done
 * @param skipped     day keys marked "not today" (they never count as done)
 * @returns { state, dueDate, days }
 *   state: 'done' | 'skipped' | 'due' | 'overdue' | 'unaccounted' | 'upcoming'
 *   Daily goals renew every day, so they're never "overdue". Instead they
 *   report 'unaccounted': past days with no mark either way (✓ or ✗).
 *   Marking those days, even as "not today", clears it.
 *   days = days overdue / unaccounted, or days until due (upcoming), else 0
 */
export function goalStatus(goal, completions, today = dayKey(), skipped = []) {
  const past = completions.filter((d) => d <= today)
  const last = past[past.length - 1]

  if (last === today) {
    return { state: 'done', dueDate: addDays(today, goal.intervalDays), days: 0 }
  }
  if (skipped.includes(today)) {
    return { state: 'skipped', dueDate: today, days: 0 }
  }

  if (goal.intervalDays === 1) {
    const n = unaccountedDays(goal, completions, skipped, today).length
    return n ? { state: 'unaccounted', dueDate: today, days: n } : { state: 'due', dueDate: today, days: 0 }
  }

  // Never done → due from the day it was created.
  const dueDate = last ? addDays(last, goal.intervalDays) : dayKey(goal.createdAt)
  const diff = daysBetween(today, dueDate)
  if (diff > 0) return { state: 'upcoming', dueDate, days: diff }
  if (diff === 0) return { state: 'due', dueDate, days: 0 }
  return { state: 'overdue', dueDate, days: -diff }
}

/** Days from the goal's creation through yesterday with neither ✓ nor ✗. */
export function unaccountedDays(goal, completions, skipped, today = dayKey()) {
  const marked = new Set([...completions, ...skipped])
  const out = []
  for (let d = dayKey(goal.createdAt); d < today; d = addDays(d, 1)) {
    if (!marked.has(d)) out.push(d)
  }
  return out
}

/**
 * Streaks count check-offs in a row where each one landed on time
 * (no more than `intervalDays` after the previous one).
 * The current streak is still alive until the goal becomes overdue.
 */
export function goalStreaks(intervalDays, completions, today = dayKey()) {
  const past = completions.filter((d) => d <= today)
  if (past.length === 0) return { current: 0, best: 0 }

  let best = 1
  let run = 1
  for (let i = 1; i < past.length; i++) {
    run = daysBetween(past[i - 1], past[i]) <= intervalDays ? run + 1 : 1
    if (run > best) best = run
  }

  const last = past[past.length - 1]
  const alive = daysBetween(last, today) <= intervalDays
  return { current: alive ? run : 0, best }
}

export function statusText(status) {
  switch (status.state) {
    case 'done':
      return 'Done today'
    case 'skipped':
      return 'Not today'
    case 'unaccounted':
      return status.days === 1 ? '1 day unaccounted for' : `${status.days} days unaccounted for`
    case 'due':
      return 'Due today'
    case 'overdue':
      // Gentle wording: when it became available, not how late it is.
      if (status.days === 1) return 'Ready since yesterday'
      if (status.days < 7) return `Ready since ${formatDay(status.dueDate, { weekday: 'long' })}`
      return `Ready since ${formatDay(status.dueDate, { month: 'short', day: 'numeric' })}`
    case 'upcoming':
      return status.days === 1 ? 'Due tomorrow' : `Due in ${status.days} days`
  }
}

const ORDER = { overdue: 0, unaccounted: 0, due: 1, done: 2, skipped: 2, upcoming: 3 }

/** Needs attention first (most days on top), then due, done/skipped, upcoming (soonest first). */
export function compareGoals(a, b) {
  if (ORDER[a.status.state] !== ORDER[b.status.state]) {
    return ORDER[a.status.state] - ORDER[b.status.state]
  }
  if (ORDER[a.status.state] === 0) return b.status.days - a.status.days
  if (a.status.state === 'upcoming') return a.status.days - b.status.days
  return (a.goal.order ?? 0) - (b.goal.order ?? 0)
}
