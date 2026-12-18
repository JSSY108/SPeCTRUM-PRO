// Background work check runner. Runs inside the offscreen document (work-check.html).
// The service worker sends WORK_CHECK_RUN with the course list; this file fetches each course's
// assignments and quizzes with the popup's own fetchers and replies with the items. It never reads
// or writes chrome.storage (offscreen documents only get chrome.runtime); the service worker owns
// all storage and notifications.

const WORK_CHECK_LOGIN_URL = 'https://spectrum.um.edu.my/my/courses.php';

// Failure counter for the course being fetched. fetchCourseAssignments swallows every error and
// resolves [], so the only way to see a failed page load is to watch fetchWithTimeout.
let workCheckFailures = 0;

function workCheckLooksLoggedOut(url) {
  const u = String(url || '');
  return u.includes('/login/') || u.includes('microsoftonline.com');
}

// The three page loads a course cannot be read without. Other fetches (course/section.php,
// assignment detail pages) are optional extras: their failure must not fail the course.
function workCheckIsPrimaryLoad(url) {
  const u = String(url || '');
  return u.includes('/mod/assign/index.php?id=') || u.includes('/mod/quiz/index.php?id=') || u.includes('/course/view.php?id=');
}

function workCheckInstallFetchCounter() {
  const orig = fetchWithTimeout;
  const wrapped = async function (url, options, timeoutMs) {
    const primary = workCheckIsPrimaryLoad(url);
    let res;
    try {
      res = await orig(url, options, timeoutMs);
    } catch (e) {
      if (primary) workCheckFailures++;
      throw e;
    }
    // A final URL on the login page means the session expired, whichever fetch it was.
    if (!res || (primary && res.status >= 400) || workCheckLooksLoggedOut(res.url)) workCheckFailures++;
    return res;
  };
  // A top-level function declaration is also window.fetchWithTimeout, so this one assignment covers both.
  fetchWithTimeout = wrapped;
  return function restore() {
    fetchWithTimeout = orig;
  };
}

// Returns null when signed in, or the reply to send when not.
async function workCheckProbeLogin() {
  let res;
  try {
    res = await fetchWithTimeout(WORK_CHECK_LOGIN_URL, { credentials: 'include', redirect: 'manual' }, 12000);
  } catch (e) {
    return { ok: false, reason: 'error' };
  }
  if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403 || workCheckLooksLoggedOut(res.url)) {
    return { ok: false, reason: 'logged-out' };
  }
  if (res.status >= 500) return { ok: false, reason: 'error' };
  return null;
}

function workCheckIsOtherOcc(item, trustedOccs) {
  try {
    const raw = trustedOccs ? trustedOccs[String(item.courseId)] : null;
    if (typeof raw !== 'string' || raw === '') return false;
    const occ = OccMatcher.toOcc(raw);
    if (occ === null || occ === undefined) return false;
    return SectionOcc.verdict(
      String(item.title || ''),
      item.occSpill ? '' : String(item.occSection || ''),
      occ
    ) === OccMatcher.Verdict.OTHER;
  } catch (e) {
    return false;
  }
}

function workCheckIsStale(item) {
  try {
    if (typeof isPastSemesterStale !== 'function') return false;
    return !!isPastSemesterStale(item.dueDate, item.title, new Date(), item.courseName);
  } catch (e) {
    return false;
  }
}

// Incoming events reset the service worker's idle timer, so ping it after each course.
function workCheckPing(done, total) {
  try {
    const p = chrome.runtime.sendMessage({ target: 'background', type: 'WORK_CHECK_PROGRESS', done, total });
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) { /* worker not listening */ }
}

async function workCheckRun(msg) {
  const courses = Array.isArray(msg.courses) ? msg.courses : [];
  const trustedOccs = msg.trustedOccs && typeof msg.trustedOccs === 'object' ? msg.trustedOccs : {};

  const loginProblem = await workCheckProbeLogin();
  if (loginProblem) return loginProblem;

  const budgetMs = Number(msg.budgetMs) > 0 ? Number(msg.budgetMs) : 150000;
  const startedAt = Date.now();
  const items = [];
  const failedCourses = [];
  const restore = workCheckInstallFetchCounter();
  try {
    // One course at a time so the failure counter belongs to exactly one course.
    let done = 0;
    for (let i = 0; i < courses.length; i++) {
      const course = courses[i];
      if (!course || course.id === undefined || course.id === null) continue;
      if (Date.now() - startedAt > budgetMs) {
        // Out of time: hand back what is already read; the rest count as not checked.
        for (let j = i; j < courses.length; j++) {
          const rest = courses[j];
          if (rest && rest.id !== undefined && rest.id !== null) failedCourses.push(String(rest.id));
        }
        break;
      }
      workCheckFailures = 0;
      let fetched = [];
      try {
        const out = await fetchCourseAssignments(course.id, course.code, course.name, 0);
        fetched = Array.isArray(out) ? out : [];
      } catch (e) {
        workCheckFailures++;
      }
      done++;
      workCheckPing(done, courses.length);
      if (workCheckFailures > 0) {
        failedCourses.push(String(course.id));
        continue;
      }
      for (const it of fetched) {
        if (!it) continue;
        items.push({
          id: it.id,
          courseId: it.courseId,
          courseCode: it.courseCode,
          courseName: it.courseName,
          title: it.title,
          url: it.url,
          dueDateStr: it.dueDateStr,
          isSubmitted: !!it.isSubmitted,
          stale: workCheckIsStale(it),
          otherOcc: workCheckIsOtherOcc(it, trustedOccs)
        });
      }
    }
  } finally {
    restore();
  }
  return { ok: true, items, failedCourses };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target !== 'work-check' || msg.type !== 'WORK_CHECK_RUN') return false;
  let replied = false;
  const reply = (r) => {
    if (replied) return;
    replied = true;
    try { sendResponse(r); } catch (e) { /* the worker went away */ }
  };
  workCheckRun(msg).then(reply).catch((e) => {
    reply({ ok: false, reason: 'error', message: e && e.message ? e.message : String(e) });
  });
  return true;
});
