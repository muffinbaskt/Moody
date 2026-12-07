// Aggregation helpers for trend views. Ratings live on each check-in as
// { [categoryId]: score }, and any category may be skipped on a given check-in.

import { dayKey } from './dates.js'

export function ratingOf(checkin, categoryId) {
  const v = checkin.ratings?.[categoryId]
  return typeof v === 'number' ? v : null
}

/** Average score for a category across check-ins; null when none rated it. */
export function average(checkins, categoryId) {
  let sum = 0
  let n = 0
  for (const c of checkins) {
    const v = ratingOf(c, categoryId)
    if (v !== null) {
      sum += v
      n++
    }
  }
  return n ? { avg: sum / n, n } : null
}

/** Group check-ins by local day key. */
export function groupByDay(checkins) {
  const map = new Map()
  for (const c of checkins) {
    const key = dayKey(c.createdAt)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(c)
  }
  return map
}

export function formatScore(v) {
  if (v === null || v === undefined) return '–'
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}
