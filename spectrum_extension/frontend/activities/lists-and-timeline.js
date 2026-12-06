// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // ========================================================
  // OCC Group Filtering & Timeline/Calendar Resolution
  // ========================================================

  function popupExtractOccs(text) {
    if (!text) return [];
    const set = new Set();
    const str = String(text);

    // 1. Range like OCC 1-5 or OCC 1–5 or Group 1-4
    const rangeRe = /\b(?:occ|group|grp|kumpulan|kump|section|seksyen)[:\s]*0*([1-9]\d*)\s*[-–to]+\s*0*([1-9]\d*)\b/gi;
    let rm;
    while ((rm = rangeRe.exec(str)) !== null) {
      const start = parseInt(rm[1], 10);
      const end = parseInt(rm[2], 10);
      if (start <= end && (end - start) < 30) {
        for (let i = start; i <= end; i++) {
          set.add(i);
        }
      }
    }

    // 2. Individual OCC or Group numbers
    const singleRe = /\b(?:occ|group|grp|kumpulan|kump|section|seksyen)[:\s]*0*([1-9]\d*)\b/gi;
    let sm;
    while ((sm = singleRe.exec(str)) !== null) {
      set.add(parseInt(sm[1], 10));
    }

    return Array.from(set);
  }

  function getCourseOccState(courseId) {
    const cid = String(courseId);
    const courseAtts = attendancesData.filter(a => String(a.courseId) === cid);
    const detectedOccsSet = new Set();

    courseAtts.forEach(a => {
      if (Array.isArray(a.detectedOccs)) {
        a.detectedOccs.forEach(o => {
          const n = parseInt(String(o).replace(/\D/g, ''), 10);
          if (!isNaN(n)) detectedOccsSet.add(n);
        });
      }
      popupExtractOccs(a.attTitle).forEach(n => detectedOccsSet.add(n));
      if (Array.isArray(a.sessions)) {
        a.sessions.forEach(s => {
          popupExtractOccs(s.desc).forEach(n => detectedOccsSet.add(n));
        });
      }
    });

    const detectedOccs = Array.from(detectedOccsSet).sort((a, b) => a - b);
    const userOccVal = courseOccs[cid] || defaultOcc || '';
    const userOccNum = parseInt(String(userOccVal).replace(/\D/g, ''), 10);
    const hasUserOcc = !isNaN(userOccNum);

    // Course needs OCC if multiple OCCs are detected, or multiple OCC-specific activities exist without user choice
    const isMultiOcc = detectedOccs.length > 1 || courseAtts.some(a => popupExtractOccs(a.attTitle).length > 0);
    const needsOcc = isMultiOcc && !hasUserOcc;

    const first = courseAtts[0] || coursesData.find(c => String(c.id) === cid);
    const courseCode = first?.courseCode || first?.code || cid;
    const courseName = first?.courseName || first?.name || first?.title || courseCode;

    return {
      courseId: cid,
      courseCode,
      courseName,
      detectedOccs,
      userOcc: userOccVal,
      userOccNum,
      hasUserOcc,
      isMultiOcc,
      needsOcc
    };
  }

  function shouldIncludeInTimelineOrCalendar(att, sess = null) {
    // 0. Sliding 2-Week Window Filter (front and after 14 days from today)
    // Filters out distant past and far future sessions from calendar & timeline to prevent information overload
    if (sess) {
      const isSessionLive = sess.isLive || sess.statusType === 'active';
      if (!isSessionLive) {
        const sessDate = (sess.date instanceof Date && !isNaN(sess.date.getTime()))
          ? sess.date
          : (sess.date ? new Date(sess.date) : (sess.dateKey ? new Date(sess.dateKey + 'T12:00:00') : null));
        if (sessDate && !isNaN(sessDate.getTime())) {
          const now = new Date();
          const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
          const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
          const minTime = startOfToday - FOURTEEN_DAYS_MS;
          const maxTime = startOfToday + FOURTEEN_DAYS_MS + (24 * 60 * 60 * 1000 - 1);
          const sessTime = sessDate.getTime();
          if (sessTime < minTime || sessTime > maxTime) {
            return false;
          }
        }
      }
    }

    const occState = getCourseOccState(att.courseId);

    // 1. If multi-OCC course and student HAS NOT selected their OCC:
    if (occState.needsOcc) {
      const attOccs = popupExtractOccs(att.attTitle);
      const sessOccs = sess ? popupExtractOccs(sess.desc) : [];
      const allOccs = [...attOccs, ...sessOccs];

      // If tied to an OCC (e.g. OCC 10, OCC 4), withhold it until user enters their OCC!
      if (allOccs.length > 0 || (Array.isArray(att.detectedOccs) && att.detectedOccs.length > 0)) {
        return false;
      }
      // General lecture without OCC mention is allowed
      return true;
    }

    // 2. If user HAS chosen their OCC:
    if (occState.hasUserOcc) {
      const userOcc = occState.userOccNum;

      // Activity title specifies a DIFFERENT OCC? Skip!
      const titleOccs = popupExtractOccs(att.attTitle);
      if (titleOccs.length > 0 && !titleOccs.includes(userOcc)) {
        return false;
      }

      // Session description specifies a DIFFERENT OCC? Skip!
      if (sess && sess.desc) {
        const sessOccs = popupExtractOccs(sess.desc);
        if (sessOccs.length > 0 && !sessOccs.includes(userOcc)) {
          return false;
        }
      }

      // Check if activity's detected OCCs specify other OCC groups
      if (Array.isArray(att.detectedOccs) && att.detectedOccs.length > 0) {
        const occNums = att.detectedOccs.map(o => parseInt(String(o).replace(/\D/g, ''), 10)).filter(n => !isNaN(n));
        if (occNums.length > 0 && !occNums.includes(userOcc)) {
          return false;
        }
      }

      return true;
    }

    // Standard course with no multi-OCC division: show normally
    return true;
  }

  async function applyUserOcc(cid, occ) {
    const trimmed = cleanOccNumber(occ);
    if (trimmed) {
      courseOccs[cid] = trimmed;
      if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
    } else {
      delete courseOccs[cid];
    }
    await chrome.storage.local.set({ courseOccs });
    attendancesData.forEach(a => {
      if (String(a.courseId) === String(cid)) {
        a.userOcc = trimmed || defaultOcc || '';
      }
    });
    await chrome.storage.local.set({ cachedAttendances: attendancesData });

    renderOccBanners();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    popupRenderAttendanceList();
    popupRenderOccPreferencesTable();
    updateKpiCards();
  }

  function renderOccBanners() {
    const tlBanner = document.getElementById('timeline-occ-banner');
    const calBanner = document.getElementById('calendar-occ-banner');
    if (!tlBanner && !calBanner) return;

    const courseIds = Array.from(new Set(attendancesData.map(a => String(a.courseId))));
    let displayCourses = [];

    if (forceShowOccBanner) {
      // Show all multi-OCC courses so user can review or edit anytime
      displayCourses = courseIds.map(cid => getCourseOccState(cid)).filter(c => c.isMultiOcc);
    } else {
      // Show only courses needing OCC
      displayCourses = courseIds.map(cid => getCourseOccState(cid)).filter(c => c.needsOcc);
    }

    if (displayCourses.length === 0) {
      if (tlBanner) tlBanner.style.display = 'none';
      if (calBanner) calBanner.style.display = 'none';
      return;
    }

    const bannerHtml = `
      <div class="occ-banner-inner">
        <div class="occ-banner-header">
          <div class="occ-banner-title-row">
            <div class="occ-banner-title-left">
              <span class="occ-banner-icon">🎯</span>
              <span class="occ-banner-heading">${forceShowOccBanner ? 'Manage Your OCC (Class Groups)' : 'Select Your OCC (Class Group)'}</span>
            </div>
            ${forceShowOccBanner ? `<button type="button" class="btn-occ-banner-close" title="Close OCC setup">✕</button>` : ''}
          </div>
          <div class="occ-banner-sub">
            ${forceShowOccBanner 
              ? 'Click your OCC group for each course. Timeline and calendar will display only your sessions.' 
              : 'Multiple OCC groups detected. Select your group so your schedule only shows your classes.'}
          </div>
        </div>
        <div class="occ-banner-list">
          ${displayCourses.map(c => `
            <div class="occ-banner-row" data-course-id="${c.courseId}">
              <div class="occ-course-badge-box">
                <span class="occ-course-code-badge">${popupEscapeHtml(c.courseCode)}</span>
                <span class="occ-course-name-text" title="${popupEscapeHtml(c.courseName)}">${popupEscapeHtml(c.courseName)}</span>
              </div>
              <div class="occ-actions-box">
                <span class="occ-actions-label">${c.hasUserOcc ? `Current: OCC ${popupEscapeHtml(cleanOccNumber(c.userOcc))}` : 'Select Group:'}</span>
                <div class="occ-pills-list">
                  ${c.detectedOccs.map(occ => {
                    const cleanO = cleanOccNumber(occ);
                    return `<button type="button" class="btn-occ-pill-select ${String(c.userOccNum) === String(cleanO) ? 'active' : ''}" data-course-id="${c.courseId}" data-occ="${cleanO}">OCC ${cleanO}</button>`;
                  }).join('')}
                </div>
                <div class="occ-custom-input-box">
                  <input type="text" class="occ-custom-input" id="occ-input-banner-${c.courseId}" value="${c.userOcc || ''}" placeholder="Other" maxlength="4" />
                  <button type="button" class="btn-occ-custom-set" data-course-id="${c.courseId}">Set</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    [tlBanner, calBanner].forEach(banner => {
      if (!banner) return;
      banner.innerHTML = bannerHtml;
      banner.style.display = 'block';

      banner.querySelectorAll('.btn-occ-banner-close').forEach(btn => {
        btn.addEventListener('click', () => {
          forceShowOccBanner = false;
          renderOccBanners();
        });
      });

      banner.querySelectorAll('.btn-occ-pill-select').forEach(btn => {
        btn.addEventListener('click', async () => {
          const cid = btn.dataset.courseId;
          const occ = btn.dataset.occ;
          await applyUserOcc(cid, occ);
        });
      });

      banner.querySelectorAll('.btn-occ-custom-set').forEach(btn => {
        btn.addEventListener('click', async () => {
          const cid = btn.dataset.courseId;
          const input = banner.querySelector(`#occ-input-banner-${cid}`);
          const occ = input ? input.value.trim() : '';
          if (occ) {
            await applyUserOcc(cid, occ);
          }
        });
      });
    });
  }

  function renderAllActivities() {
    renderAnnouncementsList();
    popupRenderAssignmentsList();
    renderTestsList();
    popupRenderAttendanceList();
    renderOccBanners();
    updateKpiCards();
    if (typeof syncPopupActivityStreams === 'function') {
      syncPopupActivityStreams();
    }
    const ttPane = document.getElementById('tab-timetable');
    if (ttPane && (ttPane.style.display !== 'none' || (typeof currentFullTabMode !== 'undefined' && currentFullTabMode === 'timetable'))) {
      if (typeof renderTimetableMode === 'function') renderTimetableMode();
    }
  }

  // ========================================================
  // 6. Horizontal Scrollable Timeline Visualizer
  // ========================================================
  function renderTimelineVisualizer() {
    if (!timelineTrack) return;

    try {
      // Collect all timeline events
      const timelineEvents = [];
      const now = new Date();

      const showTasks = (typeof isActivityActive === 'function') ? isActivityActive('tutorial') : (chkTlTasks ? chkTlTasks.checked : true);
      const showTests = (typeof isActivityActive === 'function') ? isActivityActive('test') : true;
      const showAtt = (typeof isActivityActive === 'function') ? isActivityActive('attendance') : (chkTlAtt ? chkTlAtt.checked : true);
      const showAnn = (typeof isActivityActive === 'function') ? isActivityActive('notice') : (chkTlAnn ? chkTlAnn.checked : true);

      // 1. Assignments & Tests
      if (showTasks || showTests) {
        logDiag('Timeline:Eval', `Evaluating ${assignmentsData.length} total assessments for timeline track (showTasks: ${showTasks}, showTests: ${showTests})...`);
        let tlTasksAdded = 0;
        assignmentsData.forEach(assign => {
          if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(assign)) return;
          if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(assign)) return;
          const isTest = (typeof isTestActivity === 'function') ? isTestActivity(assign) : false;
          if (isTest && !showTests) return;
          if (!isTest && !showTasks) return;
          const rawD = resolveAssignmentDate(assign, now);
          const isPending = !assign.isSubmitted && !assign.isOverdue;
          const d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
          const isValidDate = d && !isNaN(d.getTime());

          if (isValidDate) {
            assign.dueDate = d;
            const ev = {
              type: isTest ? 'test' : 'assignment',
              date: d,
              dateKey: formatDateKey(d),
              title: assign.title || (isTest ? 'Test' : 'Assignment'),
              courseCode: assign.courseCode || assign.courseName || 'Course',
              status: assign.isSubmitted ? 'submitted' : (assign.isOverdue ? 'overdue' : (assign.isDueSoon ? 'duesoon' : 'upcoming')),
              statusLabel: assign.badgeLabel || (isTest ? 'Test' : 'Assignment'),
              url: assign.url,
              obj: assign
            };
            timelineEvents.push(ev);
            tlTasksAdded++;
            logDiag('Timeline:Task', `[${ev.courseCode}] "${ev.title}" -> Date: ${ev.dateKey} (${ev.status})`);
          } else if (isPending) {
            // Truly open task/test with no deadline or timing: anchor to Today
            const ev = {
              type: isTest ? 'test' : 'assignment',
              date: new Date(now.getTime()),
              dateKey: formatDateKey(now),
              title: assign.title || (isTest ? 'Test' : 'Task'),
              courseCode: assign.courseCode || assign.courseName || 'Course',
              status: 'upcoming',
              statusLabel: assign.badgeLabel || (isTest ? '⏳ Open Test' : '⏳ Open Task'),
              url: assign.url,
              obj: assign
            };
            timelineEvents.push(ev);
            tlTasksAdded++;
            logDiag('Timeline:Task', `[${ev.courseCode}] "${ev.title}" [Pinned to Today as Open Task] (Raw: "${assign.dueDateStr || 'None'}")`);
          } else {
            logDiag('Timeline:Task', `[${assign.courseCode || assign.courseId}] Skipped "${assign.title}" (Invalid date & not pending. Raw: "${assign.dueDateStr}")`);
          }
        });
        logDiag('Timeline:Tasks', `Total assignment events queued for timeline: ${tlTasksAdded}`);
      } else {
        logDiag('Timeline:Tasks', 'Tasks filter unchecked (showTasks: false)');
      }

      // 2. Attendance (Active session on Today + Scheduled/Past Sessions)
      if (showAtt) {
        const todayKey = formatDateKey(now);
        attendancesData.forEach(att => {
          if (isAttendanceHidden(att)) return;
          if (att.activeSession && shouldIncludeInTimelineOrCalendar(att, null)) {
            const typeInfo = getAttendanceTypeInfo(att, att.activeSession.desc || '');
            const cleanDesc = cleanSessionDesc(att.activeSession.desc || 'Current Class Session', typeInfo.label);
            timelineEvents.push({
              type: 'attendance',
              date: new Date(now.getTime()),
              dateKey: todayKey,
              title: cleanDesc,
              attTypeInfo: typeInfo,
              courseCode: att.courseCode || att.courseName || 'Course',
              courseName: att.courseName || '',
              status: 'active',
              statusLabel: `${typeInfo.icon} ${typeInfo.label} · ${att.activeSession.requiresPassword ? '🔑 PIN' : '🟢 OPEN NOW'}`,
              url: att.attUrl,
              obj: att,
              timeStr: att.activeSession.time || att.activeSession.dateStr || '',
              sessObj: {
                date: new Date(now.getTime()),
                dateKey: todayKey,
                dateStr: 'Active Now',
                time: att.activeSession.time || '',
                desc: cleanDesc,
                statusType: 'active',
                statusLabel: '🟢 OPEN NOW'
              }
            });
          }
          if (Array.isArray(att.sessions)) {
            att.sessions.forEach(sess => {
              if (!shouldIncludeInTimelineOrCalendar(att, sess)) return;
              const dateKey = sess.dateKey || (sess.date ? formatDateKey(sess.date) : '');
              if (dateKey) {
                if (dateKey === todayKey && att.activeSession) return;
                const rawDate = sess.date;
                const d = (rawDate instanceof Date && !isNaN(rawDate.getTime()))
                  ? rawDate
                  : (rawDate && !isNaN(new Date(rawDate).getTime()) ? new Date(rawDate) : (dateKey ? new Date(dateKey + 'T12:00:00') : null));
                if (d && !isNaN(d.getTime())) {
                  let status = sess.statusType || 'scheduled';
                  let statusLabel = sess.statusLabel || '⏳ Scheduled';
                  if (sess.isPresent) {
                    status = 'submitted';
                    statusLabel = '✔ Present';
                  } else if (sess.statusType === 'late') {
                    status = 'late';
                    statusLabel = '⚠️ Late';
                  } else if (sess.statusType === 'absent') {
                    status = 'overdue';
                    statusLabel = '❌ Absent';
                  } else if (sess.statusType === 'excused') {
                    status = 'upcoming';
                    statusLabel = 'ℹ️ Excused';
                  }

                  const typeInfo = getAttendanceTypeInfo(att, sess.desc || '');
                  const cleanDesc = cleanSessionDesc(sess.desc || 'Class Session', typeInfo.label);
                  const courseKey = att.courseCode || att.courseName || 'Course';
                  const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(sess.time || sess.dateStr || '') : '') || sess.time || sess.dateStr || '';

                  const existingIdx = timelineEvents.findIndex(e => {
                    if (e.type !== 'attendance') return false;
                    const ec = e.courseCode || e.courseName || '';
                    const et = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(e.sessObj?.time || e.sessObj?.dateStr || '') : '') || e.sessObj?.time || '';
                    return e.dateKey === dateKey && ec === courseKey && et === tStr;
                  });

                  const newTlEv = {
                    type: 'attendance',
                    date: d,
                    dateKey,
                    title: cleanDesc,
                    attTypeInfo: typeInfo,
                    courseCode: courseKey,
                    courseName: att.courseName || '',
                    status,
                    statusLabel: `${typeInfo.icon} ${typeInfo.label} · ${statusLabel}`,
                    url: att.attUrl,
                    obj: att,
                    sessObj: sess,
                    timeStr: sess.time || sess.dateStr || ''
                  };

                  if (existingIdx !== -1) {
                    if (sess.isPresent || status === 'submitted' || status === 'active') {
                      timelineEvents[existingIdx] = newTlEv;
                    }
                  } else {
                    timelineEvents.push(newTlEv);
                  }
                }
              }
            });
          }

          // Also check att.nextSession (ensures scheduled upcoming classes without past sessions always display)
          if (att.nextSession && shouldIncludeInTimelineOrCalendar(att, att.nextSession)) {
            const nextSess = att.nextSession;
            const nsDateKey = nextSess.dateKey || (nextSess.date ? formatDateKey(nextSess.date) : '');
            if (nsDateKey) {
              const alreadyInSessions = Array.isArray(att.sessions) && att.sessions.some(s => (s.dateKey || formatDateKey(s.date)) === nsDateKey);
              if (!alreadyInSessions && (nsDateKey !== todayKey || !att.activeSession)) {
                const rawDate = nextSess.date;
                const d = (rawDate instanceof Date && !isNaN(rawDate.getTime()))
                  ? rawDate
                  : (rawDate && !isNaN(new Date(rawDate).getTime()) ? new Date(rawDate) : (nsDateKey ? new Date(nsDateKey + 'T12:00:00') : null));
                if (d && !isNaN(d.getTime())) {
                  const typeInfo = getAttendanceTypeInfo(att, nextSess.desc || '');
                  const cleanDesc = cleanSessionDesc(nextSess.desc || 'Scheduled Class Session', typeInfo.label);
                  timelineEvents.push({
                    type: 'attendance',
                    date: d,
                    dateKey: nsDateKey,
                    title: cleanDesc,
                    attTypeInfo: typeInfo,
                    courseCode: att.courseCode || att.courseName || 'Course',
                    courseName: att.courseName || '',
                    status: 'upcoming',
                    statusLabel: `${typeInfo.icon} ${typeInfo.label} · ⏳ Scheduled`,
                    url: att.attUrl,
                    obj: att,
                    sessObj: nextSess,
                    timeStr: nextSess.time || nextSess.dateStr || ''
                  });
                }
              }
            }
          }
        });
      }

      // 3. Announcements
      if (showAnn) {
        announcementsData.forEach(ann => {
          if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(ann)) return;
          if (ann.timestamp) {
            const rawD = ann.timestamp;
            const d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
            if (d && !isNaN(d.getTime())) {
              timelineEvents.push({
                type: 'announcement',
                date: d,
                dateKey: formatDateKey(d),
                title: ann.title || 'Announcement',
                courseCode: ann.courseCode || ann.courseName || 'Course',
                status: 'upcoming',
                statusLabel: '📢 Notice',
                url: ann.discussUrl,
                obj: ann
              });
            }
          }
        });
      }

      // Generate date range from active date window, ensuring upcoming deadlines are encompassed
      const daysMap = new Map();
      const nowKey = formatDateKey(now);

      // Focus timeline span around Today and actual event dates:
      // Support a full semester span (-90 to +120 days) so semester deadlines and past activities are never dropped!
      let earliestPastEvent = null;
      let latestFutureEvent = null;

      timelineEvents.forEach(ev => {
        const evDate = (ev.date instanceof Date) ? ev.date : (ev.date ? new Date(ev.date) : null);
        if (evDate && !isNaN(evDate.getTime())) {
          ev.date = evDate;
          const diffDays = (evDate.getTime() - now.getTime()) / (1000 * 3600 * 24);
          if (diffDays < 0 && diffDays >= -90) {
            if (!earliestPastEvent || evDate < earliestPastEvent) earliestPastEvent = evDate;
          }
          if (diffDays >= 0 && diffDays <= 120) {
            if (!latestFutureEvent || evDate > latestFutureEvent) latestFutureEvent = evDate;
          }
        }
      });

      let minD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3);
      if (earliestPastEvent && !isNaN(earliestPastEvent.getTime())) {
        const eDay = new Date(earliestPastEvent.getFullYear(), earliestPastEvent.getMonth(), earliestPastEvent.getDate() - 1);
        if (!isNaN(eDay.getTime()) && eDay < minD) minD = eDay;
      }

      let maxD = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30);
      if (latestFutureEvent && !isNaN(latestFutureEvent.getTime())) {
        const fDay = new Date(latestFutureEvent.getFullYear(), latestFutureEvent.getMonth(), latestFutureEvent.getDate() + 2);
        if (!isNaN(fDay.getTime()) && fDay > maxD) maxD = fDay;
      }

      // Guard against invalid or reversed dates
      if (isNaN(minD.getTime())) minD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3);
      if (isNaN(maxD.getTime()) || maxD < minD) maxD = new Date(minD.getFullYear(), minD.getMonth(), minD.getDate() + 30);

      logDiag('Timeline:Span', `Timeline span: ${formatDateKey(minD)} to ${formatDateKey(maxD)} (Total events: ${timelineEvents.length})`);

      const curr = new Date(minD.getFullYear(), minD.getMonth(), minD.getDate());
      const stop = new Date(maxD.getFullYear(), maxD.getMonth(), maxD.getDate());

      while (curr <= stop) {
        const key = formatDateKey(curr);
        daysMap.set(key, {
          date: new Date(curr),
          isToday: key === nowKey,
          events: []
        });
        curr.setDate(curr.getDate() + 1);
      }

      // Assign events to day buckets with deduplication
      const seenEventKeys = new Set();
      let placedCount = 0;
      let droppedOutsideSpanCount = 0;

      timelineEvents.forEach(ev => {
        const eventKey = `${ev.type}_${ev.courseCode}_${ev.dateKey}_${ev.title}_${ev.sessObj?.dateStr || ev.sessObj?.time || ''}`;
        if (seenEventKeys.has(eventKey)) return;
        seenEventKeys.add(eventKey);

        if (daysMap.has(ev.dateKey)) {
          daysMap.get(ev.dateKey).events.push(ev);
          placedCount++;
        } else {
          droppedOutsideSpanCount++;
          logDiag('Timeline:Warn', `Event "${ev.title}" on ${ev.dateKey} fell outside timeline span (${formatDateKey(minD)} to ${formatDateKey(maxD)})`);
        }
      });

      logDiag('Timeline:Summary', `Placed ${placedCount} distinct events across ${daysMap.size} day columns (${droppedOutsideSpanCount} outside span).`);

      // Sort events within each day column:
      // 1. Attendance cards (daily class schedule) sorted chronologically by start time from earliest (e.g. 08:00 before 15:00)
      // 2. Assignments & Tests sorted by due time
      // 3. Announcements
      daysMap.forEach(day => {
        day.events.sort((a, b) => {
          const isAttA = (a.type === 'attendance' || a.type === 'att');
          const isAttB = (b.type === 'attendance' || b.type === 'att');

          // If both are attendance, sort strictly by start time ascending (earliest first: e.g. 08:00 before 15:00)
          if (isAttA && isAttB) {
            const timeA = getEventStartTimeMinutes(a);
            const timeB = getEventStartTimeMinutes(b);
            if (timeA !== timeB) return timeA - timeB;
            return (a.courseCode || '').localeCompare(b.courseCode || '');
          }

          // Category order: Attendance classes first, then Assignments/Tests, then Notices
          const pMap = { attendance: 1, att: 1, assignment: 2, task: 2, test: 2, announcement: 3, notice: 3 };
          const pA = pMap[a.type] || 9;
          const pB = pMap[b.type] || 9;
          if (pA !== pB) return pA - pB;

          // For same category, sort by time ascending
          const timeA = getEventStartTimeMinutes(a);
          const timeB = getEventStartTimeMinutes(b);
          if (timeA !== timeB) return timeA - timeB;

          return (a.courseCode || a.title || '').localeCompare(b.courseCode || b.title || '');
        });
      });

      // Convert to sorted array
      const sortedDays = Array.from(daysMap.values()).sort((a, b) => {
        const aT = a.date instanceof Date ? a.date.getTime() : new Date(a.date).getTime();
        const bT = b.date instanceof Date ? b.date.getTime() : new Date(b.date).getTime();
        return aT - bT;
      });

      // Spec 4.2: Skip empty days (only render columns with events)
      const populatedDays = sortedDays.filter(day => day.events.length > 0);

      // ========================================================================
      // HIGH-PERFORMANCE TIMELINE HORIZONTAL SLIDE & MOMENTUM PHYSICS ENGINE
      // ========================================================================
      if (timelineScrollWrapper && !timelineScrollWrapper._wheelHijacked) {
        timelineScrollWrapper._wheelHijacked = true;

        timelineScrollWrapper.addEventListener('scroll', updateTimelineFloatingNavButtons, { passive: true });

        // Prevent native HTML5 drag-and-drop on images/links from canceling mouse drag
        timelineScrollWrapper.addEventListener('dragstart', (e) => {
          e.preventDefault();
        });

        // Intelligent wheel handling: Card column vertical scroll vs Board horizontal slide
        timelineScrollWrapper.addEventListener('wheel', (evt) => {
          // 1. If mouse is over a day column's cards container and scrolling vertically:
          const colCards = evt.target.closest('.kanban-col-cards');
          if (colCards && Math.abs(evt.deltaY) > Math.abs(evt.deltaX)) {
            const isScrollingDown = evt.deltaY > 0;
            const canScrollDown = isScrollingDown && (colCards.scrollTop + colCards.clientHeight < colCards.scrollHeight - 2);
            const canScrollUp = !isScrollingDown && (colCards.scrollTop > 2);
            if (canScrollDown || canScrollUp) {
              return; // Allow vertical scrolling of cards inside this day column
            }
          }

          // 2. If trackpad or Shift+wheel is already producing horizontal delta, let browser handle natively
          if (Math.abs(evt.deltaX) > Math.abs(evt.deltaY) || evt.shiftKey) {
            cancelMomentum();
            updateTimelineFloatingNavButtons();
            return;
          }

          // 3. For standard vertical mouse wheel, swiftly and smoothly slide the board horizontally
          if (evt.deltaY !== 0) {
            cancelMomentum();
            evt.preventDefault();
            // Accelerated natural factor: physical wheel notches swiftly step columns, trackpads glide proportionally
            const factor = Math.abs(evt.deltaY) >= 40 ? 2.8 : 1.8;
            timelineScrollWrapper.scrollLeft += evt.deltaY * factor;
            updateTimelineFloatingNavButtons();
          }
        }, { passive: false });

        // Frictionless mouse & touch drag-to-scroll with tactile inertia
        let isMouseDown = false;
        let isDragging = false;
        let startX = 0;
        let startY = 0;
        let scrollStart = 0;
        let lastX = 0;
        let lastTime = 0;
        let velocityX = 0;
        let momentumRafId = null;
        let draggedThresholdPassed = false;

        function cancelMomentum() {
          if (momentumRafId) {
            cancelAnimationFrame(momentumRafId);
            momentumRafId = null;
          }
        }

        function onDragStart(clientX, clientY, target) {
          if (target && target.closest('input, textarea, select')) return false;
          cancelMomentum();
          isMouseDown = true;
          isDragging = false;
          draggedThresholdPassed = false;
          startX = clientX;
          startY = clientY;
          scrollStart = timelineScrollWrapper.scrollLeft;
          lastX = clientX;
          lastTime = performance.now();
          velocityX = 0;
          return true;
        }

        function onDragMove(clientX, clientY) {
          if (!isMouseDown) return false;
          const deltaX = clientX - startX;
          const deltaY = clientY - startY;

          if (!isDragging) {
            // Drag threshold of 4px makes starting a slide instantaneous and natural
            if (Math.abs(deltaX) > 4) {
              isDragging = true;
              draggedThresholdPassed = true;
              timelineScrollWrapper.classList.add('is-dragging');
              document.body.classList.add('timeline-dragging-active');
            }
          }

          if (isDragging) {
            timelineScrollWrapper.scrollLeft = scrollStart - deltaX;

            const now = performance.now();
            const dt = now - lastTime;
            if (dt > 8) {
              const currentV = (lastX - clientX) / dt; // positive if dragging left (scrolling right)
              velocityX = velocityX * 0.3 + currentV * 0.7; // exponential smoothing
              lastX = clientX;
              lastTime = now;
            }
            updateTimelineFloatingNavButtons();
            return true;
          }
          return false;
        }

        function onDragEnd() {
          if (!isMouseDown) return;
          isMouseDown = false;

          if (isDragging) {
            isDragging = false;
            timelineScrollWrapper.classList.remove('is-dragging');
            document.body.classList.remove('timeline-dragging-active');

            // Responsive release window (140ms) allows natural human flick deceleration
            const timeSinceLastMove = performance.now() - lastTime;
            if (timeSinceLastMove > 140) {
              velocityX = 0;
            }

            // High-fidelity silky momentum glide
            if (Math.abs(velocityX) > 0.05) {
              cancelMomentum();
              let currentV = velocityX * 22;
              const MAX_SPEED = 95;
              if (Math.abs(currentV) > MAX_SPEED) {
                currentV = Math.sign(currentV) * MAX_SPEED;
              }
              const FRICTION = 0.955; // Silky deceleration

              const stepGlide = () => {
                if (Math.abs(currentV) < 0.2) {
                  momentumRafId = null;
                  updateTimelineFloatingNavButtons();
                  return;
                }
                timelineScrollWrapper.scrollLeft += currentV;
                currentV *= FRICTION;
                updateTimelineFloatingNavButtons();
                momentumRafId = requestAnimationFrame(stepGlide);
              };
              momentumRafId = requestAnimationFrame(stepGlide);
            }
          }

          if (draggedThresholdPassed) {
            const captureClick = (clickEvt) => {
              clickEvt.stopPropagation();
              clickEvt.preventDefault();
              window.removeEventListener('click', captureClick, true);
            };
            window.addEventListener('click', captureClick, true);
            setTimeout(() => {
              window.removeEventListener('click', captureClick, true);
            }, 100);
            draggedThresholdPassed = false;
          }
        }

        timelineScrollWrapper.addEventListener('mousedown', (e) => {
          if (e.button !== 0) return; // Primary left-click only
          onDragStart(e.pageX, e.pageY, e.target);
        });

        window.addEventListener('mousemove', (e) => {
          if (onDragMove(e.pageX, e.pageY)) {
            e.preventDefault();
          }
        }, { passive: false });

        window.addEventListener('mouseup', () => {
          onDragEnd();
        });

        // Touch event support for tablets & touchscreen devices
        timelineScrollWrapper.addEventListener('touchstart', (e) => {
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            onDragStart(t.pageX, t.pageY, e.target);
          }
        }, { passive: true });

        timelineScrollWrapper.addEventListener('touchmove', (e) => {
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            if (onDragMove(t.pageX, t.pageY)) {
              e.preventDefault();
            }
          }
        }, { passive: false });

        timelineScrollWrapper.addEventListener('touchend', () => {
          onDragEnd();
        }, { passive: true });
        timelineScrollWrapper.addEventListener('touchcancel', () => {
          onDragEnd();
        }, { passive: true });

        // Global keyboard navigation for Timeline Mode
        if (!window._timelineKeyNavBound) {
          window._timelineKeyNavBound = true;
          window.addEventListener('keydown', (e) => {
            if (currentFullTabMode !== 'timeline' && currentActivitiesMode !== 'timeline') return;
            if (e.target.closest('input, textarea, select')) return;

            if (e.key === 'ArrowRight') {
              e.preventDefault();
              cancelMomentum();
              timelineScrollWrapper.scrollBy({ left: 576, behavior: 'smooth' });
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              cancelMomentum();
              timelineScrollWrapper.scrollBy({ left: -576, behavior: 'smooth' });
            } else if (e.key === 'Home') {
              e.preventDefault();
              cancelMomentum();
              timelineScrollWrapper.scrollTo({ left: 0, behavior: 'smooth' });
            } else if (e.key === 'End') {
              e.preventDefault();
              cancelMomentum();
              timelineScrollWrapper.scrollTo({ left: timelineScrollWrapper.scrollWidth, behavior: 'smooth' });
            } else if (e.key === 't' || e.key === 'T') {
              if (!e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                scrollToToday(false);
              }
            }
          });
        }
      }

      if (populatedDays.length === 0) {
        const noEvText = (currentLang === 'zh')
          ? '📅 该时段暂无活动或安排。'
          : ((currentLang === 'bm') ? '📅 Tiada aktiviti dijadualkan dalam tempoh ini.' : '📅 No events or activities scheduled in this period.');
        timelineTrack.innerHTML = `
          <div style="padding: 32px; color: var(--text-muted); font-size: 13px; text-align: center; width: 100%;">
            ${noEvText}
          </div>
        `;
      } else {
        const daysEn = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
        const daysBm = ['AHD', 'ISN', 'SEL', 'RAB', 'KHA', 'JUM', 'SAB'];
        const daysZh = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

        timelineTrack.innerHTML = populatedDays.map(day => {
          const dayDate = day.date instanceof Date ? day.date : new Date(day.date);
          const dayNum = dayDate.getDate();
          const dIdx = dayDate.getDay();

          let dateHeaderStr = '';
          let todayPillStr = '';
          let countStr = '';

          if (currentLang === 'zh') {
            dateHeaderStr = `${dayNum}日 ${daysZh[dIdx]}`;
            todayPillStr = day.isToday ? '<span class="kanban-today-pill">今天</span>' : '';
            countStr = `${day.events.length} 项`;
          } else if (currentLang === 'bm') {
            dateHeaderStr = `${dayNum} ${daysBm[dIdx]}`;
            todayPillStr = day.isToday ? '<span class="kanban-today-pill">HARI INI</span>' : '';
            countStr = `${day.events.length} item`;
          } else {
            dateHeaderStr = `${dayNum} ${daysEn[dIdx]}`;
            todayPillStr = day.isToday ? '<span class="kanban-today-pill">TODAY</span>' : '';
            countStr = `${day.events.length} ${day.events.length === 1 ? 'item' : 'items'}`;
          }

          return `
            <div class="kanban-day-column ${day.isToday ? 'is-today' : ''}" data-date-key="${formatDateKey(day.date)}">
              <div class="kanban-col-header">
                <span class="kanban-col-date">
                  ${dateHeaderStr}
                  ${todayPillStr}
                </span>
                <span class="kanban-col-count">${countStr}</span>
              </div>
              <div class="kanban-col-cards">
                ${day.events.map(ev => {
                  if (ev.type === 'assignment' || ev.type === 'task' || ev.type === 'test') return renderAssignmentCardHtml(ev.obj || ev);
                  if (ev.type === 'attendance' || ev.type === 'att') return renderTimelineAttendanceCardHtml(ev);
                  return renderAnnouncementCardHtml(ev.obj || ev);
                }).join('')}
              </div>
            </div>
          `;
        }).join('');

        attachAttendanceActions(timelineTrack);
      }

      // Update top header month to reflect timeline view
      const topMonthHeading = document.getElementById('fulltab-month-heading');
      if (topMonthHeading && currentFullTabMode === 'timeline') {
        const topDay = populatedDays.find(d => d.isToday) || populatedDays[0];
        if (topDay) {
          const dObj = topDay.date instanceof Date ? topDay.date : new Date(topDay.date);
          topMonthHeading.textContent = formatMonthYearHeading(dObj);
        } else {
          topMonthHeading.textContent = formatMonthYearHeading(new Date());
        }
      }

      renderOccBanners();
      scrollToToday(true);
      setTimeout(updateTimelineFloatingNavButtons, 120);
      setTimeout(updateTimelineFloatingNavButtons, 350);
    } catch (err) {
      logDiag('Timeline:Crash', `Timeline visualizer crash: ${err?.message || err}`, err?.stack);
      console.error('[SPeCTRUM Pro] Timeline visualizer error:', err);
      timelineTrack.innerHTML = `
        <div style="padding: 16px 24px; color: var(--danger); font-size: 11px; text-align: center; width: 100%;">
          ⚠️ Error rendering timeline visualizer: ${popupEscapeHtml(err?.message || String(err))}
        </div>
      `;
    }
  }

  // timelineHeaderRaf declared at top level
  function updateTimelineHeaderFromScroll() {
    if (!timelineScrollWrapper || !timelineTrack) return;
    if (timelineHeaderRaf) return;

    timelineHeaderRaf = requestAnimationFrame(() => {
      timelineHeaderRaf = null;
      try {
        const topMonthHeading = document.getElementById('fulltab-month-heading');
        const weekPill = document.getElementById('fulltab-week-pill');
        if (!topMonthHeading && !weekPill) return;

        const tlSec = document.getElementById('timeline-visualizer-section') || document.getElementById('fulltab-section-timeline');
        if (tlSec && tlSec.style.display === 'none') return;

        const cols = timelineTrack.querySelectorAll('.kanban-day-column');
        if (!cols.length) return;

        const scrollLeft = timelineScrollWrapper.scrollLeft;
        const clientWidth = timelineScrollWrapper.clientWidth;
        const viewLeft = scrollLeft;
        const viewRight = scrollLeft + clientWidth;

        let bestCol = null;
        let maxVisibleWidth = -1;

        for (const col of cols) {
          const colLeft = col.offsetLeft;
          const colRight = colLeft + col.offsetWidth;
          const vLeft = Math.max(viewLeft, colLeft);
          const vRight = Math.min(viewRight, colRight);
          const visibleWidth = Math.max(0, vRight - vLeft);

          if (visibleWidth > maxVisibleWidth) {
            maxVisibleWidth = visibleWidth;
            bestCol = col;
          }
        }

        if (!bestCol) bestCol = cols[0];
        const dateKey = bestCol.getAttribute('data-date-key');
        if (!dateKey) return;

        const parts = dateKey.split('-').map(Number);
        if (parts.length >= 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
          const activeDate = new Date(parts[0], parts[1] - 1, parts[2]);
          if (topMonthHeading) {
            const newMonthHeading = formatMonthYearHeading(activeDate);
            if (topMonthHeading.textContent !== newMonthHeading) {
              topMonthHeading.textContent = newMonthHeading;
            }
          }
          if (weekPill) {
            const academicInfo = popupGetUmAcademicInfo(activeDate);
            if (academicInfo && academicInfo.weekPill && weekPill.textContent !== academicInfo.weekPill) {
              weekPill.textContent = academicInfo.weekPill;
            }
          }
        }
      } catch (err) {
        console.warn('[SPeCTRUM Pro] updateTimelineHeaderFromScroll error:', err);
      }
    });
  }

  function navigateTimelineMonth(direction) {
    if (!timelineScrollWrapper || !timelineTrack) return;
    const cols = Array.from(timelineTrack.querySelectorAll('.kanban-day-column'));
    if (!cols.length) return;

    const scrollLeft = timelineScrollWrapper.scrollLeft;
    const clientWidth = timelineScrollWrapper.clientWidth;
    const viewLeft = scrollLeft;
    const viewRight = scrollLeft + clientWidth;

    let currentCol = cols[0];
    let maxVisibleWidth = -1;
    for (const col of cols) {
      const colLeft = col.offsetLeft;
      const colRight = colLeft + col.offsetWidth;
      const vWidth = Math.max(0, Math.min(viewRight, colRight) - Math.max(viewLeft, colLeft));
      if (vWidth > maxVisibleWidth) {
        maxVisibleWidth = vWidth;
        currentCol = col;
      }
    }

    const curKey = currentCol.getAttribute('data-date-key') || '';
    const [curY, curM] = curKey.split('-').map(Number);
    const curYearMonth = (curY || 2026) * 12 + ((curM || 1) - 1);

    if (direction < 0) {
      // Find columns in a previous month
      const prevCols = cols.filter(col => {
        const key = col.getAttribute('data-date-key') || '';
        const [y, m] = key.split('-').map(Number);
        return (y * 12 + (m - 1)) < curYearMonth;
      });

      if (prevCols.length > 0) {
        const targetYearMonth = Math.max(...prevCols.map(col => {
          const [y, m] = (col.getAttribute('data-date-key') || '').split('-').map(Number);
          return y * 12 + (m - 1);
        }));
        const matched = prevCols.filter(col => {
          const [y, m] = (col.getAttribute('data-date-key') || '').split('-').map(Number);
          return (y * 12 + (m - 1)) === targetYearMonth;
        });
        const targetCol = matched[matched.length - 1] || prevCols[prevCols.length - 1];
        timelineScrollWrapper.scrollTo({ left: Math.max(0, targetCol.offsetLeft - 16), behavior: 'smooth' });
      } else {
        const step = Math.min(timelineScrollWrapper.clientWidth * 0.8, 576);
        timelineScrollWrapper.scrollBy({ left: -step, behavior: 'smooth' });
      }
    } else {
      // Find columns in a subsequent month
      const nextCols = cols.filter(col => {
        const key = col.getAttribute('data-date-key') || '';
        const [y, m] = key.split('-').map(Number);
        return (y * 12 + (m - 1)) > curYearMonth;
      });

      if (nextCols.length > 0) {
        const targetCol = nextCols[0];
        timelineScrollWrapper.scrollTo({ left: Math.max(0, targetCol.offsetLeft - 16), behavior: 'smooth' });
      } else {
        const step = Math.min(timelineScrollWrapper.clientWidth * 0.8, 576);
        timelineScrollWrapper.scrollBy({ left: step, behavior: 'smooth' });
      }
    }
  }

  function updateTimelineFloatingNavButtons() {
    if (!timelineScrollWrapper) return;
    const scrollLeft = timelineScrollWrapper.scrollLeft;
    const maxScroll = Math.max(0, timelineScrollWrapper.scrollWidth - timelineScrollWrapper.clientWidth);
    if (btnTimelineScrollLeft) {
      const atStart = scrollLeft <= 12;
      btnTimelineScrollLeft.classList.toggle('is-disabled', atStart);
    }
    if (btnTimelineScrollRight) {
      const atEnd = scrollLeft >= maxScroll - 12;
      btnTimelineScrollRight.classList.toggle('is-disabled', atEnd);
    }
    updateTimelineHeaderFromScroll();
  }

  function scrollToToday(immediate = true) {
    if (!timelineScrollWrapper || !timelineTrack) return;
    const todayCol = timelineTrack.querySelector('.kanban-day-column.is-today, .timeline-day-col.is-today');
    if (!todayCol) return;

    const doScroll = () => {
      const containerWidth = timelineScrollWrapper.offsetWidth || timelineScrollWrapper.clientWidth || 600;
      const todayOffset = todayCol.offsetLeft;
      const targetScroll = Math.max(0, todayOffset - (containerWidth / 2) + (todayCol.offsetWidth / 2));

      if (immediate) {
        const prevBehavior = timelineScrollWrapper.style.scrollBehavior;
        timelineScrollWrapper.style.scrollBehavior = 'auto';
        timelineScrollWrapper.scrollLeft = targetScroll;
        requestAnimationFrame(() => {
          timelineScrollWrapper.style.scrollBehavior = prevBehavior || 'smooth';
        });
      } else {
        timelineScrollWrapper.scrollTo({ left: targetScroll, behavior: 'smooth' });
      }
    };

    requestAnimationFrame(() => {
      doScroll();
      setTimeout(doScroll, 80);
      setTimeout(() => { doScroll(); updateTimelineFloatingNavButtons(); }, 250);
    });
  }

  function setupHoldToScroll(btn, direction) {
    if (!btn || !timelineScrollWrapper) return;
    let holdTimer = null;
    let scrollInterval = null;
    let hasHeld = false;

    const startScrolling = () => {
      timelineScrollWrapper.scrollBy({ left: direction * 576, behavior: 'smooth' });
      holdTimer = setTimeout(() => {
        hasHeld = true;
        scrollInterval = setInterval(() => {
          timelineScrollWrapper.scrollLeft += direction * 28;
          updateTimelineFloatingNavButtons();
        }, 16);
      }, 260);
    };

    const stopScrolling = () => {
      if (holdTimer) clearTimeout(holdTimer);
      if (scrollInterval) clearInterval(scrollInterval);
      holdTimer = null;
      scrollInterval = null;
    };

    btn.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      hasHeld = false;
      startScrolling();
    });

    btn.addEventListener('click', (e) => {
      if (hasHeld) {
        e.preventDefault();
        e.stopPropagation();
      }
    });

    window.addEventListener('mouseup', stopScrolling);
    btn.addEventListener('mouseleave', stopScrolling);
  }

  // ========================================================
  // Core Sorting & Timestamp Utilities
  // Supports Newest / Oldest across Date and Course modes
  // ========================================================
  function getItemTimestamp(item, type) {
    if (!item) return 0;
    if (type === 'announcement' || item.timestamp) {
      if (item.timestamp instanceof Date) return item.timestamp.getTime();
      if (typeof item.timestamp === 'number') return item.timestamp;
      if (item.timestamp) {
        const t = new Date(item.timestamp).getTime();
        if (!isNaN(t)) return t;
      }
    }
    if (type === 'assignment' || item.dueDate || item.dueDateStr || item.timeRemaining) {
      const d = resolveAssignmentDate(item, new Date());
      if (d && !isNaN(d.getTime())) return d.getTime();
      if (item.dueDate instanceof Date && !isNaN(item.dueDate.getTime())) return item.dueDate.getTime();
      if (item.dueDate && !isNaN(new Date(item.dueDate).getTime())) return new Date(item.dueDate).getTime();
    }
    if (type === 'attendance') {
      const getSessTimestamp = (s) => {
        if (!s) return null;
        let d = (s.date instanceof Date) ? s.date : (s.date ? new Date(s.date) : null);
        if ((!d || isNaN(d.getTime())) && s.dateKey) {
          d = new Date(s.dateKey + 'T00:00:00');
        }
        if (!d || isNaN(d.getTime())) return null;

        const rawTime = s.time || s.dateStr || s.desc || '';
        const parsed = (typeof popupParseTimeRangeRobust === 'function') ? popupParseTimeRangeRobust(rawTime) : null;
        const h = parsed ? parsed.startHour : (d.getHours() || 9);
        const m = parsed ? parsed.startMin : (d.getMinutes() || 0);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0).getTime();
      };

      if (item.activeSession) {
        const activeTime = getSessTimestamp(item.activeSession);
        if (activeTime) return activeTime;
      }
      if (item.nextSession) {
        const nextTime = getSessTimestamp(item.nextSession);
        if (nextTime) return nextTime;
      }
      if (Array.isArray(item.sessions) && item.sessions.length > 0) {
        const times = item.sessions.map(getSessTimestamp).filter(t => t && t > 0);
        if (times.length > 0) return Math.min(...times);
      }
      if (item.date && !isNaN(new Date(item.date).getTime())) return new Date(item.date).getTime();
    }
    return 0;
  }

  function sortAnnouncements(items, sortOrder = 'newest') {
    const isNewest = (sortOrder === 'newest');
    return [...items].sort((a, b) => {
      const timeA = getItemTimestamp(a, 'announcement');
      const timeB = getItemTimestamp(b, 'announcement');
      if (timeA > 0 && timeB > 0) {
        if (timeA !== timeB) return isNewest ? (timeB - timeA) : (timeA - timeB);
      } else if (timeA > 0) return -1;
      else if (timeB > 0) return 1;
      return (a.title || '').localeCompare(b.title || '');
    });
  }

  function sortAssignments(items, sortOrder = 'newest') {
    const isNewest = (sortOrder === 'newest');
    return [...items].sort((a, b) => {
      const timeA = getItemTimestamp(a, 'assignment');
      const timeB = getItemTimestamp(b, 'assignment');

      if (timeA > 0 && timeB > 0) {
        if (timeA !== timeB) return isNewest ? (timeB - timeA) : (timeA - timeB);
      } else if (timeA > 0) return -1;
      else if (timeB > 0) return 1;

      // Secondary sort: unsubmitted before submitted
      if (!a.isSubmitted && b.isSubmitted) return -1;
      if (a.isSubmitted && !b.isSubmitted) return 1;

      return (a.title || '').localeCompare(b.title || '');
    });
  }

  function sortAssignmentsAscending(items) {
    return sortAssignments(items, 'oldest');
  }

  function sortAttendanceItems(items, sortOrder = 'oldest') {
    return [...items].sort((a, b) => {
      // Active open session always first
      if (a.activeSession && !b.activeSession) return -1;
      if (!a.activeSession && b.activeSession) return 1;

      const timeA = getItemTimestamp(a, 'attendance');
      const timeB = getItemTimestamp(b, 'attendance');
      if (timeA > 0 && timeB > 0) {
        if (timeA !== timeB) return timeA - timeB; // Ascending order!
      } else if (timeA > 0) return -1;
      else if (timeB > 0) return 1;

      return (a.courseCode || '').localeCompare(b.courseCode || '');
    });
  }

  // ========================================================
  // 7. Render Announcements (Timeline vs By Course)
  // ========================================================
  function renderAnnouncementsList() {
    if (!announcementsListEl) return;

    const searchTerm = (activitiesSearchInput && activitiesSearchInput.value.trim().toLowerCase()) || '';
    let filtered = announcementsData.filter(a => isWithinDateFilter(a.timestamp) && !((typeof isOtherOccAnnouncement === 'function') && isOtherOccAnnouncement(a)));

    if (searchTerm) {
      filtered = filtered.filter(a =>
        (a.title && a.title.toLowerCase().includes(searchTerm)) ||
        (a.courseCode && a.courseCode.toLowerCase().includes(searchTerm)) ||
        (a.courseName && a.courseName.toLowerCase().includes(searchTerm)) ||
        (a.author && a.author.toLowerCase().includes(searchTerm))
      );
    }

    if (filtered.length === 0) {
      announcementsListEl.innerHTML = `
        <div style="text-align:center;padding:32px 16px;color:var(--text-muted);">
          <p style="font-size:14px;margin-bottom:6px;">📢 No announcements found</p>
          <p style="font-size:11.5px;">Click "Refresh" to fetch latest posts from your course forums.</p>
        </div>
      `;
      return;
    }

    if (currentActivitiesMode === 'bycourse') {
      // Group by Course
      const courseMap = new Map();
      filtered.forEach(ann => {
        const cid = ann.courseId || 'general';
        if (!courseMap.has(cid)) {
          courseMap.set(cid, {
            courseCode: ann.courseCode,
            courseName: ann.courseName,
            items: []
          });
        }
        courseMap.get(cid).items.push(ann);
      });

      // Sort items inside each course and sort courses according to currentSortOrder
      const sortedCourseEntries = Array.from(courseMap.entries()).map(([cid, group]) => {
        group.items = sortAnnouncements(group.items, currentSortOrder);
        return [cid, group];
      });

      sortedCourseEntries.sort((a, b) => {
        const itemA = a[1].items[0];
        const itemB = b[1].items[0];
        const tA = itemA ? getItemTimestamp(itemA, 'announcement') : 0;
        const tB = itemB ? getItemTimestamp(itemB, 'announcement') : 0;
        return (currentSortOrder === 'newest') ? (tB - tA) : (tA - tB);
      });

      announcementsListEl.innerHTML = sortedCourseEntries.map(([cid, group]) => `
        <div class="course-group-card expanded">
          <div class="course-group-header">
            <div class="course-group-info">
              <span class="course-group-code">${popupEscapeHtml(group.courseCode || 'Course')}</span>
              ${popupCleanDisplayCourseName(group.courseName, group.courseCode) ? `<span class="course-group-title">${popupEscapeHtml(popupCleanDisplayCourseName(group.courseName, group.courseCode))}</span>` : ''}
            </div>
            <div class="course-group-meta">
              <span class="badge-count">${group.items.length} notices</span>
              <span class="course-group-chevron">▼</span>
            </div>
          </div>
          <div class="course-group-body">
            ${group.items.map(ann => renderAnnouncementCardHtml(ann)).join('')}
          </div>
        </div>
      `).join('');

      attachCourseGroupToggle(announcementsListEl);

    } else {
      // Timeline Mode (Chronological: Newest vs Oldest)
      const sorted = sortAnnouncements(filtered, currentSortOrder);
      announcementsListEl.innerHTML = sorted.map(ann => renderAnnouncementCardHtml(ann)).join('');
    }

    // (Announcement card clicks and "Open Full ➔" are handled universally via document-level delegation)
  }

  function renderAnnouncementCardHtml(ann) {
    const vm = computeNoticeCardViewModel(ann);
    return renderUnifiedNoticeCardHtml(vm);
  }

  // ========================================================
  // 8. Render Assignments (Ascending Timeline vs By Course)
  // ========================================================
  function popupRenderAssignmentsList() {
    if (!assignmentsListEl) return;

    let filtered = assignmentsData.filter(a => !isAssignmentHidden(a) && !isTestActivity(a));
    const hiddenCount = (typeof getUniqueHiddenAssignmentCount === 'function') 
      ? getUniqueHiddenAssignmentCount() 
      : ((hiddenAssignmentIds && hiddenAssignmentIds.length) || 0);
    const restoreBarHtml = hiddenCount > 0 ? `
      <div class="assign-hidden-restore-bar">
        <button type="button" id="btn-restore-assignments-pill" class="assign-hidden-restore-btn" title="Click to restore excluded assignments">
          ↺ ${hiddenCount} Excluded Assignment${hiddenCount > 1 ? 's' : ''} (Restore All)
        </button>
      </div>
    ` : '';

    // Filter pill selection
    if (currentAssignFilter === 'pending') {
      filtered = filtered.filter(a => !a.isSubmitted && !a.isOverdue);
    } else if (currentAssignFilter === 'due-soon') {
      filtered = filtered.filter(a => a.isDueSoon);
    } else if (currentAssignFilter === 'submitted') {
      filtered = filtered.filter(a => a.isSubmitted);
    } else if (currentAssignFilter === 'overdue') {
      filtered = filtered.filter(a => a.isOverdue);
    }

    // Date window filter (preserving unsubmitted / pending tasks regardless of future cutoff)
    filtered = filtered.filter(a => {
      if (!a.dueDate) return true;
      const isPending = !a.isSubmitted && !a.isOverdue;
      return isWithinDateFilter(a.dueDate, isPending);
    });

    // Search filter
    const searchTerm = (activitiesSearchInput && activitiesSearchInput.value.trim().toLowerCase()) || '';
    if (searchTerm) {
      filtered = filtered.filter(a =>
        (a.title && a.title.toLowerCase().includes(searchTerm)) ||
        (a.courseCode && a.courseCode.toLowerCase().includes(searchTerm)) ||
        (a.courseName && a.courseName.toLowerCase().includes(searchTerm))
      );
    }

    logDiag('Assignments:List', `Rendered ${filtered.length} assignments in mode "${currentActivitiesMode}" (Filter: "${currentAssignFilter}", Total raw: ${assignmentsData.length})`);

    if (filtered.length === 0) {
      assignmentsListEl.innerHTML = `
        <div style="text-align:center;padding:32px 16px;color:var(--text-muted);">
          <p style="font-size:14px;margin-bottom:6px;">✨ No assignments match your filter</p>
          <p style="font-size:11.5px;">All caught up or click "Refresh" to update.</p>
          ${restoreBarHtml}
        </div>
      `;
      return;
    }

    if (currentActivitiesMode === 'bycourse') {
      // Group by Course
      const courseMap = new Map();
      filtered.forEach(assign => {
        const cid = assign.courseId || 'general';
        if (!courseMap.has(cid)) {
          courseMap.set(cid, {
            courseCode: assign.courseCode,
            courseName: assign.courseName,
            items: []
          });
        }
        courseMap.get(cid).items.push(assign);
      });

      const sortedCourseEntries = Array.from(courseMap.entries()).map(([cid, group]) => {
        // Sort assignments within course by currentSortOrder (newest or oldest)
        group.items = sortAssignments(group.items, currentSortOrder);
        return [cid, group];
      });

      // Sort courses by their top task timestamp
      sortedCourseEntries.sort((a, b) => {
        const itemA = a[1].items[0];
        const itemB = b[1].items[0];
        const tA = itemA ? getItemTimestamp(itemA, 'assignment') : 0;
        const tB = itemB ? getItemTimestamp(itemB, 'assignment') : 0;
        return (currentSortOrder === 'newest') ? (tB - tA) : (tA - tB);
      });

      assignmentsListEl.innerHTML = sortedCourseEntries.map(([cid, group]) => {
        return `
          <div class="course-group-card expanded">
            <div class="course-group-header">
              <div class="course-group-info">
                <span class="course-group-code">${popupEscapeHtml(group.courseCode || 'Course')}</span>
                ${popupCleanDisplayCourseName(group.courseName, group.courseCode) ? `<span class="course-group-title">${popupEscapeHtml(popupCleanDisplayCourseName(group.courseName, group.courseCode))}</span>` : ''}
              </div>
              <div class="course-group-meta">
                <span class="badge-count">${group.items.length} tasks</span>
                <span class="course-group-chevron">▼</span>
              </div>
            </div>
            <div class="course-group-body">
              ${group.items.map(assign => renderAssignmentCardHtml(assign)).join('')}
            </div>
          </div>
        `;
      }).join('');

      attachCourseGroupToggle(assignmentsListEl);
      if (restoreBarHtml) {
        assignmentsListEl.insertAdjacentHTML('beforeend', restoreBarHtml);
      }

    } else {
      // Timeline Mode (Newest vs Oldest deadline)
      const sorted = sortAssignments(filtered, currentSortOrder);
      assignmentsListEl.innerHTML = sorted.map(assign => renderAssignmentCardHtml(assign)).join('') + restoreBarHtml;
    }
  }

  function renderAssignmentCardHtml(assign) {
    const vm = computeAssignmentCardViewModel(assign);
    return renderUnifiedAssignmentCardHtml(vm);
  }

  // ========================================================
  // 8B. Render Tests / Quizzes / Exams
  // ========================================================
  function renderTestsList() {
    const testsListEl = document.getElementById('tests-list');
    if (!testsListEl) return;

    let filtered = assignmentsData.filter(a => !isAssignmentHidden(a) && isTestActivity(a));
    const hiddenCount = (typeof getUniqueHiddenAssignmentCount === 'function') 
      ? getUniqueHiddenAssignmentCount() 
      : ((hiddenAssignmentIds && hiddenAssignmentIds.length) || 0);
    const restoreBarHtml = hiddenCount > 0 ? `
      <div class="assign-hidden-restore-bar">
        <button type="button" id="btn-restore-assignments-pill" class="assign-hidden-restore-btn" title="Click to restore excluded assessments">
          ↺ ${hiddenCount} Excluded Activity${hiddenCount > 1 ? 's' : ''} (Restore All)
        </button>
      </div>
    ` : '';

    // Filter pill selection
    if (currentAssignFilter === 'pending') {
      filtered = filtered.filter(a => !a.isSubmitted && !a.isOverdue);
    } else if (currentAssignFilter === 'due-soon') {
      filtered = filtered.filter(a => a.isDueSoon);
    } else if (currentAssignFilter === 'submitted') {
      filtered = filtered.filter(a => a.isSubmitted);
    } else if (currentAssignFilter === 'overdue') {
      filtered = filtered.filter(a => a.isOverdue);
    }

    // Search filter
    const searchTerm = (activitiesSearchInput && activitiesSearchInput.value.trim().toLowerCase()) || '';
    if (searchTerm) {
      filtered = filtered.filter(a =>
        (a.title && a.title.toLowerCase().includes(searchTerm)) ||
        (a.courseCode && a.courseCode.toLowerCase().includes(searchTerm)) ||
        (a.courseName && a.courseName.toLowerCase().includes(searchTerm))
      );
    }

    logDiag('Tests:List', `Rendered ${filtered.length} tests/quizzes in mode "${currentActivitiesMode}" (Total tests: ${assignmentsData.filter(a => isTestActivity(a)).length})`);

    if (filtered.length === 0) {
      testsListEl.innerHTML = `
        <div style="text-align:center;padding:32px 16px;color:var(--text-muted);">
          <p style="font-size:14px;margin-bottom:6px;">📝 No tests or quizzes found</p>
          <p style="font-size:11.5px;">No active quizzes or midterms scheduled right now.</p>
          ${restoreBarHtml}
        </div>
      `;
      return;
    }

    if (currentActivitiesMode === 'bycourse') {
      const courseMap = new Map();
      filtered.forEach(assign => {
        const cid = assign.courseId || 'general';
        if (!courseMap.has(cid)) {
          courseMap.set(cid, {
            courseCode: assign.courseCode,
            courseName: assign.courseName,
            items: []
          });
        }
        courseMap.get(cid).items.push(assign);
      });

      const sortedCourseEntries = Array.from(courseMap.entries()).map(([cid, group]) => {
        group.items = sortAssignments(group.items, currentSortOrder);
        return [cid, group];
      });

      sortedCourseEntries.sort((a, b) => {
        const itemA = a[1].items[0];
        const itemB = b[1].items[0];
        const tA = itemA ? getItemTimestamp(itemA, 'assignment') : 0;
        const tB = itemB ? getItemTimestamp(itemB, 'assignment') : 0;
        return (currentSortOrder === 'newest') ? (tB - tA) : (tA - tB);
      });

      testsListEl.innerHTML = sortedCourseEntries.map(([cid, group]) => {
        return `
          <div class="course-group-card expanded">
            <div class="course-group-header">
              <div class="course-group-info">
                <span class="course-group-code">${popupEscapeHtml(group.courseCode || 'Course')}</span>
                ${popupCleanDisplayCourseName(group.courseName, group.courseCode) ? `<span class="course-group-title">${popupEscapeHtml(popupCleanDisplayCourseName(group.courseName, group.courseCode))}</span>` : ''}
              </div>
              <div class="course-group-meta">
                <span class="badge-count">${group.items.length} tests</span>
                <span class="course-group-chevron">▼</span>
              </div>
            </div>
            <div class="course-group-body">
              ${group.items.map(assign => renderAssignmentCardHtml(assign)).join('')}
            </div>
          </div>
        `;
      }).join('');

      attachCourseGroupToggle(testsListEl);
      if (restoreBarHtml) {
        testsListEl.insertAdjacentHTML('beforeend', restoreBarHtml);
      }
    } else {
      const sorted = sortAssignments(filtered, currentSortOrder);
      testsListEl.innerHTML = sorted.map(assign => renderAssignmentCardHtml(assign)).join('') + restoreBarHtml;
    }
  }
