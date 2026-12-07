import { SCORE_FILL, inkOn } from '../lib/score'

/** One category's 1–5 picker. Tapping the selected score again clears it. */
export default function ScoreRow({ category, value, onChange }) {
  return (
    <fieldset className="rounded-2xl bg-surface p-4">
      <legend className="sr-only">{category.name}</legend>
      <div className="mb-3 text-base font-semibold">{category.name}</div>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => {
          const selected = value === n
          return (
            <button
              key={n}
              type="button"
              aria-pressed={selected}
              aria-label={`${category.name}: ${n}${n === 1 ? ` (${category.low})` : n === 5 ? ` (${category.high})` : ''}`}
              onClick={() => onChange(selected ? null : n)}
              style={selected ? { background: SCORE_FILL[n], color: inkOn(n) } : undefined}
              className={`h-12 rounded-xl text-lg font-semibold transition-colors ${
                selected ? '' : 'bg-surface-2 text-ink-2 active:bg-line'
              }`}
            >
              {n}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-xs text-ink-2">
        <span>{category.low}</span>
        <span>{category.high}</span>
      </div>
    </fieldset>
  )
}
