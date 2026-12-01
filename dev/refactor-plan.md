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

## Still over 2,000 lines

| File | Lines | Shape |
|---|---|---|
| `popup/popup.js` | 15,010 | one `DOMContentLoaded` async arrow function |
| `popup/modules/timetable.js` | 4,197 | one IIFE `(function (window) { ... })` |
| `popup/modules/materials.js` | 3,819 | one IIFE |

These can't be cut by line range: a function body can't span script files, and everything inside
shares the function's local scope.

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
