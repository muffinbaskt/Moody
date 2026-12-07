// Calendar-day helpers. Days are local-time "YYYY-MM-DD" keys so that goal
// schedules and daily stats follow the user's own clock, and day math is done
// on UTC-normalized dates so daylight-saving shifts never add/lose a day.

const MS_PER_DAY = 86_400_000

export function dayKey(date = new Date()) {
  const d = new Date(date)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Local-midnight Date for a day key. */
export function parseDayKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toUtcDays(key) {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / MS_PER_DAY
}

export function addDays(key, n) {
  const d = new Date(toUtcDays(key) * MS_PER_DAY + n * MS_PER_DAY)
  return d.toISOString().slice(0, 10)
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a, b) {
  return toUtcDays(b) - toUtcDays(a)
}

/** Monday of the week containing `key`. */
export function startOfWeek(key) {
  const weekday = (parseDayKey(key).getDay() + 6) % 7 // Mon=0 … Sun=6
  return addDays(key, -weekday)
}

export function weekDays(mondayKey) {
  return Array.from({ length: 7 }, (_, i) => addDays(mondayKey, i))
}

/** [startMs, endMs) bounds of a local calendar day. */
export function dayBounds(key) {
  const start = parseDayKey(key)
  const end = parseDayKey(addDays(key, 1))
  return [start.getTime(), end.getTime()]
}

export function formatDay(key, opts = { weekday: 'long', month: 'short', day: 'numeric' }) {
  return parseDayKey(key).toLocaleDateString(undefined, opts)
}

export function formatTime(ms) {
  return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function relativeDay(key, today = dayKey()) {
  const diff = daysBetween(today, key)
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  if (diff === 1) return 'Tomorrow'
  return formatDay(key, { weekday: 'short', month: 'short', day: 'numeric' })
}

export function timeAgo(ms, now = Date.now()) {
  const mins = Math.round((now - ms) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}
