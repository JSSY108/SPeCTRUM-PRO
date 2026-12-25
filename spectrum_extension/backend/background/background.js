importScripts('timeedit-reconnect.js');
// SPeCTRUM Pro Background Service Worker (Manifest V3)
// Handles deadline-driven background auto-attendance checks and desktop notifications

const ALARM_NAME = 'spectrum_auto_attendance_check';

// ---------------------------------------------------------------------------
// Scheduling model
// ---------------------------------------------------------------------------
// The daemon used to wake up on a fixed tick (every 15 min) and re-scan every
// course page, 24 hours a day, whether or not any class was running. That is
// hundreds of page loads per day for a handful of useful ones.
//
// Instead we now derive the *next* moment a check can possibly be useful from
// the cached session list, and arm a single one-shot alarm for exactly that
// moment. Everything else is idle. A sparse "safety re-scan" cadence covers
// sessions the cache does not know about yet (newly created sessions, timetable
// changes, a freshly installed extension, ...).
const DEFAULT_RESYNC_MINUTES = 240;     // fallback cadence when nothing is scheduled
const MIN_RESYNC_MINUTES = 30;          // allow responsive 30-min re-scan cadences
const WAKE_BEFORE_START_MINUTES = 4;    // check-in window opens at start-5, wake just inside it
const RETRY_GAP_MINUTES = 2;            // re-check while a session is still open
const MAX_ATTEMPTS_PER_SESSION = 8;
const MAX_SLEEP_MINUTES = 720;          // upper bound on any single sleep (see note below)
const MIN_SLEEP_SECONDS = 30;           // never arm an alarm in the past

// Background work check: while the popup is closed, look for new assignments and quizzes.
const WORK_CHECK_ALARM = 'spectrum_work_check';
const WORK_CHECK_DEFAULT_MINUTES = 180;
const WORK_CHECK_INTERVALS = [60, 120, 180, 360];
const WORK_CHECK_RECENT_SYNC_MS = 30 * 60000;   // a popup sync this recent already covers it
const WORK_CHECK_TIMEOUT_MS = 3 * 60000;
const WORK_CHECK_KNOWN_CAP = 3000;
const WORK_CHECK_NEW_CAP = 20;
const WORK_CHECK_DEFAULTS = {
  backgroundWorkCheckEnabled: true,
  backgroundWorkCheckInterval: WORK_CHECK_DEFAULT_MINUTES,
  workCheckCourses: [],
  workCheckState: {},
  cachedAssignments: [],
  lastActivitiesSyncAt: 0,
  courseOccs: {},
  courseOccGuessed: {}
};
// Not an assessment: course material that happens to sit in an assign/quiz-like row.
// Keep in sync with isNonAssessmentItem (frontend/activities/card-views.js).
const WORK_CHECK_NON_ASSESSMENT = /\b(?:sketchpad|example of|query example|recursive query|ted intros|effective openings|good\/bad examples|skills survey|sample code|proforma|reading list)\b/i;
let workCheckRunning = false;

// MAX_SLEEP_MINUTES doubles as the "discovery" cadence: even when the cache
// knows about a class three days out, we still wake at least twice a day and
// run a full scan, so sessions created after the last sync get picked up.

// Persistent Background Logger (Saved to chrome.storage.local for visibility in SPeCTRUM Pro UI)
async function appendBackgroundLog(category, message, details = null) {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateStr = now.toISOString().slice(0, 10);
  // Session keys must never reach the stored log or the console.
  const redact = (s) => String(s).replace(/(sesskey["']?\s*[=:]\s*["']?)[A-Za-z0-9]+/gi, '$1***');
  const entry = {
    ts: Date.now(),
    timeStr,
    dateStr,
    category,
    message: redact(message),
    details: details ? redact(typeof details === 'object' ? JSON.stringify(details) : details) : ''
  };

  try {
    const data = await chrome.storage.local.get({ autoAttendanceLogs: [] });
    const logs = Array.isArray(data.autoAttendanceLogs) ? data.autoAttendanceLogs : [];
    logs.push(entry);
    if (logs.length > 120) logs.splice(0, logs.length - 120);
    await chrome.storage.local.set({ autoAttendanceLogs: logs });
  } catch (e) {
    console.warn('[SPeCTRUM Pro Background] Log write warning:', e);
  }
  console.log(`[SPeCTRUM Pro Background] [${category}] ${entry.message}`, entry.details);
}


// A missing value on update or browser start can only come from an install made
// before auto-attendance became off by default, when missing meant on.
async function autoAttendanceFillMissing(isNewInstall) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const stored = await chrome.storage.local.get(['autoAttendanceEnabled', 'privacyConsentAccepted']);
      if (typeof stored.autoAttendanceEnabled === 'boolean') return;
      // 'install' can be reported while stored data survived; accepted consent means an existing user.
      const off = isNewInstall && stored.privacyConsentAccepted !== true;
      await chrome.storage.local.set({ autoAttendanceEnabled: !off });
      return;
    } catch (e) {
      if (attempt === 2) console.warn('[SPeCTRUM Pro] Could not fill the auto-attendance setting:', e?.message || e);
    }
  }
}

// Initialize alarms on install or startup
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[SPeCTRUM Pro] Extension installed/updated:', details.reason);
  await autoAttendanceFillMissing(details.reason === 'install');
  await setupAlarm(true);
  await scheduleWorkCheck(true);
  await keepAliveArm({ force: true, delayMinutes: 1 });
});

chrome.runtime.onStartup.addListener(async () => {
  await autoAttendanceFillMissing(false);
  await setupAlarm(true);
  await scheduleWorkCheck(true);
  await keepAliveArm({ force: true, delayMinutes: 1 });
});

// ---------------------------------------------------------------------------
// Deadline computation
// ---------------------------------------------------------------------------

// Local "YYYY-MM-DD" (the popup stores dateKey in local time).
function localDateKey(d) {
  const dt = d instanceof Date ? d : new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

// Midnight (local) of a "YYYY-MM-DD" key, or null when unparseable.
function startOfDayMs(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

function resyncIntervalMinutes(value) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_RESYNC_MINUTES;
  return Math.max(MIN_RESYNC_MINUTES, n);
}

// Cached sessions do not carry a sessid, so identify them by slot.
function sessionSlotKey(courseId, sess, attendanceId = '') {
  return `${courseId}|${attendanceId}|${sess?.dateKey || ''}|${sess?.time || sess?.dateStr || ''}`;
}

function isSessionDone(sess, submissions, courseId) {
  if (!sess) return true;
  if (sess.isPresent || sess.statusType === 'present') return true;
  const marked = submissions[`course_${courseId}`];
  if (marked && sess.dateKey && marked === sess.dateKey) return true;
  return false;
}

// When should the next check fire? Returns { when, reason } where `when` is an
// absolute epoch timestamp, or { when: 0, reason: 'disabled' | 'unset' }.
async function computeNextCheckPlan(nowMs = Date.now()) {
  const store = await chrome.storage.local.get({
    autoAttendanceEnabled: null,
    autoAttendanceInterval: DEFAULT_RESYNC_MINUTES,
    cachedAttendances: [],
    lastAttendanceSubmissions: {},
    attendanceRetryState: {}
  });

  if (typeof store.autoAttendanceEnabled !== 'boolean') return { when: 0, reason: 'unset' };
  if (!store.autoAttendanceEnabled) return { when: 0, reason: 'disabled' };

  const retryState = store.attendanceRetryState || {};
  const submissions = store.lastAttendanceSubmissions || {};
  const todayKey = localDateKey(new Date(nowMs));
  const resyncMs = resyncIntervalMinutes(store.autoAttendanceInterval) * 60000;

  let best = null;
  const consider = (when, reason) => {
    if (!Number.isFinite(when)) return;
    if (!best || when < best.when) best = { when, reason };
  };

  for (const ca of store.cachedAttendances || []) {
    if (!ca) continue;
    const courseId = String(ca.courseId || '');
    const sessions = Array.isArray(ca.sessions) ? ca.sessions.slice() : [];

    // A cached active session may not have a matching row in `sessions`.
    if (ca.activeSession && ca.activeSession.takeUrl) {
      sessions.push({
        dateKey: todayKey,
        time: ca.activeSession.time,
        statusType: 'active'
      });
    }

    for (const sess of sessions) {
      if (!sess) continue;
      if (isSessionDone(sess, submissions, courseId)) continue;

      const slot = sessionSlotKey(courseId, sess, ca.id);
      const state = retryState[slot] || { attempts: 0, last: 0 };
      if (state.attempts >= MAX_ATTEMPTS_PER_SESSION) continue;

      const range = parseSessionTimeRange(sess.time || sess.dateStr || '');
      const dayMs = startOfDayMs(sess.dateKey);

      // Unknown schedule: we cannot plan ahead. Fall back to a bounded retry,
      // but only for slots that are actually scheduled for today.
      if (!range || dayMs == null) {
        if (dayMs == null || localDateKey(new Date(dayMs)) !== todayKey) continue;
        const at = state.attempts > 0 ? Math.max(state.last + RETRY_GAP_MINUTES * 60000, nowMs) : nowMs;
        consider(at, 'unknown-time');
        continue;
      }

      const windowOpen = dayMs + (range.startMin - 5) * 60000;
      const windowClose = dayMs + (range.endMin + 15) * 60000;

      if (nowMs > windowClose) continue;              // slot already missed

      if (nowMs < windowOpen) {
        // Wake just inside the window instead of before it.
        consider(dayMs + (range.startMin - WAKE_BEFORE_START_MINUTES) * 60000, 'session');
      } else if (state.attempts > 0 && nowMs - state.last < RETRY_GAP_MINUTES * 60000) {
        consider(state.last + RETRY_GAP_MINUTES * 60000, 'retry');
      } else {
        consider(nowMs, 'active');
      }
    }
  }

  // The next wake time should be either an upcoming class session or the periodic validation cadence,
  // whichever arrives soonest:
  const nextResync = nowMs + resyncMs;
  let when;
  let reason;
  if (best && best.when < nextResync) {
    when = best.when;
    reason = best.reason;
  } else {
    when = nextResync;
    reason = 'resync';
  }

  when = Math.max(when, nowMs + MIN_SLEEP_SECONDS * 1000);

  const cap = nowMs + MAX_SLEEP_MINUTES * 60000;
  if (when > cap) {
    when = cap;
    reason = 'resync';   // capped sleeps are plain re-evaluations, not class checks
  }

  // Nighttime quiet hours protection: students at UM do not have classes between 23:00 (11 PM) and 07:30 AM.
  // If the scheduled check is a safety re-scan (no active class) and lands in the middle of the night (e.g. 04:18 AM),
  // advance the wake time to 07:45 AM of that morning so alarms and battery are not wasted.
  if (reason === 'resync') {
    const dWhen = new Date(when);
    const h = dWhen.getHours();
    const m = dWhen.getMinutes();
    if (h >= 23 || h < 7 || (h === 7 && m < 30)) {
      const morningTarget = new Date(when);
      if (h >= 23) {
        morningTarget.setDate(morningTarget.getDate() + 1);
      }
      morningTarget.setHours(7, 45, 0, 0);
      if (morningTarget.getTime() > nowMs) {
        when = morningTarget.getTime();
      }
    }
  }

  return { when, reason };
}

// Arm the single one-shot alarm for the next useful moment.
async function scheduleNextCheck() {
  try {
    const plan = await computeNextCheckPlan();
    // Not stored yet: leave any alarm alone, the install/startup step stores it and reschedules.
    if (plan.reason === 'unset') return { scheduled: false, reason: 'unset' };
    await chrome.alarms.clear(ALARM_NAME);

    if (!plan.when) {
      const prev = await chrome.storage.local.get({ nextAttendanceCheckReason: '' });
      if (prev.nextAttendanceCheckReason !== 'disabled') {
        await chrome.storage.local.set({ nextAttendanceCheckAt: 0, nextAttendanceCheckReason: 'disabled' });
        await appendBackgroundLog('Daemon:Schedule', '🛑 Daemon idle: Auto-attendance is disabled in preferences.');
      }
      return { scheduled: false, reason: plan.reason };
    }

    await chrome.alarms.create(ALARM_NAME, { when: plan.when });
    await chrome.storage.local.set({
      nextAttendanceCheckAt: plan.when,
      nextAttendanceCheckReason: plan.reason
    });

    const inMinutes = Math.max(0, Math.round((plan.when - Date.now()) / 60000));
    console.log(`[SPeCTRUM Pro] Next attendance check in ${inMinutes} min (${plan.reason}).`);
    await appendBackgroundLog('Daemon:Schedule', `⏰ Next attendance check in ${inMinutes} min (${plan.reason}) at ${new Date(plan.when).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    return { scheduled: true, when: plan.when, reason: plan.reason };
  } catch (err) {
    console.warn('[SPeCTRUM Pro] Failed to schedule attendance check:', err?.message || err);
    return { scheduled: false, reason: 'error' };
  }
}

// Count an attempt for every slot whose check-in window is open right now, so a
// session that never yields a submittable form cannot be retried forever.
async function bumpRetryState(nowMs = Date.now()) {
  try {
    const store = await chrome.storage.local.get({
      cachedAttendances: [],
      attendanceRetryState: {}
    });
    const state = store.attendanceRetryState || {};
    let changed = false;

    for (const key of Object.keys(state)) {
      if (!state[key] || nowMs - (state[key].last || 0) > 3 * 86400000) {
        delete state[key];
        changed = true;
      }
    }

    for (const ca of store.cachedAttendances || []) {
      if (!ca) continue;
      const courseId = String(ca.courseId || '');
      for (const sess of Array.isArray(ca.sessions) ? ca.sessions : []) {
        if (!sess || sess.isPresent || sess.statusType === 'present') continue;
        const range = parseSessionTimeRange(sess.time || sess.dateStr || '');
        const dayMs = startOfDayMs(sess.dateKey);
        if (!range || dayMs == null) continue;
        if (nowMs < dayMs + (range.startMin - 5) * 60000) continue;
        if (nowMs > dayMs + (range.endMin + 15) * 60000) continue;

        const slot = sessionSlotKey(courseId, sess, ca.id);
        const cur = state[slot] || { attempts: 0, last: 0 };
        state[slot] = { attempts: cur.attempts + 1, last: nowMs };
        changed = true;
      }
    }

    if (changed) await chrome.storage.local.set({ attendanceRetryState: state });
  } catch (err) {
    console.warn('[SPeCTRUM Pro] Failed to update retry state:', err?.message || err);
  }
}

// Setup or update the schedule based on user preferences.
// When force is false, keeps an existing valid future alarm to prevent starvation on transient worker wake-ups.
async function setupAlarm(force = false) {
  if (!force) {
    try {
      const existing = await chrome.alarms.get(ALARM_NAME);
      if (existing && existing.scheduledTime > Date.now()) {
        return { scheduled: true, when: existing.scheduledTime };
      }
    } catch (e) {}
  }
  return scheduleNextCheck();
}

// Ensure the alarm is armed on initial worker startup (non-forcing)
setupAlarm(false);

// ---------------------------------------------------------------------------
// SPeCTRUM session keep-alive
// ---------------------------------------------------------------------------
// SPeCTRUM (Moodle) signs a user out after 3 idle hours. While the
// "Stay signed in" preference is on and the privacy dialog has been accepted, a
// separate one-shot alarm fires every 20-30 minutes and calls core_session_touch with the sesskey (kept in
// chrome.storage.session). It never opens a tab and never follows a redirect:
// if the session is already gone we record it and slow down, we do not sign in.
// The outcome of the latest run goes to sessionKeepAliveLast, not to the shared
// attendance log.
const KEEPALIVE_ALARM = 'spectrum_session_keepalive';
const KEEPALIVE_ORIGIN = 'https://spectrum.um.edu.my';
const KEEPALIVE_MIN_MINUTES = 20;
const KEEPALIVE_SPREAD_MINUTES = 10;
const KEEPALIVE_SIGNED_OUT_MINUTES = 120;  // below the 3 h idle timeout, so a new sign-in is caught in time
const KEEPALIVE_FETCH_TIMEOUT_MS = 20000;
let keepAliveLegacyKeyDropped = false;

async function keepAliveIsEnabled() {
  try {
    const data = await chrome.storage.local.get({ sessionKeepAliveEnabled: true, privacyConsentAccepted: false });
    return data.sessionKeepAliveEnabled !== false && data.privacyConsentAccepted === true;
  } catch (e) {
    return false;  // never contact the site when consent can't be confirmed
  }
}

// Arm the next keep-alive alarm (or clear it, and forget the sesskey, when the
// preference is off). Without { force: true } an existing future alarm is left
// alone. { delayMinutes } fixes the delay; otherwise it is random 20-30 min.
async function keepAliveArm(opts) {
  const force = !!(opts && opts.force);
  const fixed = opts && typeof opts.delayMinutes === 'number' ? opts.delayMinutes : null;
  try {
    if (!keepAliveLegacyKeyDropped) {
      keepAliveLegacyKeyDropped = true;
      // Earlier builds kept the sesskey in local storage; it now lives in session storage only. The flag is in memory, so this runs once per worker start (a no-op remove after the first).
      await chrome.storage.local.remove('spectrumSesskey');
    }
    if (!(await keepAliveIsEnabled())) {
      await chrome.alarms.clear(KEEPALIVE_ALARM);
      await keepAliveClearSesskey();
      return;
    }
    if (!force) {
      const existing = await chrome.alarms.get(KEEPALIVE_ALARM);
      if (existing && existing.scheduledTime > Date.now()) return;
    }
    const delayMin = fixed !== null ? fixed : KEEPALIVE_MIN_MINUTES + Math.random() * KEEPALIVE_SPREAD_MINUTES;
    await chrome.alarms.create(KEEPALIVE_ALARM, { when: Date.now() + delayMin * 60000 });
  } catch (e) {
    console.warn('[SPeCTRUM Pro] Keep-alive arm failed:', e?.message || e);
  }
}

async function keepAliveGetSesskey() {
  const data = await chrome.storage.session.get({ spectrumSesskey: '' });
  return data.spectrumSesskey || '';
}

async function keepAliveClearSesskey() {
  await chrome.storage.session.remove('spectrumSesskey');
}

// Reads the sesskey from the lightest page that carries it. Returns null when
// the session is already signed out; throws on any other failure.
async function keepAliveFetchSesskey() {
  const res = await fetch(`${KEEPALIVE_ORIGIN}/user/preferences.php`, {
    credentials: 'include',
    redirect: 'manual',
    signal: AbortSignal.timeout(KEEPALIVE_FETCH_TIMEOUT_MS)
  });
  if (res.type === 'opaqueredirect' || (res.url && res.url.includes('/login/'))) return null;
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const html = await res.text();
  const m = /"sesskey":"([A-Za-z0-9]+)"/.exec(html);
  if (!m) throw new Error('no sesskey on page');
  await chrome.storage.session.set({ spectrumSesskey: m[1] });
  return m[1];
}

// POSTs core_session_touch. Returns 'ok', 'rejected' (Moodle replied error:true,
// so the sesskey is stale) or 'signed-out' (redirect). Throws on anything else.
async function keepAliveTouch(sesskey) {
  const url = `${KEEPALIVE_ORIGIN}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}&info=core_session_touch`;
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ index: 0, methodname: 'core_session_touch', args: {} }]),
    signal: AbortSignal.timeout(KEEPALIVE_FETCH_TIMEOUT_MS)
  });
  if (res.type === 'opaqueredirect') return 'signed-out';
  if (!res.ok) throw new Error('HTTP ' + res.status);
  let body;
  try {
    body = await res.json();
  } catch (e) {
    throw new Error('bad reply');
  }
  const first = Array.isArray(body) ? body[0] : null;
  if (first && first.error === false && first.data === true) return 'ok';
  if (first && first.error === true) return 'rejected';
  throw new Error('bad reply');
}

async function keepAliveRecord(result, details) {
  console.log(`[SPeCTRUM Pro Background] [KeepAlive] ${result}`, details || '');
  try {
    await chrome.storage.local.set({ sessionKeepAliveLast: { ts: Date.now(), result, details: details || '' } });
  } catch (e) {
    console.warn('[SPeCTRUM Pro] Keep-alive result write failed:', e?.message || e);
  }
}

async function keepAliveRun() {
  let result = null;
  let details = null;
  let delayMinutes = null;
  try {
    if (!(await keepAliveIsEnabled())) {
      await keepAliveArm({ force: true });  // clears the alarm and the sesskey
      return;
    }
    // Arm first: a worker killed mid-fetch still has a next alarm.
    await keepAliveArm({ force: true });
    result = 'failed';
    let sesskey = await keepAliveGetSesskey();
    let fresh = false;
    if (!sesskey) {
      sesskey = await keepAliveFetchSesskey();
      fresh = true;
    }
    if (!sesskey) {
      result = 'signed-out';
      return;
    }
    let touch = await keepAliveTouch(sesskey);
    if (touch === 'rejected' && !fresh) {
      // Stale sesskey (for example after a re-login): read a new one once and retry once.
      await keepAliveClearSesskey();
      sesskey = await keepAliveFetchSesskey();
      if (!sesskey) {
        result = 'signed-out';
        return;
      }
      touch = await keepAliveTouch(sesskey);
    }
    if (touch === 'ok') {
      result = 'alive';
    } else if (touch === 'signed-out') {
      await keepAliveClearSesskey();
      result = 'signed-out';
    } else {
      await keepAliveClearSesskey();
      details = 'touch rejected';
    }
  } catch (e) {
    result = 'failed';
    details = e?.message || String(e);
  } finally {
    if (result) await keepAliveRecord(result, details);
    if (result === 'signed-out') delayMinutes = KEEPALIVE_SIGNED_OUT_MINUTES;
    await keepAliveArm(delayMinutes === null ? { force: true } : { force: true, delayMinutes });
  }
}

// Arm on worker start: a missing or overdue alarm fires in 1 minute, a future one stays.
keepAliveArm({ delayMinutes: 1 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm || alarm.name !== KEEPALIVE_ALARM) return;
  await keepAliveRun();
});

// Flipping the switch in the popup, or accepting the privacy dialog, re-arms or
// clears the alarm right away.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.privacyConsentAccepted) keepAliveArm({ force: true, delayMinutes: 1 });
  else if (changes.sessionKeepAliveEnabled) keepAliveArm({ force: true });
});

// Alarm listener: run one check, then re-arm for the next deadline.
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === WORK_CHECK_ALARM) {
    try {
      await runWorkCheck();
    } catch (err) {
      console.warn('[SPeCTRUM Pro] Work check failed:', err?.message || err);
    } finally {
      await scheduleWorkCheck(true);
    }
    return;
  }
  if (alarm.name !== ALARM_NAME) return;
  console.log('[SPeCTRUM Pro] Deadline reached: running background attendance check...');
  try {
    await runBackgroundAttendanceCheck();
  } catch (err) {
    console.warn('[SPeCTRUM Pro] Scheduled check failed:', err?.message || err);
  } finally {
    await scheduleNextCheck();
  }
});

// Re-arm as soon as the cached session list (or the preference) changes, so a
// freshly synced timetable takes effect immediately instead of after the
// current sleep window.
let rescheduleTimer = null;
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.backgroundWorkCheckEnabled || changes.backgroundWorkCheckInterval || changes.workCheckCourses) {
    if (workCheckRescheduleTimer) clearTimeout(workCheckRescheduleTimer);
    workCheckRescheduleTimer = setTimeout(() => {
      workCheckRescheduleTimer = null;
      scheduleWorkCheck(true);
    }, 1000);
  }
  if (changes.cachedAssignments) workCheckClearPendingFlag(changes.cachedAssignments.newValue);
  if (!changes.cachedAttendances && !changes.autoAttendanceEnabled && !changes.autoAttendanceInterval) return;
  if (rescheduleTimer) clearTimeout(rescheduleTimer);
  rescheduleTimer = setTimeout(() => {
    rescheduleTimer = null;
    scheduleNextCheck();
  }, 2000);
});

// ---------------------------------------------------------------------------
// Background work check
// ---------------------------------------------------------------------------
// Every few hours the worker opens an offscreen document (service workers have no DOMParser),
// asks it to read each course's assignments and quizzes, and notifies for anything new. It only
// ever writes workCheckState; the popup's cache keys (cachedAssignments, ...) stay the popup's.
let workCheckRescheduleTimer = null;
let workCheckPatchChain = Promise.resolve();

// Read-modify-write of workCheckState, one at a time, so two writers never drop each other's fields.
// patch is an object, or a function (currentState) => patchObject | null that runs inside the queue
// (null = no write), for read-compare-write steps that must not race another writer.
function workCheckPatchState(patch) {
  const run = workCheckPatchChain.then(async () => {
    const data = await chrome.storage.local.get({ workCheckState: {} });
    const cur = data.workCheckState && typeof data.workCheckState === 'object' ? data.workCheckState : {};
    const change = typeof patch === 'function' ? patch(cur) : patch;
    if (!change) return cur;
    const next = Object.assign({}, cur, change);
    await chrome.storage.local.set({ workCheckState: next });
    return next;
  });
  workCheckPatchChain = run.catch(() => {});
  return run;
}

// Same quiet-hours rule as computeNextCheckPlan: 23:00-07:30 pushes the run to 07:45.
function workCheckShiftOutOfQuietHours(when, nowMs) {
  const d = new Date(when);
  const h = d.getHours();
  const m = d.getMinutes();
  if (h >= 23 || h < 7 || (h === 7 && m < 30)) {
    const morning = new Date(when);
    if (h >= 23) morning.setDate(morning.getDate() + 1);
    morning.setHours(7, 45, 0, 0);
    if (morning.getTime() > nowMs) return morning.getTime();
  }
  return when;
}

function workCheckIntervalMinutes(value) {
  const n = Number(value);
  return WORK_CHECK_INTERVALS.includes(n) ? n : WORK_CHECK_DEFAULT_MINUTES;
}

// Pure next-run computation, kept apart from storage so it can be checked on its own.
function workCheckNextRunAt(lastAttemptAt, intervalMin, nowMs) {
  const intervalMs = intervalMin * 60000;
  const base = Math.min(Number(lastAttemptAt) || (nowMs - intervalMs + 2 * 60000), nowMs);
  const when = Math.max(base + intervalMs, nowMs + MIN_SLEEP_SECONDS * 1000);
  return workCheckShiftOutOfQuietHours(when, nowMs);
}

// Arm (or clear) the one-shot work-check alarm. force=false keeps an existing future alarm.
async function scheduleWorkCheck(force = true) {
  try {
    const store = await chrome.storage.local.get({
      backgroundWorkCheckEnabled: true,
      backgroundWorkCheckInterval: WORK_CHECK_DEFAULT_MINUTES,
      workCheckCourses: [],
      workCheckState: {}
    });
    const state = store.workCheckState && typeof store.workCheckState === 'object' ? store.workCheckState : {};
    const now = Date.now();
    const enabled = store.backgroundWorkCheckEnabled !== false;
    const hasCourses = Array.isArray(store.workCheckCourses) && store.workCheckCourses.length > 0;

    if (!enabled || (state.lastResult === 'no-courses' && !hasCourses)) {
      await chrome.alarms.clear(WORK_CHECK_ALARM);
      if (state.nextRunAt) await workCheckPatchState({ nextRunAt: 0 });
      return { scheduled: false };
    }

    if (!force) {
      const existing = await chrome.alarms.get(WORK_CHECK_ALARM);
      if (existing && existing.scheduledTime > now) return { scheduled: true, when: existing.scheduledTime };
    }

    const intervalMin = workCheckIntervalMinutes(store.backgroundWorkCheckInterval);
    // The last attempt found no courses and some have appeared since: check soon, not a full interval later.
    const last = state.lastResult === 'no-courses' ? 0 : state.lastAttemptAt;
    const when = workCheckNextRunAt(last, intervalMin, now);
    await chrome.alarms.create(WORK_CHECK_ALARM, { when });
    await workCheckPatchState({ nextRunAt: when });
    return { scheduled: true, when };
  } catch (err) {
    console.warn('[SPeCTRUM Pro] Failed to schedule work check:', err?.message || err);
    return { scheduled: false };
  }
}

// Decides whether the "popup has not seen these yet" flag can drop. cachedIds is the id list of
// the popup's new cachedAssignments (null when only the age rule applies). Returns a patch or null.
// The flag drops when every pending id is in the popup's cache, or after 7 days (an id the popup
// sanitizes away must not keep it set forever).
function workCheckPendingPatch(st, cachedIds, nowMs) {
  if (!st || !st.pendingPopupSync) return null;
  const pending = Array.isArray(st.pendingIds) ? st.pendingIds : [];
  const tooOld = nowMs - Number(st.pendingSince || 0) > 7 * 86400000;
  const seen = cachedIds !== null && pending.every((id) => cachedIds.has(id));
  return tooOld || seen ? { pendingPopupSync: false, pendingIds: [] } : null;
}

// The popup saved a new cachedAssignments: if it now holds everything the work check found, the popup has it.
async function workCheckClearPendingFlag(newAssignments) {
  try {
    const ids = new Set((Array.isArray(newAssignments) ? newAssignments : []).map((a) => a && a.id).filter(Boolean));
    await workCheckPatchState((cur) => workCheckPendingPatch(cur, ids, Date.now()));
  } catch (e) {}
}

// Only a course's own trusted OCC counts (mirrors OccTrust.occFor): a guessed OCC hides nothing.
function workCheckTrustedOccs(courses, courseOccs, courseOccGuessed) {
  const out = {};
  const occs = courseOccs && typeof courseOccs === 'object' ? courseOccs : {};
  const guessed = courseOccGuessed && typeof courseOccGuessed === 'object' ? courseOccGuessed : {};
  for (const c of courses) {
    const id = String(c.id);
    const raw = occs[id];
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    if (guessed[id] !== undefined && String(guessed[id]).trim() === String(raw).trim()) continue;
    const digits = (String(raw).match(/\d+/) || [])[0];
    if (digits) out[id] = digits;
  }
  return out;
}

function workCheckIsNewCandidate(item) {
  if (!item || item.isSubmitted || item.stale || item.otherOcc) return false;
  const url = String(item.url || '');
  if (!(url.includes('/mod/assign/') || url.includes('/mod/quiz/'))) return false;
  if (url.includes('/mod/url/') || url.includes('/mod/page/')) return false;
  return !WORK_CHECK_NON_ASSESSMENT.test(String(item.title || ''));
}

// Opens the offscreen page, asks it to fetch, and always closes it again.
async function workCheckFetchViaOffscreen(courses, trustedOccs) {
  const opts = {
    url: 'backend/work-check/work-check.html',
    reasons: ['DOM_PARSER'],
    justification: 'Read SPeCTRUM pages to find new assignments and quizzes'
  };
  try {
    await chrome.offscreen.createDocument(opts);
  } catch (e) {
    // A document left over from a killed worker: close it and start clean.
    try { await chrome.offscreen.closeDocument(); } catch (e2) {}
    await chrome.offscreen.createDocument(opts);
  }
  let timer;
  try {
    const send = () => chrome.runtime.sendMessage({
      target: 'work-check', type: 'WORK_CHECK_RUN', courses, trustedOccs, budgetMs: 150000
    }).catch(() => undefined);
    const attempt = (async () => {
      let reply = await send();
      if (reply === undefined) {
        await new Promise((r) => setTimeout(r, 500));
        reply = await send();
      }
      return reply;
    })();
    attempt.catch(() => {});
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('work check timed out')), WORK_CHECK_TIMEOUT_MS);
    });
    return await Promise.race([attempt, timeout]);
  } finally {
    clearTimeout(timer);
    try { await chrome.offscreen.closeDocument(); } catch (e) {}
  }
}

async function runWorkCheck() {
  if (workCheckRunning) return;
  workCheckRunning = true;
  const now = Date.now();
  let result = 'error';
  let detail = {};
  try {
    await workCheckPatchState({ lastAttemptAt: now });
    // Arm the next run now: if the worker is killed mid-run there is still an alarm.
    await scheduleWorkCheck(true);
    await workCheckPatchState((cur) => workCheckPendingPatch(cur, null, now));
    const store = await chrome.storage.local.get(WORK_CHECK_DEFAULTS);
    if (store.backgroundWorkCheckEnabled === false) {
      result = 'disabled';
      return;
    }
    const state = store.workCheckState && typeof store.workCheckState === 'object' ? store.workCheckState : {};

    if (Number(store.lastActivitiesSyncAt) > now - WORK_CHECK_RECENT_SYNC_MS) {
      result = 'skipped-recent';
      await workCheckPatchState({ lastResult: result });
      return;
    }
    const courses = (Array.isArray(store.workCheckCourses) ? store.workCheckCourses : [])
      .filter((c) => c && c.id !== undefined && c.id !== null && String(c.id) !== '')
      .map((c) => ({ id: c.id, code: c.code || '', name: c.name || '' }));
    if (courses.length === 0) {
      result = 'no-courses';
      await workCheckPatchState({ lastResult: result });
      return;
    }

    const trustedOccs = workCheckTrustedOccs(courses, store.courseOccs, store.courseOccGuessed);
    let reply;
    try {
      reply = await workCheckFetchViaOffscreen(courses, trustedOccs);
    } catch (err) {
      detail = { error: err?.message || String(err) };
      reply = null;
    }

    if (!reply || reply.ok !== true) {
      result = reply && reply.reason === 'logged-out' ? 'logged-out' : 'error';
      if (reply && reply.message) detail = { error: reply.message };
      await workCheckPatchState({ lastResult: result });
      return;
    }

    const failed = new Set((Array.isArray(reply.failedCourses) ? reply.failedCourses : []).map(String));
    const okCourses = courses.filter((c) => !failed.has(String(c.id)));
    if (okCourses.length === 0) {
      result = 'error';
      detail = { failed: failed.size };
      await workCheckPatchState({ lastResult: result });
      return;
    }

    const byCourse = new Map();
    for (const it of Array.isArray(reply.items) ? reply.items : []) {
      if (!it || it.id === undefined || it.id === null) continue;
      const key = String(it.courseId);
      if (!byCourse.has(key)) byCourse.set(key, []);
      byCourse.get(key).push(it);
    }
    const known = new Set(Array.isArray(state.knownIds) ? state.knownIds : []);
    const seeded = new Set((Array.isArray(state.seededCourseIds) ? state.seededCourseIds : []).map(String));
    const cachedIds = new Set((Array.isArray(store.cachedAssignments) ? store.cachedAssignments : [])
      .map((a) => a && a.id).filter(Boolean));

    const found = [];
    for (const course of okCourses) {
      const cid = String(course.id);
      const list = byCourse.get(cid) || [];
      if (!seeded.has(cid)) {
        for (const it of list) { known.delete(it.id); known.add(it.id); }   // first look: remember, never notify
        seeded.add(cid);
        continue;
      }
      for (const it of list) {
        if (!known.has(it.id) && !cachedIds.has(it.id) && workCheckIsNewCandidate(it)) found.push(it);
        known.delete(it.id);   // re-add so the cap drops the least recently seen
        known.add(it.id);
      }
    }

    const slim = found.map((it) => ({
      id: it.id, title: it.title, courseCode: it.courseCode, dueDateStr: it.dueDateStr, url: it.url
    }));
    const patch = {
      lastSuccessAt: now,
      lastResult: 'ok',
      knownIds: [...known].slice(-WORK_CHECK_KNOWN_CAP),
      seededCourseIds: [...seeded],
      newItems: slim.concat(Array.isArray(state.newItems) ? state.newItems : []).slice(0, WORK_CHECK_NEW_CAP)
    };
    if (found.length > 0) {
      patch.pendingPopupSync = true;
      const newIds = found.map((it) => it.id);
      if (state.pendingPopupSync === true) {
        const oldIds = Array.isArray(state.pendingIds) ? state.pendingIds : [];
        patch.pendingSince = state.pendingSince || now;
        patch.pendingIds = [...new Set(newIds.concat(oldIds))].slice(0, 50);
      } else {
        patch.pendingSince = now;
        patch.pendingIds = newIds.slice(0, 50);
      }
    }
    await workCheckPatchState(patch);
    result = 'ok';
    detail = { courses: okCourses.length, failed: failed.size, fetched: (reply.items || []).length, new: found.length };

    if (found.length > 0 && found.length <= 3) {
      for (const it of found) {
        const hasDue = it.dueDateStr && !/^no deadline$/i.test(String(it.dueDateStr).trim());
        const title = String(it.title || '').trim() || 'New item';
        showDesktopNotification(
          'workcheck_' + it.id,
          'New in ' + (it.courseCode || it.courseName || 'a course'),
          title + ' · ' + (hasDue ? 'due ' + it.dueDateStr : 'no due date')
        );
      }
    } else if (found.length > 3) {
      const codes = [...new Set(found.map((it) => it.courseCode || it.courseName).filter(Boolean))];
      showDesktopNotification('workcheck_summary_' + now, found.length + ' new assignments and quizzes', codes.join(', '));
    }
  } finally {
    workCheckRunning = false;
    await appendBackgroundLog('WorkCheck', 'Background check finished: ' + result, detail);
  }
}

// Ensure the work-check alarm is armed on worker start (non-forcing).
scheduleWorkCheck(false);

// Keyboard shortcuts command listener
if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-floating-panel') {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id && tab.url && !/^(chrome|edge|devtools|about):/i.test(tab.url)) {
          chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_FLOATING_PANEL' }, async (res) => {
            if (chrome.runtime.lastError || !res) {
              try {
                await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['frontend/content/content.css'] });
                await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['frontend/content/content.js'] });
                setTimeout(() => {
                  chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_FLOATING_PANEL' });
                }, 80);
              } catch (e) {}
            }
          });
        }
      } catch (e) {
        console.warn('[SPeCTRUM Pro Background] Command toggle error:', e);
      }
    }
  });
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'LOG_EVENT') {
    appendBackgroundLog(message.category || 'General', message.message || '', message.details || null)
      .then(() => sendResponse({ success: true }));
    return true;
  }
  if (message.type === 'UPDATE_ALARM_SETTINGS') {
    setupAlarm(true).then(() => sendResponse({ success: true }));
    return true;
  }
  if (message.type === 'TIMEEDIT_RECONNECT') {
    timeeditReconnectStart().then((r) => sendResponse(r)).catch(() => sendResponse({ started: false }));
    return true;
  }
  if (message.type === 'WORK_CHECK_PROGRESS') return false;   // keep-alive ping from the offscreen page
  if (message.type === 'UPDATE_WORK_CHECK') {
    scheduleWorkCheck(true).then(() => sendResponse({ success: true }));
    return true;
  }
  if (message.type === 'CHECK_ATTENDANCE_NOW') {
    runBackgroundAttendanceCheck({ manual: true })
      .then(async (results) => {
        await scheduleNextCheck();
        sendResponse({ success: true, results });
      })
      .catch((err) => sendResponse({ success: false, error: err?.message || String(err) }));
    return true;
  }
  if (message.type === 'SUBMIT_ATTENDANCE_FORM') {
    handleFormAttendanceSubmit(message.formAction, message.fields, message.takeUrl)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ success: false, error: err?.message || String(err) }));
    return true;
  }
  if (message.type === 'FETCH_FILE_PREVIEW') {
    handleFetchFilePreview(message.url)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ success: false, error: err?.message || String(err) }));
    return true;
  }
});

// Fetch file content for mini-preview
async function handleFetchFilePreview(fileUrl, retryCount = 0) {
  try {
    let targetUrl = fileUrl;
    if (targetUrl && targetUrl.includes('/mod/resource/view.php') && !targetUrl.includes('redirect=1')) {
      targetUrl += (targetUrl.includes('?') ? '&' : '?') + 'redirect=1';
    }

    const res = await fetch(targetUrl, {
      credentials: 'include',
      redirect: 'follow'
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const arrayBuffer = await res.arrayBuffer();

    // If HTML was returned, check for Microsoft SSO OIDC auto-submit form or Moodle wrapper
    if (contentType.includes('text/html') && retryCount < 2) {
      const textSnippet = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer.slice(0, 32000)));

      // Check for Microsoft SSO / OIDC form
      if (textSnippet.includes('auth/oidc') && textSnippet.includes('name="code"')) {
        const actionMatch = textSnippet.match(/action="([^"]+)"/i);
        const formAction = actionMatch ? actionMatch[1] : 'https://spectrum.um.edu.my/auth/oidc/';
        const inputRegex = /<input[^>]+name="([^"]+)"[^>]+value="([^"]*)"/gi;
        const formData = new URLSearchParams();
        let m;
        while ((m = inputRegex.exec(textSnippet)) !== null) {
          formData.append(m[1], m[2]);
        }
        try {
          console.log('[SPeCTRUM Pro Background] Auto-submitting OIDC form in background worker...');
          await fetch(formAction, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData.toString(),
            credentials: 'include',
            redirect: 'follow'
          });
          // Re-fetch original URL now that session is renewed
          return handleFetchFilePreview(fileUrl, retryCount + 1);
        } catch (oidcErr) {
          console.warn('[SPeCTRUM Pro Background] OIDC auto-submit error:', oidcErr);
        }
      }

      // Check for Moodle resource link to pluginfile.php (Specifically matching /mod_resource/content/ or resource containers, NEVER course summary / CIF)
      let resourceFileUrl = null;
      const modResMatch = textSnippet.match(/(?:href|data|src)="([^"]*\/pluginfile\.php\/[^"]*\/mod_resource\/content\/[^"]*)"/i) ||
                          textSnippet.match(/class="resourceworkaround"[^>]*>[\s\S]*?href="([^"]+)"/i) ||
                          textSnippet.match(/class="resourcecontent"[^>]*>[\s\S]*?(?:data|src|href)="([^"]+)"/i) ||
                          textSnippet.match(/(?:href|data|src)="([^"]*\/pluginfile\.php\/[^"]*\/mod_folder\/content\/[^"]*)"/i);
      if (modResMatch && modResMatch[1]) {
        const candidate = modResMatch[1].replace(/&amp;/g, '&');
        const lower = candidate.toLowerCase();
        if (!lower.includes('/course/section/') && !lower.includes('proforma') && !lower.includes('cif')) {
          resourceFileUrl = candidate;
        }
      }

      if (resourceFileUrl && resourceFileUrl !== fileUrl && resourceFileUrl !== targetUrl) {
        let nextUrl = resourceFileUrl;
        if (nextUrl.startsWith('/')) nextUrl = `https://spectrum.um.edu.my${nextUrl}`;
        return handleFetchFilePreview(nextUrl, retryCount + 1);
      }
    }
    
    // Safe threshold for client-side inline preview payload (8MB).
    // Files exceeding 8MB must not be piped through IPC/base64 or parsed in-memory by JS viewers
    // to prevent memory exhaustion, IPC size limit violations, and service worker/tab crashes.
    const maxPreviewBytes = 8 * 1024 * 1024;
    if (arrayBuffer.byteLength > maxPreviewBytes) {
      const mb = (arrayBuffer.byteLength / 1048576).toFixed(2);
      await appendBackgroundLog('Preview:Oversized', `📦 File exceeds 8MB preview limit (${mb} MB). Inline preview blocked; direct download prompt served.`, targetUrl);
      return {
        success: false,
        isOversized: true,
        mimeType: contentType,
        sizeBytes: arrayBuffer.byteLength,
        message: 'File is too large for inline preview (> 8MB).'
      };
    }

    let binary = '';
    const bytes = new Uint8Array(arrayBuffer);
    const chunkSz = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSz) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSz));
    }
    const base64 = btoa(binary);

    return {
      success: true,
      mimeType: contentType,
      dataBase64: base64,
      totalBytes: arrayBuffer.byteLength
    };
  } catch (err) {
    return { success: false, error: err.message || String(err) };
  }
}

// Robust Background Attendance Form Submitter (Bypasses popup CORS redirect constraints)
async function handleFormAttendanceSubmit(formAction, fields, takeUrl) {
  try {
    const postUrl = formAction || takeUrl;
    console.log('[SPeCTRUM Pro Background] ▶ Submitting attendance form to:', String(postUrl).split('?')[0]);

    const formData = new URLSearchParams();
    for (const key of Object.keys(fields || {})) {
      formData.append(key, fields[key]);
    }

    const res = await fetch(postUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: formData.toString(),
      credentials: 'include',
      redirect: 'follow'
    });

    const resText = await res.text();
    const finalUrl = res.url || '';
    console.log('[SPeCTRUM Pro Background] POST Response HTTP:', res.status, 'Final URL:', finalUrl.split('?')[0]);

    const isSuccess = (finalUrl.includes('/mod/attendance/view.php') ||
                      /status:\s*(?:present|hadir)|attendance has been recorded|kehadiran anda telah direkodkan|sudah direkod|attendance has been taken/i.test(resText) ||
                      resText.includes('Your attendance in this session has been recorded')) &&
                      !finalUrl.includes('/login/');

    console.log('[SPeCTRUM Pro Background] isSuccess check:', isSuccess, 'res.ok:', res.ok);

    if (isSuccess) {
      const sessidMatch = (takeUrl || '').match(/sessid=(\d+)/);
      const sessid = sessidMatch ? sessidMatch[1] : '';
      const todayStr = new Date().toISOString().slice(0, 10);
      const stored = await chrome.storage.local.get({ lastAttendanceSubmissions: {} });
      const rec = stored.lastAttendanceSubmissions || {};
      if (sessid) rec[sessid] = todayStr;
      await chrome.storage.local.set({ lastAttendanceSubmissions: rec });
      console.log('[SPeCTRUM Pro Background] ✅ Attendance recorded in storage for session:', sessid);
      await appendBackgroundLog('Attendance:ManualSubmit', `✅ Verified attendance recorded on SPeCTRUM for session ${sessid}`);

      return { success: true };
    }

    const errorMatch = resText.match(/class=["'][^"']*alert-danger[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
                       resText.match(/class=["'][^"']*error[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const errorMsg = errorMatch ? errorMatch[1].replace(/<[^>]+>/g, '').trim() : 'Submission rejected by SPeCTRUM. Please check if password is correct.';
    await appendBackgroundLog('Attendance:ManualSubmit', `⚠️ SPeCTRUM submission unconfirmed: ${errorMsg}`);

    return { success: false, error: errorMsg };
  } catch (err) {
    console.error('[SPeCTRUM Pro Background] Submit error:', err);
    await appendBackgroundLog('Attendance:ManualSubmit', `❌ Submit error: ${err?.message || err}`);
    return { success: false, error: err?.message || String(err) };
  }
}

// Notification click handler
chrome.notifications.onClicked.addListener((notificationId) => {
  if (notificationId.startsWith('attendance_')) {
    chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&tab=tab-activities&sub=attendance') });
  } else if (notificationId.startsWith('workcheck_')) {
    chrome.tabs.create({ url: chrome.runtime.getURL('popup/popup.html?mode=full&view=due') });
  }
});

// Time range parsing and active window verification for background daemon
function parseSessionTimeRange(str) {
  if (!str) return null;
  let s = String(str).trim();

  // Strip day names, date ranges, and 4-digit years (e.g. "Wednesday, 10 - 12 May 2026")
  // so date ranges never collide with time ranges.
  s = s.replace(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/gi, ' ');
  s = s.replace(/\b\d{1,2}\s*(?:-|–|—|to)\s*\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{2,4})?/gi, ' ');
  s = s.replace(/\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{2,4})?/gi, ' ');
  s = s.replace(/\b\d{4}\b/g, ' ');

  const rangeMatch = s.match(/(?:^|[^\d])(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(?:-|–|—|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i);
  if (rangeMatch) {
    let sh = parseInt(rangeMatch[1], 10);
    let sm = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : 0;
    let sMer = rangeMatch[3] ? rangeMatch[3].toLowerCase() : null;
    let eh = parseInt(rangeMatch[4], 10);
    let em = rangeMatch[5] ? parseInt(rangeMatch[5], 10) : 0;
    let eMer = rangeMatch[6] ? rangeMatch[6].toLowerCase() : null;

    if (!sMer && eMer) {
      if (eMer === 'pm') {
        if (sh < 12 && eh <= 12) {
          if (sh < 8 || sh <= eh - 5) sMer = 'am';
          else sMer = 'pm';
        }
      } else if (eMer === 'am') {
        sMer = 'am';
      }
    }

    if (sMer === 'pm' && sh < 12) sh += 12;
    if (sMer === 'am' && sh === 12) sh = 0;
    if (eMer === 'pm' && eh < 12) eh += 12;
    if (eMer === 'am' && eh === 12) eh = 0;

    if (!sMer && !eMer) {
      if (sh >= 1 && sh <= 6) sh += 12;
      if (eh >= 1 && eh <= 6) eh += 12;
    }
    if (sh < 7) sh += 12;
    if (eh < 7) eh += 12;

    return {
      startMin: sh * 60 + sm,
      endMin: eh * 60 + em
    };
  }

  const singleMatch = s.match(/(?:^|[^\d])(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i);
  if (singleMatch) {
    let h = parseInt(singleMatch[1], 10);
    let m = singleMatch[2] ? parseInt(singleMatch[2], 10) : 0;
    let mer = singleMatch[3] ? singleMatch[3].toLowerCase() : null;
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    if (!mer && h >= 1 && h <= 6) h += 12;
    if (h < 7) h += 12;
    const startMin = h * 60 + m;
    return {
      startMin,
      endMin: startMin + 120
    };
  }
  return null;
}

function isSessionWindowActive(timeStr, currentMinutes = null) {
  if (!timeStr) return true;
  if (currentMinutes == null) {
    const d = new Date();
    currentMinutes = d.getHours() * 60 + d.getMinutes();
  }
  const parsed = parseSessionTimeRange(timeStr);
  if (!parsed) return true;
  const earliestCheckIn = parsed.startMin - 5;
  const latestCheckIn = parsed.endMin + 15;
  return currentMinutes >= earliestCheckIn && currentMinutes <= latestCheckIn;
}

// Helper: Synchronize submission state into cachedAttendances & lastAttendanceSubmissions
async function recordAttendanceSuccess(courseId, session, todayStr, courseName = '') {
  try {
    const store = await chrome.storage.local.get({ cachedAttendances: [], lastAttendanceSubmissions: {} });
    const allAtts = store.cachedAttendances || [];
    const submissions = store.lastAttendanceSubmissions || {};
    const sessionKey = `${courseId}_${session.sessid || session.takeUrl}`;
    submissions[sessionKey] = todayStr;
    submissions[`course_${courseId}`] = todayStr;

    const targets = allAtts.filter(a => String(a.courseId) === String(courseId) || (session.takeUrl && a.attUrl && session.takeUrl.includes(a.attUrl)));
    targets.forEach(target => {
      target.lastRecordedStatus = 'Present';
      target.activeSession = null;
      if (Array.isArray(target.sessions)) {
        target.sessions.forEach(s => {
          const sKey = s.dateKey || (s.date ? new Date(s.date).toISOString().slice(0, 10) : '');
          if (sKey === todayStr || (session.sessid && String(s.sessid) === String(session.sessid))) {
            s.isPresent = true;
            s.statusType = 'present';
            s.statusLabel = '✔ Present';
            s.isFuture = false;
          }
        });
      }
      if (target.nextSession) {
        const nsKey = target.nextSession.dateKey || (target.nextSession.date ? new Date(target.nextSession.date).toISOString().slice(0, 10) : '');
        if (nsKey === todayStr) {
          target.nextSession.isPresent = true;
          target.nextSession.statusType = 'present';
          target.nextSession.statusLabel = '✔ Present';
          target.nextSession.isFuture = false;
        }
      }
    });

    await chrome.storage.local.set({
      lastAttendanceSubmissions: submissions,
      cachedAttendances: allAtts
    });

    showDesktopNotification(
      `attendance_success_${sessionKey}`,
      `✅ Attendance Recorded (Present)!`,
      `Successfully marked attendance for ${courseName || 'your course'}!`
    );

    try { chrome.runtime.sendMessage({ type: 'DATA_UPDATED' }); } catch (e) {}
  } catch (err) {
    console.warn('[SPeCTRUM Pro] Failed to record attendance success in cache:', err);
  }
}

// Run background attendance check across enrolled courses
async function runBackgroundAttendanceCheck(opts) {
  try {
    const stored = await chrome.storage.local.get({
      cachedCoursesData: [],
      cachedAttendances: [],
      courseOccs: {},
      autoAttendanceEnabled: false,
      lastAttendanceSubmissions: {},
      hiddenAttendanceIds: []
    });

    if (stored.autoAttendanceEnabled !== true && !opts?.manual) return { skipped: true, reason: 'Disabled' };

    await chrome.storage.local.set({ lastAttendanceCheckTime: Date.now() });

    const courses = stored.cachedCoursesData || [];
    if (courses.length === 0) {
      await appendBackgroundLog('Background:Daemon', 'Auto-attendance check skipped: No cached courses found.');
      return { skipped: true, reason: 'No cached courses' };
    }

    // Verify session by pinging SPeCTRUM (use redirect: 'manual' to prevent browser following SSO to Microsoft and throwing CORS error)
    let pingRes;
    try {
      pingRes = await fetch('https://spectrum.um.edu.my/my/courses.php', { credentials: 'include', redirect: 'manual' });
    } catch (pingErr) {
      console.log('[SPeCTRUM Pro] User not logged in or network unreachable. Skipping background check.', pingErr?.message || pingErr);
      await appendBackgroundLog('Background:Daemon', '⚠️ Skipped: SPeCTRUM session expired or network unreachable.');
      return { skipped: true, reason: 'Not logged in or offline' };
    }
    if (pingRes.type === 'opaqueredirect' || !pingRes.ok || (pingRes.url && pingRes.url.includes('/login/'))) {
      console.log('[SPeCTRUM Pro] User not currently logged in to SPeCTRUM. Skipping background check.');
      await appendBackgroundLog('Background:Daemon', '⚠️ Skipped: SPeCTRUM session expired or user not logged in.');
      return { skipped: true, reason: 'Not logged in' };
    }

    const recordedSubmissions = stored.lastAttendanceSubmissions || {};
    const hiddenAttendanceIds = stored.hiddenAttendanceIds || [];
    let newlySubmitted = 0;
    let requiredPins = 0;

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // Fast-path: Check cachedAttendances for any already recognized active sessions
    const cachedAtts = stored.cachedAttendances || [];
    for (const ca of cachedAtts) {
      if (ca && ca.activeSession && ca.activeSession.takeUrl) {
        const cSess = ca.activeSession;
        const cCourseId = String(ca.courseId || '');
        const cSessionKey = `${cCourseId}_${cSess.sessid || cSess.takeUrl}`;
        if (recordedSubmissions[cSessionKey] === todayStr || recordedSubmissions[`course_${cCourseId}`] === todayStr) continue;

        // Verify session start time has actually arrived!
        const sessTime = cSess.time || '';
        const matchingSess = Array.isArray(ca.sessions) ? ca.sessions.find(s => s.isToday || (s.dateKey === todayStr)) : null;
        const timeToCheck = sessTime || matchingSess?.time || matchingSess?.dateStr || '';
        if (timeToCheck && !isSessionWindowActive(timeToCheck, currentMinutes)) {
          continue; // Session hasn't started yet!
        }

        // Must have either valid presentStatusId or requiresPassword
        if (!cSess.presentStatusId && !cSess.requiresPassword) continue;

        if (cSess.requiresPassword) {
          requiredPins++;
          showDesktopNotification(
            `attendance_pin_${cSessionKey}`,
            `🔔 Attendance Open: ${ca.courseCode || ca.courseName || 'Class'}`,
            `Attendance is currently active for ${ca.courseName || 'your course'}. A password/PIN is required — click here to enter PIN!`
          );
        } else {
          const success = await submitAttendance(cSess.takeUrl, cSess.presentStatusId, cSess.sesskey, '', ca.courseName || ca.courseCode);
          if (success) {
            newlySubmitted++;
            await recordAttendanceSuccess(cCourseId, cSess, todayStr, ca.courseName || ca.courseCode);
          }
        }
      }
    }

    // Smart Proximity Prioritization: Sort courses so classes closest to current time are scanned first!

    const attByCourseId = new Map();
    cachedAtts.forEach(ca => {
      if (ca && ca.courseId) {
        const cid = String(ca.courseId);
        if (!attByCourseId.has(cid)) attByCourseId.set(cid, []);
        attByCourseId.get(cid).push(ca);
      }
    });

    function getCourseProximityScore(courseId) {
      const cid = String(courseId);
      const courseAttList = attByCourseId.get(cid) || [];
      if (courseAttList.length === 0) return 5000; // Unscanned course, check after priority

      // If active session exists, top priority (Score: 0)
      for (const ca of courseAttList) {
        if (ca.activeSession && ca.activeSession.takeUrl) {
          const sKey = `${cid}_${ca.activeSession.sessid || ca.activeSession.takeUrl}`;
          if (recordedSubmissions[sKey] !== todayStr) return 0;
        }
      }

      const allSessions = [];
      courseAttList.forEach(ca => {
        if (Array.isArray(ca.sessions)) allSessions.push(...ca.sessions);
      });

      const todaySessions = allSessions.filter(s => {
        const sKey = s.dateKey || (s.date ? new Date(s.date).toISOString().slice(0, 10) : '');
        return sKey === todayStr || s.isToday;
      });

      if (todaySessions.length === 0) return 9000; // No class today

      const unsubmitted = todaySessions.filter(s => {
        if (s.isPresent) return false;
        const sKey = `${cid}_${s.sessid || s.takeUrl || s.dateKey || ''}`;
        return recordedSubmissions[sKey] !== todayStr;
      });

      if (unsubmitted.length === 0) return 8000; // All today's sessions attended

      // Calculate minutes difference from class start time
      let minDiff = 4000;
      for (const s of unsubmitted) {
        const rawTime = s.dateStr || s.time || '';
        const match = rawTime.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*(?:[-–—~]|to)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i) ||
                      rawTime.match(/(\d{1,2}):(\d{2})\s*(?:[-–—~]|to)\s*(\d{1,2}):(\d{2})/);
        if (match) {
          let startH = parseInt(match[1], 10);
          let startM = parseInt(match[2] || '0', 10);
          let startAmpm = (match[3] || '').toUpperCase();
          let endH = parseInt(match[4], 10);
          let endM = parseInt(match[5] || '0', 10);
          let endAmpm = (match[6] || '').toUpperCase();

          if (!startAmpm && endAmpm) {
            startAmpm = (startH <= endH) ? endAmpm : (endAmpm === 'PM' ? 'AM' : 'PM');
          }
          if (startAmpm === 'PM' && startH < 12) startH += 12;
          if (startAmpm === 'AM' && startH === 12) startH = 0;
          if (endAmpm === 'PM' && endH < 12) endH += 12;
          if (endAmpm === 'AM' && endH === 12) endH = 0;

          const startMin = startH * 60 + startM;
          const endMin = endH * 60 + endM;

          // Inside class session or within 20m before start: Top priority
          if (currentMinutes >= startMin - 20 && currentMinutes <= endMin + 15) {
            minDiff = Math.min(minDiff, Math.abs(currentMinutes - startMin));
          } else if (currentMinutes < startMin) {
            minDiff = Math.min(minDiff, (startMin - currentMinutes) + 100);
          } else {
            minDiff = Math.min(minDiff, (currentMinutes - endMin) + 600);
          }
        } else {
          minDiff = Math.min(minDiff, 1500);
        }
      }
      return minDiff;
    }

    // Sort: Classes closest to now appear first
    const prioritizedCourses = [...courses].sort((a, b) => getCourseProximityScore(a.id) - getCourseProximityScore(b.id));

    for (const course of prioritizedCourses) {
      if (!course.id) continue;
      const courseId = String(course.id);
      const userOcc = stored.courseOccs[courseId] || '';

      // Skip courses that have already been marked present today or have no class
      const score = getCourseProximityScore(courseId);
      if (score >= 8000) continue;

      try {
        const courseAttList = attByCourseId.get(courseId) || [];

        // Check today's sessions for this course: if none are currently active, skip probing
        const allCourseSessions = [];
        courseAttList.forEach(ca => {
          if (Array.isArray(ca.sessions)) allCourseSessions.push(...ca.sessions);
        });
        const todaySessions = allCourseSessions.filter(s => {
          const sKey = s.dateKey || (s.date ? new Date(s.date).toISOString().slice(0, 10) : '');
          return sKey === todayStr || s.isToday;
        });

        if (todaySessions.length > 0) {
          const unsubmittedToday = todaySessions.filter(s => {
            if (s.isPresent) return false;
            const sKey = `${courseId}_${s.sessid || s.takeUrl || s.dateKey || ''}`;
            return recordedSubmissions[sKey] !== todayStr;
          });

          // If there are unsubmitted sessions for today, but NONE of their check-in windows are active right now, skip probing!
          const hasActiveWindowNow = unsubmittedToday.some(s => {
            const tStr = s.time || s.dateStr || '';
            return isSessionWindowActive(tStr, currentMinutes);
          });

          if (!hasActiveWindowNow) {
            continue; // Not open yet!
          }
        }

        const knownUrls = [];
        courseAttList.forEach(ca => {
          if (ca.attUrl && !knownUrls.includes(ca.attUrl)) knownUrls.push(ca.attUrl);
          if (ca.activeSession && ca.activeSession.takeUrl && !knownUrls.includes(ca.activeSession.takeUrl)) {
            knownUrls.push(ca.activeSession.takeUrl);
          }
        });
        const attendanceInfo = await checkCourseAttendance(courseId, course.name, userOcc, hiddenAttendanceIds, knownUrls, currentMinutes);
        if (!attendanceInfo || !attendanceInfo.activeSession) continue;

        const session = attendanceInfo.activeSession;
        const sessionKey = `${courseId}_${session.sessid || session.takeUrl}`;

        // Don't re-submit if already handled today
        if (recordedSubmissions[sessionKey] === todayStr) {
          continue;
        }

        // Final sanity check: Verify session start time has arrived
        const sessTime = session.time || '';
        const matchingSess = (courseAttList.flatMap(c => c.sessions || [])).find(s => s.isToday || (s.dateKey === todayStr));
        const timeToCheck = sessTime || matchingSess?.time || matchingSess?.dateStr || '';
        if (timeToCheck && !isSessionWindowActive(timeToCheck, currentMinutes)) {
          continue;
        }

        if (session.requiresPassword) {
          requiredPins++;
          showDesktopNotification(
            `attendance_pin_${sessionKey}`,
            `🔔 Attendance Open: ${course.code || course.name}`,
            `Attendance is currently active for ${course.name}. A password/PIN is required — click here to enter PIN!`
          );
        } else {
          // Attempt automatic submission
          const success = await submitAttendance(session.takeUrl, session.presentStatusId, session.sesskey, '', course.name || course.code);
          if (success) {
            newlySubmitted++;
            await recordAttendanceSuccess(courseId, session, todayStr, course.name || course.code);
          }
        }
      } catch (err) {
        console.log(`[SPeCTRUM Pro] Background attendance check skipped for course ${courseId}:`, err?.message || err);
      }
    }

    await bumpRetryState();

    await chrome.storage.local.set({
      lastAttendanceCheckSummary: {
        time: Date.now(),
        newlySubmitted,
        requiredPins,
        coursesScanned: prioritizedCourses.length
      }
    });
    await appendBackgroundLog('Background:Daemon', `🏁 Check finished. ${newlySubmitted} auto-marked, ${requiredPins} PIN required.`);
    return { success: true, newlySubmitted, requiredPins };

  } catch (error) {
    console.log('[SPeCTRUM Pro] Background attendance check notice:', error?.message || error);
    return { error: error.message };
  }
}

// Helper to unambiguously extract "Present" / "Hadir" status ID from attendance form HTML.
// Returns empty string if not affirmatively detected. Never defaults to arbitrary radios.
function findPresentStatusIdInHtml(formHtml) {
  if (!formHtml) return '';

  const labelMap = {};
  const labelRegex = /<label[^>]+for=["']([^"']+)["'][^>]*>([\s\S]*?)<\/label>/gi;
  let lblM;
  while ((lblM = labelRegex.exec(formHtml)) !== null) {
    labelMap[lblM[1]] = lblM[2].replace(/<[^>]+>/g, ' ').trim();
  }

  const radioTagRegex = /<input[^>]+name=["']status["'][^>]*>/gi;
  let rTagM;
  while ((rTagM = radioTagRegex.exec(formHtml)) !== null) {
    const tag = rTagM[0];
    const valM = tag.match(/value=["'](\d+)["']/i);
    if (!valM) continue;
    const val = valM[1];

    const idM = tag.match(/id=["']([^"']+)["']/i);
    const radioId = idM ? idM[1] : '';

    let associatedText = '';
    if (radioId && labelMap[radioId]) {
      associatedText += ' ' + labelMap[radioId];
    }

    const afterPos = rTagM.index + tag.length;
    const afterSnippet = formHtml.slice(afterPos, afterPos + 300);
    const labelEndMatch = afterSnippet.match(/^([\s\S]*?)(?:<\/label>|<\/td>|<\/div>|<input)/i);
    if (labelEndMatch) {
      associatedText += ' ' + labelEndMatch[1].replace(/<[^>]+>/g, ' ');
    }

    const beforePos = Math.max(0, rTagM.index - 300);
    const contextSnippet = formHtml.slice(beforePos, afterPos + 300);

    const isAffirmativePresent = /present|hadir|\b[PH]\b/i.test(associatedText) ||
                                 (/<tr>[\s\S]*?(?:present|hadir|\b[PH]\b)[\s\S]*?<\/tr>/i.test(contextSnippet) && contextSnippet.includes(`value="${val}"`));
    const isNegativeStatus = /absent|tidak hadir|ponteng|late|lewat|excused|alasan/i.test(associatedText);

    if (isAffirmativePresent && !isNegativeStatus) {
      return val;
    }
  }

  return '';
}

// Check attendance page for active sessions
async function checkCourseAttendance(courseId, courseName, userOcc, hiddenAttendanceIds = [], knownAttUrls = [], currentMinutes = null) {
  if (currentMinutes == null) {
    const d = new Date();
    currentMinutes = d.getHours() * 60 + d.getMinutes();
  }
  const attLinks = [];

  function addBackgroundAttUrl(rawUrl) {
    if (!rawUrl) return;
    let u = String(rawUrl).replace(/&amp;/g, '&').trim();
    if (!u || u.startsWith('javascript:') || u === '#') return;

    const anchorMatch = u.match(/(?:coursecontentcollapse|module-|id=)(\d+)/);
    if ((u.startsWith('#') || !u.includes('/mod/attendance/')) && anchorMatch) {
      const resolved = `https://spectrum.um.edu.my/mod/attendance/view.php?id=${anchorMatch[1]}`;
      if (!attLinks.includes(resolved)) attLinks.push(resolved);
      return;
    }

    if (u.startsWith('view.php')) u = `https://spectrum.um.edu.my/mod/attendance/${u}`;
    else if (u.startsWith('/')) u = `https://spectrum.um.edu.my${u}`;
    else if (!u.startsWith('http')) u = `https://spectrum.um.edu.my/mod/attendance/${u}`;

    u = u.split('#')[0];
    if (u.includes('/mod/attendance/') && !attLinks.includes(u)) {
      attLinks.push(u);
    }
  }

  // Pre-seed known URLs from cache if available (Fast Path!)
  if (Array.isArray(knownAttUrls) && knownAttUrls.length > 0) {
    knownAttUrls.forEach(u => addBackgroundAttUrl(u));
  }

  async function inspectLinks(links) {
    for (const attUrl of links) {
      try {
        const fullAttUrl = attUrl.startsWith('http') ? attUrl : `https://spectrum.um.edu.my${attUrl}`;
        const idMatch = fullAttUrl.match(/id=(\d+)/);
        const cmid = idMatch ? idMatch[1] : '';
        const attId = `att_${courseId}_${cmid}`;
        if (hiddenAttendanceIds.includes(cmid) || hiddenAttendanceIds.includes(attId) || (idMatch && hiddenAttendanceIds.includes(idMatch[1]))) {
          continue;
        }
        const attRes = await fetch(fullAttUrl, { credentials: 'include' });
        if (!attRes.ok || attRes.url.includes('/login/')) continue;
        const attHtml = await attRes.text();

        // Check for genuine "Submit attendance" link
        // In Moodle, student check-in link MUST point to attendance.php?sessid= or take.php?sessid= (NEVER view.php)
        // AND MUST either have class "takeattendance" OR link text "submit attendance" / "hantar kehadiran" / "rekod kehadiran"
        let fullTakeUrl = '';
        let sessid = '';
        let sessionRowTime = '';

        const aRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
        let aMatch;
        while ((aMatch = aRegex.exec(attHtml)) !== null) {
          const attrs = aMatch[1];
          const text = aMatch[2].replace(/<[^>]+>/g, '').trim();

          const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
          if (!hrefMatch) continue;
          let rawHref = hrefMatch[1].replace(/&amp;/g, '&');

          // Must be attendance.php or take.php with sessid, and NEVER view.php
          if (!/(?:attendance|take)\.php\?.*sessid=\d+/i.test(rawHref)) continue;
          if (/view\.php/i.test(rawHref)) continue;

          const hasTakeClass = /class=["'][^"']*\btakeattendance\b[^"']*["']/i.test(attrs);
          const hasTakeText = /submit attendance|hantar kehadiran|rekod kehadiran|take attendance/i.test(text);

          if (hasTakeClass || hasTakeText) {
            fullTakeUrl = rawHref;
            const sid = rawHref.match(/sessid=(\d+)/);
            if (sid) sessid = sid[1];

            // Try to extract time from surrounding table row
            const beforeLink = attHtml.slice(Math.max(0, aMatch.index - 500), aMatch.index);
            const afterLink = attHtml.slice(aMatch.index, aMatch.index + 500);
            const rowSnippet = beforeLink + afterLink;
            const tMatch = rowSnippet.match(/(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?\s*(?:-|–|—|to)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)/i);
            if (tMatch) sessionRowTime = tMatch[1];
            break;
          }
        }

        if (!fullTakeUrl) continue;

        if (fullTakeUrl.startsWith('attendance.php') || fullTakeUrl.startsWith('take.php')) {
          fullTakeUrl = `https://spectrum.um.edu.my/mod/attendance/${fullTakeUrl}`;
        } else if (fullTakeUrl.startsWith('/')) {
          fullTakeUrl = `https://spectrum.um.edu.my${fullTakeUrl}`;
        } else if (!fullTakeUrl.startsWith('http')) {
          fullTakeUrl = `https://spectrum.um.edu.my/mod/attendance/${fullTakeUrl}`;
        }

        // Verify scheduled time window: if session has scheduled time, verify class has started!
        if (sessionRowTime && !isSessionWindowActive(sessionRowTime, currentMinutes)) {
          continue;
        }

        // Check OCC matching: if user specified an OCC and session/page has OCC labels
        if (userOcc) {
          const occMatch = attHtml.match(new RegExp(`\\bocc\\s*0*${userOcc}\\b`, 'i'));
          const hasOtherOcc = attHtml.match(/\bocc\s*0*([1-9]\d*)\b/i);
          if (hasOtherOcc && !occMatch) {
            continue;
          }
        }

        // Inspect the take attendance form
        let formRes;
        try {
          formRes = await fetch(fullTakeUrl, { credentials: 'include' });
        } catch (formFetchErr) {
          continue;
        }
        if (!formRes.ok || formRes.url.includes('/login/')) continue;
        const formHtml = await formRes.text();

        // Check if attendance is already recorded on page
        if (/attendance has been recorded|kehadiran anda telah direkodkan|sudah direkod/i.test(formHtml) ||
            formHtml.includes('Your attendance in this session has been recorded')) {
          continue;
        }

        // Extract ONLY attendance submission form snippet
        let formSnippet = '';
        const formMatches = formHtml.match(/<form[\s\S]*?<\/form>/gi) || [];
        for (const f of formMatches) {
          if (f.includes('name="status"') || /(?:action=["'][^"']*(?:attendance|take)\.php)/i.test(f)) {
            formSnippet = f;
            break;
          }
        }

        // If no attendance submission form exists, do NOT fall back to arbitrary forms!
        if (!formSnippet) continue;

        const sesskeyMatch = formSnippet.match(/name="sesskey"\s+value="([^"]+)"/) || formHtml.match(/name="sesskey"\s+value="([^"]+)"/) || attHtml.match(/sesskey=([a-zA-Z0-9]+)/);
        const sesskey = sesskeyMatch ? sesskeyMatch[1] : '';

        // Check for genuine attendance PIN/password inside the attendance form
        const hasPasswordInput = /<input[^>]+(?:name=["'](?:studentpassword|qrpass)["']|(?:type=["']password["'][^>]*name=["'](?:studentpassword|password|qrpass|pin)["']))/i.test(formSnippet);

        // Find radio option for "Present" / "Hadir" (strictly affirmative, never defaulting to Absent)
        const presentStatusId = findPresentStatusIdInHtml(formSnippet);

        // Must have either a valid status radio option OR a required PIN in the attendance form
        if (!presentStatusId && !hasPasswordInput) {
          await appendBackgroundLog('Daemon:Scan', `⚠️ Found open session form for ${courseName || courseId}, but "Present" status radio could not be verified. Skipping auto-submit to prevent Absent submission.`);
          continue;
        }

        await appendBackgroundLog('Daemon:Scan', `🎯 Active attendance session verified for ${courseName || courseId}. Present ID: ${presentStatusId || 'N/A (PIN required)'}, Password: ${hasPasswordInput ? 'YES' : 'NO'}`);

        return {
          activeSession: {
            takeUrl: fullTakeUrl,
            sessid,
            sesskey,
            time: sessionRowTime,
            requiresPassword: hasPasswordInput,
            presentStatusId
          }
        };
      } catch (e) {}
    }
    return null;
  }

  // Fast-path: Check direct known links first!
  if (attLinks.length > 0) {
    const directResult = await inspectLinks(attLinks);
    if (directResult) return directResult;
  }

  // Fallback: If no direct URLs known or not found on direct link, crawl course pages
  try {
    const ovUrl = `https://spectrum.um.edu.my/course/overview.php?id=${courseId}`;
    const ovRes = await fetch(ovUrl, { credentials: 'include' });
    if (ovRes.ok && !ovRes.url.includes('/login/')) {
      const ovHtml = await ovRes.text();
      const regex = /href=["']([^"']*(?:attendance\/(?:view|take)\.php\?id=\d+|\/mod\/attendance\/view\.php\?id=\d+)[^"']*)["']/gi;
      let m;
      while ((m = regex.exec(ovHtml)) !== null) {
        addBackgroundAttUrl(m[1]);
      }
    }
  } catch (e) {}

  try {
    const indexUrl = `https://spectrum.um.edu.my/mod/attendance/index.php?id=${courseId}`;
    const idxRes = await fetch(indexUrl, { credentials: 'include' });
    if (idxRes.ok && !idxRes.url.includes('/login/')) {
      const idxHtml = await idxRes.text();
      const regex = /href=["']([^"']*(?:attendance\/(?:view|take)\.php\?id=\d+|view\.php\?id=\d+)[^"']*)["']/gi;
      let m;
      while ((m = regex.exec(idxHtml)) !== null) {
        addBackgroundAttUrl(m[1]);
      }
    }
  } catch (e) {}

  try {
    const courseUrl = `https://spectrum.um.edu.my/course/view.php?id=${courseId}`;
    const res = await fetch(courseUrl, { credentials: 'include' });
    if (res.ok && !res.url.includes('/login/')) {
      const html = await res.text();
      const sideRegex = /(?:class=["'][^"']*courseindex[^"']*["'][^>]*>[\s\S]*?)?href=["'](#(?:coursecontentcollapse|module-)\d+)["'][^>]*>(?:[\s\S]*?)(?:Attendance|Kehadiran|Kedatangan)/gi;
      let sMatch;
      while ((sMatch = sideRegex.exec(html)) !== null) {
        addBackgroundAttUrl(sMatch[1]);
      }
      const regex = /href=["']([^"']*(?:\/mod\/attendance\/(?:view|take)\.php\?id=\d+)[^"']*)["']/gi;
      let match;
      while ((match = regex.exec(html)) !== null) {
        addBackgroundAttUrl(match[1]);
      }
    }
  } catch (e) {}

  if (attLinks.length === 0) return null;

  return await inspectLinks(attLinks);
}

// Robust Background Attendance Submitter:
// Dynamically fetches the live attendance form, parses all hidden QuickForm tokens & fields,
// submits via POST, and verifies real Moodle server confirmation before declaring success.
async function submitAttendance(takeUrl, statusId, sesskey, password = '', courseName = '') {
  try {
    if (!takeUrl) return false;
    let fullTakeUrl = takeUrl.startsWith('http') ? takeUrl : `https://spectrum.um.edu.my/mod/attendance/${takeUrl}`;
    fullTakeUrl = fullTakeUrl.replace(/&amp;/g, '&');

    await appendBackgroundLog('Attendance:AutoSubmit', `[${courseName || 'Class'}] Fetching live form from: ${fullTakeUrl}`);

    // 1. Fetch live form HTML from SPeCTRUM
    const formRes = await fetch(fullTakeUrl, { credentials: 'include', redirect: 'follow' });
    if (!formRes.ok || formRes.url.includes('/login/')) {
      await appendBackgroundLog('Attendance:AutoSubmit', `❌ HTTP ${formRes.status} or login redirect on ${fullTakeUrl}`);
      return false;
    }

    const formHtml = await formRes.text();

    // Check if attendance is already recorded on page
    if (/attendance has been recorded|kehadiran anda telah direkodkan|sudah direkod/i.test(formHtml) ||
        formHtml.includes('Your attendance in this session has been recorded')) {
      await appendBackgroundLog('Attendance:AutoSubmit', `ℹ️ Attendance was already recorded on page for ${courseName || 'class'}.`);
      return true;
    }

    // Extract form snippet
    let formSnippet = '';
    const formMatches = formHtml.match(/<form[\s\S]*?<\/form>/gi) || [];
    for (const f of formMatches) {
      if (f.includes('name="status"') || f.includes('attendance.php') || f.includes('take.php')) {
        formSnippet = f;
        break;
      }
    }
    if (!formSnippet && formMatches.length > 0) {
      formSnippet = formMatches[0];
    }
    if (!formSnippet) {
      formSnippet = formHtml;
    }

    // Extract form action URL
    const actionMatch = formSnippet.match(/action=["']([^"']+)["']/i);
    let postUrl = actionMatch ? actionMatch[1].replace(/&amp;/g, '&') : fullTakeUrl.split('?')[0];
    if (postUrl.startsWith('/')) postUrl = `https://spectrum.um.edu.my${postUrl}`;
    else if (!postUrl.startsWith('http')) postUrl = `https://spectrum.um.edu.my/mod/attendance/${postUrl}`;

    // Extract all hidden inputs (CRITICAL: Moodle QuickForm requires _qf__..., sesskey, sessid, etc.)
    const fields = {};
    const hiddenRegex = /<input[^>]+type=["']hidden["'][^>]*>/gi;
    let hMatch;
    while ((hMatch = hiddenRegex.exec(formSnippet)) !== null) {
      const tag = hMatch[0];
      const nameM = tag.match(/name=["']([^"']+)["']/i);
      const valM = tag.match(/value=["']([^"']*)["']/i);
      if (nameM) {
        fields[nameM[1]] = valM ? valM[1] : '';
      }
    }

    // Ensure QuickForm token exists if not matched
    if (!Object.keys(fields).some(k => k.startsWith('_qf__'))) {
      fields['_qf__mod_attendance_student_attendance_form'] = '1';
    }

    // Fallbacks for sesskey and sessid if missing from hidden inputs
    if (!fields['sesskey']) {
      const skMatch = formHtml.match(/name="sesskey"\s+value="([^"]+)"/) || formHtml.match(/sesskey=([a-zA-Z0-9]+)/);
      if (skMatch) fields['sesskey'] = skMatch[1];
      else if (sesskey) fields['sesskey'] = sesskey;
    }
    if (!fields['sessid']) {
      const sidMatch = fullTakeUrl.match(/sessid=(\d+)/);
      if (sidMatch) fields['sessid'] = sidMatch[1];
    }

    // Find "Present" / "Hadir" status ID from live form (strictly affirmative, never defaulting to Absent)
    let presentVal = statusId || '';
    if (!presentVal) {
      presentVal = findPresentStatusIdInHtml(formSnippet);
    }

    if (!presentVal) {
      await appendBackgroundLog('Attendance:AutoSubmit', `❌ Could not unambiguously confirm "Present" status radio in form for ${courseName || fullTakeUrl}. Auto-submit aborted to prevent accidental Absent submission.`);
      return false;
    }

    fields['status'] = presentVal;
    fields['mform_isexpanded_id_general'] = '1';
    fields['submitbutton'] = 'Save changes';

    if (password) {
      const pwdNameM = formSnippet.match(/name=["'](studentpassword|password|qrpass)["']/i);
      const pwdFieldName = pwdNameM ? pwdNameM[1] : 'studentpassword';
      fields[pwdFieldName] = password;
    }

    // Construct form-data URLSearchParams
    const formData = new URLSearchParams();
    for (const k of Object.keys(fields)) {
      formData.append(k, fields[k]);
    }

    await appendBackgroundLog('Attendance:AutoSubmit', `▶ Submitting POST to ${postUrl} (status: ${presentVal}, tokens: ${Object.keys(fields).filter(k => k.startsWith('_qf__') || k === 'sesskey').join(',')})`);

    const res = await fetch(postUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: formData.toString(),
      credentials: 'include',
      redirect: 'follow'
    });

    const resText = await res.text();
    const finalUrl = res.url || '';

    // Verify ACTUAL Moodle confirmation
    const isSuccess = (finalUrl.includes('/mod/attendance/view.php') ||
                       /status:\s*(?:present|hadir)|attendance has been recorded|kehadiran anda telah direkodkan|sudah direkod|attendance has been taken/i.test(resText) ||
                       resText.includes('Your attendance in this session has been recorded')) &&
                      !finalUrl.includes('/login/');

    if (isSuccess) {
      await appendBackgroundLog('Attendance:AutoSubmit', `✅ Verified attendance recorded on SPeCTRUM! (Redirected to: ${finalUrl})`);
      return true;
    } else {
      const errorMatch = resText.match(/class=["'][^"']*alert-danger[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
                         resText.match(/class=["'][^"']*error[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
      const errorMsg = errorMatch ? errorMatch[1].replace(/<[^>]+>/g, '').trim() : 'Moodle returned unconfirmed response (missing QuickForm or validation failed)';
      await appendBackgroundLog('Attendance:AutoSubmit', `⚠️ SPeCTRUM rejected auto-submission: ${errorMsg}`);
      return false;
    }
  } catch (err) {
    console.log('[SPeCTRUM Pro] Submit attendance error:', err?.message || err);
    await appendBackgroundLog('Attendance:AutoSubmit', `❌ Exception during auto-submit: ${err?.message || err}`);
    return false;
  }
}

// Show desktop alert notification
function showDesktopNotification(id, title, message) {
  try {
    chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: title,
      message: message,
      priority: 2
    });
  } catch (e) {
    console.log('[SPeCTRUM Pro] Notification notice:', e?.message || e);
  }
}
