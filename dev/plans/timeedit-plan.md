# Plan: timetable from TimeEdit

Branch: `claude/timetable-timeedit-api-75ee64`, on top of `69bdfe1`. Written 2026-12-17.
Extension only (user, 2026-12-17: "we will only be working with the web version only").

## USER SAID

1. "check for timetable accuracy for the extension and if we're using timeedit api for stuff coz it might be useful"
2. "Plan it"
3. "yes go with the recommended choices" (2026-12-17: D1a, D2a, D3a, D4 later)
4. "Since it uses microsoft sso, if it expires means that spectrum also expires then why not just show
   spectrum expired and ask for spectrum login"
5. "How about timeedit expires will reconnect in background"
6. "yes switch to background reconnect" (2026-12-17: replaces D1a for expiry, see D1)

## Status (2026-12-18)

- Phase 0: done in the user's signed-in tab (results under Phase 0). Extension-origin cookies still
  unchecked in real Chrome; check them with the first Connect.
- Phase 1: built and dormant. Parser tests include a real reply subset. The fetcher asks for
  `p=-4.w,16.w` (4 weeks back, 12 weeks ahead).
- Phase 2: TimeEdit classes replace the attendance guess per course; Friday filter deleted.
  Nothing reaches TimeEdit until Phase 3's Connect button grants the permission.
- Phase 3: built (v1.0.18, branch `joseph/timeedit-connect`). Connect card, source pill, missing-course
  note, sign-in and not-found cards in `frontend/timetable/timeedit-source.js`; the one-try background
  reconnect in `backend/background/timeedit-reconnect.js`, loaded by `importScripts` (checker exception
  approved 2026-12-18). Kept as planned: at most one background try per 6 h, success or not (user,
  2026-12-18). Added during the audits: a Spectrum-signed-out verdict shows Spectrum's login prompt
  only while under 60 s old and is re-checked once after that; a manual Sign in blocks background tries
  for 10 min. Every state was rendered from the real popup with stubbed storage. Not yet seen in real
  Chrome: Connect's permission prompt, the hidden tab's two clicks, and the tab closing.
- Phase 1 follow-up (skip exam rows) and Phase 4 (lecturers) are planned below, not built.

## Why

The extension has no TimeEdit code. Its timetable is guessed from Moodle attendance logs in
`timetableExtractWeeklyTimetableSessions` (`spectrum_extension/backend/timetable/timetable-data.js:396-769`).
Read from the code, that guess goes wrong in these ways:

- A class with no attendance session (QR or paper roll, one session for lecture and tutorial) is missing.
- The time shown is the attendance window, not the class.
- Sessions with no OCC text in their description show as yours (`:498-510`).
- Class type is a substring guess (`:477-482`): "Semester" becomes SEM, "Lecture & Tutorial" becomes TUT.
- The venue is the session description (`:545-556`).
- One-off filtering needs 6+ sessions and a slot seen 4 times (`:420-490`), so early in the semester a
  replacement class shows every week, and a class that moved shows twice.
- `:466-470` deletes every Friday session of WIA2003/WIB2003 or any course named "probability".

TimeEdit (`cloud.timeedit.net/my_um`) is UM's timetable system. It lists each reservation with date,
start, end, activity, room and the module offering with its OCC.

## Decisions (user chose the first option of each, 2026-12-17)

- **D1 Sign-in.** (a) Recommended: the user signs in to TimeEdit in a normal Chrome tab once, opened by a
  "Connect TimeEdit" button. The extension then reads it with Chrome's cookies. (b) The extension opens a
  hidden tab and clicks through Microsoft SSO by itself. Faster for the user, but fragile and closer to
  logging in on their behalf. Start with (a); (b) can come later.
  **Changed 2026-12-17 (USER SAID 4-6):** first connect stays (a). When TimeEdit later reports signed
  out, the extension reconnects in the background (see Phase 3, Reconnect). It never types or stores a
  password; it only lets Chrome's existing Microsoft session finish TimeEdit's sign-in.
- **D2 Which source wins.** (a) Recommended: per course. TimeEdit for every course it returned classes
  for, the attendance guess for the rest. (b) All or nothing, like the old .ics mode.
- **D3 The WIA2003 Friday filter.** (a) Recommended: delete it. It hides real classes for anyone whose
  class is on Friday. (b) Keep it for the attendance fallback only.
- **D4 Lecturer names** (TimeEdit `o.json`). Recommended: a later phase, not in this one.

## Phase 0: check TimeEdit live (needs the user signed in to TimeEdit in Chrome)

Done 2026-12-17 in the user's signed-in tab (an earlier try that day got HTTP 412 while signed out).
Results:

- Search: one hit per code (WIA2003, WIX1002), `data-idonly` plus `data-name` "CODE, TITLE"; HTTP 200,
  no redirect.
- `ri.json` headers: Module, Module Offering, Student Group, Activity, Activity Type (exam), Room. Dates
  dd/MM/yyyy, times HH:mm, no multi-day rows. Activity is "LECTURE", "TUTORIAL", or empty on exam rows
  (the exam kind is in "Activity Type (exam)").
- Offering: `CODE/<academic year>/S1/<OCC>`, comma-separated when shared. The academic year is not the
  calendar year (2025/S1 ran into January 2026). OCC can be non-numeric ("1M"), and is not zero-padded.
- Range: in `p=A,B` the second number is a length counted from the start (`-8.w,8.w` returned
  26/10-16/12/2026), so `-4.w,16.w` is 4 weeks back and 12 ahead. A whole-year range mixes last year's
  2025/S1 rows with the same OCC numbers, so the parser keeps one term: the term of the next upcoming
  class, or of the latest class when none is upcoming. 2026/S2 was not published yet on 2026-12-17.
- A real reply subset is saved as `dev/timeedit/ri-wia2003-2026-s1.json` (no names in it).
- Not checked: how long the sign-in lasts, and what a signed-out reply with HTTP 200 looks like.

The original checklist: Run from a signed-in
`cloud.timeedit.net/my_um/web/students/` tab, with the user's real course codes:

1. `objects.html?max=20&fr=t&partajax=t&im=f&sid=4&l=en_US&objects=&types=15&part=t&media=html&search_text=<CODE>`
   returns elements with `data-idonly` for the course. Record how many match and how to pick the right one.
2. `ri.json?h=f&sid=4&p=<range>&objects=<id>.15&ox=0&types=0&fe=0&h2=f&l=en_EN` returns JSON with
   `columnheaders` (expect "Module Offering", "Activity", "Room") and `reservations[]` with
   `id`, `startdate` (dd/MM/yyyy), `starttime`, `endtime`, `columns[]`. Record the offering format
   (expected `CODE/…/S1/<OCC>`, comma-separated when shared) and which `p=` range covers the whole
   semester. `0.d,6.w` only looks six weeks ahead and returns nothing near semester end.
3. How long the TimeEdit sign-in lasts, and what a signed-out reply looks like (412 so far). Whether a
   signed-in `objects.html` or `ri.json` request ever redirects: the fetcher treats every redirect as
   signed out. Check the real Activity values (combined ones such as "Lecture & Tutorial") against
   `typeLabelFor`, and whether OCC appears zero-padded.
4. Save one `ri.json` reply as a test fixture in `dev/timeedit/`, with lecturer names and IDs replaced,
   and swap it in for the synthetic fixture in `timeedit-classes.test.js`.
5. What a signed-out search reply looks like if it is HTTP 200: it must match `LOGIN_PAGE_RE` in
   `timeedit.js`, or it reads as "not found" and backs off for 24 hours.

Checked during Phase 3, since it needs the Connect button: Chrome sends TimeEdit's cookies on
extension-origin requests, both in the popup and in the popup iframe on spectrum.um.edu.my.

If any shape differs from the above, update this plan before Phase 1.

## Phase 1: fetch and parse (backend)

As built (namespace objects `TimeEditClasses` and `TimeEditFetcher`, like `OccMatcher`):

- `spectrum_extension/backend/timetable/timeedit-classes.js`: pure parsing (`parseReservations`,
  `replyShapeOk`, `rawReservationCount`, `weeklyClasses`, `typeLabelFor`).
  - `parseReservations(riJsonText)` -> rows `{id, year, month, day, dayIndex, startHour, startMin, endHour, endMin,
    offerings:[{code, year, term, occ}], activity, room}`. Never throws; bad input -> `[]`.
  - `weeklyClasses(rows, courseCode, occ, todayKey)` -> `{classes, oneOffs, matchedRows, totalRows}`. Keep rows whose offering
    matches code (case-insensitive) and OCC number exactly, then one term (see Phase 0 results). Group by
    day + start + end + activity; a group seen 2+ times is weekly; if nothing repeats, keep all. When some
    weekly group still has a class this week or later, weekly groups that ended before this week are dropped (a
    moved class or a finished lab series). Room = most common non-blank room. Type label:
    Lecture -> LEC, Tutorial -> TUT, Lab/Practical -> LAB, Seminar -> SEM, Workshop -> WRK, else LEC.
- `spectrum_extension/backend/fetchers/timeedit.js`: network.
  - `fetchTimetable(courses, courseOccs, previous)` -> `{status: 'ok'|'signed-out'|'not-found'|
    'no-permission'|'error', data}`; `missing:[{courseCode, why: 'no-occ'|'not-found'|'no-classes'|
    'fetch-failed'|'bad-reply'}]`. A course that is not found, failed or gave a bad reply keeps its last
    saved classes for the same OCC. Courses come from `coursesData`, OCC from `courseOccs[id]` (guessed
    OCCs count as none). Its own `fetch` with a 10 s timeout and `redirect: 'manual'` (not
    `fetchWithTimeout`, which carries the sync's abort signal); any redirect means signed out.
  - `refreshIfDue(courses, courseOccs, {force})`: one run at a time per page. Phase 3's Connect, Sign in
    and refresh buttons must pass `force: true`, or the 24-hour back-off can skip them.
- Storage key `timeeditTimetable`: `{fetchedAt, courseKey, partial?, classes:[{courseId, courseCode,
  courseName, occ, dayIndex, startHour, startMin, endHour, endMin, typeLabel, activity, room}],
  missing:[...]}`. Saved when status is ok. A partial run retries after an hour, a full one after 24.
  On a non-ok run with a changed course list, classes of courses no longer listed, or listed under a
  different OCC, are removed, and the record's `courseKey` is set to null so the next sync refetches.
  The timetable also skips saved classes whose OCC no longer matches the course's current OCC.
  `timeeditStatus`: `{status, at, courseKey?}`.
- `manifest.json`: add `"optional_host_permissions": ["https://cloud.timeedit.net/*"]`, asked for with
  `chrome.permissions.request` on the Connect click. Not `host_permissions`: adding a required host to a
  published extension disables it until every user accepts the new warning.
- `popup/popup.html`: script tags after the other `backend/fetchers/` and `backend/timetable/` tags.
- `memory-graph.json`: storage edge for `timeeditTimetable` (backend/fetchers -> backend/timetable).
- Tests: `dev/timeedit/` (`npm run test:timeedit`), parser and fetcher, with stubbed `chrome` and `fetch`.
  `dev/timeedit/ri-wia2003-2026-s1.json` is a real reply subset; synthetic rows cover the edge cases.

## Phase 2: use it in the timetable

In `timetableExtractWeeklyTimetableSessions` (`timetable-data.js:396-639`):

- `loadCustomLocations` (`:86-124`) also reads `timeeditTimetable` into the global `timeeditTimetableData`, only while the permission is granted.
- Order: active .ics (unchanged, `:581-639`) > TimeEdit for courses it returned classes for > the
  attendance guess for the other courses (D2a).
- TimeEdit slots use the same `rawKey` / `fallbackKey` format as attendance slots
  (`${day}_${sh}_${sm}_${eh}_${em}_${code}_${type}` and `${code}_${day}_${type}`), so existing venue
  and time overrides and hidden sessions still apply.
- D3a: delete `:466-470`.
- Refresh: after `refreshActivities` (`backend/sync/refresh.js:3`) finishes, if TimeEdit permission is
  granted and `fetchedAt` is over 24 hours old (1 hour after a partial run) or the course list or an OCC
  changed. Also from a manual button, with `force: true`.
  Never block the sync on it.

## Phase 3: UI (mockup first, approval before code)

Mockup in `dev/plans/timeedit-mockup/`, rendered from the real extension. States to show:

1. Not connected: a card in the Timetable tab, "Get your exact timetable from TimeEdit", Connect button.
2. Connected: a quiet source line, "From TimeEdit · updated 2h ago", with a refresh icon.
3. Some courses missing. Two wordings, because a missing course may still have saved TimeEdit classes:
   "WIX1002 wasn't found in TimeEdit, shown from attendance instead." or "Couldn't update WIX1002 from
   TimeEdit, showing the last saved times."
4. Signed out, reconnecting: no card; the pill reads "Reconnecting to TimeEdit…" while the background
   reconnect runs. On success it returns to state 2.
4b. Reconnect failed, Spectrum still signed in: "TimeEdit needs a quick sign-in", with a Sign in button
   that opens TimeEdit in a normal tab. The last saved times stay on the grid.
4c. Spectrum signed out too: no TimeEdit card; the extension's existing Spectrum login prompt is the only
   prompt. The last saved TimeEdit times stay on the grid.
5. Not found (status `not-found`): "None of your courses are in TimeEdit yet", with a retry.

Text goes through `i18n.js` (en, bm, zh).

Reconnect (USER SAID 5-6), in the background service worker:

- Trigger: a run ends `signed-out`, the permission is granted, and no reconnect was tried in the last
  6 hours (stored as `timeeditReconnect: {at, result}`). At most one try per trigger; never a loop.
- How: `chrome.tabs.create({url: 'https://cloud.timeedit.net/my_um/web/students/', active: false})`, watch
  `chrome.tabs.onUpdated` for that tab. Done when it lands on a `cloud.timeedit.net/my_um/web/students/`
  page that is not the 412 sign-in page; then close the tab and run `refreshIfDue(..., {force: true})`.
- The tab does not get through on its own. It has to click two buttons, both on TimeEdit's own pages
  (see "What the Android app found" below), with `chrome.scripting.executeScript` on the tab:
  1. On `cloud.timeedit.net` once the page has loaded: TimeEdit first tries a silent token for up to 5 s,
     then shows **Log in**. Retry once a second, up to 10 tries, for a visible `a`, `button`,
     `input[type=submit|button]` or `[role=button]` whose trimmed text matches `/^\s*log ?in\s*$/i`.
  2. On `www.timeedit.net` (the `deep-link` sign-in app): it draws its choices only after its settings
     load. Retry once a second, up to 25 tries, for one matching `/\bsso\b/i` ("Sign in with SSO").
  Click each at most once per page load. Never run a script on `login.microsoftonline.com` or any other
  Microsoft host.
- Permission: the Connect click asks for `https://cloud.timeedit.net/*` and `https://www.timeedit.net/*`
  together (one `chrome.permissions.request`, one prompt). Add the second to `optional_host_permissions`.
  `scripting` is already in `permissions`. If `www.timeedit.net` is not granted, skip the reconnect and
  show state 4b.
- Give up after 45 seconds (the Android app measured 18 s for the whole sign-in), or as soon as the tab
  sits on a Microsoft page that needs input (account picker, password, MFA): close the tab, store
  `result: 'failed'`, show state 4b (or 4c).
- Never runs while Spectrum is signed out (state 4c), and never fills in or clicks anything on a
  Microsoft page.
- Still unverified in Chrome: the flow above was seen in an Android WebView. Check it in Chrome the first
  time a TimeEdit session expires, and log each page the tab passes through.

### What the Android app found (um-timetable, read 2026-12-17)

`github.com/skylightlim/um-timetable` is another UM student's Android app that already reads TimeEdit
through the Spectrum Microsoft session. Its `docs/FINDINGS.md` records live tests from October 2026. The
repo has no license, so we use its findings, not its code.

- TimeEdit's own session lasted at least 14 hours.
- With TimeEdit signed out and Microsoft signed in (13 Oct 2026): the students page tried a silent token
  in a hidden `www.timeedit.net/authorization.html` frame (5 s), showed **Log in**, went to
  `www.timeedit.net/deep-link`, showed **Sign in with SSO**, and Microsoft let it through with no account
  picker, password or MFA: `successful-authentication` -> `my_um/product` -> students page, HTTP 200.
  About 18 s in all.
- UM's TimeEdit SSO is SAML2 to the same Microsoft tenant as Spectrum's "OpenID Microsoft 365", so a
  Spectrum sign-in in the same Chrome profile is what makes this work. How long Microsoft's session
  lasts is unknown.
- Their lookup asks only six weeks ahead (`p=0.d,6.w`); ours (`-4.w,16.w`) is wider. They skip rows whose
  Activity or "Activity Type (exam)" says exam (see Phase 1 follow-up).

## MAYA (checked 2026-12-17)

MAYA (`maya.um.edu.my`, SITS e:Vision) cannot use the Spectrum or TimeEdit SSO. Its sign-in page
(`sitsvision/wrd/siw_lgn`) is a plain username and password form. The "Or login using..." block with a
"Microsoft Live" button is inside an HTML comment, and nothing else on the page points to Microsoft,
SAML or OpenID. The Android app found the same on 13 Oct 2026.

So the extension can only read MAYA while the user has signed in to it themselves in Chrome; it never
types or stores the password. MAYA has no lecturer or course name, and TimeEdit already gives the classes,
so MAYA would only matter for exams (hall and time, under My Timetable once the exam timetable is out).
Not planned. If exams are wanted, first check whether TimeEdit's exam rows carry the same hall and time.

## Phase 1 follow-up: skip exam rows

`parseReservations` reads only Module Offering, Activity and Room. Exam rows have an empty Activity and
say "exam" in "Activity Type (exam)". They are one-offs, so `weeklyClasses` drops them, except when
nothing in range repeats ("if nothing repeats, keep all"); then an exam would show as a weekly class.
Fix: read the "Activity Type (exam)" column too (header starting with `activity type`) and drop any row
where it or Activity matches `/exam/i`, before grouping. Test: a course whose range holds one lecture and
one exam keeps the lecture only.

## Phase 4: lecturer names (D4)

Recipe from the Android app, verified there on 12 Oct 2026 (11 of 11 classes, about 3 s):

1. For one reservation of each weekly slot: `ri.html?h=f&sid=3&types=4&fe=0&h2=f&l=en_EN&id=<reservation id>&fr=t&step=0&ef=2&nocache=2`.
   Lecturers are the rows with `data-object="<id>.3"` (type 3). A week can be missing its lecturer, so
   try up to three reservations of the slot.
2. For each lecturer id, once per run: `objects/<id>/o.json?fr=t&types=15&sid=5&l=en_US`, fields
   "Title" ("ASSOCIATE PROF. DR.", "MADAM") and "Full Name".
3. TimeEdit drops apostrophes ("MA AROF" for Ma'arof). When comparing with a name the user typed, treat
   two names as the same person when most of the shorter name's words appear in the other, ignoring
   titles and bin/binti/a/l/a/p.

Mockup first, like Phase 3.

## EDGES

- Signed out (412 or a login page): status `signed-out`; keep the last saved TimeEdit classes, try one
  background reconnect (state 4), then 4b or 4c if it fails. Don't wipe the timetable.
- Reconnect tab stuck on a Microsoft account picker or MFA: closed after 45 s or at once, no input sent.
- Reconnect tab never shows Log in or Sign in with SSO (TimeEdit changed its pages): the click retries
  run out, the 45 s limit closes the tab, state 4b.
- `www.timeedit.net` permission not granted (connected before it was added): no reconnect, state 4b; the
  Sign in button asks for it.
- The user closes the background tab themselves: counts as a failed try.
- Permission denied or revoked: status `no-permission`; show state 1; use attendance only.
- Course has no OCC in `courseOccs`: `missing` with `no-occ`; attendance for that course.
- Search finds several objects for a code: pick the one whose offering matches the code exactly; none ->
  `not-found`.
- OCC not in any offering: `no-classes`.
- Semester break or exam weeks (no reservations in range): keep the saved classes, don't overwrite with
  empty.
- New semester: course list changes -> refetch; drop saved classes for courses no longer enrolled.
- Two groups share day and start (e.g. a lab split in halves): keep both if activity differs; coalescing
  at `:688-759` already refuses to merge different types.
- Class with no room: blank venue, not "undefined".
- Times are Malaysia local; `startdate` is a date with no zone, so use `getDay()` on a local date.
- One course's fetch fails: that course keeps its last saved classes for the same OCC (attendance if it
  has none) and the run retries in an hour; the rest still save.
- A course whose OCC is now missing or only guessed: its saved classes are dropped; attendance shows.
- Empty reply (break or near term end): saved classes for that course are kept.
- Fetch slow: 10 s timeout per request; the timetable renders from saved data meanwhile.
- .ics active: it still wins over everything, as today.

## VERIFY

- `npm run index`, then `npm run check` prints OK.
- `npm run test:timeedit` passes.
- In Chrome: reload the extension, Connect TimeEdit, the timetable matches TimeEdit's own week view for
  every course (screenshot each state from the running extension).
- Sign out of TimeEdit, reopen: saved timetable still shows with state 4.
- Remove the permission in `chrome://extensions`: falls back to attendance, state 1.
- Version: `manifest.json` 1.0.10 -> 1.0.11 in the amended commit.

## Workers

Phase 1 and Phase 2 code: `wf-implementer` (Sonnet), one per phase, serial (Phase 2 needs Phase 1).
Audit: `wf-auditor` (Opus): wire/protocol and persistence changes. Phase 3 only after mockup approval.
