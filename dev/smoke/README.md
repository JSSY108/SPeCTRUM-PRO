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
- Visual pixel differences: the comparison is DOM/HTML-level.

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

## Failure policy

Every UI interaction uses a 5 second timeout. If a click fails, the scenario
records `{ "scenarioError": "<message>" }` and the runner continues with the
next scenario ? the run never aborts on a single bad control. The same
protection wraps whole-scenario failures in the runner loop. `summary.json`
and `--compare` both surface `scenarioError`, so a failing control shows up
in the comparison instead of silently truncating the run.

## Files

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
