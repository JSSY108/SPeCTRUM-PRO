// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.
function popupBoot3() {
  if (stored.spineFocalRatio !== undefined) {
    setSpineFocalRatio(parseFloat(stored.spineFocalRatio), false);
  }
  initSpineFocalControls();
  if (chkMaterialsOnly) chkMaterialsOnly.checked = stored.materialsOnly !== false;
  if (chkExcludeSystem) chkExcludeSystem.checked = stored.excludeSystem !== false;
  if (chkExts && chkExts.length > 0) {
    chkExts.forEach(chk => {
      chk.checked = (stored.extensions || defaultSettings.extensions).includes(chk.value);
    });
  }
  defaultOcc = stored.defaultOcc || '';
  if (defaultOccInput) defaultOccInput.value = defaultOcc || '4';
  courseOccs = stored.courseOccs || {};
  if (chkAutoAttendance) {
    chkAutoAttendance.checked = stored.autoAttendanceEnabled !== false;
    chkAutoAttendance.addEventListener('change', async () => {
      syncAutoAttBadge();
      const enabled = chkAutoAttendance.checked;
      await chrome.storage.local.set({ autoAttendanceEnabled: enabled });
      chrome.runtime.sendMessage({ type: 'UPDATE_ALARM_SETTINGS' });
    });
  }
  if (chkSessionKeepAlive) {
    chkSessionKeepAlive.checked = stored.sessionKeepAliveEnabled !== false;
    chkSessionKeepAlive.addEventListener('change', async () => {
      await chrome.storage.local.set({ sessionKeepAliveEnabled: chkSessionKeepAlive.checked });
    });
  }
  if (selAttendanceInterval) {
    selAttendanceInterval.value = normalizeResyncOption(stored.autoAttendanceInterval);
    selAttendanceInterval.addEventListener('change', async () => {
      syncAutoAttBadge();
      const val = parseInt(selAttendanceInterval.value, 10) || 240;
      await chrome.storage.local.set({ autoAttendanceInterval: val });
      chrome.runtime.sendMessage({ type: 'UPDATE_ALARM_SETTINGS' });
    });
  }
  syncAutoAttBadge();
  if (typeof initWorkCheckPrefs === 'function') initWorkCheckPrefs(stored);

  // Auto-Attendance Friendly Guide (Collapsible Box)
  btnAutoAttInfo = document.getElementById('btn-auto-att-info');
  infoBox = document.getElementById('pref-auto-att-info-box');
  btnCloseInfo = document.getElementById('btn-close-auto-att-info');
  if (btnAutoAttInfo && infoBox && !btnAutoAttInfo._hasInfoListener) {
    btnAutoAttInfo._hasInfoListener = true;
    btnAutoAttInfo.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const isClosed = infoBox.style.display === 'none' || !infoBox.style.display;
      infoBox.style.display = isClosed ? 'block' : 'none';
    });
  }
  if (btnCloseInfo && infoBox && !btnCloseInfo._hasCloseListener) {
    btnCloseInfo._hasCloseListener = true;
    btnCloseInfo.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      infoBox.style.display = 'none';
    });
  }
  prefInitLayout(); prefSetUnsaved(false); prefSyncCapsuleSegment();
  selCapsuleStyle = document.getElementById('sel-course-capsule-style');
  courseFilterLabelStyle = stored.courseFilterLabelStyle || 'code';
  if (selCapsuleStyle) {
    selCapsuleStyle.value = courseFilterLabelStyle;
    prefSyncCapsuleSegment();
    selCapsuleStyle.addEventListener('change', async () => {
      courseFilterLabelStyle = selCapsuleStyle.value;
      prefSyncCapsuleSegment();
      await chrome.storage.local.set({ courseFilterLabelStyle: courseFilterLabelStyle });
      renderPopupMonograms();
    });
  }

  hiddenAttendanceIds = stored.hiddenAttendanceIds || [];
  hiddenAttendanceDetails = stored.hiddenAttendanceDetails || {};
  hiddenAssignmentIds = stored.hiddenAssignmentIds || [];
  hiddenAssignmentDetails = stored.hiddenAssignmentDetails || {};
  customSem1StartDate = stored.customSem1StartDate || '';
  prefSemStartInput = document.getElementById('pref-sem-start-input');
  btnResetSemStart = document.getElementById('btn-reset-sem-start');
  if (prefSemStartInput) {
    prefSemStartInput.value = customSem1StartDate || '2026-10-05';
  }
  // UM's hardcoded calendar covers today, so "Week 1 starts on" has no effect: hide it (.pref-row is display:flex)
  const semStartRow = document.getElementById('pref-sem-start-row');
  if (semStartRow) semStartRow.hidden = !!(typeof UmAcademicCalendar !== 'undefined' && UmAcademicCalendar.on(new Date()));
  if (btnResetSemStart) {
    btnResetSemStart.addEventListener('click', async () => {
      customSem1StartDate = '';
      if (prefSemStartInput) prefSemStartInput.value = '2026-10-05';
      await chrome.storage.local.set({ customSem1StartDate: '' });
      updateDateHeroHeader(activeDateFilterObj || new Date());
      if (typeof renderCalendarView === 'function') {
        renderCalendarView(miniCalYear, miniCalMonth);
      }
      if (typeof updateFullTabHeader === 'function') updateFullTabHeader();
    });
  }

  document.querySelectorAll('.pref-mime-pill').forEach(pill => {
    const chk = pill.querySelector('.chk-ext');
    if (chk) chk.addEventListener('change', syncMimePills);
  });
  syncMimePills();

  // Default Academic OCC Stepper
  btnDefaultOccMinus = document.getElementById('btn-default-occ-minus');
  btnDefaultOccPlus = document.getElementById('btn-default-occ-plus');
  if (btnDefaultOccMinus && defaultOccInput) {
    btnDefaultOccMinus.addEventListener('click', () => {
      let cur = parseInt(defaultOccInput.value.trim() || '4', 10);
      if (isNaN(cur) || cur <= 1) cur = 1;
      else cur -= 1;
      defaultOccInput.value = cur;
      defaultOcc = String(cur);
      if (occCoursesTable) {
        occCoursesTable.querySelectorAll('.occ-table-input').forEach(inp => {
          inp.placeholder = defaultOcc;
        });
      }
    });
  }
  if (btnDefaultOccPlus && defaultOccInput) {
    btnDefaultOccPlus.addEventListener('click', () => {
      let cur = parseInt(defaultOccInput.value.trim() || '4', 10);
      if (isNaN(cur) || cur < 1) cur = 1;
      else cur += 1;
      defaultOccInput.value = cur;
      defaultOcc = String(cur);
      if (occCoursesTable) {
        occCoursesTable.querySelectorAll('.occ-table-input').forEach(inp => {
          inp.placeholder = defaultOcc;
        });
      }
    });
  }
  if (defaultOccInput) {
    defaultOccInput.addEventListener('input', () => {
      defaultOcc = defaultOccInput.value.trim();
      if (occCoursesTable) {
        occCoursesTable.querySelectorAll('.occ-table-input').forEach(inp => {
          inp.placeholder = defaultOcc || '4';
        });
      }
    });
  }

  popupRenderHiddenAttendanceSettings();
  updatePreferencesStorageStats();

  // Save Preferences
  btnSaveSettings.addEventListener('click', async () => {
    const selectedExts = (chkExts && chkExts.length > 0)
      ? Array.from(chkExts).filter(c => c.checked).map(c => c.value)
      : (stored.extensions || defaultSettings.extensions);
    defaultOcc = defaultOccInput ? defaultOccInput.value.trim() : '';

    const inputs = occCoursesTable ? occCoursesTable.querySelectorAll('.occ-table-input') : [];
    inputs.forEach(inp => {
      const cid = inp.dataset.courseId;
      const val = inp.value.trim();
      if (val) {
        courseOccs[cid] = val;
      } else {
        delete courseOccs[cid];
      }
    });

    const autoAtt = chkAutoAttendance ? chkAutoAttendance.checked : true;
    const autoInt = selAttendanceInterval ? parseInt(selAttendanceInterval.value, 10) : 240;

    const semStartVal = prefSemStartInput ? (prefSemStartInput.value || '').trim() : customSem1StartDate;
    customSem1StartDate = (semStartVal === '2026-10-05') ? '' : semStartVal;
    await chrome.storage.local.set({
      materialsOnly: chkMaterialsOnly ? chkMaterialsOnly.checked : (stored.materialsOnly !== false),
      excludeSystem: chkExcludeSystem ? chkExcludeSystem.checked : (stored.excludeSystem !== false),
      extensions: selectedExts,
      defaultOcc: defaultOcc,
      courseOccs: courseOccs,
      autoAttendanceEnabled: autoAtt,
      autoAttendanceInterval: autoInt,
      hiddenAttendanceIds: hiddenAttendanceIds,
      hiddenAttendanceDetails: hiddenAttendanceDetails,
      spineFocalRatio: spineFocalRatio,
      courseFilterLabelStyle: (selCapsuleStyle ? selCapsuleStyle.value : courseFilterLabelStyle),
      customSem1StartDate: customSem1StartDate
    });
    courseFilterLabelStyle = selCapsuleStyle ? selCapsuleStyle.value : courseFilterLabelStyle;
    renderPopupMonograms();
    if (typeof updateDateHeroHeader === 'function') updateDateHeroHeader(activeDateFilterObj || new Date());
    if (typeof renderCalendarView === 'function') renderCalendarView(miniCalYear, miniCalMonth);
    if (typeof updateFullTabHeader === 'function') updateFullTabHeader();

    chrome.runtime.sendMessage({ type: 'UPDATE_ALARM_SETTINGS' });
    try {
      const logMsg = autoAtt
        ? `⚡ Auto-attendance enabled in preferences (resync every ${autoInt}m). Daemon activated.`
        : '🛑 Auto-attendance disabled in preferences. Background daemon & on-page assistant suspended.';
      chrome.runtime.sendMessage({
        type: 'LOG_EVENT',
        category: 'Settings',
        message: logMsg
      });
    } catch (e) {}
    setTimeout(renderNextCheckLabel, 600);

    prefSetUnsaved(false);
    updatePreferencesStorageStats();

    // CRITICAL: Synchronize all attendances with new preferences immediately!
    attendancesData.forEach(a => {
      a.userOcc = courseOccs[a.courseId] || defaultOcc || '';
    });
    await chrome.storage.local.set({ cachedAttendances: attendancesData });

    renderAllActivities();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    popupRenderAttendanceList();
    popupRenderOccPreferencesTable();
    popupRenderHiddenAttendanceSettings();
    updateKpiCards();
  });

  // Track any modifications made in Preferences pane
  prefPaneContainer = document.getElementById('tab-filters');
  if (prefPaneContainer) {
    prefPaneContainer.addEventListener('input', (e) => {
      if (e.target.closest('#btn-clear-cache') || e.target.closest('#btn-save-settings')) return;
      if (e.target.closest('[data-pref-autosave]')) return;
      prefSetUnsaved(true);
    });
    prefPaneContainer.addEventListener('change', (e) => {
      if (e.target.closest('#btn-clear-cache') || e.target.closest('#btn-save-settings')) return;
      if (e.target.closest('[data-pref-autosave]')) return;
      prefSetUnsaved(true);
    });
  }

  window.addEventListener('beforeunload', (e) => {
    if (hasUnsavedPreferences && (currentFullTabMode === 'preferences' || document.getElementById('tab-filters')?.classList.contains('active'))) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Auto-Detect All OCC Groups in Preferences
  btnAutoDetectAllOcc = document.getElementById('btn-autodetect-all-occ');
  if (btnAutoDetectAllOcc) {
    btnAutoDetectAllOcc.addEventListener('click', async () => {
      const origText = btnAutoDetectAllOcc.textContent;
      btnAutoDetectAllOcc.disabled = true;
      btnAutoDetectAllOcc.textContent = (currentLang === 'zh') ? '识别中...' : ((currentLang === 'bm') ? 'Mengesan...' : 'Detecting...');
      showOccNotification('loading');

      try {
        let coursesList = getKnownCoursesList();
        if (coursesList.length === 0) {
          const fetchRes = await fetchEnrolledCoursesDirectly();
          if (fetchRes && fetchRes.courses) {
            allCoursesDiscovered = fetchRes.allCourses || fetchRes.courses;
            coursesList = getKnownCoursesList();
          }
        }

        if (coursesList.length === 0) {
          if (resetOccStatus) {
            resetOccStatus.textContent = (currentLang === 'zh') ? '未检测到课程，请确保已登录 SPeCTRUM' : 'No courses found. Please ensure you are logged in.';
            resetOccStatus.style.display = 'block';
            setTimeout(() => { resetOccStatus.style.display = 'none'; }, 3000);
          }
          return;
        }

        const detected = await fetchUserCourseOccs(coursesList);
        let count = 0;
        Object.keys(detected).forEach(cid => {
          if (detected[cid]) {
            courseOccs[cid] = String(detected[cid]);
            if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
            count++;
          }
        });

        if (count > 0) {
          const occVals = Object.values(courseOccs);
          if (!defaultOcc && occVals.length > 0) defaultOcc = occVals[0];
          if (defaultOccInput && defaultOcc) defaultOccInput.value = defaultOcc;

          attendancesData.forEach(a => {
            a.userOcc = courseOccs[a.courseId] || defaultOcc || '';
          });

          await chrome.storage.local.set({
            defaultOcc,
            courseOccs,
            cachedAttendances: attendancesData
          });

          popupRenderOccPreferencesTable();
          renderAllActivities();
          showOccNotification('success');
          if (typeof syncPopupActivityStreams === 'function') syncPopupActivityStreams();

          if (resetOccStatus) {
            resetOccStatus.textContent = (currentLang === 'zh')
              ? `✔ 成功自动识别 ${count} 门课程的 OCC！`
              : ((currentLang === 'bm')
                ? `✔ Berjaya kesan OCC untuk ${count} kursus!`
                : `✔ Auto-detected OCC for ${count} course(s)!`);
            resetOccStatus.style.display = 'block';
            setTimeout(() => { resetOccStatus.style.display = 'none'; }, 3000);
          }
        } else {
          if (resetOccStatus) {
            resetOccStatus.textContent = (currentLang === 'zh') ? '未能自动识别 OCC，可手动输入' : 'Could not detect OCC groups automatically. You can set them manually.';
            resetOccStatus.style.display = 'block';
            setTimeout(() => { resetOccStatus.style.display = 'none'; }, 3500);
          }
        }
      } catch (err) {
        console.error('[OCC:AutoDetect] Error:', err);
      } finally {
        btnAutoDetectAllOcc.disabled = false;
        btnAutoDetectAllOcc.textContent = origText;
      }
    });
  }

  // Reset All OCC Preferences (Reset to initial state for testing)
  btnResetAllOcc = document.getElementById('btn-reset-all-occ');
  resetOccStatus = document.getElementById('reset-occ-status');
  if (btnResetAllOcc) {
    btnResetAllOcc.addEventListener('click', async () => {
      defaultOcc = '';
      courseOccs = {};
      if (defaultOccInput) defaultOccInput.value = '';
      if (quickOccInput) quickOccInput.value = '';

      attendancesData.forEach(a => {
        a.userOcc = '';
      });

      await chrome.storage.local.set({
        defaultOcc: '',
        courseOccs: {},
        cachedAttendances: attendancesData
      });

      logDiag('OCC:Reset', '✔ All OCC preferences cleared (Reset to None).');

      if (resetOccStatus) {
        resetOccStatus.style.display = 'block';
        setTimeout(() => { resetOccStatus.style.display = 'none'; }, 2500);
      }

      renderAllActivities();
      renderTimelineVisualizer();
      if (currentActivitiesMode === 'calendar') {
        renderCalendarView(calCurrentYear, calCurrentMonth);
      }
      popupRenderAttendanceList();
      popupRenderOccPreferencesTable();
      updateKpiCards();
    });
  }

  // 4. Cache & Helpers
  saveCacheTimeout = null;
}
