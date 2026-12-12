// ==========================================================================
// SPeCTRUM Pro Course Materials & Downloader Module
// - Tree structure builder, section expander, batch zip packager
// - Fast Moodle folder recursive extractor, office/pdf previewer & inspector
// ==========================================================================

// Load-time statements of the former IIFE. Its functions are in frontend/materials/materials-tree.js, backend/materials/moodle-files.js,
// frontend/materials/materials-preview.js, frontend/materials/materials-download-and-filters.js, backend/materials/file-utils.js; 
// its variables are declared in frontend/core/materials-globals.js.
'use strict';

  // Safe resolution of shared utilities from window / utils.js
  materialsT = (section, key, params = {}) => {
    if (typeof window !== 'undefined' && typeof window.t === 'function') {
      return window.t(section, key, params);
    }
    return key;
  };
  materialsCleanHtmlForParser = (typeof window !== 'undefined' && window.cleanHtmlForParser) ? window.cleanHtmlForParser : ((h) => h);
  materialsLogDiag = (typeof window !== 'undefined' && window.logDiag) ? window.logDiag : ((cat, msg) => console.log(`[${cat}] ${msg}`));
  materialsFormatDateKey = (typeof window !== 'undefined' && window.formatDateKey) ? window.formatDateKey : ((d) => '');
  materialsCleanSectionTitle = (typeof window !== 'undefined' && window.cleanSectionTitle) ? window.cleanSectionTitle : ((t) => t);
  materialsCleanDisplayCourseName = (typeof window !== 'undefined' && window.cleanDisplayCourseName) ? window.cleanDisplayCourseName : ((n) => n);
  materialsGetCourseCategoryTag = (typeof window !== 'undefined' && window.getCourseCategoryTag) ? window.getCourseCategoryTag : ((code, title) => 'CORE');
  materialsGenerateCourseAcronym = (typeof window !== 'undefined' && window.generateCourseAcronym) ? window.generateCourseAcronym : ((name, code) => {
    if (!name && !code) return 'CO';
    let clean = (name || '').replace(/^[A-Z]{2,4}\d{4}(?:\/[A-Z]{2,4}\d{4})?\s*[-–:]*\s*/i, '').trim();
    if (!clean) clean = code || '';
    const cleanLower = clean.toLowerCase();
    if (cleanLower.includes('database')) return 'DB';
    if (cleanLower.includes('systems analysis') || cleanLower.includes('sad')) return 'SAD';
    if (cleanLower.includes('mobile')) return 'MAD';
    if (cleanLower.includes('machine learning')) return 'ML';
    if (cleanLower.includes('project management') || cleanLower.includes('project mgmt')) return 'PM';
    if (cleanLower.includes('thinking skills') || cleanLower.includes('thinking and communication') || cleanLower.includes('thinking')) return 'TS';
    if (cleanLower.includes('software engineering')) return 'SE';
    if (cleanLower.includes('web application') || cleanLower.includes('web dev')) return 'WAD';
    if (cleanLower.includes('data structure')) return 'DS';
    if (cleanLower.includes('artificial intelligence') || cleanLower.includes('ai')) return 'AI';
    if (cleanLower.includes('operating system')) return 'OS';
    if (cleanLower.includes('computer network') || cleanLower.includes('networking')) return 'CN';
    if (cleanLower.includes('computer architecture')) return 'CA';
    if (cleanLower.includes('information security') || cleanLower.includes('cyber')) return 'IS';
    if (cleanLower.includes('probability') && cleanLower.includes('statistic')) return 'PS';
    if (cleanLower.includes('programming') || cleanLower.includes('problem solving')) return 'PS';

    const stopWords = new Set(['and', 'or', 'the', 'of', 'to', 'in', 'for', 'with', 'dan', 'pada', 'untuk', '&', '-']);
    const words = clean.split(/[\s\-_/]+/).filter(w => w.length > 0 && !stopWords.has(w.toLowerCase()));

    if (words.length >= 2) {
      return words.slice(0, 3).map(w => w[0].toUpperCase()).join('');
    } else if (words.length === 1) {
      const w = words[0];
      if (w.length >= 2) return w.slice(0, 2).toUpperCase();
      return w.toUpperCase();
    }
    return (code || 'CO').slice(0, 2).toUpperCase();
  });
  materialsGenerateUniqueFileId = (typeof window !== 'undefined' && window.generateUniqueFileId) ? window.generateUniqueFileId : ((c, s, i, u, t) => `f_${c}_${i}`);
  materialsFindSpectrumTab = (typeof window !== 'undefined' && window.findSpectrumTab) ? window.findSpectrumTab : (async () => null);
  materialsFetchCourseMaterialsDirectly = (typeof window !== 'undefined' && window.fetchCourseMaterialsDirectly) ? window.fetchCourseMaterialsDirectly : (async () => null);
  materialsFetchEnrolledCoursesDirectly = (typeof window !== 'undefined' && window.fetchEnrolledCoursesDirectly) ? window.fetchEnrolledCoursesDirectly : (async () => null);
  materialsFetchWithTimeout = (typeof window !== 'undefined' && window.fetchWithTimeout) ? window.fetchWithTimeout : (typeof fetch !== 'undefined' ? fetch : null);

  materialsCurrentExtFilter = 'ALL';
  materialsCurrentInspectedFile = null;

  materialsDefaultSettings = {
    extensions: ['.pdf', '.pptx', '.zip', '.docx', '.xlsx', '.doc', '.ppt', '.txt'],
    materialsOnly: true,
    excludeSystem: true
  };
  materialsIsScanningMaterials = false;
  materialsIsSyncingActivities = false;
  materialsCoursesData = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData : [];
  materialsAllCoursesDiscovered = (typeof window !== 'undefined' && Array.isArray(window.allCoursesDiscovered)) ? window.allCoursesDiscovered : [];

  // DOM Elements cache for Materials Tab
  materialsFilterSearchInput = null;
  materialsBtnClearSearch = null;
  materialsCourseTreeEl = null;
  materialsCourseLoadingEl = null;
  materialsCourseLoadingText = null;
  materialsNotOnSpectrumEl = null;
  materialsSelectAllChk = null;
  materialsSelectedCountEl = null;
  materialsBtnToggleExpandAll = null;
  btnSelectAll = null;
  materialsExpandAllLabel = null;
  materialsBtnRescan = null;
  materialsBtnRescanLabel = null;
  materialsCacheTimeBadge = null;
  materialsBtnDownloadZip = null;
  materialsBtnDownloadText = null;
  materialsProgressContainer = null;
  materialsProgressBarFill = null;
  materialsProgressPercent = null;
  materialsProgressStatusLabel = null;
  materialsProgressCurrentFile = null;
  materialsProgressFileCount = null;
  materialsChkMaterialsOnly = null;
  materialsChkExcludeSystem = null;
  materialsChkExts = [];

  // ========================================================
  // 11. TAB 2: Course Materials & Downloader Logic
  // ========================================================

  courseProgressHideTimer = null;

  // 3. File Inspector Drawer Logic & Mini Preview Engine
  fileInspectorPane = document.getElementById('file-inspector-pane');

  if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('libs/pdf.worker.min.js');
  }

  previewCache = new Map();
  activePreviewFileId = null;
  activeDocPreview = null;

  // Helper: Debounced persist coursesData to local storage when file metadata or badges heal
  persistTimer = null;


  // --- Multi-Page Document Preview Rendering & Controls ---
  
  // Global PDF Panning State
  pdfPanX = 0;
  pdfPanY = 0;

  pptxScriptLoadingPromise = null;

  pageNavListenersInitialized = false;

  // --- Preview Zoom & Frame Expand Controls ---
  currentPreviewZoom = 1.0;
  ZOOM_LEVELS = [0.5, 0.7, 0.85, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5];

  isPreviewFrameMaximized = false;

  previewZoomInitialized = false;

  // --- Draggable Splitter & 50% Expand Resizer ---
  inspectorResizerInitialized = false;

  btnCloseInspector = document.getElementById('btn-close-inspector');
  if (btnCloseInspector) {
    btnCloseInspector.addEventListener('click', () => {
      if (fileInspectorPane) fileInspectorPane.style.display = 'none';
      const inspectorResizer = document.getElementById('inspector-resizer');
      if (inspectorResizer) inspectorResizer.style.display = 'none';
      const layout = document.querySelector('.materials-workspace-layout');
      if (layout) layout.classList.remove('is-inspector-full');
      if (typeof updateInspectorExpandUI === 'function') updateInspectorExpandUI(false);
      document.querySelectorAll('.file-tree-item.inspect-active').forEach(el => el.classList.remove('inspect-active'));
      activeDocPreview = null;
      hidePageNavControls();
    });
  }

  inspDownloadFileBtn = document.getElementById('insp-download-file-btn');
  if (inspDownloadFileBtn) {
    inspDownloadFileBtn.addEventListener('click', () => {
      if (materialsCurrentInspectedFile) {
        materialsDownloadSingleFile(materialsCurrentInspectedFile.file, materialsCurrentInspectedFile.course);
      }
    });
  }

  // Initialize inspector resizer & page navigation controls
  initInspectorResizer();
  initPageNavControls();
  initPreviewZoomControls();

  // ⌘F / Ctrl+F focus shortcut
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
      const matSec = document.getElementById('tab-materials');
      if (matSec && matSec.style.display !== 'none' && materialsFilterSearchInput) {
        e.preventDefault();
        materialsFilterSearchInput.focus();
        materialsFilterSearchInput.select();
      }
    }
  });


  // Export methods onto Window
  window.updateCourseFetchProgress = materialsUpdateCourseFetchProgress;
  window.hideCourseFetchProgress = materialsHideCourseFetchProgress;
  window.scanCourses = materialsScanCourses;
  window.filterCourses = materialsFilterCourses;
  window.getSeedCourses = materialsGetSeedCourses;
  window.getFileMetadata = materialsGetFileMetadata;
  window.getFileTopicDetails = materialsGetFileTopicDetails;
  window.renderCourseTreeShells = materialsRenderCourseTreeShells;
  window.populateCourseChildren = materialsPopulateCourseChildren;
  window.updateSelectAllButtonState = materialsUpdateSelectAllButtonState;
  window.updateExpandAllButtonState = materialsUpdateExpandAllButtonState;
  window.toggleExpandAllMaterials = materialsToggleExpandAllMaterials;
  window.submitOidcFormIfPresent = materialsSubmitOidcFormIfPresent;
  window.isExcludedMoodleFile = materialsIsExcludedMoodleFile;
  window.extractMoodleRealFileUrl = materialsExtractMoodleRealFileUrl;
  window.extractMoodleFolderFiles = materialsExtractMoodleFolderFiles;
  window.parseOfficePreview = materialsParseOfficePreview;
  window.loadMiniPreview = materialsLoadMiniPreview;
  window.openFileInspector = materialsOpenFileInspector;
  window.downloadSingleFile = materialsDownloadSingleFile;
  window.downloadCoursePack = materialsDownloadCoursePack;
  window.syncCourseDomCheckboxes = materialsSyncCourseDomCheckboxes;
  window.updateParentSectionCheckbox = materialsUpdateParentSectionCheckbox;
  window.updateParentCourseCheckbox = materialsUpdateParentCourseCheckbox;
  window.updateAllCounts = materialsUpdateAllCounts;
  window.applyMaterialsFilters = materialsApplyMaterialsFilters;
  window.detectFileBadge = materialsDetectFileBadge;
  window.sanitizeFilename = materialsSanitizeFilename;
  window.fetchFileWithRedirect = materialsFetchFileWithRedirect;
  window.initMaterialsTab = function() {
    initMaterialsDomElements();
    if (typeof initPreviewZoomControls === 'function') initPreviewZoomControls();
    if (typeof initInspectorResizer === 'function') initInspectorResizer();
    if (typeof initPageNavControls === 'function') initPageNavControls();
  };

  // Auto-init DOM elements when document is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initMaterialsDomElements();
    });
  } else {
    initMaterialsDomElements();
  }

