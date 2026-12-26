# Plan: UM semester weeks from a hardcoded academic calendar

Written 2026-12-17. Extension only. Mockup: `dev/plans/semester-weeks-mockup/index.html`. Code waits for the
user's approval of the mockup.

## USER SAID

1. "ok can we hardcode the um timetable for spectrum pro just like spectrum plus or skylightlim'"
2. "skip holidays, then also after you're done, split the pr into multiple of them so that it gives more clarity"

## Why

The extension shows a semester week in five places (calendar month header `cm-week`, full-tab
`fulltab-week-pill` and `fulltab-sem-badge`, day hero `cal-hero-sub`, sticky date cards "SEM WK", mini-calendar
"W01-W05") and the Timetable tab's TERM/SEM pills. All of it is guessed from the month by two functions:

- `popupGetUmAcademicInfo` (`frontend/calendar/academic-semester.js`): Semester I from the first Monday of
  October (or the "Week 1 starts on" preference), Semester II from the first Monday of **April**, weeks counted
  straight through breaks, capped at 18.
- `getUmAcademicInfo` (`popup/modules/utils.js`, used by `detectActualAcademicTerm` for the Timetable tab's
  TERM/SEM): the same month rules, with a mid-sem break assumed at week 8.

Seen in the running extension (smoke fixture, frozen clock): 17 Dec 2026 shows "SEM I · WK 11" (UM: week 10);
2 Dec 2026 shows "WK 09" (UM: mid-semester break); 3 Mar 2027 would show "SEM I · WK 18" (UM: Semester II,
week 1); 9 Jun 2027 would show "SEM II · WK 10" (UM: week 14).

Spectrum+ (the Android app) and skylightlim's um-timetable both hardcode UM's calendar instead.

## Source

UM, "Academic Calendar 2026/2027 Academic Session (Bachelor Degree Level) AMENDMENT", Lampiran D, Senate
22 July 2026: aasd.um.edu.my/website_doc/academic-calendar/2026/ (read 2026-12-17). Matches Spectrum+'s table.

| Semester | Period | From | To |
|---|---|---|---|
| I | Orientation | 2026-09-26 | 2026-10-04 |
| I | Lectures (8 weeks) | 2026-10-05 | 2026-11-29 |
| I | Mid-semester break | 2026-11-30 | 2026-12-06 |
| I | Lectures (6 weeks) | 2026-12-07 | 2027-01-17 |
| I | Revision week | 2027-01-18 | 2027-01-24 |
| I | Final examination | 2027-01-25 | 2027-02-04 |
| I | Semester break | 2027-02-05 | 2027-02-28 |
| II | Lectures (7 weeks) | 2027-03-01 | 2027-04-18 |
| II | Mid-semester break | 2027-04-19 | 2027-04-25 |
| II | Lectures (7 weeks) | 2027-04-26 | 2027-06-13 |
| II | UM iFest, no teaching | 2027-06-08 | 2027-06-11 |
| II | Revision week | 2027-06-14 | 2027-06-20 |
| II | Final examination | 2027-06-21 | 2027-07-04 |
| II | Semester break | 2027-07-05 | 2027-07-25 |

Special Semester (19 Jul - 19 Sep 2027) is left out, like Spectrum+: few students take it and it overlaps the
Semester II break. Public holidays are left out (USER SAID 2).

## Changes

1. New file `spectrum_extension/backend/timetable/um-academic-calendar.js`, namespace `UmAcademicCalendar`
   (no other top-level names):
   - `PERIODS`: the table above as `{semester, kind, start, end, label}` with `kind` one of `orientation`,
     `teaching`, `no-classes`, `mid-break`, `revision`, `exams`, `semester-break`; dates as `'YYYY-MM-DD'`,
     `end` inclusive. `SESSION = '2026/2027'`.
   - `on(date)` -> `{semester, kind, label, week, weeksInSemester}` or null outside the table. `week` is the
     teaching week (1-based, counted by Monday over the semester's teaching periods, breaks skipped) on teaching
     and no-classes days, else null. `weeksInSemester` is 14 for both semesters.
   - `nextTeachingDay(date)`, `examRange(semester)`, `nextSemesterStart(date)` for the banner text.
   - Local dates only (`getFullYear/getMonth/getDate`), never `toISOString`.
   - Script tag after the other `backend/timetable/` tags in `popup/popup.html`. Run `npm run index`.
2. `popupGetUmAcademicInfo` and `getUmAcademicInfo`: when `UmAcademicCalendar.on(d)` is not null, build their
   return values from it (same field names and formats as today, so no caller changes): `semType` 'SEM I' /
   'SEM II', `acYearStr` / `academicYear` from `SESSION`, `weekNum` the teaching week zero-padded, and
   `weekPill` "SEM I · WK 10" in teaching weeks, else "SEM I · MID-SEM BREAK", "REVISION WEEK", "FINAL EXAMS",
   "SEM BREAK", "ORIENTATION". Outside the table, the current month guess runs unchanged.
3. Timetable tab toolbar: a third badge `WEEK:` after `SEM:` (same markup as the SEM badge, ids
   `tt-week-label` / `tt-header-week`), filled where TERM/SEM are filled in `i18n.js`: "10 / 14" in teaching
   weeks, else BREAK, REVISION, EXAMS, ORIENTATION. Hidden outside the table.
4. Timetable tab banner (break, revision, exams, semester break, orientation, iFest days): one line under the
   toolbar, calendar icon, bold period name, then "No classes this week. Classes resume Mon 7 Dec." /
   "Final exams start Mon 25 Jan." / "Mon 25 Jan to Thu 4 Feb. No classes." / "Semester II starts Mon 1 Mar." /
   iFest "No classes Tue 8 to Fri 11 Jun." Class cards get a faded class while the banner shows; no LIVE badge
   and no now-line highlight on faded cards. CSS in the existing `frontend/styles/timetable/18-timetable.css`
   (and the glass file for the glass theme).
5. All new text through `i18n.js` (en, bm, zh).
6. Preferences "Week 1 starts on" (`pref-sem-start-row`): hidden while today is inside the table; shown, and
   still used by the month guess, outside it.
7. `manifest.json` patch version +0.0.1.

## EDGES

- Date before 26 Sep 2026 or after 25 Jul 2027: `on()` null, every label as today, no WEEK pill, no banner,
  preference row shown.
- Orientation (26 Sep - 4 Oct 2026): pill ORIENTATION, banner "Lectures start Mon 5 Oct".
- A week split between two periods (semester break ends Sun 28 Feb, lectures Mon 1 Mar): decided by the date
  shown, never by the week's Monday alone; exam end Thu 4 Feb then Fri 5 Feb is semester break.
- iFest (Tue 8 - Fri 11 Jun 2027) sits inside week 14: pill keeps "14 / 14", banner shows only on those days,
  Monday 7 Jun is a normal teaching day (Agong's Birthday holiday is not handled: holidays are out of scope).
- Midnight rollover while the popup is open: labels follow the existing refresh, no new timer.
- Mini-calendar month span "W09-W13": weeks in breaks are skipped, so a month containing the mid-sem break shows
  the teaching weeks it contains; a month with none shows no span.
- Timeline scroll header (`updateTimelineHeaderFromScroll`): uses `popupGetUmAcademicInfo`, so it follows.
- `customSem1StartDate` set by a user: ignored inside the table, used outside.
- Time zone: the extension runs on the user's clock; UM is UTC+8. Use local dates as the rest of the timetable
  does.
- Next session's calendar: add rows to `PERIODS` and bump `SESSION`; nothing else changes.

## VERIFY

- `node --test dev/semester-weeks/*.test.js` (new, `npm run test:semester-weeks`): `on()` for every boundary
  date in the table, week numbers (5 Oct = 1, 29 Nov = 8, 7 Dec = 9, 17 Dec = 10, 17 Jan = 14, 1 Mar = 1,
  18 Apr = 7, 26 Apr = 8, 13 Jun = 14), null on 25 Sep 2026 and 26 Jul 2027.
- `npm run index`, `npm run check` prints OK.
- Smoke harness renders at 17 Dec 2026, 2 Dec 2026, 3 Mar 2027 and 9 Jun 2027 match the mockup; screenshot each.
- Reload the unpacked extension in Chrome and open the Timetable tab and full-tab calendar.

## Workers

`wf-implementer` (Sonnet) for changes 1-7, one task. Audit: `wf-auditor-lite` if under 150 changed lines,
else `wf-auditor`. Branch `joseph/semester-weeks`, stacked on the TimeEdit branch from the PR 7 split.
