import { test } from 'node:test'
import assert from 'node:assert/strict'
import { goalStatus, goalStreaks } from './goals.js'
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

test('daily goal done yesterday is due today', () => {
  assert.equal(goalStatus(goal(1), ['2026-12-06'], '2026-12-07').state, 'due')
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
