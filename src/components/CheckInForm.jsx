import { useState } from 'react'
import ScoreRow from './ScoreRow'
import { Icon } from './Icon'
import { addTag } from '../lib/db'
import { useTags } from '../lib/hooks'

/**
 * Ratings + optional note. Used for new check-ins and for editing.
 * Categories can be skipped; at least one rating is needed to save.
 */
export default function CheckInForm({ categories, initial, submitLabel = 'Save', onSubmit }) {
  const [ratings, setRatings] = useState(initial?.ratings ?? {})
  const [note, setNote] = useState(initial?.note ?? '')
  const [tagIds, setTagIds] = useState(initial?.tagIds ?? [])
  const [saving, setSaving] = useState(false)

  const ratedCount = categories.filter((c) => ratings[c.id]).length

  const setRating = (id, v) =>
    setRatings((r) => {
      const next = { ...r }
      if (v) next[id] = v
      else delete next[id]
      return next
    })

  async function submit(e) {
    e.preventDefault()
    if (!ratedCount || saving) return
    setSaving(true)
    try {
      // Keep ratings for archived categories when editing an old check-in.
      await onSubmit({ ratings, note, tagIds })
      if (!initial) {
        setRatings({})
        setNote('')
        setTagIds([])
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {categories.map((c) => (
        <ScoreRow key={c.id} category={c} value={ratings[c.id] ?? null} onChange={(v) => setRating(c.id, v)} />
      ))}

      <TagPicker selected={tagIds} onChange={setTagIds} />

      <label className="block rounded-2xl bg-surface p-4">
        <span className="mb-2 block text-base font-semibold">
          Note <span className="font-normal text-ink-2">(optional)</span>
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder="What's going on?"
          className="w-full resize-none rounded-xl bg-surface-2 p-3 text-base text-ink placeholder:text-ink-2/70 focus:outline-2 focus:outline-accent"
        />
      </label>

      <button
        type="submit"
        disabled={!ratedCount || saving}
        className="h-14 rounded-2xl bg-accent-strong text-lg font-semibold text-white transition-opacity disabled:opacity-40"
      >
        {ratedCount ? submitLabel : 'Rate at least one to save'}
      </button>
    </form>
  )
}

/** Optional tags: tap to toggle, or make a new one inline. */
function TagPicker({ selected, onChange }) {
  const all = useTags({ includeArchived: true })
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  if (!all) return null

  // Hidden tags still show when an older check-in already has them.
  const shown = all.filter((t) => !t.archived || selected.includes(t.id))
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  async function create(e) {
    e?.preventDefault()
    const n = name.trim()
    if (n) {
      const id = await addTag(n)
      if (!selected.includes(id)) onChange([...selected, id])
    }
    setName('')
    setAdding(false)
  }

  return (
    <fieldset className="rounded-2xl bg-surface p-4">
      <legend className="sr-only">Tags</legend>
      <div className="mb-3 text-base font-semibold">
        Tags <span className="font-normal text-ink-2">(optional)</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {shown.map((t) => {
          const on = selected.includes(t.id)
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(t.id)}
              className={`rounded-full border px-3.5 py-2 text-sm ${on ? 'border-accent-strong bg-accent-strong font-semibold text-white' : 'border-line text-ink'}`}
            >
              {t.name}
            </button>
          )
        })}
        {adding ? (
          <input
            autoFocus
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            onBlur={create}
            onKeyDown={(e) => {
              if (e.key === 'Enter') create(e)
              if (e.key === 'Escape') { setName(''); setAdding(false) }
            }}
            placeholder="New tag"
            aria-label="New tag name"
            className="w-32 rounded-full border border-accent bg-surface-2 px-3.5 py-2 text-sm focus:outline-none"
          />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 rounded-full border border-dashed border-line px-3.5 py-2 text-sm text-ink-2">
            <Icon name="plus" className="h-3.5 w-3.5" /> New
          </button>
        )}
      </div>
    </fieldset>
  )
}
