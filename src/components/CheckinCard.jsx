import { useState } from 'react'
import Sheet from './Sheet'
import CheckInForm from './CheckInForm'
import { Icon } from './Icon'
import { deleteCheckin, updateCheckin } from '../lib/db'
import { formatTime } from '../lib/dates'
import { fillFor } from '../lib/score'

export default function CheckinCard({ checkin, categories, allCategories }) {
  const [editing, setEditing] = useState(false)

  // Show ratings for every category this check-in has, including archived ones.
  const rated = allCategories.filter((c) => checkin.ratings[c.id])
  // When editing, offer active categories plus any archived ones already rated.
  const editable = allCategories.filter((c) => !c.archived || checkin.ratings[c.id])

  async function remove() {
    if (confirm(`Delete the ${formatTime(checkin.createdAt)} check-in? This can't be undone.`)) {
      await deleteCheckin(checkin.id)
    }
  }

  return (
    <article className="rounded-2xl bg-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <time className="font-semibold tabular">{formatTime(checkin.createdAt)}</time>
        <div className="-mr-2 flex">
          <button type="button" onClick={() => setEditing(true)} aria-label="Edit check-in" className="rounded-full p-2 text-ink-2 active:bg-surface-2">
            <Icon name="edit" className="h-4.5 w-4.5" />
          </button>
          <button type="button" onClick={remove} aria-label="Delete check-in" className="rounded-full p-2 text-ink-2 active:bg-surface-2">
            <Icon name="trash" className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {rated.map((c) => (
          <li key={c.id} className="flex items-center gap-1.5 text-sm">
            <span className="h-3 w-3 rounded-sm" style={{ background: fillFor(checkin.ratings[c.id]) }} aria-hidden="true" />
            <span className="text-ink-2">{c.name}</span>
            <span className="font-semibold tabular">{checkin.ratings[c.id]}</span>
          </li>
        ))}
      </ul>

      {checkin.note && <p className="mt-3 whitespace-pre-wrap border-t border-line pt-3 text-sm">{checkin.note}</p>}

      {editing && (
        <Sheet title={`Edit ${formatTime(checkin.createdAt)} check-in`} onClose={() => setEditing(false)}>
          <CheckInForm
            categories={editable.length ? editable : categories}
            initial={checkin}
            submitLabel="Save changes"
            onSubmit={async (entry) => {
              await updateCheckin(checkin.id, entry)
              setEditing(false)
            }}
          />
        </Sheet>
      )}
    </article>
  )
}
