// Score → color. One hue, brighter = better (validated ordinal ramp, see index.css).
export const SCORE_FILL = {
  1: 'var(--color-s1)',
  2: 'var(--color-s2)',
  3: 'var(--color-s3)',
  4: 'var(--color-s4)',
  5: 'var(--color-s5)',
}

/** Fill for an average like 3.4 → nearest step. */
export function fillFor(value) {
  if (value === null || value === undefined) return null
  return SCORE_FILL[Math.min(5, Math.max(1, Math.round(value)))]
}

/** Text that stays legible inside a score fill: near-black on the light steps. */
export function inkOn(value) {
  return Math.round(value) >= 4 ? '#0b0b0b' : '#ffffff'
}
