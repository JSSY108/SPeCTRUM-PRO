'use strict';
// Tests for auto-attendance being off by default on new installs only.
// Loads backend/background/background.js into a vm context with a stubbed chrome API.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const EXT = path.join(__dirname, '..', '..', 'spectrum_extension');
const WORKER = path.join(EXT, 'backend', 'background', 'background.js');
const SOURCE = fs.readFileSync(WORKER, 'utf8');
const CONTENT = fs.readFileSync(path.join(EXT, 'frontend', 'content', 'content.js'), 'utf8');
const NOW = 1_800_000_000_000;

// Any member we did not stub is a safe no-op that resolves to undefined.
function noopProxy() {
  const fn = () => Promise.resolve(undefined);
  return new Proxy(fn, {
    get: (_t, prop) => (prop === 'then' ? undefined : noopProxy()),
    apply: () => Promise.resolve(undefined)
  });
}

// A tiny chrome.storage area. `failKey` makes a string or array get naming it throw.
function makeArea(data, failKey) {
  return {
    async get(keys) {
      if (keys == null) return { ...data };
      if (typeof keys === 'string') {
        if (keys === failKey) throw new Error('storage failure');
        return keys in data ? { [keys]: data[keys] } : {};
      }
      if (Array.isArray(keys)) {
        if (keys.includes(failKey)) throw new Error('storage failure');
        const out = {};
        for (const k of keys) if (k in data) out[k] = data[k];
        return out;
      }
      const out = { ...keys };
      for (const k of Object.keys(keys)) if (k in data) out[k] = data[k];
      return out;
    },
    async set(obj) { Object.assign(data, obj); },
    async remove(keys) { for (const k of [].concat(keys)) delete data[k]; }
  };
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
};

async function loadWorker({ store = {}, failKey, alarmAt, failSets = 0 } = {}) {
  const data = { ...store };
  const alarms = new Map();
  const fetchCalls = [];
  const notifications = [];
  const listeners = { installed: [], startup: [], alarm: [], message: [], changed: [] };
  const timers = new Map();
  let timerId = 0;
  let setsToFail = failSets;
  const local = makeArea(data, failKey);
  const set = local.set;
  local.set = async (obj) => {
    if ('autoAttendanceEnabled' in obj && setsToFail > 0) {
      setsToFail--;
      throw new Error('write failure');
    }
    return set(obj);
  };

  const chromeStub = new Proxy({
    alarms: {
      async create(name, info) { alarms.set(name, { name, scheduledTime: info.when }); },
      async get(name) { return alarms.get(name); },
      async clear(name) { return alarms.delete(name); },
      onAlarm: { addListener: (fn) => listeners.alarm.push(fn) }
    },
    storage: {
      local,
      session: makeArea({}),
      onChanged: { addListener: (fn) => listeners.changed.push(fn) }
    },
    runtime: {
      onInstalled: { addListener: (fn) => listeners.installed.push(fn) },
      onStartup: { addListener: (fn) => listeners.startup.push(fn) },
      onMessage: { addListener: (fn) => listeners.message.push(fn) },
      getManifest: () => ({ version: 'test' })
    },
    notifications: {
      create: (...args) => { notifications.push(args); },
      onClicked: { addListener() {} },
      onButtonClicked: { addListener() {} }
    }
  }, {
    get: (target, prop) => (prop in target ? target[prop] : noopProxy())
  });

  const ctx = vm.createContext({
    chrome: chromeStub,
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    // Timers are held until the test fires them, so no test waits on a real delay.
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; },
    clearTimeout: (id) => { timers.delete(id); },
    setInterval,
    clearInterval,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortSignal,
    // Every request looks signed out, so a scan stops after the first one.
    fetch: async (url) => {
      fetchCalls.push(url);
      return { ok: false, type: 'opaqueredirect', status: 0, url: '' };
    }
  });
  vm.runInContext('Date.now = () => ' + NOW + ';', ctx);
  if (alarmAt) {
    const name = /const ALARM_NAME = '([^']+)'/.exec(SOURCE)[1];
    alarms.set(name, { name, scheduledTime: alarmAt });
  }
  // Like the real worker: imports resolve from the worker's folder and share its global scope.
  ctx.importScripts = (...names) => {
    for (const name of names) {
      const file = path.join(path.dirname(WORKER), name);
      vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
    }
  };
  vm.runInContext(SOURCE, ctx, { filename: WORKER });
  await settle();

  const run = (code) => vm.runInContext(code, ctx);
  const ALARM = run('ALARM_NAME');

  return {
    data, fetchCalls, notifications, run,
    attendanceAlarm: () => alarms.get(ALARM),
    async installed(reason) { await listeners.installed[0]({ reason }); await settle(); },
    async startup() { await listeners.startup[0](); await settle(); },
    async fireAlarm() {
      await Promise.all(listeners.alarm.map((fn) => fn({ name: ALARM })));
      await settle();
    },
    async send(message) {
      await new Promise((resolve) => {
        for (const fn of listeners.message) fn(message, {}, resolve);
      });
      await settle();
    },
    async change(changes) {
      for (const fn of listeners.changed) fn(changes, 'local');
      for (const [id, t] of [...timers]) {
        if (t.ms !== 2000) continue;
        timers.delete(id);
        t.fn();
      }
      await settle();
    },
    idleLogs: () => (data.autoAttendanceLogs || []).filter((l) => /Daemon idle/.test(l.message)).length
  };
}

test('new install: stores false and leaves no attendance alarm', async () => {
  const env = await loadWorker();
  await env.installed('install');
  assert.equal(env.data.autoAttendanceEnabled, false);
  assert.equal(env.attendanceAlarm(), undefined);
  assert.equal(env.notifications.length, 0);
});

for (const event of ['update', 'chrome_update', 'startup']) {
  test(`${event} with no stored value: stores true and arms the alarm`, async () => {
    const env = await loadWorker();
    if (event === 'startup') await env.startup();
    else await env.installed(event);
    assert.equal(env.data.autoAttendanceEnabled, true);
    assert.ok(env.attendanceAlarm(), 'attendance alarm armed');
    assert.equal(env.notifications.length, 0);
  });
}

for (const value of [true, false]) {
  test(`stored ${value} is never changed by install, update or startup`, async () => {
    const env = await loadWorker({ store: { autoAttendanceEnabled: value } });
    for (const step of [() => env.installed('install'), () => env.installed('update'), () => env.startup()]) {
      await step();
      assert.equal(env.data.autoAttendanceEnabled, value);
      assert.equal(Boolean(env.attendanceAlarm()), value);
    }
    assert.equal(env.notifications.length, 0);
  });
}

test('a new install that later updates and restarts stays off', async () => {
  const env = await loadWorker();
  await env.installed('install');
  await env.installed('update');
  await env.startup();
  assert.equal(env.data.autoAttendanceEnabled, false);
  assert.equal(env.attendanceAlarm(), undefined);
  assert.equal(env.notifications.length, 0);
});

test('computeNextCheckPlan: missing is unset, false is disabled', async () => {
  for (const [store, reason] of [[{}, 'unset'], [{ autoAttendanceEnabled: false }, 'disabled']]) {
    const env = await loadWorker({ store });
    const plan = await env.run('computeNextCheckPlan()');
    assert.equal(plan.when, 0);
    assert.equal(plan.reason, reason);
  }
});

const COURSE = { id: 1, fullname: 'Course', shortname: 'ABC1234' };

test('off: the scheduled check is skipped with no request', async () => {
  const env = await loadWorker({ store: { autoAttendanceEnabled: false, cachedCoursesData: [COURSE] } });
  const res = await env.run('runBackgroundAttendanceCheck()');
  assert.equal(res.skipped, true);
  assert.equal(res.reason, 'Disabled');
  assert.equal(env.fetchCalls.length, 0);
});

test('off: a manual check still scans', async () => {
  const env = await loadWorker({ store: { autoAttendanceEnabled: false, cachedCoursesData: [COURSE] } });
  await env.run('runBackgroundAttendanceCheck({ manual: true })');
  assert.ok(env.fetchCalls.length > 0);
});

test('off: repeated scheduling logs "Daemon idle" once', async () => {
  const env = await loadWorker({ store: { autoAttendanceEnabled: false } });
  await env.run('scheduleNextCheck()');
  await env.run('scheduleNextCheck()');
  assert.equal(env.idleLogs(), 1);
});

test('a storage failure while filling the value does not stop the alarm', async () => {
  for (const step of ['installed', 'startup']) {
    const env = await loadWorker({ store: { autoAttendanceEnabled: true }, failKey: 'autoAttendanceEnabled' });
    env.run('chrome.alarms.clear(ALARM_NAME)');
    await settle();
    assert.equal(env.attendanceAlarm(), undefined);
    if (step === 'installed') await env.installed('update');
    else await env.startup();
    assert.ok(env.attendanceAlarm(), `${step} still arms the alarm`);
  }
});

// content.js builds page UI at load, so only its attendance-page handler is run here.
async function openAttendancePage(store) {
  const start = CONTENT.indexOf('async function handleAttendancePage()');
  const end = CONTENT.indexOf('// Auto-scroll and highlight module', start);
  assert.ok(start >= 0 && end > start, 'handler found in content.js');
  let formLookups = 0;
  const ctx = vm.createContext({
    URL,
    window: { location: { href: 'https://spectrum.um.edu.my/mod/attendance/attendance.php?sessid=1' } },
    document: { querySelector: () => { formLookups++; return null; } },
    chrome: { storage: { local: makeArea({ ...store }) }, runtime: { sendMessage() {} } },
    console: { log() {}, warn() {} }
  });
  // The real get() takes a callback here; adapt the promise-based test area.
  const area = ctx.chrome.storage.local;
  const get = area.get;
  area.get = (keys, cb) => { get(keys).then(cb); };
  vm.runInContext(CONTENT.slice(start, end), ctx);
  await vm.runInContext('handleAttendancePage()', ctx);
  return formLookups;
}

test('content script: off or missing leaves the attendance form alone', async () => {
  assert.equal(await openAttendancePage({}), 0);
  assert.equal(await openAttendancePage({ autoAttendanceEnabled: false }), 0);
  assert.equal(await openAttendancePage({ autoAttendanceEnabled: true }), 1);
});

for (const alarmAt of [NOW + 3_600_000, undefined]) {
  test(`worker start with no stored value and ${alarmAt ? 'a live' : 'no'} alarm changes nothing before the event`, async () => {
    const env = await loadWorker({ alarmAt });
    assert.equal(env.attendanceAlarm()?.scheduledTime, alarmAt);
    assert.equal('nextAttendanceCheckReason' in env.data, false);
    assert.equal('autoAttendanceLogs' in env.data, false);
    await env.installed('update');
    assert.equal(env.data.autoAttendanceEnabled, true);
    assert.ok(env.attendanceAlarm(), 'attendance alarm armed');
    assert.equal(env.idleLogs(), 0);
  });
}

test('install reported with accepted consent and no stored value stores true', async () => {
  const env = await loadWorker({ store: { privacyConsentAccepted: true } });
  await env.installed('install');
  assert.equal(env.data.autoAttendanceEnabled, true);
});

test('install whose first write fails is retried and stays off after a restart', async () => {
  const env = await loadWorker({ failSets: 1 });
  await env.installed('install');
  assert.equal(env.data.autoAttendanceEnabled, false);
  await env.startup();
  assert.equal(env.data.autoAttendanceEnabled, false);
});

test('update whose fill fails twice leaves the alarm alone, and the next start fills it', async () => {
  const alarmAt = NOW + 3_600_000;
  const env = await loadWorker({ alarmAt, failSets: 2 });
  await env.installed('update');
  assert.equal('autoAttendanceEnabled' in env.data, false);
  assert.equal(env.attendanceAlarm()?.scheduledTime, alarmAt);
  await env.startup();
  assert.equal(env.data.autoAttendanceEnabled, true);
});

test('off: the alarm makes no request, the manual message does', async () => {
  const env = await loadWorker({ store: { autoAttendanceEnabled: false, cachedCoursesData: [COURSE] } });
  await env.fireAlarm();
  assert.equal(env.fetchCalls.length, 0);
  await env.send({ type: 'CHECK_ATTENDANCE_NOW' });
  assert.ok(env.fetchCalls.length > 0);
});

test('changing the preference reschedules through onChanged', async () => {
  const env = await loadWorker({ store: { autoAttendanceEnabled: false } });
  env.data.autoAttendanceEnabled = true;
  await env.change({ autoAttendanceEnabled: { newValue: true } });
  assert.ok(env.attendanceAlarm(), 'armed after switching on');
  env.data.autoAttendanceEnabled = false;
  await env.change({ autoAttendanceEnabled: { newValue: false } });
  assert.equal(env.attendanceAlarm(), undefined);
});

test('the sesskey is redacted from the stored log', async () => {
  const env = await loadWorker({ store: { autoAttendanceEnabled: false } });
  const link = 'https://spectrum.um.edu.my/mod/attendance/attendance.php?sessid=1&sesskey=abc123';
  await env.run(`appendBackgroundLog('Test', 'open ${link}', { link: '${link}', sesskey: 'abc123' })`);
  const entry = env.data.autoAttendanceLogs.at(-1);
  assert.equal(entry.message.includes('abc123'), false);
  assert.equal(entry.details.includes('abc123'), false);
  assert.match(entry.message, /sessid=1&sesskey=\*\*\*$/);
});

// The popup save handler needs the whole popup DOM, so this is a source check.
test('Save preferences does not write the auto-attendance switch', () => {
  const boot = fs.readFileSync(path.join(EXT, 'frontend', 'boot', 'popup-boot-3.js'), 'utf8');
  const start = boot.indexOf("btnSaveSettings.addEventListener('click'");
  const set = boot.indexOf('await chrome.storage.local.set({', start);
  const end = boot.indexOf('});', set);
  assert.ok(start >= 0 && set > start && end > set, 'Save payload found');
  assert.equal(boot.slice(set, end).includes('autoAttendanceEnabled'), false);
});
