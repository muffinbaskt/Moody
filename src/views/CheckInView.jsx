import { useEffect, useState } from 'react'
import CheckInForm from '../components/CheckInForm'
import SafetyNudge from '../components/SafetyNudge'
import { addCheckin } from '../lib/db'
import { useCategories, useLastCheckin } from '../lib/hooks'
import { timeAgo } from '../lib/dates'

export default function CheckInView({ onNavigate }) {
  const categories = useCategories()
  const last = useLastCheckin()
  const [saved, setSaved] = useState(false)
  const [formKey, setFormKey] = useState(0)

  useEffect(() => {
    if (!saved) return
    const t = setTimeout(() => setSaved(false), 2500)
    return () => clearTimeout(t)
  }, [saved])

  if (!categories) return null

  async function save(entry) {
    await addCheckin(entry)
    setSaved(true)
    setFormKey((k) => k + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const greeting = (() => {
    const h = new Date().getHours()
    return h < 5 ? 'Late night check-in' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  })()

  return (
    <div>
      <header className="mb-4">
        <h1 className="text-2xl font-bold">{greeting}</h1>
        <p className="text-sm text-ink-2">
          {last ? `Last check-in ${timeAgo(last.createdAt)}` : 'How are you doing right now?'}
        </p>
      </header>

      <SafetyNudge />

      {categories.length === 0 ? (
        <div className="rounded-2xl bg-surface p-6 text-center text-ink-2">
          No categories yet.{' '}
          <button type="button" className="text-accent underline" onClick={() => onNavigate('settings')}>
            Add some in Settings
          </button>
        </div>
      ) : (
        <CheckInForm key={formKey} categories={categories} onSubmit={save} />
      )}

      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center transition-all duration-300 ${
          saved ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        }`}
      >
        {saved && (
          <span className="rounded-full bg-surface-2 px-5 py-2.5 text-sm font-medium shadow-lg">
            ✓ Saved
          </span>
        )}
      </div>
    </div>
  )
}
