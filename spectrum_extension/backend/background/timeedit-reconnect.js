// TimeEdit background reconnect (service worker, loaded by background.js with importScripts).
// When TimeEdit reports the student signed out, the popup sends TIMEEDIT_RECONNECT. This opens ONE
// background tab on TimeEdit's students page, clicks TimeEdit's own "Log in" and "Sign in with SSO"
// buttons (Microsoft already holds the session through Spectrum), and closes the tab. It never touches
// a Microsoft page, never sends keystrokes and never retries: at most one tab per call, and at most
// one try per 6 hours. The outcome is stored under 'timeeditReconnect' for the Timetable tab to read.

const TIMEEDIT_RC_BASE = 'https://cloud.timeedit.net/my_um/web/students/';
const TIMEEDIT_RC_CLOUD_ORIGIN = 'https://cloud.timeedit.net/*';
const TIMEEDIT_RC_WWW_ORIGIN = 'https://www.timeedit.net/*';
const TIMEEDIT_RC_KEY = 'timeeditReconnect';
// Set by the popup when the user opens TimeEdit's sign-in tab by hand; no background tab beside it.
const TIMEEDIT_RC_MANUAL_KEY = 'timeeditManualSignInAt';
const TIMEEDIT_RC_MANUAL_MS = 10 * 60 * 1000;
const TIMEEDIT_RC_GIVEUP_ALARM = 'timeedit_reconnect_giveup';
const TIMEEDIT_RC_OFF_ALARM = 'timeedit_reconnect_off';
const TIMEEDIT_RC_GIVE_UP_MS = 45000;
const TIMEEDIT_RC_THROTTLE_MS = 6 * 60 * 60 * 1000;
const TIMEEDIT_RC_OFF_MS = 10000;
const TIMEEDIT_RC_STALE_MS = 60000;
const TIMEEDIT_RC_FETCH_MS = 10000;
const TIMEEDIT_RC_SPECTRUM = 'https://spectrum.um.edu.my';
const TIMEEDIT_RC_SPECTRUM_CHECK = TIMEEDIT_RC_SPECTRUM + '/my/courses.php';
const TIMEEDIT_RC_TAB_KEY = 'timeeditRcTabId';
// same test as LOGIN_PAGE_RE in backend/fetchers/timeedit.js (requestText)
const TIMEEDIT_RC_LOGIN_PAGE_RE = /type\s*=\s*["']?password|>\s*log\s*in\s*<|sign in with sso/i;
const TIMEEDIT_RC_LOGIN_SOURCE = '^\\s*log ?in\\s*$';
const TIMEEDIT_RC_SSO_SOURCE = '\\bsso\\b';

// Every entry point (start, tab events, alarms, stale guard) runs one at a time through this queue, so a
// read-then-write in one handler can never interleave with another handler's write.
let timeeditRcQueue = Promise.resolve();
function timeeditRcSerial(fn) {
  const p = timeeditRcQueue.then(fn, fn);
  timeeditRcQueue = p.catch(() => {});
  return p;
}

async function timeeditRcGet() {
  try {
    const got = await chrome.storage.local.get(TIMEEDIT_RC_KEY);
    const rec = got && got[TIMEEDIT_RC_KEY];
    return rec && typeof rec === 'object' ? rec : null;
  } catch (e) {
    return null;
  }
}

async function timeeditRcSet(rec) {
  try {
    await chrome.storage.local.set({ [TIMEEDIT_RC_KEY]: rec });
  } catch (e) {
    // storage failure: nothing more to do
  }
}

async function timeeditRcClearAlarms() {
  try {
    await chrome.alarms.clear(TIMEEDIT_RC_GIVEUP_ALARM);
    await chrome.alarms.clear(TIMEEDIT_RC_OFF_ALARM);
  } catch (e) {
    // alarms unavailable: the stale guard still ends a stuck try
  }
}

function timeeditRcHost(url) {
  try {
    return new URL(url).hostname;
  } catch (e) {
    return '';
  }
}

// Tab ids restart with the browser, so a stored id is only trusted when this browser session wrote it.
async function timeeditRcRemoveTab(tabId) {
  if (typeof tabId !== 'number') return;
  let area = null;
  try {
    area = chrome.storage && chrome.storage.session ? chrome.storage.session : null;
    if (!area) return;
    const got = await area.get(TIMEEDIT_RC_TAB_KEY);
    if (!got || got[TIMEEDIT_RC_TAB_KEY] !== tabId) return;
  } catch (e) {
    return;
  }
  try {
    await chrome.tabs.remove(tabId);
  } catch (e) {
    // the tab is already gone
  }
  await timeeditRcForgetTab();
}

async function timeeditRcForgetTab() {
  try {
    if (chrome.storage && chrome.storage.session) await chrome.storage.session.remove(TIMEEDIT_RC_TAB_KEY);
  } catch (e) {
    // ignore
  }
}

// A record that ends a try carries forward when a tab was last opened, for the 6 h throttle.
function timeeditRcEnded(rec, result) {
  const out = { at: rec.at, result: result, endedAt: Date.now() };
  if (typeof rec.triedAt === 'number') out.triedAt = rec.triedAt;
  return out;
}

// Ends the running try. Does nothing when no try is running, so a late event can never overwrite the result.
async function timeeditRcFinish(result) {
  const rec = await timeeditRcGet();
  if (!rec || rec.result !== 'running') return;
  await timeeditRcClearAlarms();
  await timeeditRcSet(timeeditRcEnded(rec, result));
  await timeeditRcRemoveTab(rec.tabId);
}

function timeeditReconnectStart() {
  return timeeditRcSerial(timeeditRcStartInner);
}

async function timeeditRcStartInner() {
  const now = Date.now();
  let rec = await timeeditRcGet();
  if (rec && rec.result === 'running') {
    if (typeof rec.at === 'number' && now - rec.at < TIMEEDIT_RC_STALE_MS) return { started: false, result: 'running' };
    await timeeditRcFinish('failed');
    rec = await timeeditRcGet();
  }
  try {
    const got = await chrome.storage.local.get(TIMEEDIT_RC_MANUAL_KEY);
    const manualAt = got && got[TIMEEDIT_RC_MANUAL_KEY];
    if (typeof manualAt === 'number' && now - manualAt < TIMEEDIT_RC_MANUAL_MS) return { started: false, result: 'manual' };
  } catch (e) {
    // no claim readable: carry on as normal
  }
  // Only a try that opened a tab counts toward the throttle.
  const triedAt = rec && typeof rec.triedAt === 'number' ? rec.triedAt : undefined;
  const throttled = typeof triedAt === 'number' && now - triedAt < TIMEEDIT_RC_THROTTLE_MS;
  const pre = (result) => {
    const out = { at: now, result: result };
    if (typeof triedAt === 'number') out.triedAt = triedAt;
    return out;
  };

  let hasCloud = false;
  let hasWww = false;
  try {
    hasCloud = (await chrome.permissions.contains({ origins: [TIMEEDIT_RC_CLOUD_ORIGIN] })) === true;
    hasWww = hasCloud && (await chrome.permissions.contains({ origins: [TIMEEDIT_RC_WWW_ORIGIN] })) === true;
  } catch (e) {
    return { started: false };
  }
  if (!hasCloud) return { started: false };
  if (!hasWww) {
    await timeeditRcSet(pre('no-permission'));
    return { started: false, result: 'no-permission' };
  }

  // The popup shows "Reconnecting" from here; every exit below overwrites this record. A throttled call
  // opens no tab, so it shows nothing until the Spectrum check says otherwise.
  if (!throttled) await timeeditRcSet(pre('running'));

  // Spectrum signed out too: the extension's own Spectrum login prompt is the only one to show. This runs
  // even when the 6 h throttle blocks a new tab, because Spectrum may have expired since the last try.
  let resp;
  try {
    resp = await fetch(TIMEEDIT_RC_SPECTRUM_CHECK, {
      credentials: 'include',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEEDIT_RC_FETCH_MS),
    });
  } catch (e) {
    if (throttled) return { started: false, result: rec.result };
    await timeeditRcSet(pre('failed'));
    return { started: false, result: 'failed' };
  }
  if (resp.type === 'opaqueredirect') {
    await timeeditRcSet(pre('spectrum-out'));
    return { started: false, result: 'spectrum-out' };
  }
  if (throttled) {
    // Spectrum is back after a spectrum-out verdict: end it, so the TimeEdit sign-in card returns.
    if (resp.ok && rec.result === 'spectrum-out') {
      await timeeditRcSet(pre('failed'));
      return { started: false, result: 'failed' };
    }
    return { started: false, result: rec.result };
  }
  if (!resp.ok) {
    await timeeditRcSet(pre('failed'));
    return { started: false, result: 'failed' };
  }

  let tab;
  try {
    tab = await chrome.tabs.create({ url: TIMEEDIT_RC_BASE, active: false });
  } catch (e) {
    await timeeditRcSet(pre('failed'));
    return { started: false, result: 'failed' };
  }
  if (tab && typeof tab.id === 'number') {
    try {
      await chrome.storage.session.set({ [TIMEEDIT_RC_TAB_KEY]: tab.id });
    } catch (e) {
      // no session storage: the tab is left open at the end rather than risk closing the user's own
    }
  }
  await timeeditRcSet({ at: now, result: 'running', tabId: tab && tab.id, triedAt: Date.now() });
  try {
    chrome.alarms.create(TIMEEDIT_RC_GIVEUP_ALARM, { when: Date.now() + TIMEEDIT_RC_GIVE_UP_MS });
  } catch (e) {
    // the stale guard still ends the try
  }
  return { started: true };
}

// Runs inside the TimeEdit page (injected by chrome.scripting.executeScript), so it uses nothing from
// outside this function. Once a second, up to maxTries, it clicks the first visible button or link whose
// text matches, and stops. At most one click per page load.
function timeeditRcClickInPage(source, flags, maxTries) {
  if (window.__timeeditRcClickState !== undefined) return;
  window.__timeeditRcClickState = 'waiting';
  let re;
  try {
    re = new RegExp(source, flags);
  } catch (e) {
    return;
  }
  let tries = 0;
  let timer = null;
  function step() {
    tries++;
    if (window.__timeeditRcClickState !== 'waiting' || tries > maxTries) {
      clearInterval(timer);
      return;
    }
    const nodes = document.querySelectorAll('a, button, input[type=submit], input[type=button], [role=button]');
    for (const el of nodes) {
      if (!(el.offsetParent !== null || el.getClientRects().length > 0)) continue;
      const text = String((el.tagName === 'INPUT' ? el.value : el.textContent) || '').trim();
      if (re.test(text)) {
        window.__timeeditRcClickState = 'clicked';
        clearInterval(timer);
        el.click();
        return;
      }
    }
  }
  timer = setInterval(step, 1000);
  step();
}

// Injects the click script, only into a TimeEdit page. Errors are ignored.
async function timeeditRcInject(tabId, url, source, flags, maxTries) {
  const host = timeeditRcHost(url);
  if (host !== 'cloud.timeedit.net' && host !== 'www.timeedit.net') return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tabId }, func: timeeditRcClickInPage, args: [source, flags, maxTries] });
  } catch (e) {
    // page not scriptable yet; the next load event or the give-up alarm ends the try
  }
}

async function timeeditRcLeaveOff(rec) {
  if (typeof rec.offSince !== 'number') return;
  delete rec.offSince;
  await timeeditRcSet(rec);
  try {
    await chrome.alarms.clear(TIMEEDIT_RC_OFF_ALARM);
  } catch (e) {
    // ignore
  }
}

// The tab sits on a page that is not TimeEdit (Microsoft account picker, password, MFA). Nothing is
// injected there. If it is still off TimeEdit after OFF_MS, give up.
async function timeeditRcMarkOff(rec) {
  const now = Date.now();
  if (typeof rec.offSince !== 'number') {
    rec.offSince = now;
    await timeeditRcSet(rec);
    try {
      chrome.alarms.create(TIMEEDIT_RC_OFF_ALARM, { when: now + TIMEEDIT_RC_OFF_MS });
    } catch (e) {
      // the give-up alarm still ends the try
    }
    // Alarms can fire late, so a timer ends the try on time too; the alarm stays as the backstop.
    try {
      const armedFor = rec.offSince;
      setTimeout(() => {
        timeeditRcSerial(() => timeeditRcCheckOff(armedFor)).catch(() => {});
      }, TIMEEDIT_RC_OFF_MS + 200);
    } catch (e) {
      // the alarm still ends the try
    }
    return;
  }
  if (now - rec.offSince >= TIMEEDIT_RC_OFF_MS) await timeeditRcFinish('failed');
}

// Ends the try as failed when it has been off TimeEdit for the whole off window. A timer passes the
// offSince it was armed for and does nothing if the tab has left and re-entered the off state since.
async function timeeditRcCheckOff(expectedOffSince) {
  const rec = await timeeditRcGet();
  if (!rec || rec.result !== 'running' || typeof rec.offSince !== 'number') return;
  if (typeof expectedOffSince === 'number' && rec.offSince !== expectedOffSince) return;
  if (Date.now() - rec.offSince >= TIMEEDIT_RC_OFF_MS - 500) await timeeditRcFinish('failed');
}

function timeeditRcOnUpdated(tabId, changeInfo, tab) {
  if (!changeInfo || changeInfo.status !== 'complete') return Promise.resolve();
  return timeeditRcSerial(() => timeeditRcOnUpdatedInner(tabId, changeInfo, tab));
}

async function timeeditRcOnUpdatedInner(tabId, changeInfo, tab) {
  const rec = await timeeditRcGet();
  if (!rec || rec.result !== 'running' || rec.tabId !== tabId) return;
  const url = tab && typeof tab.url === 'string' ? tab.url : '';
  const host = timeeditRcHost(url);

  if (host !== 'cloud.timeedit.net' && host !== 'www.timeedit.net') {
    await timeeditRcMarkOff(rec);
    return;
  }
  await timeeditRcLeaveOff(rec);

  if (url.startsWith(TIMEEDIT_RC_BASE)) {
    try {
      const resp = await fetch(TIMEEDIT_RC_BASE, {
        credentials: 'include',
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEEDIT_RC_FETCH_MS),
      });
      if (resp.ok && resp.type !== 'opaqueredirect') {
        // A 200 can still be TimeEdit's sign-in page: signed in when the page has the data-idonly markers
        // or does not look like a login page (same rule as requestText in backend/fetchers/timeedit.js).
        const text = await resp.text();
        if (/data-idonly/i.test(text) || !TIMEEDIT_RC_LOGIN_PAGE_RE.test(text)) {
          await timeeditRcFinish('ok');
          return;
        }
      }
    } catch (e) {
      // fall through to the Log in click
    }
    await timeeditRcInject(tabId, url, TIMEEDIT_RC_LOGIN_SOURCE, 'i', 10);
    return;
  }
  if (host === 'cloud.timeedit.net') {
    await timeeditRcInject(tabId, url, TIMEEDIT_RC_LOGIN_SOURCE, 'i', 10);
    return;
  }
  await timeeditRcInject(tabId, url, TIMEEDIT_RC_SSO_SOURCE, 'i', 25);
}

function timeeditRcOnRemoved(tabId) {
  return timeeditRcSerial(() => timeeditRcOnRemovedInner(tabId));
}

async function timeeditRcOnRemovedInner(tabId) {
  const rec = await timeeditRcGet();
  if (!rec || rec.result !== 'running' || rec.tabId !== tabId) return;
  await timeeditRcClearAlarms();
  await timeeditRcSet(timeeditRcEnded(rec, 'failed'));
  await timeeditRcForgetTab();
}

function timeeditRcOnAlarm(alarm) {
  if (!alarm) return Promise.resolve();
  return timeeditRcSerial(async () => {
    if (alarm.name === TIMEEDIT_RC_GIVEUP_ALARM) {
      await timeeditRcFinish('failed');
      return;
    }
    if (alarm.name === TIMEEDIT_RC_OFF_ALARM) await timeeditRcCheckOff();
  });
}

// A worker restarted after a try began may have lost its place: nothing stays 'running' for long.
function timeeditRcStaleGuard() {
  return timeeditRcSerial(async () => {
    const rec = await timeeditRcGet();
    if (rec && rec.result === 'running' && typeof rec.at === 'number' && Date.now() - rec.at > TIMEEDIT_RC_STALE_MS) {
      await timeeditRcFinish('failed');
    }
  });
}

// Registered at load so a restarted worker still gets the events.
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  timeeditRcOnUpdated(tabId, changeInfo, tab).catch(() => {});
});
chrome.tabs.onRemoved.addListener((tabId) => {
  timeeditRcOnRemoved(tabId).catch(() => {});
});
chrome.alarms.onAlarm.addListener((alarm) => {
  timeeditRcOnAlarm(alarm).catch(() => {});
});
timeeditRcStaleGuard().catch(() => {});
