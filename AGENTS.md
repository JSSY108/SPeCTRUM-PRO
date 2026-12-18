# Rules for AI assistants (and the humans driving them)

Read this whole file before changing anything in this repo. The rules are short on purpose. Follow
them literally. If a rule blocks what you were asked to do, stop and tell the human which rule it is;
do not work around it.

`npm run check` enforces most of these. A commit that fails it is rejected by the pre-commit hook and
by CI. **Never** bypass it (`--no-verify`, deleting the hook, editing the checker to pass).

## One-time setup

```
npm install
```

This installs the checker's dependency and turns on the pre-commit hook (`.githooks/pre-commit`).

## The workflow, every change

1. **Find the code.** Search `dev/function-index.md` for the function name. It lists every function
   with its file and line. Use the folder map at the top of `MEMORY_GRAPH.md` to see which folder
   owns a feature. Do not guess a path.
2. **Edit the file that already owns the code.** A fix goes where the broken function is. Do not copy
   a function into a new file to "fix it there".
3. **If you add, move, rename or delete a file**, also do all of these in the same commit:
   - add/move/remove its `<script src>` or `<link href>` tag in `spectrum_extension/popup/popup.html`
     (and in `popup/pptx_viewer.html` for CSS, which loads the same stylesheets);
   - if you created a new folder, add it to `memory-graph.json` (a node) and to the folder map table
     in `MEMORY_GRAPH.md`.
4. **Regenerate the function index:** `npm run index`. Commit the updated `dev/function-index.md`.
   Never hand-edit that file.
5. **Run `npm run check`.** Fix what it reports. Repeat until it prints `OK`.
6. **Test in Chrome**: `chrome://extensions` -> reload the unpacked extension -> open the popup and
   the feature you touched. The checker proves structure, not behaviour.
7. **Commit only the files you meant to change**: `git add <paths>`, never `git add -A` or `git add .`.

## Where new code goes

| You are adding... | Put it in |
|---|---|
| A fix to an existing function | The file that already has it (step 1) |
| A new function for an existing feature | The existing file for that feature in its `frontend/<area>/` or `backend/<area>/` folder |
| Code that talks to spectrum.um.edu.my (fetching, parsing pages) | `spectrum_extension/backend/fetchers/` |
| Sync, login, cache loading | `spectrum_extension/backend/sync/` |
| Attendance taking or probing | `spectrum_extension/backend/attendance/` |
| Service-worker (background) code | `spectrum_extension/backend/background/background.js` |
| UI for a tab or modal | the matching `spectrum_extension/frontend/<area>/` folder (see the folder map) |
| CSS | an existing file in `spectrum_extension/frontend/styles/<area>/` |
| A whole new feature area | a new folder `frontend/<area>/` or `backend/<area>/`, plus the graph and folder-map entries (workflow step 3) |

`frontend/` = what the user sees (DOM, rendering, event handlers). `backend/` = data: fetching,
parsing, storage, background work. If a function does both, split it or put it where most of it is.

## Hard rules

1. **No file over 2,000 lines** (except `libs/` and `popup/popup.html`). When a file gets close,
   start a new file next to it, named for what it holds.
2. **No new files in `spectrum_extension/popup/` or `popup/modules/`.** Those folders are closed;
   new code goes under `frontend/` or `backend/`.
3. **Never edit `spectrum_extension/libs/`.** Those are vendored copies.
4. **File names**: lowercase words joined by `-`, e.g. `course-filters.js`. No spaces, capitals or
   `_`. Name the file for what it holds, not `utils2.js`, `new.js`, `fix.js` or `temp.js`.
   CSS files in `frontend/styles/` keep the `NN-name.css` form; `NN` is the load order.
5. **Every `.js` and `.css` file must be loaded** by `popup.html`, `pptx_viewer.html`, the
   offscreen page `backend/work-check/work-check.html`, `manifest.json`, or a script the service worker
   loads with `importScripts` (owner-approved 2026-12-18). A file nothing loads is
   dead code: delete it or wire it in. That offscreen page is the only `.html` file allowed outside
   `popup/` (owner-approved 2026-12-17); don't add another without the owner's approval.
6. **No `import` / `export`.** There is no bundler. Every file is a plain script that shares one
   global scope with all the others, loaded in the order of the tags in `popup.html`.
7. **No duplicate global names.** Because every script shares one global scope, a second
   `function escapeHtml` in another file silently replaces the first one. Before you add a
   top-level function, search `dev/function-index.md` for the name. If it exists, use it or pick a
   different name. The checker fails on duplicates.
8. **Script order matters.** A file can only use, at load time, what earlier tags defined. Add a new
   `<script>` tag right after the other files of the same folder, never at the top.
9. **No backup or scratch files in the repo**: no `*.bak`, `*.old`, `*-copy.js`, `*-backup.*`,
   `test.html`. Use git history instead.
10. **Do not reformat files you are not otherwise changing.** No mass re-indent, quote-style or
    line-ending changes. They bury the real change and break line references.

## The memory graph: what to update and what not to

| File | Who writes it | When |
|---|---|---|
| `dev/function-index.md` | `npm run index` only | Every commit that changes a `.js` file |
| `memory-graph.json` | You, by hand | A folder is added, removed or renamed, or how two folders talk changes (a new message type, a new shared storage key) |
| `MEMORY_GRAPH.md` folder map | You, by hand | A folder is added, removed or renamed |
| `MEMORY_GRAPH.md` below the folder map | Nobody, unless asked | It is the historical pre-split map |

Rules for `memory-graph.json`:
- Node ids are real repo paths. A folder id ends with `/`.
- **No line numbers and no line counts** in `summary` or `detail`. They go stale on the next edit.
- Every edge's `from` and `to` must be a node id.
- Edge `type` is one of `includes`, `calls`, `message`, `storage`.
- Keep a summary to one or two sentences that say what the folder is for.
- Valid JSON: no comments, no trailing commas.

## What the checker checks

`npm run check` runs `dev/check-structure.js` and `node dev/function-index.js --check`. It fails on:

- a file outside the allowed folders, or a new file in `popup/` or `popup/modules/`;
- a file over 2,000 lines;
- a bad file name or a leftover backup/scratch file;
- a `.js`/`.css` file nothing loads, or a `<script>`/`<link>` tag pointing at a missing file;
- a JS file that does not parse as a plain script (catches `import`/`export` and syntax errors);
- the same top-level name declared in two scripts that `popup.html` loads;
- `memory-graph.json` invalid, pointing at a missing path, an edge to an unknown node, or a
  `frontend/`/`backend/` folder missing from it or from the `MEMORY_GRAPH.md` folder map;
- `dev/function-index.md` out of date.

Each failure prints the rule, the file, and what to do. Do what it says. If the checker itself looks
wrong, tell the human; do not edit `dev/check-structure.js` to make it pass.
