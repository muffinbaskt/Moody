import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000

/**
 * Shows when a new version of the app has downloaded. The new version waits
 * until the user taps Reload, so nothing in progress (like a half-filled
 * check-in) is lost to a surprise refresh.
 */
export default function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine && !registration.installing) registration.update().catch(() => {})
      }
      // Installed apps stay open for days; check hourly and whenever reopened.
      setInterval(check, HOUR)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })

  if (!needRefresh) return null

  function reload() {
    updateServiceWorker(true)
    // The new version normally takes over and reloads the page itself.
    // If that doesn't happen promptly, reload anyway so the tap is never a no-op.
    setTimeout(() => window.location.reload(), 3000)
  }

  return (
    <div role="status" className="sticky top-0 z-30 -mx-4 mb-4 px-4 pt-2">
      <div className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-surface-2 py-2.5 pl-4 pr-2 shadow-lg">
        <span className="flex-1 text-sm font-semibold">Update available</span>
        <button type="button" onClick={() => setNeedRefresh(false)} className="px-2 py-2 text-sm text-ink-2">
          Later
        </button>
        <button type="button" onClick={reload} className="rounded-full bg-accent-strong px-4 py-2 text-sm font-semibold text-white">
          Reload
        </button>
      </div>
    </div>
  )
}
