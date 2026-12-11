import { useDeferredValue, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import CheckinCard from './CheckinCard'
import { db } from '../lib/db'
import { useTags } from '../lib/hooks'

const PAGE = 30

/** Every check-in with a note or tags, newest first, searchable. */
export default function Journal({ categories, allCategories }) {
  const [query, setQuery] = useState('')
  const [tagId, setTagId] = useState(null)
  const [limit, setLimit] = useState(PAGE)
  const q = useDeferredValue(query.trim().toLowerCase())
  const tags = useTags({ includeArchived: true })
  const entries = useLiveQuery(
    () => db.checkins.orderBy('createdAt').reverse().filter((c) => !!c.note || c.tagIds?.length > 0).toArray(),
    [],
  )
  if (!entries || !tags) return null

  const nameOf = new Map(tags.map((t) => [t.id, t.name]))
  const used = tags.filter((t) => entries.some((e) => e.tagIds?.includes(t.id)))
  const matches = entries.filter((e) => {
    if (tagId && !e.tagIds?.includes(tagId)) return false
    if (!q) return true
    if (e.note.toLowerCase().includes(q)) return true
    return (e.tagIds ?? []).some((id) => nameOf.get(id)?.toLowerCase().includes(q))
  })

  // Group the visible entries under month headings.
  const groups = []
  for (const e of matches.slice(0, limit)) {
    const label = new Date(e.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] })
    groups.at(-1).items.push(e)
  }

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl bg-surface p-8 text-center text-ink-2">
        Notes and tags from your check-ins will collect here, like a journal.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setLimit(PAGE)
        }}
        placeholder="Search notes and tags"
        aria-label="Search notes and tags"
        className="w-full rounded-xl bg-surface p-3 text-base placeholder:text-ink-2/70 focus:outline-2 focus:outline-accent"
      />
      {used.length > 0 && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Filter by tag">
          {[{ id: null, name: 'All' }, ...used].map((t) => (
            <button
              key={t.id ?? 'all'}
              type="button"
              role="radio"
              aria-checked={tagId === t.id}
              onClick={() => {
                setTagId(t.id)
                setLimit(PAGE)
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${tagId === t.id ? 'border-accent-strong bg-accent-strong font-semibold text-white' : 'border-line text-ink-2'}`}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      {matches.length === 0 && <p className="px-1 py-6 text-center text-sm text-ink-2">Nothing matches.</p>}

      {groups.map((g) => (
        <section key={g.label} className="flex flex-col gap-3">
          <h2 className="mt-2 px-1 text-sm font-semibold text-ink-2">{g.label}</h2>
          {g.items.map((e) => (
            <CheckinCard key={e.id} checkin={e} categories={categories} allCategories={allCategories} showDate />
          ))}
        </section>
      ))}

      {matches.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)} className="h-12 rounded-2xl bg-surface font-medium text-accent">
          Show more ({matches.length - limit} left)
        </button>
      )}
    </div>
  )
}
