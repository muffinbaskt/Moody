// Patterns across many days: time-of-day averages and goals vs. ratings.
// Everything is computed on-device from the check-ins already stored.

import { average, groupByDay } from './stats.js'
import { dayKey as dayKeyOf } from './dates.js'

export const SLOTS = [
  { id: 'morning', label: 'Morning', hours: '5a–12p' },
  { id: 'afternoon', label: 'Afternoon', hours: '12–5p' },
  { id: 'evening', label: 'Evening', hours: '5–10p' },
  { id: 'night', label: 'Night', hours: '10p–5a' },
]

export function slotOf(ms) {
  const h = new Date(ms).getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 22) return 'evening'
  return 'night'
}

/** { counts: { slotId: n }, avg(categoryId, slotId) → { avg, n } | null } */
export function byTimeOfDay(checkins) {
  const groups = Object.fromEntries(SLOTS.map((s) => [s.id, []]))
  for (const c of checkins) groups[slotOf(c.createdAt)].push(c)
  return {
    counts: Object.fromEntries(SLOTS.map((s) => [s.id, groups[s.id].length])),
    avg: (categoryId, slotId) => average(groups[slotId], categoryId),
  }
}

/**
 * Average rating on a set of days (a goal done, a tag used) vs. other days with check-ins.
 * Each day counts once (its own average), however many check-ins it has.
 * @param doneDays Set of day keys in the group
 * @param fromDay  only days on/after this
 * @returns { done: { avg, n } | null, other: { avg, n } | null }
 */
export function compareDays(checkins, doneDays, categoryId, fromDay = '') {
  const done = []
  const other = []
  for (const [day, list] of groupByDay(checkins)) {
    if (day < fromDay) continue
    const a = average(list, categoryId)
    if (a) (doneDays.has(day) ? done : other).push(a.avg)
  }
  const mean = (xs) => (xs.length ? { avg: xs.reduce((s, x) => s + x, 0) / xs.length, n: xs.length } : null)
  return { done: mean(done), other: mean(other) }
}

/** Fewest days needed on each side before a comparison is shown. */
export const MIN_DAYS = 3

/** tagId → Set of day keys that had a check-in with that tag. */
export function tagDays(checkins) {
  const map = new Map()
  for (const c of checkins) {
    for (const id of c.tagIds ?? []) {
      if (!map.has(id)) map.set(id, new Set())
      map.get(id).add(dayKeyOf(c.createdAt))
    }
  }
  return map
}
