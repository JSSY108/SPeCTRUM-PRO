
// ── Internationalization (i18n) Engine ──
// Supports: English (en), Bahasa Melayu (bm), Chinese (zh)
// User rule: Course code, name, announcement and tutorial titles fetched from SPeCTRUM remain in original language.
const I18N = {
  en: {
    langLabel: 'English',
    headers: {
      sync: 'Sync',
      diag: 'Logs',
      autoTake: 'Auto-Take Now',
      fullWorkstation: 'Full Screen',
      timetableTitle: 'WEEKLY TIMETABLE',
      materialsTitle: 'COURSE MATERIALS',
      preferencesTitle: 'PREFERENCES',
      byCourseFeed: 'BY COURSE',
      timelineFeed: 'TIMELINE',
      dueTitle: 'DUE',
      updatesTitle: 'UPDATES',
      calendarTitle: 'CALENDAR',
      byDate: 'Date',
      byCourse: 'Course',
      by: 'By:',
      sort: 'Sort:',
      newest: 'Newest',
      oldest: 'Oldest',
      prevDay: 'Prev',
      today: 'Today',
      nextDay: 'Next',
      prevEvent: '⏮ Prev Event',
      nextEvent: 'Next Event ⏭',
      returnToToday: 'Return to Today'
    },
    calendarMonth: {
      today: 'Today',
      prevMonth: 'Previous month',
      nextMonth: 'Next month',
      eventsThisMonth: '{n} events this month',
      eventThisMonth: '{n} event this month',
      moreN: '+{n} more',
      filterAssign: 'Tutorial',
      filterTest: 'Test',
      filterAtt: 'Attendance',
      filterNotice: 'Notice',
      noDeadline: 'No deadline',
      noItems: 'no items',
      itemsOne: '1 item',
      itemsN: '{n} items',
      selectedDay: 'Selected day',
      tomorrow: 'Tomorrow',
      yesterday: 'Yesterday',
      nothingOnDay: 'Nothing on this day.',
      classOne: '1 class',
      classN: '{n} classes',
      groupClasses: 'Classes',
      groupTutorials: 'Tutorials',
      groupTests: 'Tests',
      groupNotices: 'Notices',
      submit: 'Submit',
      submitLate: 'Submit late',
      submitted: 'Submitted',
      details: 'Details',
      view: 'View',
      open: 'Open',
      present: 'Present',
      scheduled: 'Scheduled',
      ended: 'Ended'
    },
    tooltips: {
      pref: 'Preferences',
      mat: 'Materials',
      assign: 'Tutorials',
      test: 'Tests & Exams',
      att: 'Attendance',
      notice: 'Notices',
      due: 'Due',
      updates: 'Updates',
      timeline: 'Timeline',
      cal: 'Calendar',
      list: 'List',
      timetable: 'Timetable',
      tipjar: 'Tip Jar',
      activities: 'Activities',
      switchToDark: 'Switch to Dark Mode',
      switchToLight: 'Switch to Light Mode'
    },
    dueUpdates: {
      due: 'Due',
      updates: 'Updates',
      courses: 'Courses',
      allCourses: 'All courses',
      noCourses: 'No courses',
      someCourses: '{n} of {m} courses',
      selectAll: 'Select all',
      clear: 'Clear',
      board: 'Board',
      listDetail: 'List + detail',
      byDate: 'By date',
      byCourse: 'By course',
      refresh: 'Refresh',
      markAllRead: 'Mark all read',
      nothingSynced: 'Nothing synced yet. Press Sync.',
      sync: 'Sync',
      noCoursesSelected: 'No courses selected',
      summaryOpen: '{n} open',
      summaryOverdue: '{n} overdue',
      summary24h: '{n} due in 24 h',
      summaryNew: '{n} new',
      summarySince: 'since your last visit',
      summaryAnnouncements: '{n} announcements',
      inMin: 'in {n} min',
      inHours: 'in {n} h',
      inDays: 'in {n} d',
      hoursAgo: '{n} h ago',
      daysAgo: '{n} days ago',
      overdue: 'Overdue',
      thisWeek: 'This week',
      later: 'Later',
      noDeadline: 'No deadline',
      done: 'Done',
      nothingDue: "Nothing due. You're all caught up.",
      nothingHere: 'Nothing here',
      pastDeadline: 'past deadline',
      next7Days: 'next 7 days',
      afterDate: 'after {d}',
      openEnded: 'open-ended',
      assignment: 'Assignment',
      quiz: 'Quiz',
      open: 'open',
      openLink: 'Open',
      submitted: 'Submitted',
      notSubmitted: 'Not submitted',
      notAttempted: 'Not attempted',
      dueLabel: 'Due',
      timeLeft: 'Time left',
      status: 'Status',
      submitOnSpectrum: 'Submit on SPeCTRUM',
      openQuiz: 'Open quiz',
      hideFromDue: 'Hide from Due',
      maybeOcc: 'May not be your OCC',
      maybeOccTitle: 'This may not be for OCC {occ}',
      maybeOccWhy: 'It sits in {section}, right after {owner}. It could be shared with everyone, or only for those groups.',
      maybeOccWhyNoSection: 'It sits right after {owner}. It could be shared with everyone, or only for those groups.',
      hideIt: 'Hide it',
      itsForMe: "It's for me",
      hiddenToast: 'Hidden from Due. You can restore it in Preferences.',
      keptToast: "Marked as yours. The tag won't show on this item again.",
      undo: 'Undo',
      loadingDescription: 'Loading description…',
      noDescription: 'No description on SPeCTRUM',
      signInToRead: 'Sign in to SPeCTRUM to read this',
      descriptionFailed: "Couldn't load the description",
      starred: 'Starred',
      newSinceVisit: 'New since last visit',
      undated: 'Undated',
      noUpdates: 'No announcements yet.',
      today: 'Today',
      lecturer: 'Lecturer',
      star: 'Star',
      unstar: 'Unstar',
      starHint: "Star it so you don't miss it",
      starLabel: 'Star',
      starredLabel: 'Starred',
      from: 'From',
      posted: 'Posted',
      forLabel: 'For',
      loadingBody: 'Loading announcement…',
      bodyEmpty: 'This announcement has no text.',
      bodyFailed: "Couldn't load this announcement.",
      noLink: 'No link to this announcement.',
      openOnSpectrum: 'Open on SPeCTRUM',
      notInList: "That assignment isn't in your Due list right now.",
      subTitle: 'Your submission', subChecking: 'Checking SPeCTRUM…', subNothing: 'Nothing submitted yet', subDraft: 'Draft, not submitted', subDone: '✓ Submitted for grading', subUnsure: 'Not confirmed', subReopened: 'Reopened',
      subDrop: 'Drop files here or', subChoose: 'choose files', subRemove: 'Remove', subUndo: 'Undo', subNew: 'New', subOn: 'On SPeCTRUM', subGoing: 'Will be removed',
      subMaxFiles: 'Up to {n} files', subPerFile: '{s} per file', subTotal: '{s} in total', subTypes: 'Accepts {list}', subText: 'Online text',
      subSubmit: 'Submit', subSaveDraft: 'Save draft', subFinish: 'Submit for grading', subYes: 'Yes, submit', subBack: 'Go back',
      subAskFiles: 'Submit {n} files to {title}?', subAskFile: 'Submit 1 file to {title}?', subAskText: 'Submit your text to {title}?',
      subAskNote: 'Your lecturer will see these files. SPeCTRUM decides whether you can change them afterwards.',
      subAskNoteText: 'Your lecturer will see this text. SPeCTRUM decides whether you can change it afterwards.',
      subLate: 'This is after the deadline.', subGroup: 'This changes it for your whole group.',
      subUploading: 'Uploading {i} of {n}…', subRemoving: 'Removing…', subSaving: 'Saving…', subConfirming: 'Submitting…',
      subClosed: "SPeCTRUM isn't accepting changes to this one.", subUnsupported: 'This one has to be submitted on SPeCTRUM.', subSignedOut: "You're signed out of SPeCTRUM.",
      subSignIn: 'Sign in to SPeCTRUM', subRetry: 'Try again', subNet: 'No connection to SPeCTRUM.', subSlow: 'SPeCTRUM took too long to answer.', subError: 'SPeCTRUM returned an error.',
      subNotSent: 'Nothing was submitted. {reason}', subDraftOnly: 'Your draft is saved but not submitted. {reason}', subDraftSaved: 'Draft saved. It is not submitted yet.',
      subUnconfirmed: "SPeCTRUM hasn't confirmed this. Submit stays off until we know whether it arrived. Check again, or look on SPeCTRUM.",
      subCheckAgain: 'Check again', subNeedsCheck: 'Check on SPeCTRUM', subNotThere: "This didn't reach SPeCTRUM. You can submit it again.", subDiffers: "What's on SPeCTRUM may not be what you sent. Check it before you submit again.",
      subChangedFiles: 'Files that changed there: {names}.', subChangedText: 'The text there now: {text}', subAskReplace: 'This replaces the text that is on SPeCTRUM now.', subWaiting: 'Waiting for your group', subWaitingNote: 'Your part is submitted. SPeCTRUM is waiting for the rest of your group.',
      subChanged: 'This changed on SPeCTRUM since you opened it. Check it, then submit again.',
      subStatement: 'Tick the statement first.', subNeedFile: 'Add a file to submit.', subNoFiles: "This one doesn't take files.", subFolder: "Folders can't be added. Choose the files inside.",
      subTextKept: 'The online text has formatting, so it stays as it is. Edit it on SPeCTRUM.', subTextFixed: "The text on SPeCTRUM has formatting now, so it can't be replaced from here.",
      subRefType: '{name}: this file type is not accepted ({list}).', subRefSize: '{name}: larger than {s}.', subRefCount: '{name}: only {n} files are allowed.', subRefTotal: '{name}: over the {s} total.',
      announcement: 'Announcement'
    },
    cards: {
      today: 'TODAY',
      upcoming: 'UPCOMING',
      ended: 'ENDED',
      live: 'LIVE',
      recorded: 'RECORDED',
      locked: 'LOCKED',
      active: 'WINDOW ACTIVE',
      password: 'PASSWORD',
      checkInWindow: 'Check-In Window',
      sessionEnded: 'Session ended',
      openSpectrum: 'Open SPeCTRUM ↗',
      checkPortal: 'Check Portal ↗',
      takeAttendance: 'Take Attendance',
      pinRequired: '🔑 Enter PIN',
      attended: 'Attended ✓',
      present: '✓ Present',
      opensAt: 'Opens at',
      tomorrow: 'Tomorrow',
      inDays: 'In {d}d',
      endedHoursAgo: 'Ended {h}h ago',
      endedDaysAgo: 'Ended {d}d ago',
      leftMin: '{m}M LEFT',
      notice: 'NOTICE',
      openFull: 'Open Full →',
      dueInDays: 'DUE IN {d}D',
      dueInHours: 'DUE IN {h}H',
      dueToday: 'DUE TODAY',
      dueTomorrow: 'DUE TOMORROW',
      overdueDays: 'OVERDUE {d}D',
      overdueToday: 'OVERDUE (TODAY)',
      submit: 'Submit →',
      submitLate: 'Submit Late →',
      view: 'View →',
      viewNotice: 'View Notice →',
      details: 'Details →',
      submitted: 'Submitted ✓',
      noDeadline: 'No deadline',
      items: '{n} item{s}',
      assignment: 'Assignment',
      deleteAssignmentTip: 'Not required for my OCC / Delete assignment',
      deleteAttendanceTip: 'Not my OCC / Delete duplicate attendance',
      semesterRate: 'Semester Rate',
      takenSessions: 'Taken',
      maxAttainable: 'Max Attainable',
      realAttendance: 'Real Attendance',
      noActToday: 'No scheduled activities today',
      syncingTitle: 'SYNCING ACTIVITIES & ATTENDANCE'
    },
    settings: {
      prefPageTitle: 'Preferences',
      prefUnsaved: 'Unsaved changes',
      prefAllSaved: 'All changes saved',
      secCourses: 'Courses',
      secAttendance: 'Attendance',
      secCalendar: 'Calendar',
      secAppearance: 'Appearance',
      secHidden: 'Hidden items',
      secAccount: 'Account',
      keepAliveTitle: 'Stay signed in to SPeCTRUM',
      keepAliveSub: 'Keeps your session from timing out while Chrome is open. Turn off on a shared computer.',
      secStorage: 'Storage',
      occRowTitle: 'Your occurrences',
      occHint: 'Detected from SPeCTRUM. Change one if you attend a different group.',
      occNoCourses: 'Courses appear here after the first sync.',
      occSummaryOne: '{n} course · OCC {list}',
      occSummaryMany: '{n} courses · OCC {list}',
      btnDetectAgain: 'Detect again',
      resetAll: 'Reset all',
      resetOccCleared: 'All OCC preferences cleared!',
      segCode: 'Course code',
      segAcronym: 'Acronym',
      capsuleStyleRowTitle: 'Filter labels',
      capsuleStyleRowDesc: 'How course filters are named, e.g. {example}',
      optCapsuleCode: 'Subject Code (WIA2001)',
      optCapsuleAcronym: 'Acronym / Initials (DB)',
      attAutoCheckTitle: 'Auto-attendance',
      attAutoCheckSub: 'Wakes 4 minutes before each class, then checks every 2 minutes while check-in is open.',
      rescanTitle: 'Safety re-scan',
      rescanSub: 'Between classes, in case one is added.',
      nextCheckPrefix: 'Next check:',
      nextCheckPaused: 'Paused',
      nextCheckOnNext: 'On next class',
      nextCheckRescan: 'Re-scan {when}',
      nextCheckClass: 'Class check {when}',
      nextCheckInMin: 'in {n} min',
      nextCheckAt: 'at {time}',
      nextCheckTomorrow: '(Tomorrow)',
      every30m: 'Every 30 minutes',
      every1h: 'Every 1 hour',
      every2h: 'Every 2 hours',
      every4h: 'Every 4 hours (Recommended)',
      every12h: 'Every 12 hours',
      secWorkCheck: 'Background check',
      workCheckTitle: 'Check for new work',
      workCheckSub: 'Looks for new assignments and quizzes while the popup is closed, and notifies you.',
      workCheckFreqTitle: 'How often',
      workCheckFreqSub: 'Paused from 11 PM to 7:45 AM.',
      every3hRec: 'Every 3 hours (Recommended)',
      every6h: 'Every 6 hours',
      workCheckLast: 'Last checked: {time}',
      workCheckNext: 'Next: {time}',
      workCheckNever: 'Not checked yet',
      workCheckLoggedOut: "Last check couldn't sign in. Open SPeCTRUM to sign in again.",
      workCheckError: 'Last check failed. It will try again at {time}.',
      workCheckErrorSoon: 'Last check failed. It will try again soon.',
      workCheckPaused: 'Paused',
      workCheckNoCourses: 'Waiting for the first sync.',
      workCheckYesterday: '(Yesterday)',
      howTitle: 'How it works',
      howSub: 'What auto-attendance does and when it runs',
      sem1Week1Title: 'Week 1 starts on',
      sem1Week1Desc: 'UM default: Monday 5 Oct 2026',
      btnResetSem1: 'Reset',
      timelineFocalTitle: 'Timeline highlight point',
      timelineFocalDesc: 'How far down the screen a date dot lights up as you scroll.',
      wallpaperRowTitle: 'Wallpaper',
      wallpaperSub: 'Pick one to turn on the glass look',
      wallTileNone: 'None',
      wallAurora: 'Aurora',
      wallSunset: 'Sunset',
      wallCyber: 'Cyber',
      wallMinimal: 'Minimal',
      btnUploadPhoto: 'Upload',
      btnApplyUrl: 'Use link',
      urlPlaceholder: 'Or paste an image link (https://…)',
      glassStyleTitle: 'Glass style',
      glassBlurTitle: 'Blur',
      glassTintTitle: 'Shading',
      optLiquidGlass: 'Liquid Glass (Refractive)',
      optFrostedAcrylic: 'Frosted Acrylic (Smooth)',
      hiddenAttTitle: 'Duplicate attendance slots',
      hiddenAssignTitle: 'Excluded assignments',
      noneHidden: 'None hidden',
      nHidden: '{n} hidden',
      restoreAll: 'Restore all',
      storageTitle: 'Downloaded data',
      storageSub: 'Courses, updates, assignments and attendance. Your settings are kept; the next sync downloads it again.',
      clearCache: 'Clear cache',
      cacheCleared: 'Cleared',
      savePreferences: 'Save Preferences'
    },
    timetable: {
      mainTitle: 'ACADEMIC TIMETABLE',
      term: 'TERM:',
      sem: 'SEM:',
      semSpecial: 'Special',
      contactSessions: '{n} classes',
      singleContactSession: '1 class',
      fit: 'Fit',
      expand: 'Expand',
      fitTitle: 'Fit the whole timetable on one screen',
      expandTitle: 'Show the timetable at full size',
      addEvent: 'Add event',
      export: 'Export',
      addClass: 'Add Class',
      exportCsv: 'Export CSV',
      exportPng: 'Export PNG',
      exportPdf: 'Export PDF',
      academicWk: 'ACADEMIC WK',
      timeMyt: 'TIME (MYT)',
      today: 'TODAY',
      addLocation: '+ Add Location',
      editSession: '✏️ Edit Class Session',
      deleteClass: 'Delete Class',
      deleteConfirm: 'Are you sure you want to delete {course} from your timetable?',
      restoreDeleted: '↺ {n} Hidden (Restore)',
      restoreConfirm: 'Restore {n} hidden/deleted class session(s) back to your timetable?',
      resetOverrides: 'Reset Overrides',
      venuePlaceholder: '+ Add Location',
      noSessionsFound: 'No Timetable Sessions Found',
      noSessionsSub: 'Attendance sessions for your enrolled courses will appear here automatically.',
      week: 'WEEK:',
      weekOf: '{n} / {total}',
      badgeBreak: 'BREAK',
      badgeRevision: 'REVISION',
      badgeExams: 'EXAMS',
      badgeOrientation: 'ORIENTATION',
      periodMidBreak: 'Mid-semester break',
      periodRevision: 'Revision week',
      periodExams: 'Final exams',
      periodSemBreak: 'Semester break',
      periodOrientation: 'Orientation week',
      periodIfest: 'UM iFest',
      bannerResume: 'No classes this week. Classes resume {date}.',
      bannerExamsStart: 'Final exams start {date}.',
      bannerExamsRange: '{start} to {end}. No classes.',
      bannerNextSem: 'Semester II starts {date}.',
      bannerNextSemI: 'Semester I starts {date}.',
      bannerLecturesStart: 'Lectures start {date}.',
      bannerIfest: 'No classes {start} to {end}.'
    },
    materials: {
      searchPlaceholder: 'Search files...',
      all: 'ALL',
      sortName: 'ORDER: Name (A-Z)',
      sortMoodle: 'ORDER: Default',
      expandAll: 'Expand All',
      collapseAll: 'Collapse All',
      rescan: 'Rescan',
      selectedFiles: 'Selected: {n} files',
      selectAll: 'Select All',
      deselectAll: 'Deselect All',
      clearSelection: 'Clear Selection',
      markSynced: 'Mark All as Synced',
      downloadZip: 'Download Selected (.zip)',
      downloadCoursePack: 'Download Course Pack (.zip)',
      fileSingle: 'file',
      filePlural: 'files',
      docDetails: 'DOCUMENT DETAILS',
      preview: 'Preview',
      fullReader: 'Full Reader',
      expand: 'Expand',
      collapse: 'Collapse',
      downloadFile: 'Download Local Copy (.pdf)',
      loadingPreview: 'Loading preview...',
      noCoursesSynced: 'No Enrolled Courses Synced',
      noCoursesSub: 'Click Rescan above to discover and sync course materials directly from SPeCTRUM.',
      rescanMaterials: '↻ Rescan Materials',
      noFilesFound: 'No downloadable files found in this course.',
      scanningContents: 'Scanning course contents...',
      noCoursesFound: 'No Enrolled Courses Found',
      loginPrompt: 'Please ensure you are signed in to spectrum.um.edu.my, then click Rescan.',
      rescanCoursesBtn: '↻ Rescan Courses',
      discoveringCourses: 'Connecting to SPeCTRUM & discovering enrolled courses...',
      step1Of2: 'Step 1 of 2: Discovering courses',
      rescanningTitle: 'RESCANNING SPeCTRUM COURSES',
      fetchingTitle: 'FETCHING COURSES & MATERIALS',
      scanComplete: 'SCAN COMPLETE',
      scanSuccess: '✔ All {c} courses & {f} files successfully indexed!',
      completedCount: '{c} of {c} completed',
      updated2Hours: '2 hours ago',
      updatedYesterday: 'Yesterday',
      updated3Days: '3 days ago',
      updated5Days: '5 days ago',
      colNameAsset: 'NAME & ASSET IDENTIFIER',
      colStatusActions: 'STATUS / ACTIONS',
      synced: 'Synced',
      syncNow: 'Sync Now',
      courseOverviewProforma: 'COURSE OVERVIEW & PROFORMA',
      inspectDoc: 'Inspect Document',
      downloadFileAction: 'Download File',
      downloadLocalCopy: 'Download Local Copy',
      newBadge: 'NEW',
      noFilesInSection: 'No downloadable files found in this section.',
      matchingFiles: '{count} of {total} files',
      selectedPrefix: 'Selected:',
      downloading: 'Downloading...',
      noFilesSelected: 'No files selected. Please check at least one file to download.',
      preparing: 'Preparing...',
      downloadComplete: '✔ Complete! ({count} files saved)'
    }
  },
  bm: {
    langLabel: 'Bahasa Melayu',
    headers: {
      sync: 'Segerak',
      diag: 'Log',
      autoTake: 'Auto-Hadir',
      fullWorkstation: 'Skrin Penuh',
      timetableTitle: 'JADUAL WAKTU',
      materialsTitle: 'BAHAN KURSUS',
      preferencesTitle: 'TETAPAN',
      byCourseFeed: 'IKUT KURSUS',
      timelineFeed: 'GARIS MASA',
      dueTitle: 'TARIKH AKHIR',
      updatesTitle: 'KEMAS KINI',
      calendarTitle: 'KALENDAR',
      byDate: 'Tarikh',
      byCourse: 'Kursus',
      by: 'Ikut:',
      sort: 'Susun:',
      newest: 'Terkini',
      oldest: 'Terawal',
      prevDay: 'Sebelum',
      today: 'Hari Ini',
      nextDay: 'Seterusnya',
      prevEvent: '⏮ Sebelum',
      nextEvent: 'Seterusnya ⏭',
      returnToToday: 'Kembali ke Hari Ini'
    },
    calendarMonth: {
      today: 'Hari Ini',
      prevMonth: 'Bulan sebelumnya',
      nextMonth: 'Bulan seterusnya',
      eventsThisMonth: '{n} acara bulan ini',
      eventThisMonth: '{n} acara bulan ini',
      moreN: '+{n} lagi',
      filterAssign: 'Tugasan',
      filterTest: 'Ujian',
      filterAtt: 'Kehadiran',
      filterNotice: 'Notis',
      noDeadline: 'Tiada tarikh akhir',
      noItems: 'tiada item',
      itemsOne: '1 item',
      itemsN: '{n} item',
      selectedDay: 'Hari dipilih',
      tomorrow: 'Esok',
      yesterday: 'Semalam',
      nothingOnDay: 'Tiada apa-apa pada hari ini.',
      classOne: '1 kelas',
      classN: '{n} kelas',
      groupClasses: 'Kelas',
      groupTutorials: 'Tugasan',
      groupTests: 'Ujian',
      groupNotices: 'Notis',
      submit: 'Hantar',
      submitLate: 'Hantar lewat',
      submitted: 'Dihantar',
      details: 'Butiran',
      view: 'Lihat',
      open: 'Buka',
      present: 'Hadir',
      scheduled: 'Dijadualkan',
      ended: 'Tamat'
    },
    tooltips: {
      pref: 'Tetapan',
      mat: 'Bahan Kursus',
      assign: 'Tutorial',
      test: 'Ujian & Kuiz',
      att: 'Kehadiran',
      notice: 'Notis',
      due: 'Tarikh Akhir',
      updates: 'Kemas Kini',
      timeline: 'Garis Masa',
      cal: 'Kalendar',
      list: 'Senarai',
      timetable: 'Jadual Waktu',
      tipjar: 'Sokong',
      activities: 'Aktiviti',
      switchToDark: 'Tukar ke Mod Gelap',
      switchToLight: 'Tukar ke Mod Cerah'
    },
    dueUpdates: {
      due: 'Tarikh Akhir',
      updates: 'Kemas Kini',
      courses: 'Kursus',
      allCourses: 'Semua kursus',
      noCourses: 'Tiada kursus',
      someCourses: '{n} daripada {m} kursus',
      selectAll: 'Pilih semua',
      clear: 'Kosongkan',
      board: 'Papan',
      listDetail: 'Senarai + butiran',
      byDate: 'Ikut tarikh',
      byCourse: 'Ikut kursus',
      refresh: 'Muat semula',
      markAllRead: 'Tanda semua dibaca',
      nothingSynced: 'Belum disegerakkan. Tekan Segerak.',
      sync: 'Segerak',
      noCoursesSelected: 'Tiada kursus dipilih',
      summaryOpen: '{n} belum selesai',
      summaryOverdue: '{n} lewat',
      summary24h: '{n} dalam 24 j',
      summaryNew: '{n} baharu',
      summarySince: 'sejak lawatan terakhir',
      summaryAnnouncements: '{n} pengumuman',
      inMin: 'dalam {n} min',
      inHours: 'dalam {n} j',
      inDays: 'dalam {n} hari',
      hoursAgo: '{n} j lalu',
      daysAgo: '{n} hari lalu',
      overdue: 'Lewat',
      thisWeek: 'Minggu ini',
      later: 'Kemudian',
      noDeadline: 'Tiada tarikh akhir',
      done: 'Selesai',
      nothingDue: 'Tiada tugasan tertunggak. Semuanya selesai.',
      nothingHere: 'Tiada apa-apa di sini',
      pastDeadline: 'melepasi tarikh akhir',
      next7Days: '7 hari akan datang',
      afterDate: 'selepas {d}',
      openEnded: 'terbuka',
      assignment: 'Tugasan',
      quiz: 'Kuiz',
      open: 'terbuka',
      openLink: 'Buka',
      submitted: 'Dihantar',
      notSubmitted: 'Belum dihantar',
      notAttempted: 'Belum dicuba',
      dueLabel: 'Tarikh akhir',
      timeLeft: 'Baki masa',
      status: 'Status',
      submitOnSpectrum: 'Hantar di SPeCTRUM',
      openQuiz: 'Buka kuiz',
      hideFromDue: 'Sembunyikan daripada Tarikh Akhir',
      maybeOcc: 'Mungkin bukan OCC anda',
      maybeOccTitle: 'Ini mungkin bukan untuk OCC {occ}',
      maybeOccWhy: 'Ia berada dalam {section}, selepas {owner}. Ia mungkin untuk semua, atau hanya untuk kumpulan tersebut.',
      maybeOccWhyNoSection: 'Ia berada selepas {owner}. Ia mungkin untuk semua, atau hanya untuk kumpulan tersebut.',
      hideIt: 'Sembunyikan',
      itsForMe: 'Ini untuk saya',
      hiddenToast: 'Disembunyikan daripada Tarikh Akhir. Anda boleh memulihkannya dalam Tetapan.',
      keptToast: 'Ditanda sebagai milik anda. Tag ini tidak akan dipaparkan lagi pada item ini.',
      undo: 'Buat asal',
      loadingDescription: 'Memuatkan penerangan…',
      noDescription: 'Tiada penerangan di SPeCTRUM',
      signInToRead: 'Log masuk ke SPeCTRUM untuk membaca ini',
      descriptionFailed: 'Tidak dapat memuatkan penerangan',
      starred: 'Berbintang',
      newSinceVisit: 'Baharu sejak lawatan terakhir',
      undated: 'Tiada tarikh',
      noUpdates: 'Belum ada pengumuman.',
      today: 'Hari ini',
      lecturer: 'Pensyarah',
      star: 'Bintangkan',
      unstar: 'Nyahbintang',
      starHint: 'Bintangkan supaya anda tidak terlepas',
      starLabel: 'Bintang',
      starredLabel: 'Berbintang',
      from: 'Daripada',
      posted: 'Disiarkan',
      forLabel: 'Untuk',
      loadingBody: 'Memuatkan pengumuman…',
      bodyEmpty: 'Pengumuman ini tiada teks.',
      bodyFailed: 'Tidak dapat memuatkan pengumuman ini.',
      noLink: 'Tiada pautan ke pengumuman ini.',
      openOnSpectrum: 'Buka di SPeCTRUM',
      notInList: 'Tugasan itu tiada dalam senarai Tarikh Akhir anda buat masa ini.',
      subTitle: 'Serahan anda', subChecking: 'Menyemak SPeCTRUM…', subNothing: 'Belum ada serahan', subDraft: 'Draf, belum dihantar', subDone: '✓ Dihantar untuk penggredan', subUnsure: 'Belum disahkan', subReopened: 'Dibuka semula',
      subDrop: 'Lepaskan fail di sini atau', subChoose: 'pilih fail', subRemove: 'Buang', subUndo: 'Buat asal', subNew: 'Baharu', subOn: 'Di SPeCTRUM', subGoing: 'Akan dibuang',
      subMaxFiles: 'Sehingga {n} fail', subPerFile: '{s} setiap fail', subTotal: 'jumlah {s}', subTypes: 'Menerima {list}', subText: 'Teks dalam talian',
      subSubmit: 'Hantar', subSaveDraft: 'Simpan draf', subFinish: 'Hantar untuk penggredan', subYes: 'Ya, hantar', subBack: 'Kembali',
      subAskFiles: 'Hantar {n} fail ke {title}?', subAskFile: 'Hantar 1 fail ke {title}?', subAskText: 'Hantar teks anda ke {title}?',
      subAskNote: 'Pensyarah anda akan melihat fail ini. SPeCTRUM menentukan sama ada anda boleh mengubahnya selepas ini.',
      subAskNoteText: 'Pensyarah anda akan melihat teks ini. SPeCTRUM menentukan sama ada anda boleh mengubahnya selepas ini.',
      subLate: 'Tarikh akhir sudah berlalu.', subGroup: 'Ini mengubah serahan seluruh kumpulan anda.',
      subUploading: 'Memuat naik {i} daripada {n}…', subRemoving: 'Membuang…', subSaving: 'Menyimpan…', subConfirming: 'Menghantar…',
      subClosed: 'SPeCTRUM tidak menerima perubahan untuk tugasan ini.', subUnsupported: 'Tugasan ini perlu dihantar di SPeCTRUM.', subSignedOut: 'Anda telah log keluar daripada SPeCTRUM.',
      subSignIn: 'Log masuk ke SPeCTRUM', subRetry: 'Cuba lagi', subNet: 'Tiada sambungan ke SPeCTRUM.', subSlow: 'SPeCTRUM terlalu lambat menjawab.', subError: 'SPeCTRUM memulangkan ralat.',
      subNotSent: 'Tiada apa-apa dihantar. {reason}', subDraftOnly: 'Draf anda disimpan tetapi belum dihantar. {reason}', subDraftSaved: 'Draf disimpan. Ia belum dihantar.',
      subUnconfirmed: 'SPeCTRUM belum mengesahkan serahan ini. Butang Hantar dimatikan sehingga kita tahu sama ada ia sampai. Semak semula, atau lihat di SPeCTRUM.',
      subCheckAgain: 'Semak semula', subNeedsCheck: 'Semak di SPeCTRUM', subNotThere: 'Ini tidak sampai ke SPeCTRUM. Anda boleh menghantarnya semula.', subDiffers: 'Kandungan di SPeCTRUM mungkin bukan yang anda hantar. Semak sebelum menghantar semula.',
      subChangedFiles: 'Fail yang berubah di sana: {names}.', subChangedText: 'Teks di sana sekarang: {text}', subAskReplace: 'Ini menggantikan teks yang ada di SPeCTRUM sekarang.', subWaiting: 'Menunggu kumpulan anda', subWaitingNote: 'Bahagian anda sudah dihantar. SPeCTRUM menunggu ahli kumpulan yang lain.',
      subChanged: 'Ini telah berubah di SPeCTRUM sejak anda membukanya. Semak, kemudian hantar semula.',
      subStatement: 'Tandakan pernyataan dahulu.', subNeedFile: 'Tambah fail untuk dihantar.', subNoFiles: 'Tugasan ini tidak menerima fail.', subFolder: 'Folder tidak boleh ditambah. Pilih fail di dalamnya.',
      subTextKept: 'Teks dalam talian mempunyai pemformatan, jadi ia dikekalkan. Sunting di SPeCTRUM.', subTextFixed: 'Teks di SPeCTRUM kini mempunyai pemformatan, jadi ia tidak boleh diganti dari sini.',
      subRefType: '{name}: jenis fail ini tidak diterima ({list}).', subRefSize: '{name}: melebihi {s}.', subRefCount: '{name}: hanya {n} fail dibenarkan.', subRefTotal: '{name}: melebihi jumlah {s}.',
      announcement: 'Pengumuman'
    },
    cards: {
      today: 'HARI INI',
      upcoming: 'AKAN DATANG',
      ended: 'TAMAT',
      live: 'BERLANGSUNG',
      recorded: 'DIREKOD',
      locked: 'DIKUNCI',
      active: 'DIBUKA',
      password: 'PERLU PIN',
      checkInWindow: 'Masa Kehadiran',
      sessionEnded: 'Tamat',
      openSpectrum: 'Buka SPeCTRUM ↗',
      checkPortal: 'Semak Portal ↗',
      takeAttendance: 'Daftar',
      pinRequired: '🔑 Masukkan PIN',
      attended: 'Hadir ✓',
      present: '✓ Hadir',
      opensAt: 'Dibuka jam',
      tomorrow: 'Esok',
      inDays: 'Lagi {d} hari',
      endedHoursAgo: 'Tamat {h}j lalu',
      endedDaysAgo: 'Tamat {d}h lalu',
      leftMin: 'Baki {m}m',
      notice: 'NOTIS',
      openFull: 'Penuh →',
      dueInDays: 'Baki {d} hari',
      dueInHours: 'Baki {h} jam',
      dueToday: 'HARI INI',
      dueTomorrow: 'ESOK',
      overdueDays: 'Lewat {d} hari',
      overdueToday: 'Lewat Hari Ini',
      submit: 'Hantar →',
      submitLate: 'Hantar Lewat →',
      view: 'Lihat →',
      viewNotice: 'Lihat Notis →',
      details: 'Butiran →',
      submitted: 'Dihantar ✓',
      noDeadline: 'Tiada had masa',
      items: '{n} item',
      assignment: 'Tugasan',
      deleteAssignmentTip: 'Bukan untuk OCC saya / Padam tugasan',
      deleteAttendanceTip: 'Bukan untuk OCC saya / Padam kehadiran pendua',
      semesterRate: 'Kadar Semester',
      takenSessions: 'Diambil',
      maxAttainable: 'Maksimum Boleh Capai',
      realAttendance: 'Kehadiran Sebenar',
      noActToday: 'Tiada aktiviti hari ini',
      syncingTitle: 'MENYEGERAKKAN DATA'
    },
    settings: {
      prefPageTitle: 'Tetapan',
      prefUnsaved: 'Perubahan belum disimpan',
      prefAllSaved: 'Semua perubahan telah disimpan',
      secCourses: 'Kursus',
      secAttendance: 'Kehadiran',
      secCalendar: 'Kalendar',
      secAppearance: 'Penampilan',
      secHidden: 'Item tersembunyi',
      secAccount: 'Akaun',
      keepAliveTitle: 'Kekal log masuk ke SPeCTRUM',
      keepAliveSub: 'Mengekalkan sesi anda daripada tamat masa semasa Chrome dibuka. Matikan pada komputer kongsi.',
      secStorage: 'Storan',
      occRowTitle: 'Kumpulan OCC anda',
      occHint: 'Dikesan daripada SPeCTRUM. Tukar jika anda menghadiri kumpulan lain.',
      occNoCourses: 'Kursus akan dipaparkan di sini selepas penyegerakan pertama.',
      occSummaryOne: '{n} kursus · OCC {list}',
      occSummaryMany: '{n} kursus · OCC {list}',
      btnDetectAgain: 'Kesan semula',
      resetAll: 'Set semula semua',
      resetOccCleared: 'Semua tetapan OCC telah dikosongkan!',
      segCode: 'Kod kursus',
      segAcronym: 'Akronim',
      capsuleStyleRowTitle: 'Label penapis',
      capsuleStyleRowDesc: 'Cara penapis kursus dinamakan, cth. {example}',
      optCapsuleCode: 'Kod Kursus (WIA2001)',
      optCapsuleAcronym: 'Akronim / Huruf Pertama (DB)',
      attAutoCheckTitle: 'Kehadiran automatik',
      attAutoCheckSub: 'Bangun 4 minit sebelum setiap kelas, kemudian menyemak setiap 2 minit semasa daftar masuk dibuka.',
      rescanTitle: 'Imbasan semula keselamatan',
      rescanSub: 'Antara kelas, jika ada kelas baharu ditambah.',
      nextCheckPrefix: 'Semakan seterusnya:',
      nextCheckPaused: 'Dijeda',
      nextCheckOnNext: 'Pada kelas seterusnya',
      nextCheckRescan: 'Imbas semula {when}',
      nextCheckClass: 'Semakan kelas {when}',
      nextCheckInMin: 'dalam {n} min',
      nextCheckAt: 'pada {time}',
      nextCheckTomorrow: '(Esok)',
      every30m: 'Setiap 30 minit',
      every1h: 'Setiap 1 jam',
      every2h: 'Setiap 2 jam',
      every4h: 'Setiap 4 jam (Disyorkan)',
      every12h: 'Setiap 12 jam',
      secWorkCheck: 'Semakan latar belakang',
      workCheckTitle: 'Semak tugasan baharu',
      workCheckSub: 'Mencari tugasan dan kuiz baharu semasa popup ditutup, dan memaklumkan anda.',
      workCheckFreqTitle: 'Kekerapan',
      workCheckFreqSub: 'Dijeda dari 11 PM hingga 7:45 AM.',
      every3hRec: 'Setiap 3 jam (Disyorkan)',
      every6h: 'Setiap 6 jam',
      workCheckLast: 'Semakan terakhir: {time}',
      workCheckNext: 'Seterusnya: {time}',
      workCheckNever: 'Belum disemak',
      workCheckLoggedOut: 'Semakan terakhir gagal log masuk. Buka SPeCTRUM untuk log masuk semula.',
      workCheckError: 'Semakan terakhir gagal. Akan cuba lagi pada {time}.',
      workCheckErrorSoon: 'Semakan terakhir gagal. Akan cuba lagi sebentar lagi.',
      workCheckPaused: 'Dijeda',
      workCheckNoCourses: 'Menunggu penyegerakan pertama.',
      workCheckYesterday: '(Semalam)',
      howTitle: 'Cara ia berfungsi',
      howSub: 'Apa yang dilakukan kehadiran automatik dan bila ia berjalan',
      sem1Week1Title: 'Minggu 1 bermula pada',
      sem1Week1Desc: 'Lalai UM: Isnin 5 Okt 2026',
      btnResetSem1: 'Set semula',
      timelineFocalTitle: 'Titik serlahan garis masa',
      timelineFocalDesc: 'Sejauh mana titik tarikh menyala di skrin semasa anda skrol.',
      wallpaperRowTitle: 'Kertas dinding',
      wallpaperSub: 'Pilih satu untuk menghidupkan rupa kaca',
      wallTileNone: 'Tiada',
      wallAurora: 'Aurora',
      wallSunset: 'Senja',
      wallCyber: 'Siber',
      wallMinimal: 'Minimal',
      btnUploadPhoto: 'Muat naik',
      btnApplyUrl: 'Guna pautan',
      urlPlaceholder: 'Atau tampal pautan imej (https://…)',
      glassStyleTitle: 'Gaya kaca',
      glassBlurTitle: 'Kabur',
      glassTintTitle: 'Bayang',
      optLiquidGlass: 'Kaca Cecair (Biasan)',
      optFrostedAcrylic: 'Akrilik Kabur (Licin)',
      hiddenAttTitle: 'Slot kehadiran pendua',
      hiddenAssignTitle: 'Tugasan dikecualikan',
      noneHidden: 'Tiada yang disembunyikan',
      nHidden: '{n} disembunyikan',
      restoreAll: 'Pulihkan semua',
      storageTitle: 'Data dimuat turun',
      storageSub: 'Kursus, kemas kini, tugasan dan kehadiran. Tetapan anda dikekalkan; penyegerakan seterusnya memuat turunnya semula.',
      clearCache: 'Kosongkan cache',
      cacheCleared: 'Dikosongkan',
      savePreferences: 'Simpan Tetapan'
    },
    timetable: {
      mainTitle: 'JADUAL WAKTU AKADEMIK',
      term: 'SESI:',
      sem: 'SEM:',
      semSpecial: 'Khas',
      contactSessions: '{n} kelas',
      singleContactSession: '1 kelas',
      fit: 'Muat',
      expand: 'Kembang',
      fitTitle: 'Muatkan seluruh jadual dalam satu skrin',
      expandTitle: 'Papar jadual pada saiz penuh',
      addEvent: 'Tambah acara',
      export: 'Eksport',
      addClass: 'Tambah Kelas',
      exportCsv: 'Eksport CSV',
      exportPng: 'Eksport PNG',
      exportPdf: 'Eksport PDF',
      academicWk: 'MG AKADEMIK',
      timeMyt: 'MASA (MYT)',
      today: 'HARI INI',
      addLocation: '+ Tambah Lokasi',
      editSession: '✏️ Edit Sesi Kuliah',
      deleteClass: 'Padam Kelas',
      deleteConfirm: 'Adakah anda pasti mahu memadam {course} daripada jadual waktu anda?',
      restoreDeleted: '↺ {n} Tersembunyi (Pulihkan)',
      restoreConfirm: 'Pulihkan {n} sesi kelas yang dipadam kembali ke jadual waktu anda?',
      resetOverrides: 'Set Semula',
      venuePlaceholder: '+ Tambah Lokasi',
      noSessionsFound: 'Tiada Sesi Jadual Waktu Ditemui',
      noSessionsSub: 'Sesi kehadiran kursus anda akan dipaparkan di sini secara automatik.',
      week: 'MINGGU:',
      weekOf: '{n} / {total}',
      badgeBreak: 'CUTI',
      badgeRevision: 'ULANG KAJI',
      badgeExams: 'PEPERIKSAAN',
      badgeOrientation: 'ORIENTASI',
      periodMidBreak: 'Cuti pertengahan semester',
      periodRevision: 'Minggu ulang kaji',
      periodExams: 'Peperiksaan akhir',
      periodSemBreak: 'Cuti semester',
      periodOrientation: 'Minggu orientasi',
      periodIfest: 'UM iFest',
      bannerResume: 'Tiada kelas minggu ini. Kelas bermula semula {date}.',
      bannerExamsStart: 'Peperiksaan akhir bermula {date}.',
      bannerExamsRange: '{start} hingga {end}. Tiada kelas.',
      bannerNextSem: 'Semester II bermula {date}.',
      bannerNextSemI: 'Semester I bermula {date}.',
      bannerLecturesStart: 'Kuliah bermula {date}.',
      bannerIfest: 'Tiada kelas {start} hingga {end}.'
    },
    materials: {
      searchPlaceholder: 'Cari fail...',
      all: 'SEMUA',
      sortName: 'SUSUN: Nama (A-Z)',
      sortMoodle: 'SUSUN: Lalai',
      expandAll: 'Kembangkan Semua',
      collapseAll: 'Runtuhkan Semua',
      rescan: 'Imbas Semula',
      selectedFiles: 'Dipilih: {n} fail',
      selectAll: 'Pilih Semua',
      deselectAll: 'Nyahpilih Semua',
      clearSelection: 'Kosongkan',
      markSynced: 'Tanda Selesai Disegerak',
      downloadZip: 'Muat Turun Pilihan (.zip)',
      downloadCoursePack: 'Muat Turun Semua (.zip)',
      fileSingle: 'fail',
      filePlural: 'fail',
      docDetails: 'BUTIRAN DOKUMEN',
      preview: 'Pratonton',
      fullReader: 'Bacaan Penuh',
      expand: 'Kembangkan',
      collapse: 'Runtuhkan',
      downloadFile: 'Muat Turun Salinan (.pdf)',
      loadingPreview: 'Memuatkan pratonton...',
      noCoursesSynced: 'Tiada Kursus Disegerakkan',
      noCoursesSub: 'Klik Imbas Semula untuk mengesan bahan daripada SPeCTRUM.',
      rescanMaterials: '↻ Imbas Semula',
      noFilesFound: 'Tiada fail boleh dimuat turun dalam kursus ini.',
      scanningContents: 'Mengimbas bahan kursus...',
      noCoursesFound: 'Tiada Kursus Ditemui',
      loginPrompt: 'Sila pastikan anda telah log masuk ke spectrum.um.edu.my.',
      rescanCoursesBtn: '↻ Imbas Semula',
      discoveringCourses: 'Menyambung ke SPeCTRUM & mengesan kursus...',
      step1Of2: 'Langkah 1/2: Mengesan kursus',
      rescanningTitle: 'MENGIMBAS SEMULA KURSUS',
      fetchingTitle: 'MEMPEROLEH SENARAI BAHAN',
      scanComplete: 'IMBASAN SELESAI',
      scanSuccess: '✔ {c} kursus & {f} fail berjaya diindeks!',
      completedCount: '{c}/{c} selesai',
      updated2Hours: '2 jam lalu',
      updatedYesterday: 'Semalam',
      updated3Days: '3 hari lalu',
      updated5Days: '5 hari lalu',
      colNameAsset: 'NAMA & PENGENAL PASTI ASET',
      colStatusActions: 'STATUS / TINDAKAN',
      synced: 'Disegerak',
      syncNow: 'Segerak Sekarang',
      courseOverviewProforma: 'GAMBARAN KESELURUHAN & PROFORMA',
      inspectDoc: 'Periksa Dokumen',
      downloadFileAction: 'Muat Turun Fail',
      downloadLocalCopy: 'Muat Turun Salinan',
      newBadge: 'BAHARU',
      noFilesInSection: 'Tiada fail boleh dimuat turun di bahagian ini.',
      matchingFiles: '{count} drp {total} fail',
      selectedPrefix: 'Dipilih:',
      downloading: 'Memuat turun...',
      noFilesSelected: 'Tiada fail dipilih. Sila pilih sekurang-kurangnya satu fail.',
      preparing: 'Menyediakan...',
      downloadComplete: '✔ Selesai! ({count} fail disimpan)'
    }
  },
  zh: {
    langLabel: '中文',
    headers: {
      sync: '同步',
      diag: '日志',
      autoTake: '自动签到',
      fullWorkstation: '全屏',
      timetableTitle: '课表',
      materialsTitle: '课件下载',
      preferencesTitle: '设置',
      byCourseFeed: '按课程',
      timelineFeed: '时间轴',
      dueTitle: '待办',
      updatesTitle: '更新',
      calendarTitle: '日历',
      byDate: '日期',
      byCourse: '课程',
      by: '分组:',
      sort: '排序:',
      newest: '最近',
      oldest: '最久远',
      prevDay: '前一天',
      today: '今天',
      nextDay: '后一天',
      prevEvent: '⏮ 上个活动',
      nextEvent: '下个活动 ⏭',
      returnToToday: '返回今天'
    },
    calendarMonth: {
      today: '今天',
      prevMonth: '上个月',
      nextMonth: '下个月',
      eventsThisMonth: '本月 {n} 项',
      eventThisMonth: '本月 {n} 项',
      moreN: '+{n} 更多',
      filterAssign: '作业',
      filterTest: '测验',
      filterAtt: '签到',
      filterNotice: '通知',
      noDeadline: '无截止时间',
      noItems: '无事项',
      itemsOne: '1 项',
      itemsN: '{n} 项',
      selectedDay: '所选日期',
      tomorrow: '明天',
      yesterday: '昨天',
      nothingOnDay: '这一天没有安排。',
      classOne: '1 节课',
      classN: '{n} 节课',
      groupClasses: '课程',
      groupTutorials: '作业',
      groupTests: '测验',
      groupNotices: '通知',
      submit: '提交',
      submitLate: '迟交',
      submitted: '已提交',
      details: '详情',
      view: '查看',
      open: '打开',
      present: '已出勤',
      scheduled: '已安排',
      ended: '已结束'
    },
    tooltips: {
      pref: '设置',
      mat: '课件',
      assign: '作业',
      test: '测验与考试',
      att: '签到',
      notice: '通知',
      due: '待办',
      updates: '更新',
      timeline: '时间轴',
      cal: '日历',
      list: '列表',
      timetable: '课表',
      tipjar: '支持',
      activities: '动态',
      switchToDark: '切换至深色模式',
      switchToLight: '切换至浅色模式'
    },
    dueUpdates: {
      due: '待办',
      updates: '更新',
      courses: '课程',
      allCourses: '全部课程',
      noCourses: '未选课程',
      someCourses: '已选 {n}/{m} 门课程',
      selectAll: '全选',
      clear: '清空',
      board: '看板',
      listDetail: '列表 + 详情',
      byDate: '按日期',
      byCourse: '按课程',
      refresh: '刷新',
      markAllRead: '全部标为已读',
      nothingSynced: '尚未同步数据，请点击同步。',
      sync: '同步',
      noCoursesSelected: '未选择任何课程',
      summaryOpen: '{n} 项待办',
      summaryOverdue: '{n} 项逾期',
      summary24h: '24 小时内截止 {n} 项',
      summaryNew: '{n} 条新通知',
      summarySince: '自上次访问以来',
      summaryAnnouncements: '共 {n} 条公告',
      inMin: '{n} 分钟后',
      inHours: '{n} 小时后',
      inDays: '{n} 天后',
      hoursAgo: '{n} 小时前',
      daysAgo: '{n} 天前',
      overdue: '已逾期',
      thisWeek: '本周',
      later: '稍后',
      noDeadline: '无截止日期',
      done: '已完成',
      nothingDue: '暂无待办事项，已全部完成。',
      nothingHere: '暂无内容',
      pastDeadline: '已过截止时间',
      next7Days: '未来 7 天',
      afterDate: '{d} 之后',
      openEnded: '长期开放',
      assignment: '作业',
      quiz: '测验',
      open: '开放',
      openLink: '打开',
      submitted: '已提交',
      notSubmitted: '未提交',
      notAttempted: '未作答',
      dueLabel: '截止时间',
      timeLeft: '剩余时间',
      status: '状态',
      submitOnSpectrum: '前往 SPeCTRUM 提交',
      openQuiz: '打开测验',
      hideFromDue: '从待办中隐藏',
      maybeOcc: '可能不是你的 OCC',
      maybeOccTitle: '这可能不是 OCC {occ} 的内容',
      maybeOccWhy: '它位于 {section}，紧接在 {owner} 之后。它可能适用于所有人，也可能只适用于这些班级。',
      maybeOccWhyNoSection: '它紧接在 {owner} 之后。它可能适用于所有人，也可能只适用于这些班级。',
      hideIt: '隐藏',
      itsForMe: '这是我的',
      hiddenToast: '已从待办中隐藏。你可以在偏好设置中恢复。',
      keptToast: '已标记为你的。此项目不会再显示该标签。',
      undo: '撤销',
      loadingDescription: '正在加载说明…',
      noDescription: 'SPeCTRUM 上暂无说明',
      signInToRead: '请登录 SPeCTRUM 查看此内容',
      descriptionFailed: '无法加载说明',
      starred: '已加星标',
      newSinceVisit: '自上次访问后的新公告',
      undated: '无日期',
      noUpdates: '暂无公告。',
      today: '今天',
      lecturer: '讲师',
      star: '加星标',
      unstar: '取消星标',
      starHint: '加星标，以免错过',
      starLabel: '星标',
      starredLabel: '已加星标',
      from: '发布者',
      posted: '发布时间',
      forLabel: '适用于',
      loadingBody: '正在加载公告…',
      bodyEmpty: '此公告没有文字内容。',
      bodyFailed: '无法加载此公告。',
      noLink: '此公告没有链接。',
      openOnSpectrum: '在 SPeCTRUM 打开',
      notInList: '该作业目前不在你的截止列表中。',
      subTitle: '你的提交', subChecking: '正在查询 SPeCTRUM…', subNothing: '尚未提交', subDraft: '草稿，尚未提交', subDone: '✓ 已提交评分', subUnsure: '尚未确认', subReopened: '已重新开放',
      subDrop: '将文件拖到这里，或', subChoose: '选择文件', subRemove: '移除', subUndo: '撤销', subNew: '新文件', subOn: '已在 SPeCTRUM', subGoing: '将被移除',
      subMaxFiles: '最多 {n} 个文件', subPerFile: '每个文件 {s}', subTotal: '总计 {s}', subTypes: '接受 {list}', subText: '在线文本',
      subSubmit: '提交', subSaveDraft: '保存草稿', subFinish: '提交评分', subYes: '确认提交', subBack: '返回',
      subAskFiles: '将 {n} 个文件提交到 {title}？', subAskFile: '将 1 个文件提交到 {title}？', subAskText: '将你的文本提交到 {title}？',
      subAskNote: '讲师将看到这些文件。提交后能否修改由 SPeCTRUM 决定。',
      subAskNoteText: '讲师将看到这段文本。提交后能否修改由 SPeCTRUM 决定。',
      subLate: '已过截止时间。', subGroup: '这会更改整个小组的提交。',
      subUploading: '正在上传第 {i} 个，共 {n} 个…', subRemoving: '正在移除…', subSaving: '正在保存…', subConfirming: '正在提交…',
      subClosed: 'SPeCTRUM 目前不接受对此作业的更改。', subUnsupported: '此作业需要在 SPeCTRUM 上提交。', subSignedOut: '你已退出 SPeCTRUM。',
      subSignIn: '登录 SPeCTRUM', subRetry: '重试', subNet: '无法连接 SPeCTRUM。', subSlow: 'SPeCTRUM 响应超时。', subError: 'SPeCTRUM 返回了错误。',
      subNotSent: '没有提交任何内容。{reason}', subDraftOnly: '草稿已保存，但尚未提交。{reason}', subDraftSaved: '草稿已保存，尚未提交。',
      subUnconfirmed: 'SPeCTRUM 尚未确认此次提交。在确定是否送达之前，无法再次提交。请重新检查，或到 SPeCTRUM 查看。',
      subCheckAgain: '重新检查', subNeedsCheck: '请到 SPeCTRUM 核对', subNotThere: '此次提交未送达 SPeCTRUM，可以重新提交。', subDiffers: 'SPeCTRUM 上的内容可能与你发送的不同。重新提交前请先核对。',
      subChangedFiles: '那边有变化的文件：{names}。', subChangedText: '那边现在的文本：{text}', subAskReplace: '这会替换 SPeCTRUM 上现有的文本。', subWaiting: '等待小组成员', subWaitingNote: '你的部分已提交。SPeCTRUM 正在等待其他组员。',
      subChanged: '打开后，SPeCTRUM 上的内容已有变化。请检查后重新提交。',
      subStatement: '请先勾选声明。', subNeedFile: '请添加要提交的文件。', subNoFiles: '此作业不接受文件。', subFolder: '无法添加文件夹，请选择其中的文件。',
      subTextKept: '在线文本带有格式，因此保持原样。请在 SPeCTRUM 上编辑。', subTextFixed: 'SPeCTRUM 上的文本现在带有格式，无法在此替换。',
      subRefType: '{name}：不接受此文件类型（{list}）。', subRefSize: '{name}：超过 {s}。', subRefCount: '{name}：最多只能有 {n} 个文件。', subRefTotal: '{name}：总大小超过 {s}。',
      announcement: '公告'
    },
    cards: {
      today: '今天',
      upcoming: '即将到来',
      ended: '已结束',
      live: '进行中',
      recorded: '已记录',
      locked: '已锁定',
      active: '开放中',
      password: '需密码',
      checkInWindow: '签到窗口',
      sessionEnded: '已结束',
      openSpectrum: '打开 SPeCTRUM ↗',
      checkPortal: '查看门户 ↗',
      takeAttendance: '签到',
      pinRequired: '🔑 输入密码',
      attended: '已签到 ✓',
      present: '✓ 出勤',
      opensAt: '开放时间：',
      tomorrow: '明天',
      inDays: '{d} 天后',
      endedHoursAgo: '{h} 小时前结束',
      endedDaysAgo: '{d} 天前结束',
      leftMin: '剩 {m} 分钟',
      notice: '通知',
      openFull: '全文 →',
      dueInDays: '剩 {d} 天',
      dueInHours: '剩 {h} 小时',
      dueToday: '今天截止',
      dueTomorrow: '明天截止',
      overdueDays: '逾期 {d} 天',
      overdueToday: '今日逾期',
      submit: '提交 →',
      submitLate: '补交 →',
      view: '查看 →',
      viewNotice: '查看通知 →',
      details: '详情 →',
      submitted: '已提交 ✓',
      noDeadline: '无截止',
      items: '{n} 项',
      assignment: '作业',
      deleteAssignmentTip: '非本OCC作业 / 删除作业',
      deleteAttendanceTip: '非本OCC出席 / 删除重复出席',
      semesterRate: '学期出席率',
      takenSessions: '已记录',
      maxAttainable: '最高可达',
      realAttendance: '真实出席率',
      noActToday: '今日暂无安排',
      syncingTitle: '正在同步数据'
    },
    settings: {
      prefPageTitle: '偏好设置',
      prefUnsaved: '有未保存的更改',
      prefAllSaved: '所有更改已保存',
      secCourses: '课程',
      secAttendance: '签到',
      secCalendar: '日历',
      secAppearance: '外观',
      secHidden: '已隐藏项目',
      secAccount: '账户',
      keepAliveTitle: '保持登录 SPeCTRUM',
      keepAliveSub: 'Chrome 打开时保持会话不超时。在共用电脑上请关闭。',
      secStorage: '存储',
      occRowTitle: '我的 OCC 分组',
      occHint: '已从 SPeCTRUM 自动识别。如果你上的是其他分组，可以在此修改。',
      occNoCourses: '首次同步后，课程会显示在这里。',
      occSummaryOne: '{n} 门课程 · OCC {list}',
      occSummaryMany: '{n} 门课程 · OCC {list}',
      btnDetectAgain: '重新识别',
      resetAll: '全部重置',
      resetOccCleared: '已重置所有 OCC 设置！',
      segCode: '课程代码',
      segAcronym: '缩写',
      capsuleStyleRowTitle: '筛选标签',
      capsuleStyleRowDesc: '课程筛选的命名方式，例如 {example}',
      optCapsuleCode: '课程代码 (WIA2001)',
      optCapsuleAcronym: '首字母缩写 (DB)',
      attAutoCheckTitle: '自动签到',
      attAutoCheckSub: '课前 4 分钟唤醒，签到开放期间每 2 分钟检查一次。',
      rescanTitle: '安全复查',
      rescanSub: '课间复查，以防有新增课程。',
      nextCheckPrefix: '下次检查：',
      nextCheckPaused: '已暂停',
      nextCheckOnNext: '下节课时',
      nextCheckRescan: '{when}复查',
      nextCheckClass: '{when}检查课程',
      nextCheckInMin: '{n} 分钟后',
      nextCheckAt: '{time}',
      nextCheckTomorrow: '（明天）',
      every30m: '每 30 分钟',
      every1h: '每 1 小时',
      every2h: '每 2 小时',
      every4h: '每 4 小时 (推荐)',
      every12h: '每 12 小时',
      secWorkCheck: '后台检查',
      workCheckTitle: '检查新作业',
      workCheckSub: '在弹窗关闭时查找新的作业和测验，并通知你。',
      workCheckFreqTitle: '检查频率',
      workCheckFreqSub: '晚上 11 点至早上 7:45 暂停。',
      every3hRec: '每 3 小时 (推荐)',
      every6h: '每 6 小时',
      workCheckLast: '上次检查：{time}',
      workCheckNext: '下次：{time}',
      workCheckNever: '尚未检查',
      workCheckLoggedOut: '上次检查无法登录。请打开 SPeCTRUM 重新登录。',
      workCheckError: '上次检查失败，将在 {time} 重试。',
      workCheckErrorSoon: '上次检查失败，稍后将重试。',
      workCheckPaused: '已暂停',
      workCheckNoCourses: '等待首次同步。',
      workCheckYesterday: '（昨天）',
      howTitle: '工作原理',
      howSub: '自动签到做什么，何时运行',
      sem1Week1Title: '第 1 周开始于',
      sem1Week1Desc: 'UM 默认：2026 年 10 月 5 日（周一）',
      btnResetSem1: '重置',
      timelineFocalTitle: '时间轴高亮位置',
      timelineFocalDesc: '滚动时，日期圆点在屏幕多高处亮起。',
      wallpaperRowTitle: '壁纸',
      wallpaperSub: '选择一张即可开启玻璃效果',
      wallTileNone: '无',
      wallAurora: '极光',
      wallSunset: '日落',
      wallCyber: '赛博',
      wallMinimal: '极简',
      btnUploadPhoto: '上传',
      btnApplyUrl: '使用链接',
      urlPlaceholder: '或粘贴图片链接 (https://…)',
      glassStyleTitle: '玻璃样式',
      glassBlurTitle: '模糊',
      glassTintTitle: '明暗',
      optLiquidGlass: '物理流体玻璃 (边缘折射)',
      optFrostedAcrylic: '磨砂亚克力 (平滑柔和)',
      hiddenAttTitle: '重复的签到时段',
      hiddenAssignTitle: '已排除的作业',
      noneHidden: '无隐藏项',
      nHidden: '已隐藏 {n} 项',
      restoreAll: '全部恢复',
      storageTitle: '已下载数据',
      storageSub: '课程、更新、作业和签到记录。你的设置会保留，下次同步会重新下载。',
      clearCache: '清除缓存',
      cacheCleared: '已清除',
      savePreferences: '保存设置'
    },
    timetable: {
      mainTitle: '课表',
      term: '学年:',
      sem: '学期:',
      semSpecial: '特别',
      contactSessions: '{n} 节课',
      singleContactSession: '1 节课',
      fit: '适应',
      expand: '展开',
      fitTitle: '将整个课表适应一屏',
      expandTitle: '以原始大小显示课表',
      addEvent: '添加活动',
      export: '导出',
      addClass: '添加课程',
      exportCsv: '导出 CSV',
      exportPng: '导出 PNG',
      exportPdf: '导出 PDF',
      academicWk: '教学周',
      timeMyt: '时间 (MYT)',
      today: '今天',
      addLocation: '+ 添加地点',
      editSession: '✏️ 编辑课程',
      deleteClass: '删除课程',
      deleteConfirm: '确定要从课表中删除 {course} 吗？',
      restoreDeleted: '↺ 已隐藏 {n} 节课 (恢复)',
      restoreConfirm: '确定要恢复 {n} 节已删除的课程回课表吗？',
      resetOverrides: '重置更改',
      venuePlaceholder: '+ 添加地点',
      noSessionsFound: '未找到课表安排',
      noSessionsSub: '已选课程的考勤与课表安排将自动显示在此处。',
      week: '周:',
      weekOf: '{n} / {total}',
      badgeBreak: '假期',
      badgeRevision: '复习',
      badgeExams: '考试',
      badgeOrientation: '迎新',
      periodMidBreak: '期中假期',
      periodRevision: '复习周',
      periodExams: '期末考试',
      periodSemBreak: '学期假期',
      periodOrientation: '迎新周',
      periodIfest: 'UM iFest',
      bannerResume: '本周无课。{date} 恢复上课。',
      bannerExamsStart: '期末考试于 {date} 开始。',
      bannerExamsRange: '{start} 至 {end}。无课。',
      bannerNextSem: '第二学期于 {date} 开始。',
      bannerNextSemI: '第一学期于 {date} 开始。',
      bannerLecturesStart: '{date} 开始上课。',
      bannerIfest: '{start} 至 {end} 无课。'
    },
    materials: {
      searchPlaceholder: '搜索文件...',
      all: '全部',
      sortName: '排序：名称 (A-Z)',
      sortMoodle: '排序：默认',
      expandAll: '展开全部',
      collapseAll: '折叠全部',
      rescan: '重新扫描',
      selectedFiles: '已选：{n} 个文件',
      selectAll: '全选',
      deselectAll: '全不选',
      clearSelection: '清空选择',
      markSynced: '全部标为已同步',
      downloadZip: '下载所选 (.zip)',
      downloadCoursePack: '下载整门课件 (.zip)',
      fileSingle: '个文件',
      filePlural: '个文件',
      docDetails: '文档详情',
      preview: '预览',
      fullReader: '全屏阅读',
      expand: '全屏',
      collapse: '退出全屏',
      downloadFile: '下载本地副本 (.pdf)',
      loadingPreview: '正在加载预览...',
      noCoursesSynced: '暂未同步课程',
      noCoursesSub: '点击上方“重新扫描”同步课件资料。',
      rescanMaterials: '↻ 重新扫描',
      noFilesFound: '本课程暂无课件。',
      scanningContents: '正在扫描课件...',
      noCoursesFound: '未找到课程',
      loginPrompt: '请确保已登录 spectrum.um.edu.my，然后点击重新扫描。',
      rescanCoursesBtn: '↻ 重新扫描',
      discoveringCourses: '正在检索已注册课程...',
      step1Of2: '第 1 步 (共 2 步)：发现课程',
      rescanningTitle: '重新扫描课程',
      fetchingTitle: '获取课件资料',
      scanComplete: '扫描完成',
      scanSuccess: '✔ 全部 {c} 门课程和 {f} 个文件已索引！',
      completedCount: '已完成 {c} / {c}',
      updated2Hours: '2 小时前',
      updatedYesterday: '昨天',
      updated3Days: '3 天前',
      updated5Days: '5 天前',
      colNameAsset: '名称与课件标识',
      colStatusActions: '状态 / 操作',
      synced: '已同步',
      syncNow: '立即同步',
      courseOverviewProforma: '课程概览与教学大纲',
      inspectDoc: '查看文档',
      downloadFileAction: '下载文件',
      downloadLocalCopy: '下载本地副本',
      newBadge: '最新',
      noFilesInSection: '本章节暂无可下载文件。',
      matchingFiles: '{count} / {total} 个文件',
      selectedPrefix: '已选：',
      downloading: '正在下载...',
      noFilesSelected: '未选择任何文件。请勾选至少一个文件后再下载。',
      preparing: '准备中...',
      downloadComplete: '✔ 下载完成！（已保存 {count} 个文件）'
    }
  }
};

let currentLang = 'en';

function t(section, key, params = {}) {
  const dict = I18N[currentLang] || I18N.en;
  let text = (dict[section] && dict[section][key]) || (I18N.en[section] && I18N.en[section][key]) || key;
  for (const [k, v] of Object.entries(params)) {
    text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), () => String(v));
  }
  return text;
}

function formatMonthYearHeading(d) {
  const dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt.getTime())) return '';
  if (currentLang === 'zh') {
    return `${dt.getFullYear()}年 ${dt.getMonth() + 1}月`;
  }
  if (currentLang === 'bm') {
    const monthNamesBm = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];
    return `${monthNamesBm[dt.getMonth()]} ${dt.getFullYear()}`;
  }
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
}

function formatTimetableSemValue(semType) {
  const raw = String(semType || '').trim();
  const key = raw.toUpperCase();
  if (key === 'SEM I') return 'I';
  if (key === 'SEM II') return 'II';
  if (key === 'SPECIAL SEM') return t('timetable', 'semSpecial');
  return raw;
}

function updateTimetableTranslations() {
  const termLabel = document.getElementById('tt-term-label');
  if (termLabel) termLabel.textContent = t('timetable', 'term');

  const semLabel = document.getElementById('tt-sem-label');
  if (semLabel) semLabel.textContent = t('timetable', 'sem');

  // Fit / Expand label, icon state and tooltip follow the current mode
  if (typeof updateOnePageButtonUI === 'function') updateOnePageButtonUI();

  const addEventLabel = t('timetable', 'addEvent');
  const btnAddEvent = document.getElementById('btn-add-tt-session');
  if (btnAddEvent) btnAddEvent.setAttribute('aria-label', addEventLabel);
  const fabTip = document.getElementById('tt-fab-tip');
  if (fabTip) fabTip.textContent = addEventLabel;

  const emptyAddSpan = document.querySelector('#btn-empty-add-tt-session span');
  if (emptyAddSpan) emptyAddSpan.textContent = '+ ' + addEventLabel;

  const exportLabel = document.getElementById('btn-tt-export-label');
  if (exportLabel) exportLabel.textContent = t('timetable', 'export');

  const btnCsv = document.getElementById('btn-export-timetable-csv');
  if (btnCsv) {
    const span = btnCsv.querySelector('span');
    if (span) span.textContent = t('timetable', 'exportCsv');
  }

  const btnPng = document.getElementById('btn-export-timetable-png');
  if (btnPng) {
    const span = btnPng.querySelector('span');
    if (span) span.textContent = t('timetable', 'exportPng');
  }

  const btnPdf = document.getElementById('btn-export-timetable-pdf');
  if (btnPdf) {
    const span = btnPdf.querySelector('span');
    if (span) span.textContent = t('timetable', 'exportPdf');
  }

  const acadYearEl = document.getElementById('tt-header-acad-year');
  const semTypeEl = document.getElementById('tt-header-sem-type');
  const termFn = (typeof detectActualAcademicTerm === 'function')
    ? detectActualAcademicTerm
    : ((typeof window !== 'undefined' && typeof window.detectActualAcademicTerm === 'function') ? window.detectActualAcademicTerm : null);
  const umFn = (typeof getUmAcademicInfo === 'function')
    ? getUmAcademicInfo
    : ((typeof window !== 'undefined' && typeof window.getUmAcademicInfo === 'function') ? window.getUmAcademicInfo : null);
  const termInfo = termFn ? termFn(new Date()) : (umFn ? umFn(new Date()) : { academicYear: '2026/2027', semType: 'SEM I' });
  const pillCal = (typeof UmAcademicCalendar !== 'undefined') ? UmAcademicCalendar.on(new Date()) : null;
  if (pillCal) {
    if (acadYearEl) acadYearEl.textContent = pillCal.session;
    if (semTypeEl) semTypeEl.textContent = formatTimetableSemValue(pillCal.semester === 'II' ? 'SEM II' : 'SEM I');
  } else {
    if (acadYearEl && termInfo.academicYear) acadYearEl.textContent = termInfo.academicYear;
    if (semTypeEl && termInfo.semType) semTypeEl.textContent = formatTimetableSemValue(termInfo.semType);
  }

  // WEEK badge: only while today is inside UM's hardcoded calendar
  const weekBadge = document.getElementById('tt-week-badge');
  if (weekBadge) {
    const weekCal = (typeof UmAcademicCalendar !== 'undefined') ? UmAcademicCalendar.on(new Date()) : null;
    if (!weekCal) {
      weekBadge.hidden = true;
    } else {
      const weekValueByKind = {
        'mid-break': 'badgeBreak',
        'semester-break': 'badgeBreak',
        'revision': 'badgeRevision',
        'exams': 'badgeExams',
        'orientation': 'badgeOrientation'
      };
      const weekLabelEl = document.getElementById('tt-week-label');
      const weekValueEl = document.getElementById('tt-header-week');
      if (weekLabelEl) weekLabelEl.textContent = t('timetable', 'week');
      if (weekValueEl) {
        weekValueEl.textContent = weekCal.week !== null
          ? t('timetable', 'weekOf', { n: weekCal.week, total: weekCal.weeksInSemester })
          : (weekValueByKind[weekCal.kind] ? t('timetable', weekValueByKind[weekCal.kind]) : '');
      }
      weekBadge.hidden = false;
    }
  }

  const countEl = document.getElementById('timetable-session-count');
  if (countEl && typeof extractWeeklyTimetableSessions === 'function') {
    const sessCount = extractWeeklyTimetableSessions().length;
    countEl.textContent = sessCount === 1
      ? t('timetable', 'singleContactSession')
      : t('timetable', 'contactSessions').replace('{n}', sessCount);
  }

  const btnDelLoc = document.getElementById('btn-delete-tt-location');
  if (btnDelLoc) btnDelLoc.textContent = t('timetable', 'deleteClass') || 'Delete Class';

  const btnResetOvr = document.getElementById('btn-reset-tt-session-overrides');
  if (btnResetOvr) btnResetOvr.textContent = t('timetable', 'resetOverrides') || 'Reset Overrides';

  const btnDelManual = document.getElementById('btn-delete-tt-manual');
  if (btnDelManual) btnDelManual.textContent = t('timetable', 'deleteClass') || 'Delete Class';

  if (typeof timetableRenderPeriodBanner === 'function') timetableRenderPeriodBanner();
}
window.updateTimetableTranslations = updateTimetableTranslations;
window.formatMonthYearHeading = formatMonthYearHeading;

function updateSidebarLabels() {
  const map = {
    'rail-btn-pref': t('tooltips', 'pref'),
    'rail-btn-mat': t('tooltips', 'mat'),
    'rail-toggle-assign': t('tooltips', 'assign'),
    'rail-toggle-test': t('tooltips', 'test'),
    'rail-toggle-att': t('tooltips', 'att'),
    'rail-toggle-notice': t('tooltips', 'notice'),
    'rail-mode-due': t('tooltips', 'due'),
    'rail-mode-calendar': t('tooltips', 'cal'),
    'rail-mode-updates': t('tooltips', 'updates'),
    'rail-mode-timetable': t('tooltips', 'timetable')
  };
  for (const [id, text] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el) {
      const label = el.querySelector('.rail-expand-label');
      if (label) label.textContent = text;
      el.setAttribute('aria-label', text);
      el.removeAttribute('title');
      el.removeAttribute('data-tooltip');
      delete el.dataset.tooltip;
    }
  }

  const dockNotice = document.getElementById('dock-btn-notice');
  if (dockNotice) dockNotice.dataset.tooltip = `[ ${t('tooltips', 'notice')} ]`;
  const dockTutorial = document.getElementById('dock-btn-tutorial');
  if (dockTutorial) dockTutorial.dataset.tooltip = `[ ${t('tooltips', 'assign')} ]`;
  const dockTest = document.getElementById('dock-btn-test');
  if (dockTest) dockTest.dataset.tooltip = `[ ${t('tooltips', 'test')} ]`;
  const dockAtt = document.getElementById('dock-btn-attendance');
  if (dockAtt) dockAtt.dataset.tooltip = `[ ${t('tooltips', 'att')} ]`;
}

function updatePreferencesTranslations() {
  const prefTab = document.getElementById('tab-filters');
  if (!prefTab) return;

  const setText = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t('settings', key);
  };
  [
    ['pref-page-title', 'prefPageTitle'],
    ['pref-sec-courses', 'secCourses'],
    ['pref-sec-work-check', 'secWorkCheck'],
    ['pref-work-check-title', 'workCheckTitle'],
    ['pref-work-check-sub', 'workCheckSub'],
    ['pref-work-check-freq-title', 'workCheckFreqTitle'],
    ['pref-work-check-freq-sub', 'workCheckFreqSub'],
    ['pref-sec-attendance', 'secAttendance'],
    ['pref-sec-calendar', 'secCalendar'],
    ['pref-sec-appearance', 'secAppearance'],
    ['pref-sec-hidden', 'secHidden'],
    ['pref-sec-account', 'secAccount'],
    ['pref-keepalive-title', 'keepAliveTitle'],
    ['pref-keepalive-sub', 'keepAliveSub'],
    ['pref-sec-storage', 'secStorage'],
    ['pref-occ-title', 'occRowTitle'],
    ['pref-occ-hint', 'occHint'],
    ['btn-autodetect-all-occ', 'btnDetectAgain'],
    ['btn-reset-all-occ', 'resetAll'],
    ['pref-seg-code', 'segCode'],
    ['pref-seg-acronym', 'segAcronym'],
    ['pref-capsule-title', 'capsuleStyleRowTitle'],
    ['pref-auto-att-title', 'attAutoCheckTitle'],
    ['pref-auto-att-sub', 'attAutoCheckSub'],
    ['pref-rescan-title', 'rescanTitle'],
    ['pref-rescan-sub', 'rescanSub'],
    ['pref-next-check-prefix', 'nextCheckPrefix'],
    ['pref-how-title', 'howTitle'],
    ['pref-how-sub', 'howSub'],
    ['pref-sem-start-title', 'sem1Week1Title'],
    ['pref-sem-start-desc', 'sem1Week1Desc'],
    ['btn-reset-sem-start', 'btnResetSem1'],
    ['pref-focal-title', 'timelineFocalTitle'],
    ['pref-focal-sub', 'timelineFocalDesc'],
    ['pref-wallpaper-title', 'wallpaperRowTitle'],
    ['pref-wallpaper-sub', 'wallpaperSub'],
    ['btn-apply-bg-url', 'btnApplyUrl'],
    ['pref-glass-style-title', 'glassStyleTitle'],
    ['pref-glass-blur-title', 'glassBlurTitle'],
    ['pref-glass-tint-title', 'glassTintTitle'],
    ['pref-hidden-att-title', 'hiddenAttTitle'],
    ['pref-hidden-assign-title', 'hiddenAssignTitle'],
    ['btn-restore-all-att', 'restoreAll'],
    ['btn-restore-all-assign', 'restoreAll'],
    ['pref-storage-title', 'storageTitle'],
    ['pref-storage-sub', 'storageSub']
  ].forEach(([id, key]) => setText(id, key));
  if (typeof renderNextCheckLabel === 'function') renderNextCheckLabel();
  if (typeof renderWorkCheckStatus === 'function') renderWorkCheckStatus();

  // The cleared toast shares its element with the auto-detect messages, so only refresh it while hidden.
  const resetToast = document.getElementById('reset-occ-status');
  if (resetToast && resetToast.style.display === 'none') resetToast.textContent = t('settings', 'resetOccCleared');

  const btnModalAuto = document.getElementById('btn-modal-autodetect-occ');
  if (btnModalAuto) {
    btnModalAuto.textContent = (currentLang === 'zh') ? '⚡ 自动识别我的 OCC' : ((currentLang === 'bm') ? '⚡ Kesan Automatik OCC' : '⚡ Auto-Detect My OCCs');
  }

  const tileNames = [
    ['#btn-remove-custom-bg .pref-wall-name', 'wallTileNone'],
    ['.pref-wall-tile[data-preset="aurora"] .pref-wall-name', 'wallAurora'],
    ['.pref-wall-tile[data-preset="sunset"] .pref-wall-name', 'wallSunset'],
    ['.pref-wall-tile[data-preset="cyber"] .pref-wall-name', 'wallCyber'],
    ['.pref-wall-tile[data-preset="minimal"] .pref-wall-name', 'wallMinimal'],
    ['label[for="input-custom-bg-file"] .pref-wall-name', 'btnUploadPhoto']
  ];
  tileNames.forEach(([selector, key]) => {
    const el = prefTab.querySelector(selector);
    if (el) el.textContent = t('settings', key);
  });
  const urlInput = document.getElementById('input-custom-bg-url');
  if (urlInput) urlInput.placeholder = t('settings', 'urlPlaceholder');

  const selInterval = document.getElementById('sel-attendance-interval');
  if (selInterval && selInterval.options) {
    ['every30m', 'every1h', 'every2h', 'every4h', 'every12h'].forEach((key, i) => {
      if (selInterval.options[i]) selInterval.options[i].textContent = t('settings', key);
    });
  }
  const selWorkInterval = document.getElementById('sel-work-check-interval');
  if (selWorkInterval && selWorkInterval.options) {
    ['every1h', 'every2h', 'every3hRec', 'every6h'].forEach((key, i) => {
      if (selWorkInterval.options[i]) selWorkInterval.options[i].textContent = t('settings', key);
    });
  }
  const selCapsule = document.getElementById('sel-course-capsule-style');
  if (selCapsule && selCapsule.options) {
    if (selCapsule.options[0]) selCapsule.options[0].textContent = t('settings', 'optCapsuleCode');
    if (selCapsule.options[1]) selCapsule.options[1].textContent = t('settings', 'optCapsuleAcronym');
  }
  const selStyle = document.getElementById('sel-glass-effect-style');
  if (selStyle && selStyle.options) {
    if (selStyle.options[0]) selStyle.options[0].textContent = t('settings', 'optLiquidGlass');
    if (selStyle.options[1]) selStyle.options[1].textContent = t('settings', 'optFrostedAcrylic');
  }

  const clearSpan = document.querySelector('#btn-clear-cache span');
  if (clearSpan) clearSpan.textContent = t('settings', 'clearCache');
  const saveSpan = document.querySelector('#btn-save-settings span');
  if (saveSpan) saveSpan.textContent = t('settings', 'savePreferences');

  if (typeof popupRenderHiddenAttendanceSettings === 'function') popupRenderHiddenAttendanceSettings();
  if (typeof popupRenderHiddenAssignmentSettings === 'function') popupRenderHiddenAssignmentSettings();

  if (typeof prefSyncCapsuleSegment === 'function') prefSyncCapsuleSegment();
  if (typeof prefUpdateOccSummary === 'function') prefUpdateOccSummary();
  if (typeof prefSetUnsaved === 'function') prefSetUnsaved(hasUnsavedPreferences);
}

function updateMaterialsTranslations() {
  const searchInput = document.getElementById('filter-search-input');
  if (searchInput) searchInput.placeholder = t('materials', 'searchPlaceholder');

  const allPill = document.querySelector('.mat-ext-pill[data-ext="ALL"]');
  if (allPill) allPill.textContent = t('materials', 'all');

  const sortSelect = document.getElementById('mat-sort-select');
  if (sortSelect && sortSelect.options) {
    if (sortSelect.options[0]) sortSelect.options[0].textContent = t('materials', 'sortName');
    if (sortSelect.options[1]) sortSelect.options[1].textContent = t('materials', 'sortMoodle');
  }

  if (typeof updateExpandAllButtonState === 'function') {
    updateExpandAllButtonState();
  } else if (typeof window !== 'undefined' && typeof window.updateExpandAllButtonState === 'function') {
    window.updateExpandAllButtonState();
  } else {
    const expandLabel = document.getElementById('btn-toggle-expand-label');
    if (expandLabel) {
      const isExpanded = document.getElementById('btn-toggle-expand-all')?.classList.contains('all-expanded');
      expandLabel.textContent = isExpanded ? t('materials', 'collapseAll') : t('materials', 'expandAll');
    }
  }

  const rescanLabel = document.getElementById('btn-rescan-label');
  if (rescanLabel) rescanLabel.textContent = t('materials', 'rescan');

  if (typeof window !== 'undefined' && typeof window.updateSelectAllButtonState === 'function') {
    window.updateSelectAllButtonState();
  } else {
    const selectAllLabel = document.getElementById('btn-select-all-label');
    if (selectAllLabel) {
      const isAllSelected = document.getElementById('btn-select-all')?.classList.contains('all-selected');
      selectAllLabel.textContent = isAllSelected ? t('materials', 'deselectAll') : t('materials', 'selectAll');
    }
  }

  const downloadText = document.getElementById('btn-download-text');
  if (downloadText) downloadText.textContent = t('materials', 'downloadZip');

  const inspTitle = document.querySelector('.inspector-title');
  if (inspTitle) inspTitle.textContent = t('materials', 'docDetails');

  const previewLabel = document.querySelector('.insp-preview-tab-label span');
  if (previewLabel) previewLabel.textContent = t('materials', 'preview');

  const fullReaderBtn = document.getElementById('insp-open-reader-btn');
  if (fullReaderBtn) {
    const span = fullReaderBtn.querySelector('span');
    if (span) span.textContent = t('materials', 'fullReader');
  }

  const expandTextEl = document.getElementById('insp-expand-btn-text');
  if (expandTextEl) {
    const layout = document.querySelector('.materials-workspace-layout');
    const isFull = layout ? layout.classList.contains('is-inspector-full') : false;
    expandTextEl.textContent = isFull ? t('materials', 'collapse') : t('materials', 'expand');
  }

  const inspDownloadText = document.getElementById('insp-download-text');
  if (inspDownloadText) inspDownloadText.textContent = t('materials', 'downloadFile');

  // Dynamic Materials Table & Row Elements Translations
  document.querySelectorAll('.col-head-name').forEach(el => {
    el.textContent = t('materials', 'colNameAsset');
  });
  document.querySelectorAll('.col-head-status').forEach(el => {
    el.textContent = t('materials', 'colStatusActions');
  });
  document.querySelectorAll('.status-synced-pill').forEach(el => {
    el.innerHTML = `<svg class="icon-svg" viewBox="0 0 24 24" style="width:12px;height:12px;stroke:#16A34A;fill:none;stroke-width:2.5;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> ${t('materials', 'synced')}`;
  });
  document.querySelectorAll('.btn-sync-now').forEach(el => {
    el.textContent = `⚡ ${t('materials', 'syncNow')}`;
  });
  document.querySelectorAll('.btn-inspect-file').forEach(el => {
    el.title = t('materials', 'inspectDoc');
  });
  document.querySelectorAll('.btn-single-download').forEach(el => {
    el.title = t('materials', 'downloadFileAction');
  });
  document.querySelectorAll('.file-new-badge').forEach(el => {
    el.textContent = t('materials', 'newBadge');
  });
  document.querySelectorAll('.btn-download-pack').forEach(btn => {
    btn.title = t('materials', 'downloadCoursePack');
    const s = btn.querySelector('span');
    if (s) s.textContent = t('materials', 'downloadCoursePack');
  });

  const selPrefix = document.getElementById('lbl-mat-selected-prefix');
  if (selPrefix) selPrefix.textContent = t('materials', 'selectedPrefix');

  if (typeof updateAllCounts === 'function') {
    updateAllCounts();
  } else if (typeof window !== 'undefined' && typeof window.updateAllCounts === 'function') {
    window.updateAllCounts();
  }
}

function updateHeaderTranslations() {
  updateTimetableTranslations();
  const syncBtn = document.getElementById('btn-fulltab-sync');
  if (syncBtn) {
    const s = syncBtn.querySelector('span');
    if (s) s.textContent = t('headers', 'sync');
  }

  const diagBtn = document.getElementById('btn-fulltab-diag');
  if (diagBtn) {
    const s = diagBtn.querySelector('span');
    if (s) s.textContent = t('headers', 'diag');
  }

  const autoTakeText = document.getElementById('btn-fulltab-quick-auto-take-text');
  if (autoTakeText) autoTakeText.textContent = t('headers', 'autoTake');

  const popupSyncLabel = document.getElementById('btn-refresh-activities-label');
  if (popupSyncLabel) popupSyncLabel.textContent = t('headers', 'sync');

  const popupOpenTab = document.getElementById('btn-open-tab');
  if (popupOpenTab) {
    const s = popupOpenTab.querySelector('span');
    if (s) s.textContent = t('headers', 'fullWorkstation');
  }

  // Update Theme Switch Tooltips
  const isThemeDark = currentTheme === 'dark';
  const themeTooltipText = isThemeDark ? t('tooltips', 'switchToLight') : t('tooltips', 'switchToDark');
  document.querySelectorAll('.theme-switch-btn').forEach(btn => {
    btn.title = themeTooltipText || (isThemeDark ? 'Switch to Light Mode' : 'Switch to Dark Mode');
  });
  document.querySelectorAll('.theme-mode-btn').forEach(btn => {
    const mode = btn.dataset.themeMode;
    if (mode === 'light') btn.title = 'Swiss Light Mode';
    else if (mode === 'dark') btn.title = 'Obsidian Dark Mode';
    else if (mode === 'glass') btn.title = 'Liquid Glassmorphism Mode';
  });

  const tabActs = document.querySelector('.primary-tab-btn[data-tab="tab-activities"]');
  if (tabActs) tabActs.textContent = t('tooltips', 'activities');
  const tabTt = document.querySelector('.primary-tab-btn[data-tab="tab-timetable"]');
  if (tabTt) tabTt.textContent = t('tooltips', 'timetable');
  const tabMat = document.querySelector('.primary-tab-btn[data-tab="tab-materials"]');
  if (tabMat) tabMat.textContent = t('tooltips', 'mat');
  const tabPref = document.querySelector('.primary-tab-btn[data-tab="tab-filters"]');
  if (tabPref) tabPref.textContent = t('tooltips', 'pref');
  const tabSupp = document.querySelector('.primary-tab-btn[data-tab="tab-support"]');
  if (tabSupp) tabSupp.textContent = t('tooltips', 'tipjar');

  const labelGroup = document.getElementById('label-fulllist-grouping') || document.querySelector('#fulllist-grouping-toggle .label');
  if (labelGroup) labelGroup.textContent = t('headers', 'by');
  const labelSort = document.getElementById('label-fulllist-sorting') || document.querySelector('#fulllist-sorting-toggle .label');
  if (labelSort) labelSort.textContent = t('headers', 'sort');

  const btnGroupDate = document.getElementById('btn-fulllist-group-date');
  if (btnGroupDate) btnGroupDate.textContent = t('headers', 'byDate');
  const btnGroupCourse = document.getElementById('btn-fulllist-group-course');
  if (btnGroupCourse) btnGroupCourse.textContent = t('headers', 'byCourse');
  const btnSortNewest = document.getElementById('btn-fulllist-sort-newest');
  if (btnSortNewest) btnSortNewest.textContent = t('headers', 'newest');
  const btnSortOldest = document.getElementById('btn-fulllist-sort-oldest');
  if (btnSortOldest) btnSortOldest.textContent = t('headers', 'oldest');

  const popupSortNewest = document.getElementById('btn-sort-newest');
  if (popupSortNewest) popupSortNewest.textContent = t('headers', 'newest');
  const popupSortOldest = document.getElementById('btn-sort-oldest');
  if (popupSortOldest) popupSortOldest.textContent = t('headers', 'oldest');

  const courseCountLabel = document.getElementById('fulllist-course-count-label') || document.querySelector('#fulllist-side-course-pane .sticky-date-month');
  if (courseCountLabel) {
    courseCountLabel.textContent = currentLang === 'zh' ? '个课程' : (currentLang === 'bm' ? 'KURSUS' : 'COURSES');
  }
  const courseItemsEl = document.getElementById('fulllist-course-items-count');
  if (courseItemsEl && courseItemsEl.textContent) {
    const numMatch = courseItemsEl.textContent.match(/\d+/);
    if (numMatch) {
      const num = numMatch[0];
      courseItemsEl.textContent = currentLang === 'zh'
        ? `${num} 个活动`
        : (currentLang === 'bm' ? `${num} Aktiviti` : `${num} Activities`);
    }
  }

  const btnPrev = document.getElementById('fulllist-side-prev');
  if (btnPrev) {
    const s = btnPrev.querySelector('.side-btn-text');
    if (s) s.textContent = t('headers', 'prevDay');
  }
  const btnToday = document.getElementById('fulllist-side-today');
  if (btnToday) {
    const s = btnToday.querySelector('.side-btn-text');
    if (s) s.textContent = t('headers', 'today');
  }
  const btnNext = document.getElementById('fulllist-side-next');
  if (btnNext) {
    const s = btnNext.querySelector('.side-btn-text');
    if (s) s.textContent = t('headers', 'nextDay');
  }
  const btnPrevAct = document.getElementById('fulllist-side-prev-act');
  if (btnPrevAct) btnPrevAct.textContent = t('headers', 'prevEvent');
  const btnNextAct = document.getElementById('fulllist-side-next-act');
  if (btnNextAct) btnNextAct.textContent = t('headers', 'nextEvent');

  const calTodayBtn = document.getElementById('btn-cal-today');
  if (calTodayBtn) calTodayBtn.textContent = t('headers', 'today');

  const calWeekdays = document.querySelectorAll('#cal-weekdays-header .cal-weekday-cell');
  if (calWeekdays && calWeekdays.length === 7) {
    const daysEn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const daysBm = ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'];
    const daysZh = ['一', '二', '三', '四', '五', '六', '日'];
    const days = (currentLang === 'zh') ? daysZh : ((currentLang === 'bm') ? daysBm : daysEn);
    calWeekdays.forEach((cell, idx) => {
      if (days[idx]) cell.textContent = days[idx];
    });
  }

  const miniWeekdays = document.querySelectorAll('.mini-cal-day-headers span');
  if (miniWeekdays && miniWeekdays.length === 7) {
    const mDaysEn = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const mDaysBm = ['I', 'S', 'R', 'K', 'J', 'S', 'A'];
    const mDaysZh = ['一', '二', '三', '四', '五', '六', '日'];
    const mDays = (currentLang === 'zh') ? mDaysZh : ((currentLang === 'bm') ? mDaysBm : mDaysEn);
    miniWeekdays.forEach((cell, idx) => {
      if (mDays[idx]) cell.textContent = mDays[idx];
    });
  }

  // Update Mini-Calendar Legend
  const legendToday = document.getElementById('btn-mini-cal-today');
  if (legendToday) {
    const rectSpan = legendToday.querySelector('.legend-rect');
    const rectHtml = rectSpan ? rectSpan.outerHTML : '<span class="legend-rect rect-today"></span>';
    legendToday.innerHTML = rectHtml + (currentLang === 'zh' ? '今日' : (currentLang === 'bm' ? 'Hari Ini' : 'Today'));
  }
  const legendItems = document.querySelectorAll('#mini-cal-legend .legend-item:not(.legend-today-btn)');
  if (legendItems && legendItems.length >= 4) {
    const dotNotice = legendItems[0].querySelector('.legend-dot');
    const dotTutorial = legendItems[1].querySelector('.legend-dot');
    const dotTest = legendItems[2].querySelector('.legend-dot');
    const dotAtt = legendItems[3].querySelector('.legend-dot');
    legendItems[0].innerHTML = (dotNotice ? dotNotice.outerHTML : '<span class="legend-dot dot-notice"></span>') + (currentLang === 'zh' ? '通知' : (currentLang === 'bm' ? 'Notis' : 'Notice'));
    legendItems[1].innerHTML = (dotTutorial ? dotTutorial.outerHTML : '<span class="legend-dot dot-tutorial"></span>') + (currentLang === 'zh' ? '作业' : (currentLang === 'bm' ? 'Tugasan' : 'Tutorial'));
    legendItems[2].innerHTML = (dotTest ? dotTest.outerHTML : '<span class="legend-dot dot-test"></span>') + (currentLang === 'zh' ? '测验' : (currentLang === 'bm' ? 'Ujian' : 'Test'));
    legendItems[3].innerHTML = (dotAtt ? dotAtt.outerHTML : '<span class="legend-dot dot-attendance"></span>') + (currentLang === 'zh' ? '签到' : (currentLang === 'bm' ? 'Kehadiran' : 'Attendance'));
  } else if (legendItems && legendItems.length >= 3) {
    const dotNotice = legendItems[0].querySelector('.legend-dot');
    const dotTutorial = legendItems[1].querySelector('.legend-dot');
    const dotAtt = legendItems[2].querySelector('.legend-dot');
    legendItems[0].innerHTML = (dotNotice ? dotNotice.outerHTML : '<span class="legend-dot dot-notice"></span>') + (currentLang === 'zh' ? '通知' : (currentLang === 'bm' ? 'Notis' : 'Notice'));
    legendItems[1].innerHTML = (dotTutorial ? dotTutorial.outerHTML : '<span class="legend-dot dot-tutorial"></span>') + (currentLang === 'zh' ? '作业' : (currentLang === 'bm' ? 'Tugasan' : 'Tutorial'));
    legendItems[2].innerHTML = (dotAtt ? dotAtt.outerHTML : '<span class="legend-dot dot-attendance"></span>') + (currentLang === 'zh' ? '签到' : (currentLang === 'bm' ? 'Kehadiran' : 'Attendance'));
  }

  // Update sub-tabs in popup subtoolbar
  const pillNotice = document.querySelector('.radio-pill-btn[data-sub="sub-announcements"] span:first-child');
  if (pillNotice) pillNotice.textContent = t('cards', 'notice');
  const pillTutorial = document.querySelector('.radio-pill-btn[data-sub="sub-assignments"] span:first-child');
  if (pillTutorial) pillTutorial.textContent = t('tooltips', 'assign');
  const pillTest = document.querySelector('.radio-pill-btn[data-sub="sub-tests"] span:first-child');
  if (pillTest) pillTest.textContent = (currentLang === 'zh' ? '测验' : (currentLang === 'bm' ? 'Ujian' : 'Test'));
  const pillAtt = document.querySelector('.radio-pill-btn[data-sub="sub-attendance"] span:first-child');
  if (pillAtt) pillAtt.textContent = t('tooltips', 'att');
}

window.t = t;
window.I18N = I18N;
window.setAppLanguage = setAppLanguage;
try {
  Object.defineProperty(window, 'currentLang', {
    get: () => currentLang,
    set: (v) => { currentLang = v; },
    configurable: true
  });
} catch (e) {
  window.currentLang = currentLang;
}

function setAppLanguage(lang, broadcast = true) {
  if (!['en', 'bm', 'zh'].includes(lang)) lang = 'en';
  currentLang = lang;

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ appLanguage: lang });
    if (broadcast && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'LANGUAGE_CHANGED', lang });
      } catch (e) {}
    }
  }

  document.querySelectorAll('.rail-lang-btn, .popup-lang-btn, .lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lang === lang);
  });

  updateSidebarLabels();
  updateHeaderTranslations();
  updatePreferencesTranslations();
  updateMaterialsTranslations();
  if (typeof updateGlassTunerTranslations === 'function') {
    updateGlassTunerTranslations();
  }

  if (typeof window.onLanguageChange === 'function') {
    try {
      window.onLanguageChange();
    } catch (e) {
      console.error('[i18n] UI refresh error:', e);
    }
  }
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'LANGUAGE_CHANGED' && msg.lang && msg.lang !== currentLang) {
      setAppLanguage(msg.lang, false);
    }
  });
}
