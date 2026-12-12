// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Centralized Grouping Mode Controller (By Date vs By Course across Popup & Full Tab)
  function setGroupingMode(mode) {
    currentActivitiesMode = (mode === 'bycourse' || mode === 'course') ? 'bycourse' : 'timeline';
    fullListGroupingMode = (currentActivitiesMode === 'bycourse') ? 'course' : 'date';
    chrome.storage.local.set({
      cachedActivitiesMode: currentActivitiesMode,
      cachedFullListGroupingMode: fullListGroupingMode
    }).catch(() => {});

    // Update popup toggle buttons
    const bDate = document.getElementById('btn-group-date');
    const bCourse = document.getElementById('btn-group-course');
    if (bDate) bDate.classList.toggle('active', currentActivitiesMode === 'timeline');
    if (bCourse) bCourse.classList.toggle('active', currentActivitiesMode === 'bycourse');

    // Update fulltab toggle buttons
    const fDate = document.getElementById('btn-fulllist-group-date');
    const fCourse = document.getElementById('btn-fulllist-group-course');
    if (fDate) fDate.classList.toggle('active', fullListGroupingMode === 'date');
    if (fCourse) fCourse.classList.toggle('active', fullListGroupingMode === 'course');

    const monthHeading = document.getElementById('fulltab-month-heading');
    if (monthHeading && currentFullTabMode === 'list') {
      monthHeading.textContent = (fullListGroupingMode === 'course')
        ? 'BY COURSE · ACADEMIC FEED'
        : formatMonthYearHeading(fullListCurrentDate || new Date());
    }

    // Update popup sticky box
    const stickyBox = document.getElementById('popup-sticky-date-box');
    if (stickyBox) stickyBox.style.display = (currentActivitiesMode === 'timeline') ? 'flex' : 'none';

    renderAllActivities();
    if (currentActivitiesMode === 'timeline') initStickyDateObserver();

    if (currentActivitiesMode === 'bycourse' && !isFullTab) {
      setPopupSidebarMode('courses');
    }

    const fulllistWrap = document.getElementById('fulllist-wrapper');
    if (fulllistWrap && fulllistWrap.style.display !== 'none') {
      renderFullListMode();
      const scrollTarget = document.getElementById('fulllist-cards-feed') || fulllistWrap;
      if (scrollTarget) scrollSpineToToday(scrollTarget, true);
    } else {
      const stream = document.getElementById('popup-cards-stream');
      if (stream && popupSidebarMode === 'courses') {
        scrollSpineToToday(stream, true);
      }
    }
  }

  // Centralized Sort Order Controller (Newest vs Oldest across Popup & Full Tab)
  function setSortOrder(order) {
    currentSortOrder = (order === 'oldest') ? 'oldest' : 'newest';
    chrome.storage.local.set({ cachedSortOrder: currentSortOrder }).catch(() => {});

    // Update popup sort buttons
    const sNewest = document.getElementById('btn-sort-newest');
    const sOldest = document.getElementById('btn-sort-oldest');
    if (sNewest) sNewest.classList.toggle('active', currentSortOrder === 'newest');
    if (sOldest) sOldest.classList.toggle('active', currentSortOrder === 'oldest');

    // Update fulltab sort buttons
    const fsNewest = document.getElementById('btn-fulllist-sort-newest');
    const fsOldest = document.getElementById('btn-fulllist-sort-oldest');
    if (fsNewest) fsNewest.classList.toggle('active', currentSortOrder === 'newest');
    if (fsOldest) fsOldest.classList.toggle('active', currentSortOrder === 'oldest');

    renderAllActivities();
    if (currentActivitiesMode === 'timeline') initStickyDateObserver();

    const fulllistWrap = document.getElementById('fulllist-wrapper');
    if (fulllistWrap && fulllistWrap.style.display !== 'none') {
      renderFullListMode();
    }
  }

  function switchTab(tabId) {
    if (!tabId) return;

    const isFull = document.body.classList.contains('is-full-tab');

    // In Full Tab mode, delegate to setFullTabMode
    if (isFull) {
      if (tabId === 'tab-materials') {
        setFullTabMode('materials');
        return;
      } else if (tabId === 'tab-filters') {
        setFullTabMode('preferences');
        return;
      } else if (tabId === 'tab-timetable') {
        setFullTabMode('timetable');
        return;
      } else if (tabId === 'tab-activities') {
        const lastMode = currentFullTabMode && currentFullTabMode !== 'materials' && currentFullTabMode !== 'preferences' && currentFullTabMode !== 'timetable' ? currentFullTabMode : 'calendar';
        setFullTabMode(lastMode);
        return;
      }
    }

    const prefTab = document.getElementById('tab-filters');
    const isPrefActiveInPopup = prefTab && (prefTab.classList.contains('active') || prefTab.style.display !== 'none');
    if (!isFull && isPrefActiveInPopup && tabId !== 'tab-filters' && hasUnsavedPreferences) {
      confirmUnsavedPreferences(() => {
        hasUnsavedPreferences = false;
        switchTab(tabId);
      });
      return;
    }

    ensureTabsInCorrectSurface();

    try {
      localStorage.setItem('spectrum_last_popup_tab', tabId);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ lastPopupTab: tabId });
      }
    } catch (e) {}

    // Popup surface mode
    tabButtons.forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
    tabContents.forEach(c => {
      c.classList.remove('active');
      c.style.display = 'none';
    });

    // popup-subtoolbar is now a hidden JS-bridge div; its display is managed by parent, not toggled directly.
    // const subtoolbar = document.getElementById('popup-subtoolbar'); // no-op: parent is display:none

    const target = document.getElementById(tabId);
    if (target) {
      target.classList.add('active');
      target.style.display = 'flex';
    }

    if (tabId === 'tab-activities') {
      renderAllActivities();
      initStickyDateObserver();
      syncRailCounts();
      if (typeof syncPopupActivityStreams === 'function') {
        syncPopupActivityStreams();
      }
      const stream = document.getElementById('popup-cards-stream');
      if (stream) scrollSpineToToday(stream, true);
    } else if (tabId === 'tab-timetable') {
      if (typeof renderTimetableMode === 'function') renderTimetableMode();
    } else if (tabId === 'tab-materials') {
      popupRenderCourseTreeShells();
      const needsMaterialScan = coursesData.length === 0 || coursesData.some(c => !c.loaded && (!c.sections || c.sections.length === 0));
      if (needsMaterialScan) {
        const scanFn = (typeof scanCourses === 'function') ? scanCourses : (window.scanCourses || null);
        if (scanFn) scanFn(null, false);
      }
    } else if (tabId === 'tab-filters') {
      popupRenderOccPreferencesTable();
      popupRenderHiddenAttendanceSettings();
      popupRenderHiddenAssignmentSettings();
      if (typeof updatePreferencesStorageStats === 'function') updatePreferencesStorageStats();
    }
  }

  // Activities Sub-Tabs Switcher (Announcements, Assignments, Attendance)
  function switchActivitiesSubTab(subId) {
    if (!subId) return;
    currentActivitiesSub = subId;
    try {
      localStorage.setItem('spectrum_last_popup_subtab', subId);
    } catch (e) {}

    popupRadioPills.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sub === subId);
    });
    subTabBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sub === subId);
    });

    const testsListEl = document.getElementById('tests-list');
    if (announcementsListEl) announcementsListEl.style.display = (subId === 'sub-announcements') ? 'flex' : 'none';
    if (assignmentsListEl) assignmentsListEl.style.display = (subId === 'sub-assignments') ? 'flex' : 'none';
    if (testsListEl) testsListEl.style.display = (subId === 'sub-tests') ? 'flex' : 'none';
    if (attendanceListEl) attendanceListEl.style.display = (subId === 'sub-attendance') ? 'flex' : 'none';
    if (attendanceFilterBarEl) attendanceFilterBarEl.style.display = (subId === 'sub-attendance') ? 'block' : 'none';

    if (subId === 'sub-announcements') renderAnnouncementsList();
    else if (subId === 'sub-assignments') popupRenderAssignmentsList();
    else if (subId === 'sub-tests') renderTestsList();
    else if (subId === 'sub-attendance') {
      popupPopulateAttendanceCourseFilterOptions();
      popupRenderAttendanceList();
      if (typeof updateAttendanceDaemonStatus === 'function') updateAttendanceDaemonStatus();
    }

    initStickyDateObserver();
  }

  // Activities View Mode Switcher (Ascending Timeline vs Calendar vs Group by Course)
  function switchActivitiesMode(mode) {
    currentActivitiesMode = mode;
    chrome.storage.local.set({ cachedActivitiesMode: mode }).catch(() => {});
    if (btnModeTimeline) btnModeTimeline.classList.toggle('active', mode === 'timeline');
    if (btnModeCalendar) btnModeCalendar.classList.toggle('active', mode === 'calendar');
    if (btnModeByCourse) btnModeByCourse.classList.toggle('active', mode === 'bycourse');

    const subnavButtons = document.querySelector('.activities-subnav .subnav-buttons');

    if (mode === 'calendar') {
      if (timelineVisualizerSection) timelineVisualizerSection.style.display = 'none';
      subSections.forEach(s => {
        s.style.display = 'none';
        s.classList.remove('active');
      });
      if (calendarSection) calendarSection.style.display = 'flex';
      renderCalendarView(calCurrentYear, calCurrentMonth);
    } else {
      if (calendarSection) calendarSection.style.display = 'none';

      if (mode === 'timeline') {
        // If notices is empty but student has tasks, default focus to Tasks subtab
        if (currentActivitiesSub === 'sub-announcements' && announcementsData.length === 0 && assignmentsData.length > 0) {
          currentActivitiesSub = 'sub-assignments';
          subTabBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.sub === 'sub-assignments');
          });
        }
        if (timelineVisualizerSection) timelineVisualizerSection.style.display = 'flex';
        renderTimelineVisualizer();
      } else {
        if (timelineVisualizerSection) timelineVisualizerSection.style.display = 'none';
      }

      subSections.forEach(s => {
        const isCurrent = (s.id === currentActivitiesSub);
        s.classList.toggle('active', isCurrent);
        s.style.display = isCurrent ? 'flex' : 'none';
      });

      renderAllActivities();
    }
  }

  function syncCheckboxesAndRender(tasksVal, attVal, annVal) {
    if (tasksVal !== undefined) {
      if (chkCalTasks) chkCalTasks.checked = tasksVal;
      if (chkTlTasks) chkTlTasks.checked = tasksVal;
    }
    if (attVal !== undefined) {
      if (chkCalAtt) chkCalAtt.checked = attVal;
      if (chkTlAtt) chkTlAtt.checked = attVal;
    }
    if (annVal !== undefined) {
      if (chkCalAnn) chkCalAnn.checked = annVal;
      if (chkTlAnn) chkTlAnn.checked = annVal;
    }
    renderCalendarView(calCurrentYear, calCurrentMonth);
    renderTimelineVisualizer();
  }

  // Date Range Picker Handlers
  function applyDatePreset(presetKey, anchorDate = null) {
    const now = anchorDate || new Date();
    currentDatePreset = presetKey;

    if (presetKey === 'past-30') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 45);
      dateRangeStart = formatDateKey(start);
      dateRangeEnd = formatDateKey(end);
    } else if (presetKey === 'this-month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      dateRangeStart = formatDateKey(start);
      dateRangeEnd = formatDateKey(end);
    } else if (presetKey === 'past-14-next-14') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);
      dateRangeStart = formatDateKey(start);
      dateRangeEnd = formatDateKey(end);
    }

    if (dateRangeStartInput) dateRangeStartInput.value = dateRangeStart;
    if (dateRangeEndInput) dateRangeEndInput.value = dateRangeEnd;

    document.querySelectorAll('.preset-pill').forEach(pill => {
      pill.classList.toggle('active', pill.dataset.preset === presetKey);
    });

    onDateFilterChanged();
  }

  function enforceMaxSpan(changedInput) {
    if (!dateRangeStartInput || !dateRangeEndInput) return;
    const sVal = dateRangeStartInput.value;
    const eVal = dateRangeEndInput.value;
    if (!sVal || !eVal) return;

    let sDate = new Date(sVal + 'T00:00:00');
    let eDate = new Date(eVal + 'T00:00:00');
    if (isNaN(sDate.getTime()) || isNaN(eDate.getTime())) return;

    const diffDays = Math.round((eDate.getTime() - sDate.getTime()) / (24 * 3600 * 1000));

    if (diffDays > MAX_SPAN_DAYS) {
      if (changedInput === 'start') {
        eDate = new Date(sDate.getTime() + MAX_SPAN_DAYS * 24 * 3600 * 1000);
        dateRangeEndInput.value = formatDateKey(eDate);
      } else {
        sDate = new Date(eDate.getTime() - MAX_SPAN_DAYS * 24 * 3600 * 1000);
        dateRangeStartInput.value = formatDateKey(sDate);
      }
    } else if (diffDays < 0) {
      if (changedInput === 'start') {
        dateRangeEndInput.value = formatDateKey(sDate);
      } else {
        dateRangeStartInput.value = formatDateKey(eDate);
      }
    }

    dateRangeStart = dateRangeStartInput.value;
    dateRangeEnd = dateRangeEndInput.value;
    currentDatePreset = 'custom';
    document.querySelectorAll('.preset-pill').forEach(pill => {
      pill.classList.toggle('active', pill.dataset.preset === 'custom');
    });

    onDateFilterChanged();
  }

  function onDateFilterChanged() {
    renderAllActivities();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    updateKpiCards();
    popupUpdateAllCounts();

    chrome.storage.local.set({
      dateFilterPrefs: {
        preset: currentDatePreset,
        start: dateRangeStart,
        end: dateRangeEnd,
        courseScope: courseScope
      }
    });
  }

  function isWithinDateFilter(date, isPendingTask = false) {
    if (!date) return true;
    if (!dateRangeStart && !dateRangeEnd) return true;
    const d = (date instanceof Date) ? date : new Date(date);
    if (isNaN(d.getTime())) return true;
    const t = d.getTime();
    if (dateRangeStart) {
      const s = new Date(dateRangeStart + 'T00:00:00').getTime();
      if (t < s && !isPendingTask) return false;
    }
    if (dateRangeEnd && !isPendingTask) {
      const e = new Date(dateRangeEnd + 'T23:59:59').getTime();
      if (t > e) return false;
    }
    return true;
  }
