/**
 * dev/smoke/chrome-stub.js
 *
 * In-memory fake of window.chrome, injected with page.addInitScript BEFORE any
 * page script runs. Covers every chrome.* API the popup, the modules and
 * pptx_viewer call (both callback and Promise styles work, because the real
 * call sites use both).
 *
 * - storage.local.set fires storage.onChanged listeners like Chrome does.
 * - runtime.sendMessage records the message in window.__smoke.messages and
 *   resolves undefined.
 * - Initial storage content comes from window.__SMOKE_FIXTURE (set by the
 *   runner before this script).
 * - Math.random is replaced with a seeded PRNG so renders are deterministic.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- PRNG
  // mulberry32 with a fixed seed: deterministic across runs.
  var SEED = 0x5eed;
  Math.random = (function (a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })(SEED);

  var __smoke = (window.__smoke = {
    messages: [],
    storageListeners: []
  });

  // ---------------------------------------------------------------- storage
  var store = {};
  try {
    var fx = window.__SMOKE_FIXTURE;
    if (fx && typeof fx === 'object') {
      Object.keys(fx).forEach(function (k) { store[k] = fx[k]; });
    }
  } catch (e) { /* fixture is optional */ }

  function clone(v) {
    if (v === undefined) return undefined;
    return JSON.parse(JSON.stringify(v));
  }

  function fireChange(changes, areaName) {
    __smoke.storageListeners.slice().forEach(function (fn) {
      try { fn(changes, areaName); } catch (e) { /* listener errors are isolated */ }
    });
  }

  function makeChanges(oldArea, newArea) {
    var changes = {};
    var seen = {};
    Object.keys(oldArea).forEach(function (k) {
      seen[k] = true;
      if (!(k in newArea)) {
        changes[k] = { oldValue: oldArea[k] };
      } else if (JSON.stringify(oldArea[k]) !== JSON.stringify(newArea[k])) {
        changes[k] = { oldValue: oldArea[k], newValue: newArea[k] };
      }
    });
    Object.keys(newArea).forEach(function (k) {
      if (seen[k]) return;
      changes[k] = { newValue: newArea[k] };
    });
    return changes;
  }

  function storageLocalSet(items, cb) {
    var oldArea = clone(store);
    Object.keys(items).forEach(function (k) { store[k] = items[k]; });
    var changes = makeChanges(oldArea, clone(store));
    if (Object.keys(changes).length) fireChange(changes, 'local');
    if (typeof cb === 'function') cb();
    return Promise.resolve();
  }

  function storageLocalGet(keys, cb) {
    var out = {};
    if (keys === null || keys === undefined) {
      out = clone(store);
    } else if (typeof keys === 'string') {
      if (store[keys] !== undefined) out[keys] = clone(store[keys]);
    } else if (Array.isArray(keys)) {
      keys.forEach(function (k) {
        if (store[k] !== undefined) out[k] = clone(store[k]);
      });
    } else if (typeof keys === 'object') {
      // defaults object: { key: defaultValue }
      Object.keys(keys).forEach(function (k) {
        out[k] = (store[k] !== undefined) ? clone(store[k]) : clone(keys[k]);
      });
    }
    if (typeof cb === 'function') cb(out);
    return Promise.resolve(out);
  }

  function storageLocalRemove(keys, cb) {
    var oldArea = clone(store);
    var list = (keys === null || keys === undefined)
      ? Object.keys(store)
      : (Array.isArray(keys) ? keys : [keys]);
    list.forEach(function (k) { delete store[k]; });
    var changes = makeChanges(oldArea, clone(store));
    if (Object.keys(changes).length) fireChange(changes, 'local');
    if (typeof cb === 'function') cb();
    return Promise.resolve();
  }

  function storageLocalClear(cb) {
    var oldArea = clone(store);
    store = {};
    var changes = makeChanges(oldArea, {});
    if (Object.keys(changes).length) fireChange(changes, 'local');
    if (typeof cb === 'function') cb();
    return Promise.resolve();
  }

  // ---------------------------------------------------------------- helpers
  // Chrome callback-or-Promise duality: if a callback was passed, return
  // undefined; otherwise return a Promise.
  function asyncOk(cb, value) {
    if (typeof cb === 'function') { cb(value); return undefined; }
    return Promise.resolve(value);
  }

  var FAKE_TAB = {
    id: 101, index: 0, windowId: 1, highlighted: true, active: true,
    pinned: false, incognito: false, focusable: true, selected: true,
    url: 'https://spectrum.um.edu.my/my/',
    title: 'SPeCTRUM Dashboard', discarded: false, status: 'complete'
  };

  // ---------------------------------------------------------------- tabs
  var tabs = {
    query: function (q, cb) { return asyncOk(cb, [FAKE_TAB]); },
    get: function (id, cb) { return asyncOk(cb, FAKE_TAB); },
    create: function (props, cb) {
      var t = Object.assign({}, FAKE_TAB, { id: 200 }, props || {});
      __smoke.messages.push({ api: 'tabs.create', args: clone(props) });
      return asyncOk(cb, t);
    },
    update: function (id, props, cb) { return asyncOk(cb, FAKE_TAB); },
    sendMessage: function (id, msg, cb) {
      __smoke.messages.push({ api: 'tabs.sendMessage', tabId: id, message: clone(msg) });
      if (typeof cb === 'function') { cb({ success: true }); return undefined; }
      return Promise.resolve({ success: true });
    },
    onUpdated: {
      addListener: function (fn) { /* never fires in smoke */ },
      removeListener: function () {}
    }
  };

  // ---------------------------------------------------------------- runtime
  var runtimeListeners = [];
  var runtime = {
    id: 'smoke-extension-id',
    getManifest: function () {
      return { version: '1.0.7', name: 'SPeCTRUM PRO', manifest_version: 3 };
    },
    getURL: function (p) { return p; },
    sendMessage: function (msg, cb) {
      __smoke.messages.push({ api: 'runtime.sendMessage', message: clone(msg) });
      if (typeof cb === 'function') { cb(undefined); return undefined; }
      return Promise.resolve(undefined);
    },
    onMessage: {
      addListener: function (fn) { runtimeListeners.push(fn); },
      removeListener: function (fn) {
        runtimeListeners = runtimeListeners.filter(function (f) { return f !== fn; });
      }
    },
    lastError: null
  };

  // ---------------------------------------------------------------- windows
  var windows = {
    create: function (props, cb) {
      __smoke.messages.push({ api: 'windows.create', args: clone(props) });
      var win = {
        id: 77, tabs: [FAKE_TAB], state: 'normal',
        left: 100, top: 100, width: 1200, height: 800, focused: true
      };
      if (typeof cb === 'function') { cb(win); return undefined; }
      return Promise.resolve(win);
    },
    update: function (id, props, cb) {
      var win = { id: id, state: 'normal', focused: true };
      if (typeof cb === 'function') { cb(win); return undefined; }
      return Promise.resolve(win);
    },
    onFocusChanged: { addListener: function () {}, removeListener: function () {} }
  };

  // ---------------------------------------------------------------- alarms
  var alarmStore = {};
  var alarms = {
    create: function (name, info) { alarmStore[name] = info || {}; },
    get: function (name, cb) { return asyncOk(cb, alarmStore[name]); },
    getAll: function (cb) { return asyncOk(cb, clone(alarmStore)); },
    clear: function (name, cb) {
      var had = (name in alarmStore);
      delete alarmStore[name];
      return asyncOk(cb, had);
    },
    clearAll: function (cb) { alarmStore = {}; return asyncOk(cb, true); },
    onAlarm: { addListener: function () {}, removeListener: function () {} }
  };

  // ---------------------------------------------------------------- downloads
  var downloads = {
    download: function (opts, cb) {
      __smoke.messages.push({ api: 'downloads.download', args: clone(opts) });
      if (typeof cb === 'function') { cb(900); return undefined; }
      return Promise.resolve(900);
    }
  };

  // ---------------------------------------------------------------- cookies
  var cookies = {
    // No MoodleSession cookie: the popup must treat the user as logged out,
    // so it renders purely from cached storage (which is what we snapshot).
    get: function (details, cb) {
      var c = null;
      if (typeof cb === 'function') { cb(c); return undefined; }
      return Promise.resolve(c);
    },
    set: function (details, cb) { return asyncOk(cb, null); },
    remove: function (details, cb) { return asyncOk(cb, null); },
    getAll: function (details, cb) { return asyncOk(cb, []); }
  };

  // ---------------------------------------------------------------- notifications
  var notifications = {
    create: function (id, opts, cb) {
      __smoke.messages.push({ api: 'notifications.create', args: clone(opts) });
      if (typeof cb === 'function') { cb(true); return undefined; }
      return Promise.resolve(true);
    },
    clear: function (id, cb) { return asyncOk(cb, true); },
    onClicked: { addListener: function () {} }
  };

  // ---------------------------------------------------------------- scripting
  var scripting = {
    executeScript: function (opts, cb) {
      __smoke.messages.push({ api: 'scripting.executeScript', args: clone(opts) });
      var res = [{ result: null }];
      if (typeof cb === 'function') { cb(res); return undefined; }
      return Promise.resolve(res);
    },
    insertCSS: function (opts, cb) {
      __smoke.messages.push({ api: 'scripting.insertCSS', args: clone(opts) });
      if (typeof cb === 'function') { cb(); return undefined; }
      return Promise.resolve();
    }
  };

  // ---------------------------------------------------------------- assemble
  window.chrome = {
    runtime: runtime,
    storage: {
      local: {
        QUOTA_BYTES: 10485760,
        get: storageLocalGet,
        set: storageLocalSet,
        remove: storageLocalRemove,
        clear: storageLocalClear,
        getBytesInUse: function (keys, cb) { return asyncOk(cb, 0); }
      },
      onChanged: {
        addListener: function (fn) { __smoke.storageListeners.push(fn); },
        removeListener: function (fn) {
          __smoke.storageListeners = __smoke.storageListeners.filter(function (f) { return f !== fn; });
        }
      }
    },
    tabs: tabs,
    windows: windows,
    alarms: alarms,
    downloads: downloads,
    cookies: cookies,
    notifications: notifications,
    scripting: scripting
  };
})();
