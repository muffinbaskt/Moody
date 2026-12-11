import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

/** Active categories in display order (live-updating). */
export function useCategories({ includeArchived = false } = {}) {
  return useLiveQuery(async () => {
    const all = await db.categories.orderBy('order').toArray()
    return includeArchived ? all : all.filter((c) => !c.archived)
  }, [includeArchived])
}

/** Check-ins in [startMs, endMs), oldest first. */
export function useCheckins(startMs, endMs) {
  return useLiveQuery(
    () => db.checkins.where('createdAt').between(startMs, endMs, true, false).sortBy('createdAt'),
    [startMs, endMs],
  )
}

export function useLastCheckin() {
  return useLiveQuery(() => db.checkins.orderBy('createdAt').last(), [])
}

/** Tags in display order (live-updating). */
export function useTags({ includeArchived = false } = {}) {
  return useLiveQuery(async () => {
    const all = await db.tags.orderBy('order').toArray()
    return includeArchived ? all : all.filter((t) => !t.archived)
  }, [includeArchived])
}
