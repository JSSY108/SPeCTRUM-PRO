// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Shared Quick Auto-Take Action for both Popup and Full-Tab Header
  async function executeQuickAutoTake(triggerBtn) {
    const btns = [document.getElementById('btn-quick-auto-take'), document.getElementById('btn-fulltab-quick-auto-take')].filter(Boolean);
    const btnTexts = [document.getElementById('btn-quick-auto-take-text'), document.getElementById('btn-fulltab-quick-auto-take-text')].filter(Boolean);
    const openSessions = (attendancesData || []).filter(a => a.activeSession != null);

    btns.forEach(b => b.disabled = true);
    btnTexts.forEach(t => t.textContent = 'Checking...');

    try {
      if (openSessions.length > 0) {
        let submitted = 0;
        for (const att of openSessions) {
          if (att.activeSession.requiresPassword) {
            openPinModal(att);
            break;
          } else {
            const ok = await submitCourseAttendance(att, '', triggerBtn);
            if (ok) submitted++;
          }
        }
        btnTexts.forEach(t => {
          t.textContent = submitted > 0 ? `✔ Submitted (${submitted})!` : 'Auto-Take Now';
        });
      } else {
        // Trigger background service worker to check all enrolled courses in real time
        btnTexts.forEach(t => t.textContent = 'Scanning...');
        const bgRes = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ type: 'CHECK_ATTENDANCE_NOW' }, (res) => {
            resolve(res || {});
          });
        });

        // Sync cache and re-render
        const cached = await chrome.storage.local.get(['cachedAttendances', 'lastAttendanceCheckTime']);
        if (cached.cachedAttendances) {
          attendancesData = sanitizeAttendances(cached.cachedAttendances);
          popupRenderAttendanceList();
          renderTimelineVisualizer();
          updateKpiCards();
        }

        btnTexts.forEach(t => {
          if (bgRes && bgRes.results && bgRes.results.newlySubmitted > 0) {
            t.textContent = `✔ Marked (${bgRes.results.newlySubmitted})!`;
          } else {
            t.textContent = '✔ Up to Date';
          }
        });
      }
    } catch (err) {
      btnTexts.forEach(t => t.textContent = '❌ Failed');
    } finally {
      setTimeout(() => {
        btns.forEach(b => b.disabled = false);
        updateAttendanceDaemonStatus();
      }, 2200);
    }
  }

  // Hero Next / Ongoing Class Card & Quick Attendance Fallback
  function renderHeroNextClassCard() {
    const card = document.getElementById('hero-next-class-card');
    if (!card) return;

    let sessions = [];
    if (typeof popupExtractWeeklyTimetableSessions === 'function') {
      sessions = popupExtractWeeklyTimetableSessions();
    } else if (typeof window !== 'undefined' && typeof window.extractWeeklyTimetableSessions === 'function') {
      sessions = window.extractWeeklyTimetableSessions();
    }

    if (!Array.isArray(sessions) || sessions.length === 0) {
      card.style.display = 'none';
      return;
    }

    const now = new Date();
    const todayIndex = now.getDay();
    const nowMin = now.getHours() * 60 + now.getMinutes();

    // 1. Check for classes happening right now (within 10 min before start up to end time)
    const ongoing = sessions.find(s => s.dayIndex === todayIndex && nowMin >= (s.startMin - 10) && nowMin <= s.endMin);

    // 2. Check for upcoming classes today
    const upcomingToday = sessions
      .filter(s => s.dayIndex === todayIndex && s.startMin > nowMin)
      .sort((a, b) => a.startMin - b.startMin)[0];

    // 3. Check for upcoming classes tomorrow
    const tomorrowIndex = (todayIndex + 1) % 7;
    const upcomingTomorrow = sessions
      .filter(s => s.dayIndex === tomorrowIndex)
      .sort((a, b) => a.startMin - b.startMin)[0];

    const targetSession = ongoing || upcomingToday || upcomingTomorrow;
    if (!targetSession) {
      card.style.display = 'none';
      return;
    }

    const isOngoing = Boolean(ongoing);
    const isToday = isOngoing || Boolean(upcomingToday);

    const pill = document.getElementById('hero-status-pill');
    const codeEl = document.getElementById('hero-course-code');
    const typeEl = document.getElementById('hero-course-type');
    const nameEl = document.getElementById('hero-course-name');
    const timeEl = document.getElementById('hero-course-time');
    const venueEl = document.getElementById('hero-course-venue');
    const countEl = document.getElementById('hero-course-countdown');
    const btn = document.getElementById('btn-hero-attendance');
    const btnText = document.getElementById('btn-hero-attendance-text');

    if (pill) {
      if (isOngoing) {
        pill.textContent = 'HAPPENING NOW';
        pill.className = 'hero-status-pill is-live';
      } else if (isToday) {
        pill.textContent = 'UP NEXT TODAY';
        pill.className = 'hero-status-pill';
      } else {
        pill.textContent = 'UP NEXT TOMORROW';
        pill.className = 'hero-status-pill';
      }
    }

    const cleanCode = (typeof popupCleanSingleCourseCode === 'function' ? popupCleanSingleCourseCode(targetSession.courseCode) : targetSession.courseCode) || targetSession.courseCode || '--';
    if (codeEl) codeEl.textContent = cleanCode;
    if (typeEl) typeEl.textContent = targetSession.typeLabel || 'LEC';
    if (nameEl) nameEl.textContent = targetSession.courseName || cleanCode;
    if (timeEl) timeEl.textContent = targetSession.timeStr || '--:--';
    if (venueEl) venueEl.textContent = targetSession.venue || targetSession.occ || 'Campus';

    if (countEl) {
      if (isOngoing) {
        const remaining = Math.max(1, targetSession.endMin - nowMin);
        countEl.textContent = `${remaining}m left`;
      } else if (isToday) {
        const delta = targetSession.startMin - nowMin;
        countEl.textContent = delta <= 60 ? `Starts in ${delta}m` : `Starts in ${Math.round(delta / 60)}h`;
      } else {
        countEl.textContent = 'Tomorrow';
      }
    }

    // Match with attendancesData to check if attendance is open or available
    const matchingAtt = (attendancesData || []).find(a => {
      const aCode = typeof popupCleanSingleCourseCode === 'function' ? popupCleanSingleCourseCode(a.courseCode || '') : (a.courseCode || '');
      return aCode && cleanCode && aCode.toLowerCase() === cleanCode.toLowerCase();
    });

    const hasActiveSession = Boolean(matchingAtt && matchingAtt.activeSession);

    if (btnText) {
      if (hasActiveSession) {
        btnText.textContent = '⚡ Take Attendance (Open)';
      } else if (isOngoing) {
        btnText.textContent = '⚡ Take Attendance (Fallback)';
      } else {
        btnText.textContent = 'Open Attendance';
      }
    }

    if (btn) {
      btn._targetSession = targetSession;
      btn._matchingAtt = matchingAtt || null;
    }

    if (typeof syncHeroCardCollapseState === 'function') {
      syncHeroCardCollapseState();
    }

    card.style.display = 'flex';
  }

  // Submit Attendance Action
  async function submitCourseAttendance(att, password = '', triggerBtn = null) {
    if (!att || !att.activeSession) {
      logDiag('Attendance:Submit', '⚠️ No active session found on course attendance item.');
      return false;
    }

    try {
      const session = att.activeSession;
      let takeUrl = session.takeUrl;
      logDiag('Attendance:Submit', `▶ Submitting attendance for ${att.courseCode || att.courseName} (takeUrl: ${takeUrl})`);

      if (!takeUrl) {
        logDiag('Attendance:Submit', '❌ Missing takeUrl.');
        return false;
      }

      // 1. Parse live form directly from SPeCTRUM
      const parsed = await parseAttendanceFormDetails(takeUrl);

      if (parsed.loginRequired) {
        logDiag('Attendance:Submit', '🔒 Login required: SPeCTRUM session appears expired or redirected to login/index.php.');
        alert('SPeCTRUM session expired. Please log in to SPeCTRUM first.');
        chrome.tabs.create({ url: 'https://spectrum.um.edu.my/login/index.php' });
        return false;
      }

      if (parsed.formNotFound) {
        logDiag('Attendance:Submit', '⚠️ Form not found on attendance page.');
        const openDirect = confirm('⚠️ Attendance form was not detected automatically on the page.\n\nWould you like to open the attendance page directly in a tab?');
        if (openDirect) {
          chrome.tabs.create({ url: spectrumAttendanceUrl(takeUrl, SPECTRUM_ATT_PAGES) || 'https://spectrum.um.edu.my' });
        }
        return false;
      }

      if (parsed.hasPasswordInput && !password) {
        logDiag('Attendance:Submit', '🔑 PIN required by lecturer. Prompting PIN modal.');
        openPinModal(att);
        return false;
      }

      const postFields = { ...parsed.fields };
      if (password) {
        postFields['password'] = password;
        logDiag('Attendance:Submit', '🔑 Appended attendance PIN/password to form payload.');
      }

      logDiag('Attendance:Submit', `Dispatching SUBMIT_ATTENDANCE_FORM to background worker...`);

      // 2. Submit via background service worker (bypasses popup CORS redirect constraints)
      let submitRes = await new Promise((resolve) => {
        chrome.runtime.sendMessage({
          type: 'SUBMIT_ATTENDANCE_FORM',
          formAction: parsed.formAction,
          fields: postFields,
          takeUrl: takeUrl
        }, (res) => {
          if (chrome.runtime.lastError) {
            logDiag('Attendance:Submit', `Background message error: ${chrome.runtime.lastError.message}`);
            resolve({ success: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(res || { success: false });
          }
        });
      });

      logDiag('Attendance:Submit', `Background response:`, submitRes);

      // Fallback: If background message failed, try submitAttendanceDirect
      if (!submitRes || !submitRes.success) {
        logDiag('Attendance:Submit', `Trying direct popup fetch fallback...`);
        const directOk = await submitAttendanceDirect(parsed.formAction || takeUrl, parsed.presentValue, parsed.fields['sesskey'], password);
        if (directOk) submitRes = { success: true };
      }

      if (submitRes && submitRes.success) {
        logDiag('Attendance:Submit', `✅ Attendance successfully recorded as Present!`);
        alert(`✅ Attendance recorded for ${att.courseCode || att.courseName}! (Present)`);
        att.activeSession = null;
        att.lastRecordedStatus = 'Present';
        popupRenderAttendanceList();
        renderTimelineVisualizer();
        updateKpiCards();
        popupDebounceSaveCache();

        // Immediate Auto-Sync for this class to verify live confirmation from SPeCTRUM & update past stats
        if (att.courseId) {
          logDiag('Attendance:AutoSync', `[${att.courseCode || att.courseName}] Auto-syncing live result from SPeCTRUM...`);
          syncSingleCourseAttendance(att.courseId, { courseCode: att.courseCode, courseName: att.courseName }).then(res => {
            if (res && res.success) {
              logDiag('Attendance:AutoSync', `[${att.courseCode || att.courseName}] ✅ Auto-sync confirmed: server status verified Present!`);
            }
          });
        }

        return true;
      } else {
        const errorMsg = submitRes?.error || 'Direct submission did not complete.';
        logDiag('Attendance:Submit', `❌ Attendance submission unsuccessful: ${errorMsg}`);
        const openDirect = confirm(`⚠️ ${errorMsg}\n\nWould you like to open the attendance page in SPeCTRUM now?`);
        if (openDirect && (takeUrl || att.attUrl)) {
          chrome.tabs.create({ url: spectrumAttendanceUrl(takeUrl || att.attUrl, SPECTRUM_ATT_PAGES) || 'https://spectrum.um.edu.my' });
        }
        return false;
      }
    } catch (err) {
      logDiag('Attendance:Crash', `Exception in submitCourseAttendance: ${err?.message || err}`, err?.stack);
      alert(`Error submitting attendance: ${err.message}`);
      return false;
    }
  }

  // PIN Modal Logic
  function openPinModal(att) {
    activePinSession = att;
    if (pinModalTitle) pinModalTitle.textContent = `PIN Required: ${att.courseCode || att.courseName}`;
    if (pinModalDesc) pinModalDesc.textContent = `The session "${att.activeSession.desc || 'Lecture'}" requires an attendance password / PIN provided by your lecturer.`;
    if (attPinInput) {
      attPinInput.value = '';
      setTimeout(() => attPinInput.focus(), 150);
    }
    if (pinModalError) pinModalError.style.display = 'none';
    if (pinModal) pinModal.style.display = 'flex';
  }
