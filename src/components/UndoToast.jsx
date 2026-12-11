import { useEffect, useState } from 'react'
import { subscribeUndo } from '../lib/undo'

const SHOW_MS = 6000

export default function UndoToast() {
  const [offer, setOffer] = useState(null)

  useEffect(() => subscribeUndo(setOffer), [])
  useEffect(() => {
    if (!offer) return
    const t = setTimeout(() => setOffer(null), SHOW_MS)
    return () => clearTimeout(t)
  }, [offer])

  if (!offer) return null

  async function undo() {
    const { undo } = offer
    setOffer(null)
    await undo()
  }

  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
      <div key={offer.key} className="flex items-center gap-4 rounded-full bg-surface-2 py-2 pl-5 pr-2 text-sm shadow-lg">
        <span>{offer.message}</span>
        <button type="button" onClick={undo} className="rounded-full px-3 py-1.5 font-semibold text-accent active:bg-line">
          Undo
        </button>
      </div>
    </div>
  )
}
