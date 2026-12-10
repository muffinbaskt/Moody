// Goal scheduling.
//
// A goal repeats "every N days / weeks / months". There are two kinds:
//
// - Fixed schedule: every day, or chosen weekdays (e.g. Mon/Wed/Fri, optionally
//   every 2nd week). Each scheduled day is its own chance; past scheduled days
//   with no mark (✓ or ✗) are "unaccounted for".
// - Flexible: every N days / weeks / months counted from the last check-off.
//   Done Monday, every 3 days → ready again Thursday.
//
// Goals can also be paused (paused days never count against anything) and can
// end on a date or after a number of check-offs.

import { addDays, daysBetween, dayKey, formatDay, parseDayKey, startOfWeek } from './dates.js'

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** Monday-first display order of JS weekday numbers (0 = Sunday). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

/** A goal's repeat rule. Goals made before repeat rules only have intervalDays. */
export function scheduleOf(goal) {
  if (goal.repeat) {
    return { every: goal.repeat.every, unit: goal.repeat.unit, weekdays: goal.repeat.weekdays ?? [] }
  }
  const n = goal.intervalDays ?? 1
  return n % 7 === 0 ? { every: n / 7, unit: 'week', weekdays: [] } : { every: n, unit: 'day', weekdays: [] }
}

/**
 * First day the current repeat rule applies. Changing a goal's schedule sets
 * `repeatSince`, so past days are never judged by a rule they didn't have.
 */
export function startDay(goal) {
  return goal.repeatSince ?? dayKey(goal.createdAt)
}

export function isFixed(s) {
  return (s.unit === 'day' && s.every === 1) || (s.unit === 'week' && s.weekdays.length > 0)
}

/** Is `day` a scheduled day of a fixed-schedule goal? */
export function isScheduled(goal, s, day) {
  if (s.unit === 'day') return true
  if (!s.weekdays.includes(parseDayKey(day).getDay())) return false
  const weeks = Math.round(daysBetween(startOfWeek(startDay(goal)), startOfWeek(day)) / 7)
  return ((weeks % s.every) + s.every) % s.every === 0
}

export function addMonths(key, n) {
  const [y, m, d] = key.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(d, last))
  return first.toISOString().slice(0, 10)
}

/** When a flexible goal done on `day` is ready again (ignoring pauses). */
function nextAfter(s, day) {
  if (s.unit === 'month') return addMonths(day, s.every)
  return addDays(day, s.unit === 'week' ? 7 * s.every : s.every)
}

// ---- Pauses -----------------------------------------------------------------
// goal.pauses = [{ from, to }]: paused from `from` up to (not including) `to`.
// `to` is null while the pause is still going.

export function isPausedOn(goal, day) {
  return (goal.pauses ?? []).some((p) => p.from <= day && (!p.to || day < p.to))
}

/** Number of paused days in (a, b]. */
export function pausedDaysBetween(goal, a, b) {
  let n = 0
  for (const p of goal.pauses ?? []) {
    const start = p.from > addDays(a, 1) ? p.from : addDays(a, 1)
    const end = p.to && addDays(p.to, -1) < b ? addDays(p.to, -1) : b
    if (start <= end) n += daysBetween(start, end) + 1
  }
  return n
}

/** Has the goal reached its end date or its number of check-offs? */
export function isFinished(goal, done, today = dayKey()) {
  if (goal.endsOn && today > goal.endsOn) return true
  if (goal.endsAfter) {
    const past = done.filter((d) => d <= today)
    return past.length >= goal.endsAfter && past[past.length - 1] < today
  }
  return false
}

// ---- Status ----------------------------------------------------------------

/**
 * @param goal  { repeat | intervalDays, createdAt, pauses?, endsOn?, endsAfter? }
 * @param done  sorted ascending, unique day keys the goal was checked off
 * @param today day key
 * @param skipped day keys marked "not today" (never count as done)
 * @returns { state, dueDate, days }
 *   state: 'done' | 'skipped' | 'due' | 'overdue' | 'unaccounted' | 'upcoming' | 'paused' | 'finished'
 *   days = days overdue / unaccounted, or days until due (upcoming), else 0
 */
export function goalStatus(goal, done, today = dayKey(), skipped = []) {
  const s = scheduleOf(goal)
  const past = done.filter((d) => d <= today)
  const last = past[past.length - 1]

  if (isFinished(goal, done, today)) return { state: 'finished', dueDate: null, days: 0 }
  if (last === today) return { state: 'done', dueDate: null, days: 0 }
  if (skipped.includes(today)) return { state: 'skipped', dueDate: today, days: 0 }
  if (isPausedOn(goal, today)) return { state: 'paused', dueDate: null, days: 0 }

  if (isFixed(s)) {
    const n = unaccountedDays(goal, done, skipped, today).length
    if (n) return { state: 'unaccounted', dueDate: today, days: n }
    if (isScheduled(goal, s, today)) return { state: 'due', dueDate: today, days: 0 }
    const next = nextScheduled(goal, s, today)
    return next ? { state: 'upcoming', dueDate: next, days: daysBetween(today, next) } : { state: 'finished', dueDate: null, days: 0 }
  }

  // Never done → due from the day it was created. Pauses push the date back.
  const base = last ? nextAfter(s, last) : dayKey(goal.createdAt)
  const dueDate = addDays(base, pausedDaysBetween(goal, last ?? addDays(dayKey(goal.createdAt), -1), today))
  const diff = daysBetween(today, dueDate)
  if (diff > 0) return { state: 'upcoming', dueDate, days: diff }
  if (diff === 0) return { state: 'due', dueDate, days: 0 }
  return { state: 'overdue', dueDate, days: -diff }
}

function nextScheduled(goal, s, today) {
  for (let d = addDays(today, 1), i = 0; i < 7 * s.every + 7; d = addDays(d, 1), i++) {
    if (goal.endsOn && d > goal.endsOn) return null
    if (isScheduled(goal, s, d) && !isPausedOn(goal, d)) return d
  }
  return null
}

/**
 * Fixed-schedule goals: scheduled days from creation through yesterday with
 * neither ✓ nor ✗ (paused days and days after the end date don't count).
 */
export function unaccountedDays(goal, done, skipped, today = dayKey()) {
  const s = scheduleOf(goal)
  if (!isFixed(s)) return []
  const marked = new Set([...done, ...skipped])
  const out = []
  for (let d = startDay(goal); d < today; d = addDays(d, 1)) {
    if (goal.endsOn && d > goal.endsOn) break
    if (!marked.has(d) && isScheduled(goal, s, d) && !isPausedOn(goal, d)) out.push(d)
  }
  return out
}

// ---- Streaks ---------------------------------------------------------------

/**
 * Fixed schedule: scheduled days in a row that were checked off (today doesn't
 * break it until it's over). Flexible: check-offs in a row that each landed
 * before the goal came due again. Paused days never break a streak.
 */
export function goalStreaks(goal, done, today = dayKey()) {
  const s = scheduleOf(goal)
  const past = done.filter((d) => d <= today)
  if (past.length === 0) return { current: 0, best: 0 }

  if (isFixed(s)) {
    const set = new Set(past)
    let run = 0
    let best = 0
    for (let d = startDay(goal); d <= today; d = addDays(d, 1)) {
      if (goal.endsOn && d > goal.endsOn) break
      if (!isScheduled(goal, s, d) || isPausedOn(goal, d)) continue
      if (set.has(d)) run++
      else if (d !== today) run = 0
      if (run > best) best = run
    }
    return { current: run, best }
  }

  const onTime = (prev, d) => d <= addDays(nextAfter(s, prev), pausedDaysBetween(goal, prev, d))
  let best = 1
  let run = 1
  for (let i = 1; i < past.length; i++) {
    run = onTime(past[i - 1], past[i]) ? run + 1 : 1
    if (run > best) best = run
  }
  return { current: onTime(past[past.length - 1], today) ? run : 0, best }
}

// ---- Words -----------------------------------------------------------------

const plural = (n, word) => (n === 1 ? word : `${n} ${word}s`)

export function weekdayList(weekdays) {
  const set = new Set(weekdays)
  if (set.size === 7) return 'Every day'
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return 'Weekdays'
  if (set.size === 2 && set.has(0) && set.has(6)) return 'Weekends'
  return WEEK_ORDER.filter((d) => set.has(d)).map((d) => WEEKDAY_SHORT[d]).join(', ')
}

/** "Every day", "Every 3 days", "Mon, Wed, Fri", "Every 2 weeks · Sat", "Every month" */
export function scheduleLabel(goal) {
  const s = scheduleOf(goal)
  if (s.unit === 'week' && s.weekdays.length) {
    const days = weekdayList(s.weekdays)
    return s.every === 1 ? days : `Every ${s.every} weeks · ${days}`
  }
  return `Every ${plural(s.every, s.unit)}`
}

/** "Ends Jan 10" / "12 of 30" / null */
export function endLabel(goal, doneCount) {
  if (goal.endsOn) return `Ends ${formatDay(goal.endsOn, { month: 'short', day: 'numeric', year: 'numeric' })}`
  if (goal.endsAfter) return `${doneCount} of ${goal.endsAfter} done`
  return null
}

function when(day, days) {
  if (days < 7) return formatDay(day, { weekday: 'long' })
  return formatDay(day, { month: 'short', day: 'numeric' })
}

export function statusText(status) {
  switch (status.state) {
    case 'done':
      return 'Done today'
    case 'skipped':
      return 'Not today'
    case 'paused':
      return 'Paused'
    case 'finished':
      return 'Finished'
    case 'unaccounted':
      return status.days === 1 ? '1 day unaccounted for' : `${status.days} days unaccounted for`
    case 'due':
      return 'Due today'
    case 'overdue':
      // Gentle wording: when it became available, not how late it is.
      if (status.days === 1) return 'Ready since yesterday'
      return `Ready since ${when(status.dueDate, status.days)}`
    case 'upcoming':
      if (status.days === 1) return 'Due tomorrow'
      return `Due ${when(status.dueDate, status.days)}`
  }
}

const ORDER = { overdue: 0, unaccounted: 0, due: 1, done: 2, skipped: 2, upcoming: 3, paused: 4, finished: 5 }

/** Needs attention first (most days on top), then due, done/skipped, upcoming (soonest first). */
export function compareGoals(a, b) {
  if (ORDER[a.status.state] !== ORDER[b.status.state]) {
    return ORDER[a.status.state] - ORDER[b.status.state]
  }
  if (ORDER[a.status.state] === 0) return b.status.days - a.status.days
  if (a.status.state === 'upcoming') return a.status.days - b.status.days
  return (a.goal.order ?? 0) - (b.goal.order ?? 0)
}
