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

- **Check-ins:** each check-in stores a timestamp, `{ categoryId: score }`, and
  a note. Categories can be skipped. Check-ins can be edited or deleted.
- **Categories:** start with Mood, Energy, Focus, Motivation, Awake. Users can
  rename, reorder, add, and remove them. Removing hides a category but keeps its
  past ratings; it can be restored. Convention: **5 is always the best**, so one
  color scale works for everything.
- **Goals:** repeat every N days, counted **from the last check-off** (done
  Monday, every 3 days → due Thursday). A streak is check-offs in a row that each
  landed on time, and it stays alive until the goal becomes overdue. Past days
  can be toggled from the history grid to fix a missed check-off.
- **Backup:** Settings → Save a backup file (JSON). Restore replaces everything
  on the device. This is the only way to move data between devices or recover
  after clearing browser data.

## Code map

| Path | What |
|---|---|
| `src/lib/db.js` | Dexie schema, default categories, all writes, backup/restore |
| `src/lib/goals.js` | Due dates, status, streaks (tested in `goals.test.js`) |
| `src/lib/dates.js` | Local day keys and DST-safe day math |
| `src/lib/stats.js` | Averages and per-day grouping |
| `src/lib/score.js` | 1–5 color ramp (one hue, brighter = better) |
| `src/views/` | The four tabs: Check in, Trends, Goals, Settings |
| `src/components/` | Rating row, charts, heatmap, sheets |
