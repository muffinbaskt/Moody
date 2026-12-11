import { test } from 'node:test'
import assert from 'node:assert/strict'
import { byTimeOfDay, compareDays, slotOf, tagDays } from './insights.js'

const at = (day, hour, mood) => ({ createdAt: new Date(`${day}T${String(hour).padStart(2, '0')}:30:00`).getTime(), ratings: { 1: mood } })

test('time-of-day slots', () => {
  assert.equal(slotOf(at('2026-12-01', 5, 3).createdAt), 'morning')
  assert.equal(slotOf(at('2026-12-01', 12, 3).createdAt), 'afternoon')
  assert.equal(slotOf(at('2026-12-01', 21, 3).createdAt), 'evening')
  assert.equal(slotOf(at('2026-12-01', 23, 3).createdAt), 'night')
  assert.equal(slotOf(at('2026-12-01', 2, 3).createdAt), 'night')
  const t = byTimeOfDay([at('2026-12-01', 8, 4), at('2026-12-02', 9, 2), at('2026-12-02', 15, 5)])
  assert.deepEqual(t.counts, { morning: 2, afternoon: 1, evening: 0, night: 0 })
  assert.deepEqual(t.avg(1, 'morning'), { avg: 3, n: 2 })
  assert.equal(t.avg(1, 'evening'), null)
})

test('goal vs rating weighs each day once', () => {
  const checkins = [
    at('2026-12-01', 8, 5), at('2026-12-01', 20, 3), // done day, avg 4
    at('2026-12-02', 8, 2), // other
    at('2026-12-03', 8, 4), // done
    at('2026-11-20', 8, 1), // before the goal existed: ignored
  ]
  const r = compareDays(checkins, new Set(['2026-12-01', '2026-12-03']), 1, '2026-12-01')
  assert.deepEqual(r, { done: { avg: 4, n: 2 }, other: { avg: 2, n: 1 } })
})

test('tag days: a day counts if any check-in that day has the tag', () => {
  const a = { ...at('2026-12-01', 8, 3), tagIds: [1] }
  const b = { ...at('2026-12-01', 20, 3), tagIds: [2] }
  const c = { ...at('2026-12-02', 8, 3), tagIds: [1, 2] }
  const m = tagDays([a, b, c, at('2026-12-03', 8, 3)])
  assert.deepEqual([...m.get(1)], ['2026-12-01', '2026-12-02'])
  assert.deepEqual([...m.get(2)], ['2026-12-01', '2026-12-02'])
})
