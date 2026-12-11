import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta, setMeta } from '../lib/db'
import { isInstalled, isIOS } from '../lib/backup'

/**
 * First-run introduction for new people. Shown once; people who already have
 * data (they used Moody before this screen existed) never see it.
 */
export default function Welcome() {
  const state = useLiveQuery(async () => {
    const [welcomed, checkins, goals] = await Promise.all([getMeta('welcomed'), db.checkins.count(), db.goals.count()])
    return { show: !welcomed && checkins === 0 && goals === 0, existing: !welcomed && (checkins > 0 || goals > 0) }
  }, [])
  const [step, setStep] = useState(0)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    if (state?.existing) setMeta('welcomed', true)
  }, [state?.existing])

  if (!state?.show || closed) return null

  const finish = () => {
    setClosed(true)
    setMeta('welcomed', true)
    // The install tip was just shown here; hold the home-screen reminder card for a few days.
    setMeta('nudgeSnoozedUntil', Date.now() + 3 * 86_400_000)
  }

  const installed = isInstalled()
  const steps = [
    {
      title: 'Welcome to Moody',
      body: (
        <>
          <p>Check in whenever you like. Rate how you’re doing from 1 to 5 in a few areas, like mood, energy and focus.</p>
          <p>Add a note or tags if you want. Over time, Trends shows your days, weeks, months and patterns.</p>
          <p>There’s also a Goals tab for habits you want to keep up.</p>
        </>
      ),
    },
    {
      title: 'Only on this phone',
      body: (
        <>
          <p>No account, no servers, no tracking. Nothing you enter ever leaves this device.</p>
          <p>
            That also means nobody can recover it for you. Every so often, save a backup in{' '}
            <span className="text-ink">Settings</span>. It’s also how you’d move to a new phone.
          </p>
        </>
      ),
    },
    {
      title: installed ? 'You’re all set' : 'Make it an app',
      body: installed ? (
        <p>Moody is on your home screen and works offline. Tap below to do your first check-in.</p>
      ) : isIOS() ? (
        <>
          <p>
            In Safari, tap the <span className="text-ink">Share</span> button, then{' '}
            <span className="text-ink">Add to Home Screen</span>.
          </p>
          <p>It opens like a normal app, works offline, and Safari won’t clear your data.</p>
        </>
      ) : (
        <>
          <p>
            Open your browser menu and tap <span className="text-ink">Install app</span> or{' '}
            <span className="text-ink">Add to Home screen</span>.
          </p>
          <p>It opens like a normal app and works offline.</p>
        </>
      ),
    },
  ]
  const last = step === steps.length - 1
  const s = steps[step]

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg" role="dialog" aria-modal="true" aria-label="Welcome">
      <div className="safe-top mx-auto flex w-full max-w-lg flex-1 flex-col px-6 pb-8 pt-6">
        <div className="flex justify-end">
          {!last && (
            <button type="button" onClick={finish} className="px-2 py-2 text-sm text-ink-2">
              Skip
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center">
          <img src="./favicon.svg" alt="" className="mb-8 h-20 w-20" />
          <h1 className="mb-4 text-3xl font-bold">{s.title}</h1>
          <div className="space-y-3 text-base leading-relaxed text-ink-2">{s.body}</div>
        </div>

        <div className="safe-bottom">
          <div className="mb-6 flex justify-center gap-2" aria-hidden="true">
            {steps.map((_, i) => (
              <span key={i} className={`h-2 rounded-full transition-all ${i === step ? 'w-6 bg-accent' : 'w-2 bg-line'}`} />
            ))}
          </div>
          <div className="flex gap-3">
            {step > 0 && (
              <button type="button" onClick={() => setStep(step - 1)} className="h-14 flex-1 rounded-2xl bg-surface font-semibold">
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => (last ? finish() : setStep(step + 1))}
              className="h-14 flex-[2] rounded-2xl bg-accent-strong text-lg font-semibold text-white"
            >
              {last ? 'Start checking in' : 'Next'}
            </button>
          </div>
          <p className="mt-3 text-center text-xs text-ink-2" aria-live="polite">
            {step + 1} of {steps.length}
          </p>
        </div>
      </div>
    </div>
  )
}
