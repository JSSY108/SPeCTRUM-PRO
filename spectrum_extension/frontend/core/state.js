
// Global State Accessible across all fetchers and UI handlers
let coursesData = []; // Hierarchical tree model
let allCoursesDiscovered = []; // Unfiltered courses discovered
let announcementsData = []; // Array of announcements
let assignmentsData = []; // Array of assignments
let attendancesData = []; // Array of attendance records
let courseOccs = {}; // courseId -> occ string
let defaultOcc = '';
let forceShowOccBanner = false;
let isSyncingActivities = false;
let customSem1StartDate = '';
let courseFilterLabelStyle = 'code';
let isSyncOverlayDismissed = false;
let isScanningMaterials = false;
let currentSyncAbortController = null;
let syncStartTime = 0;
let saveCacheTimeout = null;
// Global sync, progress, and auth watcher state (prevents TDZ on early calls)
let activitiesProgressHideTimer = null;
let syncProgressCurrent = 0;
let syncProgressTarget = 0;
let syncProgressTicker = null;
let syncProgressLatestText = { current: '', count: '', title: '' };
let authWatcherTimer = null;
let isWatchingForLogin = false;
let isVerifyingLogin = false;
let fullListCurrentDate = new Date();
let fullListWheelCooldown = false;
let hasSkippedOccSetup = false;
let courseScope = 'active';
