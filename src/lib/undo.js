// A tiny channel between "something was deleted" and the Undo toast.
const listeners = new Set()

/** Show "<message> · Undo" for a few seconds. `undo` restores what was removed. */
export function offerUndo(message, undo) {
  for (const fn of listeners) fn({ message, undo, key: Date.now() })
}

export function subscribeUndo(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
