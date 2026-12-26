// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.
function popupBoot1() {
    if (typeof initGlassTuner === "function") initGlassTuner();
    if (typeof initSeasonalSkins === "function") initSeasonalSkins();

  // Bind instant reactive language refresh immediately on DOM ready
  window.onLanguageChange = applyLanguageUiRefresh;

  // Elements - Header & Tabs
  tabButtons = document.querySelectorAll('.tab-btn');
  tabContents = document.querySelectorAll('.tab-content');
  statusIndicator = document.getElementById('connection-status');
  btnOpenTab = document.getElementById('btn-open-tab');
  badgeActivitiesCount = document.getElementById('badge-activities-count');

  // Elements - Activities Tab
  activitiesSearchInput = document.getElementById('activities-search-input');
  btnClearActivitiesSearch = document.getElementById('btn-clear-activities-search');
  activitiesCacheBadge = document.getElementById('activities-cache-badge');
  btnRefreshActivities = document.getElementById('btn-refresh-activities');
  btnRefreshActivitiesLabel = document.getElementById('btn-refresh-activities-label');
  if (typeof window !== 'undefined') window.dismissSyncOverlay = popupDismissSyncOverlay;

  // KPI Metrics Elements
  kpiAnnouncementsCount = document.getElementById('kpi-announcements-count');
  kpiPendingCount = document.getElementById('kpi-pending-count');
  kpiOverdueCount = document.getElementById('kpi-overdue-count');
  kpiActiveAttCount = document.getElementById('kpi-active-att-count');

  // Date Range Filter Elements
  dateRangeStartInput = document.getElementById('date-range-start');
  dateRangeEndInput = document.getElementById('date-range-end');
  dateAnchorInput = document.getElementById('date-anchor-input');
  datePresetBtns = document.querySelectorAll('.preset-pill');
  courseScopeSelect = document.getElementById('course-scope-select');

  // Timeline Visualizer Elements
  timelineVisualizerSection = document.getElementById('timeline-visualizer-section');
  timelineScrollWrapper = document.getElementById('timeline-scroll-wrapper');
  timelineTrack = document.getElementById('timeline-track');
  btnTimelineScrollLeft = document.getElementById('btn-timeline-scroll-left');
  btnTimelineScrollToday = document.getElementById('btn-timeline-scroll-today');
  btnTimelineScrollRight = document.getElementById('btn-timeline-scroll-right');
  btnTimelineEditOcc = document.getElementById('btn-timeline-edit-occ');
  btnCalEditOcc = document.getElementById('btn-cal-edit-occ');

  // Activities Subnav & Mode Elements
  subTabBtns = document.querySelectorAll('.sub-tab-btn');
  subSections = document.querySelectorAll('.sub-section');
  countSubAnn = document.getElementById('count-sub-ann');
  countSubAssign = document.getElementById('count-sub-assign');
  countSubAtt = document.getElementById('count-sub-att');
  btnModeTimeline = document.getElementById('btn-mode-timeline');
  btnModeCalendar = document.getElementById('btn-mode-calendar');
  btnModeByCourse = document.getElementById('btn-mode-bycourse');

  // Interactive Calendar Elements
  calendarSection = document.getElementById('calendar-section');
  btnCalPrev = document.getElementById('btn-cal-prev');
  btnCalNext = document.getElementById('btn-cal-next');
  btnCalToday = document.getElementById('btn-cal-today');
  calMonthTitle = document.getElementById('cal-month-title');
  calGrid = document.getElementById('cal-grid');
  chkCalTasks = document.getElementById('chk-cal-tasks');
  chkCalAtt = document.getElementById('chk-cal-att');
  chkCalAnn = document.getElementById('chk-cal-ann');
  chkTlTasks = document.getElementById('chk-tl-tasks');
  chkTlAtt = document.getElementById('chk-tl-att');
  chkTlAnn = document.getElementById('chk-tl-ann');
  calDayAgenda = document.getElementById('cal-day-agenda');
  calAgendaDate = document.getElementById('cal-agenda-date');
  calAgendaCount = document.getElementById('cal-agenda-count');
  calAgendaList = document.getElementById('cal-agenda-list');
  btnCloseAgenda = document.getElementById('btn-close-agenda');

  // Announcements Sub-section
  announcementsListEl = document.getElementById('announcements-list');
  announcementsLoadingEl = document.getElementById('announcements-loading');

  // Assignments Sub-section
  filterPills = document.querySelectorAll('.filter-pill');
  assignmentsListEl = document.getElementById('assignments-list');
  assignmentsLoadingEl = document.getElementById('assignments-loading');

  // Attendance Sub-section
  attendanceListEl = document.getElementById('attendance-list');
  attendanceLoadingEl = document.getElementById('attendance-loading');
  attendanceFilterBarEl = document.getElementById('attendance-filter-bar');
  selAttFilterCourse = document.getElementById('att-filter-course');
  selAttFilterDate = document.getElementById('att-filter-date');
  inputAttFilterDatePicker = document.getElementById('att-filter-date-picker');
  selAttFilterStatus = document.getElementById('att-filter-status');
  btnSyncFilteredAtt = document.getElementById('btn-sync-filtered-att');
  btnSyncFilteredAttText = document.getElementById('btn-sync-filtered-att-text');
  btnAutoTakeAttendance = document.getElementById('btn-auto-take-attendance');
  occMultiAlert = document.getElementById('occ-multi-alert');

  // Elements - Course Materials Tab (Tab 2)
  filterSearchInput = document.getElementById('filter-search-input');
  btnClearSearch = document.getElementById('btn-clear-search');
  courseTreeEl = document.getElementById('course-tree');
  courseLoadingEl = document.getElementById('course-list-loading');
  courseLoadingText = document.getElementById('course-loading-text');
  notOnSpectrumEl = document.getElementById('not-on-spectrum');
  selectAllChk = document.getElementById('select-all');
  selectedCountEl = document.getElementById('selected-count');
  btnToggleExpandAll = document.getElementById('btn-toggle-expand-all');
  expandAllLabel = document.getElementById('btn-toggle-expand-label');
  btnRescan = document.getElementById('btn-rescan');
  btnRescanLabel = document.getElementById('btn-rescan-label');
  cacheTimeBadge = document.getElementById('cache-time-badge');
  btnDownloadZip = document.getElementById('btn-download-zip');
  btnDownloadText = document.getElementById('btn-download-text');

  // Progress Elements
  progressContainer = document.getElementById('progress-container');
  progressBarFill = document.getElementById('progress-bar-fill');
  progressPercent = document.getElementById('progress-percent');
  progressStatusLabel = document.getElementById('progress-status-label');
  progressCurrentFile = document.getElementById('progress-current-file');
  progressFileCount = document.getElementById('progress-file-count');

  // Elements - Preferences Tab
  defaultOccInput = document.getElementById('default-occ-input');
  occCoursesTable = document.getElementById('occ-courses-table');
  chkAutoAttendance = document.getElementById('chk-auto-attendance');
  chkSessionKeepAlive = document.getElementById('chk-session-keepalive');
  selAttendanceInterval = document.getElementById('sel-attendance-interval');
  chkWorkCheck = document.getElementById('chk-work-check');
  selWorkCheckInterval = document.getElementById('sel-work-check-interval');
  chkMaterialsOnly = document.getElementById('chk-materials-only');
  chkExcludeSystem = document.getElementById('chk-exclude-system');
  chkExts = document.querySelectorAll('.chk-ext');
  btnClearCache = document.getElementById('btn-clear-cache');
  btnSaveSettings = document.getElementById('btn-save-settings');

  // Elements - Modals
  annModal = document.getElementById('announcement-modal');
  modalAnnCourseBadge = document.getElementById('modal-ann-course-badge');
  modalAnnDate = document.getElementById('modal-ann-date');
  modalAnnTitle = document.getElementById('modal-ann-title');
  modalAnnAuthor = document.getElementById('modal-ann-author');
  modalAnnContent = document.getElementById('modal-ann-content');
  modalAnnLink = document.getElementById('modal-ann-link');
  btnCloseAnnModal = document.getElementById('btn-close-ann-modal');
  btnDismissAnnModal = document.getElementById('btn-dismiss-ann-modal');

  pinModal = document.getElementById('pin-modal');
  pinModalTitle = document.getElementById('pin-modal-title');
  pinModalDesc = document.getElementById('pin-modal-desc');
  attPinInput = document.getElementById('att-pin-input');
  pinModalError = document.getElementById('pin-modal-error');
  btnSubmitPin = document.getElementById('btn-submit-pin');
  btnCancelPin = document.getElementById('btn-cancel-pin');
  btnClosePinModal = document.getElementById('btn-close-pin-modal');

      // Animated OCC Logo Loading Overlay Controller
  occToastTimeout = null;

  // Elements - Mandatory / Fast OCC Setup Modal
  occSetupModal = document.getElementById('occ-setup-modal');
  quickOccInput = document.getElementById('quick-occ-input');
  quickOccPills = document.getElementById('quick-occ-pills');
  occModalError = document.getElementById('occ-modal-error');
  btnSaveOccModal = document.getElementById('btn-save-occ-modal');
  btnSkipOccModal = document.getElementById('btn-skip-occ-modal');
  btnCloseOccModal = document.getElementById('btn-close-occ-modal');

  // Diagnostics Elements
  diagPanel = document.getElementById('diag-panel');
  diagHeaderToggle = document.getElementById('diag-header-toggle');
  diagBody = document.getElementById('diag-body');
  diagLogView = document.getElementById('diag-log-view');
  btnHardSync = document.getElementById('btn-hard-sync');
  btnCopyDiagLog = document.getElementById('btn-copy-diag-log');
  btnClearDiagLog = document.getElementById('btn-clear-diag-log');
  diagBadgeSession = document.getElementById('diag-badge-session');
  diagBadgeCourses = document.getElementById('diag-badge-courses');
  diagBadgeAtt = document.getElementById('diag-badge-att');

  // Expose controller handlers onto window for cross-module invocations
  window.populateAttendanceCourseFilterOptions = popupPopulateAttendanceCourseFilterOptions;

  if (typeof document !== 'undefined') {
    document.addEventListener('input', (e) => {
      if (e.target && e.target.type === 'range') {
        updateSliderFillPct(e.target);
      }
    }, true);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAllGlassSliders);
    } else {
      setTimeout(initAllGlassSliders, 50);
    }
  }

  window.renderOccPreferencesTable = popupRenderOccPreferencesTable;
  window.debounceSaveCache = popupDebounceSaveCache;
  window.refreshDiagLogsDisplay = popupRefreshDiagLogsDisplay;

  if (diagHeaderToggle && diagBody && diagPanel) {
    diagHeaderToggle.addEventListener('click', async (e) => {
      if (e.target.closest('.diag-actions')) return;
      const isOpen = diagBody.style.display !== 'none';
      diagBody.style.display = isOpen ? 'none' : 'block';
      diagPanel.classList.toggle('open', !isOpen);
      if (!isOpen) {
        await popupRefreshDiagLogsDisplay();
      }
    });
  }

  if (btnCopyDiagLog) {
    btnCopyDiagLog.addEventListener('click', async (e) => {
      e.stopPropagation();
      const textToCopy = (diagLogView && diagLogView.textContent) ? diagLogView.textContent : diagLogs.join('\n');
      if (!textToCopy) return;
      try {
        await navigator.clipboard.writeText(textToCopy);
        const oldText = btnCopyDiagLog.textContent;
        btnCopyDiagLog.textContent = '✔ Copied!';
        setTimeout(() => { btnCopyDiagLog.textContent = oldText; }, 2000);
      } catch (err) {
        logDiag('Diag', 'Failed to copy to clipboard', err?.message);
      }
    });
  }

  if (btnClearDiagLog) {
    btnClearDiagLog.addEventListener('click', async (e) => {
      e.stopPropagation();
      diagLogs.length = 0;
      await chrome.storage.local.set({ autoAttendanceLogs: [] });
      if (diagLogView) diagLogView.textContent = 'Logs cleared. Click "Sync" or "Auto-Take Now" to trace.';
    });
  }

  if (btnHardSync) {
    btnHardSync.addEventListener('click', async (e) => {
      e.stopPropagation();
      await hardRescanAll();
    });
  }

  // Safe fallback resolver for escapeHtml from utils.js
  popupEscapeHtml = (typeof window !== 'undefined' && typeof window.escapeHtml === 'function')
    ? window.escapeHtml
    : (text => {
        if (!text) return '';
        if (typeof document !== 'undefined' && document.createElement) {
          const d = document.createElement('div');
          d.textContent = text;
          return d.innerHTML;
        }
        return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      });

  // Safe window-delegated module bridge resolvers
  popupRenderCourseTreeShells = (...args) => (typeof window !== 'undefined' && typeof window.renderCourseTreeShells === 'function') ? window.renderCourseTreeShells(...args) : null;
  popupUpdateAllCounts = (...args) => (typeof window !== 'undefined' && typeof window.updateAllCounts === 'function') ? window.updateAllCounts(...args) : null;
  popupUpdateExpandAllButtonState = (...args) => (typeof window !== 'undefined' && typeof window.updateExpandAllButtonState === 'function') ? window.updateExpandAllButtonState(...args) : null;
  popupDetectFileBadge = (...args) => (typeof window !== 'undefined' && typeof window.detectFileBadge === 'function') ? window.detectFileBadge(...args) : { label: 'FILE', bg: '#4B5563', color: '#F3F4F6', border: '#6B7280' };
  popupPopulateCourseChildren = (...args) => (typeof window !== 'undefined' && typeof window.populateCourseChildren === 'function') ? window.populateCourseChildren(...args) : null;
  popupExtractWeeklyTimetableSessions = (...args) => (typeof window !== 'undefined' && typeof window.extractWeeklyTimetableSessions === 'function') ? window.extractWeeklyTimetableSessions(...args) : [];

  // State (using outer scope variables)
  coursesData = []; // Hierarchical tree model
  allCoursesDiscovered = []; // Unfiltered courses discovered
  announcementsData = []; // Array of announcements
  assignmentsData = []; // Array of assignments
  attendancesData = []; // Array of attendance records
  courseOccs = {}; // courseId -> occ string
  defaultOcc = '';
  forceShowOccBanner = false;
  isSyncingActivities = false;
  saveCacheTimeout = null;
  activeTabSession = null;
  currentActivitiesSub = 'sub-announcements'; // 'sub-announcements' | 'sub-assignments' | 'sub-attendance'
  currentActivitiesMode = 'timeline'; // 'timeline' | 'calendar' | 'bycourse'
  currentSortOrder = 'newest'; // 'newest' | 'oldest'
  fullListGroupingMode = 'date'; // 'date' | 'course'
  currentFullTabMode = (() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const viewParam = duNormalizeFullTabMode(urlParams.get('view'));
      const validModes = ['calendar', 'due', 'updates', 'timetable', 'materials', 'preferences'];
      if (viewParam && validModes.includes(viewParam)) return viewParam;
      const s = duNormalizeFullTabMode(localStorage.getItem('spectrum_last_fulltab_mode'));
      if (validModes.includes(s)) return s;
    } catch (e) {}
    return 'calendar';
  })(); // 'due' | 'calendar' | 'updates' | 'materials' | 'preferences' | 'timetable'
  timelineHeaderRaf = null;
  selectedCourseFilterId = null;
  selectedCourseFilterCode = null;
  popupSidebarMode = 'calendar';
  miniCalYear = new Date().getFullYear();
  miniCalMonth = new Date().getMonth();
  miniCalSelectedDateKey = '';
  miniCalIndicatorMode = 'dots';
  isCalendarExpanded = false;
  activeDateFilter = null;
  activeDateFilterObj = null;
  spineFocalRatio = 0.50;
  currentAssignFilter = 'all'; // 'all' | 'pending' | 'due-soon' | 'submitted' | 'overdue'
  currentExtFilter = 'ALL'; // 'ALL' | 'PDF' | 'PPTX' | 'ZIP' | 'DOCX' | 'IPYNB'
  currentAttCourseFilter = 'all'; // 'all' | courseId
  currentAttDateFilter = 'all'; // 'all' | 'today' | 'custom'
  currentAttCustomDate = ''; // 'YYYY-MM-DD'
  currentAttStatusFilter = 'all'; // 'all' | 'active-now' | 'upcoming' | 'present'
  currentInspectedFile = null;
  currentInspectedSlidePage = 1;
  hiddenAttendanceIds = []; // Array of dismissed/duplicate attendance activity IDs
  hiddenAttendanceDetails = {}; // id -> { courseCode, title, dateHidden }
  hiddenAssignmentIds = []; // Array of dismissed/deleted assignment IDs
  hiddenAssignmentDetails = {}; // id -> { id, courseCode, courseName, title, dueDateStr, dateHidden }
  activePinSession = null;

  // Centralized Minimalist SVG Icons (Razor-sharp, vector stroke, semantic colors)
  MINI_ICONS = {
    notice: `<svg class="icon-svg icon-notice" viewBox="0 0 24 24"><path d="M3 11l16-5v12L3 13v-2z"/><path d="M10 15v5"/></svg>`,
    assignment: `<svg class="icon-svg icon-assignment" viewBox="0 0 24 24"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="m9 14 2 2 4-4"/></svg>`,
    test: `<svg class="icon-svg icon-test" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h12a1.5 1.5 0 0 1 1.5 1.5v15a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5V4.5A1.5 1.5 0 0 1 4 3z"/><rect x="2" y="5" width="12.5" height="5" rx="1.2" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.4"/><text x="3" y="8.8" font-size="3.6" font-weight="900" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" fill="currentColor" stroke="none" letter-spacing="-0.2">EXAM</text><line x1="5" y1="13.5" x2="11.5" y2="13.5" stroke-width="1.6"/><line x1="5" y1="16.5" x2="11.5" y2="16.5" stroke-width="1.6"/><line x1="5" y1="19.5" x2="9.5" y2="19.5" stroke-width="1.6"/><path d="M14.5 18l5.5-9.5 2 1-5.5 9.5-2.5.5.5-1.5z" stroke-width="1.4" fill="currentColor" fill-opacity="0.18"/><path d="M20 8.5l1.5-1.5 1 1-1.5 1.5" stroke-width="1.4"/></svg>`,
    attendance: `<svg class="icon-svg icon-attendance" viewBox="0 0 24 24" fill="currentColor" stroke="none" xmlns="http://www.w3.org/2000/svg"><circle cx="10.5" cy="6.7" r="4.7"/><path d="M 3.38 14.28 C 3.0 14.8 2.9 15.5 3.0 16.9 C 3.2 18.2 4.0 19.0 5.7 19.9 C 7.3 20.6 9.4 21.0 11.2 21.0 C 10.5 20.1 9.8 18.8 9.6 17.5 C 9.5 15.8 10.1 14.5 10.5 13.5 L 4.8 13.5 C 4.0 13.5 3.6 13.8 3.38 14.28 Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M 15.8 11.5 A 5.3 5.3 0 0 1 15.8 22.1 A 5.3 5.3 0 0 1 15.8 11.5 Z M 19.19 14.84 L 19.14 15.04 L 18.73 15.50 L 15.04 19.14 L 14.74 19.19 L 14.53 19.08 L 12.43 16.94 L 12.49 16.48 L 12.74 16.27 L 13.10 16.27 L 14.79 17.91 L 14.89 17.91 L 18.27 14.48 L 18.57 14.33 L 18.88 14.38 L 19.08 14.58 Z"/></svg>`,
    lecture: `<svg class="icon-svg icon-attendance" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="13" rx="2"/><path d="M8 21h8"/><path d="M12 16v5"/><path d="m9 8 3-2 3 2"/></svg>`,
    tutorial: `<svg class="icon-svg icon-attendance" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
    lab: `<svg class="icon-svg icon-attendance" viewBox="0 0 24 24"><path d="M10 2v7.5a2 2 0 0 1-.2.9L5 20.5A1 1 0 0 0 6 22h12a1 1 0 0 0 1-1.5l-4.8-10.1a2 2 0 0 1-.2-.9V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/></svg>`,
    class: `<svg class="icon-svg icon-attendance" viewBox="0 0 24 24" fill="currentColor" stroke="none" xmlns="http://www.w3.org/2000/svg"><circle cx="10.5" cy="6.7" r="4.7"/><path d="M 3.38 14.28 C 3.0 14.8 2.9 15.5 3.0 16.9 C 3.2 18.2 4.0 19.0 5.7 19.9 C 7.3 20.6 9.4 21.0 11.2 21.0 C 10.5 20.1 9.8 18.8 9.6 17.5 C 9.5 15.8 10.1 14.5 10.5 13.5 L 4.8 13.5 C 4.0 13.5 3.6 13.8 3.38 14.28 Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M 15.8 11.5 A 5.3 5.3 0 0 1 15.8 22.1 A 5.3 5.3 0 0 1 15.8 11.5 Z M 19.19 14.84 L 19.14 15.04 L 18.73 15.50 L 15.04 19.14 L 14.74 19.19 L 14.53 19.08 L 12.43 16.94 L 12.49 16.48 L 12.74 16.27 L 13.10 16.27 L 14.79 17.91 L 14.89 17.91 L 18.27 14.48 L 18.57 14.33 L 18.88 14.38 L 19.08 14.58 Z"/></svg>`,
    user: `<svg class="icon-svg" viewBox="0 0 24 24" style="width:12px;height:12px;"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`
  };

  // Date Filter State (Capped at 1 Month Max Span)
  MAX_SPAN_DAYS = 31;
  currentDatePreset = 'past-30';
  dateRangeStart = '';
  dateRangeEnd = '';
  courseScope = 'active'; // 'active' | 'all'

  // Calendar State
  calCurrentYear = (new Date()).getFullYear();
  calCurrentMonth = (new Date()).getMonth();
  calSelectedDateKey = formatDateKey(new Date());

  isFullTab = checkIsFullTab();
  document.body.classList.toggle('is-full-tab', isFullTab);
  document.documentElement.classList.toggle('is-full-tab', isFullTab);
  if (isFullTab) window.scrollTo(0, 0);

  // Pinned Mode detection (Side Panel, In-Page Drawer, or Detached Window)
  isSidePanel = window.location.search.includes('mode=sidepanel');
  isDrawer = window.location.search.includes('mode=drawer');
  isDetached = window.location.search.includes('mode=detached');
  isFloating = window.location.search.includes('mode=floating');
  isPinned = isSidePanel || isDrawer || isDetached || isFloating;

  if (isPinned) {
    document.body.classList.add('is-pinned-mode');
    document.documentElement.classList.add('is-pinned-mode');
    if (isSidePanel) document.body.classList.add('is-sidepanel');
    if (isDrawer) document.body.classList.add('is-drawer');
    if (isDetached) document.body.classList.add('is-detached-window');
    if (isFloating) document.body.classList.add('is-floating-mode');

    const pinLabel = document.getElementById('btn-detach-popup-label');
    if (pinLabel) pinLabel.textContent = 'Pinned';
    const pinBtn = document.getElementById('btn-detach-popup');
    if (pinBtn) {
      pinBtn.title = '📌 Pinned Mode Active (Will not disappear when clicking outside)';
      pinBtn.classList.add('active');
    }

    // Persist window size and position changes if detached
    if (isDetached) {
      let resizeTimer = null;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (window.outerWidth && window.outerHeight) {
            chrome.storage.local.set({
              detachedWindowBounds: {
                width: window.outerWidth,
                height: window.outerHeight,
                left: window.screenX,
                top: window.screenY
              }
            }).catch(() => {});
          }
        }, 300);
      });
    }
  }

  window.addEventListener('resize', () => {
    const full = checkIsFullTab();
    const currentlyFull = document.body.classList.contains('is-full-tab');
    if (currentlyFull !== full) {
      document.body.classList.toggle('is-full-tab', full);
      document.documentElement.classList.toggle('is-full-tab', full);
      if (full) window.scrollTo(0, 0);
      updateFullTabHeader();
      ensureTabsInCorrectSurface();

    }
  });
  updateFullTabHeader();
  ensureTabsInCorrectSurface();
  bindLanguageSwitchers();

  // Document-level delegation for responsive language switching across all surfaces
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.rail-lang-btn, .popup-lang-btn, .lang-btn');
    if (btn && btn.dataset && btn.dataset.lang) {
      e.preventDefault();
      const lang = btn.dataset.lang;
      if (lang && lang !== currentLang) {
        setAppLanguage(lang, true);
      }
    }
  });

  // Load Saved Language Preference
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['appLanguage'], (res) => {
      const savedLang = res && res.appLanguage;
      if (savedLang && ['en', 'bm', 'zh'].includes(savedLang)) {
        setAppLanguage(savedLang, false);
      } else {
        setAppLanguage('en', false);
      }
    });
  } else {
    setAppLanguage('en', false);
  }

  initThemeControls();

  btnDetachPopup = document.getElementById('btn-detach-popup');
  if (btnDetachPopup) {
    btnDetachPopup.addEventListener('click', async (e) => {
      e.preventDefault();

      if (window.location.search.includes('mode=floating')) {
        window.parent.postMessage({ type: 'TOGGLE_SPECTRUM_PIN' }, '*');
        return;
      }

      const activeMainTab = document.querySelector('.primary-tab-btn.active')?.dataset.tab || 'tab-activities';
      const activeSubTab = document.querySelector('.sub-tab-btn.active')?.dataset.sub || '';

      // Saladict-Style Floating Pin Panel Engine (Directly on active web tab)
      try {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!activeTab || !activeTab.id) return;

        // Check for internal Chrome pages (chrome://, edge://, devtools://, about:)
        const isRestrictedUrl = !activeTab.url || /^(chrome|edge|devtools|about|chrome-extension):/i.test(activeTab.url);
        if (isRestrictedUrl) {
          alert('Pin mode: Please open any regular webpage (e.g. SPeCTRUM, Google, etc.) to use the floating pinned panel.');
          return;
        }

        chrome.tabs.sendMessage(activeTab.id, {
          type: 'OPEN_FLOATING_PANEL',
          pinned: true,
          tab: activeMainTab,
          sub: activeSubTab
        }, async (res) => {
          if (chrome.runtime.lastError || !res || !res.success) {
            // Tab was opened prior to extension reload; inject dynamically
            try {
              if (chrome.scripting) {
                await chrome.scripting.insertCSS({
                  target: { tabId: activeTab.id },
                  files: ['frontend/content/content.css']
                });
                await chrome.scripting.executeScript({
                  target: { tabId: activeTab.id },
                  files: ['frontend/content/content.js']
                });
                setTimeout(() => {
                  chrome.tabs.sendMessage(activeTab.id, {
                    type: 'OPEN_FLOATING_PANEL',
                    pinned: true,
                    tab: activeMainTab,
                    sub: activeSubTab
                  });
                  window.close();
                }, 80);
                return;
              }
            } catch (injectErr) {
              console.warn('[SPeCTRUM Pro] Dynamic content script injection error:', injectErr);
            }
          } else {
            window.close();
          }
        });
      } catch (err) {
        console.error('[SPeCTRUM Pro] Pin launch error:', err);
      }
    });
  }

  if (btnOpenTab) {
    btnOpenTab.addEventListener('click', (e) => {
      e.preventDefault();
      const activeTabBtn = document.querySelector('.primary-tab-btn.active');
      const activeTabId = activeTabBtn?.dataset?.tab || 'tab-activities';
      let viewParam = currentFullTabMode || 'calendar';
      if (activeTabId === 'tab-timetable') viewParam = 'timetable';
      else if (activeTabId === 'tab-materials') viewParam = 'materials';
      else if (activeTabId === 'tab-filters') viewParam = 'preferences';

      const fullUrl = `popup/popup.html?mode=full&view=${encodeURIComponent(viewParam)}`;
      if (chrome.tabs && chrome.tabs.create) {
        chrome.tabs.create({ url: chrome.runtime.getURL(fullUrl) });
      } else {
        window.open(location.pathname + `?mode=full&view=${encodeURIComponent(viewParam)}`, '_blank');
      }
    });
  }

  btnClosePopup = document.getElementById('btn-close-popup');
  if (btnClosePopup) {
    btnClosePopup.addEventListener('click', () => {
      if (window.location.search.includes('mode=floating')) {
        window.parent.postMessage({ type: 'CLOSE_SPECTRUM_FLOATING' }, '*');
      } else {
        window.close();
      }
    });
  }

  // Full-Tab Header Actions (Sync & Diagnostics)
  btnFulltabSync = document.getElementById('btn-fulltab-sync');
  btnFulltabDiag = document.getElementById('btn-fulltab-diag');
  btnCloseDiagPanel = document.getElementById('btn-close-diag-panel');
  if (btnFulltabSync) {
    btnFulltabSync.addEventListener('click', () => {
      const isSyncing = isSyncingActivities || (typeof isScanningMaterials !== 'undefined' && isScanningMaterials) || (typeof window !== 'undefined' && window.isScanningMaterials);
      const isDismissed = isSyncOverlayDismissed || (typeof window !== 'undefined' && window.isSyncOverlayDismissed);
      if (isSyncing && isDismissed) {
        isSyncOverlayDismissed = false;
        if (typeof window !== 'undefined') window.isSyncOverlayDismissed = false;
        const overlay = document.getElementById('sync-cinematic-overlay');
        if (overlay) {
          overlay.style.display = 'flex';
          void overlay.offsetWidth;
          overlay.classList.add('active');
          overlay.style.opacity = '1';
        }
        return;
      }
      if (isScanningMaterials) {
        const label = btnFulltabSync.querySelector('span');
        if (label) {
          const orig = label.textContent;
          label.textContent = 'Wait (Scanning)...';
          setTimeout(() => { if (label) label.textContent = orig; }, 2000);
        }
        return;
      }
      refreshActivities(false);
    });
  }
  if (btnFulltabDiag && diagPanel) {
    btnFulltabDiag.addEventListener('click', async () => {
      const isVisible = diagPanel.style.display !== 'none';
      diagPanel.style.display = isVisible ? 'none' : 'block';
      if (!isVisible) {
        if (diagBody) diagBody.style.display = 'block';
        await popupRefreshDiagLogsDisplay();
      }
    });
  }
  if (btnCloseDiagPanel && diagPanel) {
    btnCloseDiagPanel.addEventListener('click', () => {
      diagPanel.style.display = 'none';
    });
  }

  // Left Rail Checklist Toggles (Assignment, Test, Attendance, Notice)
  railToggleAssign = document.getElementById('rail-toggle-assign');
  railToggleTest = document.getElementById('rail-toggle-test');
  railToggleAtt = document.getElementById('rail-toggle-att');
  railToggleNotice = document.getElementById('rail-toggle-notice');
  bindRailToggle(railToggleAssign, chkCalTasks, chkTlTasks);
  bindRailToggle(railToggleTest, null, null);
  bindRailToggle(railToggleAtt, chkCalAtt, chkTlAtt);
  bindRailToggle(railToggleNotice, chkCalAnn, chkTlAnn);

  // Left Rail View Switcher (Due, Updates, Calendar, Timetable)
  railModeDue = document.getElementById('rail-mode-due');
  railModeCalendar = document.getElementById('rail-mode-calendar');
  railModeUpdates = document.getElementById('rail-mode-updates');
  railModeTimetable = document.getElementById('rail-mode-timetable');
  railBtnPref = document.getElementById('rail-btn-pref');
  railBtnMat = document.getElementById('rail-btn-mat');

  prefSetUnsaved(false);

  if (railModeDue) railModeDue.addEventListener('click', () => setFullTabMode('due'));
  if (railModeCalendar) railModeCalendar.addEventListener('click', () => setFullTabMode('calendar'));
  if (railModeUpdates) railModeUpdates.addEventListener('click', () => setFullTabMode('updates'));
  if (railModeTimetable) railModeTimetable.addEventListener('click', () => setFullTabMode('timetable'));

  // Left Rail Top Utilities (Preferences & Materials)
  if (railBtnPref) railBtnPref.addEventListener('click', () => setFullTabMode('preferences'));
  if (railBtnMat) railBtnMat.addEventListener('click', () => setFullTabMode('materials'));

  // Initialize Full Tab Mode on load
  if (isFullTab) {
    const urlParams = new URLSearchParams(window.location.search);
    const validModes = ['calendar', 'due', 'updates', 'timetable', 'materials', 'preferences'];
    let savedMode = null;
    try {
      savedMode = duNormalizeFullTabMode(localStorage.getItem('spectrum_last_fulltab_mode'));
    } catch (e) {}

    const viewParam = duNormalizeFullTabMode(urlParams.get('view'));
    let initialMode = 'calendar';
    if (viewParam && validModes.includes(viewParam)) {
      initialMode = viewParam;
    } else if (savedMode && validModes.includes(savedMode)) {
      initialMode = savedMode;
    } else if (validModes.includes(currentFullTabMode)) {
      initialMode = currentFullTabMode;
    }
    // ?item= is read once, then dropped so that a reload doesn't reopen it. It is only compared with known ids.
    const itemParam = urlParams.get('item');
    if (itemParam !== null) {
      if (initialMode === 'due') duPendingItemId = itemParam;
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('item');
        window.history.replaceState(window.history.state, '', url.search);
      } catch (e) {}
    }
    setFullTabMode(initialMode);
  }

  // Calendar Sidebar Close Button
  btnCloseCalSidebar = document.getElementById('btn-close-cal-sidebar');
  if (btnCloseCalSidebar) {
    btnCloseCalSidebar.addEventListener('click', () => {
      const sidebar = document.getElementById('cal-detail-sidebar');
      const calSection = document.getElementById('calendar-section');
      if (sidebar) sidebar.style.display = 'none';
      if (calSection) calSection.classList.remove('has-sidebar');
      if (calGrid) {
        calGrid.querySelectorAll('.cal-grid-cell').forEach(c => c.classList.remove('is-selected'));
      }
    });
  }

  // ========================================================
  // SIDEBAR RAIL: MINI-CALENDAR STATE & CONTROLLER
  // ========================================================
  miniCalYear = new Date().getFullYear();
  miniCalMonth = new Date().getMonth(); // 0-indexed
  miniCalSelectedDateKey = '';       // e.g. "2026-10-21"
  miniCalIndicatorMode = 'dots';     // 'dots' | 'count'
  isCalendarExpanded = false;        // collapsed vs expanded
  activeDateFilter = null;           // null = show all, string = YYYY-MM-DD filter


  // ── True Zero-Redundancy Course Controller & Monograms ──
  popupSidebarMode = 'calendar'; // 'calendar' | 'courses'
  selectedCourseFilterId = null;
  selectedCourseFilterCode = null;

  // Document-level delegation for assignment/attendance deletion and restoration
  document.addEventListener('click', async (e) => {
    const btnOpenDue = e.target.closest('[data-open-due-item]');
    if (btnOpenDue) {
      e.preventDefault();
      e.stopPropagation();
      openDueItem(btnOpenDue.dataset.openDueItem);
      return;
    }

    const btnTestDetails = e.target.closest('.btn-test-details');
    if (btnTestDetails) {
      e.preventDefault();
      e.stopPropagation();
      const testId = btnTestDetails.dataset.testId || btnTestDetails.closest('[data-assign-id]')?.dataset.assignId;
      const item = findTestOrAssignmentById(testId, btnTestDetails.closest('.spectrum-card'));
      if (item) {
        openTestDetailsModal(item);
      }
      return;
    }

    const btnDelAtt = e.target.closest('.btn-delete-attendance, .btn-remove-att-duplicate');
    if (btnDelAtt) {
      e.preventDefault();
      e.stopPropagation();
      const attId = btnDelAtt.dataset.attId;
      if (attId) {
        const card = btnDelAtt.closest('.attendance-card') || btnDelAtt.closest('.spectrum-card') || btnDelAtt.closest('.att-subitem-card');
        if (card) {
          card.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
          card.style.opacity = '0';
          card.style.transform = 'scale(0.96)';
          card.style.pointerEvents = 'none';
        }
        await removeAttendanceDuplicate(attId);
      }
      return;
    }

    const btnDel = e.target.closest('.btn-delete-assignment');
    if (btnDel) {
      e.preventDefault();
      e.stopPropagation();
      const assignId = btnDel.dataset.assignId;
      if (assignId) {
        await popupDeleteAssignmentActivity(assignId);
      }
      return;
    }

    const btnRestorePill = e.target.closest('#btn-restore-assignments-pill');
    if (btnRestorePill) {
      e.preventDefault();
      e.stopPropagation();
      const confirmMsg = (currentLang === 'zh')
        ? '是否恢复所有已排除/隐藏的作业？'
        : 'Restore all excluded / hidden assignments back to your tasks feed?';
      if (confirm(confirmMsg)) {
        await popupRestoreAllAssignmentActivities();
      }
      return;
    }
  });

  // ========================================================================
  // TIMELINE SPINE ACTIVE DOT FOCAL CONTROLLER
  // - Lights up date dots when cards cross the focal line
  // - Defaults to 50% (middle of the screen/container)
  // - User-tunable via toolbar slider, preferences slider, and presets
  // ========================================================================
  spineFocalRatio = 0.50; // Default: 50% (middle of screen)

  try {
    const savedFocal = localStorage.getItem('spectrum_spine_focal_ratio');
    if (savedFocal !== null) {
      const parsed = parseFloat(savedFocal);
      if (!isNaN(parsed) && parsed >= 0.15 && parsed <= 0.85) {
        spineFocalRatio = parsed;
      }
    }
  } catch (e) {}

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['spineFocalRatio'], (res) => {
      if (res && res.spineFocalRatio !== undefined) {
        const parsed = parseFloat(res.spineFocalRatio);
        if (!isNaN(parsed) && parsed >= 0.15 && parsed <= 0.85) {
          spineFocalRatio = parsed;
          syncSpineFocalUI();
          updateActiveSpineNode();
        }
      }
    });
  }

  guidelineTimeout = null;

  // Popup Radio Pills (Notice | Tutorial | Attendance)
  popupRadioPills = document.querySelectorAll('.radio-pill-btn');
  popupRadioPills.forEach(pill => {
    pill.addEventListener('click', () => {
      popupRadioPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      const sub = pill.dataset.sub;
      switchActivitiesSubTab(sub);
      initStickyDateObserver();
    });
  });

  // Popup Grouping Toggle
  btnGroupDate = document.getElementById('btn-group-date');
  btnGroupCourse = document.getElementById('btn-group-course');
  if (btnGroupDate) btnGroupDate.addEventListener('click', () => setGroupingMode('timeline'));
  if (btnGroupCourse) btnGroupCourse.addEventListener('click', () => setGroupingMode('bycourse'));

  // Full-Tab List Mode Grouping Toggle
  btnFulllistGroupDate = document.getElementById('btn-fulllist-group-date');
  btnFulllistGroupCourse = document.getElementById('btn-fulllist-group-course');
  if (btnFulllistGroupDate) btnFulllistGroupDate.addEventListener('click', () => setGroupingMode('timeline'));
  if (btnFulllistGroupCourse) btnFulllistGroupCourse.addEventListener('click', () => setGroupingMode('bycourse'));

  // Sorting Toggles (Newest vs Oldest in both Popup & FullTab)
  btnSortNewest = document.getElementById('btn-sort-newest');
  btnSortOldest = document.getElementById('btn-sort-oldest');
  if (btnSortNewest) btnSortNewest.addEventListener('click', () => setSortOrder('newest'));
  if (btnSortOldest) btnSortOldest.addEventListener('click', () => setSortOrder('oldest'));

  btnFulllistSortNewest = document.getElementById('btn-fulllist-sort-newest');
  btnFulllistSortOldest = document.getElementById('btn-fulllist-sort-oldest');
  if (btnFulllistSortNewest) btnFulllistSortNewest.addEventListener('click', () => setSortOrder('newest'));
  if (btnFulllistSortOldest) btnFulllistSortOldest.addEventListener('click', () => setSortOrder('oldest'));

  // Check URL params for direct sub-tab navigation
  urlParams = new URLSearchParams(window.location.search);
  requestedTab = urlParams.get('tab') || 'tab-activities';
  requestedSub = urlParams.get('sub');

  // 2. Tab Switching (Tab 1: Activities, Tab 2: Course Materials, etc.)
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
    });
  });

  // Delegated Primary Tab Click Listener (Ensures all surface tab buttons work)
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-btn, .primary-tab-btn');
    if (btn && btn.dataset.tab) {
      e.preventDefault();
      switchTab(btn.dataset.tab);
    }
  });

  subTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      switchActivitiesSubTab(btn.dataset.sub);
    });
  });

  // Direct Click on KPI Cards to navigate instantly to sub-tab & filters
  kpiAnnCard = document.getElementById('kpi-announcements-card');
  kpiPendingCard = document.getElementById('kpi-pending-card');
  kpiOverdueCard = document.getElementById('kpi-overdue-card');
  kpiActiveAttCard = document.getElementById('kpi-active-att-card');

  if (kpiAnnCard) {
    kpiAnnCard.addEventListener('click', () => switchActivitiesSubTab('sub-announcements'));
  }
  if (kpiPendingCard) {
    kpiPendingCard.addEventListener('click', () => {
      switchActivitiesSubTab('sub-assignments');
      filterPills.forEach(p => p.classList.toggle('active', p.dataset.filter === 'pending'));
      currentAssignFilter = 'pending';
      popupRenderAssignmentsList();
    });
  }
  if (kpiOverdueCard) {
    kpiOverdueCard.addEventListener('click', () => {
      switchActivitiesSubTab('sub-assignments');
      filterPills.forEach(p => p.classList.toggle('active', p.dataset.filter === 'overdue'));
      currentAssignFilter = 'overdue';
      popupRenderAssignmentsList();
    });
  }
  if (kpiActiveAttCard) {
    kpiActiveAttCard.addEventListener('click', () => {
      switchActivitiesSubTab('sub-attendance');
      popupRenderAttendanceList();
    });
  }

  if (btnModeTimeline) btnModeTimeline.addEventListener('click', () => switchActivitiesMode('timeline'));
  if (btnModeCalendar) btnModeCalendar.addEventListener('click', () => switchActivitiesMode('calendar'));
  if (btnModeByCourse) btnModeByCourse.addEventListener('click', () => switchActivitiesMode('bycourse'));

  // Calendar Navigation Controls (Active in Top Header for both Calendar and Timeline)
  if (btnCalPrev) {
    btnCalPrev.addEventListener('click', () => {
      if (document.body.classList.contains('is-full-tab')) {
        if (currentFullTabMode === 'materials' || currentFullTabMode === 'preferences' || currentFullTabMode === 'timetable' || currentFullTabMode === 'list' || currentFullTabMode === 'due' || currentFullTabMode === 'updates') return;
        if (currentFullTabMode === 'timeline') {
          navigateTimelineMonth(-1);
          return;
        }
      }
      calCurrentMonth--;
      if (calCurrentMonth < 0) {
        calCurrentMonth = 11;
        calCurrentYear--;
      }
      renderCalendarView(calCurrentYear, calCurrentMonth);
    });
  }

  if (btnCalNext) {
    btnCalNext.addEventListener('click', () => {
      if (document.body.classList.contains('is-full-tab')) {
        if (currentFullTabMode === 'materials' || currentFullTabMode === 'preferences' || currentFullTabMode === 'timetable' || currentFullTabMode === 'list' || currentFullTabMode === 'due' || currentFullTabMode === 'updates') return;
        if (currentFullTabMode === 'timeline') {
          navigateTimelineMonth(1);
          return;
        }
      }
      calCurrentMonth++;
      if (calCurrentMonth > 11) {
        calCurrentMonth = 0;
        calCurrentYear++;
      }
      renderCalendarView(calCurrentYear, calCurrentMonth);
    });
  }

  if (btnCalToday) {
    btnCalToday.addEventListener('click', () => {
      if (document.body.classList.contains('is-full-tab')) {
        if (currentFullTabMode === 'materials' || currentFullTabMode === 'preferences' || currentFullTabMode === 'due' || currentFullTabMode === 'updates') return;
        if (currentFullTabMode === 'timeline') {
          scrollToToday(false);
          return;
        }
      }
      const now = new Date();
      calCurrentYear = now.getFullYear();
      calCurrentMonth = now.getMonth();
      calSelectedDateKey = formatDateKey(now);
      renderCalendarView(calCurrentYear, calCurrentMonth);
    });
  }

  if (chkCalTasks) chkCalTasks.addEventListener('change', () => syncCheckboxesAndRender(chkCalTasks.checked, undefined, undefined));
  if (chkTlTasks) chkTlTasks.addEventListener('change', () => syncCheckboxesAndRender(chkTlTasks.checked, undefined, undefined));

  if (chkCalAtt) chkCalAtt.addEventListener('change', () => syncCheckboxesAndRender(undefined, chkCalAtt.checked, undefined));
  if (chkTlAtt) chkTlAtt.addEventListener('change', () => syncCheckboxesAndRender(undefined, chkTlAtt.checked, undefined));

  if (chkCalAnn) chkCalAnn.addEventListener('change', () => syncCheckboxesAndRender(undefined, undefined, chkCalAnn.checked));
  if (chkTlAnn) chkTlAnn.addEventListener('change', () => syncCheckboxesAndRender(undefined, undefined, chkTlAnn.checked));

  if (btnCloseAgenda && calDayAgenda) {
    btnCloseAgenda.addEventListener('click', () => {
      calDayAgenda.style.display = 'none';
      if (calGrid) {
        calGrid.querySelectorAll('.cal-day-cell').forEach(c => c.classList.remove('is-selected'));
      }
    });
  }

  datePresetBtns.forEach(btn => {
    btn.addEventListener('click', () => applyDatePreset(btn.dataset.preset));
  });

  if (dateRangeStartInput) {
    dateRangeStartInput.addEventListener('change', () => enforceMaxSpan('start'));
  }

  if (dateRangeEndInput) {
    dateRangeEndInput.addEventListener('change', () => enforceMaxSpan('end'));
  }

  if (dateAnchorInput) {
    dateAnchorInput.addEventListener('change', () => {
      const chosenVal = dateAnchorInput.value;
      if (!chosenVal) return;
      const chosenDate = new Date(chosenVal + 'T00:00:00');
      if (isNaN(chosenDate.getTime())) return;

      // 1 month window (30 days) from chosen date
      const end = new Date(chosenDate.getTime() + 30 * 24 * 3600 * 1000);
      dateRangeStart = formatDateKey(chosenDate);
      dateRangeEnd = formatDateKey(end);

      if (dateRangeStartInput) dateRangeStartInput.value = dateRangeStart;
      if (dateRangeEndInput) dateRangeEndInput.value = dateRangeEnd;

      currentDatePreset = 'custom';
      document.querySelectorAll('.preset-pill').forEach(pill => {
        pill.classList.toggle('active', pill.dataset.preset === 'custom');
      });

      calCurrentYear = chosenDate.getFullYear();
      calCurrentMonth = chosenDate.getMonth();
      calSelectedDateKey = chosenVal;

      onDateFilterChanged();
    });
  }

  if (courseScopeSelect) {
    courseScopeSelect.addEventListener('change', () => {
      courseScope = courseScopeSelect.value;
      if (allCoursesDiscovered && allCoursesDiscovered.length > 0) {
        const filtered = filterCoursesByScope(allCoursesDiscovered, courseScope);
        coursesData = filtered.map(c => createCourseTreeShell(c));
        popupRenderCourseTreeShells();
        popupRenderOccPreferencesTable();
      }
      refreshActivities();
    });
  }
}
