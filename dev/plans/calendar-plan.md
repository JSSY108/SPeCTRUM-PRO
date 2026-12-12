# Plan: full-tab Calendar redesign (UI v2 part 3)

Branch: `Joseph-Frontend-Changes-Part-2`, added on top of part 2's finished commit `4ade0dd`
(user, 2026-12-02: "add on to front end part 2 branch instead of starting at branch part 3").
Written 2026-12-02.
Mockup: [calendar-mockup.html](calendar-mockup.html), look **B1 "Quiet classes"** (`data-look="b1"`).
Ignore the B2, B3 and "old" looks.

The mockup is the spec for look and behaviour. Where this plan and the mockup disagree, the plan wins
(the mockup uses made-up text, a fake "today" and slightly different dark test colours).

Line numbers below were re-checked on 2026-12-02 against `4ade0dd` and all still match.

## USER SAID

The user's own words. The audit checks these first.

1. "we'll start after part 2 is done, and just clone part 2 finished branch and start working"
   (later: "add on to front end part 2 branch instead of starting at branch part 3")
2. "event cards change refer to pic 2 this is schedule app ui" (Schedule App month view)
3. "for calendar layout should take from jarvis" (Jarvis month view)
4. "i would go with b since there's no point to have multiple wix 1001 and have no clue which is it."
5. "but i still don't quite like the design" (about round 1; round 2 answered it)
6. "b1"
7. "Keep +N more"
8. (with a screenshot of the mockup's day panel) "i want the calendar sidebar to look like this instead of
   using the original one" -> T2 replaces the old cards in the sidebar with the grouped rows of decision 8.

Out of scope: the popup surface, the mini calendar in the rail, Timetable, Due, Updates, and the
"Not submitted" shown as "Submitted" bug (deferred until UI/UX work ends).

## What exists today

Paths are under `spectrum_extension/` unless they start with `dev/` or `UI-CATALOG/`.

- **Grid:** `renderCalendarView(targetYear, targetMonth)` in
  `frontend/calendar/calendar-and-full-list.js:268`. It collects `eventsByDate`, renders 4 to 6 weeks as
  needed, binds cell clicks and calls `renderOccBanners()`. It has about 20 callers across `frontend/`
  and `backend/sync/refresh.js`, so its name and signature stay. The file is 1,683 lines (cap 2,000).
- **Events:** `{type:'task'|'test'|'att'|'ann', id, title, courseCode, status, badgeClass, badgeLabel,
  timeStr, url, obj, sessObj?, attTypeInfo?, dateKey?, date?}`. Attendance is deduped by course + time.
  Pending assignments with no date are placed on today with `timeStr: 'No deadline'`.
- **Cell:** `renderCalCellHtml` (:542) draws count pills.
- **Day panel:** `showDayAgenda(dateKey, events)` (:603) dedupes, sorts, and fills `#cal-detail-sidebar`
  (`#cal-sidebar-date-title`, `#cal-sidebar-item-count`, `#cal-sidebar-cards-list`) and the older
  `calDayAgenda` drawer, then calls `attachAttendanceActions`.
- **Markup:** `popup/popup.html` ~1333-1358, inside `main.fulltab-main-viewport`, so this calendar only
  shows in the full tab.
- **Header:** `popup.html` ~1171-1181: `#btn-cal-prev`, `#fulltab-month-heading`, `#btn-cal-next`,
  `#btn-cal-today`, `#fulltab-week-pill`. `setFullTabMode` (`frontend/surfaces/modes-and-windows.js:225`)
  shows or hides them per mode, and other modes use the heading for their title. `updateFullTabHeader`
  (`frontend/calendar/academic-semester.js:153`) also writes it. Nav handlers:
  `frontend/boot/popup-boot-1.js` ~845-900.
- **Filters:** `isActivityActive(type)` (`frontend/activities/card-views.js:122`) reads the `active`
  class of `#rail-toggle-assign`, `-test`, `-att`, `-notice`. `bindRailToggle`
  (`modes-and-windows.js:153`) toggles that class, syncs the old checkboxes and calls
  `renderCalendarView`, `renderTimelineVisualizer` and `renderAllActivities`.
- **Attendance buttons:** `popupComputeAttendanceCardViewModel` (`frontend/activities/attendance-cards.js:209`)
  returns `actionBtnHtml` (:393-464) with every class and data attribute the take and PIN handlers need.
  Handlers are delegated in `attachAttendanceActions` (`calendar-and-full-list.js:105`) and look for a
  parent `.att-subitem-card` or `.attendance-card` (:177, :193).
- **Other delegated clicks:** `.btn-test-details` with `data-test-id` (`popup-boot-1.js:660`),
  `.btn-delete-assignment` and `.btn-delete-attendance` (:673-690), `.btn-open-notice` and any click on
  `.announcement-card` (`popup-boot-6.js:812-830`, reads `data-ann-id`).
- **View models:** `computeAssignmentCardViewModel` (`card-views.js:370`) gives `title`, `tokenText`,
  `timestampText`, `submitUrl`, `btnText`, `btnClass`, `isTest`, `hasTestDetails`.
  `computeNoticeCardViewModel` gives `title`, `author`, `rawId`.
- **Helpers:** `getEventStartTimeMinutes` (`attendance-cards.js:654`), `popupExtractOnlyTime`,
  `getAttendanceTypeInfo`, `popupEscapeHtml`, `formatDateKey`, `MINI_ICONS`, `t()`.
- **CSS:** `frontend/styles/activities/08-view-calendar-timeline.css` ~1-325. Glass overrides:
  `27-glass-engine.css` ~55-56, 126-154, 355-467; `28-glass-color-optics.css` 23, 41;
  `29-glass-cards.css` 532-627; `30-glass-tuner.css` 267-318. Last stylesheet today is
  `frontend/styles/due-updates/36-due-updates.css`.
- **Harness:** `dev/smoke/run.js:227` counts `#cal-grid .cal-grid-cell`, so keep that class.
  `UI-CATALOG/capture-screenshots.js:67-69` takes the calendar in light, dark and glass.

## Design decisions

1. **New files, old entry points.** `frontend/calendar/calendar-month.js` holds the new toolbar, cell and
   day panel code. `frontend/styles/calendar/37-calendar-month.css`
   holds the look. `renderCalendarView` and `showDayAgenda` stay where they are and call the new
   functions. Delete `renderCalCellHtml` and the CSS it alone used. New CSS classes start with `cm-`.
   New global functions start with `calMonth`.
2. **Toolbar** at the top of `#calendar-section`: prev and next (30px, radius 10), month title (28px),
   Today, week pill, "N events this month", and four filter pills on the right with 14px coloured
   checkboxes (Tutorial, Test, Attendance, Notice). The app header shows "CALENDAR" in this mode, the
   same way Due and Updates do, and its own nav buttons and week pill are hidden.
3. **One state for nav and filters.** Toolbar nav buttons call `.click()` on the existing header buttons.
   Filter pills call `.click()` on the matching `#rail-toggle-*`. Each render sets a pill's
   `aria-pressed` from `isActivityActive`, so rail and pills can't disagree.
4. **Layout:** `minmax(0, 1fr) 340px`, gap 14. Grid panel radius 16, padding 12. The grid fills the
   height in 4, 5 or 6 equal rows. The day panel is always open.
5. **Cells:** gap 6, radius 12, padding 6px 7px, event count top right (mono 10px). Today's number is a
   `#2563eb` rounded square. Selected: 2px `--border-active` and `--bg-selected`. Other-month cells are
   transparent. Empty cells have a faint fill and no border.
6. **Event lines** (USER SAID 2, 4):
   - Classes: no fill, 6px dot, mono 10px time, `WIX1001 LEC` in secondary text.
   - Tests, tutorials, notices: filled, 19px high, radius 3, no border, 24% of the `--signal-*` colour
     mixed into `--bg-surface`, 11px icon, bold code, then the title at 11.5px, clipped. Skip the code if
     the title already starts with it.
   - Every line has a `title` attribute with its full text.
   - Order: tests, tutorials, notices, then classes by time.
7. **Overflow:** measure the cell. Show what fits, with "+N more" as the last row. Re-fit with one
   `ResizeObserver` on `#cal-grid`, created once.
8. **Day panel** (USER SAID 3): "SELECTED DAY", then Today / Tomorrow / Yesterday or the date, then a line
   with item and class counts. Groups Classes, Tutorials, Tests, Notices, each with a count; empty groups
   are left out. Rows: 3px colour bar, time column only if the item has a time, title, sub line, one
   compact action. Undated items say "No deadline" in the sub line.
9. **Row actions reuse what works.** Class rows insert `vm.actionBtnHtml` unchanged inside an element with
   class `att-subitem-card` and `data-att-id`. Test rows with details keep `.btn-test-details` and
   `data-test-id`. Notice rows keep `.btn-open-notice` and `data-ann-id`. Others link to `vm.submitUrl`.
   The hide buttons (`.btn-delete-assignment`, `.btn-delete-attendance`) stay, shown on hover and focus.
   CSS restyles these buttons under `.cm-panel` only.
10. **Colours** come from the real `--signal-*` tokens in `02-tokens.css`, never the mockup's hex values.
11. **Not taken from Jarvis:** Week/Month toggle, New event button, AI chat, always-six rows.

## Tasks

Serial, because they share files. Each is one subagent with a GOAL / FILES / CHANGES / EDGES / USER SAID /
VERIFY brief. Every VERIFY includes `npm run index` and `npm run check`. After each green task: checkpoint,
code-review, fix, amend, push `Joseph-Frontend-Changes-Part-2` to origin (fast-forward only). No AI
attribution on commits.

### T0 Base the work (session) - done 2026-12-02

This worktree was fast-forwarded to `4ade0dd`, the line references re-checked, and this plan and the
mockup committed and pushed to `Joseph-Frontend-Changes-Part-2`. Part 3's remote branch is left alone.

### T1 Toolbar, grid and event lines (wf-implementer)

Decisions 1-7 and 10. Adds both new files, their tags in `popup.html` (script right after
`calendar-and-full-list.js`), the CSS tag in `pptx_viewer.html`, the new `frontend/styles/calendar/`
folder in `memory-graph.json` and `MEMORY_GRAPH.md`, and i18n keys in en, bm and zh.
VERIFY: smoke harness passes; screenshots in light and dark of a 5-row month, a 6-row month, and a day
that overflows.

### T2 Day panel (wf-implementer)

Decisions 8-9. VERIFY: with harness data, the take, PIN, test details, open notice and hide buttons each
reach their existing handler. Do not submit real attendance.

### T3 Glass and cleanup (wf-implementer)

Glass rules for the new classes, including notice rows in the day panel: they carry `.announcement-card`,
which `29-glass-cards.css` ~248-269 paints as a full card with `!important`, so reset that under
`#cal-detail-sidebar`; remove dead count-pill and old sidebar rules from 08, 27, 28, 29 and 30
after a search shows no other user. VERIFY: before and after glass screenshots of Calendar, Due and
Updates; the last two must not change.

### T4 Audit and log (session, wf-auditor, wf-implementer-haiku)

`wf-auditor` on the whole diff. Retake catalog screenshots, add an overflow-day shot, write
`UI-CATALOG/ui-v2/part-03/` (the calendar is still its own logged part) following that README, and show the user one screenshot per USER SAID item
that is visual.

## EDGES (required behaviour)

- **Languages:** toolbar, groups, counts and relative days work in en, bm and zh. Longer Malay labels wrap
  the toolbar to a second row and never overlap.
- **Rows:** 4 (Feb 2027), 5 and 6 week months all fill the height without a page scrollbar at 1280x720.
- **Overflow:** a day with 13 events shows whole lines only. "+N more" counts exactly the hidden ones.
  Clicking it selects the day.
- **Hidden calendar:** if it renders while `display:none`, the fit runs again when it becomes visible.
- **Filters:** all four off gives an empty grid, "0 events this month" and the empty panel text. A filter
  change re-renders the selected day too.
- **Month count:** only days in the shown month count, after filters and dedupe.
- **Midnight and timezones:** date keys come from `formatDateKey`, never `toISOString`.
- **Month change:** the selected day stays in the panel even if it is off the grid. Today jumps to and
  selects today.
- **Undated items:** on today only, as now, with no time.
- **Live attendance:** a sync re-render keeps the selected day and panel scroll position.
- **Duplicates:** an attendance session listed twice shows once in the cell and in the panel.
- **Text safety:** every title, code and author goes through `popupEscapeHtml`.
- **Long or missing data:** an 80-character title clips in the cell and wraps to two lines in the panel,
  then clips (as the mockup does; the full title is in the tooltip). A missing course code leaves no gap.
- **Keyboard:** cells are focusable, Enter or Space selects, focus ring visible in all themes. Actions
  inside rows don't trigger the cell or notice click twice.
- **Narrow windows:** below 1000px the panel moves under the grid. At 400px nothing scrolls sideways;
  clipped labels are accepted.
- **Reduced motion:** no new transitions when `prefers-reduced-motion` is set.

## Settled after review

- **Test rows say "Details" when the test has details** (it opens the in-app test details modal), and "View"
  otherwise. The mockup's "View" everywhere was placeholder text.

- **Overflow stays "+N more"** (user, 2026-12-02: "Keep +N more"). No per-type summary lines on busy
  days; the day panel lists everything.
