import { exportData, setMeta } from './db'
import { dayKey } from './dates'

/**
 * Save a backup file: the share sheet on phones (Files / Drive / etc.),
 * a download elsewhere. Returns true if it was saved (not cancelled).
 */
export async function saveBackup() {
  const backup = await exportData()
  const name = `moody-backup-${dayKey()}.json`
  const file = new File([JSON.stringify(backup, null, 2)], name, { type: 'application/json' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Moody backup' })
      await setMeta('lastBackupAt', Date.now())
      return true
    } catch (e) {
      if (e.name === 'AbortError') return false
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  await setMeta('lastBackupAt', Date.now())
  return true
}

/** Running as an installed app (home screen), not a browser tab. */
export function isInstalled() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
}

export function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}
