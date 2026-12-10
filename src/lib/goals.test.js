import { test } from 'node:test'
import assert from 'node:assert/strict'
import { goalStatus, goalStreaks, statusText } from './goals.js'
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
  assert.equal(goalStreaks(1, before, '2026-12-08').current, 0)
})

test('streaks: on-time chain, break, and current vs best', () => {
  // interval 2: 1st,3rd,5th on time (3), then a 4-day gap breaks it, then 9th,10th (2)
  const done = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-09', '2026-12-10']
  assert.deepEqual(goalStreaks(2, done, '2026-12-11'), { current: 2, best: 3 })
  // once overdue, current resets to 0 but best is kept
  assert.deepEqual(goalStreaks(2, done, '2026-12-13'), { current: 0, best: 3 })
  assert.deepEqual(goalStreaks(2, [], '2026-12-13'), { current: 0, best: 0 })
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
