// Preferences > "Background check" section: switch, interval select, status line,
// and the one-shot sync the popup runs when the background check found new work.

// The select offers 1, 2, 3 and 6 hours. Anything else (missing, NaN, 240) falls back to 3 hours.
function normalizeWorkCheckInterval(value) {
  const n = parseInt(value, 10);
  return [60, 120, 180, 360].includes(n) ? String(n) : '180';
}

// Time of a past event: same day -> "07:45 AM"; yesterday -> adds "(Yesterday)"; older -> adds the date.
// formatClock labels every non-today date "(Tomorrow)", which is wrong for a past time.
function formatWorkCheckPastTime(ts, nowMs) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date(nowMs === undefined ? Date.now() : nowMs);
  const hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const timeStr = `${String(hours % 12 || 12).padStart(2, '0')}:${minutes} ${hours >= 12 ? 'PM' : 'AM'}`;
  const dayStart = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dayDiff = Math.round((dayStart(now) - dayStart(d)) / 86400000);
  if (dayDiff <= 0) return timeStr;
  if (dayDiff === 1) return `${timeStr} ${t('settings', 'workCheckYesterday')}`;
  return `${timeStr} ${d.toLocaleDateString()}`;
}

function renderWorkCheckStatus() {
  const el = document.getElementById('pref-work-check-status');
  if (!el) return;
  if (typeof chkWorkCheck !== 'undefined' && chkWorkCheck && !chkWorkCheck.checked) {
    el.textContent = t('settings', 'workCheckPaused');
    return;
  }
  let pending;
  try {
    pending = chrome.storage.local.get({ workCheckState: {} });
  } catch (e) {
    el.textContent = t('settings', 'workCheckNever');
    return;
  }
  Promise.resolve(pending).then(res => {
    // The switch may have been turned off while the read was in flight.
    if (typeof chkWorkCheck !== 'undefined' && chkWorkCheck && !chkWorkCheck.checked) {
      el.textContent = t('settings', 'workCheckPaused');
      return;
    }
    const state = (res && res.workCheckState) || {};
    const now = Date.now();
    const nextRunAt = Number(state.nextRunAt) || 0;
    const tomorrow = t('settings', 'nextCheckTomorrow');
    if (state.lastResult === 'logged-out') {
      el.textContent = t('settings', 'workCheckLoggedOut');
    } else if (state.lastResult === 'error') {
      el.textContent = nextRunAt > now
        ? t('settings', 'workCheckError', { time: formatClock(nextRunAt, tomorrow) })
        : t('settings', 'workCheckErrorSoon');
    } else if (state.lastResult === 'no-courses') {
      el.textContent = t('settings', 'workCheckNoCourses');
    } else if (!state.lastAttemptAt) {
      el.textContent = t('settings', 'workCheckNever');
    } else {
      let text = t('settings', 'workCheckLast', { time: formatWorkCheckPastTime(state.lastAttemptAt) });
      if (nextRunAt > now) text += ' · ' + t('settings', 'workCheckNext', { time: formatClock(nextRunAt, tomorrow) });
      el.textContent = text;
    }
  }).catch(() => {
    el.textContent = t('settings', 'workCheckNever');
  });
}

function initWorkCheckPrefs(stored) {
  const s = stored || {};
  const notifyBackground = () => {
    try {
      chrome.runtime.sendMessage({ type: 'UPDATE_WORK_CHECK' }, () => { void chrome.runtime.lastError; });
    } catch (e) {}
  };
  if (chkWorkCheck) {
    chkWorkCheck.checked = s.backgroundWorkCheckEnabled !== false;
    chkWorkCheck.addEventListener('change', async () => {
      try {
        await chrome.storage.local.set({ backgroundWorkCheckEnabled: chkWorkCheck.checked });
      } catch (e) {}
      notifyBackground();
      renderWorkCheckStatus();
    });
  }
  if (selWorkCheckInterval) {
    selWorkCheckInterval.value = normalizeWorkCheckInterval(s.backgroundWorkCheckInterval);
    selWorkCheckInterval.addEventListener('change', async () => {
      try {
        await chrome.storage.local.set({ backgroundWorkCheckInterval: parseInt(selWorkCheckInterval.value, 10) || 180 });
      } catch (e) {}
      notifyBackground();
      renderWorkCheckStatus();
    });
  }
  renderWorkCheckStatus();
}

// When the background check found new work, run one normal sync as the popup opens.
// background.js clears pendingPopupSync once every item it found is in cachedAssignments (or after 7 days); the popup never clears it.
async function maybeRunPendingWorkSync() {
  try {
    if (typeof hasPrivacyConsent !== 'undefined' && !hasPrivacyConsent) return;
    // Same test as the boot path's "no cache" branch, negated: only sync when something is cached.
    if (!((Array.isArray(coursesData) && coursesData.length > 0) || hasCachedActivities)) return;
    const res = await chrome.storage.local.get({ workCheckState: {} });
    const state = res.workCheckState || {};
    if (state.pendingPopupSync !== true) return;
    if (isSyncingActivities) return;
    if (typeof refreshActivities !== 'function') return;
    logDiag('WorkCheck', 'Background check found new work; syncing');
    refreshActivities(false);
  } catch (e) {}
}
