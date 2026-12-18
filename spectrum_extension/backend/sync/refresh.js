// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  async function refreshActivities(forceRefreshCourses = false, bypassOccModal = false) {
    const elapsed = Date.now() - syncStartTime;
    if (isSyncingActivities) {
      if (forceRefreshCourses || elapsed > 25000) {
        logDiag('Sync', `⚠️ Breaking stale sync lock (elapsed: ${Math.round(elapsed / 1000)}s, force: ${forceRefreshCourses}). Aborting previous requests and starting fresh.`);
        if (currentSyncAbortController) {
          try { currentSyncAbortController.abort('Stale sync preempted'); } catch (e) {}
        }
        isSyncingActivities = false;
      } else {
        logDiag('Sync', `⚠️ Sync already in progress (${Math.round(elapsed / 1000)}s elapsed), skipping duplicate concurrent call.`);
        return;
      }
    }
    isSyncingActivities = true;
    syncStartTime = Date.now();
    currentSyncAbortController = new AbortController();
    const mySyncController = currentSyncAbortController;
    isSyncOverlayDismissed = false;
    if (typeof window !== 'undefined') window.isSyncOverlayDismissed = false;
    syncProgressCurrent = 0;
    syncProgressTarget = 6;

    updateSyncButtonSpinState(true, 'Syncing...');

    updateActivitiesFetchProgress(
      8,
      'Connecting to SPeCTRUM & verifying session...',
      'Step 1 of 3: Verifying session',
      'SYNCING ACTIVITIES & ATTENDANCE'
    );

    logDiag('Sync', `▶ Starting activities sync (Force refresh courses: ${forceRefreshCourses}, Scope: "${courseScope}")`);

    try {
      // 0. Check cookies in Chrome if API available
      if (chrome.cookies) {
        try {
          const mCookie = await chrome.cookies.get({ url: 'https://spectrum.um.edu.my', name: 'MoodleSession' });
          if (mCookie) {
            logDiag('Auth:Cookie', `✔ Active MoodleSession found (prefix: ${mCookie.value.slice(0, 8)}..., Secure: ${mCookie.secure})`);
            setDiagBadge(diagBadgeSession, 'ok', 'Cookie: Active');
          } else {
            logDiag('Auth:Cookie', `⚠️ MoodleSession cookie NOT found in Chrome for spectrum.um.edu.my!`);
            setDiagBadge(diagBadgeSession, 'err', 'Cookie: Missing');
          }
        } catch (cErr) {
          logDiag('Auth:Cookie', `Cookie access note: ${cErr?.message || cErr}`);
        }
      }

      // 0. Always verify active SPeCTRUM session upfront (use redirect: 'manual' to cleanly capture SSO redirects without triggering CORS errors)
      try {
        logDiag('Auth:Ping', 'Pinging https://spectrum.um.edu.my/my/courses.php ...');
        const pingRes = await fetchWithTimeout('https://spectrum.um.edu.my/my/courses.php', { credentials: 'include', redirect: 'manual' }, 10000);
        logDiag('Auth:Ping', `Ping status: HTTP ${pingRes.status} | Type: ${pingRes.type}`);
        if (!pingRes || pingRes.type === 'opaqueredirect' || (pingRes.url && pingRes.url.includes('/login/')) || (pingRes.url && pingRes.url.includes('microsoftonline.com')) || pingRes.status === 401 || pingRes.status === 403) {
          const detailUrl = (pingRes && pingRes.type === 'opaqueredirect') ? 'SSO Redirect (MoodleSession expired)' : (pingRes ? pingRes.url : '');
          logDiag('Auth:Ping', `❌ Session expired or redirected to SSO: ${detailUrl}`);
          setDiagBadge(diagBadgeSession, 'err', 'Session: SSO/Expired');
          updateActivitiesFetchProgress(100, '🔒 SPeCTRUM login required. Please sign in.', 'Session Required', 'LOGIN REQUIRED');
          hideActivitiesFetchProgress(1200);
          popupShowLoginPrompt({ reason: 'sso', detail: detailUrl, showModal: true });
          showNotLoggedInState();
          return;
        }
        setDiagBadge(diagBadgeSession, 'ok', 'Session: Connected');
        popupHideLoginPrompt();
        updateActivitiesFetchProgress(
          16,
          'Active session verified. Checking enrolled courses...',
          'Step 2 of 3: Enrolled courses'
        );
      } catch (pingErr) {
        logDiag('Auth:Ping', `❌ Ping failed (network/CORS error): ${pingErr?.message || pingErr}`);
        setDiagBadge(diagBadgeSession, 'err', 'Session: Error');
        updateActivitiesFetchProgress(100, '⚠️ SPeCTRUM session check: please log in', 'Session Required', 'SPeCTRUM PRO');
        hideActivitiesFetchProgress(1200);
        const specTab = await popupFindSpectrumTab();
        popupShowLoginPrompt({ reason: specTab ? 'expired' : 'not_open', detail: pingErr?.message, showModal: true });
        showNotLoggedInState();
        return;
      }

      // 1. If forced or coursesData does not contain valid real courses, auto-discover enrolled courses directly
      const isRealCourse = c => c && c.id && /^\d+$/.test(String(c.id));
      const hasRealCourses = Array.isArray(coursesData) && coursesData.length > 0 && coursesData.every(isRealCourse);

      if (forceRefreshCourses || !hasRealCourses) {
        updateActivitiesFetchProgress(
          20,
          'Discovering enrolled courses from SPeCTRUM...',
          'Step 2 of 3: Discovering courses'
        );
        logDiag('Courses', `Discovering enrolled courses from SPeCTRUM (force: ${forceRefreshCourses})...`);
        const fetchRes = await fetchEnrolledCoursesDirectly();
        if (!fetchRes.loggedIn) {
          logDiag('Courses', '❌ fetchEnrolledCoursesDirectly reported not logged in');
          hideActivitiesFetchProgress(0);
          popupShowLoginPrompt({ reason: 'login_required', showModal: true });
          showNotLoggedInState();
          return;
        }
        allCoursesDiscovered = (fetchRes.allCourses || fetchRes.courses || []).filter(isRealCourse);
        logDiag('Courses', `Total discovered enrolled courses: ${allCoursesDiscovered.length} (${allCoursesDiscovered.map(c => `[${c.id}] ${c.name}`).join('; ')})`);
        const filtered = filterCoursesByScope(
          filterCourses(allCoursesDiscovered, chkExcludeSystem ? chkExcludeSystem.checked : true),
          courseScope
        );
        logDiag('Courses', `Filtered for scope "${courseScope}": ${filtered.length} courses (${filtered.map(c => `[${c.id}] ${c.name}`).join('; ')})`);
        if (filtered.length > 0) {
          coursesData = filtered.map(c => createCourseTreeShell(c));
          popupRenderCourseTreeShells();
          popupRenderOccPreferencesTable();
          await chrome.storage.local.set({ cachedCoursesData: coursesData, cachedCoursesTime: Date.now() });
        }
      } else {
        logDiag('Courses', `Using existing ${coursesData.length} cached course shells.`);
      }

      if (!coursesData || coursesData.length === 0) {
        logDiag('Courses', '⚠️ 0 courses found after scope filtering.');
        setDiagBadge(diagBadgeCourses, 'warn', 'Courses: 0');
        hideActivitiesFetchProgress(0);
        if (announcementsListEl) announcementsListEl.innerHTML = '<p class="settings-desc" style="text-align:center;padding:24px;">No enrolled courses found for this semester.</p>';
        if (assignmentsListEl) assignmentsListEl.innerHTML = '<p class="settings-desc" style="text-align:center;padding:24px;">No enrolled courses found.</p>';
        if (attendanceListEl) attendanceListEl.innerHTML = '<p class="settings-desc" style="text-align:center;padding:24px;">No enrolled courses found.</p>';
        return;
      }

      // 1.5. Automatic OCC Discovery for unconfigured courses
      const isGuessedOcc = (cid) => typeof OccTrust !== 'undefined' && OccTrust.isGuessed(cid);
      const OCC_RETRY_MS = 24 * 60 * 60 * 1000;
      let occRetryAt = {};
      try {
        const got = await chrome.storage.local.get('courseOccGuessRetryAt');
        if (got && got.courseOccGuessRetryAt && typeof got.courseOccGuessRetryAt === 'object') occRetryAt = got.courseOccGuessRetryAt;
      } catch (e) { occRetryAt = {}; }
      const retryGuessed = coursesData.filter(c => courseOccs && courseOccs[c.id] && isGuessedOcc(c.id) && !(Date.now() - (Number(occRetryAt[c.id]) || 0) < OCC_RETRY_MS));
      const missingOccCourses = coursesData.filter(c => !courseOccs || !courseOccs[c.id]).concat(retryGuessed);
      if (retryGuessed.length > 0) {
        retryGuessed.forEach(c => { occRetryAt[c.id] = Date.now(); });
        try { await chrome.storage.local.set({ courseOccGuessRetryAt: occRetryAt }); } catch (e) { /* best effort */ }
      }
      // Only courses with no OCC at all show the OCC overlay; retrying guessed ones stays quiet.
      const loudOcc = coursesData.some(c => !courseOccs || !courseOccs[c.id]);
      if (missingOccCourses.length > 0 && typeof fetchUserCourseOccs === 'function') {
        if (loudOcc) {
          showOccNotification('loading');
          updateActivitiesFetchProgress(
            20,
            (currentLang === 'zh') ? '⚡ 正在自动识别课程 OCC 组别...' : '⚡ Loading OCC groups from SPeCTRUM...',
            'Loading OCC',
            'AUTO OCC DISCOVERY'
          );
        }
        logDiag('Sync:OCC', `⚡ Auto-detecting OCCs for ${missingOccCourses.length} unconfigured course(s)...`);
        try {
          const detectedOccs = await fetchUserCourseOccs(missingOccCourses, {
            sesskey: (typeof fetchRes !== 'undefined' ? fetchRes?.sesskey : ''),
            userId: (typeof fetchRes !== 'undefined' ? fetchRes?.userId : 0),
            userName: (typeof fetchRes !== 'undefined' ? fetchRes?.userName : '')
          });
          let anyNewOcc = false;
          let detectedCount = 0;
          Object.keys(detectedOccs).forEach(cid => {
            if (detectedOccs[cid] && (!courseOccs[cid] || isGuessedOcc(cid))) {
              courseOccs[cid] = String(detectedOccs[cid]);
              if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
              anyNewOcc = true;
              detectedCount++;
              logDiag('Sync:OCC', `✔ Auto-detected OCC ${detectedOccs[cid]} for course [${cid}]`);
            }
          });
          if (anyNewOcc) {
            await chrome.storage.local.set({ courseOccs });
            popupRenderOccPreferencesTable();
            const msg = (currentLang === 'zh')
              ? `✔ 已自动识别 ${detectedCount} 门课程 OCC！`
              : `✔ Auto-detected ${detectedCount} course OCC(s)!`;
            showOccNotification('success', msg);
          } else {
            if (loudOcc) showOccNotification('success');
          }
        } catch (e) {
          logDiag('Sync:OCC', 'Auto OCC detection note: ' + (e?.message || e));
          if (loudOcc) showOccNotification('success');
        }
      }

      // 2. Ensure every course has a fallback OCC without blocking user with popups
      coursesData.forEach(c => {
        if (!courseOccs[c.id]) {
          courseOccs[c.id] = '1';
          if (typeof OccTrust !== 'undefined') OccTrust.markGuessed(c.id, '1');
        }
      });
      await chrome.storage.local.set({ courseOccs });
      popupRenderOccPreferencesTable();

      // 2. Fetch all activities across courses within active date window
      const allAnnouncements = [];
      const allAssignments = [];
      const allAttendances = [];

      // Calculate minCutoffTimestamp (max 1 month window!)
      const minCutoffTimestamp = dateRangeStart 
        ? new Date(dateRangeStart + 'T00:00:00').getTime() 
        : (Date.now() - 31 * 24 * 3600 * 1000);

      const coursesToScan = filterCoursesByScope(coursesData, courseScope);
      try { chrome.storage.local.set({ workCheckCourses: coursesToScan.filter(c => c && c.id && /^\d+$/.test(String(c.id))).map(c => ({ id: String(c.id), code: c.code || '', name: c.name || '' })) }).catch(() => {}); } catch (e) {}
      const totalCourses = coursesToScan.length;
      logDiag('Courses:ToScan', `Courses queued to scan (${totalCourses}): ` + coursesToScan.map(c => `[${c.id}] ${c.code || c.name}`).join(', '));
      setDiagBadge(diagBadgeCourses, 'ok', `Courses: ${totalCourses}`);

      updateActivitiesFetchProgress(
        25,
        `Courses queued (${totalCourses}). Scanning activities & attendance...`,
        `0 of ${totalCourses} courses`,
        'SYNCING ACTIVITIES & ATTENDANCE'
      );

      const hasCourse129 = coursesToScan.some(c => String(c.id) === '129');
      logDiag('Courses:Check', `Target Course 129 in scan list? ${hasCourse129 ? '✔ YES' : '❌ NO'}`);

      // Fetch in small batches of 2 courses to prevent SPeCTRUM concurrency drops & 429 errors
      const batchSize = 2;
      const totalSubSteps = Math.max(1, coursesToScan.length * 3);
      let completedSubSteps = 0;

      for (let i = 0; i < coursesToScan.length; i += batchSize) {
        const batch = coursesToScan.slice(i, i + batchSize);
        const batchNames = batch.map(c => c.code || c.name).join(', ');
        const doneCount = Math.min(i + batch.length, coursesToScan.length);
        const batchProgressStr = `${doneCount}/${coursesToScan.length}`;

        logDiag('Sync:Batch', `Scanning batch [${batchProgressStr}]: ${batchNames}...`);
        if (announcementsLoadingEl) announcementsLoadingEl.textContent = `Syncing notices: [${batchNames}] (${batchProgressStr})...`;
        if (assignmentsLoadingEl) assignmentsLoadingEl.textContent = `Syncing tasks: [${batchNames}] (${batchProgressStr})...`;
        if (attendanceLoadingEl) attendanceLoadingEl.textContent = `Syncing attendance: [${batchNames}] (${batchProgressStr})...`;

        await Promise.all(batch.map(async (course, batchIdx) => {
          const courseId = String(course.id);
          const courseLabel = course.code || course.name;
          const userOcc = courseOccs[courseId] || defaultOcc || '';
          const globalCourseNum = i + batchIdx + 1;

          // Track each individual sub-operation so progress makes continuous small steps!
          const annPromise = fetchCourseAnnouncements(courseId, course.code, course.name, minCutoffTimestamp)
            .then(res => {
              completedSubSteps++;
              const pct = 25 + Math.round((completedSubSteps / totalSubSteps) * 67);
              updateActivitiesFetchProgress(
                pct,
                `Scanning notices: [${courseLabel}]`,
                `Course ${globalCourseNum}/${coursesToScan.length} · Notices`
              );
              return res;
            });

          const assignPromise = fetchCourseAssignments(courseId, course.code, course.name, 0)
            .then(res => {
              completedSubSteps++;
              const pct = 25 + Math.round((completedSubSteps / totalSubSteps) * 67);
              updateActivitiesFetchProgress(
                pct,
                `Scanning tasks & deadlines: [${courseLabel}]`,
                `Course ${globalCourseNum}/${coursesToScan.length} · Tasks`
              );
              return res;
            });

          const attPromise = fetchCourseAttendance(courseId, course.code, course.name, userOcc, 0)
            .then(res => {
              completedSubSteps++;
              const pct = 25 + Math.round((completedSubSteps / totalSubSteps) * 67);
              updateActivitiesFetchProgress(
                pct,
                `Scanning attendance records: [${courseLabel}]`,
                `Course ${globalCourseNum}/${coursesToScan.length} · Attendance`
              );
              return res;
            });

          // Use Promise.allSettled so an error in attendance or announcements NEVER drops assignments!
          const results = await Promise.allSettled([annPromise, assignPromise, attPromise]);

          const [annRes, assignRes, attRes] = results;

          if (annRes.status === 'fulfilled' && annRes.value && Array.isArray(annRes.value)) {
            allAnnouncements.push(...annRes.value);
          }
          if (assignRes.status === 'fulfilled' && assignRes.value && Array.isArray(assignRes.value)) {
            allAssignments.push(...assignRes.value);
          }
          if (attRes.status === 'fulfilled' && attRes.value) {
            const countBefore = allAttendances.length;
            if (Array.isArray(attRes.value)) allAttendances.push(...attRes.value);
            else allAttendances.push(attRes.value);
            const added = allAttendances.length - countBefore;
            logDiag('Attendance:SyncBatch', `[${courseId}] Enqueued ${added} attendance activity record(s).`);
          } else if (attRes.status === 'rejected') {
            logDiag('Attendance:Err', `Course ${courseId} attendance rejected: ${attRes.reason?.message || attRes.reason}`);
          }
        }));
      }

      if (mySyncController && mySyncController.signal.aborted) {
        logDiag('Sync', 'Preempted sync finished its fetches; discarding its results so the newer sync owns the data.');
        return;
      }
      // Non-destructive update: Only overwrite if fresh data was successfully retrieved
      if (allAnnouncements.length > 0) {
        announcementsData = allAnnouncements.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      }
      if (allAssignments.length > 0) {
        assignmentsData = sanitizeAssignments(allAssignments);
      }
      if (allAttendances.length > 0) {
        attendancesData = sanitizeAttendances(allAttendances);
        logDiag('Attendance:State', `Updated attendancesData with ${attendancesData.length} activity record(s) (${attendancesData.reduce((acc, a) => acc + (a.sessions?.length || 0), 0)} total session(s)).`);
      } else if (attendancesData.length === 0) {
        const cached = await chrome.storage.local.get(['cachedAttendances']);
        if (cached && Array.isArray(cached.cachedAttendances) && cached.cachedAttendances.length > 0) {
          attendancesData = sanitizeAttendances(cached.cachedAttendances);
          logDiag('Attendance:CacheFallback', `Preserved ${attendancesData.length} attendance record(s) from local cache (${attendancesData.reduce((acc, a) => acc + (a.sessions?.length || 0), 0)} total session(s)).`);
        }
      }

      logDiag('Sync:Summary', `Sync finished. Total notices: ${allAnnouncements.length}, tasks: ${allAssignments.length}, attendance activities: ${allAttendances.length}`);
      if (typeof TimeEditFetcher !== 'undefined') { TimeEditFetcher.refreshIfDue(coursesData, courseOccs).catch(() => {}); }
      setDiagBadge(diagBadgeAtt, allAttendances.length > 0 ? 'ok' : 'warn', `Attendance: ${allAttendances.length}`);
      if (allAttendances.length === 0) {
        logDiag('Attendance:Warn', '⚠️ No accessible attendance activities with sessions found across scanned courses.');
      }

      updateActivitiesFetchProgress(
        95,
        `Processing ${allAnnouncements.length} notices, ${allAssignments.length} tasks, ${allAttendances.length} attendance activities...`,
        'Finalizing'
      );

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
      popupDebounceSaveCache();
      try { chrome.storage.local.set({ lastActivitiesSyncAt: Date.now() }).catch(() => {}); } catch (e) {}

      updateActivitiesFetchProgress(
        98,
        'Finalizing viewports & metrics...',
        'Almost done'
      );

      if (activitiesCacheBadge) {
        activitiesCacheBadge.textContent = '⚡ Updated Live';
        activitiesCacheBadge.style.display = 'inline-flex';
      }

      if (statusIndicator) {
        statusIndicator.className = 'status-indicator ready';
        statusIndicator.innerHTML = '<span class="dot"></span> <span id="status-text">Connected</span>';
      }

      updateActivitiesFetchProgress(
        100,
        `Synced: ${allAnnouncements.length} notices, ${allAssignments.length} tasks, ${allAttendances.length} attendance activities.`,
        'Done'
      );
      hideActivitiesFetchProgress(1200);

    } catch (err) {
      if (err?.name === 'AbortError' || err?.message?.includes('aborted')) {
        logDiag('Sync', `Sync operation was aborted: ${err?.message || err}`);
      } else {
        logDiag('Sync:Crash', `Sync encountered an unhandled error: ${err?.message || err}`, err?.stack);
        console.log('[SPeCTRUM Pro] Activities sync note:', err?.message || err);
      }
    } finally {
      if (currentSyncAbortController === mySyncController) {
        isSyncingActivities = false;
        syncStartTime = 0;
        currentSyncAbortController = null;
      }
      updateSyncButtonSpinState(false, 'Sync');
      if (announcementsLoadingEl) announcementsLoadingEl.style.display = 'none';
      if (assignmentsLoadingEl) assignmentsLoadingEl.style.display = 'none';
      if (attendanceLoadingEl) attendanceLoadingEl.style.display = 'none';
      hideActivitiesFetchProgress(1200);
    }
  }

  // Update KPI Cards and Badges
  function updateKpiCards() {
    const annCount = announcementsData.filter(a => !(typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a))).length;
    const visibleAssigns = assignmentsData.filter(a => !isAssignmentHidden(a));
    const pendingCount = visibleAssigns.filter(a => !a.isSubmitted).length;
    const overdueCount = visibleAssigns.filter(a => a.isOverdue).length;
    const visibleAtt = attendancesData.filter(a => !isAttendanceHidden(a));
    const activeAttCount = visibleAtt.filter(a => a.activeSession != null).length;
    const upcomingSessionsCount = visibleAtt.reduce((acc, a) => acc + (a.sessions ? a.sessions.filter(s => s.isFuture).length : 0), 0);

    if (kpiAnnouncementsCount) kpiAnnouncementsCount.textContent = annCount;
    if (kpiPendingCount) kpiPendingCount.textContent = pendingCount;
    if (kpiOverdueCount) kpiOverdueCount.textContent = overdueCount;
    if (kpiOverdueCard) {
      kpiOverdueCard.classList.toggle('has-overdue', overdueCount > 0);
    }

    if (kpiActiveAttCount) {
      const lbl = kpiActiveAttCard ? kpiActiveAttCard.querySelector('.kpi-lbl') : null;
      if (activeAttCount > 0) {
        kpiActiveAttCount.textContent = activeAttCount;
        if (lbl) lbl.textContent = 'Open Now';
      } else if (upcomingSessionsCount > 0) {
        kpiActiveAttCount.textContent = upcomingSessionsCount;
        if (lbl) lbl.textContent = 'Upcoming Classes';
      } else {
        kpiActiveAttCount.textContent = visibleAtt.length;
        if (lbl) lbl.textContent = 'Tracked Courses';
      }
    }

    const countSubTest = document.getElementById('count-sub-test');
    if (countSubAnn) countSubAnn.textContent = annCount;
    if (countSubAssign) countSubAssign.textContent = visibleAssigns.filter(a => !isTestActivity(a)).length;
    if (countSubTest) countSubTest.textContent = visibleAssigns.filter(a => isTestActivity(a)).length;
    if (countSubAtt) {
      countSubAtt.textContent = activeAttCount > 0 
        ? `${activeAttCount} Open` 
        : (upcomingSessionsCount > 0 ? `${upcomingSessionsCount}` : visibleAtt.length);
    }

    if (btnAutoTakeAttendance) {
      if (activeAttCount > 0) {
        btnAutoTakeAttendance.classList.add('glowing');
      } else {
        btnAutoTakeAttendance.classList.remove('glowing');
      }
    }

    if (badgeActivitiesCount) {
      const urgentTotal = overdueCount + activeAttCount;
      if (urgentTotal > 0) {
        badgeActivitiesCount.textContent = urgentTotal;
        badgeActivitiesCount.style.display = 'inline-flex';
      } else {
        badgeActivitiesCount.style.display = 'none';
      }
    }

    // Keep sidebar rail badge counts in sync
    if (typeof syncRailCounts === 'function') syncRailCounts();
  }
