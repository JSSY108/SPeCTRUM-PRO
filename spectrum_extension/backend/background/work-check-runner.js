// Background work check (service worker, loaded by background.js with importScripts): the schedule,
// the offscreen fetch and the new-item notifications. appendBackgroundLog, showDesktopNotification and
// MIN_SLEEP_SECONDS come from background.js; its listeners call into this file.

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
