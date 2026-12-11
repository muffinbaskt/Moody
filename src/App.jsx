import { useState } from 'react'
import CheckInView from './views/CheckInView'
import TrendsView from './views/TrendsView'
import GoalsView from './views/GoalsView'
import SettingsView from './views/SettingsView'
import { Icon } from './components/Icon'
import UpdateBanner from './components/UpdateBanner'
import UndoToast from './components/UndoToast'
import Welcome from './components/Welcome'

const TABS = [
  { id: 'checkin', label: 'Check in', icon: 'plus', View: CheckInView },
  { id: 'trends', label: 'Trends', icon: 'chart', View: TrendsView },
  { id: 'goals', label: 'Goals', icon: 'check', View: GoalsView },
  { id: 'settings', label: 'Settings', icon: 'gear', View: SettingsView },
]

export default function App() {
  const [tab, setTab] = useState('checkin')
  const { View } = TABS.find((t) => t.id === tab)

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <main className="safe-top flex-1 px-4 pb-28 pt-4">
        <UpdateBanner />
        <View onNavigate={setTab} />
      </main>

      <UndoToast />
      <Welcome />

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-lg">
          {TABS.map((t) => {
            const active = t.id === tab
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-xs ${
                  active ? 'text-ink' : 'text-ink-2'
                }`}
              >
                <Icon name={t.icon} className={`h-6 w-6 ${active ? 'text-accent' : ''}`} />
                {t.label}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
