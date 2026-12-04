# UI v2: before and after log

The v2 redesign lands in parts. Each part gets a folder here with its "after" screenshots and a page
saying what changed. When every part is done, this folder also holds the full before and after.

| Part | What it covers | Commits | Logged |
|---|---|---|---|
| [Part one](part-01/README.md) | Full-tab: Timeline becomes Due, List becomes Updates | `e874c6a`..`c5f8505` | 2026-12-02 |
| [Part two](part-02/README.md) | Weekly timetable, popup and full tab | `1da9869` | 2026-12-02 |
| [Part three](part-03/README.md) | Full-tab calendar: grid, event chips, day panel | `fb5eac2`..`ec2fbd2` | 2026-12-03 |

## Where the images live

| Folder | What it is | Changes later? |
|---|---|---|
| `baseline/` | Every catalogued surface as it looked before v2 (commit `b878ec0`) | Never. This is the "before" for the whole project |
| `part-NN/` | The surfaces that part changed, as they looked when it landed | Never |
| `../screenshots/` | The current UI, used by the [catalog](../README.md) | Retaken with each part |

`baseline/` is the v1 catalog's 43 screenshots, plus dark and glass shots of Timeline and List, which
the v1 catalog didn't have.

## Adding a part

1. Add shots for any new screen or state to [capture-screenshots.js](../capture-screenshots.js).
2. Retake `../screenshots/` (commands at the end of the [catalog](../README.md#recreating-the-screenshots)).
   Use the `PWEXE` Chrome given there, and compare against a fresh render of the old commit, because a
   different browser build can shift text rendering across the whole page.
3. Copy the shots that part changed into `part-NN/`. Keep the file names.
4. Write `part-NN/README.md`. "Before" links to the previous part that changed that screen, or to
   `baseline/` if none did.
5. Add a row to the table above.

## Final before and after

Not started. After the last part, pair every file in `baseline/` with its screen in `../screenshots/`.
Most file names match. Screens that were renamed or replaced:

| Before (`baseline/`) | After (`../screenshots/`) | Part |
|---|---|---|
| `full-timeline*.png` | `full-due*.png` | 1 |
| `full-list*.png` | `full-updates*.png` | 1 |
