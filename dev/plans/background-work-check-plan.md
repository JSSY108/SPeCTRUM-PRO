# Background check for new work: plan

Status: plan audited (see the end). D2 decided (option B). D1-A approved by the owner on
2026-12-17 ("allow the one new page in the checker"). Implementation on branch
`joseph/background-work-check`.
Mockup: `dev/plans/background-check-mockup/index.html` (screens in `screens/`, rendered by `render.js`).

## What the user asked for

USER SAID:
1. "should we add background sync to it" (answered: yes, a narrow version)
2. "yes, write the plan and mockup but also make it by default on"
3. "Also use /plan-audit to audit your plan after done"

## Scope

The extension's service worker checks SPeCTRUM for **new assignments and quizzes** while the popup
is closed, and shows a desktop notification for each new one. The feature is **on by default**.

Out of scope for v1: announcements, materials, attendance (the attendance daemon already covers it),
writing the popup's cache from the background, and changes to how the popup sync itself works
beyond the two small hooks in Part 4.

## Why not just call `refreshActivities` from the background

- Every fetcher builds a `DOMParser`; MV3 service workers have none. Chrome's offscreen document
  (`chrome.offscreen.createDocument`, reason `DOM_PARSER`) has a DOM and can load the existing
  fetcher scripts unchanged.
- `refreshActivities` (backend/sync/refresh.js:3-399) drives popup UI and saves through
  `popupDebounceSaveCache` (frontend/preferences/preferences-and-consent.js:74-87, a 400 ms timer).
  It returns `undefined` on every path, success or failure (refresh.js:380-399).
- The list is cleaned by `sanitizeAssignments` (preferences-and-consent.js:169), popup-only.
- The sync lock is memory-only (frontend/core/state.js: `isSyncingActivities`,
  `currentSyncAbortController`, `syncStartTime`).

So the background job **detects and notifies; it never writes the popup's cache keys**
(`cachedAssignments`, `cachedCoursesData`, ...). When it finds something new it sets a flag, and the
popup runs its normal sync the next time it opens.

## Decision D1 (needs the repo owner): where the offscreen page lives

An offscreen document is an `.html` page inside the extension. The structure checker allows none
outside the closed `popup/` set:

- `dev/check-structure.js:26-36` `POPUP_ALLOWED`: closed list; the block says "Changing anything in
  this block needs the repo owner's approval" (line 20).
- `dev/check-structure.js:39` `ALLOWED_EXTS` has no `.html`, so `backend/**/x.html` fails `naming`.
- `dev/check-structure.js:368` only treats `popup/popup.html` and `popup/pptx_viewer.html` as pages
  that load scripts, so a script loaded only by the new page fails `loaded`.

AGENTS.md says to stop and ask instead of working around this. Options:

- **D1-A (recommended):** the owner approves a constants change: `OFFSCREEN_PAGES = new
  Set(['backend/work-check/work-check.html'])`, accepted by placement and naming, and added to the
  page list at line 368 so its scripts count as loaded and its duplicate-global check runs on its
  own (it is a separate global scope).
- **D1-B:** regex parsing in the service worker, no new page. Rejected: a second, weaker copy of
  `fetchCourseAssignments` (backend/fetchers/assignments.js:4-498) that drifts from the popup's,
  against AGENTS.md workflow step 2.
- **D1-C:** drop the feature.

The rest of this plan assumes D1-A.

## Decision D2 (mockup): **B chosen** (user, 2026-12-17)

A "Background check" section above Attendance (popup.html:857) with two rows: the "Check for new
work" switch (on by default) and a "How often" select (1 / 2 / 3 / 6 hours, values 60 / 120 / 180 /
360, default 180, label "Every 3 hours (Recommended)"). Both controls save themselves
(`data-pref-autosave`). Render: `screens/b-popup-light.png`, `screens/b-popup-dark.png`.
Option A (one row in the Courses card) was not picked.

## Storage keys (new)

| Key | Type | Default | Written by |
|---|---|---|---|
| `backgroundWorkCheckEnabled` | boolean | `true` (absent = on) | Preferences switch (self-saving, `data-pref-autosave`) |
| `backgroundWorkCheckInterval` | number, minutes: 60, 120, 180 or 360 (anything else -> 180) | `180` | Preferences "How often" select (self-saving) |
| `workCheckCourses` | `[{ id, code, name }]` | `[]` | popup, in `refreshActivities` right after `coursesToScan` is computed (refresh.js:213) |
| `workCheckState` | object | `{}` | background.js only |

`workCheckState` = `{ lastAttemptAt, lastSuccessAt, lastResult: 'ok'|'logged-out'|'no-courses'|
'skipped-recent'|'error', nextRunAt, knownIds: string[] (cap 3000, newest kept),
seededCourseIds: string[], pendingPopupSync: boolean, pendingSince: number,
newItems: [{ id, title, courseCode, dueDateStr, url }] (cap 20) }`.

Every read of the switch uses `get({ backgroundWorkCheckEnabled: true })`, so absent means on.

`workCheckCourses` exists because `cachedCoursesData` is not the active set: the Materials tab
overwrites it with its own course list (backend/materials/moodle-files.js:174-185,
frontend/materials/materials-tree.js:213-222). The popup's sync scans
`filterCoursesByScope(coursesData, courseScope)` (refresh.js:213); writing that list as
`workCheckCourses` gives the background the same set.

## Parts

Parts 1 and 2 land in **one change**: Part 1 alone makes `npm run check` fail with `missing-ref` on
the not-yet-created page (check-structure.js:368-371).

### Part 1: checker allowance (only after D1-A is approved)

FILES: `dev/check-structure.js` constants block (lines 20-46), placement/naming (225-260), page list (363-384).
CHANGES: add `OFFSCREEN_PAGES`; placement and naming accept exactly those paths; the loop at 368
iterates `['popup/popup.html', 'popup/pptx_viewer.html', ...OFFSCREEN_PAGES]`. A missing page is a
`missing-ref` failure like the other two.
VERIFY (after Part 2 exists): `npm run check` prints OK; a temporary stray
`backend/work-check/other.html` fails `naming` (delete it after); a script referenced only by
`work-check.html` passes `loaded`.

### Part 2: offscreen page and runner

New folder `spectrum_extension/backend/work-check/` (node in `memory-graph.json`, row in the
`MEMORY_GRAPH.md` folder map; edges: background.js `message` -> work-check, work-check `includes`
fetchers, occ, frontend/core).

`work-check.html` loads, in this order: `../../frontend/core/state.js` (declares
`currentSyncAbortController`, read bare by `fetchWithTimeout` at frontend/core/helpers.js:150),
`../../frontend/core/csp-diagnostics.js` (`logDiag`; its `document.getElementById` is null-safe),
`../../popup/modules/utils.js` (`extractTextWithLineBreaks` at :567, used by
course-page-modules.js:32-35 to split multi-line OCC labels; an IIFE over `window`),
`../../frontend/core/helpers.js` (`formatDateKey`, `fetchWithTimeout`), `../occ/occ-matcher.js`,
`../occ/occ-ranges.js`, `../occ/section-occ.js` (plus `../occ/occ-split.js` if any of these
reference it), `../fetchers/date-parsing.js`, `../fetchers/courses.js`,
`../fetchers/course-page-modules.js`, `../fetchers/assignments.js`, then `work-check-runner.js`.

`work-check-runner.js` (new): one `chrome.runtime.onMessage` listener that only answers messages
with `target === 'work-check'` and `type === 'WORK_CHECK_RUN'`. Payload
`{ courses: [{ id, code, name }], trustedOccs: { [courseId]: occNumber } }`. Offscreen documents
only get `chrome.runtime`, so the runner never touches `chrome.storage`.

1. **Login probe** (not `fetchEnrolledCoursesDirectly`, which returns `loggedIn: false` for network
   errors and 5xx too, courses.js:17-20 and 133-136):
   `fetchWithTimeout('https://spectrum.um.edu.my/my/courses.php', { credentials: 'include', redirect: 'manual' }, 12000)`.
   `opaqueredirect`, 401/403, or a URL containing `/login/` or `microsoftonline.com` -> reply
   `{ ok: false, reason: 'logged-out' }`. A thrown error or 5xx -> `{ ok: false, reason: 'error' }`.
2. **Per-course failure tracking.** `fetchCourseAssignments` swallows every error and resolves `[]`
   (assignments.js:13-118, 120-214, 217-498), so `Promise.allSettled` can't see failures. The runner
   fetches **one course at a time** and replaces the global `fetchWithTimeout` binding (a function
   declaration in helpers.js, so it is writable) with a wrapper that calls the original and counts,
   for the current course, every throw, non-2xx status, or final URL containing `/login/` or
   `microsoftonline.com`. A course with any counted failure goes in `failedCourses` and its items
   are dropped from the reply.
3. **Tagging.** Each item gets `stale: isPastSemesterStale(item.dueDate, item.title, now, item.courseName)`
   (date-parsing.js:113) and `otherOcc`: when `trustedOccs[courseId]` is set,
   `SectionOcc.verdict(title, item.occSpill ? '' : (item.occSection || ''), occ) === OccMatcher.Verdict.OTHER`,
   the same call `isOtherOccAssignment` makes (frontend/activities/deadlines-and-hidden.js:56-66);
   otherwise `false`.
4. Reply `{ ok: true, items, failedCourses }`.

EDGES:
- One course fails: it is in `failedCourses`, its items absent, other courses still reported.
- Every course fails: `ok: true`, `items: []`, `failedCourses` = all; background records `error`.
- Session expires mid-run: the wrapper sees `/login/` URLs, those courses count as failed.
- Message without `target: 'work-check'`: ignored (return false), so it never answers popup messages.
- A run longer than 3 minutes: background gives up, closes the document, result `error`.

### Part 3: scheduling, diffing and notifications (background.js)

FILES: `spectrum_extension/backend/background/background.js` (1409 lines; adds ~220, stays under 2000).
`manifest.json`: add `"offscreen"` to `permissions`.

**Alarm.** A second alarm `WORK_CHECK_ALARM = 'spectrum_work_check'`, independent of the attendance
alarm so it runs with auto-attendance off. Armed on `onInstalled`, `onStartup`, worker start
(non-forcing, like `setupAlarm(false)` at line 305), on `UPDATE_WORK_CHECK` from the popup, and on
`storage.onChanged` for `backgroundWorkCheckEnabled`, `backgroundWorkCheckInterval` and
`workCheckCourses` (extend the key check of the listener at line 324; attendance rescheduling stays
as it is).

**Next run.** `when = max((lastAttemptAt || now - interval + 2 min) + interval, now + MIN_SLEEP_SECONDS * 1000)`,
then the quiet-hours rule from `computeNextCheckPlan` (lines 198-215): a time from 23:00 to 07:30
moves to the next 07:45. `lastAttemptAt` is written on **every** wake, whatever the result, so a
non-`ok` run can't re-arm in the past and loop. Disabled -> clear the alarm, `nextRunAt: 0`.
With `lastResult === 'no-courses'` the alarm is not re-armed until `workCheckCourses` changes.

**Run.** A module-level `workCheckRunning` flag is the mutex; a second wake while it is set returns.
On the alarm: write `lastAttemptAt`. If disabled, stop. If `cachedActivitiesTime` is newer than 30
minutes, record `skipped-recent`. If `workCheckCourses` is empty, record `no-courses`. Otherwise:

- Offscreen document: wrap `createDocument({ url: 'backend/work-check/work-check.html', reasons: ['DOM_PARSER'], justification: 'Read SPeCTRUM pages to find new assignments' })`
  in try/catch. If it throws because a document already exists (a worker killed mid-run left one),
  `closeDocument()` and create again. No `chrome.runtime.getContexts` (Chrome 116+, and the manifest
  has no `minimum_chrome_version`). Always `closeDocument()` in `finally`.
- Send `{ target: 'work-check', type: 'WORK_CHECK_RUN', courses: workCheckCourses, trustedOccs }`.
  `trustedOccs` mirrors `OccTrust.occFor` (backend/sync/occ-trust.js:74-81): for each course, the
  number in `courseOccs[cid]` unless it is empty or equals `courseOccGuessed[cid]`.

**Diff.** Per course:
- A course not in `seededCourseIds` (first run, an extension update, a newly added course) is
  **seeded silently**: its fetched ids go into `knownIds`, the course into `seededCourseIds`, no
  notifications. Courses in `failedCourses` are neither seeded nor diffed this run.
- For a seeded course, an item is new when its id is not in `knownIds` ∪ ids in `cachedAssignments`,
  and `!isSubmitted`, and `!stale`, and `!otherOcc`, and its URL contains `/mod/assign/` or
  `/mod/quiz/` (not `/mod/url/` or `/mod/page/`, the URL rule of `isNonAssessmentItem`,
  card-views.js:99-120), and its title doesn't match the keyword rule at card-views.js:107. All
  fetched ids, new or filtered out, are added to `knownIds`.

**Notify.** Up to 3 new items: one notification each, id `workcheck_<itemId>`, title
`New in <courseCode>`, message `<title> · due <dueDateStr>` (or `· no due date`). More than 3: one
summary, `<n> new assignments and quizzes`, message lists course codes. Use
`showDesktopNotification` (line 1397). Clicking a `workcheck_` notification opens
`popup/popup.html?mode=full&view=due` (`view` is read at frontend/boot/popup-boot-1.js:281 through
`duNormalizeFullTabMode`; confirm `due` is accepted); extend the click handler at line 559.

**Record.** `ok` run: `lastSuccessAt`, `lastResult`, `newItems`; when anything was new,
`pendingPopupSync = true` and `pendingSince = now`. `logged-out` or `error`: `knownIds` and
`seededCourseIds` unchanged. Clear `pendingPopupSync` in the `storage.onChanged` listener when
`cachedActivitiesTime` changes to a value greater than `pendingSince` (that is when the popup's
debounced save has really landed). Log each run with `appendBackgroundLog('WorkCheck', ...)`.

EDGES:
- Popup opens mid-run: no conflict; the job writes only `workCheckState`.
- Worker killed mid-run: `workCheckRunning` resets with the worker; the leftover offscreen document
  is closed by the create-retry above.
- An item the popup later hides or sanitizes away: may have been notified once, never twice
  (its id is in `knownIds`).
- Machine asleep past the alarm: Chrome fires it on wake; the floor and quiet-hours rule apply to the
  next one.
- Extension update: `onInstalled` re-arms; `knownIds` and `seededCourseIds` survive in storage.local.
- New semester: new courses arrive through `workCheckCourses` and are seeded silently on first sight.

### Part 4: popup side

- **Preferences section** per D2 (option B) in `spectrum_extension/popup/popup.html`: a new
  `pref-section` inserted right before the Attendance section (line 857), markup matching the
  render in `dev/plans/background-check-mockup/render.js` (`SECTION_B`), using the existing
  `pref-row`, `pref-switch` and `pref-select` classes; no new CSS expected. Strings in `frontend/core/i18n.js` with En/BM/中
  entries beside the `pref-auto-att-*` ids; `updatePreferencesTranslations()` (i18n.js:1345 calls
  `renderNextCheckLabel()`, 1371-1376 translate the interval options by index) must also call the
  new status renderer and translate the "How often" select's four options.
- **Load/save** next to the auto-attendance switch: frontend/boot/popup-boot-3.js:26-35 (self-saving,
  then `chrome.runtime.sendMessage({ type: 'UPDATE_WORK_CHECK' })`) and
  frontend/preferences/preferences-and-consent.js:49-52 for reload. The checkbox starts checked when
  the key is absent. New keys go in the defaults object near frontend/boot/popup-boot-2.js:43.
- **Live updates:** the `storage.onChanged` handler at frontend/boot/popup-boot-6.js:310-316 also
  reacts to `workCheckState`, `backgroundWorkCheckEnabled` and `backgroundWorkCheckInterval`
  (re-render the status line, sync the controls across open surfaces).
- **Status line** from `workCheckState`: "Last checked: <time> · Next: <time>"; `logged-out` ->
  "Last check couldn't sign in. Open SPeCTRUM to sign in again."; `error` -> "Last check failed.
  It will try again at <time>."; never run -> "Not checked yet".
- **Active course list:** in `refreshActivities`, right after `coursesToScan` (refresh.js:213), write
  `workCheckCourses` as `[{ id, code, name }]`.
- **Pending sync:** on popup boot, if `workCheckState.pendingPopupSync` is set, the cache is not
  empty (popup-boot-6.js:261-265 already runs `refreshActivities(true)` on an empty cache) and
  `isSyncingActivities` is false, call `refreshActivities(false)` once. The popup never clears the
  flag; background.js does when `cachedActivitiesTime` advances (Part 3).

EDGES: switch turned off while a run is in flight (the run finishes, no alarm re-armed); popup opened
while logged out with the flag set (the sync shows the normal login prompt; the flag stays set);
long status text in the 780 px popup (the subtitle wraps, as in the mockup); dark mode.

## Verification

- `npm run index`, `npm run check` -> OK.
- Smoke harness: `dev/smoke/screens.js <before> <after>` shows only `interact-tab-tab-filters`
  changed, and `summary.json` has no new `pageErrors` or `consoleErrors`. (`compare.js` will report a
  DIFF in every popup scenario, because each `bodyHtml` snapshot contains the hidden Preferences
  section; that diff is expected and should only show the new rows.)
- Offscreen page: open `work-check.html` from `chrome://extensions` > Inspect views while a run is
  active; zero console errors at load.
- Manual in Chrome: load unpacked; in the service worker console call the alarm handler; the
  offscreen document appears and closes; the first run seeds silently; remove one id from
  `workCheckState.knownIds` and `cachedAssignments`, run again, one notification appears and its
  click opens the Due view; signed out of SPeCTRUM -> `logged-out`, no notification; offline ->
  `error`, not `logged-out`; the next alarm is always in the future (`chrome.alarms.get`).
- Screenshots of the final Preferences row(s) in light and dark from the running extension, sent in
  the chat.

## Implementer routing

Parts 1+2+3 -> one `wf-implementer` (checker allowance, page, runner and background share one
message contract and must land together). Part 4 -> `wf-implementer` (option B). Audit:
`wf-auditor` (Opus): new permission, persistence and a message protocol.

## Plan audit (2026-12-17)

Challengers: Carbon ran (10 findings, repo untouched), ILMU failed (watchdog stop at 40 commands,
exit 125, no findings block).

| # | From | Section | Finding | Ruling | Plan change |
|---|---|---|---|---|---|
| 1 | Carbon | Part 2 | `fetchCourseAssignments` swallows errors and returns `[]`, so `failedCourses` is always empty and partial outages corrupt seeding (assignments.js:13-118 try/catch, verified) | ACCEPT | one course at a time + wrapped `fetchWithTimeout` counts failures per course |
| 2 | Carbon | Part 3 | next run computed from `lastRunAt` written only on success can land in the past and loop | ACCEPT | `lastAttemptAt` on every wake, floor at now + 30 s, no re-arm on `no-courses` |
| 3 | Carbon | Part 4 | `refreshActivities` returns undefined on all paths and saves through a 400 ms debounce, so "clear after success" can't work (refresh.js:380-399, verified) | ACCEPT | background clears the flag when `cachedActivitiesTime` passes `pendingSince`; popup skips if empty cache or syncing |
| 4 | Carbon | Part 1 | Part 1 alone fails `missing-ref` (check-structure.js:368-371, verified) | ACCEPT | Parts 1+2(+3) land together |
| 5 | Carbon | Parts 2-3 | notifications for other-OCC items; `extractTextWithLineBreaks` missing (deadlines-and-hidden.js:56-66, course-page-modules.js:32-35, verified) | ACCEPT | pass `trustedOccs`, tag `otherOcc` in the runner, load `popup/modules/utils.js` |
| 6 | Carbon | Part 2 | `fetchEnrolledCoursesDirectly` returns `loggedIn: false` on network errors and 5xx (courses.js:17-20, 133-136, verified) | ACCEPT | own login probe separating logged-out from error |
| 7 | Carbon | Part 3 | upgrading users and Materials-written `cachedCoursesData` cause false notifications (moodle-files.js:174-185, materials-tree.js:213-222, verified) | ACCEPT | per-course silent seeding, `workCheckCourses` written by the popup, keyword rule added |
| 8 | Carbon | Part 3 | reuse vs return-early contradiction; `getContexts` needs Chrome 116 | ACCEPT | single mutex, create-retry after closing a leftover document, no `getContexts` |
| 9 | Carbon | Part 4 | `storage.onChanged` (popup-boot-6.js:310-316) and `updatePreferencesTranslations` (i18n.js:1345, 1371-1376) not listed (verified) | ACCEPT | both added |
| 10 | Carbon | Verification | `compare.js` diffs `bodyHtml`, which always contains the Preferences markup (run.js:217, verified) | ACCEPT | use `screens.js` + error counts; expected `compare.js` diff noted |
