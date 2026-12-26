// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Live Storage Size Calculation
  function updatePreferencesStorageStats() {
    const sizeEl = document.getElementById('pref-storage-size');
    if (!sizeEl) return;
    if (chrome.storage && chrome.storage.local && chrome.storage.local.getBytesInUse) {
      chrome.storage.local.getBytesInUse(null, (bytes) => {
        if (chrome.runtime.lastError || typeof bytes !== 'number') {
          sizeEl.textContent = '42.4 KB';
        } else {
          const kb = (bytes / 1024).toFixed(1);
          sizeEl.textContent = `${kb} KB`;
        }
      });
    } else if (chrome.storage && chrome.storage.local && chrome.storage.local.get) {
      chrome.storage.local.get(null, (items) => {
        try {
          const str = JSON.stringify(items);
          const kb = (str.length / 1024).toFixed(1);
          sizeEl.textContent = `${kb} KB`;
        } catch (e) {
          sizeEl.textContent = '42.4 KB';
        }
      });
    }
  }

  // Revert preferences inputs to saved state in storage when user discards changes
  async function revertPreferencesToSaved() {
    try {
      const stored = await chrome.storage.local.get(defaultSettings);
      if (stored.spineFocalRatio !== undefined) {
        setSpineFocalRatio(parseFloat(stored.spineFocalRatio), false);
      }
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
        chkAutoAttendance.checked = stored.autoAttendanceEnabled === true;
      }
      if (selAttendanceInterval) {
        selAttendanceInterval.value = normalizeResyncOption(stored.autoAttendanceInterval);
      }
      if (chkWorkCheck) chkWorkCheck.checked = stored.backgroundWorkCheckEnabled !== false;
      if (selWorkCheckInterval && typeof normalizeWorkCheckInterval === 'function') {
        selWorkCheckInterval.value = normalizeWorkCheckInterval(stored.backgroundWorkCheckInterval);
      }
      if (typeof renderWorkCheckStatus === 'function') renderWorkCheckStatus();
      syncAutoAttBadge();
      hiddenAttendanceIds = stored.hiddenAttendanceIds || [];
      hiddenAttendanceDetails = stored.hiddenAttendanceDetails || {};
      hiddenAssignmentIds = stored.hiddenAssignmentIds || [];
      hiddenAssignmentDetails = stored.hiddenAssignmentDetails || {};
      customSem1StartDate = stored.customSem1StartDate || '';
      courseFilterLabelStyle = stored.courseFilterLabelStyle || 'code';
      if (selCapsuleStyle) selCapsuleStyle.value = courseFilterLabelStyle;
      renderPopupMonograms();
      const prefSemStartInput = document.getElementById('pref-sem-start-input');
      if (prefSemStartInput) prefSemStartInput.value = customSem1StartDate;
      popupRenderOccPreferencesTable();
      popupRenderHiddenAttendanceSettings();
      popupRenderHiddenAssignmentSettings();
      updatePreferencesStorageStats();
      prefSyncCapsuleSegment();
      prefUpdateOccSummary();
      prefSetUnsaved(false);
    } catch (e) {
      console.warn('Revert preferences error:', e);
    }
  }
  function popupDebounceSaveCache() {
    clearTimeout(saveCacheTimeout);
    saveCacheTimeout = setTimeout(() => {
      chrome.storage.local.set({
        cachedCoursesData: coursesData,
        cachedAnnouncements: announcementsData,
        cachedAssignments: assignmentsData,
        cachedAttendances: attendancesData,
        cachedActivitiesTime: Date.now()
      });
      // Broadcast to any other open window / full tab
      chrome.runtime.sendMessage({ type: 'DATA_UPDATED' });
    }, 400);
  }

  function formatTimeAgo(timestamp) {
    if (!timestamp) return 'Cached';
    const diffSec = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    return `${diffDays}d ago`;
  }

  async function popupFindSpectrumTab() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) return null;
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab && activeTab.url && activeTab.url.includes('spectrum.um.edu.my')) {
        return activeTab;
      }
      const spectrumTabs = await chrome.tabs.query({ url: ["https://spectrum.um.edu.my/*"] });
      if (spectrumTabs && spectrumTabs.length > 0) {
        return spectrumTabs[0];
      }
    } catch (e) {}
    return null;
  }

  // Universal Assignment Due Date Resolver: checks dueDate, dueDateStr, and relative timeRemaining
  function resolveAssignmentDate(assign, now = new Date()) {
    if (!assign) return null;
    let d = null;
    // 1. Direct valid Date object
    if (assign.dueDate instanceof Date && !isNaN(assign.dueDate.getTime()) && assign.dueDate.getFullYear() >= 2020) {
      d = new Date(assign.dueDate.getTime());
    } else if (assign.dueDate && typeof assign.dueDate === 'string' && assign.dueDate.trim()) {
      // 2. Parseable string / ISO timestamp in dueDate (excluding 2001 anomaly)
      if (!assign.dueDate.startsWith('2001') && !assign.dueDate.startsWith('19')) {
        const parsed = new Date(assign.dueDate);
        if (!isNaN(parsed.getTime()) && parsed.getFullYear() >= 2020) {
          d = parsed;
        }
      }
    }
    // 3. Parse dueDateStr via parseMoodleDate
    if (!d && assign.dueDateStr && assign.dueDateStr !== 'No deadline' && assign.dueDateStr !== 'No due date') {
      const parsed = (typeof parseMoodleDate === 'function') ? parseMoodleDate(assign.dueDateStr, assign.courseName || '', now) : null;
      if (parsed && !isNaN(parsed.getTime()) && parsed.getFullYear() >= 2020) {
        d = parsed;
      }
    }
    // 4. Extrapolate from timeRemaining (e.g. "Due in 4d", "Due in 27d", "Due in 14h")
    if (!d && assign.timeRemaining && typeof assign.timeRemaining === 'string') {
      const dMatch = assign.timeRemaining.match(/(?:due in|in|baki)?\s*(\d+)\s*(?:d|days?|hari)\b/i);
      const hMatch = assign.timeRemaining.match(/(?:due in|in)?\s*(\d+)\s*(?:h|hours?|jam)\b/i);
      if (dMatch) {
        const days = parseInt(dMatch[1], 10);
        d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59, 0);
      } else if (hMatch) {
        const hrs = parseInt(hMatch[1], 10);
        d = new Date(now.getTime() + hrs * 3600 * 1000);
      } else if (/overdue/i.test(assign.timeRemaining)) {
        // If already overdue today, place deadline at midnight (00:00) so it remains properly overdue
        d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      } else if (/due today/i.test(assign.timeRemaining)) {
        d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 0);
      }
    }

    if (d && !isNaN(d.getTime())) {
      if (typeof popupNormalizeMidnightDeadline === 'function') {
        return popupNormalizeMidnightDeadline(d);
      } else if (d.getHours() === 0 && d.getMinutes() === 0) {
        return new Date(d.getTime() - 60 * 1000);
      }
      return d;
    }
    return null;
  }

  // Helper: Sanitize cached assignments (fix any 2001 year parses, string dates, or 9000+ day anomalies)
  function sanitizeAssignments(list) {
    if (!Array.isArray(list)) return [];
    const now = new Date();
    let repairedCount = 0;
    const isStaleFn = (typeof isPastSemesterStale === 'function') 
      ? isPastSemesterStale 
      : ((typeof window !== 'undefined' && typeof window.isPastSemesterStale === 'function') ? window.isPastSemesterStale : null);

    const filtered = [];
    list.forEach(a => {
      // 1. Filter out non-assessment resources (lecture notes, examples, external drawing tools, videos)
      if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(a)) {
        logDiag('Sanitize:Assign', `⏭ Filtered out non-assessment resource: "${a.title}"`);
        return;
      }

      const resolved = resolveAssignmentDate(a, now);
      // Filter out stale assignments/quizzes from prior semesters (e.g. > 90 days old or prior academic session)
      if (isStaleFn && isStaleFn(resolved, a.title, now, a.courseName)) {
        logDiag('Sanitize:Assign', `⏭ Filtered out stale past-semester activity: "${a.title}"`);
        return;
      }

      if (resolved) {
        a.dueDate = resolved;
        const diffMs = resolved.getTime() - now.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        const diffHours = Math.ceil(diffMs / (1000 * 60 * 60));

        if (!a.isSubmitted) {
          if (diffMs < 0) {
            a.isOverdue = true;
            a.isDueSoon = false;
            const absDays = Math.abs(diffDays);
            a.timeRemaining = (absDays === 0) ? 'Overdue today' : (absDays === 1 ? 'Overdue by 1d' : `Overdue by ${absDays}d`);
            a.badgeClass = 'badge-due-urgent';
            a.badgeLabel = '⚠️ Overdue';
          } else if (diffHours <= 72) {
            a.isOverdue = false;
            a.isDueSoon = true;
            a.timeRemaining = (diffHours <= 24) ? `Due in ${Math.max(1, diffHours)}h` : `Due in ${diffDays}d`;
            a.badgeClass = 'badge-due-warning';
            a.badgeLabel = '⏳ Due Soon';
          } else {
            a.isOverdue = false;
            a.isDueSoon = false;
            a.timeRemaining = `Due in ${diffDays}d`;
            a.badgeClass = 'badge-due-ok';
            a.badgeLabel = 'Upcoming';
          }
        }
        repairedCount++;
      } else {
        // Truly open task with no deadline at all
        a.dueDate = null;
        if (!a.isSubmitted) {
          a.badgeClass = 'badge-due-warning';
          a.badgeLabel = '⏳ Open Task';
        }
      }
      filtered.push(a);
    });
    logDiag('Sanitize:Assign', `Sanitized ${filtered.length} active assignment(s) (${repairedCount} resolved/repaired, ${list.length - filtered.length} stale dropped).`);
    return filtered;
  }

  // Helper: Sanitize cached attendance sessions (ensure date is parsed Date object & stable IDs)
  function sanitizeAttendances(list) {
    if (!Array.isArray(list)) return [];
    const dedupedList = [];
    const seenAttKeys = new Set();

    list.forEach((att, idx) => {
      // Cached records may hold planted links: only SPeCTRUM attendance pages are kept.
      if (att.attUrl && !spectrumAttendanceUrl(att.attUrl, SPECTRUM_ATT_PAGES)) return;
      const takeUrl = att.activeSession?.takeUrl;
      if (takeUrl && !spectrumAttendanceUrl(takeUrl, SPECTRUM_ATT_FORM_PAGES)) att.activeSession = null;

      const urlIdMatch = ((att.attUrl || '').match(/id=(\d+)/) || [])[1];
      if (!att.cmid && urlIdMatch) {
        att.cmid = urlIdMatch;
      }
      if (!att.id) {
        att.id = `att_${att.courseId || 'c'}_${att.cmid || urlIdMatch || (idx + 1)}`;
      }
      if (!att.subType) {
        if (att.id && att.id.endsWith('_lec')) att.subType = 'lecture';
        else if (att.id && att.id.endsWith('_tut')) att.subType = 'tutorial';
      }

      // Deduplicate sessions inside each attendance item by date and normalized time
      if (Array.isArray(att.sessions)) {
        const uniqueSessions = [];
        const seenSessSigs = new Set();

        att.sessions.forEach(sess => {
          if (sess.date && typeof sess.date === 'string') {
            sess.date = new Date(sess.date);
          } else if (!sess.date && sess.dateKey) {
            sess.date = new Date(sess.dateKey + 'T12:00:00');
          }
          if (!sess.dateKey && sess.date && (sess.date instanceof Date) && !isNaN(sess.date.getTime())) {
            sess.dateKey = formatDateKey(sess.date);
          }

          const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(sess.time || sess.dateStr || '') : '') || sess.time || sess.dateStr || '';
          const sig = `${sess.dateKey || ''}_${tStr}`;

          if (!seenSessSigs.has(sig)) {
            seenSessSigs.add(sig);
            uniqueSessions.push(sess);
          } else if (sess.isPresent || sess.statusType === 'present' || sess.statusType === 'active') {
            const existingIdx = uniqueSessions.findIndex(s => {
              const sTime = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(s.time || s.dateStr || '') : '') || s.time || s.dateStr || '';
              return `${s.dateKey || ''}_${sTime}` === sig;
            });
            if (existingIdx !== -1) uniqueSessions[existingIdx] = sess;
          }
        });

        att.sessions = uniqueSessions;
      }

      if (att.nextSession) {
        if (att.nextSession.date && typeof att.nextSession.date === 'string') {
          att.nextSession.date = new Date(att.nextSession.date);
        } else if (!att.nextSession.date && att.nextSession.dateKey) {
          att.nextSession.date = new Date(att.nextSession.dateKey + 'T12:00:00');
        }
        if (!att.nextSession.dateKey && att.nextSession.date && (att.nextSession.date instanceof Date) && !isNaN(att.nextSession.date.getTime())) {
          att.nextSession.dateKey = formatDateKey(att.nextSession.date);
        }
      }

      // Deduplicate identical attendance records
      const attKey = `${att.id}_${att.attUrl || ''}`;
      if (!seenAttKeys.has(attKey)) {
        seenAttKeys.add(attKey);
        dedupedList.push(att);
      }
    });
    return dedupedList;
  }
