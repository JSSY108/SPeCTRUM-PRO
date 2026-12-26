# SPeCTRUM Pro — Repository Memory Graph

Rules for changing this file, `memory-graph.json` and the folder layout: [AGENTS.md](AGENTS.md).
`npm run check` fails when they drift from the code.

## Folder map (current)

Where code goes. One line per folder; `npm run check` fails if a folder under `frontend/` or `backend/`
is missing here or from `memory-graph.json`. No line numbers in this section: they go stale.
For a single function, look it up in `dev/function-index.md`.

| Folder | What lives there |
|---|---|
| `spectrum_extension/popup/` | `popup.html` (the UI shell for every surface), `theme-init.js`, the small `popup.js` driver, `pptx_viewer.html/.js`. Closed to new files. |
| `spectrum_extension/popup/modules/` | `utils.js`, `liquid-glass.js`, and the load-time statements of `timetable.js` / `materials.js`. Closed to new files. |
| `spectrum_extension/frontend/core/` | Shared state, i18n, theme, helpers, CSP diagnostics, and the `*-globals.js` files holding top-level `let`s |
| `spectrum_extension/frontend/boot/` | `popup-boot-1..6.js`: the boot statements, in order, awaited by `popup/popup.js` |
| `spectrum_extension/frontend/activities/` | Activities tab: cards, timeline spine, by-course feed, rail, lists, sort and date range |
| `spectrum_extension/frontend/calendar/` | Academic semester engine, calendar view, day agenda, full-tab day list |
| `spectrum_extension/frontend/surfaces/` | Popup / full tab / floating / detached modes, header logo, auth banners, tooltips |
| `spectrum_extension/frontend/preferences/` | Preferences tab, auto-attendance UI, privacy consent, glass tuner |
| `spectrum_extension/frontend/modals/` | OCC setup, announcement and test modals, about, search |
| `spectrum_extension/frontend/timetable/` | Timetable tab UI: grid, modes, export, controls |
| `spectrum_extension/frontend/materials/` | Materials tab UI: tree, previews, download and filters |
| `spectrum_extension/frontend/due-updates/` | Full-tab Due and Updates views: course filter, sections, countdowns, saved state, rail badges |
| `spectrum_extension/frontend/content/` | Content script and its CSS, injected on spectrum.um.edu.my |
| `spectrum_extension/frontend/styles/` | All popup CSS as `NN-name.css` in feature subfolders; `NN` is the load order |
| `spectrum_extension/frontend/styles/calendar/` | Full-tab calendar month view stylesheet: toolbar, day cells, event lines, day panel layout |
| `spectrum_extension/backend/background/` | Service worker: auto-attendance alarm, notifications, file preview, form submit |
| `spectrum_extension/backend/fetchers/` | Scrapers for spectrum.um.edu.my (courses, materials, announcements, assignments, attendance) |
| `spectrum_extension/backend/sync/` | Cache boot, login watcher, sync progress, `refreshActivities` |
| `spectrum_extension/backend/attendance/` | Live attendance probing, quick auto-take, submit, PIN modal |
| `spectrum_extension/backend/timetable/` | Timetable data and storage |
| `spectrum_extension/backend/materials/` | Moodle file resolution and file helpers |
| `spectrum_extension/backend/occ/` | OCC matching: reads OCC numbers from text, course-page OCC ranges, cutting other OCCs' parts out of posts |
| `spectrum_extension/backend/work-check/` | Offscreen page the service worker opens to look for new assignments and quizzes while the popup is closed |
| `spectrum_extension/libs/` | Vendored libraries. Never edit. |
| `spectrum_extension/icons/` | Icons and images |

Everything below this line is the **pre-split map** (historical). Its file paths and line numbers
describe the old single-file layout; the architecture facts in it still hold.

---

> **Layout changed on 2026-12-01 (branch `joseph`).** This graph was mapped before the file split, so
> its paths and line numbers describe the old layout: `popup.css` is now `frontend/styles/<feature>/*.css`;
> `popup.js`'s top-level code is now in `frontend/core/*` and `frontend/preferences/glass-tuner.js`. Its
> `DOMContentLoaded` handler was split too: functions are in feature files under `frontend/` and
> `backend/sync|attendance/`, its variables are top-level `let`s in `frontend/core/popup-globals.js`, its
> statements are in `frontend/boot/popup-boot-1..6.js`, and `popup/popup.js` is a 34-line driver that
> keeps the five awaits. 42 names that clashed with other scripts gained a `popup` prefix
> (e.g. `escapeHtml` -> `popupEscapeHtml`);
> `modules/fetchers.js` is now `backend/fetchers/*`; `scripts/content.*` is now `frontend/content/`;
> `scripts/background.js` is now `backend/background/background.js`. The `timetable.js` and
> `materials.js` IIFEs were split the same way: functions in `backend/timetable/`, `frontend/timetable/`,
> `backend/materials/` and `frontend/materials/`, variables in `frontend/core/{timetable,materials}-globals.js`,
> and the load-time statements stay at top level of `popup/modules/{timetable,materials}.js`. Clashing
> names gained a `timetable` (18) or `materials` (77) prefix; the `window.*` exports kept their names.
> For where a function lives today,
> see `dev/function-index.md` (regenerate with `node dev/function-index.js`). Status and remaining plan:
> `dev/refactor-plan.md`. The architecture facts below still hold.

One-paragraph summary: SPeCTRUM Pro (v1.0.7, Manifest V3) is an "all-in-one academic companion" for Universiti Malaya students that scrapes `spectrum.um.edu.my` (a Moodle LMS) and re-renders it as a polished desktop-app-like UI. It loads via three entry points declared in `spectrum_extension/manifest.json`: (1) the browser-action popup `popup/popup.html` (a 2,156-line HTML shell that includes `theme-init.js`, the 19,587-line `popup.css`, two vendored libs from `../libs/` (jszip, pdf.js), five IIFE modules (`modules/utils.js`, `timetable.js`, `fetchers.js`, `materials.js`, `liquid-glass.js`), and finally the 17,123-line `popup.js` controller — the same page also serves as the "Full Workstation" tab and the in-page floating panel via `?mode=full` / `?mode=floating` URL params; (2) the background service worker `scripts/background.js` (1,409 lines) which runs deadline-driven auto-attendance checks armed by one-shot chrome.alarms; and (3) the content script `scripts/content.js` + `content.css` injected on `https://spectrum.um.edu.my/*` which draws a draggable floating capsule/panel that iframes the popup page, pre-selects "Present" on Moodle attendance forms, and handles module-hash deep links.

## File dependency graph (Mermaid)

```mermaid
graph LR
  manifest[manifest.json] -- "action.default_popup" --> popuphtml[popup/popup.html]
  manifest -- "content_scripts" --> contentjs[scripts/content.js]
  manifest -- "content_scripts css" --> contentcss[scripts/content.css]
  manifest -- "background.service_worker" --> bgjs[scripts/background.js]

  popuphtml -- "includes theme-init.js" --> themeinit[popup/theme-init.js]
  popuphtml -- "links popup.css" --> popupcss[popup/popup.css]
  popuphtml -- "includes libs/jszip.min.js" --> jszip[libs/jszip.min.js]
  popuphtml -- "includes libs/pdf.min.js" --> pdfjs[libs/pdf.min.js]
  popuphtml -- "includes modules/utils.js" --> utils[popup/modules/utils.js]
  popuphtml -- "includes modules/timetable.js" --> timetable[popup/modules/timetable.js]
  popuphtml -- "includes modules/fetchers.js" --> fetchers[popup/modules/fetchers.js]
  popuphtml -- "includes modules/materials.js" --> materials[popup/modules/materials.js]
  popuphtml -- "includes modules/liquid-glass.js" --> liquidglass[popup/modules/liquid-glass.js]
  popuphtml -- "includes popup.js" --> popupjs[popup/popup.js]

  pptxhtml[popup/pptx_viewer.html] -- "links popup.css" --> popupcss
  pptxhtml -- "links libs/pptx-vanilla-viewer.styles.css" --> pptxstyles[libs/pptx-vanilla-viewer.styles.css]
  pptxhtml -- "includes libs/pptx-vanilla-viewer.bundle.js" --> pptxlib[libs/pptx-vanilla-viewer.bundle.js]
  pptxhtml -- "includes pptx_viewer.js" --> pptxjs[popup/pptx_viewer.js]

  popupcss -- "@font-face url(./fonts/*)" --> fonts[popup/fonts/*.woff2]

  popupjs -- "window.* calls into" --> utils
  popupjs -- "window.* calls into" --> fetchers
  popupjs -- "window.* calls into (renderTimetableMode, scanCourses)" --> timetable
  popupjs -- "window.* calls into (initMaterialsTab, scanCourses)" --> materials
  popupjs -- "window.LiquidGlass.* calls" --> liquidglass
  timetable -- "window helpers from" --> utils
  fetchers -- "window helpers from" --> utils
  materials -- "window helpers from utils + fetchers + fetchWithTimeout" --> utils
  materials -- "JSZip globals" --> jszip
  materials -- "pdfjsLib + libs/pdf.worker.min.js" --> pdfjs
  materials -- "opens pptx_viewer.html?url=..." --> pptxhtml
  pptxjs -- "reads pending_pptx_preview from chrome.storage" --> bgjs

  popupjs -- "chrome.runtime.sendMessage LOG_EVENT / CHECK_ATTENDANCE_NOW / SUBMIT_ATTENDANCE_FORM / UPDATE_ALARM_SETTINGS / DATA_UPDATED / FETCH_FILE_PREVIEW / LANGUAGE_CHANGED / THEME_CHANGED" --> bgjs
  popupjs -- "chrome.tabs.sendMessage OPEN_FLOATING_PANEL / TOGGLE_SPECTRUM_PIN / CLOSE_SPECTRUM_FLOATING" --> contentjs
  bgjs -- "chrome.tabs.sendMessage TOGGLE_FLOATING_PANEL" --> contentjs
  bgjs -- "chrome.runtime.sendMessage DATA_UPDATED" --> popupjs
  contentjs -- "iframes popup/popup.html?mode=floating" --> popuphtml
  contentjs -- "chrome.runtime.sendMessage LOG_EVENT / DATA_UPDATED" --> bgjs

  popupjs <-.->|shared storage keys| bgjs
  timetable <-.->|storage.onChanged live-sync| popupjs
```

## Per-file map

### `spectrum_extension/manifest.json` (72 lines)
- Manifest V3. Entry points: `action.default_popup` = `popup/popup.html`; `background.service_worker` = `scripts/background.js`; content scripts `scripts/content.js` + `scripts/content.css` on `https://spectrum.um.edu.my/*` at `document_idle`.
- Permissions: storage, unlimitedStorage, downloads, activeTab, scripting, alarms, notifications, cookies. Host permissions: `https://spectrum.um.edu.my/*` only.
- Command `toggle-floating-panel` (Alt+S). `web_accessible_resources`: `icons/icon48.png`, `popup/popup.html` (the floating panel iframes the popup page inside spectrum.um.edu.my).
- Both `downloads` and `cookies` are used: `chrome.downloads.download` in materials.js (2997, 3045, 3128, 3494) and timetable.js (2175); `chrome.cookies.get` for `MoodleSession` in popup.js (13105-13107).

### `spectrum_extension/scripts/background.js` (1,409 lines)
- Purpose: background service worker. Scheduling model is deadline-driven: a single one-shot alarm named `spectrum_auto_attendance_check` (line 4) armed for the next moment a check is useful, plus a sparse safety re-scan cadence (constants at lines 18-24: DEFAULT_RESYNC_MINUTES=240, MIN_RESYNC_MINUTES=30, WAKE_BEFORE_START_MINUTES=4, RETRY_GAP_MINUTES=2, MAX_ATTEMPTS_PER_SESSION=8, MAX_SLEEP_MINUTES=720, MIN_SLEEP_SECONDS=30).
- Sections: scheduling constants 4-30; persistent logger 31-70; date/session helpers 72-104; planning 105-291 (`computeNextCheckPlan` 105, `scheduleNextCheck` 221, `bumpRetryState` 250, `setupAlarm` 292); storage-onChanged reschedule guard 323-334; keyboard command handler 335-359; `chrome.runtime.onMessage` router 361-394; file preview fetcher 395-498 (`handleFetchFilePreview`); form attendance submit 499-565 (`handleFormAttendanceSubmit`); time helpers 566-646; `recordAttendanceSuccess` 647-699; main check loop `runBackgroundAttendanceCheck` 700-975; `findPresentStatusIdInHtml` 976-1024; `checkCourseAttendance` 1025-1255; `submitAttendance` 1256-1396; `showDesktopNotification` 1397-end.
- Messages handled (onMessage listener at 361): `LOG_EVENT`, `UPDATE_ALARM_SETTINGS`, `CHECK_ATTENDANCE_NOW`, `SUBMIT_ATTENDANCE_FORM`, `FETCH_FILE_PREVIEW`.
- Messages sent: `TOGGLE_FLOATING_PANEL` (via chrome.tabs.sendMessage, lines 341/347, when Alt+S is pressed and after dynamic re-injection of content.js); `DATA_UPDATED` (line 693, after a background check stores fresh attendance data).
- Storage keys read/written: `autoAttendanceLogs` (45/49), `cachedAttendances` + `lastAttendanceSubmissions` (106/649/682), `nextAttendanceCheckAt` + `nextAttendanceCheckReason` (227/233), `attendanceRetryState` (252/284), `lastAttendanceSubmissions` (535/538), `lastAttendanceCheckTime` (713), `autoAttendanceEnabled` + `autoAttendanceInterval` (reschedule trigger at 326). Also `chrome.storage.onChanged` listener at 323 re-arms the alarm whenever `cachedAttendances`, `autoAttendanceEnabled` or `autoAttendanceInterval` change.
- Other APIs: `chrome.alarms.onAlarm` (308), `chrome.notifications.onClicked` (559), `chrome.notifications.create` (1399), `chrome.tabs.query`/`sendMessage`/`scripting.insertCSS`/`executeScript` (command handler).
### `spectrum_extension/scripts/content.js` (597 lines)
- Purpose: content script on spectrum.um.edu.my. Everything is inside one IIFE starting at line 2. Sections: floating panel creation/drag/pin 14-199 (`toggleFloatingPanel` 14 — builds an iframe pointing at `chrome.runtime.getURL('popup/popup.html?mode=floating')` line 16, listens for `window.postMessage` `TOGGLE_SPECTRUM_PIN` / `CLOSE_SPECTRUM_FLOATING` at 170-199); floating capsule button 200-334 (`injectFloatingButton` 200, `applyCapsuleTheme` 224 — reads `theme`/`cachedTheme` from storage at 226 and falls back to page-dark detection or `prefers-color-scheme`); runtime message listener 335-347; on-page auto-attendance assistant 349-460 (`handleAttendancePage` 349 — finds the Moodle attendance form, picks the "Present" radio, shows a banner, focuses the PIN field, auto-clicks submit after 400ms); module-hash redirect/scroll 461-536 (`handleModuleHashRedirect` 461, `attemptScrollAndHighlight` 481, `scrollToTarget` 551 is actually inside this range).
- Messages handled: `OPEN_FLOATING_PANEL` (336), `TOGGLE_FLOATING_PANEL` (341).
- Messages sent to background: `LOG_EVENT` (371/410/435/444), `DATA_UPDATED` (353, after auto-submit).
- Storage: reads `theme`, `cachedTheme` (226), `autoAttendanceEnabled` (361). localStorage keys: `spectrum_pro_float_pinned` (8), `spectrum_pro_float_pos` (33), `spectrum_pro_float_btn_pos` (265).
- web_accessible_resources used: `icons/icon48.png` (27) and `popup/popup.html` (16, 84).
- Guard rails worth remembering: auto-submit is blocked unless a "Present" radio can be unambiguously confirmed (line 406-416); the assistant respects `autoAttendanceEnabled === false` (367).

### `spectrum_extension/scripts/content.css` (371 lines)
- Styles for the floating capsule `#spectrum-pro-floating-btn` (all rules use `!important` to beat Moodle's CSS), the pinned floating panel `#spectrum-pro-floating-panel` (87+), theme-light/theme-dark variants (91-123), icon/title/badge/dot internals (40-86).

### `spectrum_extension/popup/popup.html` (2,156 lines)
- The single UI shell. `<head>`: `theme-init.js` at line 7 (before CSS to kill FOUC), `popup.css` at 8. Six `@font-face` woff2 files (lines 9-54 of popup.css). Script block at 2033-2040: jszip, pdf.js, utils, timetable, fetchers, materials, liquid-glass, popup.js — load order matters (modules read `window.*` from earlier files; popup.js consumes all of them).
- Tabs declared at 127-130: `tab-activities`, `tab-timetable`, `tab-materials`, `tab-filters` (Preferences). ~508 `id=` attributes. Zero `onclick=` inline handlers — all bindings are `addEventListener` in popup.js/modules (only `postMessage` bridges from inline contexts are used). Query params handled by popup.js: `mode=full`, `mode=floating`, `view=calendar|timetable|materials|preferences`.

### `spectrum_extension/popup/theme-init.js` (94 lines)
- Inline sync script in `<head>`. Reads `localStorage.spectrum_theme` and `spectrum_custom_bg` (lines 4-5), sets `data-theme` (dark/glass) on `<html>` and body before first paint; falls back to `prefers-color-scheme: dark`. No chrome.* usage — theme is kept in localStorage for synchronous boot, while appLanguage/appTheme are mirrored in chrome.storage by popup.js (1394, 1519).

### `spectrum_extension/popup/popup.js` (17,123 lines) — section map
Global mutable state (lines 47-75): `coursesData`, `allCoursesDiscovered`, `announcementsData`, `assignmentsData`, `attendancesData`, `courseOccs`, `defaultOcc`, `forceShowOccBanner`, `isSyncingActivities`, `customSem1StartDate`, `courseFilterLabelStyle`, `isSyncOverlayDismissed`, `isScanningMaterials`, `currentSyncAbortController`, `syncStartTime`, `saveCacheTimeout`, progress/auth-watcher state 64-71, `fullListCurrentDate`, `fullListWheelCooldown`, `hasSkippedOccSetup`, `courseScope`.

| Lines | Section |
|---|---|
| 1-23 | CSP sanitizer `cleanHtmlForParser` + `DOMParser.parseFromString` monkey-patch (10-22) |
| 24-45 | `diagLogs` ring buffer + `logDiag` (25) |
| 46-75 | Global state (see list above) |
| 77-802 | I18N dictionary (`I18N` const at 80, en/bm/zh), `currentLang` (803) |
| 803-1388 | `t()` (805), month/year labels (814), translation refreshers: `updateTimetableTranslations` (827), `updateSidebarLabels` (912), `updatePreferencesTranslations` (947), `updateMaterialsTranslations` (1109), `updateHeaderTranslations` (1210) |
| 1389-1431 | `setAppLanguage` (1389) — writes `appLanguage` to storage (1394), broadcasts `LANGUAGE_CHANGED` (1397), also mirrors to localStorage `spectrum_theme`-style keys; `window.t = t` (1376), `window.setAppLanguage` (1378) |
| 1432-1547 | Theme: `currentTheme` (1432), `setAppTheme` (1444) — writes `appTheme` (1519) and `localStorage.spectrum_theme` (1528); `onMessage` LANGUAGE_CHANGED (1424) and THEME_CHANGED (1539) listeners for cross-window refresh |
| 1548-1568 | `Object.defineProperty(window, 'coursesData'...)` live bindings (1550-1559) + window exports of the other data arrays (1564-1567) |
| 1569-1758 | Universal helpers duplicated from utils.js for safety: `formatDateKey` (1570), `extractOccs` (1581), `formatOccTag` (1609), `cleanOccNumber` (1620), `cleanSectionTitle` (1631), `generateUniqueFileId` (1686), `fetchWithTimeout` (1710, exported at 1757) |
| 1759-2138 | `DOMContentLoaded` main boot (1759): element caching 1765-2098, `window.*` handler exports 2099, `refreshDiagLogsDisplay` (2140), `hardRescanAll` (2215) |
| 2326-3158 | Deadline/hidden-activity helpers: `normalizeMidnightDeadline` (2327), `isAssignmentHidden`/`isAttendanceHidden` (2359/2375), attendance type classification (2407-2478), duplicate removal/restore (2594-3027) |
| 3159-3362 | Date filter + calendar state (3159-3170), UM academic semester engine (3171-3362: `getAcademicMonday` 3176, `getUmAcademicInfo` 3190) |
| 3363-3976 | Surface/mode detection: `checkIsFullTab` (3365), `ensureTabsInCorrectSurface` (3418), `openDetachedWindow` (3551, writes `detachedWindowBounds`), pin-panel engine 3606-3671 (`OPEN_FLOATING_PANEL` via `chrome.tabs.sendMessage` 3631/3650), full-tab open (3673-3690), `setFullTabMode` (3843, writes `lastFullTabMode`), language/theme boot 3449-3513 |
| 3977-4816 | Sidebar rail checklist + view switcher bindings (3751-3976), sticky date observer (4017), mini-calendar state (4100-4651), monograms/acronyms (4181), `formatRelativeCadence` (4216), card view models (4399-4594), `renderUnifiedAssignmentCardHtml` (4595), `renderUnifiedNoticeCardHtml` (4776) |
| 4817-5521 | Time parsing (4820 `parseTimeRangeRobust`), attendance stats/tone (4899-4971), `computeAttendanceCardViewModel` (5023), `renderUnifiedAttendanceCardHtml` (5402) |
| 5522-5869 | Timeline spine focal controller (5549-5760): `setSpineFocalRatio` (5580, storage `spineFocalRatio`), `initSpineFocalControls` (5645), `scrollSpineToToday` (5760) |
| 5870-7422 | By-course feed (`renderByCourseScopedFeed` 5870), monogram rendering (6215), course filter matrix (6305), sidebar rail (6633 `initSidebarRail`), mini-calendar rendering (6917-7104), `syncRailCounts` (7322) |
| 7423-8101 | Grouping/sort controllers (7436 `setGroupingMode`, 7488 `setSortOrder` — persist `cachedSortOrder`), `switchTab` (7557, writes `lastPopupTab`), sub-tabs (7642), activities mode switcher (7714, writes `cachedActivitiesMode`), calendar nav (7762), date range picker (7851-8032, persists `dateFilterPrefs`), preferences boot 8045-8095 |
| 8102-8300 | Auto-attendance UI: cadence helpers (8164), daemon status (8199-8237), MIME pills (8241), storage size meter (8301) |
| 8301-8880 | Preferences save/revert (8330-8471), `debounceSaveCache` (8603), `formatTimeAgo` (8618), `findSpectrumTab` (8630), assignment/attendance sanitizers (8698/8765), privacy consent flow (8890-8944) |
| 8881-9340 | Cache boot: initial load 8838-9002, post-consent startup (8905), cache render (9318), storage.onChanged live-sync (9209-9281) + `onMessage` DATA_UPDATED (9282-9340) |
| 9341-11288 | OCC resolution (9342-9612: `getCourseOccState` 9373, `renderOccBanners` 9516), `renderAllActivities` (9613), timeline visualizer (9632-10430: momentum physics 9976), sorters (10541-10641), list renderers: announcements (10646), assignments (10734), tests (10860), attendance (10970-11288) |
| 11289-12915 | Timeline/day-agenda attendance cards (11289-11370), attendance action delegation (11391-11553), calendar view (11554-11888: `renderCalendarView` 11554, `showDayAgenda` 11889), VIEW 3 full-tab day-by-day paged list (12055-12915: `renderFullListMode` 12312, day nav 12906-12976) |
| 12977-13090 | (comment banner) fetchers/timetable modularization pointers 12977-12978; course tree shells (12980), `openSpectrumLogin` (13061), `checkAndAutoSyncIfLoggedIn` (13088) |
| 13091-13514 | Login watcher (13162-13185), login prompt (13186-13307), sync progress ticker (13308-13447) |
| 13515-13988 | Master refresh: `refreshActivities` (13515), `updateKpiCards` (13927) |
| 13989-14630 | Live attendance probing: `isSpectrumSsoRedirect` (13990), `parseAttendanceFormDetails` (14003), `populateAttendanceCourseFilterOptions` (14112), `probeCourseAttendanceLive` (14154), `syncSingleCourseAttendance` (14234), `syncAllCoursesAttendanceFast` (14288), `handleDirectAttendanceTake` (14326), daemon status UI (14569) |
| 14631-15059 | `executeQuickAutoTake` (14632, sends `CHECK_ATTENDANCE_NOW` at 14659), hero next-class card (14712), `submitCourseAttendance` (14870, sends `SUBMIT_ATTENDANCE_FORM` at 14922), PIN modal (15016) |
| 15060-15268 | OCC setup modal (15063-15268) |
| 15269-15998 | Announcement reader modal (15269-15354), `parseStructuredTestDetails` (15397), test meta grid (15495), notice sanitizing (15510), test/announcement modals (15636-15998) |
| 15999-16251 | About modal (16002), search bar (16090), materials pointer (16107), cache clear (16110-16122), course category tag (16133), OCC table (16150), ZIP pointer (16250) |
| 16252-16417 | Header brand logo geometry + sync (16253, `initHeaderBrandLogo` 16255) |
| 16418-16767 | Language refresh bridge (16419), continue-my-work overlay (16468), auth banners (16487-16588), `initCardTooltips` (16589), boot tail: `initHeaderBrandLogo()` 16765, `initCardTooltips()` 16766 |
| 16769-16771 | (comment) fetchers modularization pointer |
| 16773-17123 | GLASS STUDIO LIVE TUNER (16773-end of file): `GLASS_TUNER_I18N` (16776), `updateGlassTunerTranslations` (16839), `initGlassTuner` (16880), `DEFAULT_GLASS_VALS` (16885), `applyGlassValues` (16931, persists `glassTuneSettings` + `glassTuneSettings_v2` at 17007). *(the file is 15,410 lines; the tuner runs to the end)* |

**popup.js — messages sent (all sites):** `LANGUAGE_CHANGED` (1397), `THEME_CHANGED` (1522), `TOGGLE_SPECTRUM_PIN`/`CLOSE_SPECTRUM_FLOATING` (3612/3696, window.postMessage to the parent page), `OPEN_FLOATING_PANEL` (3632/3651 via chrome.tabs.sendMessage to content.js), `UPDATE_ALARM_SETTINGS` (8083/8092/8367), `LOG_EVENT` (8373), `DATA_UPDATED` (8614), `CHECK_ATTENDANCE_NOW` (14659), `SUBMIT_ATTENDANCE_FORM` (14922). Messages handled: `LANGUAGE_CHANGED` (1425), `THEME_CHANGED` (1540), `DATA_UPDATED` (9283).

**popup.js — storage keys (line of first/most representative use):** `appLanguage` (1394/3477), `appTheme` (1519/3513), `customBgImage` (1474/3513), `autoAttendanceLogs` (2142/2203), cache keys `cachedCoursesData`/`cachedCoursesTime`/`cachedAnnouncements`/`cachedAssignments`/`cachedAttendances`/`cachedActivitiesTime` (2231/8838/13628/15799), `detachedWindowBounds` (3404/3561), `lastFullTabMode` (3861), `spineFocalRatio` (5568/5587), `cachedPopupSidebarMode` (6594/6654), `cachedSortOrder` (7490), `lastPopupTab` (7595), `cachedActivitiesMode` (7716), `dateFilterPrefs` (7930/7994), preferences defaults block (8045-8060: materialsOnly, excludeSystem, extensions, defaultOcc, courseOccs, autoAttendanceEnabled, autoAttendanceInterval, hiddenAttendanceIds, hiddenAttendanceDetails, hiddenAssignmentIds, hiddenAssignmentDetails, customSem1StartDate, courseFilterLabelStyle), `nextAttendanceCheckAt`/`nextAttendanceCheckReason` (8207), `privacyConsentAccepted`/`privacyConsentDate` (8882/8937), `spectrum_nonlinear_logo` (16389/16394), `glassTuneSettings`/`glassTuneSettings_v2` (16918/17007). localStorage: `spectrum_theme` (1528), `glassTuneSettings` (16903).

### `spectrum_extension/popup/popup.css` (19,587 lines) — section map
Header banners (`/* ==== SECTION NAME ==== */`) with line numbers; each range runs until the next banner:

| Lines | Section |
|---|---|
| 1-57 | Bundled local webfonts (6 @font-face at 4/13/22/31/40/49) |
| 58-168 | Master Editorial Minimalist design system tokens; base reset 263; SVG icon system 280; activity semantic colors 294 |
| 169-325 | Design tokens spec (dark-mode color spec, `SPECTRUM PRO` v1.0) |
| 326-483 | SURFACE B: extension popup base (520×600) proportional scaling 349, attendance card typography 387, sidebar rail geometry 464-472 |
| 484-1655 | Popup chrome: header (673), primary tabs (741), sub-toolbar (797), sidebar mode switcher (855), full-tab list controls (976), attendance filter deck (1031), daemon status row (1111), main content (1199), split sticky scroll (1209), left rail (1220), monograms (1289), activity filters (1361), date accordion (1418), rail tooltip overlay (1495), view mode toggles (1539), radio pills (1580) |
| 1656-1777 | EXPANDED MONTHLY MINI-CALENDAR VIEW + date hero header (1666) |
| 1778-2948 | Mini-calendar card (1778), course filter matrix (2141), course/attendance popovers (2282/2353), docked activity filters (2482), focused course scope header (2606), active date filter bar (2729), day agenda pill (2834), bottom status bar (2909) |
| 2949-3387 | THE 3 STANDARDIZED CARDS shared across popup & full-tab: semantic signal borders 2977, card header 3001, pills & tags 3074, type palettes 3112-3160 (LEC violet/TUT magenta/LAB cyan/STUDIO indigo/PRACTICAL amber), card rows 3242-3386, black CTA 3347 |
| 3388-3818 | SURFACE A: full-tab workspace (is-full-tab): minimal top bar 3419, daemon widget 3520, main layout 3613, left rail 3623, language switcher 3734/3780 |
| 3819-3934 | Header theme switch (dark/light toggle) |
| 3935-4362 | Visual theme mode segmented control (light / dark / glass); glass button 4057; middle stadium pill 4147; bottom view switcher stadium 4258 |
| 4363-4687 | VIEW 1: calendar mode monthly grid + master-detail sidebar (4571) |
| 4688-4969 | VIEW 2: timeline mode horizontal Kanban; floating nav arrows 4701; custom scrollbar 4808; timeline cards 4860 |
| 4970-5108 | VIEW 3: full-tab list mode (centered 960px); jump animation tuning 5109-5114 |
| 5115-5514 | Day card feed & pagination header 5241; page transitions 5349; empty state 5412; step button 5482 |
| 5515-5891 | Shared overlays, modals, preferences, materials: test/exam modal 5593; notice view switcher 5600; form controls 5860 |
| 5892-6101 | Course materials repository & hierarchical explorer: filter toolbar 5937; course tree 6304; sections 6526; file rows 6673; sticky action bar 6860; inspector drawer 6916; splitter 6937 |
| 6102-7250 | Live fetch progress card (6213); button spin 6267; file inspector zoom/preview toolbar 7251 |
| 7251-7865 | File inspector zoom & preview frame toolbar; dark mode 7349; maximized preview 7378; multi-page nav 7449; hover chevrons 7508 |
| 7866-8041 | Presentation true slide canvas & view toggle; PPTX slide preview 7656 |
| 8042-8377 | Office DOCX excerpt card 8042; folder preview 8100; actions 8222; popup overrides 8262 |
| 8378-8520 | Preferences master editorial redesign 8378; cards 8398; row boxes 8491 |
| 8521-9465 | Preferences auto-attendance guide 8522; OCC stepper 8673; toast 8866; automation card 8968; hidden activities 9099; MIME pills 9182; sticky footer 9286; tip jar 9404; diagnostics 9437 |
| 9466-9647 | Logo fetch animation system (9467) + header brand vector logo (9471): states 9539/9556, twin S-core tracks 9582 |
| 9648-9824 | Cinematic glassmorphism sync overlay (B&W theme) |
| 9825-10417 | Horizontal compact attendance cards (~4:1) with inline actions; left aside column 9864; hero timehead 10011; progress bar row 10086; attendance rate badge 10232 |
| 10418-10946 | Variant B Swiss academic editorial assignment cards (~92px); CTA states 10658-10753 |
| 10947-11172 | Redesigned notice card (Swiss editorial) |
| 11173-11390 | By-course timeline spindle (chronological spine) 11241; focal trigger guideline 11307; slider 11350 |
| 11391-11558 | Academic weekly timetable mode (Spec 5.0) — visual parity with editorial master timetable |
| 11559-11712 | Timetable active .ICS capsule (B&W) |
| 11713-11789 | Extension timetable compact toolbar |
| 11790-11828 | Timetable 1-page fit mode (proportional scaling) |
| 11829-12154 | Vertical timetable 1-page mode (1.5x typography scale); day header cells 11922; real-time tracker badge 11952; grid 11994; half-height rows 12108; session cards 12154 |
| 12155-12508 | Timetable grid & card tuning dashboard; compact 1-hour session 12398; dark mode 12453 |
| 12509-12651 | Timetable orientation switch (vertical vs horizontal); manual add button 12590 |
| 12652-12957 | Horizontal timetable grid (days as rows); dark additions 12877; print-to-PDF stylesheet 12903 |
| 12958-13159 | Real-time timetable tracker (live red arrow & horizon indicator) |
| 13160-13281 | Full-tab by-course mode & navigator (Spec 5.1) |
| 13282-13401 | Global dark mode polish & extensions |
| 13402-13468 | In-panel PPTX presentation viewer (pure view mode) — suppress edit panels 13446 |
| 13469-13599 | Full panel inspector mode |
| 13600-14044 | Auth & session alert banner/modal (privacy consent modal 13720, auth modal 13836) |
| 14045-14105 | Continue-my-work action & sync button perimeter progress bar |
| 14106-14376 | SURFACE C: detached/pinned floating companion window; developer profile 14204; DuitNow 14332 |
| 14377-14576 | Hero next/ongoing class card (strict white/black) |
| 14577-15138 | Liquid glass & custom wallpaper engine: transparent containers 14613; kanban day columns 14645; frosted glass cards 14682; glass bezel refraction 15104 |
| 15139-15204 | Glassmorphism high-clarity color system & resolution rules |
| 15205-15273 | Glass theme optical differentiation: activity backlights & 3-layer gems; glass tuning variables 15209 |
| 15274-15350 | Glass cylinder progress bar (optical rod with backlight) |
| 15351-15512 | Attendance card action buttons: glass material & green backlight |
| 15513-15760 | Per-card light sources: assignments sunset orange 15513, tests royal violet 15562, notices sky blue 15595 |
| 15761-15981 | Crystalline see-through glass icon gems (3-layer lens) 15767; micro-hover 15875; activity capsules readability 15931 |
| 15982-16488 | Glass studio tuner trigger & floating HUD panel 15983; glass group containers 16113 |
| 16489-16536 | Glass theme sidebar & header: strict "white no capsule" + hover states |
| 16537-16793 | Prism logo vectors: optical crystal glass with specular refraction 16541; dispersion rays 16631; header furniture 16653-16793 |
| 16794-17252 | Glass capsule-less header widgets: language switcher 16937, filter stadium 16984, view switcher 17093, hover labels 17179/17193 |
| 17253-17722 | Glass timeline card headers, list view date nodes, course capsules, sort header: spine vertical track 17500, date capsules 17508, today halo 17550, jewel dots 17560 |
| 17723-18239 | Glass academic timetable & footer (preserve capsules): typography 17783, session type tags 17898, live highlight 17945, toolbar/export capsules 18059-18233 |
| 18240-18693 | Glass preferences tab & materials tab: preference cards 18257, row boxes 18344, action buttons 18484, info guide 18653 |
| 18694-19356 | Glass cylinder/tube range sliders (translucent 3D tube) 18742; materials toolbar 18855; filter pills 18886; course accordion 18972; section tree 19081; file rows 19153; download button 19292 |
| 19357-end | About/info modal & universal modal suite (liquid glass material) 19361; developer banner 19443; DuitNow 19540 |

Theme architecture note: 1,181 `[data-theme=...]` selector hits, 1,726 `data-theme='glass'`/`has-custom-bg` hits, 159 `is-full-tab`/`mode-*` body-class hits. The CSS is theme-first (light base + dark + glass blocks appended), not a token-override cascade.
### `spectrum_extension/popup/modules/utils.js` (711 lines)
- Purpose: universal utilities & formatters (IIFE exporting ~24 functions on window at 686-710). Sections: CSP sanitizer 10-30; diagnostics 31-51; date keys 52-68; OCC helpers 70-116; time extraction 118-146; section title cleaner 147-170; course code/name cleaning + acronym 171-257; robust time parser 258-332; session window 333-347; UM academic calendar math 348-495 (`getAcademicMonday` 348, `getUmAcademicInfo` 364, `detectActualAcademicTerm` 449); escapeHtml 496; `downloadBlobFile` 503; `generateUniqueFileId` 525; `findSpectrumTab` 549; `extractTextWithLineBreaks` 567; `parseStructuredTestDetails` 587. No chrome.* usage except via `findSpectrumTab` (chrome.tabs.query). No storage keys. No messages.

### `spectrum_extension/popup/modules/fetchers.js` (2,697 lines)
- Purpose: direct SPeCTRUM scrapers that run in the extension with session cookies (comment banner 1-5). `const SPECTRUM_ORIGIN = 'https://spectrum.um.edu.my'` at line 7.
- Key functions with lines: `fetchEnrolledCoursesDirectly` 10, `extractOccNumberFromGroupText` 147, `fetchUserCourseOccs` 166 (OCC discovery via 3 tiers: batched AJAX webservice 205, user profile 251, participants search 288), `fetchCourseMaterialsDirectly` 335 (inner `extractFromContainer` 354), `fetchCourseAnnouncements` 502, `fetchCourseAssignments` 632 (strategy 1A /mod/assign 641, 1B quizzes 748, 2 course page 844), `findCourseModuleAnchor` 1092, `parseStructuredTestDetails` 1168 (duplicate of utils.js's), `cleanDateText` 1267, `isPastSemesterStale` 1278, `normalizeMidnightDeadline` 1321, `parseMoodleDate` 1330 (the big date parser, ~190 lines), `extractExamDetails` 1567, `calculateAssignmentTiming` 1641, `extractOnlyTime` 1706, `parseAttendanceSummaryStats` 1736, `fetchCourseAttendance` 1911 (inner `addCandidate` 1924, `parseSessionsFromDoc` 2038), `submitAttendanceDirect` 2641.
- Exports on window 2682-2696. No chrome.storage usage; no messages. All fetches use `fetch` with `credentials: 'include'` against SPECTRUM_ORIGIN.

### `spectrum_extension/popup/modules/timetable.js` (4,197 lines)
- Purpose: weekly academic timetable (Spec 5.0) — vertical/horizontal grids, manual session editing, ICS import, canvas export. IIFE `(function (window)`.
- Key functions with lines: safe resolvers 13-55; `normalizeManualSessionRecord` 62; `loadCustomLocations` 101 (reads 5 storage keys, lines 104-110); `persistManualTimetableSessions` 158; `saveSessionOverride` 168; `restoreAllDeletedSessions` 206; `wrapCanvasTitle` 245; `parseICSCalendarData` 333; `updateIcsCapsuleUI` 507; `buildFormattedSessionSlot` 530; `extractWeeklyTimetableSessions` 571 (the core att→slots transform); `computeSessionColumns` 946; layout/one-page 998-1187; `renderHorizontalGrid` 1188; `renderVerticalGrid` 1425; live tracker 1674-1802 (`updateLiveTimeTracker` 1753, cross-window storage.onChanged sync 1792-1802); `renderTimetableMode` 1804; duration helpers 1944-1992; manual session modal 2061-2171; `exportTimetableCSV` 2213; export theming 2360-2573 (`loadActiveWallpaperData` 2417, `drawCanvasPrismLogo` 2476); `renderHorizontalTimetableToCanvas` 2574; `renderTimetableToCanvas` 3077; `renderVerticalTimetableToCanvas` 3090; `exportTimetablePNG` 3570; `buildPdfFromJpegBytes` 3586 (zero-dependency PDF writer); `exportTimetablePDF` 3650; `initTimetableControls` 3679 (incl. modal save 3725/3995, resize listener 4090); `setupTimetableDragScroll` 4118; window exports 4173-4188.
- Storage keys: `timetableLocations`, `timetableSessionOverrides` (104-110/187/216), `manualTimetableSessions` (137/161), `activeIcsFilename`, `activeIcsSessions` (137/3885/3905/4042/4068), `customBgImage` (2436). No messages sent/handled (sync via storage.onChanged only).

### `spectrum_extension/popup/modules/materials.js` (3,819 lines)
- Purpose: course materials tree, batch ZIP downloader, mini-preview engine (PDF/Office), file inspector. IIFE with safe resolvers 10-42 (binds utils + fetchers functions at eval time) and its own `defaultSettings` 67-72.
- Sections: DOM element cache 92-148 (auto-init at 3811-3818); fetch progress HUD 149-277; `scanCourses` 278 (the materials sync loop); course filtering/seed 520-674; file metadata/topic generators 676-800; tree shell rendering 801-1135; select/expand-all 1137-1277; OIDC auto-submit 1279; Moodle URL helpers 1328-1435; `persistCoursesCache` 1449; office parser via JSZip 1465; `loadMiniPreview` 1516 (pdf.js wiring 1271 is inside init); PDF pan 1916; pptx rendering 2105-2272; zoom/nav controls 2273-2541; inspector resizer 2542; renderers 2693-2859; `openFileInspector` 2860; `downloadSingleFile` 2964; `downloadCoursePack` 3059; checkbox/count sync 3144-3216; `applyMaterialsFilters` 3217; `bindMaterialsEventListeners` 3297; `detectFileBadge` 3528; `fetchFileWithRedirect` 3709; window exports 3774-3809.
- Messages sent: `FETCH_FILE_PREVIEW` (1591), `LOG_EVENT` (1619). Storage keys: cachedCoursesData/cachedCoursesTime (491/1456), preferences via `defaultSettings` (399/2978/3090/3444). Uses JSZip (3076), pdfjsLib + `libs/pdf.worker.min.js` (1271), and opens `popup/pptx_viewer.html?url=...` (2109/2181/2757).

### `spectrum_extension/popup/modules/liquid-glass.js` (530 lines)
- Purpose: liquid-glass wallpaper engine (refraction math credited to Archis Vaze, MIT) + custom wallpaper upload. `SURFACE_FNS` 11-23, `WALLPAPER_PRESETS` 25-30, `calculateRefractionProfile` 34, `generateDisplacementMap` 64, `updateSvgLiquidGlassFilter` 115, `compressUploadedImage` 150, `applyCustomWallpaper` 185 (calls `window.setAppTheme` — depends on popup.js), `removeCustomWallpaper` 254, `updateWallpaperPrefUi` 288, `initWallpaperControls` 344, `loadSavedCustomWallpaper` 454. Exports `window.LiquidGlass` 510-517; auto-init on DOMContentLoaded 519-528. Writes `localStorage.spectrum_custom_bg` (245) and chrome.storage `customBgImage`.

### `spectrum_extension/popup/pptx_viewer.html` (461 lines) + `pptx_viewer.js` (391 lines)
- A standalone extension page (full-tab PPTX reader). HTML links `../libs/pptx-vanilla-viewer.styles.css` (9) and `popup.css` (10), includes the 12.8MB `../libs/pptx-vanilla-viewer.bundle.js` (458) and `pptx_viewer.js` (459). JS: resolves the viewer factory (7-17), wires nav/zoom/fullscreen/drag-drop controls 202-359, `loadPresentation` 107 (from URL, file, or drag-drop), and on boot reads `pending_pptx_preview` / `active_doc_preview` from chrome.storage.local (377-382, removing it after use). Opened by materials.js with `?url=...&title=...`.

### Assets
- `icons/`: icon16/32/48/128.png (manifest icons), logo.png, logo.svg, logo_300x300.png, icon_exam.png, duitnow_qr.png (Tip Jar). `web_accessible_resources` exposes only icon48.png and popup.html.
- `popup/fonts/`: 6 self-hosted woff2 (Hanken Grotesk, JetBrains Mono, Plus Jakarta Sans; normal+italic latin) — zero external font requests.
## popup.js — natural split points (proposed modules)

Cohesive groups that could each become their own file, in load order. Cross-dependencies that make a split risky are listed per group.

1. **i18n.js** — lines 77-1388 (`I18N`, `currentLang`, `t()`, the five `update*Translations` refreshers, `setAppLanguage`). Risk: `t()` is called from every module via `window.t`; the translation refreshers reach into dozens of cached DOM element refs defined inside the DOMContentLoaded closure (1765-2098) — those refs would need to move to a shared element-cache module first. `setAppLanguage` also broadcasts `LANGUAGE_CHANGED` and updates glass-tuner labels (1410).
2. **theme.js** — lines 1432-1547 (`currentTheme`, `setAppTheme`, THEME_CHANGED listener, default-wallpaper bootstrap 1473-1490 that calls `window.LiquidGlass`). Risk: low, but it writes both `chrome.storage.appTheme` and `localStorage.spectrum_theme` (1528) — the latter is read synchronously by `theme-init.js` in `<head>` before any script loads, so ordering must be preserved.
3. **state.js** — lines 46-75 + 1548-1567 (the mutable globals and their `Object.defineProperty(window, ...)` live bindings). Risk: HIGH. These ~28 `let` bindings are written directly by popup.js and read by name from the IIFE scope of every function in the file, plus live-bound onto `window` so `materials.js`/`timetable.js`/`fetchers.js` can read them. Any split must keep a single owner module and expose only getters/setters, or the window bindings silently desync (note the existing `try/catch` fallback at 1560-1562).
4. **helpers.js** — lines 1569-1758 (`formatDateKey`, `extractOccs`, `formatOccTag`, `cleanOccNumber`, `cleanSectionTitle`, `generateUniqueFileId`, `fetchWithTimeout`). These are deliberately duplicated fallbacks of `utils.js` functions (safe resolvers at 2252-2272 pick `window.escapeHtml` etc. with local fallbacks). Risk: duplication is intentional — `utils.js` is loaded before `popup.js`, but the duplicates exist so popup.js still works if load order changes; a split should delete the duplicates, not move them.
5. **auth.js** — lines 13061-13307 + 16487-16588 (login watcher, login prompt, auth banners, `openSpectrumLogin`, `checkAndAutoSyncIfLoggedIn`). Risk: shares `authWatcherTimer`/`isWatchingForLogin`/`isVerifyingLogin` globals (69-71) and calls `refreshActivities` — circular dependency with sync.js.
6. **sync.js** — lines 13115-13514 + 13515-13988 (SSO probe, `refreshActivities` master sync, progress ticker, KPI updates). Risk: HIGH — reads/writes every data global, calls all fetchers, drives `handlePostConsentStartup` (8905), and is invoked from hardRescanAll (2246), OCC modals (15259), and the daemon UI. This is the spine of popup.js.
7. **render-activities.js** — lines 4399-4594 + 10541-12054 (card view models, sorters, list renderers for announcements/assignments/tests/attendance, calendar view, day agenda). Risk: reads `coursesData`/`announcementsData`/`assignmentsData`/`attendancesData` by closure and writes innerHTML strings using `t()` and `escapeHtml` (whose safe resolver at 2252 lives inside the DOMContentLoaded closure — moving renderers out changes `typeof escapeHtml` resolution).
8. **timeline.js** — lines 5522-5869 + 9632-10540 (spine focal controller, timeline visualizer, momentum physics engine 9976). Fairly self-contained; touches `spineFocalRatio` storage and `attendancesData`.
9. **fulllist.js** — lines 12055-12976 (day-by-day paged list mode, day navigation). Mostly reads the same data globals.
10. **attendance-live.js** — lines 13989-15059 (live form probing, single-course sync, direct take, PIN modal, daemon status, hero card). Risk: sends the `CHECK_ATTENDANCE_NOW`/`SUBMIT_ATTENDANCE_FORM` messages and re-renders via `renderAttendanceList`/`renderTimelineVisualizer` — needs a render-bus event rather than direct calls.
11. **modals.js** — lines 15060-15998 (OCC setup, announcement reader, test details, notice sanitizing). Low risk; mostly DOM-local.
12. **prefs.js** — lines 8045-8645 + 16110-16251 (preferences load/save/revert, cache clear, OCC table, storage meter). Risk: `defaultSettings` block (8045-8060) is duplicated conceptually in `materials.js` (lines 67-72) — a split must unify these two defaults objects or they drift.
13. **glass-tuner.js** — lines 16773-17123 (end) (`GLASS_TUNER_I18N`, `initGlassTuner`, `applyGlassValues`, slider wiring). Risk: LOW — already almost an island; only depends on `setAppLanguage`-time `updateGlassTunerTranslations` (1410) and the `glassTuneSettings` storage keys. Best first split candidate.
14. **branding.js** — lines 16252-16417 (header logo geometry, `initHeaderBrandLogo`, `spectrum_nonlinear_logo` storage). Self-contained.

**Ordering constraints that make splits risky in general:**
- popup.js's DOMContentLoaded handler (1759) is a 15k-line closure: nearly every function and cached element ref is inside it. Splitting requires either hoisting the element cache into a module or passing a context object — the biggest single refactor risk.
- No inline HTML handlers exist (verified: 0 `onclick=` in popup.html), so that risk does not apply; all binding is addEventListener. Good.
- `window.*` bridge resolvers at 2252-2272 run at module-eval time of the *inner* scope — they capture whichever version of `escapeHtml`/`parseTimeRangeRobust` exists when that line executes; splitting changes this resolution.
- Load order in popup.html (2033-2040) is load-bearing: `utils.js` before `timetable.js` before `fetchers.js` before `materials.js` before `liquid-glass.js` before `popup.js`. `materials.js` resolves `window.fetchCourseMaterialsDirectly`/`window.fetchEnrolledCoursesDirectly`/`window.fetchWithTimeout` at its own eval time (lines 36-42) — i.e. `fetchers.js` and `popup.js`'s `fetchWithTimeout` must both already be on window, but `fetchWithTimeout` is only exported by popup.js at line 1757 *after* materials.js has loaded — so materials.js falls back to raw `fetch` when popup.js hasn't exported it yet, and the resolved binding is captured once and never refreshed. If you reorder script tags, materials.js can permanently bind the wrong fallback.
- `timetable.js` guards double-registration with `window._hasTimetableStorageListener` (1794) and `window._hasTimetableResizeListener` (4090) because the same popup page can be instantiated in several windows (popup + full tab + floating) that share storage — any split must keep those guards.

## popup.css — natural split points

- Fonts (1-57), tokens (58-325), popup surface (326-1655), cards (2949-3387), full-tab surface (3388-3818), theme switches (3819-4362), calendar view (4363-4687), timeline view (4688-4969), list view (4970-5514), modals (5515-5891), materials explorer (5892-7250), previews/PPTX (7251-8041), preferences (8378-9465), logo/animation (9466-9824), attendance cards (9825-10417), assignment cards (10418-10946), notice cards (10947-11172), spine (11173-11390), timetable (11391-12957), full-tab by-course (13160-13281), PPTX viewer (13402-13599), auth/consent (13600-14044), floating surface (14045-14105), about/tip jar (14106-14376), hero card (14377-14576), glass engine (14577-17252), glass timetable (17723-18239), glass prefs/materials (18240-19356), glass modals (19357-end).
- Risk for any CSS split: the glass-theme blocks (14577+) override earlier rules by specificity and source order — e.g. capsule-less header rules at 16937-17093 deliberately override the capsule rules from 4147/4258. Splitting glass into a second file loaded after popup.css preserves that; loading it before or inlining into one file reordered would break the "strict no capsule" overrides. `is-full-tab` (3388+) and `mode-floating`/detached window rules (14045+) also restyle the same component IDs across surfaces.

## Facts to remember

- **Architecture**: no ES modules, no bundler — plain `<script>` includes in a fixed order; modules are IIFEs that export onto `window`. Don't add `import`/`export` without changing every file.
- **The same popup.html is four surfaces**: extension popup, `?mode=full` workstation tab, `?mode=floating` iframe inside spectrum.um.edu.my (content.js panel), and the detached/pinned window. CSS keys off `is-full-tab` / `mode-*` body classes set by `checkIsFullTab` (3365) and `setFullTabMode` (3843).
- **DOMParser is monkey-patched globally** (popup.js 10-22) so every fetched Moodle HTML is stripped of scripts/handlers — keep this; it is the app's CSP defense.
- **Cross-window live sync** is done with `chrome.storage.onChanged` listeners, not messaging: popup.js (9209), timetable.js (1795), background.js (323). Writes to any `cached*` key re-render every open window.
- **Theme lives in two places**: `localStorage.spectrum_theme` (fast, synchronous, read by theme-init.js in `<head>`) and `chrome.storage.local.appTheme` (cross-window, broadcast via THEME_CHANGED). Custom wallpaper similarly: `localStorage.spectrum_custom_bg` + `chrome.storage.customBgImage`. Both must be written together (popup.js 1519/1528, liquid-glass.js 245).
- **Module eval-time binding capture**: materials.js (and others) resolve `window.*` helpers once, at script-eval time, with inline fallbacks (materials.js 10-42; popup.js 2252-2272). Anything exported late (e.g. `window.fetchWithTimeout` at popup.js 1757) is *not* seen by already-loaded modules. If you refactor exports, audit these resolvers.
- **State globals are the coupling fabric**: `coursesData` etc. are closure `let`s in popup.js, exposed on window via `Object.defineProperty` getters/setters (1550). Modules that mutate them (materials.js `scanCourses`) rely on the live-binding setter. Declaring them `const` or duplicating them breaks the sync.
- **Auto-attendance is defense-in-depth**: the background worker probes/submits with its own parser, the content script pre-selects "Present" only when unambiguous, and both are gated by `autoAttendanceEnabled`. `DATA_UPDATED` is the signal that fresh attendance landed in storage.
- **Alarm model**: one-shot `chrome.alarms` (`spectrum_auto_attendance_check`), never periodic; re-armed after every check; 2-second debounced reschedule on storage change (background.js 323-334). MAX_SLEEP_MINUTES=720 doubles as the discovery cadence.
- **Vendored libs**: `libs/` holds jszip.min.js, pdf.min.js, pdf.worker.min.js (workerSrc wired in materials.js 1271), pptx-vanilla-viewer.bundle.js + styles.css (from npm `pptx-vanilla-viewer` ^3.61.0, see package.json). Do not edit these.
- **i18n rule** (popup.js 79): UI chrome is translated (en/bm/zh); course names, announcements and tutorial titles fetched from SPeCTRUM stay in their original language.
- **Encoding gotcha**: source files contain UTF-8 emoji/Chinese in comments and strings, but this repo was checked out with some mojibake in PowerShell output (e.g. `拟态调参系统` renders as `æ‹Ÿæ€è°åç³»ç»Ÿ` in Get-Content). The files themselves are UTF-8; always read with explicit UTF-8 handling.
- **No test suite, no build step** in the repo (package.json only has a pptx engine smoke test). Verification = load unpacked in Chrome.
- **manifest**: `unlimitedStorage` matters because `cachedAttendances`/`cachedCoursesData` blobs are large.