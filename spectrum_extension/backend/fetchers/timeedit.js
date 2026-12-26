// TimeEditFetcher: reads the student's weekly classes from UM's TimeEdit (cloud.timeedit.net). It runs
// after each sync through refreshIfDue, but makes no request until the user grants the optional host permission.
// TimeEdit's reply shapes are unverified against a live signed-in session, so parsing is defensive and
// nothing here throws to the caller.
const TimeEditFetcher = (() => {
  const ORIGIN = 'https://cloud.timeedit.net/*';
  const WWW_ORIGIN = 'https://www.timeedit.net/*';
  const BASE = 'https://cloud.timeedit.net/my_um/web/students/';
  const TIMEOUT_MS = 10000;
  const CONCURRENCY = 3;
  const MAX_HITS = 3;
  const MAX_AGE_MS = 24 * 60 * 60 * 1000;
  const RETRY_MS = 60 * 60 * 1000;
  const STORAGE_KEY = 'timeeditTimetable';
  const STATUS_KEY = 'timeeditStatus';
  const CODE_RE = /^[A-Z]{2,4}\d{4}$/i;

  class SignedOutError extends Error {}
  class NetworkError extends Error {}

  async function hasPermission() {
    try {
      if (typeof chrome === 'undefined' || !chrome.permissions || !chrome.permissions.contains) return false;
      return (await chrome.permissions.contains({ origins: [ORIGIN] })) === true;
    } catch (e) {
      return false;
    }
  }

  function codeOf(course) {
    const code = course && typeof course.code === 'string' ? course.code.trim() : '';
    return CODE_RE.test(code) ? code.toUpperCase() : '';
  }

  // Digits of the course's OCC, or '' when unknown or only guessed.
  function occOf(course, occs) {
    const id = String(course.id);
    const raw = occs && occs[id] !== undefined && occs[id] !== null ? String(occs[id]) : '';
    const m = /\d+/.exec(raw);
    if (!m) return '';
    try {
      if (typeof OccTrust !== 'undefined') {
        const g = typeof OccTrust.guessFor === 'function' ? OccTrust.guessFor(id) : OccTrust.isGuessed(id) ? raw : null;
        if (g !== null && String(g).trim() === raw.trim()) return '';
      }
    } catch (e) {
      return '';
    }
    return String(parseInt(m[0], 10));
  }

  // { [String(course id)]: digits or '' }, read once so a run never sees the OCC guess map change under it.
  function resolveOccs(courses, occs) {
    const out = {};
    for (const c of Array.isArray(courses) ? courses : []) {
      if (c) out[String(c.id)] = occOf(c, occs);
    }
    return out;
  }

  function resolvedOcc(resolved, id) {
    const key = String(id);
    return resolved && Object.prototype.hasOwnProperty.call(resolved, key) ? resolved[key] : '';
  }

  function keyFromResolved(courses, resolved) {
    const pairs = [];
    for (const c of Array.isArray(courses) ? courses : []) {
      const code = codeOf(c);
      if (code) pairs.push(code + ':' + resolvedOcc(resolved, c.id));
    }
    return pairs.sort().join(',');
  }

  function courseKey(courses, occs) {
    return keyFromResolved(courses, resolveOccs(courses, occs));
  }

  // Digits of the OCC the user has set now for this course id, or '' when unknown or only guessed.
  function currentOcc(courseId) {
    return occOf({ id: courseId }, typeof courseOccs === 'object' && courseOccs ? courseOccs : {});
  }

  // Monday of the current local week as yyyymmdd. A weekly class counts as running if it has a row this
  // week or later, so a term's last lecture doesn't drop off the grid before the week is over.
  function weekStartKeyNow() {
    const d = new Date(Date.now());
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  const LOGIN_PAGE_RE = /type\s*=\s*["']?password|>\s*log\s*in\s*<|sign in with sso/i;

  // GET a TimeEdit URL and return the body text. Throws SignedOutError or NetworkError.
  // Uses its own timeout (not the sync's abort signal) and never follows redirects: a redirect means the
  // session is gone, the same way SPeCTRUM's own refresh reads it.
  async function requestText(url, expectJson) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      let resp;
      try {
        resp = await fetch(url, { credentials: 'include', redirect: 'manual', signal: controller.signal });
      } catch (e) {
        throw new NetworkError('request failed');
      }
      if (resp.type === 'opaqueredirect') throw new SignedOutError('redirected');
      if (resp.status === 401 || resp.status === 403 || resp.status === 412) throw new SignedOutError('signed out');
      if (!resp.ok) throw new NetworkError('HTTP ' + resp.status);
      let text;
      try {
        text = await resp.text();
      } catch (e) {
        throw new NetworkError('body unreadable');
      }
      if (expectJson && /^\s*</.test(text)) throw new SignedOutError('HTML where JSON was expected');
      if (!expectJson && !/data-idonly/i.test(text) && LOGIN_PAGE_RE.test(text)) throw new SignedOutError('login page');
      return text;
    } finally {
      clearTimeout(timer);
    }
  }

  function stripTags(html) {
    return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // [{ id, label }] for every element carrying data-idonly.
  function parseHits(html) {
    const hits = [];
    const seen = new Set();
    const add = (id, label) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      hits.push({ id, label: label || '' });
    };
    if (typeof DOMParser !== 'undefined') {
      try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc.querySelectorAll('[data-idonly]').forEach((el) => {
          const label = el.getAttribute('data-name') || el.textContent || '';
          add((el.getAttribute('data-idonly') || '').trim(), label.replace(/\s+/g, ' ').trim());
        });
        return hits;
      } catch (e) {
        // fall through to the regex reader
      }
    }
    const re = /<([a-z0-9]+)\b([^>]*\bdata-idonly\s*=\s*["']([^"']*)["'][^>]*)>([\s\S]*?)<\/\1>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
      const nameAttr = /\bdata-name\s*=\s*["']([^"']*)["']/i.exec(m[2]);
      add(m[3].trim(), nameAttr ? nameAttr[1] : stripTags(m[4]));
    }
    return hits;
  }

  function hasWord(label, code) {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^A-Za-z0-9])' + escaped + '([^A-Za-z0-9]|$)', 'i').test(label);
  }

  function mapClass(course, code, occ, c) {
    return {
      courseId: String(course.id),
      courseCode: code,
      courseName: course.title || course.name || code,
      occ: 'OCC ' + occ,
      dayIndex: c.dayIndex,
      startHour: c.startHour,
      startMin: c.startMin,
      endHour: c.endHour,
      endMin: c.endMin,
      typeLabel: c.typeLabel,
      activity: c.activity,
      room: c.room,
    };
  }

  // One course: { classes, missing, outcome }. Rethrows SignedOutError; everything else becomes a missing
  // entry. outcome is 'found' | 'empty' | 'not-found' | 'no-occ' | 'failed' | 'no-classes'. Only classes
  // saved for the same OCC are ever kept, so an OCC change never carries old classes over.
  async function fetchCourse(course, code, occ, previousClasses) {
    const id = String(course.id);
    if (!occ) return { classes: [], missing: { courseCode: code, why: 'no-occ' }, outcome: 'no-occ' };
    const kept = previousClasses.filter((c) => c && String(c.courseId) === id && c.occ === 'OCC ' + occ);

    let hits;
    try {
      const html = await requestText(
        BASE +
          'objects.html?max=20&fr=t&partajax=t&im=f&sid=4&l=en_US&objects=&types=15&part=t&media=html&search_text=' +
          encodeURIComponent(code),
        false
      );
      hits = parseHits(html).filter((h) => hasWord(h.label, code));
    } catch (e) {
      if (e instanceof SignedOutError) throw e;
      return { classes: kept, missing: { courseCode: code, why: 'fetch-failed' }, outcome: 'failed' };
    }
    if (hits.length === 0) return { classes: kept, missing: { courseCode: code, why: 'not-found' }, outcome: 'not-found' };

    let failed = false;
    let badReply = false;
    let allEmpty = true;
    const todayKey = weekStartKeyNow();
    for (const hit of hits.slice(0, MAX_HITS)) {
      let text;
      try {
        // In p=A,B the second number is a length counted from the start (4 weeks back + 12 weeks ahead).
        text =
          await requestText(
            BASE + 'ri.json?h=f&sid=4&p=-4.w,16.w&objects=' + encodeURIComponent(hit.id) + '.15&ox=0&types=0&fe=0&h2=f&l=en_EN',
            true
          );
      } catch (e) {
        if (e instanceof SignedOutError) throw e;
        failed = true;
        continue;
      }
      if (!TimeEditClasses.replyShapeOk(text)) {
        badReply = true;
        continue;
      }
      const rows = TimeEditClasses.parseReservations(text);
      if (rows.length === 0 && TimeEditClasses.rawReservationCount(text) > 0) {
        badReply = true;
        continue;
      }
      const result = TimeEditClasses.weeklyClasses(rows, code, occ, todayKey);
      if (result.matchedRows > 0) {
        return { classes: result.classes.map((c) => mapClass(course, code, occ, c)), missing: null, outcome: 'found' };
      }
      if (result.totalRows > 0) allEmpty = false;
    }
    if (failed) return { classes: kept, missing: { courseCode: code, why: 'fetch-failed' }, outcome: 'failed' };
    if (badReply) return { classes: kept, missing: { courseCode: code, why: 'bad-reply' }, outcome: 'failed' };
    if (allEmpty) return { classes: kept, missing: null, outcome: 'empty' };
    return { classes: [], missing: { courseCode: code, why: 'no-classes' }, outcome: 'no-classes' };
  }

  async function fetchTimetable(courses, occs, previous) {
    return fetchTimetableResolved(courses, resolveOccs(courses, occs), previous);
  }

  async function fetchTimetableResolved(courses, resolved, previous) {
    if (!(await hasPermission())) return { status: 'no-permission' };
    try {
      const previousClasses = previous && Array.isArray(previous.classes) ? previous.classes : [];
      const todo = [];
      for (const c of Array.isArray(courses) ? courses : []) {
        const code = codeOf(c);
        if (code) todo.push({ course: c, code });
      }
      const results = new Array(todo.length);
      let next = 0;
      let abort = null;
      const worker = async () => {
        while (!abort && next < todo.length) {
          const i = next++;
          try {
            results[i] = await fetchCourse(todo[i].course, todo[i].code, resolvedOcc(resolved, todo[i].course.id), previousClasses);
          } catch (e) {
            abort = abort || e;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker));
      if (abort) return { status: abort instanceof SignedOutError ? 'signed-out' : 'error' };

      if (todo.length === 0) return { status: 'error' };
      const learned = results.filter((r) => r.outcome !== 'no-occ');
      if (learned.length === 0) return { status: 'error' };
      if (learned.every((r) => r.outcome === 'not-found')) return { status: 'not-found' };
      if (learned.every((r) => r.outcome === 'failed')) return { status: 'error' };

      const classes = [];
      const missing = [];
      for (const r of results) {
        classes.push(...r.classes);
        if (r.missing) missing.push(r.missing);
      }
      // A partly failed run is flagged so the next check retries after about an hour instead of a day.
      const data = { fetchedAt: Date.now(), courseKey: keyFromResolved(courses, resolved), classes, missing };
      if (results.some((r) => r.outcome === 'failed')) data.partial = true;
      return { status: 'ok', data };
    } catch (e) {
      return { status: 'error' };
    }
  }

  let inFlight = null;

  async function runRefresh(courses, occs, force) {
    try {
      if (!(await hasPermission())) {
        // Permission revoked: drop what TimeEdit saved so the timetable falls back to attendance.
        const had = await chrome.storage.local.get(STORAGE_KEY);
        if (had && had[STORAGE_KEY]) {
          await chrome.storage.local.remove(STORAGE_KEY);
          await chrome.storage.local.set({ [STATUS_KEY]: { status: 'no-permission', at: Date.now() } });
        }
        return false;
      }
      // Settings handlers mutate the live OCC map in place; work from one snapshot for the whole run.
      const occSnap = Object.assign({}, occs || {});
      const stored = await chrome.storage.local.get([STORAGE_KEY, STATUS_KEY]);
      const previous = stored && stored[STORAGE_KEY] ? stored[STORAGE_KEY] : null;
      const lastStatus = stored && stored[STATUS_KEY] ? stored[STATUS_KEY] : null;
      const resolved = resolveOccs(courses, occSnap);
      const key = keyFromResolved(courses, resolved);
      if (
        !force &&
        previous &&
        typeof previous.fetchedAt === 'number' &&
        Date.now() - previous.fetchedAt < (previous.partial ? RETRY_MS : MAX_AGE_MS) &&
        previous.courseKey === key &&
        (!lastStatus || lastStatus.status === 'ok')
      ) {
        return false;
      }
      if (
        !force &&
        lastStatus &&
        lastStatus.status === 'not-found' &&
        lastStatus.courseKey === key &&
        typeof lastStatus.at === 'number' &&
        Date.now() - lastStatus.at < MAX_AGE_MS
      ) {
        return false;
      }
      const result = await fetchTimetableResolved(courses, resolved, previous);
      if (result.status === 'ok') {
        await chrome.storage.local.set({
          [STORAGE_KEY]: result.data,
          [STATUS_KEY]: { status: 'ok', at: Date.now() },
        });
        return true;
      }
      // Last semester's classes must not outlive their courses or their OCC: drop saved classes whose course
      // is no longer listed or whose OCC no longer matches.
      if (previous && previous.courseKey !== key && Array.isArray(courses) && courses.length > 0 && Array.isArray(previous.classes)) {
        const occById = new Map();
        for (const c of courses) {
          if (c) occById.set(String(c.id), resolvedOcc(resolved, c.id));
        }
        const keepClass = (c) => {
          if (!c) return false;
          const occ = occById.get(String(c.courseId));
          return !!occ && c.occ === 'OCC ' + occ;
        };
        if (!previous.classes.every(keepClass)) {
          // Another page may have saved newer data since the first read; only overwrite what we read.
          const again = await chrome.storage.local.get(STORAGE_KEY);
          const now = again && again[STORAGE_KEY] ? again[STORAGE_KEY] : null;
          if (now && Array.isArray(now.classes) && now.fetchedAt === previous.fetchedAt && now.courseKey === previous.courseKey) {
            // courseKey null: a pruned record must not count as fresh for these courses and OCCs.
            await chrome.storage.local.set({
              [STORAGE_KEY]: Object.assign({}, now, { classes: now.classes.filter(keepClass), courseKey: null }),
            });
          }
        }
      }
      if (result.status === 'signed-out') {
        await chrome.storage.local.set({ [STATUS_KEY]: { status: 'signed-out', at: Date.now() } });
      } else if (result.status === 'not-found') {
        await chrome.storage.local.set({ [STATUS_KEY]: { status: 'not-found', at: Date.now(), courseKey: key } });
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  let inFlightKey = '';

  // One run at a time. A call with the same course list (and no force) joins the run in flight; any other
  // call waits for it and then runs once itself, so a changed course list or a forced refresh is never lost.
  function refreshIfDue(courses, occs, { force } = {}) {
    const key = courseKey(courses, occs);
    const wantForce = !!force;
    if (inFlight) {
      if (!wantForce && key === inFlightKey) return inFlight;
      return inFlight.then(() => refreshIfDue(courses, occs, { force: wantForce }));
    }
    inFlightKey = key;
    inFlight = runRefresh(courses, occs, wantForce).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return { ORIGIN, WWW_ORIGIN, BASE, hasPermission, fetchTimetable, refreshIfDue, courseKey, currentOcc };
})();
