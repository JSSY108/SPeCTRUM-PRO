# File-split refactor: status and the remaining plan

Goal: no hand-written file over 2,000 lines (`libs/` is vendored and exempt), laid out as
`frontend/` and `backend/`, then by feature, so the file for a function is easy to find.
Every step is a pure move, proven by a byte check or by `dev/smoke` (24 scenarios, old and new
compare equal with `dev/smoke/compare.js`).

## Done (branch `joseph`)

| Commit | What | Proof |
|---|---|---|
| `fae7f5c` | `popup.css` -> 35 files in `frontend/styles/<feature>/` | concat byte-identical; same 2,309 rules and fonts in both pages |
| `830fa99` | `dev/smoke` harness | two runs of unchanged code compare equal |
| `84c8b38` | `popup.js` top-level code -> `frontend/core/*`, `frontend/preferences/glass-tuner.js`; `fetchers.js` -> `backend/fetchers/*` | concat byte-identical; acorn load-order check clean; 24/24 scenarios match |
| phase 4a | `popup.js` `DOMContentLoaded` closure -> 25 feature files, `frontend/core/popup-globals.js`, `frontend/boot/popup-boot-1..6.js`; `popup.js` is now a 34-line driver | token-level check (every function and statement once, in order, only the 42 renames changed); load-order clean; smoke differs only by the TDZ change below; Opus audit PASS |

| phase 5 | `timetable.js` IIFE -> `backend/timetable/timetable-data.js`, `frontend/timetable/{grid,mode-and-modals,export,controls}`, `frontend/core/timetable-globals.js`; `materials.js` IIFE -> `frontend/materials/{tree,preview,download-and-filters}`, `backend/materials/{moodle-files,file-utils}`, `frontend/core/materials-globals.js`; the load-time statements stay in the original files (189 and 171 lines); 18 + 77 renames | token-level iife check (64/64 + 57/57 functions, 32/32 + 100/100 statements); load-order clean over 63 scripts; smoke 24/24 equal |

Behaviour change in phase 4a: the two TDZ reads described under the plan below no longer
throw, so the first i18n refresh at boot completes and the diagnostics log gains a few lines.

## Still over 2,000 lines

| File | Lines | Shape |
|---|---|---|
| `popup/popup.html` | 2,246 | HTML shell: markup, 78 inline SVGs and 65 script tags. An extension page has no HTML includes, so cutting it means runtime-loaded partials (a behaviour change) or moving the SVGs out; not decided |

## Plan for the three closures (a codemod, not hand edits)

Measured on `popup.js` with acorn: the closure body has 687 statements declaring 468 names (199
functions, 227 `const`, 42 `let`), 5 body-level `await`s (lines 7994, 8062, 8838, 8882, 8954 of the
original file) and no body-level `return`.

1. **Rename collisions first.** 26 closure names also exist as globals or `window.*` exports in other
   modules (`escapeHtml`, `parseStructuredTestDetails`, `getUmAcademicInfo`, `extractOccs`, ...), and 2
   shadow popup's own top-level names (`extractOccs`, `fullListWheelCooldown`). Hoisting them unchanged
   would change which function other modules call. The codemod renames each (e.g. `escapeHtml` ->
   `popupEscapeHtml`) with scope analysis, so only references bound to the closure's declaration change.
   Needs a scope analyser (`eslint-scope` from npm, dev-only, not installed yet).
2. **Hoist declarations.** Function declarations move to top-level feature files
   (`frontend/activities/*`, `frontend/timetable/*`, `backend/sync/*`, ...) using the section map in
   `MEMORY_GRAPH.md`. `const`/`let` declarations become top-level `let x;` in
   `frontend/core/dom-refs.js`, and the initialiser stays where it was as `x = ...;`.
3. **Keep execution order.** The remaining executable statements stay in order, split into
   `bootPart1()...bootPartN()` (each under 2,000 lines, async where an `await` falls inside) that the
   `DOMContentLoaded` handler awaits in sequence.
4. **Verify**: acorn load-order and duplicate check, `dev/smoke` 24/24 equal, then a `wf-auditor` pass.

Risk to watch: today two lookups throw TDZ errors that the app catches and logs (`railBtnPref` in
`setFullTabMode`, `kpiOverdueCard` in `updateKpiCards`). After step 2 those reads would return
`undefined` instead of throwing, which can change behaviour; the harness will show it, and the right
fix is to decide those two cases on purpose.

`timetable.js` and `materials.js` get the same treatment, with their IIFE body as the closure.

## Small moves

- `scripts/content.js`, `content.css` -> `frontend/content/`; `scripts/background.js` ->
  `backend/background/` (manifest and 4 path strings). `background.js` is 1,409 lines, under the cap;
  splitting it further would need `importScripts`, and `dev/smoke` cannot exercise the service worker.
