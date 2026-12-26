'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'spectrum_extension', 'frontend', 'timetable', 'timeedit-source.js');
const ctx = vm.createContext({});
new vm.Script(fs.readFileSync(FILE, 'utf8'), { filename: FILE }).runInContext(ctx);

// Results come from another realm; round-trip through JSON so deepStrictEqual can compare them.
const plain = (v) => JSON.parse(JSON.stringify(v));
const view = (input) => plain(ctx.timeeditSourceView(input));

const NOW = 1_800_000_000_000;
const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const cls = (code) => ({ courseId: '1', courseCode: code, occ: 'OCC 1', dayIndex: 1, startHour: 9, startMin: 0, endHour: 10, endMin: 0 });
const timetable = (extra) => Object.assign({ fetchedAt: NOW - 2 * HOUR, classes: [cls('WIA2003')], missing: [] }, extra || {});
const base = (extra) =>
  Object.assign(
    { permission: true, timetable: null, status: null, reconnect: null, cardDismissed: false, icsActive: false, now: NOW },
    extra || {}
  );

describe('timeeditSourceView', () => {
  test('ics active hides everything', () => {
    const v = view(base({ icsActive: true, permission: false, timetable: timetable(), status: { status: 'signed-out', at: NOW } }));
    assert.deepStrictEqual(v, { pill: null, card: null, notes: [] });
  });

  test('no permission: grey attendance pill and connect card', () => {
    const v = view(base({ permission: false }));
    assert.equal(v.pill.tone, 'grey');
    assert.equal(v.pill.text.key, 'sourceAttendance');
    assert.equal(v.pill.action, null);
    assert.deepStrictEqual(v.card, { kind: 'connect', savedTimes: false });
  });

  test('no permission and card dismissed: pill brings the card back', () => {
    const v = view(base({ permission: false, cardDismissed: true }));
    assert.equal(v.card, null);
    assert.equal(v.pill.action, 'show-card');
    assert.equal(v.pill.text.key, 'sourceAttendance');
  });

  test('not-found with nothing saved: grey pill and not-found card', () => {
    const v = view(base({ status: { status: 'not-found', at: NOW } }));
    assert.equal(v.pill.tone, 'grey');
    assert.equal(v.pill.text.key, 'sourceAttendance');
    assert.deepStrictEqual(v.card, { kind: 'not-found', savedTimes: false });
  });

  test('not-found but saved classes exist: normal connected view', () => {
    const v = view(base({ status: { status: 'not-found', at: NOW }, timetable: timetable() }));
    assert.equal(v.pill.tone, 'green');
    assert.equal(v.card, null);
  });

  test('signed out and reconnect running: orange reconnecting pill, no card', () => {
    const v = view(base({
      status: { status: 'signed-out', at: NOW - 5000 },
      timetable: timetable(),
      reconnect: { at: NOW - 10000, result: 'running', tabId: 4 },
    }));
    assert.equal(v.pill.tone, 'orange');
    assert.equal(v.pill.text.key, 'sourceReconnecting');
    assert.equal(v.pill.action, null);
    assert.equal(v.card, null);
  });

  test('a running record older than 60 s is stale: sign-in card', () => {
    const v = view(base({
      status: { status: 'signed-out', at: NOW - 90000 },
      timetable: timetable(),
      reconnect: { at: NOW - 61000, result: 'running', tabId: 4 },
    }));
    assert.equal(v.pill.tone, 'orange');
    assert.equal(v.pill.text.key, 'sourceTimeEdit');
    assert.deepStrictEqual(v.card, { kind: 'sign-in', savedTimes: true });
  });

  test('signed out, no reconnect yet: sign-in card with saved times', () => {
    const v = view(base({ status: { status: 'signed-out', at: NOW }, timetable: timetable() }));
    assert.deepStrictEqual(v.card, { kind: 'sign-in', savedTimes: true });
    assert.equal(v.pill.text.key, 'sourceTimeEdit');
    assert.equal(v.pill.text.params.ago.key, 'agoHours');
    assert.equal(v.pill.text.params.ago.params.n, 2);
  });

  test('signed out with nothing saved: attendance pill, sign-in card without saved times', () => {
    const v = view(base({ status: { status: 'signed-out', at: NOW } }));
    assert.equal(v.pill.text.key, 'sourceAttendance');
    assert.deepStrictEqual(v.card, { kind: 'sign-in', savedTimes: false });
  });

  test('spectrum-out reconnect newer than the status: no TimeEdit card', () => {
    const v = view(base({
      status: { status: 'signed-out', at: NOW - 20000 },
      timetable: timetable(),
      reconnect: { at: NOW - 10000, result: 'spectrum-out' },
    }));
    assert.equal(v.card, null);
    assert.equal(v.pill.tone, 'orange');
  });

  test('spectrum-out 15 s old hides the card; 2 min old shows the sign-in card', () => {
    const status = { status: 'signed-out', at: NOW - 600000 };
    const fresh = view(base({ status, timetable: timetable(), reconnect: { at: NOW - 15000, result: 'spectrum-out' } }));
    assert.equal(fresh.card, null);
    const stale = view(base({ status, timetable: timetable(), reconnect: { at: NOW - 2 * MIN, result: 'spectrum-out' } }));
    assert.deepStrictEqual(stale.card, { kind: 'sign-in', savedTimes: true });
    assert.equal(stale.pill.tone, 'orange');
  });

  test('spectrum-out reconnect older than the status: sign-in card again', () => {
    const v = view(base({
      status: { status: 'signed-out', at: NOW - 1000 },
      timetable: timetable(),
      reconnect: { at: NOW - 10000, result: 'spectrum-out' },
    }));
    assert.deepStrictEqual(v.card, { kind: 'sign-in', savedTimes: true });
  });

  test('a stale spectrum-out ended as failed: the sign-in card is back', () => {
    const v = view(base({
      status: { status: 'signed-out', at: NOW - 600000 },
      timetable: timetable(),
      reconnect: { at: NOW - 1000, result: 'failed', triedAt: NOW - 2 * HOUR, endedAt: NOW - 1000 },
    }));
    assert.deepStrictEqual(v.card, { kind: 'sign-in', savedTimes: true });
  });

  test('failed reconnect newer than the status: sign-in card', () => {
    const v = view(base({
      status: { status: 'signed-out', at: NOW - 60000 },
      timetable: timetable(),
      reconnect: { at: NOW - 30000, result: 'failed', endedAt: NOW - 2000 },
    }));
    assert.deepStrictEqual(v.card, { kind: 'sign-in', savedTimes: true });
  });

  test('reconnect just succeeded, refresh pending: still reconnecting, then sign-in card once stale', () => {
    const rc = { at: NOW - 20000, result: 'ok', endedAt: NOW - 3000 };
    const status = { status: 'signed-out', at: NOW - 60000 };
    const fresh = view(base({ status, timetable: timetable(), reconnect: rc }));
    assert.equal(fresh.pill.text.key, 'sourceReconnecting');
    assert.equal(fresh.card, null);
    const old = view(base({ status, timetable: timetable(), reconnect: { at: NOW - 200000, result: 'ok', endedAt: NOW - 190000 } }));
    assert.deepStrictEqual(old.card, { kind: 'sign-in', savedTimes: true });
  });

  test('connected: green pill with refresh and no card', () => {
    const v = view(base({ status: { status: 'ok', at: NOW }, timetable: timetable() }));
    assert.equal(v.pill.tone, 'green');
    assert.equal(v.pill.refresh, true);
    assert.equal(v.pill.action, 'refresh');
    assert.equal(v.card, null);
    assert.deepStrictEqual(v.notes, []);
  });

  test('permission but nothing saved and no status, busy: connecting pill', () => {
    const v = view(base({ busy: true }));
    assert.equal(v.pill.tone, 'grey');
    assert.equal(v.pill.text.key, 'sourceConnecting');
    assert.equal(v.card, null);
  });

  test('permission but nothing saved, not busy: grey attendance pill with the refresh icon', () => {
    for (const status of [null, { status: 'no-permission', at: NOW }]) {
      const v = view(base({ status }));
      assert.equal(v.pill.tone, 'grey');
      assert.equal(v.pill.text.key, 'sourceAttendance');
      assert.equal(v.pill.refresh, true);
      assert.equal(v.pill.action, 'refresh');
      assert.equal(v.card, null);
    }
  });

  test('signed out and not reconnecting: orange pill is a refresh button', () => {
    const v = view(base({ status: { status: 'signed-out', at: NOW }, timetable: timetable() }));
    assert.equal(v.pill.tone, 'orange');
    assert.equal(v.pill.refresh, true);
    assert.equal(v.pill.action, 'refresh');
  });

  test('ago ranges', () => {
    const ago = (ms) => view(base({ status: { status: 'ok', at: NOW }, timetable: timetable({ fetchedAt: NOW - ms }) })).pill.text.params.ago;
    assert.deepStrictEqual(ago(30 * 1000), { key: 'agoNow', params: {} });
    assert.deepStrictEqual(ago(59999), { key: 'agoNow', params: {} });
    assert.deepStrictEqual(ago(60000), { key: 'agoMinutes', params: { n: 1 } });
    assert.deepStrictEqual(ago(59 * MIN + 59000), { key: 'agoMinutes', params: { n: 59 } });
    assert.deepStrictEqual(ago(HOUR), { key: 'agoHours', params: { n: 1 } });
    assert.deepStrictEqual(ago(23 * HOUR + 30 * MIN), { key: 'agoHours', params: { n: 23 } });
    assert.deepStrictEqual(ago(DAY), { key: 'agoDays', params: { n: 1 } });
    assert.deepStrictEqual(ago(3 * DAY + 5 * HOUR), { key: 'agoDays', params: { n: 3 } });
  });

  test('notes: not-found, no-classes and no-occ', () => {
    const tt = timetable({
      missing: [
        { courseCode: 'AAA1111', why: 'not-found' },
        { courseCode: 'BBB2222', why: 'no-classes' },
        { courseCode: 'CCC3333', why: 'no-occ' },
      ],
    });
    const v = view(base({ status: { status: 'ok', at: NOW }, timetable: tt }));
    assert.deepStrictEqual(v.notes, [
      { key: 'noteNotFound', params: { code: 'AAA1111, BBB2222' } },
      { key: 'noteNoOcc', params: { code: 'CCC3333' } },
    ]);
  });

  test('notes: failed fetch keeps saved times only when the course has saved classes', () => {
    const tt = timetable({
      classes: [cls('WIA2003')],
      missing: [
        { courseCode: 'WIA2003', why: 'fetch-failed' },
        { courseCode: 'WIB1001', why: 'bad-reply' },
        { courseCode: 'WIC1002', why: 'fetch-failed' },
      ],
    });
    const v = view(base({ status: { status: 'ok', at: NOW }, timetable: tt }));
    assert.deepStrictEqual(v.notes, [
      { key: 'noteKeptSaved', params: { code: 'WIA2003' } },
      { key: 'noteFailedAttendance', params: { code: 'WIB1001, WIC1002' } },
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// DOM side: the once-only guards, with a fake document, chrome and popup.
// ---------------------------------------------------------------------------------------------
function loadDom(opts = {}) {
  const store = Object.assign({}, opts.store || {});
  const sent = [];
  const prompts = [];
  const tabs = [];
  const claimedAtCreate = [];
  const fetcher = { refreshes: 0, release: null };
  const el = (extra) => Object.assign({ dataset: {}, style: {}, hidden: true, innerHTML: '', textContent: '', title: '', addEventListener() {} }, extra || {});
  const refreshEl = el({ attrs: [], toggleAttribute(name, force) { this.attrs.push([name, force]); } });
  const pillEl = el({ querySelector: () => refreshEl });
  const els = { 'tt-source-pill': pillEl, 'tt-source-text': el(), 'tt-timeedit-card': el(), 'tt-timeedit-note': el() };
  const listeners = [];
  const sandbox = {
    document: { getElementById: (id) => els[id] || null },
    chrome: {
      storage: {
        local: {
          get: async (keys) => {
            const out = {};
            for (const k of [].concat(keys)) if (k in store) out[k] = JSON.parse(JSON.stringify(store[k]));
            return out;
          },
          set: async (obj) => Object.assign(store, obj),
        },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
      runtime: { sendMessage: (msg) => { sent.push(msg); return Promise.resolve({}); } },
      permissions: { request: async () => true },
      tabs: { create: (props) => { claimedAtCreate.push(typeof store.timeeditManualSignInAt === 'number'); tabs.push(JSON.parse(JSON.stringify(props))); } },
    },
    TimeEditFetcher: {
      ORIGIN: 'https://cloud.timeedit.net/*',
      WWW_ORIGIN: 'https://www.timeedit.net/*',
      BASE: 'https://cloud.timeedit.net/my_um/web/students/',
      hasPermission: async () => opts.permission !== false,
      refreshIfDue: async () => {
        fetcher.refreshes++;
        if (opts.holdRefresh) await new Promise((r) => { fetcher.release = r; });
        if (typeof opts.onRefresh === 'function') await opts.onRefresh(store, listeners);
      },
    },
    popupShowLoginPrompt: opts.noPrompt ? undefined : (arg) => prompts.push(arg),
  };
  if (opts.courses) sandbox.coursesData = opts.courses;
  const c = vm.createContext(sandbox);
  new vm.Script(fs.readFileSync(FILE, 'utf8'), { filename: FILE }).runInContext(c);
  const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
  return {
    c, store, sent, prompts, tabs, claimedAtCreate, els, fetcher, refreshEl, listeners, settle,
    render: async () => { await c.timetableRenderTimeEditSource(); await settle(); },
    mark: (name) => vm.runInContext(name, c),
  };
}

describe('timetableRenderTimeEditSource guards', () => {
  const T = Date.now();
  const signedOut = (at) => ({ status: 'signed-out', at: at === undefined ? T - 60000 : at });
  const tt = () => ({ fetchedAt: T - HOUR, classes: [], missing: [] });
  const COURSES = () => [{ id: 1, code: 'WIA2003' }];

  test('ten renders for one status.at send one reconnect message', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(), timeeditTimetable: tt() } });
    for (let i = 0; i < 10; i++) await d.render();
    assert.equal(d.sent.length, 1);
    assert.deepStrictEqual(plain(d.sent[0]), { type: 'TIMEEDIT_RECONNECT' });
    d.store.timeeditStatus = signedOut(T - 1000);
    await d.render();
    assert.equal(d.sent.length, 2);
  });

  test('a past fetch with zero classes still asks; no past fetch does not', async () => {
    const a = loadDom({ store: { timeeditStatus: signedOut(), timeeditTimetable: tt() } });
    await a.render();
    assert.equal(a.sent.length, 1);
    const b = loadDom({ store: { timeeditStatus: signedOut() } });
    await b.render();
    assert.equal(b.sent.length, 0);
  });

  test('no message when a newer reconnect record exists for this sign-out', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(), timeeditTimetable: tt(), timeeditReconnect: { at: T - 30000, result: 'failed', endedAt: T - 20000 } } });
    await d.render();
    assert.equal(d.sent.length, 0);
  });

  test('spectrum-out seen on 5 renders shows the Spectrum login prompt once', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(), timeeditTimetable: tt(), timeeditReconnect: { at: T - 30000, result: 'spectrum-out' } } });
    for (let i = 0; i < 5; i++) await d.render();
    assert.equal(d.prompts.length, 1);
    assert.deepStrictEqual(plain(d.prompts[0]), { reason: 'expired', showModal: true });
  });

  test('spectrum-out older than the status does not prompt; a missing prompt function is fine', async () => {
    const a = loadDom({ store: { timeeditStatus: signedOut(T - 1000), timeeditTimetable: tt(), timeeditReconnect: { at: T - 30000, result: 'spectrum-out' } } });
    await a.render();
    assert.equal(a.prompts.length, 0);
    const b = loadDom({ noPrompt: true, store: { timeeditStatus: signedOut(), timeeditTimetable: tt(), timeeditReconnect: { at: T - 30000, result: 'spectrum-out' } } });
    await b.render();
    assert.equal(b.prompts.length, 0);
  });

  test('a spectrum-out record 5 minutes old never shows the Spectrum login prompt', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(T - 10 * 60000), timeeditTimetable: tt(), timeeditReconnect: { at: T - 5 * 60000, result: 'spectrum-out' } } });
    for (let i = 0; i < 3; i++) await d.render();
    assert.equal(d.prompts.length, 0);
    // the stale verdict is re-checked by the service worker, once per record
    assert.equal(d.sent.length, 1);
    assert.deepStrictEqual(plain(d.sent[0]), { type: 'TIMEEDIT_RECONNECT' });
  });

  test('stale spectrum-out re-check: worker writes a fresh spectrum-out, the prompt shows once', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(T - 10 * 60000), timeeditTimetable: tt(), timeeditReconnect: { at: T - 2 * 60000, result: 'spectrum-out' } } });
    await d.render();
    await d.render();
    assert.equal(d.sent.length, 1);
    assert.equal(d.prompts.length, 0);
    d.store.timeeditReconnect = { at: Date.now(), result: 'spectrum-out' };
    d.listeners[0]({ timeeditReconnect: { newValue: d.store.timeeditReconnect } }, 'local');
    await d.settle();
    await d.render();
    assert.equal(d.prompts.length, 1);
    assert.equal(d.sent.length, 1);
  });

  test('stale spectrum-out re-check ended as failed: no more sends, no prompt', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(T - 10 * 60000), timeeditTimetable: tt(), timeeditReconnect: { at: T - 2 * 60000, result: 'spectrum-out' } } });
    await d.render();
    d.store.timeeditReconnect = { at: Date.now(), result: 'failed', endedAt: Date.now() };
    await d.render();
    assert.equal(d.sent.length, 1);
    assert.equal(d.prompts.length, 0);
  });

  test('spectrum-out under 60 s old: prompt, and no re-check send', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(T - 10 * 60000), timeeditTimetable: tt(), timeeditReconnect: { at: T - 20000, result: 'spectrum-out' } } });
    await d.render();
    assert.equal(d.sent.length, 0);
    assert.equal(d.prompts.length, 1);
  });

  test('stale spectrum-out 2 min old: the sign-in card shows and one re-check is sent (a manual claim only changes the worker answer)', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(T - 10 * 60000), timeeditTimetable: tt(), timeeditManualSignInAt: T - 60000, timeeditReconnect: { at: T - 2 * 60000, result: 'spectrum-out' } } });
    await d.render();
    await d.render();
    assert.equal(d.sent.length, 1);
    assert.equal(d.els['tt-timeedit-card'].hidden, false);
    assert.ok(d.els['tt-timeedit-card'].innerHTML.includes('data-te-action="sign-in"'));
    assert.equal(d.prompts.length, 0);
  });

  test('the manual sign-in claim is stored before the visible tab opens', async () => {
    const d = loadDom({
      store: { timeeditStatus: signedOut(T - 60000), timeeditTimetable: tt() },
      onRefresh: async (store) => { store.timeeditStatus = { status: 'signed-out', at: T - 100 }; },
    });
    d.c.timeeditSourceConnect();
    await d.settle();
    assert.equal(d.tabs.length, 1);
    assert.deepStrictEqual(plain(d.claimedAtCreate), [true]);
    assert.equal(typeof d.store.timeeditManualSignInAt, 'number');
  });

  test('a popup reopened within 10 min of a manual sign-in refreshes once and opens no tab', async () => {
    const d = loadDom({ courses: COURSES(), store: { timeeditStatus: signedOut(T - 10 * 60000), timeeditTimetable: tt(), timeeditManualSignInAt: T - 2 * 60000 } });
    await d.render();
    await d.settle();
    await d.render();
    await d.settle();
    assert.equal(d.fetcher.refreshes, 1);
    assert.equal(d.tabs.length, 0);
  });

  test('manual claim: no refresh until courses load, then exactly one', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(T - 10 * 60000), timeeditTimetable: tt(), timeeditManualSignInAt: T - 2 * 60000 } });
    await d.render();
    await d.settle();
    assert.equal(d.fetcher.refreshes, 0);
    assert.equal(d.mark('timeeditSourceManualRefreshedFor'), null);
    d.c.coursesData = COURSES();
    await d.render();
    await d.settle();
    await d.render();
    await d.settle();
    assert.equal(d.fetcher.refreshes, 1);
    assert.equal(d.tabs.length, 0);
  });

  test('reconnect ok while closed: no refresh until courses load, then exactly one', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(T - 60000), timeeditTimetable: tt(), timeeditReconnect: { at: T - 30000, result: 'ok', endedAt: T - 10000 } } });
    await d.render();
    await d.settle();
    assert.equal(d.fetcher.refreshes, 0);
    assert.equal(d.mark('timeeditSourceRefreshedFor'), null);
    d.c.coursesData = COURSES();
    await d.render();
    await d.settle();
    await d.render();
    await d.settle();
    assert.equal(d.fetcher.refreshes, 1);
    assert.equal(d.mark('timeeditSourceRefreshedFor'), T - 10000);
  });

  test('a manual sign-in claim older than 10 min does not refresh', async () => {
    const d = loadDom({ courses: COURSES(), store: { timeeditStatus: signedOut(T - 20 * 60000), timeeditTimetable: tt(), timeeditManualSignInAt: T - 11 * 60000 } });
    await d.render();
    await d.settle();
    await d.render();
    await d.settle();
    assert.equal(d.fetcher.refreshes, 0);
    assert.equal(d.tabs.length, 0);
  });

  test('Sign in click does not refresh again for its own claim', async () => {
    const d = loadDom({
      courses: COURSES(),
      store: { timeeditStatus: signedOut(T - 60000), timeeditTimetable: tt() },
      onRefresh: async (store) => { store.timeeditStatus = { status: 'signed-out', at: T - 100 }; },
    });
    d.c.timeeditSourceConnect();
    await d.settle();
    await d.settle();
    await d.render();
    await d.settle();
    assert.equal(d.fetcher.refreshes, 1);
    assert.equal(d.tabs.length, 1);
  });

  test('spectrum-out written while the popup is open (running -> spectrum-out) prompts once', async () => {
    const d = loadDom({ store: { timeeditStatus: signedOut(), timeeditTimetable: tt(), timeeditReconnect: { at: T - 1000, result: 'running' } } });
    await d.render();
    assert.equal(d.prompts.length, 0);
    d.store.timeeditReconnect = { at: T - 1000, result: 'spectrum-out' };
    d.listeners[0]({ timeeditReconnect: { oldValue: { result: 'running' }, newValue: d.store.timeeditReconnect } }, 'local');
    await d.settle();
    await d.render();
    assert.equal(d.prompts.length, 1);
  });

  test('Sign in click, refresh finds signed-out: one visible tab and no reconnect message, even across the listener render', async () => {
    const d = loadDom({
      store: { timeeditStatus: signedOut(T - 60000), timeeditTimetable: tt() },
      onRefresh: async (store, listeners) => {
        store.timeeditStatus = { status: 'signed-out', at: T - 100 };
        listeners[0]({ timeeditStatus: {} }, 'local');
        await new Promise((r) => setImmediate(r));
      },
    });
    d.c.timeeditSourceConnect();
    await d.settle();
    await d.settle();
    assert.deepStrictEqual(plain(d.tabs), [{ url: 'https://cloud.timeedit.net/my_um/web/students/', active: true }]);
    assert.equal(d.sent.length, 0);
    assert.equal(d.mark('timeeditSourceConnectBusy'), false);
    await d.render();
    assert.equal(d.sent.length, 0);
  });

  test('Sign in click while a refresh is already running, and a double click: still one tab', async () => {
    const d = loadDom({
      holdRefresh: true,
      store: { timeeditStatus: signedOut(T - 60000), timeeditTimetable: tt() },
      onRefresh: async (store) => { store.timeeditStatus = { status: 'signed-out', at: T - 100 }; },
    });
    d.c.timeeditSourceRefresh();
    d.c.timeeditSourceConnect();
    d.c.timeeditSourceConnect();
    await d.settle();
    d.fetcher.release();
    await d.settle();
    await d.settle();
    assert.equal(d.tabs.length, 1);
    assert.equal(d.fetcher.refreshes, 1);
    assert.equal(d.sent.length, 0);
  });

  test('Sign in click, refresh finds the session back: no tab', async () => {
    const d = loadDom({
      store: { timeeditStatus: signedOut(T - 60000), timeeditTimetable: tt() },
      onRefresh: async (store) => { store.timeeditStatus = { status: 'ok', at: T - 100 }; },
    });
    d.c.timeeditSourceConnect();
    await d.settle();
    assert.equal(d.tabs.length, 0);
  });

  test('first Connect with nothing saved shows Connecting, a later refresh with a green pill shows Updating', async () => {
    const d = loadDom({ holdRefresh: true, store: {} });
    d.c.timeeditSourceRefresh();
    await d.settle();
    assert.equal(d.els['tt-source-text'].textContent, 'sourceConnecting');
    d.fetcher.release();
    await d.settle();
    d.store.timeeditStatus = { status: 'ok', at: T };
    d.store.timeeditTimetable = tt();
    d.c.timeeditSourceRefresh();
    await d.settle();
    assert.equal(d.els['tt-source-text'].textContent, 'sourceUpdating');
    d.fetcher.release();
    await d.settle();
  });

  test('a reconnect that finished while the popup was closed forces one refresh', async () => {
    const d = loadDom({ courses: COURSES(), store: { timeeditStatus: signedOut(), timeeditTimetable: tt(), timeeditReconnect: { at: T - 30000, result: 'ok', endedAt: T - 10000 } } });
    for (let i = 0; i < 4; i++) await d.render();
    assert.equal(d.fetcher.refreshes, 1);
    assert.equal(d.mark('timeeditSourceRefreshedFor'), T - 10000);
  });

  test('storage.onChanged running -> ok refreshes once, and a later render does not refresh again', async () => {
    const d = loadDom({ courses: COURSES(), store: { timeeditStatus: signedOut(), timeeditTimetable: tt(), timeeditReconnect: { at: T - 30000, result: 'ok', endedAt: T - 10000 } } });
    d.listeners[0](
      { timeeditReconnect: { oldValue: { result: 'running' }, newValue: { result: 'ok', endedAt: T - 10000 } } },
      'local'
    );
    await d.settle();
    await d.render();
    assert.equal(d.fetcher.refreshes, 1);
  });

  test('timeeditSourceRefresh returns the in-flight promise while busy', async () => {
    const d = loadDom({ holdRefresh: true, store: { timeeditStatus: { status: 'ok', at: T }, timeeditTimetable: tt() } });
    const p1 = d.c.timeeditSourceRefresh();
    const p2 = d.c.timeeditSourceRefresh();
    assert.equal(p1, p2);
    await d.settle();
    assert.equal(d.fetcher.refreshes, 1);
    d.fetcher.release();
    await p1;
    assert.equal(d.fetcher.refreshes, 1);
    assert.equal(d.mark('timeeditSourceBusy'), false);
    assert.notEqual(d.c.timeeditSourceRefresh(), p1);
  });

  test('the refresh icon is toggled with the hidden attribute', async () => {
    const d = loadDom({ store: { timeeditStatus: { status: 'ok', at: T }, timeeditTimetable: tt() } });
    await d.render();
    assert.deepStrictEqual(d.refreshEl.attrs[d.refreshEl.attrs.length - 1], ['hidden', false]);
  });
});
