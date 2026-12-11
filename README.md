# Moody

A private check-in and goals app. Rate yourself 1–5 across a few categories,
add an optional note, and see daily and weekly trends. Track repeating goals
alongside it.

**Fully offline.** All data lives in the browser's IndexedDB on the user's own
device. There are no accounts, no backend, and no network requests for data.
Hosting the app only serves its code; each person's data stays with them.

**Live:** https://moody.bbqsauce.fit

## Develop

```sh
npm install
npm run dev       # local dev server
npm test          # goal scheduling + date logic tests
npm run build     # production build → dist/
npm run preview   # serve the production build
```

## Share it with people

Pushing to `main` runs the tests, builds, and deploys to GitHub Pages
(`.github/workflows/deploy.yml`), served at **moody.bbqsauce.fit** via a
`CNAME` record (`moody` → `muffinbaskt.github.io`) at Porkbun. People open the
link and choose **Add to Home Screen** (iPhone: Share menu; Android: browser
menu → Install app). After the first visit it works offline.

> **Don't change the address once people use it.** Browser storage is tied to
> the exact domain, so a new URL opens empty. Anyone moving would need to save
> a backup at the old address and restore it at the new one.

## How it works

- **Check-ins:** each check-in stores a timestamp, `{ categoryId: score }`, a
  note, and optional `tagIds`. Categories can be skipped. Check-ins can be
  edited or deleted (with Undo).
- **Tags:** starter set (Slept badly, Caffeine, Exercise, Outside, Social, Work
  stress), editable in Settings or added inline while checking in. Removing a
  tag hides it but keeps it on past check-ins.
- **Trends:** Day, Week, Month (calendar colored by one category's daily
  average; tap a day to open it), Patterns, and Notes (searchable journal of
  check-ins with notes or tags).
- **Categories:** start with Mood, Energy, Focus, Motivation, Awake. Users can
  rename, reorder, add, and remove them. Removing hides a category but keeps its
  past ratings; it can be restored. Convention: **5 is always the best**, so one
  color scale works for everything.
- **Goals:** repeat every N days, weeks or months. Two kinds:
  - *Set schedule* (every day, or chosen weekdays, optionally every Nth week):
    each scheduled day needs a ✓ or ✗; unmarked past days show as
    "unaccounted for" and can be bulk-marked "not today".
  - *Flexible* (every N days/weeks/months with no weekdays): counted **from
    the last check-off**; late goals say "Ready since …".
  Goals can be paused (paused days never count against you), and can end on a
  date or after N check-offs (then they move to "Finished"). Changing a
  schedule applies from that day on (`repeatSince`), so history isn't re-judged.
  Older goals with only `intervalDays` are read through `scheduleOf()`.
- **Patterns** (Trends tab): ratings by time of day, and average ratings on
  days with each tag / each goal done vs. other days. Computed on-device.
- **Undo:** deleting a check-in or goal, removing a category or tag, and
  bulk-marking days all show an Undo toast (`src/lib/undo.js`).
- **Welcome:** a 3-step intro on first run (what it is, data stays on the
  phone, how to install). People with existing data skip it.
- **Safety nudges:** the Check in tab suggests installing to the home screen
  (browsers may clear data for sites that aren't installed) and, once
  installed, a backup if the last one is over 30 days old.
- **Backup:** Settings → Save a backup file (JSON). Restore replaces everything
  on the device. This is the only way to move data between devices or recover
  after clearing browser data.

## Code map

| Path | What |
|---|---|
| `src/lib/db.js` | Dexie schema, default categories, all writes, backup/restore |
| `src/lib/goals.js` | Repeat rules, status, pauses, streaks (tested in `goals.test.js`) |
| `src/lib/insights.js` | Time-of-day and goal-vs-rating patterns (tested) |
| `src/lib/backup.js` | Save a backup file, install detection |
| `src/lib/dates.js` | Local day keys and DST-safe day math |
| `src/lib/stats.js` | Averages and per-day grouping |
| `src/lib/score.js` | 1–5 color ramp (one hue, brighter = better) |
| `src/views/` | The four tabs: Check in, Trends, Goals, Settings |
| `src/components/` | Rating row, charts, heatmap, sheets |
