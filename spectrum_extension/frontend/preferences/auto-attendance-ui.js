// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // The safety re-scan select offers supported cadences: 30m, 1h, 2h, 4h, 12h
  function normalizeResyncOption(value) {
    const options = [30, 60, 120, 240, 720];
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n <= 0) return '240';
    if (options.includes(n)) return String(n);
    let closest = options[0];
    let minDiff = Math.abs(n - closest);
    for (const opt of options) {
      const diff = Math.abs(n - opt);
      if (diff < minDiff) {
        minDiff = diff;
        closest = opt;
      }
    }
    return String(closest);
  }

  function formatResyncLabel(minutes) {
    const n = parseInt(minutes, 10) || 240;
    return n % 60 === 0 ? `${n / 60}h` : `${n}m`;
  }

  function formatClock(ts, tomorrowLabel) {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const isTomorrow = d.getDate() !== now.getDate() || d.getMonth() !== now.getMonth();
    const hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const h12 = hours % 12 || 12;
    const timeStr = `${String(h12).padStart(2, '0')}:${minutes} ${ampm}`;
    return isTomorrow ? `${timeStr} ${tomorrowLabel || '(Tomorrow)'}` : timeStr;
  }

  function renderNextCheckLabel() {
    const el = document.getElementById('pref-next-check-label');
    if (!el) return;
    const enabled = chkAutoAttendance ? chkAutoAttendance.checked : false;
    if (!enabled) {
      el.textContent = t('settings', 'nextCheckPaused');
      return;
    }
    chrome.storage.local.get({ nextAttendanceCheckAt: 0, nextAttendanceCheckReason: '' }).then(stored => {
      const at = stored.nextAttendanceCheckAt || 0;
      if (!at || at <= Date.now()) {
        el.textContent = t('settings', 'nextCheckOnNext');
        return;
      }
      const deltaMin = Math.round((at - Date.now()) / 60000);
      const when = deltaMin <= 120
        ? t('settings', 'nextCheckInMin', { n: Math.max(1, deltaMin) })
        : t('settings', 'nextCheckAt', { time: formatClock(at, t('settings', 'nextCheckTomorrow')) });
      el.textContent = stored.nextAttendanceCheckReason === 'resync'
        ? t('settings', 'nextCheckRescan', { when })
        : t('settings', 'nextCheckClass', { when });
    }).catch(() => { el.textContent = t('settings', 'nextCheckOnNext'); });
  }

  function syncAutoAttBadge() {
    renderNextCheckLabel();
  }

  // MIME Pills UI Synchronization
  function syncMimePills() {
    document.querySelectorAll('.pref-mime-pill').forEach(pill => {
      const chk = pill.querySelector('.chk-ext');
      const labelSpan = pill.querySelector('.mime-label');
      if (!chk || !labelSpan) return;
      const isChecked = chk.checked;
      pill.classList.toggle('active', isChecked);
      const extUpper = chk.value.toUpperCase();
      labelSpan.textContent = isChecked ? `✓ ${extUpper}` : extUpper;
    });
  }
