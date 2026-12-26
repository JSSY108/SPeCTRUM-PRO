// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.
function popupBoot6() {
  activeTabSession = activeSpectrumTab;

  isSpectrumOpen = Boolean(
    activeSpectrumTab &&
    activeSpectrumTab.url &&
    !activeSpectrumTab.url.includes('/login/') &&
    !activeSpectrumTab.url.includes('login.microsoftonline.com')
  );

  hasAnyCached = cached.cachedCoursesData && cached.cachedCoursesData.length > 0;
  if (!hasPrivacyConsent) {
    showPrivacyConsent(false);
  } else {
    if (!activeSpectrumTab) {
      popupShowLoginPrompt({ reason: 'not_open', showModal: true });
    } else if (activeSpectrumTab.url && activeSpectrumTab.url.includes('login.microsoftonline.com')) {
      popupShowLoginPrompt({ reason: 'sso', detail: activeSpectrumTab.url, showModal: true });
    } else if (activeSpectrumTab.url && activeSpectrumTab.url.includes('/login/')) {
      popupShowLoginPrompt({ reason: 'login_page', detail: activeSpectrumTab.url, showModal: true });
    }
  }

  if (statusIndicator) {
    const textEl = document.getElementById('status-indicator-text');
    if (textEl) {
      if (isSpectrumOpen) {
        textEl.textContent = 'Connected to UM SPeCTRUM';
      } else if (hasAnyCached) {
        textEl.textContent = 'SPeCTRUM Offline (Cached)';
      } else {
        textEl.textContent = 'SPeCTRUM Offline';
      }
    } else {
      if (isSpectrumOpen) {
        statusIndicator.className = 'status-indicator ready';
        statusIndicator.innerHTML = '<span class="dot"></span> <span id="status-text">Connected</span>';
      } else if (hasAnyCached) {
        statusIndicator.className = 'status-indicator';
        statusIndicator.innerHTML = '<span class="dot" style="background:#f59e0b;box-shadow:none;"></span> Cached (Offline)';
        statusIndicator.title = 'SPeCTRUM not connected. Click to open SPeCTRUM login.';
      } else {
        statusIndicator.className = 'status-indicator';
        statusIndicator.innerHTML = '<span class="dot" style="background:#ef4444;box-shadow:none;"></span> Log In Required';
        statusIndicator.title = 'Click to open SPeCTRUM login';
      }
    }
  }

  // Load everything immediately from cache
  hasCachedActivities = (cached.cachedAssignments && cached.cachedAssignments.length > 0) ||
                              (cached.cachedAttendances && cached.cachedAttendances.length > 0) ||
                              (cached.cachedAnnouncements && cached.cachedAnnouncements.length > 0);

  isRealCourse = c => c && c.id && /^\d+$/.test(String(c.id));
  if (cached.cachedCoursesData && Array.isArray(cached.cachedCoursesData)) {
    const validCourses = cached.cachedCoursesData.filter(isRealCourse);
    let sectionsCleaned = false;
    let idsRepaired = false;
    validCourses.forEach(c => {
      if (Array.isArray(c.sections)) {
        const mergedSections = new Map();
        c.sections.forEach(s => {
          if (!s) return;
          const cleanName = cleanSectionTitle(s.name);
          if (cleanName !== s.name) sectionsCleaned = true;
          if (!mergedSections.has(cleanName)) {
            const files = Array.isArray(s.files) ? s.files.map((f, idx) => {
              const newId = generateUniqueFileId(c.id, cleanName, idx, f.url, f.title);
              if (f.id !== newId) idsRepaired = true;
              const freshBadge = popupDetectFileBadge(f);
              if (!f.badge || f.badge.label === 'FILE' || f.badge.label !== freshBadge.label) {
                idsRepaired = true;
              }
              return { ...f, id: newId, badge: freshBadge };
            }) : [];
            mergedSections.set(cleanName, {
              ...s,
              name: cleanName,
              files
            });
          } else {
            sectionsCleaned = true;
            const existing = mergedSections.get(cleanName);
            if (Array.isArray(s.files)) {
              s.files.forEach((f, fIdx) => {
                const newId = generateUniqueFileId(c.id, cleanName, existing.files.length + fIdx, f.url, f.title);
                if (f.id !== newId) idsRepaired = true;
                f.id = newId;
                const freshBadge = popupDetectFileBadge(f);
                if (!f.badge || f.badge.label === 'FILE' || f.badge.label !== freshBadge.label) {
                  idsRepaired = true;
                  f.badge = freshBadge;
                }
                if (!existing.files.some(ef => ef.id === f.id || (ef.url && ef.url === f.url))) {
                  existing.files.push(f);
                }
              });
            }
          }
        });
        c.sections = Array.from(mergedSections.values());
      }
    });

    if (validCourses.length !== cached.cachedCoursesData.length || sectionsCleaned || idsRepaired) {
      if (validCourses.length !== cached.cachedCoursesData.length) {
        logDiag('Cache', `Evicted ${cached.cachedCoursesData.length - validCourses.length} mock/dummy course shells from local cache.`);
      }
      if (sectionsCleaned) {
        logDiag('Cache', `Cleaned and merged raw Moodle section names across cached courses.`);
      }
      if (idsRepaired) {
        logDiag('Cache', `Healed collision-free unique IDs and upgraded file format badges across cached course materials.`);
      }
      chrome.storage.local.set({ cachedCoursesData: validCourses });
    }
    coursesData = validCourses;
  } else {
    coursesData = [];
  }

  // Also clean mock keys from courseOccs if present
  chrome.storage.local.get(['courseOccs']).then(res => {
    if (res.courseOccs && typeof res.courseOccs === 'object') {
      let cleaned = false;
      const cleanOccs = {};
      for (const [k, v] of Object.entries(res.courseOccs)) {
        if (/^\d+$/.test(k)) {
          cleanOccs[k] = v;
        } else {
          cleaned = true;
        }
      }
      if (cleaned) {
        courseOccs = cleanOccs;
        chrome.storage.local.set({ courseOccs: cleanOccs });
      }
    }
  });

  if (coursesData.length > 0 || hasCachedActivities) {
    announcementsData = cached.cachedAnnouncements || [];
    assignmentsData = sanitizeAssignments(cached.cachedAssignments || []);
    attendancesData = sanitizeAttendances(cached.cachedAttendances || []);

    if (coursesData.length > 0) {
      renderFromCache(coursesData, cached.cachedCoursesTime);
    }
    renderAllActivities();
    initSidebarRail();

    if (isFullTab) {
      setFullTabMode(currentFullTabMode);
    } else {
      if (currentActivitiesMode === 'calendar') {
        if (timelineVisualizerSection) timelineVisualizerSection.style.display = 'none';
        subSections.forEach(s => {
          s.style.display = 'none';
          s.classList.remove('active');
        });
        if (calendarSection) calendarSection.style.display = 'flex';
        renderCalendarView(calCurrentYear, calCurrentMonth);
      } else {
        if (calendarSection) calendarSection.style.display = 'none';
        if (currentActivitiesMode === 'timeline') {
          if (timelineVisualizerSection) timelineVisualizerSection.style.display = 'flex';
          renderTimelineVisualizer();
        } else {
          if (timelineVisualizerSection) timelineVisualizerSection.style.display = 'none';
        }
      }
    }

    updateKpiCards();
    popupRenderOccPreferencesTable();

    // The OCC guess map may finish loading after this first render; render again once it has.
    document.addEventListener('occtrust-loaded', () => {
      try {
        renderAllActivities();
        updateKpiCards();
        if (typeof currentFullTabMode !== 'undefined') {
          if (currentFullTabMode === 'due' && typeof renderDueView === 'function') renderDueView();
          else if (currentFullTabMode === 'updates' && typeof renderUpdatesView === 'function') renderUpdatesView();
        }
        if (typeof duUpdateRailBadges === 'function') duUpdateRailBadges();
      } catch (e) { /* the next sync renders again */ }
    }, { once: true });

    // Auto-detect OCC in background if any enrolled course has no configured OCC preference
    const hasUnconfiguredOcc = coursesData.some(c => !courseOccs || !courseOccs[c.id]);
    if (hasUnconfiguredOcc && typeof fetchUserCourseOccs === 'function') {
      logDiag('Init', '⚡ Unconfigured OCC detected. Running seamless background auto-detection with animated notification...');
      showOccNotification('loading');
      const missing = coursesData.filter(c => !courseOccs || !courseOccs[c.id]);
      fetchUserCourseOccs(missing).then(detected => {
        let updated = false;
        let count = 0;
        Object.keys(detected).forEach(cid => {
          if (detected[cid]) {
            courseOccs[cid] = String(detected[cid]);
            if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
            updated = true;
            count++;
          }
        });
        if (updated) {
          chrome.storage.local.set({ courseOccs });
          popupRenderOccPreferencesTable();
          renderAllActivities();
          if (typeof syncPopupActivityStreams === 'function') syncPopupActivityStreams();
          const successMsg = (currentLang === 'zh')
            ? `✔ 已自动识别 ${count} 门课程 OCC！`
            : `✔ Auto-detected ${count} course OCC(s)!`;
          showOccNotification('success', successMsg);
        } else {
          showOccNotification('success', (currentLang === 'zh') ? '✔ 课程已就绪' : '✔ OCC Check Ready');
        }
      }).catch(e => {
        console.warn('Background auto OCC detection note:', e);
        showOccNotification('success', (currentLang === 'zh') ? '✔ 课程已就绪' : '✔ OCC Ready');
      });
    }

    if (activitiesCacheBadge) {
      activitiesCacheBadge.textContent = `⚡ Cached (${formatTimeAgo(cached.cachedActivitiesTime || cached.cachedCoursesTime)})`;
      activitiesCacheBadge.style.display = 'inline-flex';
    }

    let lastTab = null;
    let lastSub = null;
    try {
      lastTab = localStorage.getItem('spectrum_last_popup_tab');
      lastSub = localStorage.getItem('spectrum_last_popup_subtab');
    } catch (e) {}

    if (!isFullTab) {
      const tabToSwitch = requestedTab || lastTab || 'tab-activities';
      switchTab(tabToSwitch);

      const subToSwitch = requestedSub || lastSub;
      if (subToSwitch) {
        const subId = subToSwitch.startsWith('sub-') ? subToSwitch : `sub-${subToSwitch}`;
        switchActivitiesSubTab(subId);
      }
    }
  } else {
    // No cached courses (Fresh install / New user):
    let lastTab = null;
    try {
      lastTab = localStorage.getItem('spectrum_last_popup_tab');
    } catch (e) {}
    if (!isFullTab) {
      switchTab(lastTab || 'tab-activities');
    }
    initSidebarRail();

    // Auto-detect SPeCTRUM: If SPeCTRUM is open & user is logged in, auto-trigger initial sync!
    if (hasPrivacyConsent && isSpectrumOpen) {
      logDiag('Init', '⚡ SPeCTRUM detected on initial launch with no cache. Auto-triggering initial sync...');
      popupHideLoginPrompt();
      refreshActivities(true);
    }
  }

  // Background check found new work while the popup was closed: run one normal sync.
  if (typeof maybeRunPendingWorkSync === 'function') maybeRunPendingWorkSync();

  // ========================================================
  // REAL-TIME CROSS-WINDOW SYNC (Full Tab Auto-Updates!)
  // ========================================================
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    let shouldRerender = false;

    if (changes.cachedCoursesData) {
      coursesData = changes.cachedCoursesData.newValue || [];
      shouldRerender = true;
    }
    if (changes.cachedAnnouncements) {
      announcementsData = changes.cachedAnnouncements.newValue || [];
      shouldRerender = true;
    }
    if (changes.cachedAssignments) {
      assignmentsData = sanitizeAssignments(changes.cachedAssignments.newValue || []);
      shouldRerender = true;
    }
    if (changes.cachedAttendances) {
      attendancesData = sanitizeAttendances(changes.cachedAttendances.newValue || []);
      shouldRerender = true;
    }
    if (changes.courseOccs) {
      courseOccs = changes.courseOccs.newValue || {};
      shouldRerender = true;
    }
    if (changes.hiddenAssignmentIds || changes.hiddenAssignmentDetails) {
      if (changes.hiddenAssignmentIds) {
        hiddenAssignmentIds = changes.hiddenAssignmentIds.newValue || [];
      }
      if (changes.hiddenAssignmentDetails) {
        hiddenAssignmentDetails = changes.hiddenAssignmentDetails.newValue || {};
      }
      shouldRerender = true;
      if (typeof popupRenderHiddenAssignmentSettings === 'function') popupRenderHiddenAssignmentSettings();
    }
    if (changes.timetableLocations || changes.timetableSessionOverrides || changes.manualTimetableSessions) {
      if (typeof window !== 'undefined' && typeof window.renderTimetableMode === 'function') {
        window.renderTimetableMode();
      }
    }
    if (changes.lastAttendanceCheckTime || changes.autoAttendanceEnabled || changes.autoAttendanceInterval) {
      if (changes.autoAttendanceEnabled && chkAutoAttendance) {
        chkAutoAttendance.checked = changes.autoAttendanceEnabled.newValue === true;
      }
      if (typeof updateAttendanceDaemonStatus === 'function') updateAttendanceDaemonStatus();
      renderNextCheckLabel();
    }
    if (changes.nextAttendanceCheckAt || changes.nextAttendanceCheckReason) {
      renderNextCheckLabel();
    }
    if (changes.appTheme && changes.appTheme.newValue && changes.appTheme.newValue !== currentTheme) {
      setAppTheme(changes.appTheme.newValue, false);
    }
    if (changes.workCheckState || changes.backgroundWorkCheckEnabled || changes.backgroundWorkCheckInterval) {
      if (changes.backgroundWorkCheckEnabled && chkWorkCheck) {
        chkWorkCheck.checked = changes.backgroundWorkCheckEnabled.newValue !== false;
      }
      if (changes.backgroundWorkCheckInterval && selWorkCheckInterval && typeof normalizeWorkCheckInterval === 'function') {
        selWorkCheckInterval.value = normalizeWorkCheckInterval(changes.backgroundWorkCheckInterval.newValue);
      }
      if (typeof renderWorkCheckStatus === 'function') renderWorkCheckStatus();
    }

    if (shouldRerender) {
      popupRenderCourseTreeShells();
      coursesData.forEach(course => {
        if (course.loaded) popupPopulateCourseChildren(course);
      });
      renderAllActivities();
      if (isFullTab) {
        setFullTabMode(currentFullTabMode);
      } else {
        if (currentActivitiesMode === 'calendar') {
          renderCalendarView(calCurrentYear, calCurrentMonth);
        } else {
          renderTimelineVisualizer();
        }
      }
      popupRenderOccPreferencesTable();
      updateKpiCards();
      popupUpdateAllCounts();

      if (activitiesCacheBadge) {
        activitiesCacheBadge.textContent = '⚡ Updated Live';
        activitiesCacheBadge.style.display = 'inline-flex';
      }
    }
  });

  // The worker may have filled the setting in before the listener above existed.
  chrome.storage.local.get('autoAttendanceEnabled').then((res) => {
    const value = res.autoAttendanceEnabled;
    if (typeof value !== 'boolean' || !chkAutoAttendance || chkAutoAttendance.checked === value) return;
    chkAutoAttendance.checked = value;
    if (typeof updateAttendanceDaemonStatus === 'function') updateAttendanceDaemonStatus();
    renderNextCheckLabel();
  }).catch(() => {});

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'DATA_UPDATED') {
      chrome.storage.local.get([
        'cachedCoursesData',
        'cachedAnnouncements',
        'cachedAssignments',
        'cachedAttendances',
        'courseOccs'
      ]).then((res) => {
        if (res.cachedCoursesData && Array.isArray(res.cachedCoursesData)) {
          coursesData = res.cachedCoursesData;
          coursesData.forEach(c => {
            if (Array.isArray(c.sections)) {
              c.sections.forEach(s => { if (s && s.name) s.name = cleanSectionTitle(s.name); });
            }
          });
        }
        if (res.cachedAnnouncements) announcementsData = res.cachedAnnouncements;
        if (res.cachedAssignments) assignmentsData = sanitizeAssignments(res.cachedAssignments);
        if (res.cachedAttendances) attendancesData = sanitizeAttendances(res.cachedAttendances);
        if (res.courseOccs) courseOccs = res.courseOccs;
        renderAllActivities();
        if (isFullTab) {
          setFullTabMode(currentFullTabMode);
        } else {
          if (currentActivitiesMode === 'calendar') {
            renderCalendarView(calCurrentYear, calCurrentMonth);
          } else {
            renderTimelineVisualizer();
          }
        }
        updateKpiCards();
      });
    }
  });

  if (btnTimelineScrollLeft) setupHoldToScroll(btnTimelineScrollLeft, -1);
  if (btnTimelineScrollRight) setupHoldToScroll(btnTimelineScrollRight, 1);

  if (btnTimelineScrollToday) {
    btnTimelineScrollToday.addEventListener('click', () => scrollToToday(false));
  }

  if (btnTimelineEditOcc) {
    btnTimelineEditOcc.addEventListener('click', () => {
      forceShowOccBanner = !forceShowOccBanner;
      renderOccBanners();
    });
  }

  if (btnCalEditOcc) {
    btnCalEditOcc.addEventListener('click', () => {
      forceShowOccBanner = !forceShowOccBanner;
      renderOccBanners();
    });
  }

  // ==========================================================================
  // VIEW 3: FULL-TAB DAY-BY-DAY PAGED LIST MODE
  // ==========================================================================
  fullListCurrentDate = new Date();
  popupFullListWheelCooldown = 0;
  window.openSpectrumLogin = popupOpenSpectrumLogin;

  authWatcherTimer = null;
  isWatchingForLogin = false;
  isVerifyingLogin = false;

  window.checkAndAutoSyncIfLoggedIn = popupCheckAndAutoSyncIfLoggedIn;
  window.startAutoLoginWatcher = popupStartAutoLoginWatcher;
  window.stopAutoLoginWatcher = popupStopAutoLoginWatcher;
  window.showLoginPrompt = popupShowLoginPrompt;
  window.hideLoginPrompt = popupHideLoginPrompt;

  activitiesProgressHideTimer = null;
  syncProgressCurrent = 0;
  syncProgressTarget = 0;
  syncProgressTicker = null;
  syncProgressLatestText = { current: '', count: '', title: '' };

  if (btnRefreshActivities) {
    btnRefreshActivities.addEventListener('click', (e) => {
      const isSyncing = isSyncingActivities || (typeof isScanningMaterials !== 'undefined' && isScanningMaterials) || (typeof window !== 'undefined' && window.isScanningMaterials);
      const isDismissed = isSyncOverlayDismissed || (typeof window !== 'undefined' && window.isSyncOverlayDismissed);
      if (isSyncing && isDismissed) {
        // Restore overlay on sync button click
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
        if (btnRefreshActivitiesLabel) {
          const orig = btnRefreshActivitiesLabel.textContent;
          btnRefreshActivitiesLabel.textContent = 'Wait...';
          setTimeout(() => { if (btnRefreshActivitiesLabel) btnRefreshActivitiesLabel.textContent = orig; }, 2000);
        }
        return;
      }
      const forceRefresh = Boolean(e && (e.shiftKey || e.altKey));
      refreshActivities(forceRefresh);
    });
  }

  if (statusIndicator) {
    statusIndicator.style.cursor = 'pointer';
    statusIndicator.setAttribute('title', 'Click to synchronize activities & attendance');
    statusIndicator.addEventListener('click', () => {
      refreshActivities(false);
    });
  }

  // Wire up Attendance Filter Deck event listeners
  if (selAttFilterCourse) {
    selAttFilterCourse.addEventListener('change', () => {
      currentAttCourseFilter = selAttFilterCourse.value;
      logDiag('Attendance:Filter', `Course filter changed to: "${currentAttCourseFilter}"`);
      if (btnSyncFilteredAttText) {
        if (currentAttCourseFilter !== 'all') {
          const opt = selAttFilterCourse.options[selAttFilterCourse.selectedIndex];
          const codeMatch = opt ? opt.textContent.match(/\[([^\]]+)\]/) : null;
          const courseCode = codeMatch ? codeMatch[1] : (opt?.textContent?.slice(0, 8) || 'Course');
          btnSyncFilteredAttText.textContent = `Sync ${courseCode}`;
        } else {
          btnSyncFilteredAttText.textContent = 'Sync Course';
        }
      }
      popupRenderAttendanceList();
    });
  }

  if (selAttFilterDate) {
    selAttFilterDate.addEventListener('change', () => {
      currentAttDateFilter = selAttFilterDate.value;
      if (inputAttFilterDatePicker) {
        inputAttFilterDatePicker.style.display = (currentAttDateFilter === 'custom') ? 'inline-block' : 'none';
        if (currentAttDateFilter === 'custom' && !inputAttFilterDatePicker.value) {
          inputAttFilterDatePicker.value = formatDateKey(new Date());
          currentAttCustomDate = inputAttFilterDatePicker.value;
        }
      }
      logDiag('Attendance:Filter', `Date filter changed to: "${currentAttDateFilter}" (custom: "${currentAttCustomDate}")`);
      popupRenderAttendanceList();
    });
  }

  if (inputAttFilterDatePicker) {
    inputAttFilterDatePicker.addEventListener('change', () => {
      currentAttCustomDate = inputAttFilterDatePicker.value;
      logDiag('Attendance:Filter', `Custom date picker changed to: "${currentAttCustomDate}"`);
      popupRenderAttendanceList();
    });
  }

  if (selAttFilterStatus) {
    selAttFilterStatus.addEventListener('change', () => {
      currentAttStatusFilter = selAttFilterStatus.value;
      logDiag('Attendance:Filter', `Status/Time filter changed to: "${currentAttStatusFilter}"`);
      popupRenderAttendanceList();
    });
  }

  if (btnSyncFilteredAtt) {
    btnSyncFilteredAtt.addEventListener('click', async () => {
      const targetCid = currentAttCourseFilter !== 'all' ? currentAttCourseFilter : null;
      btnSyncFilteredAtt.disabled = true;
      updateSyncButtonSpinState(true, 'Syncing...');
      const origText = btnSyncFilteredAttText ? btnSyncFilteredAttText.textContent : 'Sync Course';
      if (btnSyncFilteredAttText) btnSyncFilteredAttText.textContent = 'Syncing...';

      const targetCourse = (coursesData || []).find(c => String(c.id) === String(targetCid));
      const targetLabel = targetCourse ? (targetCourse.code || targetCourse.name) : (targetCid || 'Courses');

      updateActivitiesFetchProgress(
        25,
        targetCid ? `Connecting to SPeCTRUM for [${targetLabel}]...` : 'Scanning attendance across courses...',
        'Attendance Sync',
        'SYNCING ATTENDANCE'
      );

      try {
        if (targetCid) {
          logDiag('Attendance:ManualSync', `User initiated targeted single course sync for CID ${targetCid}`);
          updateActivitiesFetchProgress(65, `Fetching sessions & statistics for [${targetLabel}]...`, 'Processing');
          const res = await syncSingleCourseAttendance(targetCid, {
            dateFilter: currentAttDateFilter,
            customDate: currentAttCustomDate
          });
          if (res.success) {
            updateActivitiesFetchProgress(100, `✔ [${targetLabel}] Attendance synchronized!`, 'Complete', 'SYNCING ATTENDANCE');
            if (btnSyncFilteredAttText) btnSyncFilteredAttText.textContent = '✔ Synced!';
          } else {
            updateActivitiesFetchProgress(100, '⚠️ Attendance sync note: check diagnostics', 'Ready', 'SYNCING ATTENDANCE');
            if (btnSyncFilteredAttText) btnSyncFilteredAttText.textContent = '⚠️ Check Log';
          }
        } else {
          logDiag('Attendance:ManualSync', `User initiated fast attendance rescan across all courses...`);
          updateActivitiesFetchProgress(65, 'Rescanning all enrolled course attendance items...', 'Scanning');
          await syncAllCoursesAttendanceFast();
          updateActivitiesFetchProgress(100, '✔ All courses attendance synchronized!', 'Complete', 'SYNCING ATTENDANCE');
          if (btnSyncFilteredAttText) btnSyncFilteredAttText.textContent = '✔ Synced All!';
        }
      } catch (err) {
        logDiag('Attendance:ManualSync', `Sync error: ${err?.message || err}`);
        if (btnSyncFilteredAttText) btnSyncFilteredAttText.textContent = '❌ Error';
      } finally {
        hideActivitiesFetchProgress(1200);
        setTimeout(() => {
          btnSyncFilteredAtt.disabled = false;
          updateSyncButtonSpinState(false, origText);
          if (btnSyncFilteredAttText) btnSyncFilteredAttText.textContent = origText;
        }, 1200);
      }
    });
  }

  // Attach listeners to both buttons
  btnQuickAutoTake = document.getElementById('btn-quick-auto-take');
  if (btnQuickAutoTake) {
    btnQuickAutoTake.addEventListener('click', () => executeQuickAutoTake(btnQuickAutoTake));
  }
  btnAttLogs = document.getElementById('btn-att-logs');
  if (btnAttLogs && diagPanel) {
    btnAttLogs.addEventListener('click', async () => {
      diagPanel.style.display = 'block';
      if (diagBody) diagBody.style.display = 'block';
      diagPanel.classList.add('open');
      await popupRefreshDiagLogsDisplay();
      diagPanel.scrollIntoView({ behavior: 'smooth' });
    });
  }
  btnFulltabQuickAutoTake = document.getElementById('btn-fulltab-quick-auto-take');
  if (btnFulltabQuickAutoTake) {
    btnFulltabQuickAutoTake.addEventListener('click', () => executeQuickAutoTake(btnFulltabQuickAutoTake));
  }

  // Collapse / Expand state for Up Next hero card
  function syncHeroCardCollapseState(explicitCollapsed) {
    const heroCard = document.getElementById('hero-next-class-card');
    const collapseBtn = document.getElementById('btn-hero-collapse');
    if (!heroCard || !collapseBtn) return;
    let isCollapsed;
    if (typeof explicitCollapsed === 'boolean') {
      isCollapsed = explicitCollapsed;
      try { localStorage.setItem('spectrum_hero_card_collapsed', isCollapsed ? '1' : '0'); } catch (_) {}
    } else {
      try { isCollapsed = localStorage.getItem('spectrum_hero_card_collapsed') === '1'; } catch (_) { isCollapsed = false; }
    }
    heroCard.classList.toggle('is-collapsed', isCollapsed);
    collapseBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
    const label = isCollapsed ? 'Expand Up Next card' : 'Collapse Up Next card';
    collapseBtn.setAttribute('title', label);
    collapseBtn.setAttribute('aria-label', label);
  }
  if (typeof window !== 'undefined') {
    window.syncHeroCardCollapseState = syncHeroCardCollapseState;
  }

  const btnHeroCollapse = document.getElementById('btn-hero-collapse');
  if (btnHeroCollapse && !btnHeroCollapse._hasCollapseListener) {
    btnHeroCollapse._hasCollapseListener = true;
    btnHeroCollapse.addEventListener('click', (e) => {
      e.stopPropagation();
      const heroCard = document.getElementById('hero-next-class-card');
      const next = !(heroCard && heroCard.classList.contains('is-collapsed'));
      syncHeroCardCollapseState(next);
    });
    syncHeroCardCollapseState();
  }

  // Hook Hero attendance button click
  btnHeroAttendance = document.getElementById('btn-hero-attendance');
  if (btnHeroAttendance && !btnHeroAttendance._hasHeroClickListener) {
    btnHeroAttendance._hasHeroClickListener = true;
    btnHeroAttendance.addEventListener('click', async () => {
      const att = btnHeroAttendance._matchingAtt;
      const sess = btnHeroAttendance._targetSession;
      const btnText = document.getElementById('btn-hero-attendance-text');
      const origText = btnText ? btnText.textContent : 'Take Attendance';

      if (att && att.activeSession) {
        if (att.activeSession.requiresPassword) {
          openPinModal(att);
          return;
        }
        if (btnText) btnText.textContent = 'Submitting...';
        btnHeroAttendance.disabled = true;
        try {
          await submitCourseAttendance(att, '', btnHeroAttendance);
          if (btnText) btnText.textContent = '✔ Marked!';
        } catch (e) {
          if (btnText) btnText.textContent = 'Check SPeCTRUM';
          window.open(att.url || 'https://spectrum.um.edu.my', '_blank');
        } finally {
          setTimeout(() => {
            btnHeroAttendance.disabled = false;
            renderHeroNextClassCard();
          }, 2000);
        }
      } else if (att && att.url) {
        window.open(att.url, '_blank');
      } else if (sess && sess.courseCode) {
        // Open Moodle course view or attendance index
        const matchCourse = (coursesData || []).find(c => {
          const cCode = typeof popupCleanSingleCourseCode === 'function' ? popupCleanSingleCourseCode(c.code) : c.code;
          return cCode === popupCleanSingleCourseCode(sess.courseCode);
        });
        if (matchCourse && matchCourse.id) {
          window.open(`https://spectrum.um.edu.my/course/view.php?id=${matchCourse.id}`, '_blank');
        } else {
          window.open('https://spectrum.um.edu.my/my/', '_blank');
        }
      }
    });
  }

  // Auto-Take All Open Attendances
  if (btnAutoTakeAttendance) {
    btnAutoTakeAttendance.addEventListener('click', async () => {
      const openSessions = attendancesData.filter(a => a.activeSession != null);

      if (openSessions.length === 0) {
        alert('✨ No active attendance sessions open right now. SPeCTRUM Pro will auto-check periodically in the background.');
        return;
      }

      btnAutoTakeAttendance.disabled = true;
      btnAutoTakeAttendance.textContent = 'Checking & Submitting...';

      let submittedCount = 0;

      for (const att of openSessions) {
        if (att.activeSession.requiresPassword) {
          openPinModal(att);
          break;
        } else {
          const success = await submitCourseAttendance(att, '');
          if (success) submittedCount++;
        }
      }

      btnAutoTakeAttendance.disabled = false;
      btnAutoTakeAttendance.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
        <span>Auto-Take Active Attendance</span>
      `;
    });
  }

  if (btnSubmitPin) {
    btnSubmitPin.addEventListener('click', async () => {
      const pin = attPinInput ? attPinInput.value.trim() : '';
      if (!pin) {
        if (pinModalError) {
          pinModalError.textContent = 'Please enter the attendance PIN / password.';
          pinModalError.style.display = 'block';
        }
        return;
      }

      btnSubmitPin.textContent = 'Submitting...';
      btnSubmitPin.disabled = true;

      const success = await submitCourseAttendance(activePinSession, pin);
      btnSubmitPin.textContent = 'Submit Attendance';
      btnSubmitPin.disabled = false;

      if (success) {
        if (pinModal) pinModal.style.display = 'none';
      } else {
        if (pinModalError) {
          pinModalError.textContent = 'Failed to submit. Check if the PIN is correct or try on SPeCTRUM.';
          pinModalError.style.display = 'block';
        }
      }
    });
  }

  if (btnCancelPin && pinModal) btnCancelPin.addEventListener('click', () => { pinModal.style.display = 'none'; });
  if (btnClosePinModal && pinModal) btnClosePinModal.addEventListener('click', () => { pinModal.style.display = 'none'; });

  // Mandatory / Fast OCC Setup Modal Logic
  hasSkippedOccSetup = false;

  btnModalAutoDetect = document.getElementById('btn-modal-autodetect-occ');
  if (btnModalAutoDetect && !btnModalAutoDetect.dataset.bound) {
    btnModalAutoDetect.dataset.bound = 'true';
    btnModalAutoDetect.addEventListener('click', async (e) => {
      e.preventDefault();
      const origText = btnModalAutoDetect.textContent;
      btnModalAutoDetect.disabled = true;
      btnModalAutoDetect.textContent = (currentLang === 'zh') ? '识别中...' : 'Detecting...';

      try {
        const coursesList = getKnownCoursesList();
        if (coursesList.length > 0 && typeof fetchUserCourseOccs === 'function') {
          const detected = await fetchUserCourseOccs(coursesList);
          let foundCount = 0;
          Object.keys(detected).forEach(cid => {
            const val = detected[cid];
            if (val) {
              courseOccs[cid] = String(val);
              if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
              const inp = document.querySelector(`.occ-modal-course-inp[data-course-id="${cid}"]`);
              if (inp) {
                inp.value = val;
                inp.style.borderColor = 'var(--accent)';
              }
              foundCount++;
            }
          });
          if (foundCount > 0) {
            logDiag('OCC:Modal', `Auto-detected ${foundCount} course OCCs inside modal.`);
          }
        }
      } catch (err) {
        console.warn('Modal OCC auto-detect note:', err);
      } finally {
        btnModalAutoDetect.disabled = false;
        btnModalAutoDetect.textContent = origText;
      }
    });
  }

  if (quickOccPills) {
    quickOccPills.querySelectorAll('.btn-occ-quick').forEach(btn => {
      btn.addEventListener('click', () => {
        const occVal = btn.dataset.occ;
        quickOccPills.querySelectorAll('.btn-occ-quick').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');

        // Fill all course inputs at once
        const inputs = document.querySelectorAll('.occ-modal-course-inp');
        inputs.forEach(inp => {
          inp.value = occVal;
          inp.style.borderColor = '';
        });
        if (occModalError) occModalError.style.display = 'none';
      });
    });
  }

  if (btnSaveOccModal) {
    btnSaveOccModal.addEventListener('click', async () => {
      const inputs = document.querySelectorAll('.occ-modal-course-inp');
      if (inputs.length === 0) {
        if (occModalError) {
          occModalError.textContent = 'No courses found. Please ensure you are logged into SPeCTRUM.';
          occModalError.style.display = 'block';
        }
        return;
      }

      let hasEmpty = false;
      const newCourseOccs = {};
      inputs.forEach(inp => {
        const cid = inp.dataset.courseId;
        const v = inp.value.trim();
        const num = parseInt(v, 10);
        if (!v || isNaN(num) || num <= 0 || num > 50) {
          hasEmpty = true;
          inp.style.borderColor = 'var(--danger)';
        } else {
          inp.style.borderColor = '';
          newCourseOccs[cid] = String(num);
        }
      });

      if (hasEmpty) {
        if (occModalError) {
          occModalError.textContent = 'Mandatory: Please enter your specific OCC number (1-50) for every enrolled course.';
          occModalError.style.display = 'block';
        }
        const firstEmpty = Array.from(inputs).find(i => !i.value.trim());
        if (firstEmpty) firstEmpty.focus();
        return;
      }

      courseOccs = newCourseOccs;
      const occValues = Object.values(courseOccs);
      defaultOcc = occValues[0] || '1';
      if (defaultOccInput) defaultOccInput.value = defaultOcc;

      // Synchronize all attendance records
      attendancesData.forEach(a => {
        a.userOcc = courseOccs[a.courseId] || defaultOcc || '';
      });

      await chrome.storage.local.set({
        defaultOcc: defaultOcc,
        courseOccs: courseOccs,
        cachedAttendances: attendancesData
      });

      logDiag('OCC:Setup', `✔ Saved course-specific OCCs for all ${Object.keys(courseOccs).length} course(s). Starting fast sync...`);

      if (occSetupModal) occSetupModal.style.display = 'none';
      popupRenderOccPreferencesTable();
      refreshActivities(false, true);
    });
  }

  if (btnCloseOccModal) {
    btnCloseOccModal.addEventListener('click', () => {
      closeOccSetupModal();
    });
  }

  // Universal Delegated Click Handler for Announcements across ALL viewports & surfaces
  document.addEventListener('click', (e) => {
    // 1. Direct click on "Open Full" or agenda read button
    const openBtn = e.target.closest('.btn-open-notice, .btn-read-agenda-ann');
    if (openBtn) {
      e.preventDefault();
      e.stopPropagation();
      const card = openBtn.closest('.announcement-card');
      const annId = openBtn.dataset.annId || (card ? card.dataset.annId : null);
      handleOpenAnnouncement(annId, card);
      return;
    }

    // 2. Click anywhere on an announcement card body (ignoring interactive elements like links or inputs)
    const card = e.target.closest('.announcement-card');
    if (card) {
      if (e.target.closest('a, button, input, select, textarea, .btn-card-delete')) {
        return;
      }
      e.preventDefault();
      const annId = card.dataset.annId;
      handleOpenAnnouncement(annId, card);
    }
  });

  TEST_META_ICONS = {
    date: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    time: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    duration: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 10"/></svg>`,
    venue: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
    format: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
    topic: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
    weightage: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>`
  };

  initAboutModal();

  if (btnCloseAnnModal) btnCloseAnnModal.addEventListener('click', () => { annModal.style.display = 'none'; });
  if (btnDismissAnnModal) btnDismissAnnModal.addEventListener('click', () => { annModal.style.display = 'none'; });
  if (annModal) {
    annModal.addEventListener('click', (e) => {
      if (e.target === annModal) annModal.style.display = 'none';
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && annModal && annModal.style.display === 'flex') {
      annModal.style.display = 'none';
    }
  });

  // Activities Search Bar
  if (activitiesSearchInput) {
    activitiesSearchInput.addEventListener('input', () => {
      const val = activitiesSearchInput.value.trim();
      if (btnClearActivitiesSearch) btnClearActivitiesSearch.style.display = val ? 'block' : 'none';
      renderAllActivities();
    });

    if (btnClearActivitiesSearch) {
      btnClearActivitiesSearch.addEventListener('click', () => {
        activitiesSearchInput.value = '';
        btnClearActivitiesSearch.style.display = 'none';
        renderAllActivities();
      });
    }
  }

  // Course Materials & Downloader Logic modularized to ./modules/materials.js
  if (typeof initMaterialsTab === "function") initMaterialsTab();

  // ========================================================
  // Preferences & Cache Clear Handlers
  // ========================================================
  if (btnClearCache) {
    btnClearCache.addEventListener('click', async () => {
      await chrome.storage.local.remove([
        'cachedCoursesData',
        'cachedCoursesTime',
        'cachedAnnouncements',
        'cachedAssignments',
        'cachedAttendances',
        'cachedActivitiesTime'
      ]);
      btnClearCache.innerHTML = `<span>${t('settings', 'cacheCleared')}</span>`;
      if (typeof updatePreferencesStorageStats === 'function') updatePreferencesStorageStats();
      if (cacheTimeBadge) cacheTimeBadge.style.display = 'none';
      if (activitiesCacheBadge) activitiesCacheBadge.style.display = 'none';
      setTimeout(() => { btnClearCache.innerHTML = `<span>${t('settings', 'clearCache')}</span>`; }, 1500);
    });
  }
  window.onLanguageChange = applyLanguageUiRefresh;

  // Continue My Work & Sync Overlay Controls
  btnSyncContinueWork = document.getElementById('btn-sync-continue-work');
  if (btnSyncContinueWork) {
    btnSyncContinueWork.addEventListener('click', (e) => {
      e.stopPropagation();
      popupDismissSyncOverlay();
    });
  }

  syncCinematicOverlay = document.getElementById('sync-cinematic-overlay');
  if (syncCinematicOverlay) {
    syncCinematicOverlay.addEventListener('click', (e) => {
      // Allow clicking backdrop to continue work without blocking
      if (e.target === syncCinematicOverlay) {
        popupDismissSyncOverlay();
      }
    });
  }

  // Auth Prompt Modal & Banner Listeners
  btnCloseAuthModal = document.getElementById('btn-close-auth-modal');
  btnAuthModalLogin = document.getElementById('btn-auth-modal-login');
  btnAuthModalRetry = document.getElementById('btn-auth-modal-retry');
  authPromptModal = document.getElementById('auth-prompt-modal');

  if (btnCloseAuthModal && authPromptModal) {
    btnCloseAuthModal.addEventListener('click', () => {
      authPromptModal.style.display = 'none';
      popupStopAutoLoginWatcher();
    });
  }
  if (authPromptModal) {
    authPromptModal.addEventListener('click', (e) => {
      if (e.target === authPromptModal) {
        authPromptModal.style.display = 'none';
        popupStopAutoLoginWatcher();
      }
    });
  }
  if (btnAuthModalLogin) {
    btnAuthModalLogin.addEventListener('click', () => {
      popupStartAutoLoginWatcher();
      popupOpenSpectrumLogin();
    });
  }
  if (btnAuthModalRetry) {
    btnAuthModalRetry.addEventListener('click', () => {
      if (authPromptModal) authPromptModal.style.display = 'none';
      popupStopAutoLoginWatcher();
      refreshActivities(true);
    });
  }

  // Automatic SPeCTRUM Login Watcher Event Bridges
  window.addEventListener('focus', () => {
    if (isWatchingForLogin || (!hasAnyCached && coursesData.length === 0)) {
      popupCheckAndAutoSyncIfLoggedIn();
    }
  });

  if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.onUpdated) {
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' && tab && tab.url && tab.url.includes('spectrum.um.edu.my') && !tab.url.includes('/login/') && !tab.url.includes('microsoftonline.com')) {
        if (isWatchingForLogin || (!hasAnyCached && coursesData.length === 0)) {
          popupCheckAndAutoSyncIfLoggedIn();
        }
      }
    });
  }

  // Popup Auth Banner
  btnAuthBannerLogin = document.getElementById('btn-auth-banner-login');
  btnAuthBannerRetry = document.getElementById('btn-auth-banner-retry');
  btnAuthBannerClose = document.getElementById('btn-auth-banner-close');
  spectrumAuthBanner = document.getElementById('spectrum-auth-banner');

  if (btnAuthBannerLogin) {
    btnAuthBannerLogin.addEventListener('click', () => popupOpenSpectrumLogin());
  }
  if (btnAuthBannerRetry) {
    btnAuthBannerRetry.addEventListener('click', () => refreshActivities(true));
  }
  if (btnAuthBannerClose && spectrumAuthBanner) {
    btnAuthBannerClose.addEventListener('click', () => {
      spectrumAuthBanner.style.display = 'none';
    });
  }

  // Fulltab Auth Banner
  btnFulltabAuthBannerLogin = document.getElementById('btn-fulltab-auth-banner-login');
  btnFulltabAuthBannerRetry = document.getElementById('btn-fulltab-auth-banner-retry');
  btnFulltabAuthBannerClose = document.getElementById('btn-fulltab-auth-banner-close');
  fulltabAuthBanner = document.getElementById('fulltab-auth-banner');

  if (btnFulltabAuthBannerLogin) {
    btnFulltabAuthBannerLogin.addEventListener('click', () => popupOpenSpectrumLogin());
  }
  if (btnFulltabAuthBannerRetry) {
    btnFulltabAuthBannerRetry.addEventListener('click', () => refreshActivities(true));
  }
  if (btnFulltabAuthBannerClose && fulltabAuthBanner) {
    btnFulltabAuthBannerClose.addEventListener('click', () => {
      fulltabAuthBanner.style.display = 'none';
    });
  }

  // Clickable status indicator for quick login
  if (statusIndicator) {
    statusIndicator.style.cursor = 'pointer';
    statusIndicator.addEventListener('click', () => {
      const isProblem = statusIndicator.textContent.includes('Log In Required') || 
                        statusIndicator.textContent.includes('Offline') ||
                        statusIndicator.innerHTML.includes('#ef4444') ||
                        statusIndicator.innerHTML.includes('#f59e0b');
      if (isProblem) {
        popupShowLoginPrompt({ reason: 'login_required', showModal: true });
      }
    });
  }

  // Export assignment handlers on window for programmatic access and tests
  if (typeof window !== 'undefined') {
    window.deleteAssignmentActivity = popupDeleteAssignmentActivity;
    window.restoreAssignmentActivity = popupRestoreAssignmentActivity;
    window.restoreAllAssignmentActivities = popupRestoreAllAssignmentActivities;
    window.renderAssignmentsList = popupRenderAssignmentsList;
    window.renderHiddenAssignmentSettings = popupRenderHiddenAssignmentSettings;
    window.computeAttendanceCardViewModel = popupComputeAttendanceCardViewModel;
    window.renderUnifiedAttendanceCardHtml = popupRenderUnifiedAttendanceCardHtml;
    window.renderAttendanceList = popupRenderAttendanceList;
    window.normalizeMidnightDeadline = popupNormalizeMidnightDeadline;
    window.initCardTooltips = popupInitCardTooltips;
  }

  initHeaderBrandLogo();
  popupInitCardTooltips();
  initPreferencesGlassSelects();
}

// ==========================================================================
// CUSTOM GLASSMORPHIC DROPDOWNS FOR PREFERENCES
// ==========================================================================
function initPreferencesGlassSelects() {
  const selects = document.querySelectorAll('#tab-settings select, .preferences-pane select');
  if (!selects.length) return;

  const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  let activeMenu = null;
  let activeTrigger = null;

  function closeActiveMenu() {
    if (activeMenu && activeMenu.parentNode) {
      activeMenu.parentNode.removeChild(activeMenu);
    }
    if (activeTrigger) {
      activeTrigger.classList.remove('is-open');
      activeTrigger.setAttribute('aria-expanded', 'false');
    }
    activeMenu = null;
    activeTrigger = null;
  }

  document.addEventListener('click', (e) => {
    if (!activeMenu) return;
    if (activeMenu.contains(e.target) || (activeTrigger && activeTrigger.contains(e.target))) return;
    closeActiveMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeMenu) closeActiveMenu();
  });

  window.addEventListener('resize', closeActiveMenu);
  document.querySelectorAll('.preferences-pane, .tab-content').forEach(el => {
    el.addEventListener('scroll', closeActiveMenu, { passive: true });
  });

  const updaters = [];

  selects.forEach(sel => {
    if (sel.hidden || sel.dataset.glassEnhanced === '1') return;
    sel.dataset.glassEnhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'glass-select-wrap';
    if (sel.style.minWidth) wrap.style.minWidth = sel.style.minWidth;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'glass-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'glass-select-label';
    labelSpan.style.overflow = 'hidden';
    labelSpan.style.textOverflow = 'ellipsis';
    labelSpan.style.whiteSpace = 'nowrap';

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 24 24');
    chevron.setAttribute('fill', 'none');
    chevron.setAttribute('stroke', 'currentColor');
    chevron.setAttribute('stroke-width', '2.4');
    chevron.setAttribute('stroke-linecap', 'round');
    chevron.setAttribute('stroke-linejoin', 'round');
    chevron.classList.add('glass-select-chevron');
    chevron.innerHTML = '<polyline points="6 9 12 15 18 9"></polyline>';

    trigger.appendChild(labelSpan);
    trigger.appendChild(chevron);

    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    wrap.appendChild(trigger);
    sel.classList.add('glass-select-native');
    sel.tabIndex = -1;

    function syncLabel() {
      const opt = sel.options[sel.selectedIndex] || sel.options[0];
      labelSpan.textContent = opt ? opt.textContent.trim() : '';
    }
    updaters.push(syncLabel);

    // Keep custom trigger synced whenever JS assigns select.value programmatically
    if (valueDescriptor && valueDescriptor.get && valueDescriptor.set) {
      Object.defineProperty(sel, 'value', {
        configurable: true,
        get() {
          return valueDescriptor.get.call(this);
        },
        set(val) {
          valueDescriptor.set.call(this, val);
          syncLabel();
        }
      });
    }

    sel.addEventListener('change', syncLabel);

    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(syncLabel);
      mo.observe(sel, { childList: true, characterData: true, subtree: true });
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasOpen = activeTrigger === trigger;
      closeActiveMenu();
      if (wasOpen) return;

      const menu = document.createElement('div');
      menu.className = 'glass-select-menu';
      menu.setAttribute('role', 'listbox');

      Array.from(sel.options).forEach((opt) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'glass-select-option' + (opt.value === sel.value ? ' is-selected' : '');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', opt.value === sel.value ? 'true' : 'false');

        const textSpan = document.createElement('span');
        textSpan.textContent = opt.textContent.trim();
        item.appendChild(textSpan);

        if (opt.value === sel.value) {
          const chk = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          chk.setAttribute('viewBox', '0 0 24 24');
          chk.setAttribute('width', '12');
          chk.setAttribute('height', '12');
          chk.setAttribute('fill', 'none');
          chk.setAttribute('stroke', 'currentColor');
          chk.setAttribute('stroke-width', '2.6');
          chk.setAttribute('stroke-linecap', 'round');
          chk.setAttribute('stroke-linejoin', 'round');
          chk.innerHTML = '<polyline points="20 6 9 17 4 12"></polyline>';
          item.appendChild(chk);
        }

        item.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const changed = sel.value !== opt.value;
          sel.value = opt.value;
          syncLabel();
          closeActiveMenu();
          if (changed) {
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
        });

        menu.appendChild(item);
      });

      document.body.appendChild(menu);
      const tRect = trigger.getBoundingClientRect();
      menu.style.minWidth = Math.max(tRect.width, 130) + 'px';
      menu.style.left = Math.round(tRect.left) + 'px';

      const menuRect = menu.getBoundingClientRect();
      const spaceBelow = window.innerHeight - tRect.bottom - 8;
      if (spaceBelow < menuRect.height && tRect.top > menuRect.height + 12) {
        menu.style.top = Math.round(tRect.top - menuRect.height - 4) + 'px';
      } else {
        menu.style.top = Math.round(tRect.bottom + 4) + 'px';
      }

      if (tRect.left + menuRect.width > window.innerWidth - 8) {
        menu.style.left = Math.max(8, Math.round(window.innerWidth - menuRect.width - 8)) + 'px';
      }

      trigger.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      activeMenu = menu;
      activeTrigger = trigger;
    });

    syncLabel();
  });

  window.refreshPreferencesGlassSelects = () => updaters.forEach(fn => fn());
}
