import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta, setMeta } from '../lib/db'
import { isInstalled, isIOS, saveBackup } from '../lib/backup'

const DAY = 86_400_000
const BACKUP_EVERY = 30 * DAY // nudge when the last backup is older than this
const SNOOZE = 7 * DAY

/**
 * Data only lives on this device, so gently suggest the two things that keep
 * it safe: installing to the home screen (browsers can clear storage for
 * sites that aren't installed) and saving a backup now and then.
 * Shows at most one card at a time; "Not now" hides it for a week.
 */
export default function SafetyNudge() {
  const [hidden, setHidden] = useState(false)
  const info = useLiveQuery(async () => {
    const [snoozedUntil, lastBackupAt, first] = await Promise.all([
      getMeta('nudgeSnoozedUntil'),
      getMeta('lastBackupAt'),
      db.checkins.orderBy('createdAt').first(),
    ])
    return { snoozedUntil: snoozedUntil ?? 0, lastBackupAt, firstAt: first?.createdAt }
  }, [])

  if (!info || hidden || Date.now() < info.snoozedUntil) return null

  const now = Date.now()
  let card = null
  if (!isInstalled()) {
    card = {
      title: 'Add Moody to your home screen',
      body: isIOS()
        ? 'Tap the Share button, then “Add to Home Screen.” Installed, your check-ins are safer: Safari can clear data for websites you haven’t added.'
        : 'Open your browser menu and tap “Install app” or “Add to Home screen.” It opens like a normal app and works offline.',
    }
  } else if (info.firstAt && now - info.firstAt > 7 * DAY && (!info.lastBackupAt || now - info.lastBackupAt > BACKUP_EVERY)) {
    const weeks = info.lastBackupAt ? Math.floor((now - info.lastBackupAt) / (7 * DAY)) : null
    card = {
      title: weeks ? `Last backup was ${weeks} weeks ago` : 'Save a backup?',
      body: 'Everything lives only on this phone. A backup file is how you’d get it back on a new one.',
      action: { label: 'Save backup', run: saveBackup },
    }
  }
  if (!card) return null

  const snooze = () => {
    setHidden(true)
    setMeta('nudgeSnoozedUntil', Date.now() + SNOOZE)
  }

  return (
    <aside className="mb-4 rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-semibold">{card.title}</h2>
      <p className="mt-1 text-sm text-ink-2">{card.body}</p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={snooze} className="px-3 py-2 text-sm text-ink-2">
          Not now
        </button>
        {card.action && (
          <button
            type="button"
            onClick={async () => (await card.action.run()) && setHidden(true)}
            className="rounded-full bg-accent-strong px-4 py-2 text-sm font-semibold text-white"
          >
            {card.action.label}
          </button>
        )}
      </div>
    </aside>
  )
}
