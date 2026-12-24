# Plan: auto-attendance off by default, privacy text that matches the code

Status (2026-12-24): approved ("Go ahead"), then narrowed by USER SAID 3 to new installs only. Screens to be approved before code.
Base: `main` at 2fd6b0e (v1.0.17). Extension only.

## USER SAID

1. "plan for auto attendance to be default off"
2. "update privacy policies"
3. "don't change current user defaults"

## What the code does today

Auto-attendance

- Every place that reads the setting treats a missing value as on (listed under Part 1).
- A user who never touched the switch or pressed Save has no stored value and is on. **Changing the default
  alone would switch those existing users off**, which USER SAID 3 rules out.
- "Auto-Take Now" sends `CHECK_ATTENDANCE_NOW`, which runs `runBackgroundAttendanceCheck()`. That
  returns early when the setting is off (`background.js:1252`), and the button then says "Up to Date".
  **With the new default, the manual button would scan nothing for new users and still say that.**
- With the setting off no alarm exists, so every worker start calls `scheduleNextCheck()` again and
  writes "Daemon idle" to the 120-entry log (`background.js:255`). Off by default would fill the log.
- With the setting off nothing tells the student that attendance is open. See "Not in this plan".

Privacy text against the code

| The policy or consent dialog says | What happens |
|---|---|
| Nothing is accessed until "Agree & Continue" (§5) | The keep-alive requests a SPeCTRUM page about a minute after install, before consent |
| Attendance alarms run "when the user opts into" it (§6) | On by default |
| "Clear Cache" deletes all stored data (§3) | It removes six cache keys. Settings, OCCs, timetable edits, logs and background-check state stay |
| Attendance PINs are among the stored data (§1.3) | I found no code that stores a PIN. It is sent to SPeCTRUM, and also printed to the worker's console (`background.js:1042`) |
| SPeCTRUM is the only site contacted (§4) | Pasting a wallpaper link makes the browser load that image from its site |
| Alarms are for attendance only (§6) | Also the new-work check (every 3 h) and the keep-alive (every 20-30 min), both on by default |
| Permission table (§6) | `unlimitedStorage`, `offscreen` and the optional TimeEdit host are missing |

TimeEdit: `main` has the reader, but nothing asks for its permission, so it makes no request today. PR 15
(`joseph/timeedit-connect`, open) adds the Connect button.

## Decisions

- **D1. People who already have it installed.** Decided by the user: nothing changes for them. On stays on,
  off stays off, and "never touched it" stays on. No notification. The policy must say so.
- **D2. Keep-alive before consent.** Recommended: make the code wait for consent. Rewording the policy
  instead would mean contacting SPeCTRUM before the person has agreed.
- **D3. Ask existing users to agree again?** Recommended: no. No new kind of data is collected and nothing
  goes anywhere new. The policy's date and version line change.

D2 and D3 go with the recommended choices.

## Part 1: off by default

Keep the key `autoAttendanceEnabled`. A missing value now means off, and the worker fills in the missing
value once so existing users don't notice:

- `onInstalled` with reason `install`: value missing -> store `false`.
- `onInstalled` with any other reason, and `onStartup`: value missing -> store `true`. Only an install from
  before this version can still have no value, and it was on.
- A stored `true` or `false` is never touched.

This runs first in both listeners, before `setupAlarm(true)`.

All paths are under `spectrum_extension/`.

| File | Change |
|---|---|
| `backend/background/background.js:134,141` | `computeNextCheckPlan`: default `false`; anything but `true` is disabled |
| `backend/background/background.js:255` | Log "Daemon idle" and write storage only when `nextAttendanceCheckReason` was not already `disabled`. Still clear the alarm every time |
| `backend/background/background.js:910` | `CHECK_ATTENDANCE_NOW` calls `runBackgroundAttendanceCheck({ manual: true })` |
| `backend/background/background.js:1241-1252` | Default `false`; skip when off unless `manual` is true. The alarm path passes nothing |
| `backend/background/background.js:81-92` | Both listeners fill in the missing value first, as above |
| `frontend/content/content.js:361-367` | Default `false`, including the `catch` fallback |
| `frontend/boot/popup-boot-2.js:42` | `autoAttendanceEnabled: false` in `defaultSettings` |
| `frontend/boot/popup-boot-3.js:18,174` | Checked only when the value is `true`; the Save fallback is `false` |
| `frontend/preferences/preferences-and-consent.js:47` | Revert: checked only when the value is `true` |
| `frontend/preferences/auto-attendance-ui.js:42` | Fallback `false` |
| `backend/attendance/live-probe.js:490,496` | Status strip: default `false`, on only when `true` |
| `popup/popup.html:476,1174` | Static label "ACTIVE (15m)" becomes "Auto-Attendance", so it doesn't flash "active" |
| `popup/popup.html:904` | Remove `checked` |

Switch subtitle (`i18n.js` lines 251, 672, 1093, and `popup.html`), so people know what they turn on:

- en: "Marks you Present by itself when a class needs no PIN. Only use it for classes you are in."
- bm: "Menandakan anda Hadir secara automatik apabila kelas tidak memerlukan PIN. Gunakan hanya untuk kelas yang anda hadiri."
- zh: "课程无需 PIN 时自动为你签到。请仅在你本人到课时使用。"

The 4-minute and 2-minute timing stays in "How it works", which already explains it.

## Part 2: consent before any request

- `keepAliveArm()`: without `privacyConsentAccepted === true`, clear the alarm and the sesskey and stop.
- `keepAliveRun()`: the same check before any fetch, in case an old alarm fires.
- The keep-alive's `storage.onChanged` listener also reacts to `privacyConsentAccepted` and arms at 1 minute.
- The new-work check needs no change: its course list only exists after a sync, and syncs need consent.
- `background.js:1042`: delete the console line that prints form fields (PIN and sesskey).

`background.js` is 1,950 lines and the limit is 2,000. This should add about 30.

## Part 3: privacy text

`PRIVACY.md`

- Header: new date, and "Applies to version X and later." Store users on 1.0.9 (Chrome) and 1.0.7 (Edge)
  open this same page from `main`.
- §1.1: add that it reads SPeCTRUM's session key from a page to keep the session active, holds it in
  memory-only session storage, and sends it only to SPeCTRUM.
- §1.3: PINs are sent to SPeCTRUM for that check-in and not saved.
- §2 Attendance: "Auto-attendance is off by default when you install version X or later. If you installed an
  earlier version, it was on by default and your setting has not been changed; you can check or turn it
  off in Preferences. While it is on, the extension marks you Present in open sessions that need no
  PIN, and notifies you about sessions that do. You are responsible for using it only for classes you
  attend."
- §2, new "Background activity" list, each with its default and its switch in Preferences:
  - Stay signed in: on, every 20-30 minutes while Chrome is open.
  - Check for new work: on, every 3 hours, paused overnight.
  - Auto-attendance: off for new installs, unchanged for earlier ones.
- §3: Clear Cache removes courses, updates, assignments and attendance. Settings, timetable edits and
  logs stay until the extension is uninstalled.
- §4: replace "exclusively" with: SPeCTRUM is the only site the extension sends requests to by itself. If
  you paste a wallpaper link, your browser loads that image from the site you chose.
- §5: keep "no data is accessed until Agree", which Part 2 makes true.
- §6: `alarms` covers all three jobs and no longer says "opts into"; add `unlimitedStorage`, `offscreen`, and the optional TimeEdit
  host ("not requested in this version").

Consent dialog (`popup.html:1505-1555`, English only today, stays that way)

- "100% Local" item: no change.
- "Direct & Encrypted" item: "The extension's own requests go only to Universiti Malaya's SPeCTRUM over HTTPS."
- New item, "Background activity": "While Chrome is open, it keeps your SPeCTRUM session active and checks
  for new work. You can turn both off in Preferences. Auto-attendance starts off on new installs."

`README.md`

- "Optional periodic background checking (10m, 15m, 30m, 60m)" becomes "Off by default on new installs" with
  the real choices (30 min, 1, 2, 4, 12 h).
- "Direct Connection": same wording as §4.

For PR 15: whichever lands second adds the TimeEdit paragraph (what is sent, which hosts, how to
disconnect) and changes the §6 row and the consent dialog's "only to SPeCTRUM" line.

By hand, by the store account owner: the privacy answers and listing text on the Chrome and Edge dashboards
must match. I can't see those dashboards.

## Order

1. Render the Preferences row and the consent dialog from the real extension; get approval.
2. Part 1, with its tests.
3. Part 2, with its tests.
4. Part 3. Merge it with the code, not before, because the live policy link points at `main`.
5. Bump to the next free version. PR 15 already uses 1.0.18.
6. Submit to both stores. Anyone who installs before that still gets it on by default, and keeps it.

One implementer, in series: Parts 1 and 2 both edit `background.js`.

## EDGES

- New install: switch off, `false` stored, no attendance alarm, no request before consent.
- Update, value missing: `true` stored, switch on, alarm armed as before.
- Update, value `true` or `false`: untouched.
- New install that later updates: still `false`, because the install stored it.
- Update step interrupted: the next browser start fills in the value.
- No notification and no message to existing users.
- Setting off, "Auto-Take Now" pressed: it really scans, and marks open no-PIN sessions, because the
  student asked for it.
- Setting off, SPeCTRUM's attendance page opened: the page is left alone.
- Pressing Save stores what the switch shows.
- Worker restarts 50 times with the setting off: at most one "Daemon idle" log entry.
- Consent given while the worker is asleep: the storage event wakes it and arms the keep-alive.
- Clear Cache: does not change the switch.

## VERIFY

- `npm run index`, then `npm run check` prints OK.
- New `dev/attendance/auto-attendance-default.test.js` (same stub approach as `dev/keepalive`), with a
  `test:attendance` script: install, update and startup with the value missing, `true` and
  `false`; alarm run skipped when off; manual run not skipped; no notification; the log not repeating.
- `dev/keepalive/session-keepalive.test.js`: seed consent in the shared loader (28 tests pass today), and
  add no consent -> no alarm and no fetch, and consent granted -> alarm in 1 minute.
- `grep -rnE "autoAttendanceEnabled (!==|===) false|autoAttendanceEnabled: true" spectrum_extension` finds nothing
  outside the step that fills in the missing value.
- In Chrome with the unpacked extension: fresh profile shows the switch off and no SPeCTRUM request in the
  worker's network log before Agree; a v1.0.17 profile that never
  touched the switch still has it on after updating.
- Read `PRIVACY.md` line by line against the manifest and the code before merging.

## Not in this plan

With auto-attendance off, new users get no alert that attendance is open. A "tap to check in"
notification would fix that, and is separate work.
