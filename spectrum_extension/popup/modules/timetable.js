// ==========================================================================
// ACADEMIC WEEKLY TIMETABLE MODE & EXPORT SYSTEM (Spec 5.0)
// - Vertical Academic Timetable Architecture (Hours on Y-axis, Days on X-axis)
// - Pure day-of-week slots (Monday to Friday/Sunday), zero specific dates
// - Highlights current weekday (Today) with solid grey fill
// - Full-width session cards avoiding horizontal truncation
// - Zero-dependency PDF, PNG, and CSV exporters
// ==========================================================================

// Load-time statements of the former IIFE. Its functions are in backend/timetable/timetable-data.js, frontend/timetable/timetable-grid.js,
// frontend/timetable/timetable-mode-and-modals.js, frontend/timetable/timetable-export.js, frontend/timetable/timetable-controls.js; 
// its variables are declared in frontend/core/timetable-globals.js.
'use strict';

  customSessionOverrides = {};
  manualTimetableSessions = [];
  activeIcsFilename = null;
  activeIcsSessions = [];
  customOverridesLoaded = false;

  timetableCurrentTimetableLayout = 'vertical';
  try {
    const saved = localStorage.getItem('spectrum_pro_timetable_layout');
    if (saved === 'horizontal' || saved === 'vertical') {
      timetableCurrentTimetableLayout = saved;
    }
  } catch (e) { }

  timetableIsOnePageMode = false;
  try {
    const savedFit = localStorage.getItem('spectrum_pro_timetable_one_page');
    if (savedFit !== null) {
      timetableIsOnePageMode = (savedFit === 'true');
    }
  } catch (e) { }

  liveTrackerTimer = null;

  if (typeof window !== 'undefined' && !window._hasLiveTrackerVisibilityListener) {
    window._hasLiveTrackerVisibilityListener = true;
    window.addEventListener('focus', () => {
      timetableUpdateLiveTimeTracker();
      loadCustomLocations();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          timetableUpdateLiveTimeTracker();
          loadCustomLocations();
        }
      });
    }
  }

  // Live real-time cross-window synchronization (e.g. extension popup <-> workstation tab)
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged && (typeof window === 'undefined' || !window._hasTimetableStorageListener)) {
    if (typeof window !== 'undefined') window._hasTimetableStorageListener = true;
    chrome.storage.onChanged.addListener(async (changes, area) => {
      if (area !== 'local') return;
      if (changes.timetableLocations || changes.timetableSessionOverrides || changes.manualTimetableSessions || changes.activeIcsFilename || changes.activeIcsSessions || changes.cachedAttendances) {
        await loadCustomLocations();
        timetableRenderTimetableMode();
      }
    });
  }

  activeSessionForLocation = null;

  activeManualEditId = null;

  // ── Canvas Theme Palettes for Adaptive Mode Export ──
  CANVAS_THEMES = {
    light: {
      mode: 'light',
      canvasBg: '#FFFFFF',
      gridBg: '#FFFFFF',
      gridBorder: '#E4E4E7',
      headerBg: '#FBFBFC',
      headerBorder: '#D4D4D8',
      headerTextPrimary: '#18181B',
      headerTextSecondary: '#71717A',
      dayLabelText: '#18181B',
      emptyBannerBg: '#FAFAFB',
      gapCellBg: 'rgba(0, 0, 0, 0.012)',
      gapCellBorder: '#F0F0F2',
      gapCellText: '#A1A1AA',
      badgeBg: '#F4F4F5',
      badgeBorder: '#E4E4E7',
      badgeLabel: '#71717A',
      badgeVal: '#18181B',
      cardBg: '#FFFFFF',
      cardBorder: '#E4E4E7',
      cardAccent: '#18181B',
      codeText: '#18181B',
      occText: '#71717A',
      titleText: '#18181B',
      venueText: '#71717A',
      durText: '#71717A',
      tagBg: '#F4F4F5',
      tagBorder: '#E4E4E7',
      tagText: '#71717A',
      watermarkText: '#A1A1AA',
      logoBg: '#18181B',
      logoBorder: null,
      logoStroke: '#FFFFFF'
    },
    dark: {
      mode: 'dark',
      canvasBg: '#09090B',
      gridBg: '#12141A',
      gridBorder: 'rgba(255, 255, 255, 0.12)',
      headerBg: '#181C24',
      headerBorder: 'rgba(255, 255, 255, 0.14)',
      headerTextPrimary: '#F4F4F5',
      headerTextSecondary: '#94A3B8',
      dayLabelText: '#F4F4F5',
      emptyBannerBg: 'rgba(255, 255, 255, 0.02)',
      gapCellBg: 'rgba(255, 255, 255, 0.02)',
      gapCellBorder: 'rgba(255, 255, 255, 0.08)',
      gapCellText: '#71717A',
      badgeBg: '#181C24',
      badgeBorder: 'rgba(255, 255, 255, 0.14)',
      badgeLabel: '#94A3B8',
      badgeVal: '#F4F4F5',
      cardBg: '#181C22',
      cardBorder: 'rgba(255, 255, 255, 0.12)',
      cardAccent: '#38BDF8',
      codeText: '#F4F4F5',
      occText: '#A1A1AA',
      titleText: '#FFFFFF',
      venueText: '#CBD5E1',
      durText: '#94A3B8',
      tagBg: 'rgba(255, 255, 255, 0.08)',
      tagBorder: 'rgba(255, 255, 255, 0.14)',
      tagText: '#E2E8F0',
      watermarkText: '#71717A',
      logoBg: '#18181B',
      logoBorder: 'rgba(255, 255, 255, 0.18)',
      logoStroke: '#FFFFFF'
    },
    glass: {
      mode: 'glass',
      canvasBg: 'transparent',
      gridBg: 'rgba(15, 23, 42, 0.42)',
      gridBorder: 'rgba(255, 255, 255, 0.22)',
      headerBg: 'rgba(15, 23, 42, 0.50)',
      headerBorder: 'rgba(255, 255, 255, 0.18)',
      headerTextPrimary: '#FFFFFF',
      headerTextSecondary: 'rgba(255, 255, 255, 0.82)',
      dayLabelText: '#FFFFFF',
      emptyBannerBg: 'rgba(255, 255, 255, 0.03)',
      gapCellBg: 'rgba(255, 255, 255, 0.03)',
      gapCellBorder: 'rgba(255, 255, 255, 0.12)',
      gapCellText: 'rgba(255, 255, 255, 0.65)',
      badgeBg: 'rgba(255, 255, 255, 0.12)',
      badgeBorder: 'rgba(255, 255, 255, 0.28)',
      badgeLabel: 'rgba(255, 255, 255, 0.75)',
      badgeVal: '#FFFFFF',
      cardBg: 'rgba(15, 23, 42, 0.62)',
      cardBorder: 'rgba(255, 255, 255, 0.30)',
      cardAccent: '#34D399',
      codeText: '#FFFFFF',
      occText: 'rgba(255, 255, 255, 0.88)',
      titleText: '#FFFFFF',
      venueText: 'rgba(255, 255, 255, 0.92)',
      durText: 'rgba(255, 255, 255, 0.78)',
      tagBg: 'rgba(255, 255, 255, 0.22)',
      tagBorder: 'rgba(255, 255, 255, 0.40)',
      tagText: '#FFFFFF',
      watermarkText: 'rgba(255, 255, 255, 0.75)',
      logoBg: 'rgba(255, 255, 255, 0.14)',
      logoBorder: 'rgba(255, 255, 255, 0.40)',
      logoStroke: '#FFFFFF'
    }
  };

  // Global Exports on Window
  window.cleanTimetableCourseName = timetableCleanTimetableCourseName;
  window.extractWeeklyTimetableSessions = timetableExtractWeeklyTimetableSessions;
  window.computeSessionColumns = timetableComputeSessionColumns;
  window.renderTimetableMode = timetableRenderTimetableMode;
  window.toggleOnePageMode = timetableToggleOnePageMode;
  window.applyOnePageScaling = timetableApplyOnePageScaling;
  window.isOnePageMode = () => timetableIsOnePageMode;
  window.renderTimetableToCanvas = timetableRenderTimetableToCanvas;
  window.setTimetableLayout = timetableSetTimetableLayout;
  window.currentTimetableLayout = () => timetableCurrentTimetableLayout;
  window.exportTimetableCSV = timetableExportTimetableCSV;
  window.exportTimetablePNG = timetableExportTimetablePNG;
  window.exportTimetablePDF = timetableExportTimetablePDF;
  window.updateLiveTimeTracker = timetableUpdateLiveTimeTracker;
  window.initTimetableControls = timetableInitTimetableControls;
  window.openManualSessionModal = timetableOpenManualSessionModal;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', timetableInitTimetableControls);
    } else {
      timetableInitTimetableControls();
    }
  }

