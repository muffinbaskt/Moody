import { useState } from 'react'
import ScoreRow from './ScoreRow'

/**
 * Ratings + optional note. Used for new check-ins and for editing.
 * Categories can be skipped; at least one rating is needed to save.
 */
export default function CheckInForm({ categories, initial, submitLabel = 'Save', onSubmit }) {
  const [ratings, setRatings] = useState(initial?.ratings ?? {})
  const [note, setNote] = useState(initial?.note ?? '')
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
      await onSubmit({ ratings, note })
      if (!initial) {
        setRatings({})
        setNote('')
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
