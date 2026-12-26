'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'spectrum_extension', 'backend', 'background', 'timeedit-reconnect.js');
const SOURCE = fs.readFileSync(FILE, 'utf8');

const BASE = 'https://cloud.timeedit.net/my_um/web/students/';
const HOUR = 60 * 60 * 1000;

// Loads the worker script into a fresh context with a fake chrome, so every test starts clean.
function setup(opts = {}) {
  const clock = { now: 1_800_000_000_000 };
  const store = {};
  const session = {};
  const timers = [];
  const alarms = new Map();
  const listeners = { updated: [], removed: [], alarm: [] };
  const calls = { create: [], remove: [], execute: [], fetch: [], permissions: [] };
  const grants = Object.assign({ cloud: true, www: true }, opts.grants || {});
  let nextTab = 100;
  const chrome = {
    storage: {
      local: {
        get: async (key) => (typeof key === 'string' && key in store ? { [key]: JSON.parse(JSON.stringify(store[key])) } : {}),
        set: async (obj) => {
          for (const k of Object.keys(obj)) store[k] = JSON.parse(JSON.stringify(obj[k]));
        },
      },
      session: {
        get: async (key) => {
          if (opts.sessionThrows) throw new Error('session unavailable');
          return key in session ? { [key]: session[key] } : {};
        },
        set: async (obj) => {
          Object.assign(session, obj);
        },
        remove: async (key) => {
          delete session[key];
        },
      },
    },
    permissions: {
      contains: async ({ origins }) => {
        calls.permissions.push(origins[0]);
        return origins[0].includes('cloud.') ? grants.cloud : grants.www;
      },
    },
    tabs: {
      create: async (props) => {
        calls.create.push(props);
        return { id: nextTab++ };
      },
      remove: async (id) => {
        calls.remove.push(id);
      },
      onUpdated: { addListener: (fn) => listeners.updated.push(fn) },
      onRemoved: { addListener: (fn) => listeners.removed.push(fn) },
    },
    alarms: {
      create: (name, info) => alarms.set(name, info),
      clear: async (name) => alarms.delete(name),
      onAlarm: { addListener: (fn) => listeners.alarm.push(fn) },
    },
    scripting: {
      executeScript: async (details) => {
        calls.execute.push(details);
      },
    },
  };
  const fetchImpl = async (url, init) => {
    calls.fetch.push(url);
    if (typeof opts.fetch === 'function') return opts.fetch(url, init);
    return okResp(opts.baseText);
  };
  if (opts.noSession) delete chrome.storage.session;
  const setTimeoutFake = (fn, ms) => {
    timers.push({ fn, ms });
    return timers.length;
  };
  const sandbox = { chrome, fetch: fetchImpl, AbortSignal, URL, Date: { now: () => clock.now }, Promise, JSON, setTimeout: setTimeoutFake };
  const ctx = vm.createContext(sandbox);
  new vm.Script(SOURCE, { filename: FILE }).runInContext(ctx);
  const settle = () => new Promise((r) => setImmediate(r));
  return {
    ctx, store, session, timers, alarms, calls, clock, settle,
    start: () => ctx.timeeditReconnectStart().then((r) => JSON.parse(JSON.stringify(r))),
    updated: async (tabId, changeInfo, tab) => {
      for (const fn of listeners.updated) fn(tabId, changeInfo, tab);
      await settle();
      await settle();
    },
    removed: async (tabId) => {
      for (const fn of listeners.removed) fn(tabId);
      await settle();
    },
    alarm: async (name) => {
      for (const fn of listeners.alarm) fn({ name });
      await settle();
    },
    rec: () => store.timeeditReconnect,
  };
}

const okResp = (text) => ({ ok: true, status: 200, type: 'basic', text: async () => (text === undefined ? '<table data-idonly="1"></table>' : text) });
const spectrumOut = (url, init) => (url.startsWith('https://spectrum.um.edu.my') ? { ok: false, status: 0, type: 'opaqueredirect' } : { ok: true, status: 200, type: 'basic' });

describe('timeeditReconnectStart', () => {
  test('starts: opens one inactive tab, stores running, sets the give-up alarm', async () => {
    const w = setup();
    const r = await w.start();
    assert.deepStrictEqual(r, { started: true });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(w.calls.create)), [{ url: BASE, active: false }]);
    assert.equal(w.rec().result, 'running');
    assert.equal(w.rec().tabId, 100);
    assert.equal(w.rec().triedAt, w.clock.now);
    assert.equal(w.session.timeeditRcTabId, 100);
    assert.equal(w.alarms.get('timeedit_reconnect_giveup').when, w.clock.now + 45000);
    assert.equal(w.calls.fetch[0], 'https://spectrum.um.edu.my/my/courses.php');
  });

  test('two starts at once open exactly one tab; the second sees running', async () => {
    const w = setup();
    const [a, b] = await Promise.all([w.start(), w.start()]);
    assert.deepStrictEqual(a, { started: true });
    assert.deepStrictEqual(b, { started: false, result: 'running' });
    assert.equal(w.calls.create.length, 1);
  });

  test('a running record is stored before the Spectrum check, and every exit replaces it', async () => {
    let seen = null;
    let w;
    w = setup({
      fetch: (url) => {
        seen = w.store.timeeditReconnect;
        return { ok: false, status: 500, type: 'basic' };
      },
    });
    const r = await w.start();
    assert.equal(seen.result, 'running');
    assert.equal(seen.tabId, undefined);
    assert.deepStrictEqual(r, { started: false, result: 'failed' });
    assert.equal(w.rec().result, 'failed');
    assert.equal(w.rec().triedAt, undefined);
  });

  test('running guard within 60 s', async () => {
    const w = setup();
    w.store.timeeditReconnect = { at: w.clock.now - 20000, result: 'running', tabId: 7 };
    const r = await w.start();
    assert.deepStrictEqual(r, { started: false, result: 'running' });
    assert.equal(w.calls.create.length, 0);
  });

  test('throttle: a try that opened a tab blocks a new one for 6 h, whatever its result, and writes nothing while Spectrum is signed in', async () => {
    for (const result of ['failed', 'ok']) {
      const w = setup();
      w.store.timeeditReconnect = { at: w.clock.now - 5 * HOUR, result, triedAt: w.clock.now - 5 * HOUR, endedAt: w.clock.now - 5 * HOUR };
      const before = JSON.stringify(w.store.timeeditReconnect);
      const r = await w.start();
      assert.deepStrictEqual(r, { started: false, result });
      assert.equal(w.calls.create.length, 0);
      assert.deepStrictEqual(w.calls.fetch, ['https://spectrum.um.edu.my/my/courses.php']);
      assert.equal(JSON.stringify(w.store.timeeditReconnect), before);
    }
    const w = setup();
    w.store.timeeditReconnect = { at: w.clock.now - 7 * HOUR, result: 'failed', triedAt: w.clock.now - 7 * HOUR };
    assert.deepStrictEqual(await w.start(), { started: true });
  });

  test('throttled and Spectrum signed out: spectrum-out is written (keeping triedAt), still no tab', async () => {
    const w = setup({ fetch: spectrumOut });
    const tried = w.clock.now - 2 * HOUR;
    w.store.timeeditReconnect = { at: tried, result: 'failed', triedAt: tried, endedAt: tried };
    assert.deepStrictEqual(await w.start(), { started: false, result: 'spectrum-out' });
    assert.equal(w.rec().result, 'spectrum-out');
    assert.equal(w.rec().at, w.clock.now);
    assert.equal(w.rec().triedAt, tried);
    assert.equal(w.calls.create.length, 0);
  });

  test('stale spectrum-out, throttled, Spectrum signed in again: becomes failed (triedAt kept), no tab', async () => {
    const w = setup();
    const tried = w.clock.now - 2 * HOUR;
    w.store.timeeditReconnect = { at: w.clock.now - 5 * 60000, result: 'spectrum-out', triedAt: tried };
    assert.deepStrictEqual(await w.start(), { started: false, result: 'failed' });
    assert.equal(w.rec().result, 'failed');
    assert.equal(w.rec().triedAt, tried);
    assert.equal(w.rec().at, w.clock.now);
    assert.equal(w.calls.create.length, 0);
  });

  test('stale spectrum-out, Spectrum still out: a fresh spectrum-out is written', async () => {
    const w = setup({ fetch: spectrumOut });
    const tried = w.clock.now - 2 * HOUR;
    w.store.timeeditReconnect = { at: w.clock.now - 5 * 60000, result: 'spectrum-out', triedAt: tried };
    assert.deepStrictEqual(await w.start(), { started: false, result: 'spectrum-out' });
    assert.equal(w.rec().at, w.clock.now);
    assert.equal(w.rec().triedAt, tried);
    assert.equal(w.calls.create.length, 0);
  });

  test('stale spectrum-out, not throttled, Spectrum signed in: one background tab opens', async () => {
    const w = setup();
    w.store.timeeditReconnect = { at: w.clock.now - 5 * 60000, result: 'spectrum-out' };
    assert.deepStrictEqual(await w.start(), { started: true });
    assert.equal(w.calls.create.length, 1);
  });

  test('manual sign-in claim under 10 min old: manual, nothing written, no fetch, no tab', async () => {
    const w = setup();
    w.store.timeeditManualSignInAt = w.clock.now - 60000;
    w.store.timeeditReconnect = { at: w.clock.now - 30000, result: 'failed', endedAt: w.clock.now - 30000 };
    const before = JSON.stringify(w.store.timeeditReconnect);
    assert.deepStrictEqual(await w.start(), { started: false, result: 'manual' });
    assert.equal(JSON.stringify(w.store.timeeditReconnect), before);
    assert.equal(w.calls.fetch.length, 0);
    assert.equal(w.calls.create.length, 0);
  });

  test('manual sign-in claim over 10 min old: normal behaviour', async () => {
    const w = setup();
    w.store.timeeditManualSignInAt = w.clock.now - 11 * 60000;
    assert.deepStrictEqual(await w.start(), { started: true });
    assert.equal(w.calls.create.length, 1);
  });

  test('a running record still wins over a manual claim', async () => {
    const w = setup();
    w.store.timeeditManualSignInAt = w.clock.now - 1000;
    w.store.timeeditReconnect = { at: w.clock.now - 20000, result: 'running', tabId: 7 };
    assert.deepStrictEqual(await w.start(), { started: false, result: 'running' });
  });

  test('throttled and Spectrum unreachable or erroring: nothing written, no tab', async () => {
    for (const f of [async () => { throw new Error('offline'); }, () => ({ ok: false, status: 500, type: 'basic' })]) {
      const w = setup({ fetch: f });
      const tried = w.clock.now - 2 * HOUR;
      w.store.timeeditReconnect = { at: tried, result: 'ok', triedAt: tried, endedAt: tried };
      const before = JSON.stringify(w.store.timeeditReconnect);
      assert.deepStrictEqual(await w.start(), { started: false, result: 'ok' });
      assert.equal(JSON.stringify(w.store.timeeditReconnect), before);
      assert.equal(w.calls.create.length, 0);
    }
  });

  test('throttle: tries that never opened a tab do not count', async () => {
    for (const result of ['spectrum-out', 'no-permission', 'failed']) {
      const w = setup();
      w.store.timeeditReconnect = { at: w.clock.now - 5 * 60000, result };
      assert.deepStrictEqual(await w.start(), { started: true });
      assert.equal(w.calls.create.length, 1);
    }
  });

  test('a pre-tab result keeps the earlier triedAt, so the 6 h window still holds', async () => {
    const w = setup({ fetch: spectrumOut });
    w.store.timeeditReconnect = { at: w.clock.now - 7 * HOUR, result: 'ok', triedAt: w.clock.now - 7 * HOUR };
    assert.deepStrictEqual(await w.start(), { started: false, result: 'spectrum-out' });
    assert.equal(w.rec().triedAt, w.clock.now - 7 * HOUR);
    assert.equal(w.rec().at, w.clock.now);
  });

  test('spectrum-out, then Spectrum signed back in: the next start is a real try', async () => {
    let out = true;
    const w = setup({ fetch: (url) => (out ? { ok: false, status: 0, type: 'opaqueredirect' } : okResp()) });
    assert.deepStrictEqual(await w.start(), { started: false, result: 'spectrum-out' });
    out = false;
    w.clock.now += 5 * 60000;
    assert.deepStrictEqual(await w.start(), { started: true });
  });

  test('no cloud permission: nothing stored, no tab', async () => {
    const w = setup({ grants: { cloud: false, www: false } });
    assert.deepStrictEqual(await w.start(), { started: false });
    assert.equal(w.rec(), undefined);
    assert.equal(w.calls.create.length, 0);
  });

  test('no www permission: stores no-permission and opens no tab', async () => {
    const w = setup({ grants: { www: false } });
    const r = await w.start();
    assert.deepStrictEqual(r, { started: false, result: 'no-permission' });
    assert.equal(w.rec().result, 'no-permission');
    assert.equal(w.calls.create.length, 0);
  });

  test('Spectrum signed out (opaque redirect): spectrum-out and no tab', async () => {
    const w = setup({ fetch: spectrumOut });
    const r = await w.start();
    assert.deepStrictEqual(r, { started: false, result: 'spectrum-out' });
    assert.equal(w.rec().result, 'spectrum-out');
    assert.equal(w.calls.create.length, 0);
  });

  test('Spectrum unreachable: failed and no tab', async () => {
    const w = setup({ fetch: async () => { throw new Error('offline'); } });
    const r = await w.start();
    assert.deepStrictEqual(r, { started: false, result: 'failed' });
    assert.equal(w.calls.create.length, 0);
  });

  test('a stale running record (over 60 s) is ended as failed, then a fresh start is throttled', async () => {
    const w = setup();
    w.store.timeeditReconnect = { at: w.clock.now - 90000, result: 'running', tabId: 7, triedAt: w.clock.now - 90000 };
    w.session.timeeditRcTabId = 7;
    const r = await w.start();
    assert.equal(r.started, false);
    assert.equal(w.rec().result, 'failed');
    assert.deepStrictEqual(w.calls.remove, [7]);
    assert.equal(w.session.timeeditRcTabId, undefined);
  });

  test('a stale running record from before a browser restart removes no tab', async () => {
    const w = setup();
    w.store.timeeditReconnect = { at: w.clock.now - 90000, result: 'running', tabId: 7, triedAt: w.clock.now - 90000 };
    await w.ctx.timeeditRcStaleGuard();
    assert.equal(w.rec().result, 'failed');
    assert.deepStrictEqual(w.calls.remove, []);
  });

  test('a tab id that does not match the session id is never removed', async () => {
    const w = setup();
    await w.start();
    w.session.timeeditRcTabId = 55;
    await w.alarm('timeedit_reconnect_giveup');
    assert.equal(w.rec().result, 'failed');
    assert.deepStrictEqual(w.calls.remove, []);
  });

  test('no storage.session, or one that throws: no tab removed, no crash', async () => {
    for (const o of [{ noSession: true }, { sessionThrows: true }]) {
      const w = setup(o);
      assert.deepStrictEqual(await w.start(), { started: true });
      await w.alarm('timeedit_reconnect_giveup');
      assert.equal(w.rec().result, 'failed');
      assert.deepStrictEqual(w.calls.remove, []);
    }
  });
});

describe('tab events', () => {
  test('success: tab completes on BASE and BASE answers 200 -> ok, tab removed, alarms cleared', async () => {
    const w = setup();
    await w.start();
    w.alarms.set('timeedit_reconnect_off', { when: 1 });
    await w.updated(100, { status: 'complete' }, { url: BASE + 'ri.html' });
    assert.equal(w.rec().result, 'ok');
    assert.equal(w.rec().tabId, undefined);
    assert.deepStrictEqual(w.calls.remove, [100]);
    assert.equal(w.alarms.size, 0);
    assert.equal(w.calls.execute.length, 0);
  });

  test('a 200 sign-in page on BASE is not ok: the Log in click runs', async () => {
    for (const html of ['<form><input type="password" name="pw"></form>', '<a>Sign in with SSO</a>', '<button>Log in</button>']) {
      const w = setup({ baseText: html });
      await w.start();
      await w.updated(100, { status: 'complete' }, { url: BASE });
      assert.equal(w.rec().result, 'running', html);
      assert.equal(w.calls.execute.length, 1);
    }
  });

  test('a page with the bookings marker is ok even if it mentions a login word', async () => {
    const w = setup({ baseText: '<div data-idonly="1"></div><a>Sign in with SSO</a>' });
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: BASE });
    assert.equal(w.rec().result, 'ok');
  });

  test('401 and 403 on BASE are not signed in', async () => {
    for (const status of [401, 403]) {
      const w = setup({ fetch: (url) => (url.startsWith('https://spectrum') ? okResp() : { ok: false, status, type: 'basic', text: async () => 'data-idonly' }) });
      await w.start();
      await w.updated(100, { status: 'complete' }, { url: BASE });
      assert.equal(w.rec().result, 'running');
      assert.equal(w.calls.execute.length, 1);
    }
  });

  test('give-up alarm while onUpdated is mid-fetch: one result, never back to running', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const w = setup({ fetch: async (url) => (url.startsWith('https://spectrum') ? okResp() : (await gate, okResp())) });
    await w.start();
    const seen = [];
    w.updated(100, { status: 'complete' }, { url: BASE });
    await w.settle();
    await w.alarm('timeedit_reconnect_giveup');
    seen.push(w.rec().result);
    release();
    for (let i = 0; i < 5; i++) await w.settle();
    seen.push(w.rec().result);
    assert.deepStrictEqual(seen, ['running', 'ok']);
    assert.equal(w.rec().endedAt, w.clock.now);
    assert.deepStrictEqual(w.calls.remove, [100]);
  });

  test('give-up alarm after a mid-fetch sign-in page still ends the try as failed', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const w = setup({ fetch: async (url) => (url.startsWith('https://spectrum') ? okResp() : (await gate, okResp('<input type="password">'))) });
    await w.start();
    w.updated(100, { status: 'complete' }, { url: BASE });
    await w.settle();
    await w.alarm('timeedit_reconnect_giveup');
    release();
    for (let i = 0; i < 5; i++) await w.settle();
    assert.equal(w.rec().result, 'failed');
    assert.deepStrictEqual(w.calls.remove, [100]);
  });

  test('off TimeEdit: a timer ends the try near OFF_MS + 200 without the alarm', async () => {
    const w = setup();
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: 'https://login.microsoftonline.com/x' });
    assert.equal(w.timers.length, 1);
    assert.equal(w.timers[0].ms, 10200);
    w.clock.now += 5000;
    w.timers[0].fn();
    await w.settle();
    assert.equal(w.rec().result, 'running');
    w.clock.now += 5200;
    w.timers[0].fn();
    await w.settle();
    assert.equal(w.rec().result, 'failed');
    assert.deepStrictEqual(w.calls.remove, [100]);
  });

  test('the off timer does nothing once the tab is back on TimeEdit', async () => {
    const w = setup();
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: 'https://login.microsoftonline.com/x' });
    await w.updated(100, { status: 'complete' }, { url: BASE });
    w.clock.now += 11000;
    w.timers[0].fn();
    await w.settle();
    assert.equal(w.rec().result, 'ok');
  });

  test('off, back on TimeEdit, off again within 1 s: the first timer does not end the try', async () => {
    const w = setup({ baseText: '<button>Log in</button>' });
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: 'https://login.microsoftonline.com/x' });
    const t0 = w.clock.now;
    w.clock.now = t0 + 100;
    await w.updated(100, { status: 'complete' }, { url: BASE });
    assert.equal(w.rec().offSince, undefined);
    w.clock.now = t0 + 500;
    await w.updated(100, { status: 'complete' }, { url: 'https://login.microsoftonline.com/y' });
    assert.equal(w.timers.length, 2);
    w.clock.now = t0 + 10200;
    w.timers[0].fn();
    await w.settle();
    assert.equal(w.rec().result, 'running');
    assert.equal(w.rec().offSince, t0 + 500);
    w.clock.now = t0 + 10700;
    w.timers[1].fn();
    await w.settle();
    assert.equal(w.rec().result, 'failed');
  });

  test('BASE not yet signed in (412): clicks Log in with up to 10 tries', async () => {
    const w = setup({
      fetch: (url) => (url.startsWith('https://spectrum') ? { ok: true, status: 200, type: 'basic' } : { ok: false, status: 412, type: 'basic' }),
    });
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: BASE });
    assert.equal(w.rec().result, 'running');
    assert.equal(w.calls.execute.length, 1);
    const call = w.calls.execute[0];
    assert.equal(call.target.tabId, 100);
    assert.equal(typeof call.func, 'function');
    const [source, flags, tries] = call.args;
    const re = new RegExp(source, flags);
    assert.ok(re.test('  Log in '));
    assert.ok(re.test('LOGIN'));
    assert.ok(!re.test('Sign in with SSO'));
    assert.equal(tries, 10);
  });

  test('other cloud.timeedit.net page: Log in pattern; www.timeedit.net: sso pattern with 25 tries', async () => {
    const w2 = setup();
    await w2.start();
    await w2.updated(100, { status: 'complete' }, { url: 'https://cloud.timeedit.net/my_um/other/page' });
    assert.equal(w2.calls.execute.length, 1);
    assert.ok(new RegExp(w2.calls.execute[0].args[0], w2.calls.execute[0].args[1]).test('Log in'));
    assert.equal(w2.calls.execute[0].args[2], 10);

    const w3 = setup();
    await w3.start();
    await w3.updated(100, { status: 'complete' }, { url: 'https://www.timeedit.net/deep-link?x=1' });
    assert.equal(w3.calls.execute.length, 1);
    const [source, flags, tries] = w3.calls.execute[0].args;
    const re = new RegExp(source, flags);
    assert.ok(re.test('Sign in with SSO'));
    assert.ok(!re.test('Log in'));
    assert.equal(tries, 25);
  });

  test('a Microsoft page never gets a script, and a tab that stays there is closed as failed', async () => {
    const w = setup();
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: 'https://login.microsoftonline.com/common/oauth2/authorize' });
    assert.equal(w.calls.execute.length, 0);
    assert.equal(w.rec().result, 'running');
    assert.ok(typeof w.rec().offSince === 'number');
    assert.ok(w.alarms.has('timeedit_reconnect_off'));
    w.clock.now += 10000;
    await w.alarm('timeedit_reconnect_off');
    assert.equal(w.rec().result, 'failed');
    assert.deepStrictEqual(w.calls.remove, [100]);
    assert.equal(w.calls.execute.length, 0);
  });

  test('a page with no url (no host permission) is treated as off TimeEdit, never scripted', async () => {
    const w = setup();
    await w.start();
    await w.updated(100, { status: 'complete' }, {});
    assert.equal(w.calls.execute.length, 0);
    assert.ok(typeof w.rec().offSince === 'number');
  });

  test('passing through Microsoft and back to TimeEdit clears the off timer', async () => {
    const w = setup();
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: 'https://login.microsoftonline.com/x' });
    await w.updated(100, { status: 'complete' }, { url: BASE });
    assert.equal(w.rec().result, 'ok');
    w.clock.now += 20000;
    await w.alarm('timeedit_reconnect_off');
    assert.equal(w.rec().result, 'ok');
  });

  test('events for other tabs are ignored', async () => {
    const w = setup();
    await w.start();
    await w.updated(999, { status: 'complete' }, { url: BASE });
    await w.removed(999);
    assert.equal(w.rec().result, 'running');
    assert.equal(w.calls.execute.length, 0);
    assert.equal(w.calls.remove.length, 0);
  });

  test('events are ignored when nothing is running', async () => {
    const w = setup();
    w.store.timeeditReconnect = { at: w.clock.now - 1000, result: 'failed', endedAt: w.clock.now };
    await w.updated(100, { status: 'complete' }, { url: BASE });
    assert.equal(w.rec().result, 'failed');
    assert.equal(w.calls.execute.length, 0);
  });

  test('loading events (not complete) are ignored', async () => {
    const w = setup();
    await w.start();
    await w.updated(100, { status: 'loading' }, { url: BASE });
    assert.equal(w.rec().result, 'running');
  });

  test('give-up alarm ends a running try as failed and removes the tab', async () => {
    const w = setup();
    await w.start();
    await w.alarm('timeedit_reconnect_giveup');
    assert.equal(w.rec().result, 'failed');
    assert.deepStrictEqual(w.calls.remove, [100]);
    assert.equal(w.alarms.size, 0);
  });

  test('give-up alarm after the try already ended changes nothing', async () => {
    const w = setup();
    await w.start();
    await w.updated(100, { status: 'complete' }, { url: BASE });
    assert.equal(w.rec().result, 'ok');
    await w.alarm('timeedit_reconnect_giveup');
    assert.equal(w.rec().result, 'ok');
  });

  test('the user closing the tab counts as failed, without a second remove', async () => {
    const w = setup();
    await w.start();
    await w.removed(100);
    assert.equal(w.rec().result, 'failed');
    assert.equal(w.calls.remove.length, 0);
    assert.equal(w.alarms.size, 0);
  });
});

describe('click script', () => {
  test('timeeditRcClickInPage clicks the first visible matching button once', () => {
    const w = setup();
    const clicked = [];
    const mk = (text, visible, tag) => ({
      tagName: tag || 'BUTTON',
      textContent: text,
      value: text,
      offsetParent: visible ? {} : null,
      getClientRects: () => (visible ? [{}] : []),
      click: () => clicked.push(text),
    });
    const nodes = [mk('Help', true), mk('Log in', false), mk('Log in', true), mk('Log in', true)];
    let tick = null;
    const win = {};
    const doc = { querySelectorAll: () => nodes };
    const fn = vm.runInNewContext('(' + w.ctx.timeeditRcClickInPage.toString() + ')', {
      window: win,
      document: doc,
      setInterval: (f) => { tick = f; return 1; },
      clearInterval: () => { tick = null; },
      RegExp,
      String,
    });
    fn('^\\s*log ?in\\s*$', 'i', 10);
    assert.deepStrictEqual(clicked, ['Log in']);
    // a second injection on the same page load does nothing
    fn('^\\s*log ?in\\s*$', 'i', 10);
    assert.deepStrictEqual(clicked, ['Log in']);
    assert.equal(tick, null);
  });
});
