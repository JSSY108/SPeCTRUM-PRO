'use strict';
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadTimeEdit } = require('./load-timeedit');

const { TimeEditFetcher } = loadTimeEdit();

// synthetic, replace with a real ri.json reply once TimeEdit is checked live
const HEADERS = ['Module Offering', 'Activity', 'Room'];
const MONDAYS = ['02/03/2026', '09/03/2026', '16/03/2026'];
const goodReply = (code, occ = '1', headers = HEADERS) =>
  JSON.stringify({
    columnheaders: headers,
    reservations: MONDAYS.map((d, i) => ({
      id: code + '-' + i,
      startdate: d,
      starttime: '08:00',
      endtime: '10:00',
      columns: [code + '/2025/S1/' + occ, 'Lecture', 'DK1'],
    })),
  });
const emptyReply = JSON.stringify({ columnheaders: HEADERS, reservations: [] });
const searchHtml = (code, id) => '<html><body><div data-idonly="' + id + '" data-name="' + code + ' Subject">' + code + '</div></body></html>';
const reply = (status, body, extra = {}) => ({
  type: 'basic',
  status,
  ok: status >= 200 && status < 300,
  text: async () => body,
  ...extra,
});

const A = { id: '1', code: 'WIA2003', title: 'Prob' };
const B = { id: '2', code: 'WIA2004', title: 'Other' };
const IDS = { WIA2003: '111', WIA2004: '222' };

const oldClass = (courseId, code, occ, startHour = 14) => ({
  courseId,
  courseCode: code,
  courseName: code,
  occ,
  dayIndex: 3,
  startHour,
  startMin: 0,
  endHour: startHour + 1,
  endMin: 0,
  typeLabel: 'LEC',
  activity: 'Lecture',
  room: 'OLD',
});

let store;
let granted;
let calls;
let route;

function installStubs() {
  store = {};
  granted = true;
  calls = [];
  route = null;
  globalThis.OccTrust = { isGuessed: () => false, guessFor: () => null };
  globalThis.chrome = {
    permissions: { contains: async () => granted },
    storage: {
      local: {
        get: async (keys) => {
          const list = typeof keys === 'string' ? [keys] : keys;
          const out = {};
          for (const k of list) if (k in store) out[k] = store[k];
          return out;
        },
        set: async (obj) => {
          Object.assign(store, obj);
        },
        remove: async (key) => {
          delete store[key];
        },
      },
    },
  };
  globalThis.fetch = async (url) => {
    calls.push(url);
    if (!route) throw new TypeError('no route');
    return route(url);
  };
}

const searchCode = (url) => decodeURIComponent(/search_text=([^&]*)/.exec(url)[1]);
const riId = (url) => /objects=(\d+)\.15/.exec(url)[1];
const isSearch = (url) => url.includes('objects.html');

// Default route: every course is found and has a good reply.
function okRoute(url) {
  if (isSearch(url)) return reply(200, searchHtml(searchCode(url), IDS[searchCode(url)]));
  const code = riId(url) === '111' ? 'WIA2003' : 'WIA2004';
  return reply(200, goodReply(code));
}

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const OCCS = { 1: '1', 2: '1' };
// Run fn with Date.now() shifted forward by offsetMs, then restore it.
async function withNow(offsetMs, fn) {
  const realNow = Date.now;
  Date.now = () => realNow() + offsetMs;
  try {
    return await fn();
  } finally {
    Date.now = realNow;
  }
}
const prevData = (classes, fetchedAt = 1000) => ({ fetchedAt, courseKey: 'old', classes, missing: [] });

describe('TimeEditFetcher.refreshIfDue', () => {
  beforeEach(installStubs);

  test('a. no permission: no requests, saved data removed, status no-permission', async () => {
    granted = false;
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    assert.equal(calls.length, 0);
    assert.equal('timeeditTimetable' in store, false);
    assert.equal(store.timeeditStatus.status, 'no-permission');
  });

  test('b. ri.json 412: signed out, saved data unchanged', async () => {
    const saved = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    store.timeeditTimetable = saved;
    route = (url) => (isSearch(url) ? okRoute(url) : reply(412, ''));
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    assert.equal(store.timeeditTimetable, saved);
    assert.equal(store.timeeditStatus.status, 'signed-out');
  });

  test('c. login page on the search (HTTP 200): signed out, saved data unchanged', async () => {
    const saved = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    store.timeeditTimetable = saved;
    route = () => reply(200, '<html><body><p>TE Auth no token</p><a>Log in</a><button>Log in</button></body></html>');
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    assert.equal(store.timeeditTimetable, saved);
    assert.equal(store.timeeditStatus.status, 'signed-out');
  });

  test('d. search with no hits for every course: not-found, saved data unchanged', async () => {
    const saved = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    store.timeeditTimetable = saved;
    route = () => reply(200, '<html><body><p>No matches</p></body></html>');
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), false);
    assert.equal(store.timeeditTimetable, saved);
    assert.equal(store.timeeditStatus.status, 'not-found');
  });

  test('e. every request fails: nothing saved, stored data unchanged', async () => {
    const saved = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    store.timeeditTimetable = saved;
    route = null;
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), false);
    assert.equal(store.timeeditTimetable, saved);
    assert.equal('timeeditStatus' in store, false);
  });

  test('f. one course ok, one failing: saved, failed course keeps same-OCC classes, fetchedAt due for retry', async () => {
    store.timeeditTimetable = prevData(
      [oldClass('1', 'WIA2003', 'OCC 1', 15), oldClass('2', 'WIA2004', 'OCC 1', 16), oldClass('2', 'WIA2004', 'OCC 2', 17)],
      1234
    );
    route = (url) => {
      if (isSearch(url) && searchCode(url) === 'WIA2004') throw new TypeError('offline');
      return okRoute(url);
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), true);
    const saved = store.timeeditTimetable;
    assert.ok(saved.fetchedAt > Date.now() - 5000);
    assert.equal(saved.partial, true);
    const forA = saved.classes.filter((c) => c.courseId === '1');
    const forB = saved.classes.filter((c) => c.courseId === '2');
    assert.equal(forA.length, 1);
    assert.equal(forA[0].startHour, 8);
    assert.equal(forA[0].occ, 'OCC 1');
    assert.equal(forB.length, 1);
    assert.equal(forB[0].startHour, 16);
    assert.deepEqual(saved.missing, [{ courseCode: 'WIA2004', why: 'fetch-failed' }]);
  });

  test('f2. a partly failed first run saves the real time and is flagged partial', async () => {
    route = (url) => {
      if (isSearch(url) && searchCode(url) === 'WIA2004') throw new TypeError('offline');
      return okRoute(url);
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), true);
    const saved = store.timeeditTimetable;
    assert.ok(saved.fetchedAt <= Date.now() && saved.fetchedAt > Date.now() - 5000);
    assert.equal(saved.partial, true);
  });

  test('f3. a fully successful run is not flagged partial', async () => {
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), true);
    assert.ok(!store.timeeditTimetable.partial);
  });

  test('f4. Wednesday: the Monday lecture and the Wednesday tutorial of this week are both saved', async () => {
    const fs = require('fs');
    const path = require('path');
    const fixture = fs.readFileSync(path.join(__dirname, 'ri-wia2003-2026-s1.json'), 'utf8');
    route = (url) => (isSearch(url) ? reply(200, searchHtml('WIA2003', '111')) : reply(200, fixture));
    const offset = new Date(2027, 0, 13, 12).getTime() - Date.now();
    assert.equal(await withNow(offset, () => TimeEditFetcher.refreshIfDue([A], OCCS)), true);
    const classes = store.timeeditTimetable.classes;
    assert.ok(classes.some((c) => c.typeLabel === 'LEC' && c.dayIndex === 1 &&c.startHour === 14 && c.endHour === 16), 'Monday LEC missing');
    assert.ok(classes.some((c) => c.typeLabel === 'TUT' && c.dayIndex === 3 &&c.startHour === 15 && c.endHour === 16), 'Wednesday TUT missing');
  });

  test('g. empty reservations: same-OCC classes kept, other-OCC classes dropped', async () => {
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1'), oldClass('1', 'WIA2003', 'OCC 2', 16)]);
    route = (url) => (isSearch(url) ? okRoute(url) : reply(200, emptyReply));
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), true);
    const classes = store.timeeditTimetable.classes;
    assert.equal(classes.length, 1);
    assert.equal(classes[0].occ, 'OCC 1');
    assert.equal(classes[0].room, 'OLD');
    assert.ok(store.timeeditTimetable.fetchedAt > 1000);
  });

  test('h. reply missing the Activity header: bad-reply, same-OCC classes kept', async () => {
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    route = (url) => {
      if (isSearch(url)) return okRoute(url);
      if (riId(url) === '111') return reply(200, goodReply('WIA2003', '1', ['Module Offering', 'Room']));
      return okRoute(url);
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), true);
    const saved = store.timeeditTimetable;
    assert.deepEqual(saved.missing, [{ courseCode: 'WIA2003', why: 'bad-reply' }]);
    const forA = saved.classes.filter((c) => c.courseId === '1');
    assert.equal(forA.length, 1);
    assert.equal(forA[0].room, 'OLD');
    assert.equal(saved.classes.filter((c) => c.courseId === '2').length, 1);
  });

  test('i. opaque redirect: signed out, saved data unchanged', async () => {
    const saved = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    store.timeeditTimetable = saved;
    route = () => ({ type: 'opaqueredirect', status: 0, ok: false });
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    assert.equal(store.timeeditTimetable, saved);
    assert.equal(store.timeeditStatus.status, 'signed-out');
  });

  test('j. same-args calls share one run; a different course list runs once more afterwards', async () => {
    route = okRoute;
    const [r1, r2] = await Promise.all([TimeEditFetcher.refreshIfDue([A], OCCS), TimeEditFetcher.refreshIfDue([A], OCCS)]);
    assert.equal(r1, true);
    assert.equal(r2, true);
    assert.equal(calls.length, 2);

    calls.length = 0;
    store = {};
    await Promise.all([TimeEditFetcher.refreshIfDue([A], OCCS), TimeEditFetcher.refreshIfDue([B], OCCS)]);
    const searches = calls.filter(isSearch).map(searchCode);
    assert.deepEqual(searches, ['WIA2003', 'WIA2004']);
    assert.equal(store.timeeditTimetable.courseKey, TimeEditFetcher.courseKey([B], OCCS));
  });

  test('k. fresh saved data with the same courses: no requests', async () => {
    const saved = { fetchedAt: Date.now(), courseKey: TimeEditFetcher.courseKey([A], OCCS), classes: [], missing: [] };
    store.timeeditTimetable = saved;
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    assert.equal(calls.length, 0);
    assert.equal(store.timeeditTimetable, saved);
  });

  test('l. a search page that only prints "TE Auth on" is not a login page', async () => {
    route = () => reply(200, '<html><body><p>TE Auth on</p><p>No matches</p></body></html>');
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), false);
    assert.notEqual(store.timeeditStatus && store.timeeditStatus.status, 'signed-out');
  });

  test('m. one course not in TimeEdit while another succeeds keeps its same-OCC saved classes', async () => {
    store.timeeditTimetable = prevData([oldClass('2', 'WIA2004', 'OCC 1', 16), oldClass('2', 'WIA2004', 'OCC 2', 17)]);
    route = (url) => {
      if (isSearch(url) && searchCode(url) === 'WIA2004') return reply(200, '<html><body>No matches</body></html>');
      return okRoute(url);
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), true);
    const forB = store.timeeditTimetable.classes.filter((c) => c.courseId === '2');
    assert.equal(forB.length, 1);
    assert.equal(forB[0].occ, 'OCC 1');
    assert.deepEqual(store.timeeditTimetable.missing, [{ courseCode: 'WIA2004', why: 'not-found' }]);
  });

  test('n. every course not found: not-found status with courseKey, data unchanged, no repeat for 24h', async () => {
    const saved = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    store.timeeditTimetable = saved;
    route = () => reply(200, '<html><body>No matches</body></html>');
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), false);
    assert.equal(store.timeeditTimetable, saved);
    assert.equal(store.timeeditStatus.status, 'not-found');
    assert.equal(store.timeeditStatus.courseKey, TimeEditFetcher.courseKey([A, B], OCCS));
    calls.length = 0;
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), false);
    assert.equal(calls.length, 0);

    // after 24h and a minute it looks again
    await withNow(DAY + 60 * 1000, () => TimeEditFetcher.refreshIfDue([A, B], OCCS));
    assert.ok(calls.length > 0);

    // a changed course list bypasses the not-found guard
    calls.length = 0;
    await TimeEditFetcher.refreshIfDue([A], OCCS);
    assert.ok(calls.length > 0);

    // so does force
    calls.length = 0;
    await TimeEditFetcher.refreshIfDue([A, B], OCCS, { force: true });
    assert.ok(calls.length > 0);
  });

  test('n2. not-found, then a later successful run (forced, or after 24h) saves data and status ok', async () => {
    route = () => reply(200, '<html><body>No matches</body></html>');
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    assert.equal(store.timeeditStatus.status, 'not-found');
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS, { force: true }), true);
    assert.equal(store.timeeditStatus.status, 'ok');
    assert.equal(store.timeeditTimetable.classes.length, 1);

    store = {};
    route = () => reply(200, '<html><body>No matches</body></html>');
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    route = okRoute;
    assert.equal(await withNow(DAY + 60 * 1000, () => TimeEditFetcher.refreshIfDue([A], OCCS)), true);
    assert.equal(store.timeeditStatus.status, 'ok');
    assert.ok(store.timeeditTimetable.classes.length > 0);
  });

  test('o. a partial run saves the real time and is retried about an hour later, not before', async () => {
    store.timeeditTimetable = { fetchedAt: Date.now(), courseKey: 'old', classes: [], missing: [] };
    route = (url) => {
      if (isSearch(url) && searchCode(url) === 'WIA2004') throw new TypeError('offline');
      return okRoute(url);
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), true);
    const saved = store.timeeditTimetable;
    assert.ok(saved.fetchedAt <= Date.now() && saved.fetchedAt > Date.now() - 5000);
    assert.equal(saved.partial, true);

    calls.length = 0;
    await withNow(30 * 60 * 1000, () => TimeEditFetcher.refreshIfDue([A, B], OCCS));
    assert.equal(calls.length, 0);

    await withNow(61 * 60 * 1000, () => TimeEditFetcher.refreshIfDue([A, B], OCCS));
    assert.ok(calls.length > 0);
  });

  test('o2. a full run is not refetched before 24h, and is after 24h and a minute', async () => {
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), true);
    calls.length = 0;
    await withNow(HOUR * 2, () => TimeEditFetcher.refreshIfDue([A], OCCS));
    assert.equal(calls.length, 0);
    await withNow(DAY + 60 * 1000, () => TimeEditFetcher.refreshIfDue([A], OCCS));
    assert.ok(calls.length > 0);
  });

  test('p. rows present but unparseable: bad-reply, not empty', async () => {
    const bad = JSON.stringify({
      columnheaders: HEADERS,
      reservations: [{ id: 'x1', startdate: '2026-03-02', starttime: '08:00', endtime: '10:00', columns: ['WIA2003/2025/S1/1', 'Lecture', 'DK1'] }],
    });
    route = (url) => {
      if (isSearch(url)) return okRoute(url);
      return riId(url) === '111' ? reply(200, bad) : okRoute(url);
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], OCCS), true);
    assert.deepEqual(store.timeeditTimetable.missing, [{ courseCode: 'WIA2003', why: 'bad-reply' }]);
  });

  test('q. new semester while signed out: saved classes of unlisted courses are pruned, fetchedAt unchanged', async () => {
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1'), oldClass('9', 'WIA1111', 'OCC 1')], 4321);
    route = (url) => reply(412, '');
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), false);
    const saved = store.timeeditTimetable;
    assert.deepEqual(saved.classes.map((c) => c.courseId), ['1']);
    assert.equal(saved.fetchedAt, 4321);
    assert.equal(saved.courseKey, null);
    assert.equal(store.timeeditStatus.status, 'signed-out');
  });

  test('q2. OCC changed while signed out: old-OCC classes pruned, fetchedAt unchanged, courseKey nulled', async () => {
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1')], 4321);
    route = (url) => (isSearch(url) ? okRoute(url) : reply(412, ''));
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '2' }), false);
    const saved = store.timeeditTimetable;
    assert.deepEqual(saved.classes, []);
    assert.equal(saved.fetchedAt, 4321);
    assert.equal(saved.courseKey, null);
    assert.equal(store.timeeditStatus.status, 'signed-out');
  });

  test('s1. OCC changed and changed back while signed out: the pruned record is not fresh, the next run refetches', async () => {
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '1' }), true);
    assert.equal(store.timeeditTimetable.classes.length, 1);
    assert.equal(store.timeeditTimetable.classes[0].occ, 'OCC 1');

    route = (url) => (isSearch(url) ? okRoute(url) : reply(412, ''));
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '2' }), false);
    assert.deepEqual(store.timeeditTimetable.classes, []);
    assert.equal(store.timeeditTimetable.courseKey, null);

    route = okRoute;
    calls.length = 0;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '1' }), true);
    assert.ok(calls.length > 0);
    assert.equal(store.timeeditTimetable.classes.length, 1);
    assert.equal(store.timeeditTimetable.classes[0].occ, 'OCC 1');
  });

  test('s2. the OCC map is read once per run: an edit mid-run does not split the key from the classes', async () => {
    const live = { 1: '1' };
    route = (url) => {
      if (isSearch(url)) return okRoute(url);
      live[1] = '2';
      return okRoute(url);
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A], live), true);
    const saved = store.timeeditTimetable;
    assert.equal(saved.courseKey, 'WIA2003:1');
    assert.ok(saved.classes.length > 0);
    assert.ok(saved.classes.every((c) => c.occ === 'OCC 1'));
  });

  test('s3. an OCC that still equals the sync guess is not fetched; one the user typed over the guess is', async () => {
    globalThis.OccTrust = { isGuessed: () => true, guessFor: () => '1' };
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '1' }), false);
    assert.equal(calls.length, 0);

    calls.length = 0;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '3' }), true);
    assert.ok(calls.length > 0);
    assert.equal(store.timeeditTimetable.courseKey, 'WIA2003:3');
  });

  test('s4. an OccTrust without guessFor falls back to isGuessed', async () => {
    globalThis.OccTrust = { isGuessed: () => true };
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '1' }), false);
    assert.equal(calls.length, 0);
  });

  test('s5. the OCC guess map is read once per run: a guess cleared mid-run changes nothing', async () => {
    let fetched = false;
    globalThis.OccTrust = { isGuessed: () => false, guessFor: (id) => (id === '1' && !fetched ? '1' : null) };
    route = (url) => {
      fetched = true;
      if (isSearch(url)) return reply(200, searchHtml(searchCode(url), IDS[searchCode(url)]));
      return reply(200, goodReply('WIA2004', '2'));
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], { 1: '1', 2: '2' }), true);
    const riCalls = calls.filter((u) => !isSearch(u));
    assert.equal(riCalls.length, 1);
    assert.equal(riId(riCalls[0]), '222');
    assert.equal(store.timeeditTimetable.courseKey, 'WIA2003:,WIA2004:2');
    assert.ok(store.timeeditTimetable.classes.every((c) => c.courseId === '2'));
  });

  test('s6. ri.json asks for 4 weeks back and a 16-week length', async () => {
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS), true);
    const ri = calls.filter((u) => !isSearch(u));
    assert.ok(ri.length > 0);
    assert.ok(ri.every((u) => u.includes('p=-4.w,16.w')));
  });

  test('s7. currentOcc reads the global courseOccs and ignores a guess', () => {
    try {
      globalThis.courseOccs = { 1: '01', 2: '3', 3: '' };
      assert.equal(TimeEditFetcher.currentOcc('1'), '1');
      assert.equal(TimeEditFetcher.currentOcc(2), '3');
      assert.equal(TimeEditFetcher.currentOcc('3'), '');
      assert.equal(TimeEditFetcher.currentOcc('9'), '');
      globalThis.OccTrust = { isGuessed: () => true, guessFor: (id) => (id === '2' ? '3' : null) };
      assert.equal(TimeEditFetcher.currentOcc('2'), '');
      assert.equal(TimeEditFetcher.currentOcc('1'), '1');
      delete globalThis.courseOccs;
      assert.equal(TimeEditFetcher.currentOcc('1'), '');
    } finally {
      delete globalThis.courseOccs;
    }
  });

  test('q3. a course that no longer has an OCC loses its saved classes on a non-ok run', async () => {
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1'), oldClass('2', 'WIA2004', 'OCC 1', 16)], 4321);
    route = (url) => (isSearch(url) ? okRoute(url) : reply(412, ''));
    assert.equal(await TimeEditFetcher.refreshIfDue([A, B], { 1: '1' }), false);
    assert.deepEqual(store.timeeditTimetable.classes.map((c) => c.courseId), ['1']);
  });

  test('q4. OCC typed as "01" is treated as 1: key and kept classes agree', async () => {
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1')]);
    route = (url) => (isSearch(url) ? okRoute(url) : reply(200, emptyReply));
    assert.equal(TimeEditFetcher.courseKey([A], { 1: '01' }), TimeEditFetcher.courseKey([A], { 1: '1' }));
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '01' }), true);
    const classes = store.timeeditTimetable.classes;
    assert.equal(classes.length, 1);
    assert.equal(classes[0].occ, 'OCC 1');
    assert.equal(classes[0].room, 'OLD');
  });

  test('q5. prune does not overwrite data another page saved mid-run', async () => {
    store.timeeditTimetable = prevData([oldClass('1', 'WIA2003', 'OCC 1')], 4321);
    const newer = { fetchedAt: 9999, courseKey: 'newer', classes: [oldClass('1', 'WIA2003', 'OCC 1')], missing: [] };
    route = (url) => {
      if (isSearch(url)) return okRoute(url);
      store.timeeditTimetable = newer;
      return reply(412, '');
    };
    assert.equal(await TimeEditFetcher.refreshIfDue([A], { 1: '2' }), false);
    assert.equal(store.timeeditTimetable, newer);
    assert.equal(newer.classes.length, 1);
  });

  test('r. an empty course list prunes nothing', async () => {
    const saved = prevData([oldClass('9', 'WIA1111', 'OCC 1')]);
    store.timeeditTimetable = saved;
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([], OCCS), false);
    assert.equal(store.timeeditTimetable, saved);
  });

  test('a forced call refreshes even when the data is fresh', async () => {
    store.timeeditTimetable = { fetchedAt: Date.now(), courseKey: TimeEditFetcher.courseKey([A], OCCS), classes: [], missing: [] };
    route = okRoute;
    assert.equal(await TimeEditFetcher.refreshIfDue([A], OCCS, { force: true }), true);
    assert.ok(calls.length > 0);
  });
});
