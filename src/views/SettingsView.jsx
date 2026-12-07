import { useRef, useState } from 'react'
import Sheet from '../components/Sheet'
import { Icon } from '../components/Icon'
import { addCategory, eraseAll, exportData, importData, moveCategory, updateCategory, validateBackup } from '../lib/db'
import { useCategories } from '../lib/hooks'
import { dayKey } from '../lib/dates'

export default function SettingsView() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <CategoriesSection />
      <DataSection />
      <AboutSection />
    </div>
  )
}

function Section({ title, description, children }) {
  return (
    <section>
      <h2 className="px-1 font-semibold">{title}</h2>
      {description && <p className="mb-2 px-1 text-sm text-ink-2">{description}</p>}
      <div className="mt-2">{children}</div>
    </section>
  )
}

// ---- Categories ------------------------------------------------------------

function CategoriesSection() {
  const all = useCategories({ includeArchived: true })
  const [editing, setEditing] = useState(null) // null | 'new' | category
  if (!all) return null

  const active = all.filter((c) => !c.archived)
  const hidden = all.filter((c) => c.archived)

  async function hide(c) {
    if (confirm(`Remove “${c.name}” from check-ins? Past ratings are kept, and you can restore it later.`)) {
      await updateCategory(c.id, { archived: true })
    }
  }

  return (
    <Section title="Check-in categories" description="Rated 1–5 on every check-in. Name each one so 5 is the best.">
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        {active.map((c, i) => (
          <li key={c.id} className="flex items-center gap-1 py-2 pl-4 pr-1">
            <button type="button" onClick={() => setEditing(c)} className="min-w-0 flex-1 py-1 text-left">
              <div className="truncate font-medium">{c.name}</div>
              <div className="truncate text-xs text-ink-2">
                1 {c.low} → 5 {c.high}
              </div>
            </button>
            <IconButton icon="up" label={`Move ${c.name} up`} disabled={i === 0} onClick={() => moveCategory(c.id, -1)} />
            <IconButton icon="down" label={`Move ${c.name} down`} disabled={i === active.length - 1} onClick={() => moveCategory(c.id, 1)} />
            <IconButton icon="close" label={`Remove ${c.name}`} onClick={() => hide(c)} />
          </li>
        ))}
        <li>
          <button type="button" onClick={() => setEditing('new')} className="flex w-full items-center gap-2 px-4 py-3.5 font-medium text-accent">
            <Icon name="plus" className="h-4 w-4" /> Add category
          </button>
        </li>
      </ul>

      {hidden.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 px-1 text-xs text-ink-2">Removed (history kept)</p>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            {hidden.map((c) => (
              <li key={c.id} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-ink-2">{c.name}</span>
                <button type="button" onClick={() => updateCategory(c.id, { archived: false })} className="text-sm font-medium text-accent">
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && <CategoryEditor category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Section>
  )
}

function IconButton({ icon, label, onClick, disabled }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className="rounded-full p-2.5 text-ink-2 active:bg-surface-2 disabled:opacity-20">
      <Icon name={icon} className="h-4.5 w-4.5" />
    </button>
  )
}

function CategoryEditor({ category, onClose }) {
  const [name, setName] = useState(category?.name ?? '')
  const [low, setLow] = useState(category?.low ?? '')
  const [high, setHigh] = useState(category?.high ?? '')
  const valid = name.trim().length > 0

  async function save(e) {
    e.preventDefault()
    if (!valid) return
    const data = { name: name.trim(), low: low.trim() || 'Low', high: high.trim() || 'High' }
    if (category) await updateCategory(category.id, data)
    else await addCategory(data)
    onClose()
  }

  const field = 'w-full rounded-xl bg-surface-2 p-3 text-base focus:outline-2 focus:outline-accent'

  return (
    <Sheet title={category ? 'Edit category' : 'New category'} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className="block">
          <span className="mb-1.5 block text-sm text-ink-2">Name</span>
          <input autoFocus={!category} value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="e.g. Calm" className={field} />
          <span className="mt-1.5 block text-xs text-ink-2">
            Tip: name it so 5 is the best. “Calm” works better than “Anxiety.”
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-sm text-ink-2">1 means</span>
            <input value={low} onChange={(e) => setLow(e.target.value)} maxLength={20} placeholder="e.g. Tense" className={field} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm text-ink-2">5 means</span>
            <input value={high} onChange={(e) => setHigh(e.target.value)} maxLength={20} placeholder="e.g. Relaxed" className={field} />
          </label>
        </div>
        {category && <p className="text-xs text-ink-2">Renaming keeps all past ratings attached.</p>}
        <button type="submit" disabled={!valid} className="h-12 rounded-2xl bg-accent-strong font-semibold text-white disabled:opacity-40">
          {category ? 'Save changes' : 'Add category'}
        </button>
      </form>
    </Sheet>
  )
}

// ---- Backup ----------------------------------------------------------------

function DataSection() {
  const fileRef = useRef(null)
  const [message, setMessage] = useState(null)

  async function doExport() {
    const backup = await exportData()
    const name = `moody-backup-${dayKey()}.json`
    const file = new File([JSON.stringify(backup, null, 2)], name, { type: 'application/json' })

    // On phones, the share sheet lets people save to Files / Drive / etc.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Moody backup' })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function doImport(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMessage(null)
    try {
      const backup = JSON.parse(await file.text())
      validateBackup(backup)
      const counts = `${backup.data.checkins.length} check-ins and ${backup.data.goals.length} goals`
      if (!confirm(`Replace everything on this device with ${counts} from the backup? Current data will be lost.`)) return
      await importData(backup)
      setMessage({ ok: true, text: 'Backup restored.' })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof SyntaxError ? "That file isn't a Moody backup." : err.message })
    }
  }

  async function doErase() {
    if (!confirm('Erase all check-ins, goals and categories on this device?')) return
    if (!confirm('Are you sure? This cannot be undone unless you have a backup.')) return
    await eraseAll()
  }

  const btn = 'flex w-full items-center justify-between px-4 py-3.5 text-left font-medium'

  return (
    <Section
      title="Backup"
      description="Your data only exists on this device. Save a backup now and then. It's the only way to recover if you clear your browser or switch phones."
    >
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        <button type="button" onClick={doExport} className={btn}>
          Save a backup file
        </button>
        <button type="button" onClick={() => fileRef.current.click()} className={btn}>
          Restore from backup
        </button>
        <button type="button" onClick={doErase} className={`${btn} text-danger`}>
          Erase all data
        </button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={doImport} />
      {message && (
        <p role="status" className={`mt-2 px-1 text-sm ${message.ok ? 'text-good' : 'text-danger'}`}>
          {message.text}
        </p>
      )}
    </Section>
  )
}

// ---- About -----------------------------------------------------------------

function AboutSection() {
  return (
    <Section title="Privacy">
      <div className="space-y-2 rounded-2xl bg-surface p-4 text-sm text-ink-2">
        <p>
          <span className="font-semibold text-ink">Everything stays on this device.</span> There are no accounts, no servers and no
          tracking. Nothing you enter is ever sent anywhere.
        </p>
        <p>
          To install: on iPhone, tap Share → <span className="text-ink">Add to Home Screen</span>. On Android, tap the menu →{' '}
          <span className="text-ink">Install app</span>. It works offline after that.
        </p>
      </div>
    </Section>
  )
}
