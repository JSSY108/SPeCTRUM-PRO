# dev/smoke ? popup smoke harness

A Playwright-based smoke harness for the SPeCTRUM Pro popup and PPTX viewer.
Its purpose is to prove that a refactor of the extension JavaScript changes
nothing observable: run it on the old code, run it again on the new code, and
compare the two output directories with `--compare`. If every scenario
MATCHes, the refactor is behaviour-preserving at the level this harness can
see.

## What it covers

- `popup.html` on all three surfaces: default (popup), `?mode=full`,
  `?mode=floating`.
- Each surface with the three themes (light / dark / glass), applied through
  the storage key `appTheme` and `localStorage.spectrum_theme` that
  `theme-init.js` reads.
- Top-level tab switching by clicking the real `.tab-btn[data-tab=...]`
  controls (Activities, Timetable, Materials, Filters, Support).
- Activities sub-tabs (announcements / assignments / tests / attendance) via
  the `?sub=` URL parameter ? the app’s real navigation path. The
  `.sub-tab-btn` pills in popup.html sit inside the permanently hidden
  "compatibility bridge" div, so they are never visible in any surface and
  cannot be clicked; `?sub=` drives the same `switchActivitiesSubTab` code.
- Full-tab view modes (calendar / timeline / list / timetable) by clicking the
  real left-rail `#rail-mode-*` buttons, which call `setFullTabMode`. This is
  the only surface where `#cal-grid` renders, so `calDayCells` is non-zero
  there.
- The popup-surface sidebar switch to Courses mode via
  `#btn-sidebar-mode-courses` (the only visible view control on the compact
  surface).
- `pptx_viewer.html` once.
- For every scenario it records: page errors, console error/warning messages,
  every `chrome.runtime` / tabs / notifications / scripting call the page made
  (via the stub’s `window.__smoke.messages`), every blocked network URL,
  a normalised snapshot of `document.body.outerHTML` plus the
  `<html>` attributes, and render counts (see below).

## Render counts

Each scenario’s JSON has a `counts` object so an empty-render regression
shows up immediately:

- `announcementsCards` / `assignmentsCards` / `testsCards` /
  `attendanceCards`: `.spectrum-card` elements inside the corresponding
  `#*-list` container. The renderers emit `spectrum-card card-notice /
  card-assignment / card-test / card-attendance`, so this one class is the
  stable marker across all four lists.
- `dateFilteredCards`: cards in `#date-filtered-activities-list` (the popup
  day-filtered stream).
- `timelineNodes`: children of `#timeline-track`.
- `calDayCells`: `.cal-grid-cell` elements in `#cal-grid` ? only rendered in
  the full-tab calendar view.
- `timetableSessionCards`: `.tt-session-card` in `#timetable-grid`.
- `courseTreeItems`, `materialsFileRows`: the materials tree.
- `kpiCards`: KPI counter elements.

## What it cannot cover

- Real SPeCTRUM pages: every http/https request is routed to an empty 200 and
  recorded; the popup renders purely from the seeded
  `chrome.storage.local` fixture.
- The background service worker: `chrome.runtime.sendMessage` is stubbed to
  record the message and answer `undefined`.
- Content scripts, browser chrome, real cookies (the stub reports no
  MoodleSession cookie, so the popup takes its "logged out, cached data"
  path ? exactly what we want for deterministic snapshots).
- Perceptual visual diffs: screenshots are captured for every scenario but are
  compared by sha256, then per pixel with a per-channel tolerance (default 3);
  not a perceptual diff. See
  "Screenshots" below.

## Determinism

- The clock is frozen at `2026-10-14T09:30:00+08:00`
  (`page.clock.install`); after each page settles the harness advances the
  fake clock by 5 s and waits 300 ms.
- `Math.random` is replaced by a mulberry32 PRNG seeded with a constant in
  the stub, before any page script runs.
- Initial storage comes from `dev/smoke/fixture.json` (3 courses with
  materials, 3 announcements, 5 assignments/tests, 3 attendances, all dated
  relative to the frozen clock).

## HTML snapshot normalisations

Only true run-to-run noise is stripped (everything else must match exactly):

- `blob:` URLs → `blob:<UUID>`.
- `data:...;base64,` payloads → `data:...;base64,<B64>`.
- Chromium’s injected `style` attribute on the `<html>` element is
  emptied.

## How to run

Requirements: Node.js and a Playwright install plus a Chrome executable.
The runner does not bundle them; point it at yours:

```powershell
$env:NODE_PATH = "<npm root -g>/@playwright/cli/node_modules"
$env:PWEXE = "<path to chrome.exe>"
node dev/smoke/run.js --out <dir>           # record all scenarios
node dev/smoke/run.js --compare <dirA> <dirB>  # diff two recordings
```

`--out` writes one JSON per scenario plus `summary.json`. `--compare` prints
MATCH/DIFF per scenario, shows the first differing lines of any DIFF, and
exits 1 if any scenario differs.

## Screenshots

`run.js --out <dir>` also saves one PNG per scenario to
`<dir>/screenshots/<scenario-id>.png` (taken after the DOM snapshot, so it
shows exactly the state that was snapshotted, even when a click failed). A
failed screenshot is recorded as `screenshotError` in the scenario JSON and in
`summary.json` and never aborts the run; a scenario that fails outright has no
PNG. `compare.js` ignores both fields.

The pointer is parked in the bottom-right corner of the viewport before each capture so hover tooltips don't appear.

Each scenario is rendered at the real size of its surface:

| Surface | Scenarios | Viewport |
| --- | --- | --- |
| Toolbar popup, floating panel page | default, `?mode=floating`, `?sub=...`, popup interactions | 780x600 |
| Full tab | `?mode=full` | 1440x900 |
| PPTX viewer | `pptx-viewer` | 1280x800 |

Compare two recordings side by side:

```powershell
node dev/smoke/screens.js <dirA> <dirB> [--report <file.html>] [--tolerance <n>]
```

It prints `SAME` / `SAME~` / `CHANGED` / `ONLY-A` / `ONLY-B` per image plus
counts, and writes `<dirB>/screens-report.html` (or the `--report` path):
changed images first, then SAME~ images, A and B side by side; only exact
SAME images are collapsed at the bottom. Exit code 0 means nothing is CHANGED or ONLY-*, 1 means something
differs, 2 means bad arguments. A missing directory or `screenshots` folder
counts as empty. If neither side has any screenshot it prints
`no screenshots found in <dirA> or <dirB>` to stderr, writes no report and
exits 2. `run.js --out` deletes the output dir's `screenshots` folder before
recording, so stale PNGs from an earlier run cannot pass as current.

The comparison rule: identical sha256 is SAME. On a hash mismatch both PNGs are
decoded (Node `zlib`, 8-bit RGB/RGBA only; anything else is reported as
CHANGED with an "unsupported PNG" reason) and compared pixel by pixel. A pixel
differs if any channel differs by more than the tolerance (default 3, set with
`--tolerance <n>`). No differing pixel means SAME, printed as `SAME~ <id> (max
delta N)`; otherwise CHANGED, with the differing-pixel count and max delta.
Different dimensions are CHANGED. This is a thresholded pixel check, not a
perceptual diff.

The tolerance exists because the screenshots are not byte-deterministic: two
runs of unchanged code gave hash mismatches on 2 of 24 images
(`popup-full-glass`, `interact-tab-tab-timetable`), both with max delta 1 on 3
and 95 pixels (gradient and anti-aliasing noise). With `--tolerance 0` those
show as CHANGED.

The viewports above differ from the default 1280x720 used before screenshots
were added, so DOM snapshots (and some counts) change against recordings made
with the old harness. Record a fresh baseline with the new harness before
comparing a refactor.

## Failure policy

Every UI interaction uses a 5 second timeout. If a click fails, the scenario
records `{ "scenarioError": "<message>" }` and the runner continues with the
next scenario ? the run never aborts on a single bad control. The same
protection wraps whole-scenario failures in the runner loop. `summary.json`
and `--compare` both surface `scenarioError`, so a failing control shows up
in the comparison instead of silently truncating the run.

## Files

- `screens.js` - screenshot side-by-side report for two recordings.
- `run.js` ? the Node runner (record + compare).
- `chrome-stub.js` ? browser-side fake of `window.chrome`, injected before
  any page script runs.
- `fixture.json` ? seeded `chrome.storage.local` content.

Do not modify anything under `spectrum_extension/` when changing the harness:
the harness is the measuring instrument, the extension is the subject.

## Comparing a refactor (use compare.js)

`run.js --compare` compares raw output and reports noise as differences. For before/after checks use
`node dev/smoke/compare.js <dirA> <dirB>`, which first normalises four kinds of known noise:
diagnostics-log timestamps, stack-frame locations (a move changes file paths and line numbers),
`<script>` tags and blank lines in the snapshot, and the timeline's `scroll-behavior` toggle, which
flips on a real-time timer. Two runs of unchanged code give 0 differences with it.

Known gap: the `interact-tab-tab-support` scenario cannot click `.tab-btn[data-tab="tab-support"]`
(5 s timeout); it records `scenarioError` and the rest of the run continues.
