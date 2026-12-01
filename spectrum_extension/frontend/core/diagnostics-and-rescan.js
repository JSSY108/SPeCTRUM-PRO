// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  function updateSyncButtonSpinState(isSpinning, labelText) {
    const text = labelText || (isSpinning ? 'Syncing...' : 'Sync');
    if (btnRefreshActivities) {
      btnRefreshActivities.classList.toggle('spinning', isSpinning);
      if (isSpinning) {
        btnRefreshActivities.classList.add('sync-progress-active');
      } else {
        btnRefreshActivities.classList.remove('sync-progress-active');
        btnRefreshActivities.style.removeProperty('--sync-pct');
      }
      if (btnRefreshActivitiesLabel) btnRefreshActivitiesLabel.textContent = text;
    }
    const fulltabBtn = document.getElementById('btn-fulltab-sync');
    if (fulltabBtn) {
      fulltabBtn.classList.toggle('spinning', isSpinning);
      if (isSpinning) {
        fulltabBtn.classList.add('sync-progress-active');
      } else {
        fulltabBtn.classList.remove('sync-progress-active');
        fulltabBtn.style.removeProperty('--sync-pct');
      }
      const fulltabLabel = fulltabBtn.querySelector('span');
      if (fulltabLabel) fulltabLabel.textContent = text;
    }
    const btnSyncFilteredAttEl = document.getElementById('btn-sync-filtered-att');
    if (btnSyncFilteredAttEl) {
      btnSyncFilteredAttEl.classList.toggle('spinning', isSpinning);
    }

    // Trigger Pure White Laser Animation on brand logo prism across all surfaces
    document.querySelectorAll('.brand-logo-container').forEach(c => c.classList.toggle('anim-fetching', isSpinning));
    document.querySelectorAll('.header-brand-logo-svg').forEach(svg => {
      if (isSpinning) {
        svg.classList.remove('stage-settled');
        svg.classList.add('stage-fetching');
      } else {
        svg.classList.remove('stage-fetching');
        svg.classList.add('stage-settled');
      }
    });
  }

  function popupDismissSyncOverlay() {
    isSyncOverlayDismissed = true;
    if (typeof window !== 'undefined') window.isSyncOverlayDismissed = true;
    const overlay = document.getElementById('sync-cinematic-overlay');
    if (overlay) {
      overlay.classList.remove('active');
      overlay.style.opacity = '0';
      setTimeout(() => {
        if ((isSyncOverlayDismissed || (typeof window !== 'undefined' && window.isSyncOverlayDismissed)) && overlay.style.opacity === '0') {
          overlay.style.display = 'none';
        }
      }, 320);
    }
  }

  function updateSyncButtonProgress(percent, isSpinning = true) {
    const clamped = Math.min(100, Math.max(0, Math.round(percent)));
    const syncButtons = [
      document.getElementById('btn-refresh-activities'),
      document.getElementById('btn-fulltab-sync')
    ].filter(Boolean);

    for (const btn of syncButtons) {
      btn.style.setProperty('--sync-pct', clamped);
      if (isSpinning) {
        btn.classList.add('sync-progress-active', 'spinning');
        const label = btn.querySelector('#btn-refresh-activities-label') || btn.querySelector('span');
        if (label) {
          label.textContent = clamped >= 100 ? 'Done!' : ('Sync ' + clamped + '%');
        }
      } else {
        btn.classList.remove('sync-progress-active', 'spinning');
        btn.style.removeProperty('--sync-pct');
        const label = btn.querySelector('#btn-refresh-activities-label') || btn.querySelector('span');
        if (label) {
          label.textContent = 'Sync';
        }
      }
    }
  }
  function showOccNotification(status, message) {
    const overlay = document.getElementById('sync-cinematic-overlay');
    const hudTitle = document.getElementById('sync-hud-title');
    const hudPercent = document.getElementById('sync-hud-percent');
    const hudBarFill = document.getElementById('sync-hud-bar-fill');
    const hudCurrent = document.getElementById('sync-hud-current');
    const hudSub = document.getElementById('sync-hud-sub');

    if (occToastTimeout) {
      clearTimeout(occToastTimeout);
      occToastTimeout = null;
    }

    if (status === 'loading') {
      isSyncOverlayDismissed = false;
      if (typeof window !== 'undefined') window.isSyncOverlayDismissed = false;

      // 1. Activate SPeCTRUM Pro Logo Loading Animation (Prism & Laser Beams)
      document.querySelectorAll('.brand-logo-container').forEach(c => c.classList.add('anim-fetching'));
      document.querySelectorAll('.header-brand-logo-svg').forEach(svg => {
        svg.classList.remove('stage-settled');
        svg.classList.add('stage-fetching');
      });

      // 2. Display Centered Glassmorphism Logo Stage Overlay
      if (overlay) {
        overlay.style.display = 'flex';
        void overlay.offsetWidth;
        overlay.classList.add('active');
        overlay.style.opacity = '1';
      }

      const defaultTitle = (currentLang === 'zh')
        ? '⚡ 正在自动识别 OCC 组别'
        : ((currentLang === 'bm') ? '⚡ PENGESANAN OCC AUTOMATIK' : '⚡ OCC AUTO-DISCOVERY');
      const defaultCurrent = (currentLang === 'zh')
        ? '⚡ 正在加载/识别课程 OCC 组别...'
        : ((currentLang === 'bm') ? '⚡ Memuatkan OCC dari SPeCTRUM...' : '⚡ Loading OCC from SPeCTRUM...');
      const defaultSub = (currentLang === 'zh')
        ? '正在匹配选课组别与时间表...'
        : ((currentLang === 'bm') ? 'Menyemak jadual waktu & kumpulan...' : 'Checking class occurrences & timetable...');

      if (hudTitle) hudTitle.textContent = defaultTitle;
      if (hudCurrent) hudCurrent.textContent = message || defaultCurrent;
      if (hudSub) hudSub.textContent = defaultSub;
      if (hudPercent) hudPercent.textContent = '48%';
      if (hudBarFill) hudBarFill.style.width = '48%';

      updateSyncButtonSpinState(true, (currentLang === 'zh') ? '加载 OCC...' : 'Loading OCC...');

    } else if (status === 'success') {
      const defaultSuccessMsg = (currentLang === 'zh')
        ? '✔ OCC 识别完成！'
        : ((currentLang === 'bm') ? '✔ OCC Berjaya Dimuatkan!' : '✔ OCC Groups Loaded!');

      // Complete progress bar & show success state
      if (hudPercent) hudPercent.textContent = '100%';
      if (hudBarFill) hudBarFill.style.width = '100%';
      if (hudCurrent) hudCurrent.textContent = message || defaultSuccessMsg;
      if (hudSub) hudSub.textContent = (currentLang === 'zh') ? '准备就绪' : 'Ready';

      updateSyncButtonSpinState(false, 'Sync');

      occToastTimeout = setTimeout(() => {
        // Stop logo fetching animation and settle
        document.querySelectorAll('.brand-logo-container').forEach(c => c.classList.remove('anim-fetching'));
        document.querySelectorAll('.header-brand-logo-svg').forEach(svg => {
          svg.classList.remove('stage-fetching');
          svg.classList.add('stage-settled');
        });

        // Smoothly fade out overlay
        if (overlay) {
          overlay.classList.remove('active');
          overlay.style.opacity = '0';
          setTimeout(() => {
            if (overlay.style.opacity === '0') overlay.style.display = 'none';
          }, 320);
        }
      }, 1300);
    }
  }
    // ── Global Glass Slider Fill Percentage Tracker ──
  function updateSliderFillPct(slider) {
    if (!slider) return;
    const min = parseFloat(slider.min) || 0;
    const max = parseFloat(slider.max) || 100;
    const val = parseFloat(slider.value) || 0;
    const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    slider.style.setProperty('--fill-pct', `${pct}%`);
  }

  function initAllGlassSliders() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('input[type="range"]').forEach(updateSliderFillPct);
  }


  function setDiagBadge(badgeEl, status, text) {
    if (!badgeEl) return;
    badgeEl.className = `diag-badge ${status}`;
    badgeEl.textContent = text;
  }

  // Refresh diagnostic log view merging background auto-attendance logs and popup logs
  async function popupRefreshDiagLogsDisplay() {
    try {
      const store = await chrome.storage.local.get({ autoAttendanceLogs: [] });
      const bgLogs = Array.isArray(store.autoAttendanceLogs) ? store.autoAttendanceLogs : [];

      const lines = [];
      if (bgLogs.length > 0) {
        lines.push(`=== 🛰️ BACKGROUND AUTO-ATTENDANCE LOGS (Last ${bgLogs.length} events) ===`);
        bgLogs.forEach(l => {
          lines.push(`[${l.timeStr}] [${l.category}] ${l.message} ${l.details || ''}`.trim());
        });
        lines.push('');
      }

      lines.push('=== ⚡ POPUP ACTIVITY & DIAGNOSTIC LOGS ===');
      if (diagLogs.length === 0) {
        lines.push('Diagnostic log ready. Click "Sync" or "Auto-Take Now" to trace live requests.');
      } else {
        lines.push(...diagLogs);
      }

      if (diagLogView) {
        diagLogView.textContent = lines.join('\n');
        diagLogView.scrollTop = diagLogView.scrollHeight;
      }
    } catch (e) {
      if (diagLogView) diagLogView.textContent = diagLogs.join('\n');
    }
  }

  async function hardRescanAll() {
    logDiag('HardRescan', 'Wiping local caches to force complete fresh rescan...');
    if (diagBody) diagBody.style.display = 'block';
    if (diagPanel) diagPanel.classList.add('open');

    // Force-abort any existing hung sync & break lock immediately
    if (currentSyncAbortController) {
      try {
        currentSyncAbortController.abort('Hard rescan initiated');
      } catch (e) {}
      currentSyncAbortController = null;
    }
    isSyncingActivities = false;
    syncStartTime = 0;

    try {
      await chrome.storage.local.remove([
        'cachedCoursesData',
        'cachedCoursesTime',
        'cachedAnnouncements',
        'cachedAssignments',
        'cachedAttendances',
        'cachedActivitiesTime'
      ]);
      coursesData = [];
      allCoursesDiscovered = [];
      announcementsData = [];
      assignmentsData = [];
      attendancesData = [];
      renderAllActivities();
      logDiag('HardRescan', 'Storage cleared. Calling refreshActivities(true)...');
      await refreshActivities(true, false);
    } catch (err) {
      logDiag('HardRescan:Err', 'Error during hard rescan: ' + (err?.message || err));
    }
  }
