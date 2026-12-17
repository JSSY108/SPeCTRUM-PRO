# Keep the SPeCTRUM session alive: plan

Status (2026-12-17): plan and mockup written; waiting for mockup approval. Nothing implemented.
Branch `joseph/spectrum-keepalive`, from `main` (228f019, v1.0.13).
Mockup: `dev/plans/session-keepalive-mockup/index.html`.

## USER SAID

1. "And also how can we minimize login required in spectrum by extending the token period?"
2. "Ok the switch should stay in preference but default is on. Then call every 20 to 30 min so that it
   stays alive"

## What we can and can't change

The extension can't lengthen the session: SPeCTRUM (Moodle) ends a session after a set idle time, and
Microsoft decides how long its own sign-in lasts. Both are server settings. What the extension can do
is keep the session from going idle while Chrome is open.

Measured 2026-12-17 in the user's signed-in tab:

- `core_session_time_remaining` returned `timeremaining: 10799` right after a page load, so SPeCTRUM's
  idle timeout is **3 hours**.
- `POST /lib/ajax/service.php?sesskey=<sesskey>&info=core_session_touch` with body
  `[{"index":0,"methodname":"core_session_touch","args":{}}]` returns `[{"error":false,"data":true}]`.
  Without `sesskey` it returns `{"error":true, ... "errorcode":"missingparam"}` (HTTP 200).
- Pages that carry the sesskey (`"sesskey":"..."` in the HTML) are all about 200 KB;
  `/user/preferences.php` is the lightest (206 KB, about 0.7 s).

## Design

Background service worker (`backend/background/background.js`; AGENTS.md puts service-worker code
there), a second alarm next to the auto-attendance one.

- Alarm `spectrum_session_keepalive`, one-shot, re-armed after every run for a random 20-30 minutes
  (`when: Date.now() + (20 + Math.random() * 10) * 60000`).
- Armed on `onInstalled`, `onStartup`, worker start (like `setupAlarm`), and when the setting changes
  (`storage.onChanged` on `sessionKeepAliveEnabled`). Cleared when the setting is off.
- One run:
  1. Setting off -> clear the alarm, stop.
  2. Read the stored `spectrumSesskey`. If none, GET `/user/preferences.php` with
     `credentials: 'include', redirect: 'manual'`; an opaque redirect or a `/login/` URL means signed
     out -> stop (the next alarm tries again). Otherwise extract `"sesskey":"(\w+)"` and store it.
  3. POST `core_session_touch` with it. `data: true` -> done. A reply with `error: true` (bad or
     expired sesskey, login required) -> drop the stored sesskey, do step 2 once more, retry the touch
     once. Still failing -> stop until the next alarm.
  4. Never opens a tab, never follows the Microsoft redirect, never logs in. If SPeCTRUM is signed out
     the run does nothing.
- Each run appends one line to the existing background log (`appendBackgroundLog`), e.g.
  `Keep-alive: session touched` or `Keep-alive: skipped, not signed in`.

Storage keys: `sessionKeepAliveEnabled` (default on: `!== false`), `spectrumSesskey`.

## Preferences row (mockup first)

New section **Account** above Storage, one card, one row, same pattern as Auto-attendance:

- Title: "Stay signed in to SPeCTRUM"
- Subtitle: "Keeps your session from timing out while Chrome is open. Turn off on a shared computer."
- Trailing switch, `data-pref-autosave`, default on. Saves `sessionKeepAliveEnabled` on change; the
  worker re-arms or clears the alarm from `storage.onChanged`.
- Text through `i18n.js` (en, bm, zh): `secAccount`, `keepAliveTitle`, `keepAliveSub`, plus the id
  mapping.

## Files (expected)

- `spectrum_extension/backend/background/background.js`: alarm, run, listeners.
- `spectrum_extension/popup/popup.html`: the Account section and row.
- `spectrum_extension/frontend/boot/popup-boot-1.js` (element lookup), `popup-boot-2.js` (default),
  `popup-boot-3.js` (load and save the switch).
- `spectrum_extension/frontend/core/i18n.js`: three strings in three languages and the id mapping.
- `memory-graph.json`: storage edge for the two keys if needed.
- Patch version bump on the commit.

## EDGES

- Setting off: no alarm, no requests.
- Chrome closed: nothing runs; the session idles out after 3 hours as today.
- SPeCTRUM signed out: each run makes one GET that redirects and stops; no tab, no Microsoft hop.
- Sesskey stale after a new login: the touch fails, the sesskey is re-read once, the touch retried once.
- Offline: fetch throws, run ends, next alarm tries again.
- Worker killed between runs: the alarm persists; worker start re-arms if the alarm is missing.
- Attendance and keep-alive alarms firing together: independent; the keep-alive never touches the
  attendance alarm or its keys.
- Microsoft session expired or MFA asked again: out of scope; the existing login prompt shows as today.

## Overlap

A separate draft plan, `dev/plans/background-work-check-plan.md` on `claude/web-sync-frequency-978e44`,
adds another background job and a Preferences row. Different alarm and keys; both edit
`background.js`, `popup.html` and `i18n.js`, so whichever lands second rebases.

## VERIFY

- `npm run check` OK.
- A Node test with stubbed `fetch`, `chrome.alarms` and `chrome.storage`: setting off clears the alarm;
  no sesskey -> GET then touch; touch error -> one re-read and one retry; signed out -> no touch;
  alarm re-armed 20-30 minutes ahead.
- In Chrome: reload the extension, leave it 30 minutes, check the background log shows a touch and
  `core_session_time_remaining` is back near 10800.
