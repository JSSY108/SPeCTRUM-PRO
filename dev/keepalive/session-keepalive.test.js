'use strict';
// Tests for the SPeCTRUM session keep-alive in the background service worker.
// Loads backend/background/background.js into a vm context with a stubbed chrome API.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const WORKER = path.join(__dirname, '..', '..', 'spectrum_extension', 'backend', 'background', 'background.js');
const SOURCE = fs.readFileSync(WORKER, 'utf8');
const NOW = 1_800_000_000_000;
const MIN = 60000;
const KA = 'spectrum_session_keepalive';

// Any member we did not stub is a safe no-op that resolves to undefined.
function noopProxy() {
  const fn = () => Promise.resolve(undefined);
  return new Proxy(fn, {
    get: (_t, prop) => (prop === 'then' ? undefined : noopProxy()),
    apply: () => Promise.resolve(undefined)
  });
}

function html(sesskey) {
  return `<html><script>M.cfg = {"wwwroot":"x","sesskey":"${sesskey}"};</script></html>`;
}

function response({ ok = true, type = 'basic', status = 200, url = '', text = '', json } = {}) {
  return {
    ok,
    type,
    status,
    url,
    text: async () => text,
    json: async () => {
      if (json === undefined) throw new SyntaxError('not json');
      return json;
    }
  };
}

const TOUCH_OK = () => response({ json: [{ error: false, data: true }] });
const TOUCH_ERR = () => response({ json: [{ error: true, exception: { errorcode: 'invalidsesskey' } }] });
const PAGE = (key) => () => response({ text: html(key) });
const REDIRECT = () => response({ ok: false, type: 'opaqueredirect', status: 0 });
const HTTP_503 = () => response({ ok: false, status: 503 });
const NOT_JSON = () => response({ text: '<html>oops</html>' });

// A tiny chrome.storage area. `writes` records every key that was set.
function makeArea(data, writes) {
  return {
    async get(keys) {
      if (keys == null) return { ...data };
      if (typeof keys === 'string') return keys in data ? { [keys]: data[keys] } : {};
      if (Array.isArray(keys)) {
        const out = {};
        for (const k of keys) if (k in data) out[k] = data[k];
        return out;
      }
      const out = { ...keys };
      for (const k of Object.keys(keys)) if (k in data) out[k] = data[k];
      return out;
    },
    async set(obj) {
      for (const k of Object.keys(obj)) writes.push(k);
      Object.assign(data, obj);
    },
    async remove(keys) { for (const k of [].concat(keys)) delete data[k]; }
  };
}

async function loadWorker({ store = {}, session = {}, responses = [], alarms: seededAlarms = [], consent = true } = {}) {
  const data = { ...(consent ? { privacyConsentAccepted: true } : {}), ...store };
  const sessionData = { ...session };
  const localWrites = [];
  const sessionWrites = [];
  const alarms = new Map();
  for (const a of seededAlarms) alarms.set(a.name, { ...a });
  const fetchCalls = [];
  const queue = [...responses];
  const listeners = { alarm: [], changed: [], installed: [], startup: [] };

  const chromeStub = new Proxy({
    alarms: {
      async create(name, info) { alarms.set(name, { name, scheduledTime: info.when }); },
      async get(name) { return alarms.get(name); },
      async clear(name) { return alarms.delete(name); },
      onAlarm: { addListener: (fn) => listeners.alarm.push(fn) }
    },
    storage: {
      local: makeArea(data, localWrites),
      session: makeArea(sessionData, sessionWrites),
      onChanged: { addListener: (fn) => listeners.changed.push(fn) }
    },
    runtime: {
      onInstalled: { addListener: (fn) => listeners.installed.push(fn) },
      onStartup: { addListener: (fn) => listeners.startup.push(fn) },
      onMessage: { addListener() {} },
      getManifest: () => ({ version: 'test' })
    }
  }, {
    get: (target, prop) => (prop in target ? target[prop] : noopProxy())
  });

  const ctx = vm.createContext({
    chrome: chromeStub,
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortSignal,
    fetch: async (url, opts) => {
      fetchCalls.push({ url, opts: opts || {}, alarmExisted: alarms.has(KA) });
      if (!queue.length) throw new Error('unexpected fetch: ' + url);
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return next();
    }
  });
  // Like the real worker: imports resolve from the worker's folder and share its global scope.
  ctx.importScripts = (...names) => {
    for (const name of names) {
      const file = path.join(path.dirname(WORKER), name);
      vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
    }
  };
  vm.runInContext('var __rand = 0.5; Date.now = () => ' + NOW + '; Math.random = () => __rand;', ctx);
  vm.runInContext(SOURCE, ctx, { filename: WORKER });
  // Let the worker's own start-up calls (attendance alarm, keep-alive arm) settle.
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  const startAlarm = alarms.get(KA) ? { ...alarms.get(KA) } : undefined;
  fetchCalls.length = 0;
  localWrites.length = 0;
  sessionWrites.length = 0;
  alarms.delete(KA);

  return {
    ctx, data, sessionData, alarms, fetchCalls, listeners, startAlarm, localWrites, sessionWrites,
    run: (code) => vm.runInContext(code, ctx),
    setRandom: (v) => vm.runInContext('__rand = ' + v, ctx),
    alarm: () => alarms.get(KA),
    last: () => data.sessionKeepAliveLast
  };
}

const tick = () => new Promise((r) => setImmediate(r));

function assertDelayBetween(env, loMin, hiMin) {
  const a = env.alarm();
  assert.ok(a, 'alarm armed');
  assert.ok(a.scheduledTime >= NOW + loMin * MIN, `at least ${loMin} min`);
  assert.ok(a.scheduledTime <= NOW + hiMin * MIN, `at most ${hiMin} min`);
}

test('off: no alarm, no request, session sesskey removed, no result written', async () => {
  const env = await loadWorker({ store: { sessionKeepAliveEnabled: false }, session: { spectrumSesskey: 'k' } });
  env.alarms.set(KA, { name: KA, scheduledTime: NOW + 5 * MIN });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 0);
  assert.equal(env.alarm(), undefined);
  assert.equal('spectrumSesskey' in env.sessionData, false);
  assert.equal(env.last(), undefined);
});

test('no stored sesskey: GET preferences, keep sesskey in session storage only, POST touch, result alive', async () => {
  const env = await loadWorker({ responses: [PAGE('abc123XYZ'), TOUCH_OK] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 2);
  const get = env.fetchCalls[0];
  assert.equal(get.url, 'https://spectrum.um.edu.my/user/preferences.php');
  assert.equal(get.opts.redirect, 'manual');
  assert.equal(get.opts.credentials, 'include');
  assert.ok(get.opts.signal, 'GET has a timeout signal');
  const post = env.fetchCalls[1];
  assert.equal(post.url, 'https://spectrum.um.edu.my/lib/ajax/service.php?sesskey=abc123XYZ&info=core_session_touch');
  assert.equal(post.opts.method, 'POST');
  assert.equal(post.opts.redirect, 'manual');
  assert.ok(post.opts.signal, 'POST has a timeout signal');
  assert.equal(post.opts.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(post.opts.body), [{ index: 0, methodname: 'core_session_touch', args: {} }]);
  assert.equal(env.sessionData.spectrumSesskey, 'abc123XYZ');
  assert.equal('spectrumSesskey' in env.data, false);
  assert.equal(env.localWrites.includes('spectrumSesskey'), false);
  assert.equal(env.last().result, 'alive');
  assert.equal(typeof env.last().ts, 'number');
  assertDelayBetween(env, 20, 30);
});

test('stored session sesskey: only the POST is sent', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'stored1' }, responses: [TOUCH_OK] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.match(env.fetchCalls[0].url, /sesskey=stored1&info=core_session_touch$/);
  assert.equal(env.last().result, 'alive');
});

test('error:true reply: sesskey removed, one GET, one retry POST with the new key', async () => {
  const env = await loadWorker({
    session: { spectrumSesskey: 'stale' },
    responses: [TOUCH_ERR, PAGE('fresh99'), TOUCH_OK]
  });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 3);
  assert.match(env.fetchCalls[0].url, /sesskey=stale&/);
  assert.equal(env.fetchCalls[1].url, 'https://spectrum.um.edu.my/user/preferences.php');
  assert.match(env.fetchCalls[2].url, /sesskey=fresh99&/);
  assert.equal(env.sessionData.spectrumSesskey, 'fresh99');
  assert.equal(env.last().result, 'alive');
});

test('error:true twice: one retry only, sesskey dropped, result failed', async () => {
  const env = await loadWorker({
    session: { spectrumSesskey: 'stale' },
    responses: [TOUCH_ERR, PAGE('fresh99'), TOUCH_ERR]
  });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 3);
  assert.equal('spectrumSesskey' in env.sessionData, false);
  assert.equal(env.last().result, 'failed');
  assertDelayBetween(env, 20, 30);
});

test('fresh key then error:true: one GET, one POST, no retry, sesskey dropped, result failed', async () => {
  const env = await loadWorker({ responses: [PAGE('k'), TOUCH_ERR] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 2);
  assert.equal(env.last().result, 'failed');
  assert.equal('spectrumSesskey' in env.sessionData, false);
});

test('signed out on the GET: no POST, result signed-out, next alarm in 120 min', async () => {
  const env = await loadWorker({ responses: [REDIRECT] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.equal(env.fetchCalls[0].opts.method, undefined);
  assert.equal(env.last().result, 'signed-out');
  assert.equal(env.alarm().scheduledTime, NOW + 120 * MIN);
});

test('GET ends on a /login/ url: treated as signed out', async () => {
  const env = await loadWorker({
    responses: [() => response({ url: 'https://spectrum.um.edu.my/login/index.php', text: '<html>login</html>' })]
  });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.equal(env.last().result, 'signed-out');
});

test('stale sesskey, then signed out on the re-read: key removed, no second POST', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'stale' }, responses: [TOUCH_ERR, REDIRECT] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 2);
  assert.equal('spectrumSesskey' in env.sessionData, false);
  assert.equal(env.last().result, 'signed-out');
  assert.equal(env.alarm().scheduledTime, NOW + 120 * MIN);
});

test('POST comes back as a redirect: signed-out, key removed, 120 min', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'k' }, responses: [REDIRECT] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.equal('spectrumSesskey' in env.sessionData, false);
  assert.equal(env.last().result, 'signed-out');
  assert.equal(env.alarm().scheduledTime, NOW + 120 * MIN);
});

test('503 on the GET: failed, no POST, next alarm in 20-30 min', async () => {
  const env = await loadWorker({ responses: [HTTP_503] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.equal(env.last().result, 'failed');
  assert.match(env.last().details, /HTTP 503/);
  assertDelayBetween(env, 20, 30);
});

test('503 on the POST: failed, stored sesskey kept, no re-read', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'keepme' }, responses: [HTTP_503] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.equal(env.sessionData.spectrumSesskey, 'keepme');
  assert.equal(env.last().result, 'failed');
  assertDelayBetween(env, 20, 30);
});

test('non-JSON POST reply: failed, stored sesskey kept', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'keepme' }, responses: [NOT_JSON] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.equal(env.sessionData.spectrumSesskey, 'keepme');
  assert.equal(env.last().result, 'failed');
  assert.match(env.last().details, /bad reply/);
});

test('offline (fetch throws): result failed and the next alarm is still armed', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'k' }, responses: [new Error('Failed to fetch')] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 1);
  assert.equal(env.last().result, 'failed');
  assert.equal(env.sessionData.spectrumSesskey, 'k');
  assertDelayBetween(env, 20, 30);
});

test('interval bounds: random 0 gives +20 min, random 0.999 stays under +30 min', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'k' }, responses: [TOUCH_OK, TOUCH_OK] });
  env.setRandom(0);
  await env.run('keepAliveRun()');
  assert.equal(env.alarm().scheduledTime, NOW + 20 * MIN);
  env.setRandom(0.999);
  await env.run('keepAliveRun()');
  assert.ok(env.alarm().scheduledTime < NOW + 30 * MIN);
  assert.ok(env.alarm().scheduledTime > NOW + 29 * MIN);
});

test('the alarm already exists before the first fetch', async () => {
  const env = await loadWorker({ responses: [PAGE('a1'), TOUCH_OK] });
  assert.equal(env.alarm(), undefined);
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 2);
  for (const call of env.fetchCalls) assert.equal(call.alarmExisted, true);
});

test('every keep-alive request uses redirect manual', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'stale' }, responses: [TOUCH_ERR, PAGE('a1'), TOUCH_OK] });
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 3);
  for (const call of env.fetchCalls) assert.equal(call.opts.redirect, 'manual');
});

test('autoAttendanceLogs is never written by any keep-alive outcome', async () => {
  const scenarios = [
    { responses: [PAGE('a'), TOUCH_OK] },
    { responses: [REDIRECT] },
    { responses: [HTTP_503] },
    { session: { spectrumSesskey: 's' }, responses: [TOUCH_ERR, PAGE('b'), TOUCH_ERR] },
    { session: { spectrumSesskey: 's' }, responses: [new Error('offline')] },
    { store: { sessionKeepAliveEnabled: false }, responses: [] }
  ];
  for (const sc of scenarios) {
    const env = await loadWorker(sc);
    await env.run('keepAliveRun()');
    assert.equal(env.localWrites.includes('autoAttendanceLogs'), false);
    const logs = env.data.autoAttendanceLogs || [];
    assert.equal(logs.some((l) => l.category === 'Background:KeepAlive'), false);
  }
});

test('the sesskey is never written to local storage', async () => {
  const env = await loadWorker({ responses: [PAGE('abc'), TOUCH_OK] });
  await env.run('keepAliveRun()');
  assert.equal(env.localWrites.includes('spectrumSesskey'), false);
  assert.ok(env.sessionWrites.includes('spectrumSesskey'));
});

test('an old local spectrumSesskey is removed on worker start', async () => {
  const env = await loadWorker({ store: { spectrumSesskey: 'legacy' } });
  assert.equal('spectrumSesskey' in env.data, false);
});

test('keepAliveArm: keeps an existing future alarm unless forced', async () => {
  const env = await loadWorker();
  const existing = NOW + 7 * MIN;
  env.alarms.set(KA, { name: KA, scheduledTime: existing });
  await env.run('keepAliveArm()');
  assert.equal(env.alarm().scheduledTime, existing);
  await env.run('keepAliveArm({ force: true })');
  assert.notEqual(env.alarm().scheduledTime, existing);
});

test('keepAliveArm: clears the alarm when the preference is off', async () => {
  const env = await loadWorker();
  await env.run('keepAliveArm({ force: true })');
  assert.ok(env.alarm());
  env.data.sessionKeepAliveEnabled = false;
  await env.run('keepAliveArm({ force: true })');
  assert.equal(env.alarm(), undefined);
});

test('worker start with no alarm arms one about 1 minute out', async () => {
  const env = await loadWorker();
  assert.ok(env.startAlarm, 'armed at load');
  assert.equal(env.startAlarm.scheduledTime, NOW + 1 * MIN);
});

test('worker start with an overdue alarm re-arms it about 1 minute out', async () => {
  const env = await loadWorker({ alarms: [{ name: KA, scheduledTime: NOW - 10 * MIN }] });
  assert.equal(env.startAlarm.scheduledTime, NOW + 1 * MIN);
});

test('worker start with a future alarm leaves it alone', async () => {
  const future = NOW + 17 * MIN;
  const env = await loadWorker({ alarms: [{ name: KA, scheduledTime: future }] });
  assert.equal(env.startAlarm.scheduledTime, future);
});

test('worker start with the preference off arms nothing', async () => {
  const env = await loadWorker({ store: { sessionKeepAliveEnabled: false } });
  assert.equal(env.startAlarm, undefined);
});

test('onInstalled and onStartup arm the first run about 1 minute out', async () => {
  const env = await loadWorker();
  assert.equal(env.listeners.installed.length, 1);
  assert.equal(env.listeners.startup.length, 1);
  await env.listeners.installed[0]({ reason: 'update' });
  assert.equal(env.alarm().scheduledTime, NOW + 1 * MIN);
  env.alarms.delete(KA);
  await env.listeners.startup[0]();
  assert.equal(env.alarm().scheduledTime, NOW + 1 * MIN);
});

test('listeners: only the keep-alive alarm runs it, and the switch re-arms the alarm', async () => {
  const env = await loadWorker({ session: { spectrumSesskey: 'k' }, responses: [TOUCH_OK] });
  await Promise.all(env.listeners.alarm.map((fn) => fn({ name: 'some_other_alarm' })));
  assert.equal(env.fetchCalls.length, 0);
  await Promise.all(env.listeners.alarm.map((fn) => fn({ name: KA })));
  assert.equal(env.fetchCalls.length, 1);
  env.fetchCalls.length = 0;
  env.data.sessionKeepAliveEnabled = false;
  for (const fn of env.listeners.changed) fn({ sessionKeepAliveEnabled: { newValue: false } }, 'local');
  await tick();
  assert.equal(env.alarm(), undefined);
  env.data.sessionKeepAliveEnabled = true;
  for (const fn of env.listeners.changed) fn({ sessionKeepAliveEnabled: { newValue: true } }, 'local');
  await tick();
  assert.ok(env.alarm());
  assert.equal(env.fetchCalls.length, 0);
});

test('no consent: nothing armed at start, install or startup, and no request', async () => {
  const env = await loadWorker({ store: { privacyConsentAccepted: false } });
  assert.equal(env.startAlarm, undefined);
  await env.listeners.installed[0]({ reason: 'install' });
  assert.equal(env.alarm(), undefined);
  await env.listeners.startup[0]();
  assert.equal(env.alarm(), undefined);
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 0);
  assert.equal(env.alarm(), undefined);
});

test('consent granted: the storage listener arms about 1 minute out', async () => {
  const env = await loadWorker({ store: { privacyConsentAccepted: false } });
  env.data.privacyConsentAccepted = true;
  for (const fn of env.listeners.changed) fn({ privacyConsentAccepted: { newValue: true } }, 'local');
  await tick();
  assert.equal(env.alarm().scheduledTime, NOW + 1 * MIN);
});

test('consent present but switch off: no alarm', async () => {
  const env = await loadWorker({ store: { privacyConsentAccepted: true, sessionKeepAliveEnabled: false } });
  assert.equal(env.startAlarm, undefined);
  for (const fn of env.listeners.changed) fn({ privacyConsentAccepted: { newValue: true } }, 'local');
  await tick();
  assert.equal(env.alarm(), undefined);
});

test('consent never stored: no alarm and no request', async () => {
  const env = await loadWorker({ consent: false });
  assert.equal('privacyConsentAccepted' in env.data, false);
  assert.equal(env.startAlarm, undefined);
  await env.run('keepAliveRun()');
  assert.equal(env.fetchCalls.length, 0);
  assert.equal(env.alarm(), undefined);
});

test('storage read failure: keep-alive counts as off', async () => {
  const env = await loadWorker();
  env.run("chrome.storage.local.get = async () => { throw new Error('storage failure'); }");
  assert.equal(await env.run('keepAliveIsEnabled()'), false);
});
