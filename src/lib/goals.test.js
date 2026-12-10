import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addMonths, goalStatus, goalStreaks, scheduleLabel, statusText, unaccountedDays } from './goals.js'
import { addDays, daysBetween, startOfWeek } from './dates.js'

const goal = (intervalDays, created = '2026-12-01') => ({ intervalDays, createdAt: new Date(2026, 11, 1).getTime(), created })

test('every-3-days goal: counts from last check-off', () => {
  const g = goal(3)
  const done = ['2026-12-07'] // Monday
  assert.equal(goalStatus(g, done, '2026-12-07').state, 'done')
  assert.deepEqual(goalStatus(g, done, '2026-12-08'), { state: 'upcoming', dueDate: '2026-12-10', days: 2 })
  assert.equal(goalStatus(g, done, '2026-12-10').state, 'due')
  assert.deepEqual(goalStatus(g, done, '2026-12-12'), { state: 'overdue', dueDate: '2026-12-10', days: 2 })
})

test('never-completed goal is due from creation day', () => {
  const g = goal(2)
  assert.equal(goalStatus(g, [], '2026-12-01').state, 'due')
  assert.deepEqual(goalStatus(g, [], '2026-12-03'), { state: 'overdue', dueDate: '2026-12-01', days: 2 })
})

test('daily goal with every past day marked is due today', () => {
  const g = { intervalDays: 1, createdAt: new Date(2026, 11, 6).getTime() }
  assert.equal(goalStatus(g, ['2026-12-06'], '2026-12-07').state, 'due')
})

test('daily goals count unaccounted days, never "missed" or overdue', () => {
  const g = goal(1) // created 2026-12-01
  const all = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']
  // 12-05 and 12-06 have no mark
  const s1 = goalStatus(g, all, '2026-12-07')
  assert.deepEqual(s1, { state: 'unaccounted', dueDate: '2026-12-07', days: 2 })
  assert.equal(statusText(s1), '2 days unaccounted for')
  // marking a day "not today" accounts for it, same as checking it off
  assert.equal(statusText(goalStatus(g, all, '2026-12-07', ['2026-12-05'])), '1 day unaccounted for')
  assert.equal(goalStatus(g, [...all, '2026-12-06'], '2026-12-07', ['2026-12-05']).state, 'due')
  // gaps earlier in the history count too
  assert.equal(goalStatus(g, ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'], '2026-12-07').days, 1)
  // a goal created today has nothing to account for
  assert.equal(goalStatus({ intervalDays: 1, createdAt: new Date(2026, 11, 7).getTime() }, [], '2026-12-07').state, 'due')
  // non-daily goals say when they became ready, not how late they are
  assert.equal(statusText(goalStatus(goal(2), ['2026-12-05'], '2026-12-08')), 'Ready since yesterday')
  assert.equal(statusText(goalStatus(goal(2), ['2026-12-04'], '2026-12-08')), 'Ready since Sunday')
  assert.equal(statusText(goalStatus(goal(2), ['2026-11-20'], '2026-12-08')), 'Ready since Nov 22')
})

test('"not today" skips: shown today, never count as done', () => {
  const g = goal(1)
  const before = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
  assert.equal(goalStatus(g, before, '2026-12-07', ['2026-12-07']).state, 'skipped')
  // next day, the skipped day is accounted for
  assert.equal(goalStatus(g, before, '2026-12-08', ['2026-12-07']).state, 'due')
  // done beats skipped if both somehow exist
  assert.equal(goalStatus(g, ['2026-12-07'], '2026-12-07', ['2026-12-07']).state, 'done')
  // skipping doesn't extend a streak
  assert.equal(goalStreaks(g, before, '2026-12-08').current, 0)
})

test('streaks: on-time chain, break, and current vs best', () => {
  // interval 2: 1st,3rd,5th on time (3), then a 4-day gap breaks it, then 9th,10th (2)
  const done = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-09', '2026-12-10']
  assert.deepEqual(goalStreaks(goal(2), done, '2026-12-11'), { current: 2, best: 3 })
  // once overdue, current resets to 0 but best is kept
  assert.deepEqual(goalStreaks(goal(2), done, '2026-12-13'), { current: 0, best: 3 })
  assert.deepEqual(goalStreaks(goal(2), [], '2026-12-13'), { current: 0, best: 0 })
})

test('date math survives DST transitions', () => {
  // US DST ends 2026-11-01, starts 2026-03-08
  assert.equal(addDays('2026-10-31', 1), '2026-11-01')
  assert.equal(addDays('2026-03-07', 2), '2026-03-09')
  assert.equal(daysBetween('2026-03-01', '2026-03-15'), 14)
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})

test('weeks start on Monday', () => {
  assert.equal(startOfWeek('2026-12-07'), '2026-12-07') // Monday
  assert.equal(startOfWeek('2026-12-13'), '2026-12-07') // Sunday
  assert.equal(startOfWeek('2026-12-14'), '2026-12-14')
})

// ---- Repeat rules ----------------------------------------------------------

const made = (repeat, extra = {}) => ({ repeat, createdAt: new Date(2026, 11, 1).getTime(), ...extra }) // Tue Dec 1

test('chosen weekdays: only those days are due or unaccounted', () => {
  const g = made({ every: 1, unit: 'week', weekdays: [1, 3, 5] }) // Mon Wed Fri
  // Dec 2 (Wed) and Dec 4 (Fri) were scheduled and unmarked
  assert.deepEqual(unaccountedDays(g, [], [], '2026-12-07'), ['2026-12-02', '2026-12-04'])
  const marked = ['2026-12-02', '2026-12-04']
  assert.equal(goalStatus(g, marked, '2026-12-07').state, 'due') // Monday
  const tue = goalStatus(g, marked, '2026-12-08')
  assert.equal(tue.state, 'unaccounted') // Monday was missed
  assert.deepEqual(goalStatus(g, [...marked, '2026-12-07'], '2026-12-08'), { state: 'upcoming', dueDate: '2026-12-09', days: 1 })
  assert.equal(statusText(goalStatus(g, [...marked, '2026-12-07'], '2026-12-08')), 'Due tomorrow')
  // streak counts scheduled days only
  assert.deepEqual(goalStreaks(g, [...marked, '2026-12-07'], '2026-12-08'), { current: 3, best: 3 })
  assert.equal(scheduleLabel(g), 'Mon, Wed, Fri')
})

test('every 2 weeks on Saturday', () => {
  const g = made({ every: 2, unit: 'week', weekdays: [6] })
  assert.deepEqual(unaccountedDays(g, [], [], '2026-12-20'), ['2026-12-05', '2026-12-19'])
  assert.equal(scheduleLabel(g), 'Every 2 weeks · Sat')
  assert.equal(scheduleLabel(made({ every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] })), 'Weekdays')
})

test('monthly goals count from the last check-off and clamp month ends', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2026-11-15', 2), '2027-01-15')
  const g = made({ every: 1, unit: 'month' })
  assert.deepEqual(goalStatus(g, ['2026-12-03'], '2026-12-10'), { state: 'upcoming', dueDate: '2027-01-03', days: 24 })
  assert.equal(statusText(goalStatus(g, ['2026-12-03'], '2026-12-10')), 'Due Jan 3')
  assert.equal(scheduleLabel(g), 'Every month')
})

test('old goals with only intervalDays keep working', () => {
  assert.equal(scheduleLabel({ intervalDays: 1 }), 'Every day')
  assert.equal(scheduleLabel({ intervalDays: 3 }), 'Every 3 days')
  assert.equal(scheduleLabel({ intervalDays: 7 }), 'Every week')
})

test('paused days are never unaccounted, and pausing pushes flexible goals back', () => {
  const daily = made({ every: 1, unit: 'day' }, { pauses: [{ from: '2026-12-03', to: '2026-12-06' }] })
  const done = ['2026-12-01', '2026-12-02']
  // 3rd-5th paused; only the 6th is unaccounted on the 7th
  assert.deepEqual(unaccountedDays(daily, done, [], '2026-12-07'), ['2026-12-06'])
  // streak survives the pause
  assert.equal(goalStreaks(daily, [...done, '2026-12-06', '2026-12-07'], '2026-12-07').current, 4)
  // still paused (no end) → status paused
  const open = made({ every: 1, unit: 'day' }, { pauses: [{ from: '2026-12-05', to: null }] })
  assert.equal(goalStatus(open, done, '2026-12-08').state, 'paused')
  // every 3 days, done 1st, paused 2nd-4th (3 days) → due 7th instead of 4th
  const flex = made({ every: 3, unit: 'day' }, { pauses: [{ from: '2026-12-02', to: '2026-12-05' }] })
  assert.equal(goalStatus(flex, ['2026-12-01'], '2026-12-06').dueDate, '2026-12-07')
  assert.equal(goalStreaks(flex, ['2026-12-01', '2026-12-07'], '2026-12-07').current, 2)
})

test('goals end on a date or after a number of check-offs', () => {
  const byDate = made({ every: 1, unit: 'day' }, { endsOn: '2026-12-03' })
  assert.equal(goalStatus(byDate, [], '2026-12-03').state, 'unaccounted')
  assert.equal(goalStatus(byDate, [], '2026-12-04').state, 'finished')
  assert.equal(unaccountedDays(byDate, [], [], '2026-12-10').length, 3)
  const byCount = made({ every: 1, unit: 'day' }, { endsAfter: 2 })
  assert.equal(goalStatus(byCount, ['2026-12-01', '2026-12-02'], '2026-12-02').state, 'done')
  assert.equal(goalStatus(byCount, ['2026-12-01', '2026-12-02'], '2026-12-03').state, 'finished')
})

test('changing the schedule never makes old days unaccounted', () => {
  const g = made({ every: 1, unit: 'day' }, { repeatSince: '2026-12-08' })
  assert.deepEqual(unaccountedDays(g, [], [], '2026-12-09'), ['2026-12-08'])
})
