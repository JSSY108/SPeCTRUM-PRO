// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Surface Detection: Full-Tab Workspace vs Compact Popup Layout
  // Layout is STRICTLY LOCKED to the compact popup layout unless explicitly opening Full Workstation via mode=full
  function checkIsFullTab() {
    return window.location.search.includes('mode=full');
  }

  function ensureTabsInCorrectSurface() {
    const isFull = document.body.classList.contains('is-full-tab');
    const targetParent = isFull 
      ? document.querySelector('.fulltab-main-viewport')
      : document.querySelector('.popup-body');
    if (!targetParent) return;

    ['tab-timetable', 'tab-materials', 'tab-filters', 'tab-support'].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.parentElement !== targetParent) {
        targetParent.appendChild(el);
      }
    });
  }


  // Language Switcher Bindings (.rail-lang-btn & .popup-lang-btn)
  function bindLanguageSwitchers() {
    document.querySelectorAll('.rail-lang-btn, .popup-lang-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const lang = btn.dataset.lang;
        if (lang && lang !== currentLang) {
          setAppLanguage(lang, true);
        }
      });
    });
  }

  // Load Saved Theme & Initialize Header Switches
  function initThemeControls() {
    function applySavedTheme(savedTheme) {
      if (!savedTheme) {
        try {
          savedTheme = localStorage.getItem('spectrum_theme');
        } catch (e) {}
      }
      if (!savedTheme) {
        try {
          if (localStorage.getItem('spectrum_custom_bg')) {
            savedTheme = 'glass';
          }
        } catch (e) {}
      }
      if (savedTheme && ['light', 'dark', 'glass'].includes(savedTheme)) {
        setAppTheme(savedTheme, false);
      } else {
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        setAppTheme(prefersDark ? 'dark' : 'light', false);
      }
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['appTheme', 'customBgImage'], (res) => {
        let savedTheme = res && res.appTheme;
        if (!savedTheme && res && res.customBgImage) {
          savedTheme = 'glass';
        }
        applySavedTheme(savedTheme);
      });
    } else {
      applySavedTheme();
    }

    // Attach click listeners to segmented control buttons
    document.querySelectorAll('.theme-mode-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const mode = btn.dataset.themeMode;
        if (mode && ['light', 'dark', 'glass'].includes(mode)) {
          setAppTheme(mode, true);
        }
      });
    });

    // Attach click listeners to legacy switch buttons if present
    document.querySelectorAll('.theme-switch-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
        setAppTheme(nextTheme, true);
      });
    });
  }


  // 1. Full Tab, Detach Window & Close Button Handling
  function openDetachedWindow() {
    const activeTabBtn = document.querySelector('.primary-tab-btn.active');
    const activeTabId = activeTabBtn?.dataset?.tab || 'tab-activities';
    let targetUrl = `popup/popup.html?mode=detached&tab=${encodeURIComponent(activeTabId)}`;
    if (typeof currentActivitiesSub === 'string' && currentActivitiesSub) {
      targetUrl += `&sub=${encodeURIComponent(currentActivitiesSub)}`;
    }

    const fullUrl = chrome.runtime.getURL(targetUrl);

    chrome.storage.local.get(['detachedWindowBounds']).then(res => {
      const saved = res.detachedWindowBounds || {};
      const screenW = window.screen.availWidth || window.screen.width || 1280;
      const screenH = window.screen.availHeight || window.screen.height || 800;

      const width = saved.width && saved.width >= 400 && saved.width <= 1600 ? saved.width : 780;
      const height = saved.height && saved.height >= 500 && saved.height <= 1200 ? saved.height : 760;
      const defaultLeft = Math.max(0, screenW - width - 24);
      const defaultTop = Math.max(0, Math.round((screenH - height) / 2));
      const left = (typeof saved.left === 'number' && saved.left >= 0 && saved.left < screenW - 100) ? saved.left : defaultLeft;
      const top = (typeof saved.top === 'number' && saved.top >= 0 && saved.top < screenH - 100) ? saved.top : defaultTop;

      if (chrome.windows && chrome.windows.create) {
        chrome.windows.create({
          url: fullUrl,
          type: 'popup',
          width: Math.round(width),
          height: Math.round(height),
          left: Math.round(left),
          top: Math.round(top),
          focused: true
        }, () => {
          if (!window.location.search.includes('mode=full') && !window.location.search.includes('mode=detached')) {
            window.close();
          }
        });
      } else {
        window.open(fullUrl, '_blank', `width=${width},height=${height},left=${left},top=${top}`);
        if (!window.location.search.includes('mode=full') && !window.location.search.includes('mode=detached')) {
          window.close();
        }
      }
    }).catch(() => {
      if (chrome.windows && chrome.windows.create) {
        chrome.windows.create({
          url: fullUrl,
          type: 'popup',
          width: 780,
          height: 760,
          focused: true
        }, () => window.close());
      }
    });
  }

  function bindRailToggle(btn, calChk, tlChk) {
    if (!btn) return;
    btn.addEventListener('click', () => {
      btn.classList.toggle('active');
      const active = btn.classList.contains('active');
      if (calChk) calChk.checked = active;
      if (tlChk) tlChk.checked = active;
      renderCalendarView(calCurrentYear, calCurrentMonth);
      renderTimelineVisualizer();
      renderAllActivities();
      if (document.getElementById('fulllist-wrapper')?.style.display !== 'none') {
        renderFullListMode();
      }
    });
  }

  function confirmUnsavedPreferences(onProceed, onCancel) {
    const modal = document.getElementById('unsaved-pref-modal');
    if (!modal) {
      onProceed();
      return;
    }
    modal.style.display = 'flex';

    const btnSave = document.getElementById('btn-unsaved-save');
    const btnDiscard = document.getElementById('btn-unsaved-discard');
    const btnClose = document.getElementById('btn-close-unsaved-pref-modal');

    const cleanup = () => {
      modal.style.display = 'none';
      if (btnSave) btnSave.onclick = null;
      if (btnDiscard) btnDiscard.onclick = null;
      if (btnClose) btnClose.onclick = null;
      modal.onclick = null;
    };

    if (btnSave) {
      btnSave.onclick = () => {
        cleanup();
        const btnSaveSettings = document.getElementById('btn-save-settings');
        if (btnSaveSettings) {
          btnSaveSettings.click();
        }
        prefSetUnsaved(false);
        setTimeout(onProceed, 120);
      };
    }

    if (btnDiscard) {
      btnDiscard.onclick = async () => {
        cleanup();
        if (typeof revertPreferencesToSaved === 'function') {
          await revertPreferencesToSaved();
        }
        prefSetUnsaved(false);
        onProceed();
      };
    }

    if (btnClose) {
      btnClose.onclick = () => {
        cleanup();
        if (onCancel) onCancel();
      };
    }

    modal.onclick = (e) => {
      if (e.target === modal) {
        cleanup();
        if (onCancel) onCancel();
      }
    };
  }

  function setFullTabMode(mode) {
    if (typeof duNormalizeFullTabMode === 'function') mode = duNormalizeFullTabMode(mode);
    const validModes = ['calendar', 'due', 'updates', 'timetable', 'materials', 'preferences'];
    if (!mode || !validModes.includes(mode)) mode = 'calendar';

    if (currentFullTabMode === 'preferences' && mode !== 'preferences' && hasUnsavedPreferences) {
      confirmUnsavedPreferences(() => {
        prefSetUnsaved(false);
        setFullTabMode(mode);
      }, () => { duPendingItemId = ''; });
      return;
    }

    currentFullTabMode = mode;
    ensureTabsInCorrectSurface();

    try {
      localStorage.setItem('spectrum_last_fulltab_mode', mode);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ lastFullTabMode: mode });
      }
    } catch (e) {}

    // Seamlessly sync URL parameter so F5 refresh preserves active view
    if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.get('mode') === 'full') {
          url.searchParams.set('view', mode);
          window.history.replaceState({ mode: 'full', view: mode }, '', url.search);
        }
      } catch (e) {}
    }

    const calSec = document.getElementById('calendar-section');
    const tlSec = document.getElementById('timeline-visualizer-section');
    const listSec = document.getElementById('fulllist-wrapper');
    const ttSec = document.getElementById('tab-timetable');
    const matSec = document.getElementById('tab-materials');
    const prefSec = document.getElementById('tab-filters');
    const suppSec = document.getElementById('tab-support');
    const dueSec = document.getElementById('due-section');
    const updSec = document.getElementById('updates-section');

    // Reset active states on rail
    if (railBtnPref) railBtnPref.classList.remove('active');
    if (railBtnMat) railBtnMat.classList.remove('active');
    [railModeDue, railModeCalendar, railModeUpdates, railModeTimetable].forEach(b => {
      if (b) b.classList.toggle('active', b.dataset.mode === mode);
    });

    if (typeof duStopDueTicker === 'function') duStopDueTicker();
    if (typeof duCloseCourseDropdowns === 'function') duCloseCourseDropdowns();

    if (calSec) calSec.style.display = 'none';
    if (tlSec) tlSec.style.display = 'none';
    if (listSec) listSec.style.display = 'none';
    if (dueSec) dueSec.style.display = 'none';
    if (updSec) updSec.style.display = 'none';
    if (ttSec) { ttSec.style.display = 'none'; ttSec.classList.remove('active'); }
    if (matSec) { matSec.style.display = 'none'; matSec.classList.remove('active'); }
    if (prefSec) { prefSec.style.display = 'none'; prefSec.classList.remove('active'); }
    if (suppSec) { suppSec.style.display = 'none'; suppSec.classList.remove('active'); }

    // Toggle surface mode classes on body for scoped styling
    document.body.classList.toggle('mode-materials', mode === 'materials');
    document.body.classList.toggle('mode-preferences', mode === 'preferences');
    document.body.classList.toggle('mode-calendar', mode === 'calendar');
    document.body.classList.toggle('mode-due', mode === 'due');
    document.body.classList.toggle('mode-updates', mode === 'updates');
    document.body.classList.toggle('mode-timeline', mode === 'timeline');
    document.body.classList.toggle('mode-list', mode === 'list');
    document.body.classList.toggle('mode-timetable', mode === 'timetable');

    const monthHeading = document.getElementById('fulltab-month-heading');
    const calPrevBtn = document.getElementById('btn-cal-prev');
    const calNextBtn = document.getElementById('btn-cal-next');
    const calTodayBtn = document.getElementById('btn-cal-today');
    const weekPill = document.getElementById('fulltab-week-pill');

    // Calendar mode has its own toolbar (calendar-month.js), so the header nav and week pill hide there too.
    const isNonCalendar = ['materials', 'preferences', 'timetable', 'due', 'updates', 'calendar'].includes(mode);
    const isListMode = (mode === 'list');
    if (calPrevBtn) calPrevBtn.style.display = (isNonCalendar || isListMode) ? 'none' : '';
    if (calNextBtn) calNextBtn.style.display = (isNonCalendar || isListMode) ? 'none' : '';
    if (calTodayBtn) calTodayBtn.style.display = isNonCalendar ? 'none' : '';
    if (weekPill) weekPill.style.display = isNonCalendar ? 'none' : '';

    if (mode === 'due') {
      if (dueSec) dueSec.style.display = 'flex';
      if (monthHeading) monthHeading.textContent = t('headers', 'dueTitle');
      renderDueView();
    } else if (mode === 'calendar') {
      if (calSec) calSec.style.display = 'flex';
      if (monthHeading) monthHeading.textContent = t('headers', 'calendarTitle');
      renderCalendarView(calCurrentYear, calCurrentMonth);
    } else if (mode === 'updates') {
      if (updSec) updSec.style.display = 'flex';
      if (monthHeading) monthHeading.textContent = t('headers', 'updatesTitle');
      renderUpdatesView();
    } else if (mode === 'timetable') {
      if (ttSec) {
        ttSec.style.display = 'flex';
        ttSec.classList.add('active');
      }
      if (monthHeading) monthHeading.textContent = t('headers', 'timetableTitle');
      if (typeof renderTimetableMode === 'function') renderTimetableMode();
    } else if (mode === 'materials') {
      if (railBtnMat) railBtnMat.classList.add('active');
      if (matSec) {
        matSec.style.display = 'flex';
        matSec.classList.add('active');
      }
      if (monthHeading) monthHeading.textContent = t('headers', 'materialsTitle');
      const matFn = (typeof popupRenderCourseTreeShells === 'function') ? popupRenderCourseTreeShells : (typeof window !== 'undefined' ? window.renderCourseTreeShells : null);
      if (matFn) matFn();
      const needsMaterialScan = coursesData.length === 0 || coursesData.some(c => !c.loaded && (!c.sections || c.sections.length === 0));
      if (needsMaterialScan) {
        const scanFn = (typeof scanCourses === 'function') ? scanCourses : (window.scanCourses || null);
        if (scanFn) scanFn(null, false);
      }
    } else if (mode === 'preferences') {
      if (railBtnPref) railBtnPref.classList.add('active');
      if (prefSec) {
        prefSec.style.display = 'flex';
        prefSec.classList.add('active');
      }
      if (monthHeading) monthHeading.textContent = t('headers', 'preferencesTitle');
      popupRenderOccPreferencesTable();
      popupRenderHiddenAttendanceSettings();
      popupRenderHiddenAssignmentSettings();
      if (typeof updatePreferencesStorageStats === 'function') updatePreferencesStorageStats();
    }

    if (typeof duLoadState === 'function') duLoadState().then(() => duUpdateRailBadges());
  }
