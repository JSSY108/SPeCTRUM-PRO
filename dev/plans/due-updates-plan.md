# Plan: replace Timeline with Due and List with Updates (full-tab)

Branch: `Joseph-Frontend-Changes`. Written 2026-12-01.
Mockup: [due-updates-mockup/index.html](due-updates-mockup/index.html). Open it in Chrome and click through.
Approved screenshots: [Due, list + detail](due-updates-mockup/screens/due-list-detail.png),
[Due, board](due-updates-mockup/screens/due-board.png), [Updates](due-updates-mockup/screens/updates.png),
[course dropdown open](due-updates-mockup/screens/updates-course-dropdown.png).

The mockup is the spec for look and behaviour. Where this plan and the mockup disagree, the plan wins
(the mockup uses made-up text and a fake "today").

## USER SAID

These are the user's own words from the design review. Each is a requirement; the audit checks them first.

1. "we'll change timeline to due as in like the due page in spectrum plus"
2. "then list to change to updates page"
3. "i need more simplicity, like my android app."
4. "nope i want a layout redesign designed around the web size"
5. (about the course chips) "i don't like this part" / "make it like this instead" (coloured checkbox pills)
6. "second pic is suuperb" (Due list + detail) / "third one i don't like" (old three-pane Updates)
7. "this week should be yellow text just like the overview one, later in purple and no deadline in white, make those text larger since they are the title"
8. "each should be able to minimize and expand"
9. "i think there's too much colour that dissipates attention"
10. "try without the seperation" (no banded section headers)
11. "can add a star beside the hackathon registration deadline extended, so that users can star thier updates so they don't miss it"
12. "make it a dropdown but still retain the card design curved edges dropdown"
13. "move the drop down back to the bydate//bymonth's left. then the bar should be as wide as the content, and the content should be connected to the bar with no gaps, and looks expanded from below the dropdown"

Out of scope for this plan: Calendar (done last) and Timetable (done second last). The popup
surface (780 x 600) keeps its current timeline and calendar. Only the full-tab workstation changes.

## What exists today (facts the tasks rely on)

All paths are under `spectrum_extension/` unless they start with `dev/`.

- **Mode switch:** `setFullTabMode` in `frontend/surfaces/modes-and-windows.js:225` accepts
  `calendar | timeline | list | timetable | materials | preferences` (226) and falls back to `calendar`
  (227). It shows/hides sections at 273-279 and renders per mode at 302-349: `timeline` calls
  `renderTimelineVisualizer` (307), `list` calls `renderFullListMode` (311-318). It saves the mode to
  `localStorage.spectrum_last_fulltab_mode` (241), `chrome.storage.local.lastFullTabMode` (243) and the
  URL `?view=` (248-256). Boot restores it in `frontend/boot/popup-boot-1.js:278-288` and 618-625.
  Header title per mode: 305 (timeline month), 316 (list, `t('headers','byCourseFeed')`), 324
  (timetable). Month nav buttons are hidden for non-calendar modes at 297-300.
- **Rail buttons:** `popup/popup.html` 1333-1349, `#rail-mode-timeline` (1334), `#rail-mode-calendar`
  (1338), `#rail-mode-list` (1342), `#rail-mode-timetable` (1346). Listeners in
  `frontend/boot/popup-boot-1.js:598-601`.
- **Containers:** timeline `#timeline-visualizer-section` (`popup.html` 1386-1397), list
  `#fulllist-wrapper` (1400-~1470), both inside `main.fulltab-main-viewport` (1355).
- **Re-render after sync:** `refreshActivities` in `backend/sync/refresh.js:3` calls
  `setFullTabMode(currentFullTabMode)` when full-tab (323). Same pattern in
  `frontend/boot/popup-boot-6.js` 155, 311, 353.
- **Other callers of the old renderers (must keep working):** `renderTimelineVisualizer` is also called
  from `refresh.js:328` (popup surface) and the attendance modules (`auto-take-and-submit.js` 41, 257;
  `live-probe.js` 279, 331). `renderFullListMode` is also called from
  `frontend/activities/deadlines-and-hidden.js` 325, 385, 418, guarded by `#fulllist-wrapper` being shown.
- **Assignments and quizzes:** one array, `assignmentsData`, built by `fetchCourseAssignments`
  (`backend/fetchers/assignments.js:4`). Quizzes have `id` starting `quiz_` (192-201). Fields: `id`,
  `courseId`, `courseCode`, `courseName`, `title`, `url`, `dueDateStr` (literal `'No deadline'` when none),
  `dueDate` (null when none), `statusText`, `isSubmitted`, `isOverdue`, `isDueSoon`. Exam notices carry
  `isNotice: true`. Some items carry `contentHtml` / `contentText` from the course page (375-376).
  Submit URL today: `assign.viewUrl || assign.url` (`frontend/activities/card-views.js:491`).
- **Assignment / quiz description:** stored only when the course page shows it. Otherwise the quiz
  details code in `frontend/modals/announcements-and-tests.js` (~400-500) fetches the activity page,
  reads `#intro, .quizinfo, [data-region="activity-information"]`, and writes `contentHtml` /
  `contentText` back to `assignmentsData` and `cachedAssignments` (~490-498).
- **Announcements:** `announcementsData`, built by `fetchCourseAnnouncements`
  (`backend/fetchers/announcements.js:3`, push at 100-115). Fields: `id`, `courseId`, `courseCode`,
  `courseName`, `title`, `discussUrl`, `discussionId`, `author`, `dateStr`, `timestamp`, `preview` (always
  empty), `unread`. **The body is not stored.** `openAnnouncementModal(ann)`
  (`frontend/modals/announcements-and-tests.js:513`) renders `ann.contentHtml` if cached (541-546), else
  fetches `ann.discussUrl` with `fetchWithTimeout(..., 12000)` (577), parses it, and caches
  `ann.contentHtml` (666). Fallback URL `.../mod/forum/discuss.php?d=<discussionId>` (523, 527).
- **Storage keys already used:** `hiddenAssignmentIds`, `hiddenAssignmentDetails`
  (`frontend/activities/deadlines-and-hidden.js` 564-567, 639-642; read in `popup-boot-3.js:82-83`),
  `cachedAssignments`, `cachedAnnouncements` (`popup-boot-6.js:144-145`), `courseOccs`.
  No starred, seen or last-visit state exists. No per-course colour exists.
- **Course matching:** `isActivityForCourse(item, cInfo)` (`frontend/activities/card-views.js:336`).
- **i18n:** `frontend/core/i18n.js`, `headers` block for English at ~16 and BM at ~256 (a Chinese block
  exists too; find it the same way).
- **Themes:** light and dark come from tokens in `frontend/styles/base/02-tokens.css` (`:root` at 6,
  dark at 116). Glass needs its own rules in `frontend/styles/glass/`.
- **File sizes:** `calendar-and-full-list.js` 1683 lines and `lists-and-timeline.js` 1609 lines are near
  the 2,000-line cap. New code goes in new files, not these.
- **Smoke harness:** `dev/smoke/run.js:198` clicks `#rail-mode-<mode>`; 224 counts `#timeline-track`
  children. `UI-CATALOG/capture-screenshots.js:37` clicks rail buttons; 82 clicks "Open Full" inside
  `#fulllist-wrapper`.

## Design decisions

1. **Two new full-tab modes, `due` and `updates`**, replacing `timeline` and `list` in the full-tab rail.
   A saved `timeline` mode (localStorage, chrome.storage or `?view=`) restores as `due`; a saved `list`
   restores as `updates`. The old `timeline` and `list` code stays in place this round because the popup
   surface and the attendance modules still call it. Deleting the unreachable full-tab list code is a
   separate, later task (dead-code check first).
2. **New folder `frontend/due-updates/`** for the shared pieces and both views, and
   **`frontend/styles/due-updates/`** for their CSS. Both get a `memory-graph.json` node and a
   `MEMORY_GRAPH.md` folder-map row (AGENTS.md step 3).
3. **Due layout:** "List + detail" is the default. "Board" is the alternative behind the switch. The
   choice is saved.
4. **Due buckets** (computed against the current time, recomputed on every render):
   - Overdue: has `dueDate`, `dueDate < now`, not submitted.
   - This week: `now <= dueDate < now + 7 days`.
   - Later: `dueDate >= now + 7 days`.
   - No deadline: `dueDate` is null.
   - A submitted item whose deadline has passed is not shown. A submitted item with a future deadline
     stays in its bucket, dimmed, status "Submitted".
   - Hidden items (`hiddenAssignmentIds`) are not shown. Exam notices (`isNotice`) are not shown.
   - Sorted soonest first inside each bucket; No deadline sorted by course code then title.
5. **Countdown text:** under 1 hour "in N min"; under 24 h "in N h"; otherwise "in N d"; overdue "N days
   ago" (or "N h ago" under a day). Colour only for overdue (red) and under 24 h (yellow). All other
   countdown tags, bars and course codes are grey (USER SAID 9).
6. **Section titles:** uppercase, 16px, coloured Overdue red, This week yellow, Later purple, No deadline
   white; Updates: Starred yellow, New since last visit blue, months and courses white. No background
   band, no divider lines (USER SAID 10). Each title is a button with a chevron that collapses its
   section (USER SAID 8). Collapsed state is saved per section.
7. **Colours per theme:** add tokens to `02-tokens.css` for light and dark: `--due-week` (dark `#facc15`,
   light `#a16207`), `--due-later` (dark `#a78bfa`, light `#7c3aed`), `--due-star` (dark `#facc15`, light
   `#ca8a04`). Section titles and stars use these, never raw hex.
8. **Course colours:** a fixed palette of 8 colours assigned by sorted course code, so a course keeps its
   colour between visits: `#60a5fa #a78bfa #f59e0b #f87171 #f472b6 #34d399 #22d3ee #fb923c`. Used only
   by the course dropdown dots and checkboxes.
9. **Course dropdown** (USER SAID 5, 12, 13): one button in the page toolbar, directly left of the view
   switch (Board / List + detail on Due, By date / By course on Updates). Fixed width 360px. Shows a dot
   per ticked course, "Courses", and a label ("All courses", "No courses", one or two codes joined, or
   "N of M courses"). Opening it drops a panel straight down from the button: same width, no gap, button
   bottom corners square while open, panel top corners square, outer corners 12px. Panel rows: coloured
   checkbox, course code, course name (ellipsis). Footer: "Select all", "Clear". Click outside closes.
   The filter is shared by Due and Updates and saved as the set of **hidden** course codes, so a new
   course appears ticked.
10. **Updates list + detail:** grouping switch By date (default) / By course, saved.
    - Starred group first (all starred items, any date), then "New since last visit", then one group per
      month ("Dec", "Nov"...) in By date mode, or one group per course in By course mode. A starred item
      appears only in Starred.
    - Row: bar (blue if new, grey otherwise), date + time, title (bold if new), sub-line
      `COURSECODE · author` (course code omitted in By course mode except in Starred), star button on the
      right (visible on hover, always visible when starred).
    - Detail: course code, course name, OCC; title with a "Star" / "Starred" button beside it; three fact
      boxes From / Posted / For; body; attachments; "Open on SPeCTRUM" (opens `discussUrl` in a new tab).
    - Body: reuse the modal's fetch. Extract the fetch-parse-cache part of `openAnnouncementModal` into
      `loadAnnouncementBody(ann)` returning a Promise of the sanitised HTML, used by both the modal and
      the pane. The pane shows a loading line, then the body; on failure, a one-line error and the
      "Open on SPeCTRUM" button.
11. **Seen / new state:** `updatesLastSeenAt` (ms) and `updatesSeenIds` (array). An announcement is new
    when `timestamp > updatesLastSeenAt` and its id is not in `updatesSeenIds`. Opening it in the pane
    adds its id. "Mark all read" sets `updatesLastSeenAt = Date.now()` and clears `updatesSeenIds`. On
    first run (key missing) set `updatesLastSeenAt` to now so the user is not shown everything as new.
12. **Stars:** `starredAnnouncementIds` (array). Star buttons toggle membership and re-render. A starred
    id whose announcement no longer exists is dropped on the next save.
13. **Due detail:** crumbs; title; fact boxes Due / Time left / Status; description (`contentHtml` if
    present, else fetch the activity page the same way the quiz details code does, via a shared
    `loadActivityDescription(item)`; show "No description on SPeCTRUM" when empty); attachments if the
    description has links to `pluginfile.php`; buttons "Submit on SPeCTRUM" (assignment) / "Open quiz"
    (quiz) opening `viewUrl || url`, and "Hide from Due" (uses the existing hide path in
    `deadlines-and-hidden.js`, so the item also disappears from other views and can be restored from
    Preferences).
14. **Rail and header:** rail buttons become `#rail-mode-due` (check-circle icon, label "Due") and
    `#rail-mode-updates` (bell icon, label "Updates"), in that order above Calendar and Timetable. Each
    gets a small count badge: Due = overdue count (red), Updates = new count (blue); hidden at zero.
    Header centre title "DUE" / "UPDATES" through i18n (English, BM, Chinese). Month nav, Today and week
    pill hidden in both modes.
15. **Toolbar line:** page title, then a one-line summary: Due "N open · N overdue · N due in 24 h";
    Updates "N new since your last visit · N announcements". Refresh button calls the existing sync.

## Storage keys added

All in `chrome.storage.local`: `dueLayout` (`'split' | 'board'`), `updatesGrouping`
(`'date' | 'course'`), `dueUpdatesHiddenCourses` (array of course codes),
`dueUpdatesCollapsed` (array of section ids such as `due:later`, `upd:date:Nov`),
`starredAnnouncementIds` (array), `updatesLastSeenAt` (number), `updatesSeenIds` (array).
Add a `storage` edge for the new folder in `memory-graph.json`.

## Tasks

Code is written by subagents (global rule). T1 first; T2 and T3 then run in parallel (disjoint
files); T4 last. Every brief carries this plan's USER SAID list, the advisor trigger list, and
`npm run index` + `npm run check` as part of VERIFY.

### T1 Foundations (wf-implementer, Sonnet)

- `popup/popup.html`: replace the two rail buttons (1334, 1342) with `#rail-mode-due` and
  `#rail-mode-updates` (icons and labels per decision 14, badge span inside each). Add two empty
  sections inside `main.fulltab-main-viewport`: `#due-section` and `#updates-section`, each with a
  toolbar row and a `.dv-split` body (list column + detail pane) plus, for Due, a `#due-board`. Add the
  new `<script>` and `<link>` tags after their folders' existing tags (AGENTS.md rule 8).
- `frontend/surfaces/modes-and-windows.js`: accept `due` and `updates`; map `timeline -> due` and
  `list -> updates` on entry; show/hide the new sections; call `renderDueView()` / `renderUpdatesView()`;
  set the header titles; hide month nav, Today and week pill. Same mapping in the restore code in
  `frontend/boot/popup-boot-1.js` (278-288, 598-601, 618-625).
- `frontend/core/i18n.js`: header and rail strings for Due and Updates in all three languages.
- New `frontend/due-updates/shared-list.js`: course palette, course dropdown (render + events),
  collapsible section helper, countdown formatter, storage load/save for the keys above, rail badge
  update. Stub `renderDueView` / `renderUpdatesView` that render an empty state, so the mode switch
  works before T2/T3.
- New `frontend/styles/due-updates/40-due-updates.css` (pick the next free NN after checking existing
  numbers): toolbar, dropdown, split layout, rows, sections, detail pane, board, using tokens only. New
  tokens in `02-tokens.css` (decision 7). Glass: add minimal overrides in an existing
  `frontend/styles/glass/` file so text stays readable.
- `memory-graph.json` + `MEMORY_GRAPH.md` folder map rows for both new folders.
- `dev/smoke/run.js` and `UI-CATALOG/capture-screenshots.js`: rail mode names `timeline -> due`,
  `list -> updates`; replace the "Open Full in #fulllist-wrapper" step with clicking the first Updates
  row.

### T2 Due view (wf-implementer, Sonnet)

- New `frontend/due-updates/due-view.js`: bucket model (decision 4), list + detail render, board render,
  layout switch, detail pane (decision 13), "Hide from Due" through the existing hide function.
- `frontend/modals/announcements-and-tests.js`: extract `loadActivityDescription(item)` from the quiz
  details fetch, and make the modal call it (behaviour unchanged).

### T3 Updates view (wf-implementer, Sonnet)

- New `frontend/due-updates/updates-view.js`: grouping model (decision 10), stars (12), seen state (11),
  list + detail render, "Mark all read".
- `frontend/modals/announcements-and-tests.js`: extract `loadAnnouncementBody(ann)` from
  `openAnnouncementModal` (behaviour unchanged). T2 and T3 both touch this file, so T3 runs after T2
  finishes, or T2 and T3 each extract in a separate, clearly marked function and the second rebases on
  the first. Default: run T2 then T3 serially.

### T4 Checks and catalog (session + wf-implementer-haiku)

- `npm run index`, `npm run check` to OK.
- Smoke harness on the fixture: full-tab Due and Updates render non-zero rows; popup surface unchanged.
- Recapture UI-CATALOG screenshots for the changed surfaces.
- Audit: `wf-auditor` (Opus, xhigh) because the change adds persistence and passes 150 lines.
- Screenshot every USER SAID item from the running extension (fixture data) before reporting done.

## EDGES (required behaviour)

- **No data yet** (fresh install, before first sync): each view shows "Nothing synced yet. Press Sync."
  with the Sync button. Rail badges hidden.
- **Empty bucket / group:** the section is not rendered at all (no empty headers).
- **All courses unticked:** list shows "No courses selected" and a "Select all" link; detail pane empty.
- **Selected item disappears** (filtered out, hidden, or gone after sync): select the first visible
  item; if none, clear the detail pane.
- **Deadline passes while the page is open:** buckets and countdowns are recomputed on every render and
  once a minute while Due is visible (one interval, cleared when leaving the mode).
- **Timezone:** compare `dueDate` as an absolute instant; display dates and times in the browser's
  local time, as the rest of the extension does.
- **Duplicate items** (same `id` twice in `assignmentsData`): show once.
- **Very long titles:** one line with ellipsis in rows; full wrap in the detail title.
- **Announcement body fetch fails or times out (12 s):** detail shows the error line and "Open on
  SPeCTRUM"; no retry loop; clicking the row again retries once.
- **Logged out of SPeCTRUM:** body fetch returns the login page; detect it the same way the modal does
  and show "Sign in to SPeCTRUM to read this", not the login HTML.
- **Rapid clicks between rows:** a late body response for row A must not overwrite the pane after the
  user has moved to row B (check the selected id before writing).
- **Course removed after sync:** its code stays in `dueUpdatesHiddenCourses` harmlessly; it is not shown
  in the dropdown.
- **More than 8 courses:** palette wraps around; colours repeat.
- **Dropdown open + mode switch or sync re-render:** dropdown closes.
- **Keyboard:** section headers, rows, stars and dropdown rows are buttons (Enter/Space work); Escape
  closes the dropdown; focus is visible.
- **Light, dark and glass themes:** every new colour comes from a token or a glass override; check all
  three.
- **Window width:** at 1280px wide the list column keeps at least 420px and the detail pane stays
  readable; the board's four columns shrink evenly; no horizontal page scroll.
- **Old saved mode:** a stored `timeline` or `list` opens Due or Updates, never a blank page.
- **Popup surface (780 x 600):** unchanged. Its timeline, calendar and by-course feed still render.

## Open questions for the user

1. Past-due items that were submitted are dropped from Due (decision 4). Keep that, or show them in a
   collapsed "Done" section?
2. Should starring also exist on Due items, or only on Updates (as asked)?
3. The mockup's detail panes show attachments. Announcement attachments come from the fetched body;
   should they be listed as separate file chips (needs parsing) or left inline in the body text (simpler)?
