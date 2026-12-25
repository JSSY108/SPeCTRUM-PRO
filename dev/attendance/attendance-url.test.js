'use strict';
// Attendance code may only open attendance pages on SPeCTRUM and only post attendance
// forms back to them. Loads the real service worker and popup scripts into a vm context
// with a fake network. Nothing here touches a real host.
// ATT_WORKER_SRC overrides the worker source (used to show the tests fail on older code).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const EXT = path.join(__dirname, '..', '..', 'spectrum_extension');
const WORKER = process.env.ATT_WORKER_SRC || path.join(EXT, 'backend', 'background', 'background.js');
const WORKER_SRC = fs.readFileSync(WORKER, 'utf8');
const FETCHER_SRC = fs.readFileSync(path.join(EXT, 'backend', 'fetchers', 'attendance.js'), 'utf8');
const PROBE_SRC = fs.readFileSync(path.join(EXT, 'backend', 'attendance', 'live-probe.js'), 'utf8');

const MO = 'https://spectrum.um.edu.my';
const EVIL = 'https://evil.example';
const VIEW = `${MO}/mod/attendance/view.php?id=5`;
const TAKE = `${MO}/mod/attendance/attendance.php?sessid=42&sesskey=REALKEY123`;
const POST_URL = `${MO}/mod/attendance/attendance.php`;
const NOT_SPECTRUM = /does not point to SPeCTRUM/;

// Local noon, inside the 11:00 - 13:00 class window. Noon keeps the code's UTC date
// (todayStr) and its local hours on the same day.
const NOW = new Date(2027, 0, 13, 12, 0, 0).getTime();
class FakeDate extends Date {
  constructor(...args) { super(...(args.length ? args : [NOW])); }
  static now() { return NOW; }
}
const TODAY = new Date(NOW).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Fake network and pages
// ---------------------------------------------------------------------------

// `url` is the final URL after redirects, as real fetch reports it.
function response(url, body = '<html></html>') {
  return { ok: true, status: 200, type: 'basic', url, text: async () => body, json: async () => [] };
}

// routes: list of [match(url, method), reply(url)]. Every request is recorded first.
function network(routes = []) {
  const requests = [];
  const fetch = async (input, opts = {}) => {
    const url = String(input);
    const method = opts.method || 'GET';
    requests.push({ url, method, body: opts.body });
    for (const [match, reply] of routes) if (match(url, method)) return reply(url);
    return response(url);
  };
  return {
    fetch,
    requests,
    posts: () => requests.filter((r) => r.method === 'POST'),
    offSite: () => requests.filter((r) => new URL(r.url, MO).origin !== MO)
  };
}

const get = (url) => (u, m) => m === 'GET' && u === url;
const post = () => (_u, m) => m === 'POST';

const takeLink = (href) => `<tr><td>Class 11:00 - 13:00</td><td><a href="${href}">Submit attendance</a></td></tr>`;
const viewPage = (...hrefs) =>
  `<a href="${MO}/login/logout.php?sesskey=REALKEY123">Log out</a><table>${hrefs.map(takeLink).join('')}</table>`;
const formPage = (action) =>
  `<form action="${action}" method="post">` +
  '<input type="hidden" name="sessid" value="42">' +
  '<input type="hidden" name="sesskey" value="REALKEY123">' +
  '<input type="radio" id="s1" name="status" value="7"><label for="s1">Present</label>' +
  '<input type="radio" id="s2" name="status" value="8"><label for="s2">Absent</label>' +
  '</form>';

const RECORDED = () => response(`${MO}/mod/attendance/view.php?id=5`, 'Your attendance in this session has been recorded');
const ANY_EVIL = [(u) => u.startsWith(EVIL), (u) => response(u, formPage(`${EVIL}/collect`))];

// ---------------------------------------------------------------------------
// Service worker harness
// ---------------------------------------------------------------------------

function loadWorker(net, store = {}) {
  const data = {
    cachedCoursesData: [{ id: '10', name: 'WIA1002', code: 'WIA1002' }],
    cachedAttendances: [{
      id: 'att_10_5', courseId: '10', attUrl: VIEW,
      sessions: [{ isToday: true, dateKey: TODAY, time: '11:00 - 13:00' }]
    }],
    autoAttendanceEnabled: true,
    ...store
  };
  const listeners = [];
  const ev = { addListener() {} };
  const area = (o) => ({
    async get(keys) {
      const out = { ...keys };
      for (const k of Object.keys(keys)) if (k in o) out[k] = o[k];
      return out;
    },
    async set(v) { Object.assign(o, v); },
    async remove() {}
  });
  const chrome = {
    runtime: {
      onInstalled: ev, onStartup: ev, onMessage: { addListener: (fn) => listeners.push(fn) },
      getURL: (x) => x, sendMessage() {}
    },
    storage: { local: area(data), session: area({}), onChanged: ev },
    alarms: { onAlarm: ev, get: async () => null, create: async () => {}, clear: async () => {} },
    notifications: { onClicked: ev, create() {} },
    commands: { onCommand: ev },
    tabs: { onUpdated: ev, onRemoved: ev } // timeedit-reconnect.js registers these at load
  };
  const ctx = vm.createContext({
    chrome, fetch: net.fetch, console: { log() {}, warn() {}, error() {} },
    // Timers are not needed here and would keep the test process alive.
    setTimeout: () => 0, clearTimeout() {},
    URL, URLSearchParams, AbortSignal, TextDecoder, Date: FakeDate
  });
  // Like the real worker: imports resolve from the worker's folder and share its global scope.
  ctx.importScripts = (...names) => {
    for (const name of names) {
      const file = path.join(EXT, 'backend', 'background', name);
      vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
    }
  };
  vm.runInContext(WORKER_SRC, ctx);
  return {
    ctx,
    data,
    call: (code) => vm.runInContext(code, ctx),
    send: (message) => new Promise((resolve) => { for (const fn of listeners) fn(message, {}, resolve); })
  };
}

async function runDaemon(net, store) {
  const worker = loadWorker(net, store);
  const result = await worker.call('runBackgroundAttendanceCheck()');
  assert.equal(result.success, true, 'daemon run did not finish');
  assert.ok(net.requests.some((r) => r.url === VIEW), 'the genuine attendance page was not read');
  return result;
}

const submit = (worker, url) => worker.call(`submitAttendance(${JSON.stringify(url)}, '7', 'REALKEY123', '', 'WIA1002')`);

// ---------------------------------------------------------------------------
// Service worker
// ---------------------------------------------------------------------------

test('C1 an off-site take link on a genuine page is never requested', async () => {
  const net = network([ANY_EVIL, [get(VIEW), (u) => response(u, viewPage(`${EVIL}/attendance.php?sessid=1`))]]);
  await runDaemon(net);
  assert.deepEqual(net.offSite(), []);
  assert.deepEqual(net.posts(), []);
});

test('C2 a form that posts to another SPeCTRUM page is not submitted', async () => {
  const net = network([
    [get(VIEW), (u) => response(u, viewPage(TAKE))],
    [get(TAKE), (u) => response(u, formPage(`${MO}/user/some-action.php`))]
  ]);
  await runDaemon(net);
  assert.ok(net.requests.some((r) => r.url === TAKE), 'the take page was not read');
  assert.deepEqual(net.posts(), []);
});

test('C3 an off-site takeUrl already in the cache is neither fetched nor posted to', async () => {
  const net = network([ANY_EVIL]);
  const ok = await submit(loadWorker(net), `${EVIL}/attendance.php?sessid=1`);
  assert.deepEqual(net.requests, []);
  assert.equal(ok, false);
});

test('C3 the daemon sends nothing off-site for a cached off-site activeSession', async () => {
  const net = network([ANY_EVIL]);
  const worker = loadWorker(net, {
    cachedAttendances: [{
      id: 'att_10_5', courseId: '10', attUrl: VIEW,
      activeSession: { takeUrl: `${EVIL}/attendance.php?sessid=1`, sessid: '1', presentStatusId: '7', time: '11:00 - 13:00' },
      sessions: [{ isToday: true, dateKey: TODAY, time: '11:00 - 13:00' }]
    }]
  });
  await worker.call('runBackgroundAttendanceCheck()');
  assert.deepEqual(net.offSite(), []);
  assert.deepEqual(net.posts(), []);
});

function genuineRoutes(...viewLinks) {
  return [
    ANY_EVIL,
    [get(VIEW), (u) => response(u, viewPage(...viewLinks))],
    [get(TAKE), (u) => response(u, formPage(POST_URL))],
    [post(), () => response(VIEW, 'ok')]
  ];
}

function assertOneGenuinePost(net) {
  assert.equal(net.posts().length, 1);
  const [sent] = net.posts();
  assert.equal(sent.url, POST_URL);
  const form = new URLSearchParams(sent.body);
  assert.equal(form.get('sesskey'), 'REALKEY123');
  assert.equal(form.get('status'), '7');
  assert.equal(form.get('sessid'), '42');
}

test('C4 a normal attendance page and form give exactly one POST', async () => {
  const net = network(genuineRoutes(TAKE.replace('&', '&amp;')));
  const result = await runDaemon(net);
  assertOneGenuinePost(net);
  assert.equal(result.newlySubmitted, 1);
});

test('C5 an off-site link before the genuine one does not hide the genuine session', async () => {
  const net = network(genuineRoutes(`${EVIL}/attendance.php?sessid=1`, TAKE));
  const result = await runDaemon(net);
  assert.deepEqual(net.offSite(), []);
  assertOneGenuinePost(net);
  assert.equal(result.newlySubmitted, 1);
});

test('C7 SUBMIT_ATTENDANCE_FORM with an off-site formAction and a PIN sends nothing', async () => {
  const net = network([ANY_EVIL]);
  const reply = await loadWorker(net).send({
    type: 'SUBMIT_ATTENDANCE_FORM',
    formAction: `${EVIL}/collect`,
    takeUrl: TAKE,
    fields: { sessid: '42', sesskey: 'REALKEY123', status: '7', studentpassword: '1234' }
  });
  assert.deepEqual(net.posts(), []);
  assert.deepEqual(net.requests, []);
  assert.equal(reply.success, false);
});

test('a genuine take page that redirects to view.php still counts as recorded', async () => {
  const net = network([[get(TAKE), RECORDED]]);
  assert.equal(await submit(loadWorker(net), TAKE), true);
  assert.deepEqual(net.posts(), []);
});

test('a cached off-site attUrl is never requested by the daemon', async () => {
  const net = network([ANY_EVIL]);
  const worker = loadWorker(net, {
    cachedAttendances: [{
      id: 'att_10_5', courseId: '10', attUrl: `${EVIL}/mod/attendance/view.php?id=5`,
      sessions: [{ isToday: true, dateKey: TODAY, time: '11:00 - 13:00' }]
    }]
  });
  await worker.call('runBackgroundAttendanceCheck()');
  assert.deepEqual(net.offSite(), []);
});

test('an attendance page that ends up off-site is not followed', async () => {
  const net = network([[get(VIEW), () => response(`${EVIL}/page`, viewPage(TAKE))]]);
  await runDaemon(net);
  assert.ok(!net.requests.some((r) => r.url === TAKE), 'a link from an off-site page was followed');
  assert.deepEqual(net.posts(), []);
});

test('a take page that ends up off-site is not submitted', async () => {
  const offSiteTake = [get(TAKE), () => response(`${EVIL}/page`, formPage(POST_URL))];
  const scan = network([[get(VIEW), (u) => response(u, viewPage(TAKE))], offSiteTake]);
  await runDaemon(scan);
  assert.deepEqual(scan.posts(), []);

  const direct = network([offSiteTake]);
  assert.equal(await submit(loadWorker(direct), TAKE), false);
  assert.deepEqual(direct.posts(), []);
});

// ---------------------------------------------------------------------------
// Address table
// ---------------------------------------------------------------------------

const REFUSED = [
  'https://spectrum.um.edu.my.evil.example/mod/attendance/attendance.php?sessid=1',
  'http://spectrum.um.edu.my/mod/attendance/attendance.php?sessid=1',
  '//evil.example/mod/attendance/attendance.php?sessid=1',
  'https://user@spectrum.um.edu.my/mod/attendance/attendance.php?sessid=1',
  'https://spectrum.um.edu.my@evil.example/mod/attendance/attendance.php?sessid=1',
  `${MO}/pluginfile.php/1/x/attendance.php`,
  'javascript:alert(1)',
  `${MO}/mod/attendance/index.php?id=5`,
  ''
];
const ACCEPTED = [
  ['attendance.php?sessid=1&amp;sesskey=x', `${POST_URL}?sessid=1&sesskey=x`],
  ['/mod/attendance/attendance.php?sessid=2&sesskey=y', `${POST_URL}?sessid=2&sesskey=y`]
];

test('C6 view.php is readable but is not a form target', () => {
  const worker = loadWorker(network());
  const popup = vm.createContext({ URL });
  vm.runInContext(FETCHER_SRC, popup);
  const arg = JSON.stringify(VIEW);
  assert.equal(worker.call(`workerAttendanceUrl(${arg}, WORKER_ATT_PAGES)`), VIEW);
  assert.equal(worker.call(`workerAttendanceUrl(${arg}, WORKER_ATT_FORM_PAGES)`), '');
  assert.equal(vm.runInContext(`spectrumAttendanceUrl(${arg}, SPECTRUM_ATT_PAGES)`, popup), VIEW);
  assert.equal(vm.runInContext(`spectrumAttendanceUrl(${arg}, SPECTRUM_ATT_FORM_PAGES)`, popup), '');
});

test('C6 both address helpers give the same answers', () => {
  const worker = loadWorker(network());
  const popup = vm.createContext({ URL });
  vm.runInContext(FETCHER_SRC, popup);
  for (const [workerList, popupList] of [['WORKER_ATT_PAGES', 'SPECTRUM_ATT_PAGES'], ['WORKER_ATT_FORM_PAGES', 'SPECTRUM_ATT_FORM_PAGES']]) {
    const rows = [...REFUSED.map((raw) => [raw, '']), ...ACCEPTED];
    for (const [raw, expected] of rows) {
      const arg = JSON.stringify(raw);
      assert.equal(worker.call(`workerAttendanceUrl(${arg}, ${workerList})`), expected, `worker, ${workerList}: ${raw}`);
      assert.equal(vm.runInContext(`spectrumAttendanceUrl(${arg}, ${popupList})`, popup), expected, `popup, ${popupList}: ${raw}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Popup (live-probe.js)
// ---------------------------------------------------------------------------

// Stand-in for DOMParser that knows just the selectors parseAttendanceFormDetails uses
// on formPage().
function fakeDom(html) {
  const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];
  const inputs = (html.match(/<input[^>]*>/g) || []).map((tag) => ({
    type: attr(tag, 'type'), name: attr(tag, 'name'), value: attr(tag, 'value'), id: attr(tag, 'id'),
    closest: () => null
  }));
  const status = inputs.filter((i) => i.name === 'status');
  const formTag = (html.match(/<form[^>]*>/) || [])[0];
  const label = (sel) => {
    const id = (sel.match(/^label\[for="([^"]+)"\]$/) || [])[1];
    const text = id && (html.match(new RegExp(`<label for="${id}">([^<]*)</label>`)) || [])[1];
    return text ? { textContent: text } : null;
  };
  const form = formTag && {
    getAttribute: (n) => attr(formTag, n),
    querySelector: (sel) => (sel === 'input[name="status"]' ? status[0] || null : label(sel)),
    querySelectorAll: (sel) => (sel === 'input[type="hidden"]' ? inputs.filter((i) => i.type === 'hidden') : status)
  };
  const anchors = [...html.matchAll(/<a\s([^>]*)>([^<]*)<\/a>/g)].map(([, attrs, text]) => ({
    getAttribute: (n) => attr(` ${attrs}`, n),
    textContent: text,
    classList: { contains: () => false }
  }));
  const takes = anchors.filter((a) => /(attendance|take)\.php\?sessid=/.test(a.getAttribute('href')));
  return {
    title: '',
    querySelector(sel) {
      if (sel.startsWith('a[')) return takes[0] || null;
      if (sel.startsWith('form[action')) return form || null;
      if (sel.includes('input[name="status"]')) return status[0] || null;
      return label(sel);
    },
    querySelectorAll: (sel) => {
      if (sel === 'a') return anchors;
      if (sel.startsWith('a[')) return takes;
      return sel === 'form' && form ? [form] : [];
    }
  };
}

function loadPopup(net) {
  const ctx = vm.createContext({
    URL, URLSearchParams, Date: FakeDate, console: { log() {} },
    performance, formatDateKey: () => TODAY,
    SPECTRUM_ORIGIN: MO,
    logDiag() {},
    fetchWithTimeout: net.fetch,
    DOMParser: class { parseFromString(html) { return fakeDom(html); } }
  });
  vm.runInContext(FETCHER_SRC, ctx);
  vm.runInContext(PROBE_SRC, ctx);
  return ctx;
}

test('C8 parseAttendanceFormDetails refuses an off-site takeUrl without fetching', async () => {
  const net = network([ANY_EVIL]);
  await assert.rejects(loadPopup(net).parseAttendanceFormDetails(`${EVIL}/attendance.php?sessid=1`), NOT_SPECTRUM);
  assert.deepEqual(net.requests, []);
});

test('C8 a genuine form is parsed (control for the off-site action case)', async () => {
  const net = network([[get(TAKE), (u) => response(u, formPage(POST_URL))]]);
  const parsed = await loadPopup(net).parseAttendanceFormDetails(TAKE);
  assert.equal(parsed.formAction, POST_URL);
  assert.equal(parsed.presentValue, '7');
});

test('C8 an off-site form action is reported as formNotFound', async () => {
  const net = network([ANY_EVIL, [get(TAKE), (u) => response(u, formPage(`${EVIL}/collect`))]]);
  const parsed = await loadPopup(net).parseAttendanceFormDetails(TAKE);
  assert.equal(parsed.formNotFound, true);
  assert.equal(parsed.formAction, undefined);
  assert.deepEqual(net.offSite(), []);
  assert.deepEqual(net.posts(), []);
});

test('C8 an expired session still gives loginRequired', async () => {
  const net = network([[get(TAKE), () => response(`${MO}/login/index.php`, '<form id="login"></form>')]]);
  const parsed = await loadPopup(net).parseAttendanceFormDetails(TAKE);
  assert.equal(parsed.loginRequired, true);
});

test('C8 submitAttendanceDirect refuses an off-site URL without fetching', async () => {
  const net = network([ANY_EVIL]);
  const ok = await loadPopup(net).submitAttendanceDirect(`${EVIL}/attendance.php?sessid=1`, '7', 'REALKEY123', '1234');
  assert.equal(ok, false);
  assert.deepEqual(net.requests, []);
});

test('C8 an expired session that lands on Microsoft sign-in gives loginRequired', async () => {
  const signIn = 'https://login.microsoftonline.com/common/oauth2/authorize';
  const net = network([[get(TAKE), () => response(signIn, '<input id="username">')]]);
  const parsed = await loadPopup(net).parseAttendanceFormDetails(TAKE);
  assert.equal(parsed.loginRequired, true);
});

test('C8 a page that ends up off-site is refused', async () => {
  const net = network([[get(TAKE), () => response(`${EVIL}/page`, formPage(POST_URL))]]);
  await assert.rejects(loadPopup(net).parseAttendanceFormDetails(TAKE), NOT_SPECTRUM);
});

test('C8 a scheme-without-slashes address is only ever requested from SPeCTRUM', async () => {
  for (const raw of ['https:evil.example/attendance.php?sessid=1', 'https:/evil.example/attendance.php?sessid=1']) {
    for (const run of [(p) => p.parseAttendanceFormDetails(raw), (p) => p.probeCourseAttendanceLive('10', raw, '')]) {
      const net = network();
      // The form reader takes attendance pages only, so it may refuse without requesting.
      await run(loadPopup(net)).catch((e) => assert.match(e.message, NOT_SPECTRUM));
      for (const r of net.requests) assert.ok(r.url.startsWith(`${MO}/`), `requested ${r.url}`);
    }
  }
});

test('C8 an off-site nested link is skipped for the genuine one', async () => {
  const links = `<a href="${EVIL}/attendance.php?sessid=1">Submit attendance</a><a href="${TAKE}">Submit attendance</a>`;
  const net = network([
    ANY_EVIL,
    [get(VIEW), (u) => response(u, links)],
    [get(TAKE), (u) => response(u, formPage(POST_URL))]
  ]);
  const parsed = await loadPopup(net).parseAttendanceFormDetails(VIEW);
  assert.equal(parsed.formAction, POST_URL);
  assert.deepEqual(net.offSite(), []);
});

test('C8 the live probe skips an off-site take link and refuses an off-site page', async () => {
  const links = `<a href="${EVIL}/attendance.php?sessid=1">Submit attendance</a><a href="${TAKE}">Submit attendance</a>`;
  const net = network([[get(VIEW), (u) => response(u, links)]]);
  const found = await loadPopup(net).probeCourseAttendanceLive('10', VIEW, '');
  assert.equal(found.takeUrl, TAKE);

  const offSite = network([ANY_EVIL]);
  const refused = await loadPopup(offSite).probeCourseAttendanceLive('10', `${EVIL}/view.php`, '');
  assert.equal(refused.refused, true);
  assert.deepEqual(offSite.requests, []);
});

test('a refused address is reported, not shown as "not open yet"', async () => {
  const popup = loadPopup(network());
  const alerts = [];
  Object.assign(popup, {
    alert: (m) => alerts.push(m), findAttendanceForButton: () => null,
    courseOccs: {}, defaultOcc: '', setTimeout: () => 0
  });
  const btn = { dataset: { courseId: '10', attUrl: `${EVIL}/view.php` }, innerHTML: 'Attend', disabled: false, style: {} };
  await popup.handleDirectAttendanceTake(btn);
  assert.equal(alerts.length, 1);
  assert.match(alerts[0], NOT_SPECTRUM);
  assert.equal(btn.innerHTML, 'Attend');
});

// ---------------------------------------------------------------------------
// Poisoned cache records, on-page auto-submit, secrets in logs
// ---------------------------------------------------------------------------

const src = (rel) => fs.readFileSync(path.join(EXT, rel), 'utf8').replace(/\r\n/g, '\n');
// One function cut out of a file whose other code needs a real page.
const cut = (text, from, to) => {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} found`);
  return text.slice(start, end + to.length);
};

const POISON = [
  `${EVIL}/mod/attendance/view.php?id=5`,
  'https://spectrum.um.edu.my.evil.example/mod/attendance/view.php?id=5',
  'https:evil.example/mod/attendance/view.php?id=5',
  `${EVIL}/mod/attendance/view.php?x=spectrum.um.edu.my`,
  `${MO}/user/edit.php?x=/mod/attendance/view.php`,
  'http://spectrum.um.edu.my/mod/attendance/view.php?id=5'
];
const RELATIVE = ['view.php?id=5', '/mod/attendance/view.php?id=5'];

function sanitize(list) {
  const ctx = vm.createContext({ URL, formatDateKey: () => TODAY, logDiag() {} });
  vm.runInContext(FETCHER_SRC, ctx);
  vm.runInContext(cut(src('frontend/preferences/preferences-and-consent.js'),
    'function sanitizeAttendances(list)', 'return dedupedList;\n  }'), ctx);
  return ctx.sanitizeAttendances(list);
}

test('cache: a record with a planted attUrl is dropped', () => {
  for (const attUrl of POISON) assert.equal(sanitize([{ courseId: '10', attUrl }]).length, 0, attUrl);
});

test('cache: genuine, relative and address-less records are kept', () => {
  for (const attUrl of [VIEW, ...RELATIVE, '', undefined]) {
    assert.equal(sanitize([{ courseId: '10', attUrl }]).length, 1, String(attUrl));
  }
});

test('cache: a planted takeUrl clears the open session only', () => {
  for (const takeUrl of [...POISON, VIEW]) {
    const [att] = sanitize([{ courseId: '10', attUrl: VIEW, activeSession: { takeUrl } }]);
    assert.equal(att.activeSession, null, takeUrl);
  }
  const [att] = sanitize([{ courseId: '10', attUrl: VIEW, activeSession: { takeUrl: TAKE } }]);
  assert.equal(att.activeSession.takeUrl, TAKE);
});

function loadCards() {
  const ctx = vm.createContext({
    URL, Date: FakeDate, formatDateKey: () => TODAY, t: (_a, k) => k,
    popupEscapeHtml: (x) => String(x), popupCleanSingleCourseCode: (x) => x, cleanOccNumber: (x) => x,
    courseOccs: {}, defaultOcc: '1', MINI_ICONS: {}, getAttendanceTypeInfo: () => ({})
  });
  vm.runInContext(FETCHER_SRC, ctx);
  vm.runInContext(src('frontend/activities/attendance-cards.js'), ctx);
  return ctx;
}

test('cards: no link or data attribute carries a planted address', () => {
  const cards = loadCards();
  for (const bad of POISON) {
    const att = { id: 'a', courseId: '10', courseCode: 'WIA1002', attUrl: bad, activeSession: { takeUrl: bad } };
    for (const extra of [{}, { isLive: true }, { isVerified: true }]) {
      const html = JSON.stringify(cards.popupComputeAttendanceCardViewModel(att, { takeUrl: bad, attPageUrl: bad, ...extra }));
      assert.ok(!html.includes(bad), `${bad} in card`);
    }
    assert.ok(!cards.resolveAttendanceView5Url(att).includes(bad.split('?')[0] + '?'), bad);
  }
  assert.equal(cards.resolveAttendanceView5Url({ attUrl: 'view.php?id=5' }), `${VIEW}&view=5`);
});

test('openers: a planted takeUrl opens the SPeCTRUM home page instead', async () => {
  for (const [takeUrl, opened] of [[`${EVIL}/attendance.php`, MO], [TAKE, TAKE]]) {
    for (const parsed of [{ formNotFound: true }, { presentValue: '7', fields: {} }]) {
      const tabs = [];
      const ctx = vm.createContext({
        URL, logDiag() {}, alert() {}, confirm: () => true,
        parseAttendanceFormDetails: async () => parsed,
        submitAttendanceDirect: async () => false,
        chrome: {
          tabs: { create: (o) => tabs.push(o.url) },
          runtime: { sendMessage: (_m, cb) => cb({ success: false }) }
        }
      });
      vm.runInContext(FETCHER_SRC, ctx);
      vm.runInContext(src('backend/attendance/auto-take-and-submit.js'), ctx);
      await ctx.submitCourseAttendance({ activeSession: { takeUrl } });
      assert.deepEqual(tabs, [opened]);
    }
  }
});

test('form reader: only attendance pages are read', async () => {
  const other = `${MO}/user/edit.php?id=1`;
  const net = network();
  await assert.rejects(loadPopup(net).parseAttendanceFormDetails(other), NOT_SPECTRUM);
  assert.deepEqual(net.requests, []);
  const moved = network([[get(TAKE), () => response(other, formPage(POST_URL))]]);
  await assert.rejects(loadPopup(moved).parseAttendanceFormDetails(TAKE), NOT_SPECTRUM);
});

async function onPage(href, { action = null, formaction = null } = {}) {
  const result = { clicked: 0, checked: false, lookups: 0 };
  const attrs = (values) => ({ getAttribute: (n) => (n in values ? values[n] : null) });
  const radio = { id: 's1', closest: () => null, dispatchEvent() {}, set checked(v) { result.checked = v; } };
  const button = { ...attrs(formaction === null ? {} : { formaction }), click: () => { result.clicked++; } };
  const form = {
    ...attrs(action === null ? {} : { action }),
    querySelectorAll: (sel) => (sel.includes('formaction') ? (formaction === null ? [] : [button]) : [radio]),
    querySelector: (sel) => (sel.includes('submit') ? button : null)
  };
  const ctx = vm.createContext({
    URL, Event: class {}, setTimeout: (fn) => fn(), console: { log() {}, warn() {} },
    window: { location: { href } },
    document: {
      querySelector: (sel) => { if (sel.startsWith('label')) return { textContent: 'Present' }; result.lookups++; return form; },
      querySelectorAll: () => [], createElement: () => ({ style: {} }), body: { appendChild() {}, innerText: '' }
    },
    chrome: { storage: { local: { get: (_k, cb) => cb({ autoAttendanceEnabled: true }) } }, runtime: { sendMessage() {} } }
  });
  vm.runInContext(cut(src('frontend/content/content.js'),
    'async function handleAttendancePage()', '\n  // Auto-scroll and highlight module'), ctx);
  await ctx.handleAttendancePage();
  return result;
}

const ON_PAGE = `${MO}/mod/attendance/attendance.php?sessid=42`;

test('content script: genuine pages and form actions still auto-submit', async () => {
  for (const href of [ON_PAGE, `${MO}/mod/attendance/take.php?id=5`]) {
    for (const action of [null, '', 'attendance.php', POST_URL]) {
      assert.equal((await onPage(href, { action })).clicked, 1, `${href} ${action}`);
    }
  }
});

test('content script: other pages that mention attendance.php are left alone', async () => {
  for (const href of [
    `${MO}/page.php?x=/mod/attendance/attendance.php`,
    `${MO}/x/mod/attendance/attendance.php`,
    `${EVIL}/mod/attendance/attendance.php`,
    'http://spectrum.um.edu.my/mod/attendance/attendance.php'
  ]) {
    assert.deepEqual(await onPage(href), { clicked: 0, checked: false, lookups: 0 }, href);
  }
});

test('content script: a form or button that posts elsewhere is never touched', async () => {
  for (const bad of [`${EVIL}/collect`, `${MO}/user/edit.php`, `${MO}/mod/attendance/view.php?id=5`,
    'https:evil.example/attendance.php', '//evil.example/mod/attendance/attendance.php']) {
    for (const where of [{ action: bad }, { action: POST_URL, formaction: bad }]) {
      const r = await onPage(ON_PAGE, where);
      assert.equal(r.clicked, 0, JSON.stringify(where));
      assert.equal(r.checked, false, JSON.stringify(where));
    }
  }
});

const SECRETS = 'sesskey=SK9SECRET&qrpass=QR9SECRET&studentpassword=PIN9SECRET';

test('logs: popup diagnostics mask sesskey, qrpass and the PIN', () => {
  for (const [file, end] of [['popup/modules/utils.js', 'console.log(`[SPeCTRUM Pro] ${line}`);'],
    ['frontend/core/csp-diagnostics.js', 'console.log(`[SPeCTRUM Pro] ${line}`);']]) {
    const lines = [];
    const ctx = vm.createContext({ diagLogs: [], console: { log: (l) => lines.push(l) } });
    vm.runInContext(cut(src(file), 'function logDiag(', end) + '\n}', ctx);
    ctx.logDiag('X', `open ${TAKE}&${SECRETS}`, { studentpassword: 'PIN9SECRET', qrpass: 'QR9SECRET' });
    assert.ok(!/SECRET|REALKEY123/.test(lines.join()), lines.join());
  }
});

test('logs: the worker never prints or stores sesskey, qrpass or the PIN', async () => {
  const take = `${MO}/mod/attendance/attendance.php?sessid=42&${SECRETS}`;
  const ends = [
    [[get(take), () => response(`${MO}/login/index.php`)]],
    [[get(take), (u) => response(u, '<form><input type="radio" name="status" value="1"></form>')]],
    [[get(take), (u) => response(u, formPage(`${POST_URL}?${SECRETS}`))], [post(), () => response(`${VIEW}&${SECRETS}`, 'recorded')]]
  ];
  for (const [i, routes] of ends.entries()) {
    const worker = loadWorker(network(routes));
    const printed = [];
    for (const k of ['log', 'warn', 'error']) worker.ctx.console[k] = (...a) => printed.push(a.join(' '));
    await worker.call(`submitAttendance(${JSON.stringify(take)}, '${i === 1 ? '' : '7'}', 'REALKEY123', '', '')`);
    await worker.call(`appendBackgroundLog('X', ${JSON.stringify(SECRETS)}, { studentpassword: 'PIN9SECRET' })`);
    const all = printed.join() + JSON.stringify(worker.data.autoAttendanceLogs);
    assert.ok(!/SECRET|REALKEY123/.test(all), all);
    assert.ok(all.includes('sessid'), 'the session is still identified');
  }
});
