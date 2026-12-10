// All data lives in this browser's IndexedDB. Nothing is ever sent anywhere.

import Dexie from 'dexie'
import { dayKey } from './dates.js'

export const db = new Dexie('moody')

db.version(1).stores({
  // { id, name, low, high, order, archived }
  categories: '++id, order',
  // { id, createdAt (ms), ratings: { [categoryId]: 1-5 }, note }
  checkins: '++id, createdAt',
  // { id, name, intervalDays, createdAt (ms), order }
  goals: '++id, order',
  // { id, goalId, day ('YYYY-MM-DD') }
  completions: '++id, goalId, day, &[goalId+day]',
})

// v2: a completion is either done or a deliberate "not today" skip.
// { id, goalId, day, status: 'done' | 'skipped' }. Old rows become 'done'.
db.version(2)
  .stores({})
  .upgrade((tx) =>
    tx.table('completions').toCollection().modify((c) => {
      if (!c.status) c.status = 'done'
    }),
  )

// v3: goals get repeat rules ({ repeat: { every, unit, weekdays }, pauses,
// endsOn, endsAfter }); older goals with only intervalDays still work (see
// scheduleOf). `meta` holds small app settings like the last backup time.
db.version(3).stores({ meta: 'key' })

export async function getMeta(key) {
  return (await db.meta.get(key))?.value
}

export function setMeta(key, value) {
  return db.meta.put({ key, value })
}

export const DEFAULT_CATEGORIES = [
  { name: 'Mood', low: 'Awful', high: 'Great' },
  { name: 'Energy', low: 'Drained', high: 'Energized' },
  { name: 'Focus', low: 'Scattered', high: 'Locked in' },
  { name: 'Motivation', low: 'None', high: 'Driven' },
  { name: 'Awake', low: 'Exhausted', high: 'Wide awake' },
]

db.on('populate', (tx) => {
  tx.table('categories').bulkAdd(
    DEFAULT_CATEGORIES.map((c, i) => ({ ...c, order: i, archived: false })),
  )
})

// ---- Check-ins -------------------------------------------------------------

export function addCheckin({ ratings, note }) {
  return db.checkins.add({ createdAt: Date.now(), ratings, note: note?.trim() || '' })
}

export function updateCheckin(id, { ratings, note }) {
  return db.checkins.update(id, { ratings, note: note?.trim() || '' })
}

export function deleteCheckin(id) {
  return db.checkins.delete(id)
}

// ---- Categories ------------------------------------------------------------

export async function addCategory({ name, low, high }) {
  const last = await db.categories.orderBy('order').last()
  return db.categories.add({ name, low, high, order: (last?.order ?? -1) + 1, archived: false })
}

export function updateCategory(id, changes) {
  return db.categories.update(id, changes)
}

/** Swap a category with its neighbor among the visible (non-archived) list. */
export async function moveCategory(id, direction) {
  const list = (await db.categories.orderBy('order').toArray()).filter((c) => !c.archived)
  const i = list.findIndex((c) => c.id === id)
  const j = i + direction
  if (i < 0 || j < 0 || j >= list.length) return
  await db.transaction('rw', db.categories, async () => {
    await db.categories.update(list[i].id, { order: list[j].order })
    await db.categories.update(list[j].id, { order: list[i].order })
  })
}

// ---- Goals -----------------------------------------------------------------

/** fields: { name, repeat: { every, unit, weekdays }, endsOn, endsAfter } */
export async function addGoal(fields) {
  const last = await db.goals.orderBy('order').last()
  return db.goals.add({ ...fields, pauses: [], createdAt: Date.now(), order: (last?.order ?? -1) + 1 })
}

export async function pauseGoal(id, today = dayKey()) {
  const goal = await db.goals.get(id)
  return db.goals.update(id, { pauses: [...(goal.pauses ?? []), { from: today, to: null }] })
}

export async function resumeGoal(id, today = dayKey()) {
  const goal = await db.goals.get(id)
  const pauses = (goal.pauses ?? [])
    .map((p) => (p.to ? p : { ...p, to: today }))
    .filter((p) => p.from < p.to) // paused and resumed the same day → no pause at all
  return db.goals.update(id, { pauses })
}

export function updateGoal(id, changes) {
  return db.goals.update(id, changes)
}

export function deleteGoal(id) {
  return db.transaction('rw', db.goals, db.completions, async () => {
    await db.completions.where('goalId').equals(id).delete()
    await db.goals.delete(id)
  })
}

/** Set a goal's mark for a day: 'done', 'skipped', or null to clear it. */
export async function setCompletion(goalId, day, status) {
  const existing = await db.completions.where({ goalId, day }).first()
  if (!status) return existing && db.completions.delete(existing.id)
  if (existing) return db.completions.update(existing.id, { status })
  return db.completions.add({ goalId, day, status })
}

/** Mark several unmarked days at once (e.g. all unaccounted days as "not today"). */
export function markDays(goalId, days, status) {
  return db.completions.bulkAdd(days.map((day) => ({ goalId, day, status })))
}

/** Quick tap: done ↔ cleared (a skip becomes done). */
export async function toggleCompletion(goalId, day = dayKey()) {
  const existing = await db.completions.where({ goalId, day }).first()
  return setCompletion(goalId, day, existing?.status === 'done' ? null : 'done')
}

// ---- Backup ----------------------------------------------------------------

const TABLES = ['categories', 'checkins', 'goals', 'completions']
const FORMAT = 'moody-backup'

export async function exportData() {
  const data = {}
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), data }
}

/** Throws a user-facing error if `backup` isn't a usable Moody backup. */
export function validateBackup(backup) {
  if (backup?.format !== FORMAT || typeof backup.data !== 'object' || backup.data === null) {
    throw new Error("This file isn't a Moody backup.")
  }
  for (const t of TABLES) {
    if (!Array.isArray(backup.data[t])) throw new Error(`This backup is damaged (missing ${t}).`)
  }
}

/** Replaces everything on this device with the backup's contents. */
export async function importData(backup) {
  validateBackup(backup)
  // Backups made before skips existed have no status: those were all check-offs.
  const completions = backup.data.completions.map((c) => ({ status: 'done', ...c }))
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(t === 'completions' ? completions : backup.data[t])
    }
  })
}

export async function eraseAll() {
  await db.delete()
  location.reload()
}
