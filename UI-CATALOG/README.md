# SPeCTRUM Pro: UI catalog

The menu of every user-facing interface in the Chrome extension (`spectrum_extension/`, v1.0.7).
Refer to an entry by its ID (for example "change **M4**") when asking for UI work.

Screenshots were taken on 2026-12-01 from this repo's code, rendered offline in Chrome with the smoke
harness stub (`dev/smoke/chrome-stub.js`) and its fixture data (3 courses, clock frozen at
14 Oct 2026 09:30 MYT). No real SPeCTRUM data or login was used. Recreate them with
[capture-screenshots.js](capture-screenshots.js) (instructions at the end). The full-tab shots, M2 and M8
were retaken on 2026-12-02 after UI v2 part one.

**UI v2 redesign:** before and after screenshots for each part are in [ui-v2/](ui-v2/README.md).

All surfaces except the content-script ones (C1–C4) and the PPTX reader (X1) are the same page,
`popup/popup.html`, opened in one of three modes:

| Mode | How it opens | Size |
|---|---|---|
| Popup | toolbar icon | 780 × 600 |
| Full-tab workstation | `popup.html?mode=full` ("Full Screen" button) | browser tab |
| Floating | `popup.html?mode=floating`, inside the on-page panel (C2) | 780 × 600 iframe |

---

## P — Popup surface (780 × 600)

### P1 · Activities tab, calendar rail
Mini month calendar with activity dots, course filter capsules, category toggles (notice / tutorial /
test / attendance) on the left; "Up next" hero card and the day's activity cards on the right.
Markup `#tab-activities`; code `frontend/activities/*`, `frontend/calendar/*`.

| Light | Dark | Glass |
|---|---|---|
| ![](screenshots/popup-activities-light.png) | ![](screenshots/popup-activities-dark.png) | ![](screenshots/popup-activities-glass.png) |

### P2 · Activities tab, courses rail
"Courses" toggle (top right). Course monogram rail on the left, per-course timeline feed on the right.
Button `#btn-sidebar-mode-courses`; code `frontend/activities/course-feed-and-rail.js`.

![](screenshots/popup-activities-courses-rail.png)

### P3 · Timetable tab
Weekly grid with a live "now" line and one pastel colour per course. The toolbar at the top has
TERM, SEM and class-count cards, Fit/Expand and an Export menu (CSV / PNG / PDF). A round + button at
the bottom right adds a class ("Add event"). Markup `#tab-timetable`; code `frontend/timetable/*`.

![](screenshots/popup-timetable.png)

### P4 · Materials tab
Course file explorer with search, type filters (.PDF .PPTX .ZIP .DOCX), Deselect/Expand All,
Rescan, and a "Download Selected (.zip)" bar. Markup `#tab-materials`; code `frontend/materials/*`.

| Collapsed | Course expanded (folders) |
|---|---|
| ![](screenshots/popup-materials.png) | ![](screenshots/popup-materials-expanded.png) |

### P5 · Preferences tab
Scrolling list of settings cards with a sticky Clear Cache / Save Preferences bar.
Markup `#tab-filters`; code `frontend/preferences/*`. Each card is listed under **R** below.

![](screenshots/popup-preferences.png)

### P6 · Support / tip jar (orphaned)
DuitNow QR card. **No tab button points to it** in the current markup (`i18n.js` looks for a
`data-tab="tab-support"` button that doesn't exist), so users can't reach it as a tab. Shown here
by un-hiding `#tab-support` directly.

![](screenshots/popup-support-tipjar.png)

---

## F — Full-tab workstation

Header: logo, month/week pill, Auto-Attendance daemon widget with "Auto-Take", theme switch, Sync,
Logs. Left rail: Preferences, Materials, language (En / BM / 中), category toggles, view-mode switcher.
Code `frontend/surfaces/modes-and-windows.js` (`setFullTabMode`).

### F1 · Calendar view
Toolbar with month arrows, Today, week pill, event count and filter pills, then a month grid of rounded
cells. Tests, tutorials and notices are tinted chips that lead with their title; classes are quiet lines
with the course and class type. The selected day's items are grouped in the panel on the right.
`#rail-mode-calendar`; code `frontend/calendar/calendar-month.js`.

![](screenshots/full-calendar.png)

| Dark | Glass |
|---|---|
| ![](screenshots/full-calendar-dark.png) | ![](screenshots/full-calendar-glass.png) |

### F2 · Due
Open assignments and quizzes in collapsible groups (Overdue, This week, Later, No deadline, then a
collapsed Done section), with a detail pane on the right. Course dropdown filter, and a Board /
List + detail switch. `#rail-mode-due`; code `frontend/due-updates/due-view.js`.

![](screenshots/full-due.png)

| Dark | Glass |
|---|---|
| ![](screenshots/full-due-dark.png) | ![](screenshots/full-due-glass.png) |

| Board | Course dropdown |
|---|---|
| ![](screenshots/full-due-board.png) | ![](screenshots/full-due-course-dropdown.png) |

### F3 · Updates
Announcements grouped into Starred, New since last visit, then by month or by course. Rows star on
hover; the detail pane loads the full text and lists attachments. By date / By course switch and
Mark all read. `#rail-mode-updates`; code `frontend/due-updates/updates-view.js`.

![](screenshots/full-updates.png)

| Dark | Glass |
|---|---|
| ![](screenshots/full-updates-dark.png) | ![](screenshots/full-updates-glass.png) |

| By course | Starred |
|---|---|
| ![](screenshots/full-updates-by-course.png) | ![](screenshots/full-updates-starred.png) |

### F4 · Weekly timetable
Same component as P3 at full width. `#rail-mode-timetable`.

![](screenshots/full-timetable.png)

| Dark | Glass |
|---|---|
| ![](screenshots/full-timetable-dark.png) | ![](screenshots/full-timetable-glass.png) |

| Fit | Export menu | + button hover |
|---|---|---|
| ![](screenshots/full-timetable-fit.png) | ![](screenshots/full-timetable-export-menu.png) | ![](screenshots/full-timetable-add-hover.png) |

### F5 · Course materials
Same component as P4, plus per-course "Download Course Pack (.zip)" and an Order dropdown.
`#rail-btn-mat`.

![](screenshots/full-materials.png)

### F6 · Preferences
Same cards as P5 in a centred column. `#rail-btn-pref`.

![](screenshots/full-preferences.png)

### F7 · Live diagnostics log panel
Bottom drawer opened by "Logs": Clear & Rescan, Copy, Clear. `#diag-panel`;
code `frontend/core/diagnostics-and-rescan.js`.

![](screenshots/full-diagnostic-log.png)

### F8 · Attendance-rate popover (hover)
Tooltip shown when hovering an attendance-rate badge on a card.
Code `frontend/surfaces/auth-banners-and-tooltips.js` (`.attendance-rate-popover`, `#rail-tooltip-overlay`).

![](screenshots/full-hover-attendance-rate.png)

---

## R — Preferences cards (inside P5 / F6)

| ID | Card | Markup id | Screenshot |
|---|---|---|---|
| R1 | Occurrence (OCC) settings | `#group-occ-settings` | ![](screenshots/pref-occ-settings.png) |
| R2 | Academic calendar & Week 1 start | `#group-academic-calendar` | ![](screenshots/pref-academic-calendar.png) |
| R3 | Course filter capsule display | `#group-course-capsules` | ![](screenshots/pref-course-capsules.png) |
| R4 | Custom wallpaper & liquid glass | `#group-custom-wallpaper` | ![](screenshots/pref-custom-wallpaper.png) |
| R5 | Attendance automation | `#group-attendance-automation` | ![](screenshots/pref-attendance-automation.png) |
| R6 | Hidden duplicate attendances | `#group-hidden-attendance` | ![](screenshots/pref-hidden-attendance.png) |
| R7 | Excluded / hidden assignments | `#group-hidden-assignments` | ![](screenshots/pref-hidden-assignments.png) |
| R8 | Timeline dot trigger position | `#group-timeline-focal` | ![](screenshots/pref-timeline-focal.png) |

---

## M — Modals and overlays

| ID | Name | Opened by | Markup id |
|---|---|---|---|
| M1 | About SPeCTRUM PRO | ⓘ button in header | `#about-app-modal` |
| M2 | Announcement reader | "Open Full" on a notice card | `#announcement-modal` |
| M3 | Attendance PIN / password | Take Attendance on a PIN-protected session | `#pin-modal` |
| M4 | SPeCTRUM login required | sync while logged out | `#auth-prompt-modal` |
| M5 | Privacy & data disclosure | first run (consent) | `#privacy-consent-modal` |
| M6 | Unsaved preferences | leaving Preferences with changes | `#unsaved-pref-modal` |
| M7 | Add class to timetable | round + button on the timetable | `#tt-add-session-modal` |
| M8 | Edit class session | click a timetable session card | `#tt-location-modal` |
| M9 | Sync progress overlay | Sync button | `#sync-cinematic-overlay` |
| M10 | Glass Tuner panel | "Tune" button (glass theme only) | `#glass-studio-panel` |
| M11 | Set OCC numbers (dormant) | nothing: `openOccSetupModal` in `frontend/modals/occ-setup.js` returns immediately | `#occ-setup-modal` |

M3–M6, M9 and M11 were force-displayed for the screenshot, so their dynamic text is the markup
default (M11's course list is empty because its filler code never runs). M1, M7, M8 and M10
were opened through their real buttons. M2 was opened by calling `openAnnouncementModal` with a
fixture announcement.

### M1 · About
![](screenshots/modal-about.png)

### M2 · Announcement reader
![](screenshots/modal-announcement.png)

### M3 · Attendance PIN
![](screenshots/modal-attendance-pin.png)

### M4 · Login required
![](screenshots/modal-auth-login-required.png)

### M5 · Privacy & data disclosure
![](screenshots/modal-privacy-consent.png)

### M6 · Unsaved preferences
![](screenshots/modal-unsaved-preferences.png)

### M7 · Add class
![](screenshots/modal-timetable-add-class.png)

### M8 · Edit class session
![](screenshots/modal-timetable-edit-session.png)

### M9 · Sync progress overlay
![](screenshots/overlay-sync-progress.png)

### M10 · Glass Tuner
![](screenshots/panel-glass-tuner.png)

### M11 · Set OCC numbers (dormant)
![](screenshots/modal-occ-setup.png)

---

## C — Injected into SPeCTRUM pages (content script)

`frontend/content/content.js` + `content.css`, runs on `https://spectrum.um.edu.my/*`. The grey host
page in these shots is a stand-in, not the real SPeCTRUM site.

### C1 · Floating capsule button
Bottom-right "SPeCTRUM PRO" pill; click opens C2. `#spectrum-pro-floating-btn`.

![](screenshots/content-floating-capsule.png)

### C2 · Floating pinned panel
Draggable panel (also Alt+S) with Full Workstation / Pin / Close, hosting the popup in floating mode.
`#spectrum-pro-floating-panel`. Note the doubled header: the panel's own bar (Full Workstation /
Pinned / ✕) sits above the embedded popup's header (Pinned / Full Screen / ✕).

![](screenshots/content-floating-panel.png)

### C3 · Attendance banner, PIN needed
Shown on `mod/attendance/attendance.php` after auto-selecting "Present" when a password field exists.
`#spectrum-pro-att-banner`.

![](screenshots/content-attendance-banner-pin.png)

### C4 · Attendance banner, auto-saving
Same banner when no PIN is needed; the form is then submitted automatically.

![](screenshots/content-attendance-banner-autosave.png)

---

## X — Standalone pages

### X1 · PPTX presentation reader
`popup/pptx_viewer.html`, opened by "Full Reader" on a .pptx file in Materials. Shown empty (no file
loaded). The toolbar and drop zone render only about 780 px wide in a 1440 px window here, which
looks like a layout issue worth checking.

![](screenshots/pptx-reader.png)

---

## Not captured

- Materials file inspector / preview card (`#insp-preview-card`): the fixture files sit inside
  folders and the scripted click didn't open one.
- Simple `data-tooltip` hovers and the BM / 中 language variants of every screen. (The timetable's
  horizontal orientation was removed in UI v2 part two.)
- Native Chrome notifications from the background worker.

## Recreating the screenshots

Needs Node, the global `@playwright/cli` install and Chrome (same as `dev/smoke`). From the repo root:

```powershell
$env:NODE_PATH = "$(npm root -g)/@playwright/cli/node_modules"
$env:PWEXE = "C:/Program Files/Google/Chrome/Application/chrome.exe"
node UI-CATALOG/capture-screenshots.js $PWD $PWD/UI-CATALOG/screenshots
```

An optional third argument is a regex of shot IDs to retake only those (for example `"modal-|pref-"`).
