// TimeEdit source UI for the Timetable tab: a pill saying where the classes came from, a connect /
// sign-in / not-found card, and a one-line note per course TimeEdit could not give. The decision of what
// to show is the pure function timeeditSourceView (no DOM, no chrome), so tests can load this file.
'use strict';

const TIMEEDIT_SOURCE_RECONNECT_WINDOW_MS = 60000;
// How long a hand-made sign-in counts (same 10 min as the service worker's TIMEEDIT_RC_MANUAL_MS).
const TIMEEDIT_SOURCE_MANUAL_WINDOW_MS = 10 * 60 * 1000;

function timeeditSourceHasSaved(timetable) {
  return !!(timetable && Array.isArray(timetable.classes) && timetable.classes.length > 0);
}

// { key, params } for "just now", "5m ago", "3h ago", "2d ago". Whole numbers only.
function timeeditSourceAgo(fetchedAt, now) {
  if (typeof fetchedAt !== 'number' || typeof now !== 'number') return { key: 'agoNow', params: {} };
  const ms = Math.max(0, now - fetchedAt);
  if (ms < 60000) return { key: 'agoNow', params: {} };
  if (ms < 3600000) return { key: 'agoMinutes', params: { n: Math.floor(ms / 60000) } };
  if (ms < 86400000) return { key: 'agoHours', params: { n: Math.floor(ms / 3600000) } };
  return { key: 'agoDays', params: { n: Math.floor(ms / 86400000) } };
}

function timeeditSourceNotes(timetable) {
  const missing = timetable && Array.isArray(timetable.missing) ? timetable.missing : [];
  const savedCodes = new Set();
  for (const c of timetable && Array.isArray(timetable.classes) ? timetable.classes : []) {
    if (c && c.courseCode) savedCodes.add(c.courseCode);
  }
  const order = [];
  const groups = new Map();
  for (const m of missing) {
    if (!m || !m.courseCode) continue;
    let key = '';
    if (m.why === 'not-found' || m.why === 'no-classes') key = 'noteNotFound';
    else if (m.why === 'no-occ') key = 'noteNoOcc';
    else if (m.why === 'fetch-failed' || m.why === 'bad-reply') key = savedCodes.has(m.courseCode) ? 'noteKeptSaved' : 'noteFailedAttendance';
    else continue;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    if (!groups.get(key).includes(m.courseCode)) groups.get(key).push(m.courseCode);
  }
  return order.map((key) => ({ key: key, params: { code: groups.get(key).join(', ') } }));
}

// input: { permission, timetable, status, reconnect, cardDismissed, icsActive, busy, now }
// returns { pill: null | { tone, text: {key, params}, refresh, action }, card: null | { kind, savedTimes }, notes: [{key, params}] }
function timeeditSourceView(input) {
  const inp = input || {};
  const none = { pill: null, card: null, notes: [] };
  if (inp.icsActive) return none;

  const now = typeof inp.now === 'number' ? inp.now : Date.now();
  const timetable = inp.timetable || null;
  const status = inp.status || null;
  const reconnect = inp.reconnect || null;
  const hasSaved = timeeditSourceHasSaved(timetable);
  const attendancePill = (extra) => Object.assign(
    { tone: 'grey', text: { key: 'sourceAttendance', params: {} }, refresh: false, action: null },
    extra || {}
  );

  if (!inp.permission) {
    return {
      pill: attendancePill({ action: inp.cardDismissed ? 'show-card' : null }),
      card: inp.cardDismissed ? null : { kind: 'connect', savedTimes: false },
      notes: [],
    };
  }

  const kind = status && status.status;

  if (kind === 'not-found' && !hasSaved) {
    return { pill: attendancePill(), card: { kind: 'not-found', savedTimes: false }, notes: [] };
  }

  if (kind === 'signed-out') {
    const statusAt = typeof status.at === 'number' ? status.at : 0;
    const reconnectAt = reconnect && typeof reconnect.at === 'number' ? reconnect.at : 0;
    const reconnectEnd = reconnect && typeof reconnect.endedAt === 'number' ? reconnect.endedAt : reconnectAt;
    const reconnecting =
      reconnect &&
      ((reconnect.result === 'running' && now - reconnectAt < TIMEEDIT_SOURCE_RECONNECT_WINDOW_MS) ||
        // signed back in; the refresh that follows is about to replace this status
        (reconnect.result === 'ok' && reconnectAt >= statusAt && now - reconnectEnd < TIMEEDIT_SOURCE_RECONNECT_WINDOW_MS));
    if (reconnecting) {
      return {
        pill: { tone: 'orange', text: { key: 'sourceReconnecting', params: {} }, refresh: false, action: null },
        card: null,
        notes: [],
      };
    }
    const text = timetable && typeof timetable.fetchedAt === 'number' && timetable.fetchedAt
      ? { key: 'sourceTimeEdit', params: { ago: timeeditSourceAgo(timetable.fetchedAt, now) } }
      : { key: 'sourceAttendance', params: {} };
    // Spectrum is signed out too: its own login prompt is the only one to show. Only while the verdict is
    // fresh; an old one falls back to the sign-in card (the popup asks the worker to check again).
    const spectrumOut = reconnect && reconnect.result === 'spectrum-out' && reconnectAt >= statusAt &&
      now - reconnectEnd < TIMEEDIT_SOURCE_RECONNECT_WINDOW_MS;
    return {
      pill: { tone: 'orange', text: text, refresh: true, action: 'refresh' },
      card: spectrumOut ? null : { kind: 'sign-in', savedTimes: hasSaved },
      notes: [],
    };
  }

  if (timetable) {
    return {
      pill: {
        tone: 'green',
        text: { key: 'sourceTimeEdit', params: { ago: timeeditSourceAgo(timetable.fetchedAt, now) } },
        refresh: true,
        action: 'refresh',
      },
      card: null,
      notes: timeeditSourceNotes(timetable),
    };
  }

  // Permission granted, nothing saved yet.
  if (!status || kind === 'no-permission') {
    if (inp.busy) return { pill: attendancePill({ text: { key: 'sourceConnecting', params: {} } }), card: null, notes: [] };
    return { pill: attendancePill({ refresh: true, action: 'refresh' }), card: null, notes: [] };
  }
  // The last run failed and nothing is saved: attendance, with a way to try again.
  return { pill: attendancePill({ refresh: true, action: 'refresh' }), card: null, notes: [] };
}

// ---------------------------------------------------------------------------------------------
// DOM side
// ---------------------------------------------------------------------------------------------

let timeeditSourceRenderToken = 0;
let timeeditSourceBusy = false;
let timeeditSourceWired = false;
let timeeditSourceRefreshPromise = null;
// True while a Connect / Sign in click runs; renders then send no background reconnect request.
let timeeditSourceConnectBusy = false;
// reconnect.at of a stale spectrum-out record already re-checked by the service worker (one ask per record).
let timeeditSourceRecheckedFor = null;
// timeeditManualSignInAt value already followed by one plain refresh.
let timeeditSourceManualRefreshedFor = null;
// status.at / reconnect.at / reconnect.endedAt values already acted on, so many renders act once.
let timeeditSourceAskedFor = null;
let timeeditSourcePromptedFor = null;
let timeeditSourceRefreshedFor = null;

function timeeditSourceResolve(spec) {
  if (!spec || typeof t !== 'function') return spec && spec.key ? spec.key : '';
  const params = {};
  for (const [k, v] of Object.entries(spec.params || {})) {
    params[k] = v && typeof v === 'object' ? timeeditSourceResolve(v) : v;
  }
  return t('timetable', spec.key, params);
}

function timeeditSourceEsc(value) {
  if (typeof getSafeEscapeHtml === 'function') return getSafeEscapeHtml()(value);
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function timeeditSourceCourses() {
  return {
    courses: typeof coursesData !== 'undefined' && Array.isArray(coursesData) ? coursesData : [],
    occs: typeof courseOccs !== 'undefined' && courseOccs ? courseOccs : {},
  };
}

function timeeditSourceIcsActive() {
  return Boolean(
    typeof activeIcsFilename !== 'undefined' && activeIcsFilename &&
    typeof activeIcsSessions !== 'undefined' && Array.isArray(activeIcsSessions) && activeIcsSessions.length > 0
  );
}

function timeeditSourceCardHtml(card) {
  const ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  const tr = (key) => timeeditSourceEsc(timeeditSourceResolve({ key: key, params: {} }));
  let title = '';
  let sub = '';
  let btn = '';
  let action = '';
  let secondary = false;
  let dismiss = false;
  if (card.kind === 'connect') {
    title = 'cardConnectTitle'; sub = 'cardConnectSub'; btn = 'cardConnectBtn'; action = 'connect'; dismiss = true;
  } else if (card.kind === 'sign-in') {
    title = 'cardSignInTitle'; sub = card.savedTimes ? 'cardSignInSubSaved' : 'cardSignInSubNone'; btn = 'cardSignInBtn'; action = 'sign-in';
  } else {
    title = 'cardNotFoundTitle'; sub = 'cardNotFoundSub'; btn = 'cardRetryBtn'; action = 'retry'; secondary = true;
  }
  const btnClass = secondary ? 'tt-te-btn tt-te-btn-secondary' : 'btn-cta-solid tt-te-btn';
  const dismissHtml = dismiss
    ? '<button type="button" class="tt-te-dismiss" data-te-action="dismiss" title="' + tr('cardDismiss') + '" aria-label="' + tr('cardDismiss') + '">&times;</button>'
    : '';
  return (
    '<div class="tt-te-icon">' + ICON + '</div>' +
    '<div class="tt-te-body"><div class="tt-te-title">' + tr(title) + '</div><div class="tt-te-sub">' + tr(sub) + '</div></div>' +
    '<button type="button" class="' + btnClass + '" data-te-action="' + action + '">' + tr(btn) + '</button>' +
    dismissHtml
  );
}

function timeeditSourceNoteHtml(notes) {
  const ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
  return notes
    .map((n) => '<div class="tt-te-note-line">' + ICON + '<span>' + timeeditSourceEsc(timeeditSourceResolve(n)) + '</span></div>')
    .join('');
}

async function timetableRenderTimeEditSource() {
  try {
    if (typeof document === 'undefined' || typeof chrome === 'undefined' || !chrome.storage) return;
    const pillEl = document.getElementById('tt-source-pill');
    const cardEl = document.getElementById('tt-timeedit-card');
    const noteEl = document.getElementById('tt-timeedit-note');
    if (!pillEl && !cardEl && !noteEl) return;
    timeeditSourceWire(pillEl, cardEl);
    const token = ++timeeditSourceRenderToken;
    const now = Date.now();
    const stored = await chrome.storage.local.get(['timeeditTimetable', 'timeeditStatus', 'timeeditReconnect', 'timeeditCardDismissed', 'timeeditManualSignInAt']);
    const permission = typeof TimeEditFetcher !== 'undefined' ? await TimeEditFetcher.hasPermission() : false;
    if (token !== timeeditSourceRenderToken) return;

    const view = timeeditSourceView({
      permission: permission,
      timetable: stored.timeeditTimetable || null,
      status: stored.timeeditStatus || null,
      reconnect: stored.timeeditReconnect || null,
      cardDismissed: stored.timeeditCardDismissed === true,
      icsActive: timeeditSourceIcsActive(),
      busy: timeeditSourceBusy,
      now: now,
    });

    if (pillEl) {
      const textEl = document.getElementById('tt-source-text');
      const refreshEl = pillEl.querySelector('.tt-source-refresh');
      if (view.pill) {
        const keepText = timeeditSourceBusy && view.pill.text && view.pill.text.key === 'sourceConnecting';
        const text = timeeditSourceBusy && !keepText ? { key: 'sourceUpdating', params: {} } : view.pill.text;
        pillEl.dataset.tone = view.pill.tone;
        pillEl.dataset.action = view.pill.action || '';
        if (textEl) textEl.textContent = timeeditSourceResolve(text);
        if (refreshEl) refreshEl.toggleAttribute('hidden', !view.pill.refresh);
        pillEl.title = view.pill.refresh ? timeeditSourceResolve({ key: 'refreshTitle', params: {} }) : '';
        pillEl.style.cursor = view.pill.action ? 'pointer' : 'default';
        pillEl.hidden = false;
      } else {
        pillEl.hidden = true;
        pillEl.dataset.action = '';
      }
    }
    if (cardEl) {
      if (view.card) {
        cardEl.innerHTML = timeeditSourceCardHtml(view.card);
        cardEl.hidden = false;
      } else {
        cardEl.innerHTML = '';
        cardEl.hidden = true;
      }
    }
    if (noteEl) {
      if (view.notes.length > 0) {
        noteEl.innerHTML = timeeditSourceNoteHtml(view.notes);
        noteEl.hidden = false;
      } else {
        noteEl.innerHTML = '';
        noteEl.hidden = true;
      }
    }

    const status = stored.timeeditStatus;
    const tt = stored.timeeditTimetable;
    const reconnect = stored.timeeditReconnect;
    const signedOut = !!(permission && status && status.status === 'signed-out');
    const statusAt = signedOut && typeof status.at === 'number' ? status.at : 0;
    const reconnectAt = reconnect && typeof reconnect.at === 'number' ? reconnect.at : 0;

    // Signed out after a past successful fetch, and no try yet for this sign-out: ask the service worker
    // for one background reconnect, once per status.at. A first-time Connect opens its own visible tab.
    if (
      signedOut && tt && typeof tt.fetchedAt === 'number' &&
      (!reconnect || (typeof reconnect.at === 'number' && typeof status.at === 'number' && reconnect.at < status.at)) &&
      status.at !== timeeditSourceAskedFor && !timeeditSourceConnectBusy &&
      chrome.runtime && chrome.runtime.sendMessage && !timeeditSourceIcsActive()
    ) {
      timeeditSourceAskedFor = status.at;
      try {
        const p = chrome.runtime.sendMessage({ type: 'TIMEEDIT_RECONNECT' });
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {
        // no service worker to ask; the sign-in card is already showing
      }
    }

    // Spectrum is signed out too: show Spectrum's own login prompt, once per reconnect record. Only a
    // fresh verdict counts: an old one may be from before the user signed in to Spectrum elsewhere.
    const reconnectEnd = reconnect && typeof reconnect.endedAt === 'number' ? reconnect.endedAt : reconnectAt;

    // An old spectrum-out verdict shows no card and no prompt, so ask the service worker to check Spectrum
    // again, once per record. It writes a fresh spectrum-out (prompt), a failed (sign-in card) or starts a try.
    if (
      signedOut && reconnect && reconnect.result === 'spectrum-out' && reconnectAt >= statusAt &&
      now - reconnectEnd >= TIMEEDIT_SOURCE_RECONNECT_WINDOW_MS &&
      reconnect.at !== timeeditSourceRecheckedFor && !timeeditSourceConnectBusy &&
      chrome.runtime && chrome.runtime.sendMessage && !timeeditSourceIcsActive()
    ) {
      timeeditSourceRecheckedFor = reconnect.at;
      try {
        const p = chrome.runtime.sendMessage({ type: 'TIMEEDIT_RECONNECT' });
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {
        // no service worker to ask
      }
    }
    if (
      signedOut && reconnect && reconnect.result === 'spectrum-out' && reconnectAt >= statusAt &&
      now - reconnectEnd < TIMEEDIT_SOURCE_RECONNECT_WINDOW_MS &&
      reconnect.at !== timeeditSourcePromptedFor && typeof popupShowLoginPrompt === 'function'
    ) {
      timeeditSourcePromptedFor = reconnect.at;
      popupShowLoginPrompt({ reason: 'expired', showModal: true });
    }

    // The user signed in by hand (visible tab) and the popup was closed meanwhile: one plain fetch, no tab,
    // so the sign-in card does not stay up while they are signed in.
    const manualAt = stored.timeeditManualSignInAt;
    // Only once courses are loaded: a refresh with none does nothing and would spend this once-only guard.
    if (
      timeeditSourceCourses().courses.length > 0 &&
      signedOut && typeof manualAt === 'number' && now - manualAt < TIMEEDIT_SOURCE_MANUAL_WINDOW_MS &&
      manualAt !== timeeditSourceManualRefreshedFor && !timeeditSourceConnectBusy
    ) {
      timeeditSourceManualRefreshedFor = manualAt;
      timeeditSourceRefresh();
    }

    // A reconnect that ended while the popup was closed: fetch once, so the pill moves on to green.
    // Only once courses are loaded: a refresh with none does nothing and would spend this once-only guard.
    if (
      timeeditSourceCourses().courses.length > 0 &&
      signedOut && reconnect && reconnect.result === 'ok' && reconnectAt >= statusAt &&
      reconnect.endedAt !== timeeditSourceRefreshedFor
    ) {
      timeeditSourceRefreshedFor = reconnect.endedAt;
      timeeditSourceRefresh();
    }
  } catch (e) {
    // never break the timetable over a status line
  }
}

// Returns the in-flight refresh when one is running, so a caller that awaits it reads a fresh status.
function timeeditSourceRefresh() {
  if (timeeditSourceRefreshPromise) return timeeditSourceRefreshPromise;
  if (typeof TimeEditFetcher === 'undefined') return Promise.resolve();
  timeeditSourceBusy = true;
  timeeditSourceRefreshPromise = (async () => {
    timetableRenderTimeEditSource();
    try {
      const { courses, occs } = timeeditSourceCourses();
      await TimeEditFetcher.refreshIfDue(courses, occs, { force: true });
    } catch (e) {
      // refreshIfDue never throws; this is only a guard
    }
    timeeditSourceBusy = false;
    timeeditSourceRefreshPromise = null;
    timetableRenderTimeEditSource();
  })();
  return timeeditSourceRefreshPromise;
}

// Connect and Sign in. chrome.permissions.request must run straight from the click, before any await.
function timeeditSourceConnect() {
  if (typeof TimeEditFetcher === 'undefined' || !chrome.permissions || !chrome.permissions.request) return;
  let asked;
  try {
    asked = chrome.permissions.request({ origins: [TimeEditFetcher.ORIGIN, TimeEditFetcher.WWW_ORIGIN] });
  } catch (e) {
    return;
  }
  Promise.resolve(asked)
    .then(async (granted) => {
      if (!granted || timeeditSourceConnectBusy) return;
      timeeditSourceConnectBusy = true;
      try {
        await chrome.storage.local.set({ timeeditCardDismissed: false });
        await timeeditSourceRefresh();
        const got = await chrome.storage.local.get('timeeditStatus');
        const status = got && got.timeeditStatus;
        // This click owns the sign-in for this status: no background reconnect on top of the visible tab.
        if (status && typeof status.at === 'number') timeeditSourceAskedFor = status.at;
        if (status && status.status === 'signed-out') {
          // Opening the tab closes the popup, so the claim is written first: the background reconnect
          // stays out of the way while the user signs in by hand.
          try {
            const claimAt = Date.now();
            // This page made the claim and opens the tab itself: only a later page (popup reopened) refreshes for it.
            timeeditSourceManualRefreshedFor = claimAt;
            await chrome.storage.local.set({ timeeditManualSignInAt: claimAt });
          } catch (e) {
            // the tab still opens
          }
          chrome.tabs.create({ url: TimeEditFetcher.BASE, active: true });
        }
      } finally {
        timeeditSourceConnectBusy = false;
      }
      timetableRenderTimeEditSource();
    })
    .catch(() => {});
}

function timeeditSourceWire(pillEl, cardEl) {
  if (timeeditSourceWired) return;
  timeeditSourceWired = true;
  if (pillEl) {
    pillEl.addEventListener('click', () => {
      const action = pillEl.dataset.action;
      if (action === 'refresh') timeeditSourceRefresh();
      else if (action === 'show-card') {
        chrome.storage.local.set({ timeeditCardDismissed: false }).then(() => timetableRenderTimeEditSource()).catch(() => {});
      }
    });
  }
  if (cardEl) {
    cardEl.addEventListener('click', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('[data-te-action]') : null;
      if (!target) return;
      const action = target.getAttribute('data-te-action');
      if (action === 'connect' || action === 'sign-in') timeeditSourceConnect();
      else if (action === 'retry') timeeditSourceRefresh();
      else if (action === 'dismiss') {
        chrome.storage.local.set({ timeeditCardDismissed: true }).then(() => timetableRenderTimeEditSource()).catch(() => {});
      }
    });
  }
}

if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (!(changes.timeeditStatus || changes.timeeditReconnect || changes.timeeditTimetable || changes.timeeditCardDismissed)) return;
    if (!document.getElementById('tt-source-pill')) return;
    const rc = changes.timeeditReconnect;
    // Only once courses are loaded: otherwise the render branch picks it up later.
    if (
      timeeditSourceCourses().courses.length > 0 &&
      rc && rc.newValue && rc.newValue.result === 'ok' && rc.oldValue && rc.oldValue.result === 'running' &&
      rc.newValue.endedAt !== timeeditSourceRefreshedFor
    ) {
      timeeditSourceRefreshedFor = rc.newValue.endedAt;
      timeeditSourceRefresh();
      return;
    }
    timetableRenderTimeEditSource();
  });
}
