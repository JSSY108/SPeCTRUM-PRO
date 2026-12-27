// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  function renderByCourseScopedFeed() {
    const feedEl = document.getElementById('bycourse-activities-feed');
    if (!feedEl) return;

    const courses = getPopupCoursesList();
    let cInfo = courses.find(c => 
      (selectedCourseFilterId && String(c.courseId) === String(selectedCourseFilterId)) ||
      (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode)
    );

    // If no course selected, pick the first course by default
    if (!cInfo && courses.length > 0) {
      cInfo = courses[0];
      selectedCourseFilterId = cInfo.courseId;
      selectedCourseFilterCode = cInfo.courseCode;
      renderPopupMonograms();
    }

    const scopeBar = document.getElementById('popup-focused-scope-bar');
    const scopeCode = document.getElementById('popup-focused-scope-code');
    const scopeOcc = document.getElementById('popup-focused-scope-occ');
    const scopeCount = document.getElementById('popup-focused-scope-count');
    const scopeName = document.getElementById('popup-focused-scope-name');
    const scopeInstructor = document.getElementById('popup-focused-scope-instructor');

    if (!cInfo) {
      if (scopeBar) scopeBar.style.display = 'none';
      feedEl.innerHTML = `<div class="popup-empty-card popup-empty-compact"><p class="popup-empty-sub">No courses available</p></div>`;
      feedEl.style.display = 'flex';
      return;
    }

    if (scopeBar) scopeBar.style.display = 'flex';
    if (scopeCode) scopeCode.textContent = cInfo.courseCode;
    let occClean = cInfo.userOcc ? cleanOccNumber(cInfo.userOcc) : '';
    if (scopeOcc) {
      scopeOcc.textContent = occClean ? `OCC ${occClean}` : '';
      scopeOcc.style.display = occClean ? 'inline-block' : 'none';
    }
    if (scopeName) scopeName.textContent = cInfo.courseName;
    if (scopeInstructor) {
      scopeInstructor.textContent = cInfo.lecturer || 'Course Instructor · Faculty of Computer Science & IT';
    }

    // Gather activities for this course
    const showNotice = isActivityActive('notice');
    const showTasks = isActivityActive('tutorial');
    const showTests = isActivityActive('test');
    const showAtt = isActivityActive('attendance');

    const matchedAnns = showNotice ? announcementsData.filter(a => isActivityForCourse(a, cInfo) && !(typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a))) : [];
    const matchedAssigns = assignmentsData.filter(a => {
      if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return false;
      if (!isActivityForCourse(a, cInfo)) return false;
      if (typeof isAssignmentMatchingOcc === 'function' && !isAssignmentMatchingOcc(a, cInfo.userOcc)) return false;
      const isTest = isTestActivity(a);
      if (isTest && !showTests) return false;
      if (!isTest && !showTasks) return false;
      return true;
    });
    const matchedAtt = showAtt ? attendancesData.filter(a => {
      if (typeof isAttendanceHidden === 'function' && isAttendanceHidden(a)) return false;
      return isActivityForCourse(a, cInfo);
    }) : [];

    // Build unified chronological timeline events
    const todayKey = formatDateKey(new Date());
    const nowZero = new Date();
    nowZero.setHours(0, 0, 0, 0);
    const nowTime = nowZero.getTime();
    const allEvents = [];

    // 1. Assignments & Tests
    matchedAssigns.forEach(assign => {
      let d = assign.dueDate ? (assign.dueDate instanceof Date ? assign.dueDate : new Date(assign.dueDate)) : null;
      if (!d || isNaN(d.getTime())) d = new Date();
      allEvents.push({
        type: isTestActivity(assign) ? 'test' : 'assignment',
        date: d,
        dateKey: formatDateKey(d),
        data: assign
      });
    });

    // 2. Attendance (Active session + scheduled/past sessions from att.sessions)
    matchedAtt.forEach(att => {
      const typeInfo = getAttendanceTypeInfo(att, att.attTitle || '');
      let sessionsAdded = 0;

      // Active live session right now
      if (att.activeSession) {
        allEvents.push({
          type: 'attendance',
          date: new Date(),
          dateKey: todayKey,
          data: {
            att,
            date: new Date(),
            dateKey: todayKey,
            isLive: true,
            title: cleanSessionDesc(att.activeSession.desc || att.attTitle || 'Active Class Session', typeInfo.label),
            timeStr: popupExtractOnlyTime(att.activeSession.time || '') || 'Active Now',
            isVerified: false,
            statusLabel: att.activeSession.requiresPassword ? '🔑 PIN Required' : '🟢 Active Session',
            takeUrl: att.activeSession.takeUrl || att.attUrl,
            requiresPassword: att.activeSession.requiresPassword,
            sesskey: att.activeSession.sesskey,
            statusId: att.activeSession.presentStatusId,
            subType: att.subType || ''
          }
        });
        sessionsAdded++;
      }

      // Past & upcoming sessions parsed from Moodle
      if (Array.isArray(att.sessions) && att.sessions.length > 0) {
        att.sessions.forEach(sess => {
          if (sess.isToday && att.activeSession) return; // avoid duplicate with activeSession

          const rawD = sess.date;
          const d = (rawD instanceof Date && !isNaN(rawD.getTime()))
            ? rawD
            : (rawD && !isNaN(new Date(rawD).getTime()) ? new Date(rawD) : (sess.dateKey ? new Date(sess.dateKey + 'T12:00:00') : null));

          if (d && !isNaN(d.getTime())) {
            const sessTypeInfo = getAttendanceTypeInfo(att, sess.desc || '');
            const sessTitle = cleanSessionDesc(sess.desc || att.attTitle || 'Class Session', sessTypeInfo.label);
            const onlyTime = popupExtractOnlyTime(sess.dateStr || '') || (sess.time || 'Class Time');
            const dKey = sess.dateKey || formatDateKey(d);

            allEvents.push({
              type: 'attendance',
              date: d,
              dateKey: dKey,
              data: {
                att,
                date: d,
                dateKey: dKey,
                isLive: false,
                session: sess,
                title: sessTitle,
                timeStr: onlyTime,
                isVerified: Boolean(sess.isPresent || sess.statusType === 'present'),
                statusType: sess.statusType,
                statusLabel: sess.statusLabel || (sess.isPresent ? 'Verified 100% ✓' : (sess.isFuture ? 'Scheduled' : 'Past Session')),
                takeUrl: att.attUrl,
                subType: att.subType || ''
              }
            });
            sessionsAdded++;
          }
        });
      } else if (att.nextSession && sessionsAdded === 0) {
        const nextSess = att.nextSession;
        const rawD = nextSess.date;
        const d = (rawD instanceof Date && !isNaN(rawD.getTime()))
          ? rawD
          : (rawD && !isNaN(new Date(rawD).getTime()) ? new Date(rawD) : (nextSess.dateKey ? new Date(nextSess.dateKey + 'T12:00:00') : null));

        if (d && !isNaN(d.getTime())) {
          const sessTypeInfo = getAttendanceTypeInfo(att, nextSess.desc || '');
          const sessTitle = cleanSessionDesc(nextSess.desc || att.attTitle || 'Class Session', sessTypeInfo.label);
          const onlyTime = popupExtractOnlyTime(nextSess.time || nextSess.dateStr || '') || 'Class Time';
          const dKey = nextSess.dateKey || formatDateKey(d);

          allEvents.push({
            type: 'attendance',
            date: d,
            dateKey: dKey,
            data: {
              att,
              date: d,
              dateKey: dKey,
              isLive: false,
              session: nextSess,
              title: sessTitle,
              timeStr: onlyTime,
              isVerified: false,
              statusType: 'scheduled',
              statusLabel: 'Scheduled',
              takeUrl: att.attUrl,
              subType: att.subType || ''
            }
          });
          sessionsAdded++;
        }
      }
    });

    // 3. Announcements
    matchedAnns.forEach(ann => {
      let d = ann.timestamp ? (ann.timestamp instanceof Date ? ann.timestamp : new Date(ann.timestamp)) : null;
      if (!d || isNaN(d.getTime())) d = new Date();
      allEvents.push({
        type: 'notice',
        date: d,
        dateKey: formatDateKey(d),
        data: ann
      });
    });

    if (scopeCount) {
      scopeCount.style.display = 'none';
    }

    if (allEvents.length === 0) {
      feedEl.innerHTML = `
        <div class="popup-empty-card">
          <p class="popup-empty-title">No activities matching this course</p>
          <p class="popup-empty-sub">Check your filter settings or sync SPeCTRUM.</p>
        </div>
      `;
      feedEl.style.display = 'flex';
      return;
    }

    // Group events by dateKey
    const groupsMap = new Map();

    allEvents.forEach(ev => {
      if (!groupsMap.has(ev.dateKey)) {
        groupsMap.set(ev.dateKey, {
          dateKey: ev.dateKey,
          date: ev.date,
          events: []
        });
      }
      groupsMap.get(ev.dateKey).events.push(ev);
    });

    // Always guarantee TODAY node is present in the chronological spine
    // If today has activities: render them as usual; if no activity: render node with no cards
    if (!groupsMap.has(todayKey)) {
      groupsMap.set(todayKey, {
        dateKey: todayKey,
        date: new Date(),
        events: []
      });
    }

    // Unified chronological spine sort:
    // Guarantees continuous monotonic ordering across all months (Oct -> Nov -> Dec -> Jan)
    // Respects currentSortOrder ('oldest' = chronological ascending, 'newest' = reverse chronological descending)
    const groups = Array.from(groupsMap.values()).sort((a, b) => {
      const keyA = a.dateKey || (a.date ? formatDateKey(a.date) : '');
      const keyB = b.dateKey || (b.date ? formatDateKey(b.date) : '');
      const comp = keyA.localeCompare(keyB);
      if (comp !== 0) {
        return (currentSortOrder === 'newest') ? -comp : comp;
      }
      const aTime = (a.date instanceof Date && !isNaN(a.date.getTime())) ? a.date.getTime() : 0;
      const bTime = (b.date instanceof Date && !isNaN(b.date.getTime())) ? b.date.getTime() : 0;
      return (currentSortOrder === 'newest') ? (bTime - aTime) : (aTime - bTime);
    });

    let spineHtml = '<div class="chronological-spine-timeline">';

    groups.forEach(group => {
      const isToday = (group.dateKey === todayKey);
      const isFuture = (group.date.getTime() >= nowTime);
      const d = group.date;
      const day = String(d.getDate()).padStart(2, '0');
      let titleHtml = '';
      const todayWord = t('cards', 'today');
      if (currentLang === 'zh') {
        const mon = String(d.getMonth() + 1);
        titleHtml = isToday 
          ? `${todayWord} <span class="spine-node-date">${mon}月${day}日</span>` 
          : `${mon}月${day}日`;
      } else if (currentLang === 'bm') {
        const mon = d.toLocaleDateString('ms-MY', { month: 'short' }).toUpperCase();
        const wd = d.toLocaleDateString('ms-MY', { weekday: 'short' }).toUpperCase();
        titleHtml = isToday 
          ? `${todayWord} <span class="spine-node-date">${day} ${mon}</span>` 
          : `${day} ${mon} ${wd}`;
      } else {
        const mon = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
        const wd = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
        titleHtml = isToday 
          ? `${todayWord} <span class="spine-node-date">${day} ${mon}</span>` 
          : `${day} ${mon} ${wd}`;
      }
      const dotClass = isToday ? 'spine-node-dot is-today is-active' : 'spine-node-dot';
      const badgeText = isToday 
        ? `${group.events.length} Event${group.events.length !== 1 ? 's' : ''}` 
        : (isFuture 
            ? (group.events.some(e => e.type === 'assignment') ? 'Deadline' : 'Upcoming') 
            : 'Milestone');

      // Sort cards within group: assignments/tests first, then attendance (ascending by start time), then notices
      const sortedEvents = group.events.sort((a, b) => {
        const order = { assignment: 1, test: 1, attendance: 2, notice: 3 };
        const diff = (order[a.type] || 9) - (order[b.type] || 9);
        if (diff !== 0) return diff;
        if (a.type === 'attendance') {
          const timeA = getEventStartTimeMinutes(a);
          const timeB = getEventStartTimeMinutes(b);
          if (timeA !== timeB) return timeA - timeB; // Ascending order!
        }
        return (a.courseCode || '').localeCompare(b.courseCode || '');
      });

      const cardsHtml = sortedEvents.map(ev => {
        if (ev.type === 'assignment' || ev.type === 'test') return renderScopedAssignmentCard(ev.data);
        if (ev.type === 'attendance') {
          return renderScopedAttendanceCard(ev.data, ev.date || group.date, ev.dateKey || group.dateKey);
        }
        if (ev.type === 'notice') return renderScopedNoticeCard(ev.data);
        return '';
      }).join('');

      spineHtml += `
        <div class="spine-date-group ${isToday ? 'group-today is-active' : ''}" data-date-key="${popupEscapeHtml(group.dateKey)}">
          <div class="spine-node-header">
            <span class="${dotClass}"></span>
            <div class="spine-node-title">${titleHtml}</div>
          </div>
          ${cardsHtml ? `
            <div class="spine-date-cards">
              ${cardsHtml}
            </div>
          ` : ''}
        </div>
      `;
    });

    spineHtml += '</div>';
    feedEl.innerHTML = spineHtml;
    feedEl.style.display = 'flex';
    attachAttendanceActions(feedEl);

    // Active node highlight on scroll / in sight animation
    const stream = document.getElementById('popup-cards-stream');
    if (stream && !stream._hasByCourseScrollListener) {
      stream._hasByCourseScrollListener = true;
      stream.addEventListener('scroll', updateActiveSpineNode, { passive: true });
      stream.addEventListener('wheel', () => requestAnimationFrame(updateActiveSpineNode), { passive: true });
      window.addEventListener('scroll', updateActiveSpineNode, { passive: true });
    }

    initSpineFocalControls();
    // Default scroll position: centered at TODAY (future dates above, past dates below)
    scrollSpineToToday(stream, true);
  }

  function renderPopupMonograms() {
    const listEl = document.getElementById('rail-monograms-list');
    if (!listEl) return;

    const courses = getPopupCoursesList();
    if (courses.length === 0) {
      listEl.innerHTML = '';
      return;
    }

    // If no course is currently selected and we are in dedicated courses mode, select the first course by default
    if (popupSidebarMode === 'courses' && !selectedCourseFilterId && !selectedCourseFilterCode && courses.length > 0) {
      selectedCourseFilterId = courses[0].courseId;
      selectedCourseFilterCode = courses[0].courseCode;
    }

    const showNotice = isActivityActive('notice');
    const showTasks = isActivityActive('tutorial');
    const showTests = isActivityActive('test');
    const showAtt = isActivityActive('attendance');

    listEl.innerHTML = courses.map(c => {
      const isSel = (selectedCourseFilterId && String(selectedCourseFilterId) === String(c.courseId)) ||
                    (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode);
      const acronym = popupGenerateCourseAcronym(c.courseName, c.courseCode);
      const courseAssigns = (typeof assignmentsData !== 'undefined') ? assignmentsData.filter(a => {
        if (!isActivityForCourse(a, c)) return false;
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return false;
        if (a.isSubmitted) return false;
        const isTest = isTestActivity(a);
        if (isTest && !showTests) return false;
        if (!isTest && !showTasks) return false;
        return true;
      }) : [];
      const cTotal = (showNotice ? (c.annCount || 0) : 0) + courseAssigns.length + (showAtt ? (c.attCount || 0) : 0);

      let occText = '';
      if (c.userOcc) {
        const clean = cleanOccNumber(c.userOcc);
        if (clean) occText = ` (OCC ${clean})`;
      }
      const titleText = `${c.courseCode}: ${c.courseName}${occText}`;

      // In By Course Mode, no dots are displayed on first letter icons per user spec
      return `
        <button type="button" class="rail-monogram-btn ${isSel ? 'active' : ''}" 
          data-course-id="${popupEscapeHtml(c.courseId)}" 
          data-course-code="${popupEscapeHtml(c.courseCode)}" 
          data-acronym="${popupEscapeHtml(acronym)}"
          data-tooltip="${popupEscapeHtml(titleText)}"
          title="${popupEscapeHtml(titleText)}" 
          aria-label="${popupEscapeHtml(titleText)}">
          ${popupEscapeHtml(acronym)}
        </button>
      `;
    }).join('');

    listEl.querySelectorAll('.rail-monogram-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const cid = btn.dataset.courseId;
        const code = btn.dataset.courseCode;
        selectedCourseFilterId = cid;
        selectedCourseFilterCode = code;
        renderPopupMonograms();
        syncPopupActivityStreams();
        const stream = document.getElementById('popup-cards-stream');
        if (stream) scrollSpineToToday(stream, true);
      });

      // Floating tooltip on hover (always placed to the right of the monogram so full text is never clipped)
      btn.addEventListener('mouseenter', () => {
        let overlay = document.getElementById('rail-tooltip-overlay');
        if (!overlay) {
          overlay = document.createElement('div');
          overlay.id = 'rail-tooltip-overlay';
          document.body.appendChild(overlay);
        }
        const tooltipText = btn.dataset.tooltip || btn.getAttribute('aria-label') || btn.title;
        if (overlay && tooltipText) {
          overlay.textContent = tooltipText;
          const rect = btn.getBoundingClientRect();
          const availW = Math.max(220, Math.floor(window.innerWidth - rect.right - 20));
          overlay.style.maxWidth = availW + 'px';
          overlay.style.whiteSpace = 'nowrap';
          overlay.style.left = Math.round(rect.right + 10) + 'px';
          overlay.style.top = Math.round(rect.top + (rect.height / 2)) + 'px';
          overlay.style.transform = 'translateY(-50%) scale(0.95)';
          requestAnimationFrame(() => {
            overlay.classList.add('visible');
            overlay.style.transform = 'translateY(-50%) scale(1)';
          });
        }
      });

      btn.addEventListener('mouseleave', () => {
        const overlay = document.getElementById('rail-tooltip-overlay');
        if (overlay) {
          overlay.classList.remove('visible');
          overlay.style.whiteSpace = '';
          overlay.style.maxWidth = '';
        }
      });
    });
  }

  function renderCourseFilterMatrix() {
    const matrixContainer = document.getElementById('course-filter-matrix');
    const headerTitle = document.getElementById('matrix-header-title');
    const headerBadge = document.getElementById('matrix-header-badge');
    if (!matrixContainer) return;

    const courses = getPopupCoursesList();
    const isAllActive = (!selectedCourseFilterId && !selectedCourseFilterCode);

    let activeAcronym = 'ALL';
    let totalAll = 0;
    let activeDeliverablesCount = 0;

    const courseCounts = new Map();
    const courseUrgent = new Map();

    const showNotice = isActivityActive('notice');
    const showTasks = isActivityActive('tutorial');
    const showTests = isActivityActive('test');
    const showAtt = isActivityActive('attendance');

    if (popupSidebarMode === 'calendar') {
      // ── Calendar Mode: scope matrix counts to the SELECTED CALENDAR DATE ──
      const targetDateKey = activeDateFilter || miniCalSelectedDateKey || formatDateKey(new Date());

      let dAnns = showNotice && (typeof announcementsData !== 'undefined') ? announcementsData.filter(a => {
        if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a)) return false;
        const d = a.timestamp instanceof Date ? a.timestamp : new Date(a.timestamp || 0);
        return !isNaN(d.getTime()) && formatDateKey(d) === targetDateKey;
      }) : [];

      let dAssigns = (typeof assignmentsData !== 'undefined') ? assignmentsData.filter(a => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return false;
        const isTest = isTestActivity(a);
        if (isTest && !showTests) return false;
        if (!isTest && !showTasks) return false;
        const rawD = (typeof resolveAssignmentDate === 'function') ? resolveAssignmentDate(a, new Date()) : a.dueDate;
        const d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
        const isValidDate = d && !isNaN(d.getTime());
        if (isValidDate) {
          return formatDateKey(d) === targetDateKey;
        }
        return false;
      }) : [];

      let dAtt = showAtt && (typeof attendancesData !== 'undefined') ? attendancesData.filter(att => {
        if (typeof isAttendanceHidden === 'function' && isAttendanceHidden(att)) return false;
        if (att.activeSession && formatDateKey(new Date()) === targetDateKey) return true;
        if (Array.isArray(att.sessions)) {
          return att.sessions.some(s => s.dateKey === targetDateKey);
        }
        return false;
      }) : [];

      totalAll = dAnns.length + dAssigns.length + dAtt.length;

      courses.forEach(c => {
        const cAnns = dAnns.filter(a => isActivityForCourse(a, c)).length;
        const cTasks = dAssigns.filter(a => isActivityForCourse(a, c) && ((typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(a, c.userOcc) : true)).length;
        const cAttCount = dAtt.filter(a => isActivityForCourse(a, c)).length;
        const cTotal = cAnns + cTasks + cAttCount;
        courseCounts.set(String(c.courseId), cTotal);
        courseUrgent.set(String(c.courseId), cTasks > 0);
      });

      if (!isAllActive) {
        const activeCourse = courses.find(c =>
          (selectedCourseFilterId && String(c.courseId) === String(selectedCourseFilterId)) ||
          (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode)
        );
        if (activeCourse) {
          const isAcr = (courseFilterLabelStyle === 'acronym');
          const clean = popupCleanSingleCourseCode(activeCourse.courseCode);
          const acr = popupGenerateCourseAcronym(activeCourse.courseName, activeCourse.courseCode);
          activeAcronym = isAcr ? (acr || clean) : (clean || acr);
          activeDeliverablesCount = courseCounts.get(String(activeCourse.courseId)) || 0;
        }
      } else {
        activeDeliverablesCount = totalAll;
      }
    } else {
      // ── Courses Mode: count across the whole semester ──
      let allAnns = showNotice && (typeof announcementsData !== 'undefined') ? announcementsData.filter(a => !(typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a))) : [];
      let allAssigns = (typeof assignmentsData !== 'undefined') ? assignmentsData.filter(a => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return false;
        const isTest = isTestActivity(a);
        if (isTest && !showTests) return false;
        if (!isTest && !showTasks) return false;
        return true;
      }) : [];
      let allAtt = showAtt && (typeof attendancesData !== 'undefined') ? attendancesData.filter(a => !isAttendanceHidden(a)) : [];

      totalAll = allAnns.length + allAssigns.length + allAtt.length;

      courses.forEach(c => {
        const cAnns = allAnns.filter(a => isActivityForCourse(a, c)).length;
        const cTasks = allAssigns.filter(a => isActivityForCourse(a, c) && ((typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(a, c.userOcc) : true)).length;
        const cAttCount = allAtt.filter(a => isActivityForCourse(a, c)).length;
        const cTotal = cAnns + cTasks + cAttCount;
        courseCounts.set(String(c.courseId), cTotal);
        courseUrgent.set(String(c.courseId), (c.pendingCount || 0) > 0);
      });

      if (!isAllActive) {
        const activeCourse = courses.find(c =>
          (selectedCourseFilterId && String(c.courseId) === String(selectedCourseFilterId)) ||
          (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode)
        );
        if (activeCourse) {
          const isAcr = (courseFilterLabelStyle === 'acronym');
          const clean = popupCleanSingleCourseCode(activeCourse.courseCode);
          const acr = popupGenerateCourseAcronym(activeCourse.courseName, activeCourse.courseCode);
          activeAcronym = isAcr ? (acr || clean) : (clean || acr);
          activeDeliverablesCount = courseCounts.get(String(activeCourse.courseId)) || 0;
        }
      } else {
        activeDeliverablesCount = totalAll;
      }
    }

    if (headerTitle) {
      if (currentLang === 'zh') {
        headerTitle.textContent = isAllActive ? '全部课程' : ('课程 (' + activeAcronym + ')');
      } else if (currentLang === 'bm') {
        headerTitle.textContent = isAllActive ? 'KURSUS (SEMUA)' : ('KURSUS (' + activeAcronym + ')');
      } else {
        headerTitle.textContent = isAllActive ? 'COURSES (ALL)' : ('COURSES (' + activeAcronym + ')');
      }
    }
    if (headerBadge) {
      headerBadge.textContent = activeDeliverablesCount;
    }

    // 1. ALL button (Default state)
    let html = `
      <button type="button" class="matrix-monogram-btn ${isAllActive ? 'active' : ''}" 
        data-course-id="all" 
        data-course-code="ALL" 
        data-acronym="ALL"
        title="Show all course feeds"
        aria-label="Show all course feeds">
        <span class="matrix-btn-text">ALL</span>
        <span class="matrix-btn-count">${totalAll}</span>
      </button>
    `;

    // 2. Up to 9 enrolled courses
    courses.slice(0, 9).forEach(c => {
      const isSel = (selectedCourseFilterId && String(selectedCourseFilterId) === String(c.courseId)) ||
                    (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode);
      const acronym = popupGenerateCourseAcronym(c.courseName, c.courseCode);
      const cleanCode = popupCleanSingleCourseCode(c.courseCode);
      const isAcronymMode = (courseFilterLabelStyle === 'acronym');
      const btnDisplayText = isAcronymMode ? (acronym || cleanCode) : (cleanCode || acronym);
      const spanClass = isAcronymMode ? 'matrix-btn-text' : 'matrix-btn-code';
      const cTotal = courseCounts.get(String(c.courseId)) || 0;
      const hasUrgent = courseUrgent.get(String(c.courseId)) || false;
      const dotClass = hasUrgent ? 'has-urgent' : (cTotal > 0 ? 'has-normal' : '');
      const dotHtml = dotClass ? `<span class="matrix-btn-dot ${dotClass}"></span>` : '';

      html += `
        <button type="button" class="matrix-monogram-btn ${isSel ? 'active' : ''}" 
          data-course-id="${popupEscapeHtml(c.courseId)}" 
          data-course-code="${popupEscapeHtml(c.courseCode)}" 
          data-acronym="${popupEscapeHtml(acronym)}"
          title="${popupEscapeHtml(c.courseCode ? c.courseCode + ' · ' + c.courseName : c.courseName)}"
          aria-label="${popupEscapeHtml(c.courseName)}">
          <span class="${spanClass}">${popupEscapeHtml(btnDisplayText)}</span>
          ${dotHtml}
        </button>
      `;
    });

    matrixContainer.innerHTML = html;

    // Attach Click Handlers
    matrixContainer.querySelectorAll('.matrix-monogram-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const cid = btn.dataset.courseId;
        const code = btn.dataset.courseCode;

        if (cid === 'all') {
          selectedCourseFilterId = null;
          selectedCourseFilterCode = null;
        } else if ((selectedCourseFilterId && String(selectedCourseFilterId) === String(cid)) ||
                   (selectedCourseFilterCode && code === selectedCourseFilterCode)) {
          // Toggle off -> reset to ALL
          selectedCourseFilterId = null;
          selectedCourseFilterCode = null;
        } else {
          selectedCourseFilterId = cid;
          selectedCourseFilterCode = code;
        }

        renderPopupMonograms();
        syncPopupActivityStreams();
      });

      // Hover Full Name Popover
      btn.addEventListener('mouseenter', () => {
        const popover = document.getElementById('matrix-course-popover');
        if (!popover) return;

        const cid = btn.dataset.courseId;
        if (cid === 'all') {
          popover.innerHTML = `
            <div class="mcp-header">
              <span class="mcp-code">ALL ENROLLED</span>
              <span class="mcp-occ">RESET FILTER</span>
            </div>
            <div class="mcp-title" style="margin-bottom:0;">All Course Feeds</div>
          `;
        } else {
          const c = courses.find(item => String(item.courseId) === String(cid) || item.courseCode === btn.dataset.courseCode);
          if (!c) return;

          const occText = c.userOcc ? formatOccTag(c.userOcc) : 'All Cohorts';

          popover.innerHTML = `
            <div class="mcp-header">
              <span class="mcp-code">${popupEscapeHtml(c.courseCode)}</span>
              <span class="mcp-occ">${popupEscapeHtml(occText)}</span>
            </div>
            <div class="mcp-title" style="margin-bottom:0;">${popupEscapeHtml(c.courseName)}</div>
          `;
        }

        const rect = btn.getBoundingClientRect();
        popover.style.left = (rect.right + 10) + 'px';
        const popHeight = 55;
        let topPos = rect.top - 6;
        if (topPos + popHeight > window.innerHeight) {
          topPos = window.innerHeight - popHeight - 10;
        }
        popover.style.top = Math.max(10, topPos) + 'px';
        popover.classList.add('visible');
      });

      btn.addEventListener('mouseleave', () => {
        const popover = document.getElementById('matrix-course-popover');
        if (popover) popover.classList.remove('visible');
      });
    });
  }

  function setPopupSidebarMode(mode) {
    popupSidebarMode = (mode === 'courses') ? 'courses' : 'calendar';

    const btnCal = document.getElementById('btn-sidebar-mode-calendar');
    const btnCrs = document.getElementById('btn-sidebar-mode-courses');
    if (btnCal) btnCal.classList.toggle('active', popupSidebarMode === 'calendar');
    if (btnCrs) btnCrs.classList.toggle('active', popupSidebarMode === 'courses');

    const railEl = document.getElementById('popup-sticky-date-box');
    const calView = document.getElementById('rail-expanded-view');
    const crsView = document.getElementById('rail-courses-view');
    const collapsedView = document.getElementById('rail-collapsed-view');
    const dockedFilters = document.getElementById('rail-docked-filters');

    if (popupSidebarMode === 'courses') {
      if (railEl) {
        railEl.classList.add('rail-mode-courses', 'is-collapsed');
        railEl.classList.remove('is-calendar-expanded');
      }
      const splitCont = document.getElementById('popup-split-container');
      if (splitCont) splitCont.classList.remove('is-calendar-expanded');
      if (calView) calView.style.display = 'none';
      if (crsView) crsView.style.display = 'none';
      if (dockedFilters) dockedFilters.style.display = 'flex';
      if (collapsedView) collapsedView.style.display = 'flex';
      renderPopupMonograms();
    } else {
      if (railEl) {
        railEl.classList.remove('rail-mode-courses', 'is-collapsed');
      }
      if (collapsedView) collapsedView.style.display = 'none';
      if (crsView) crsView.style.display = 'none';
      if (calView) calView.style.display = 'flex';
      if (dockedFilters) dockedFilters.style.display = 'flex';
      selectedCourseFilterId = null;
      selectedCourseFilterCode = null;
      renderMiniCalendar();
    }

    syncPopupActivityStreams();
    if (popupSidebarMode === 'courses') {
      const stream = document.getElementById('popup-cards-stream');
      if (stream) scrollSpineToToday(stream, true);
    }
    chrome.storage.local.set({ cachedPopupSidebarMode: popupSidebarMode }).catch(() => {});
  }

  function syncPopupActivityStreams() {
    const scopeBar = document.getElementById('popup-focused-scope-bar');
    const byCourseFeed = document.getElementById('bycourse-activities-feed');
    const dateFilteredList = document.getElementById('date-filtered-activities-list');

    if (popupSidebarMode === 'courses') {
      // By Course Mode (left rail collapsed into monograms rail)
      if (dateFilteredList) dateFilteredList.style.display = 'none';
      if (announcementsListEl) announcementsListEl.style.display = 'none';
      if (assignmentsListEl) assignmentsListEl.style.display = 'none';
      if (attendanceListEl) attendanceListEl.style.display = 'none';

      renderByCourseScopedFeed();
    } else {
      // Calendar Mode (expanded rail with mini-calendar + course filter matrix)
      // Never show the bycourse timeline feed in Calendar mode
      if (scopeBar) scopeBar.style.display = 'none';
      if (byCourseFeed) byCourseFeed.style.display = 'none';

      // Always filter the calendar day view by the active date and active course!
      const targetDateKey = activeDateFilter || miniCalSelectedDateKey || formatDateKey(new Date());
      let targetDateObj = activeDateFilterObj;
      if (!targetDateObj && targetDateKey) {
        const parts = targetDateKey.split('-').map(Number);
        targetDateObj = new Date(parts[0], parts[1] - 1, parts[2]);
      }

      applyMiniCalDateFilter(targetDateKey, targetDateObj);
    }

    syncRailCounts();
    renderCourseFilterMatrix();
    if (popupSidebarMode === 'calendar') renderMiniCalendar();
    if (typeof renderHeroNextClassCard === 'function') renderHeroNextClassCard();
  }

  function initSidebarRail() {
    // ── Mode Switchers: Calendar vs Courses ──
    const btnSidebarCal = document.getElementById('btn-sidebar-mode-calendar');
    const btnSidebarCrs = document.getElementById('btn-sidebar-mode-courses');
    if (btnSidebarCal) {
      btnSidebarCal.addEventListener('click', (e) => {
        e.preventDefault();
        setPopupSidebarMode('calendar');
      });
    }
    if (btnSidebarCrs) {
      btnSidebarCrs.addEventListener('click', (e) => {
        e.preventDefault();
        setPopupSidebarMode('courses');
        const stream = document.getElementById('popup-cards-stream');
        if (stream) scrollSpineToToday(stream, true);
      });
    }

    renderCourseFilterMatrix();
    // Restore cached sidebar mode preference
    chrome.storage.local.get(['cachedPopupSidebarMode']).then(res => {
      if (res && res.cachedPopupSidebarMode) {
        setPopupSidebarMode(res.cachedPopupSidebarMode);
      } else {
        setPopupSidebarMode('calendar');
      }
    }).catch(() => {
      setPopupSidebarMode('calendar');
    });
    // ── Accordion Toggle: Date Card click → expand calendar ──
    const trigger = document.getElementById('popup-date-card-trigger');
    const btnRailCal = document.getElementById('btn-rail-calendar');
    if (trigger) {
      trigger.addEventListener('click', () => toggleSidebarCalendar(true));
    }
    if (btnRailCal) {
      btnRailCal.addEventListener('click', () => toggleSidebarCalendar(!isCalendarExpanded));
    }

    // ── Collapse Buttons ──
    ['btn-header-collapse-cal', 'btn-mini-cal-collapse-bottom'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', () => toggleSidebarCalendar(false));
    });

    // ── Rail View Mode Buttons ──
    const btnRailTimeline = document.getElementById('btn-rail-timeline');
    const btnRailList = document.getElementById('btn-rail-list');

    if (btnRailTimeline) {
      btnRailTimeline.addEventListener('click', () => {
        setGroupingMode('timeline');
        // Update rail active states
        [btnRailTimeline, btnRailCal, btnRailList].forEach(b => b && b.classList.remove('active'));
        btnRailTimeline.classList.add('active');
      });
    }
    if (btnRailList) {
      btnRailList.addEventListener('click', () => {
        setGroupingMode('bycourse');
        [btnRailTimeline, btnRailCal, btnRailList].forEach(b => b && b.classList.remove('active'));
        btnRailList.classList.add('active');
      });
    }

    // ── Rail Activity Filter Buttons (collapsed view) ──
    ['rail-btn-notice', 'rail-btn-tutorial', 'rail-btn-test', 'rail-btn-attendance'].forEach(id => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        const sub = btn.dataset.sub;
        switchActivitiesSubTab(sub);
        // Update rail + dock button active states
        document.querySelectorAll('.rail-activity-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.dock-filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const dockId = id.replace('rail-btn-', 'dock-btn-');
        const dockBtn = document.getElementById(dockId);
        if (dockBtn) dockBtn.classList.add('active');
      });
    });

    // ── Docked Filter Buttons (expanded view) ──
    ['dock-btn-notice', 'dock-btn-tutorial', 'dock-btn-test', 'dock-btn-attendance'].forEach(id => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        btn.classList.toggle('active');
        renderPopupMonograms();
        syncPopupActivityStreams();
      });
    });

    // ── Mini-Calendar Month Navigation ──
    const btnPrev = document.getElementById('btn-mini-cal-prev');
    const btnNext = document.getElementById('btn-mini-cal-next');
    if (btnPrev) btnPrev.addEventListener('click', () => { miniCalMonth--; if (miniCalMonth < 0) { miniCalMonth = 11; miniCalYear--; } renderMiniCalendar(); });
    if (btnNext) btnNext.addEventListener('click', () => { miniCalMonth++; if (miniCalMonth > 11) { miniCalMonth = 0; miniCalYear++; } renderMiniCalendar(); });

    // ── Today button ──
    const btnToday = document.getElementById('btn-mini-cal-today');
    const btnHeroToday = document.getElementById('cal-hero-today-badge');
    const handleJumpToToday = () => {
      const now = new Date();
      miniCalYear = now.getFullYear();
      miniCalMonth = now.getMonth();
      miniCalSelectedDateKey = `${miniCalYear}-${String(miniCalMonth + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      activeDateFilter = miniCalSelectedDateKey;
      activeDateFilterObj = now;
      updateDateHeroHeader(now);
      syncPopupActivityStreams();
    };
    if (btnToday) btnToday.addEventListener('click', handleJumpToToday);
    if (btnHeroToday) btnHeroToday.addEventListener('click', handleJumpToToday);

    // ── Dots / Count Segment Toggle ──
    const btnDots = document.getElementById('btn-seg-dots');
    const btnCount = document.getElementById('btn-seg-count');
    if (btnDots) {
      btnDots.addEventListener('click', () => {
        miniCalIndicatorMode = 'dots';
        btnDots.classList.add('active');
        if (btnCount) btnCount.classList.remove('active');
        const label = document.getElementById('mini-cal-mode-label');
        if (label) label.textContent = 'Option 1: Dot indicators';
        renderMiniCalendar();
      });
    }
    if (btnCount) {
      btnCount.addEventListener('click', () => {
        miniCalIndicatorMode = 'count';
        btnCount.classList.add('active');
        if (btnDots) btnDots.classList.remove('active');
        const label = document.getElementById('mini-cal-mode-label');
        if (label) label.textContent = 'Option 2: Count badges';
        renderMiniCalendar();
      });
    }

    // ── Show All (reset date filter) ──
    const btnReset = document.getElementById('btn-reset-date-filter');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        const now = new Date();
        activeDateFilter = formatDateKey(now);
        activeDateFilterObj = now;
        miniCalSelectedDateKey = activeDateFilter;
        syncPopupActivityStreams();
      });
    }

    // Init: render with today selected + sync initial active rail button
    const now = new Date();
    miniCalYear = now.getFullYear();
    miniCalMonth = now.getMonth();
    miniCalSelectedDateKey = `${miniCalYear}-${String(miniCalMonth + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    renderMiniCalendar();

    // Make all activity buttons active (lit up) by default per user requirement
    document.querySelectorAll('.dock-filter-btn').forEach(b => b.classList.add('active'));
    document.querySelectorAll('.rail-activity-btn').forEach(b => b.classList.add('active'));

    // ── JS-driven tooltip overlay (position:fixed, bypasses overflow clipping) ──
    const tooltipEl = document.getElementById('rail-tooltip-overlay');
    if (tooltipEl) {
      let tooltipTimer = null;
      document.querySelectorAll('.has-rail-tooltip').forEach(btn => {
        btn.addEventListener('mouseenter', () => {
          const text = btn.dataset.tooltip;
          if (!text) return;
          const rect = btn.getBoundingClientRect();
          tooltipEl.textContent = text;
          // Position to the right of the button
          tooltipEl.style.left = `${rect.right + 8}px`;
          tooltipEl.style.top = `${rect.top + rect.height / 2}px`;
          tooltipEl.style.transform = 'translateY(-50%) scale(0.92)';
          clearTimeout(tooltipTimer);
          tooltipTimer = requestAnimationFrame(() => {
            tooltipEl.classList.add('visible');
            tooltipEl.style.transform = 'translateY(-50%) scale(1)';
          });
        });
        btn.addEventListener('mouseleave', () => {
          clearTimeout(tooltipTimer);
          tooltipEl.classList.remove('visible');
          tooltipEl.style.transform = 'translateY(-50%) scale(0.92)';
        });
      });
    }
  }

  function toggleSidebarCalendar(expand) {
    isCalendarExpanded = expand;
    const collapsed = document.getElementById('rail-collapsed-view');
    const expanded = document.getElementById('rail-expanded-view');
    const sidebarEl = document.getElementById('popup-sticky-date-box');
    const container = document.getElementById('popup-split-container');

    // Width is permanently locked at 760px to prevent window resizing flash

    if (expand) {
      if (collapsed) collapsed.style.display = 'none';
      if (expanded) expanded.style.display = 'flex';
      if (sidebarEl) sidebarEl.classList.add('is-calendar-expanded');
      if (container) container.classList.add('is-calendar-expanded');
      renderMiniCalendar();
    } else {
      if (collapsed) collapsed.style.display = 'flex';
      if (expanded) expanded.style.display = 'none';
      if (sidebarEl) sidebarEl.classList.remove('is-calendar-expanded');
      if (container) container.classList.remove('is-calendar-expanded');
    }
  }

  function getMiniCalEvents() {
    // Build a map of dateKey -> {ann: n, tutorial: n, test: n, att: n} from real data
    const map = new Map();
    const addEvent = (key, type) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, { ann: 0, tutorial: 0, test: 0, att: 0 });
      map.get(key)[type]++;
    };

    const courses = getPopupCoursesList();
    const activeCourse = (selectedCourseFilterId || selectedCourseFilterCode) ? courses.find(c => 
      (selectedCourseFilterId && String(c.courseId) === String(selectedCourseFilterId)) ||
      (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode)
    ) : null;

    announcementsData.forEach(ann => {
      if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(ann)) return;
      if (activeCourse && !isActivityForCourse(ann, activeCourse)) return;
      if (ann.timestamp) {
        const d = (ann.timestamp instanceof Date) ? ann.timestamp : new Date(ann.timestamp);
        if (!isNaN(d.getTime())) addEvent(formatDateKey(d), 'ann');
      }
    });

    const todayKey = formatDateKey(new Date());
    assignmentsData.forEach(assign => {
      if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(assign)) return;
      if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(assign)) return;
      if (activeCourse && !isActivityForCourse(assign, activeCourse)) return;
      if (activeCourse && typeof isAssignmentMatchingOcc === 'function' && !isAssignmentMatchingOcc(assign, activeCourse.userOcc)) return;
      const rawD = (typeof resolveAssignmentDate === 'function') ? resolveAssignmentDate(assign, new Date()) : assign.dueDate;
      const d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
      const isTest = (typeof isTestActivity === 'function') ? isTestActivity(assign) : false;
      if (d && !isNaN(d.getTime())) {
        addEvent(formatDateKey(d), isTest ? 'test' : 'tutorial');
      } else if (!assign.isSubmitted && !assign.isOverdue) {
        // Open tasks / quizzes with no deadline appear on Today
        addEvent(todayKey, isTest ? 'test' : 'tutorial');
      }
    });

    const seenMiniCalAtt = new Set();
    attendancesData.forEach(att => {
      if (isAttendanceHidden && isAttendanceHidden(att)) return;
      if (activeCourse && !isActivityForCourse(att, activeCourse)) return;
      const cCode = att.courseCode || att.courseName || att.courseId || '';
      if (att.activeSession) {
        const sig = `${cCode}_${todayKey}_active`;
        if (!seenMiniCalAtt.has(sig)) {
          seenMiniCalAtt.add(sig);
          addEvent(todayKey, 'att');
        }
      }
      if (Array.isArray(att.sessions)) {
        att.sessions.forEach(sess => {
          if (sess.dateKey) {
            const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(sess.time || sess.dateStr || '') : '') || sess.time || sess.dateStr || '';
            const sig = `${cCode}_${sess.dateKey}_${tStr}`;
            if (!seenMiniCalAtt.has(sig)) {
              seenMiniCalAtt.add(sig);
              addEvent(sess.dateKey, 'att');
            }
          }
        });
      }
    });

    return map;
  }

  function renderMiniCalendar() {
    const grid = document.getElementById('mini-cal-days-grid');
    const monthTitle = document.getElementById('mini-cal-month-title');
    const weekBadge = document.getElementById('mini-cal-week-badge');
    if (!grid) return;

    const MONTH_NAMES_FULL_EN = [
      'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
      'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
    ];
    const MONTH_NAMES_FULL_BM = [
      'JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN',
      'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'
    ];
    const MONTH_NAMES_FULL_ZH = [
      '一月', '二月', '三月', '四月', '五月', '六月',
      '七月', '八月', '九月', '十月', '十一月', '十二月'
    ];
    const MONTH_NAMES_FULL = (currentLang === 'zh') ? MONTH_NAMES_FULL_ZH : ((currentLang === 'bm') ? MONTH_NAMES_FULL_BM : MONTH_NAMES_FULL_EN);
    const firstOfMonth = new Date(miniCalYear, miniCalMonth, 1);
    const lastOfMonth = new Date(miniCalYear, miniCalMonth + 1, 0);

    // Inside UM's calendar: span of the real teaching weeks in this month (none in a break-only month).
    // Outside it: the old month-based guess.
    let weekSpan = null;
    if (typeof UmAcademicCalendar !== 'undefined') {
      let anyInTable = false;
      let minW = null;
      let maxW = null;
      for (let dayOfMonth = 1; dayOfMonth <= lastOfMonth.getDate(); dayOfMonth++) {
        const calDay = UmAcademicCalendar.on(new Date(miniCalYear, miniCalMonth, dayOfMonth));
        if (!calDay) continue;
        anyInTable = true;
        if (calDay.week !== null) {
          if (minW === null || calDay.week < minW) minW = calDay.week;
          if (maxW === null || calDay.week > maxW) maxW = calDay.week;
        }
      }
      if (anyInTable) {
        const padW = n => `W${String(n).padStart(2, '0')}`;
        weekSpan = minW === null ? '' : (minW === maxW ? padW(minW) : `${padW(minW)}–${padW(maxW)}`);
      }
    }
    if (weekSpan === null) {
      const startUm = popupGetUmAcademicInfo(firstOfMonth);
      const endUm = popupGetUmAcademicInfo(lastOfMonth);
      const startW = parseInt(startUm.weekNum, 10) || 1;
      const endW = parseInt(endUm.weekNum, 10) || startW;
      weekSpan = startW === endW ? `W${String(startW).padStart(2, '0')}` : `W${String(startW).padStart(2, '0')}–W${String(endW).padStart(2, '0')}`;
    }
    const weekSpanPart = weekSpan ? ` · ${weekSpan}` : '';

    if (monthTitle) {
      monthTitle.textContent = (currentLang === 'zh')
        ? `${miniCalYear}年 ${MONTH_NAMES_FULL[miniCalMonth]}${weekSpanPart}`
        : `${MONTH_NAMES_FULL[miniCalMonth]} ${miniCalYear}${weekSpanPart}`;
    }
    if (weekBadge) {
      weekBadge.textContent = '';
      weekBadge.style.display = 'none';
    }

    // Keep hero header updated
    let heroDate = activeDateFilterObj;
    if (!heroDate && miniCalSelectedDateKey) {
      const parts = miniCalSelectedDateKey.split('-').map(Number);
      if (parts.length >= 3 && !isNaN(parts[0])) {
        heroDate = new Date(parts[0], parts[1] - 1, parts[2]);
      }
    }
    updateDateHeroHeader(heroDate || new Date());

    // Gather real event data
    const eventsMap = getMiniCalEvents();

    // Build calendar grid
    const firstDay = firstOfMonth.getDay(); // 0=Sun..6=Sat
    // Shift so Monday is first: Mon=0, Tue=1, ... Sun=6
    const startOffset = (firstDay + 6) % 7;
    const daysInMonth = new Date(miniCalYear, miniCalMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(miniCalYear, miniCalMonth, 0).getDate();

    let html = '';
    let cellIndex = 0;
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      if (i < startOffset) {
        // Previous month days
        const day = daysInPrevMonth - startOffset + i + 1;
        const prevMonth = miniCalMonth === 0 ? 11 : miniCalMonth - 1;
        const prevYear = miniCalMonth === 0 ? miniCalYear - 1 : miniCalYear;
        const key = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        html += renderMiniCalCell(day, key, true, eventsMap);
      } else if (i < startOffset + daysInMonth) {
        // Current month days
        const day = i - startOffset + 1;
        const key = `${miniCalYear}-${String(miniCalMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        html += renderMiniCalCell(day, key, false, eventsMap);
      } else {
        // Next month days
        const day = i - startOffset - daysInMonth + 1;
        const nextMonth = miniCalMonth === 11 ? 0 : miniCalMonth + 1;
        const nextYear = miniCalMonth === 11 ? miniCalYear + 1 : miniCalYear;
        const key = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        html += renderMiniCalCell(day, key, true, eventsMap);
      }
    }

    grid.innerHTML = html;

    // Attach click handlers
    grid.querySelectorAll('.mini-cal-day-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const key = cell.dataset.dateKey;
        if (!key) return;
        miniCalSelectedDateKey = key;
        activeDateFilter = key;
        const parts = key.split('-').map(Number);
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        activeDateFilterObj = d;
        updateDateHeroHeader(d);
        syncPopupActivityStreams();
      });
    });

    // Update summary chip
    updateMiniCalSummaryChip();
    syncRailCounts();
  }

  function renderMiniCalCell(day, dateKey, isAdjacent, eventsMap) {
    const today = formatDateKey(new Date());
    const isToday = dateKey === today;
    const isSelected = dateKey === miniCalSelectedDateKey;
    const events = eventsMap.get(dateKey) || { ann: 0, tutorial: 0, test: 0, att: 0 };
    const hasEvents = events.ann > 0 || events.tutorial > 0 || (events.test > 0) || events.att > 0;
    const totalCount = events.ann + events.tutorial + (events.test || 0) + events.att;

    let cellClass = 'mini-cal-day-cell';
    if (isAdjacent) cellClass += ' adjacent-month';
    if (isToday) cellClass += ' is-today';
    if (isSelected) cellClass += ' selected-day';

    const seasonal = (typeof SeasonalSkins !== 'undefined' && typeof SeasonalSkins.resolveCellForDate === 'function')
      ? SeasonalSkins.resolveCellForDate(dateKey)
      : null;
    if (seasonal) cellClass += ' has-seasonal';
    const seasonalAttrs = seasonal
      ? ` data-seasonal-cell="${seasonal.id}" data-seasonal-group="${seasonal.source}" data-seasonal-span="${seasonal.span}"`
      : '';
    const seasonalArtHtml = (seasonal && (seasonal.source === 'holiday' || seasonal.isStart || seasonal.isMonday))
      ? SeasonalSkins.renderCellMotifHtml(seasonal, 'mini')
      : '';

    let indicatorHtml = '';
    if (hasEvents) {
      if (miniCalIndicatorMode === 'dots') {
        let dots = '';
        if (events.ann > 0) dots += `<span class="cell-dot dot-notice"></span>`;
        if (events.tutorial > 0) dots += `<span class="cell-dot dot-tutorial"></span>`;
        if (events.test > 0) dots += `<span class="cell-dot dot-test"></span>`;
        if (events.att > 0) dots += `<span class="cell-dot dot-attendance"></span>`;
        indicatorHtml = `<div class="cell-dots-wrap">${dots}</div>`;
      } else {
        indicatorHtml = `<div class="cell-dots-wrap"><span class="cell-count-badge">${totalCount}</span></div>`;
      }
    }

    const titleText = seasonal
      ? `${dateKey} · ${seasonal.label} (${totalCount} activities)`
      : `${dateKey}: ${totalCount} activities`;
    return `<div class="${cellClass}" data-date-key="${dateKey}"${seasonalAttrs} title="${titleText.replace(/"/g, '&quot;')}">${seasonalArtHtml}<span class="mini-cal-day-num">${day}</span>${indicatorHtml}</div>`;
  }

  function updateMiniCalSummaryChip() {
    const chip = document.getElementById('mini-cal-chip-text');
    const chipStatus = document.getElementById('mini-cal-chip-status');
    if (!chip) return;

    if (!miniCalSelectedDateKey) {
      chip.textContent = 'Select a date to filter';
      if (chipStatus) { chipStatus.textContent = 'Showing All'; chipStatus.style.color = '#A1A1AA'; }
      return;
    }

    const eventsMap = getMiniCalEvents();
    const events = eventsMap.get(miniCalSelectedDateKey) || { ann: 0, tutorial: 0, test: 0, att: 0 };
    const total = events.ann + events.tutorial + (events.test || 0) + events.att;
    const parts = miniCalSelectedDateKey.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const monthNames = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    chip.textContent = `${String(d.getDate()).padStart(2, '0')} ${monthNames[d.getMonth()]}: ${total} item${total !== 1 ? 's' : ''} active`;
    if (chipStatus) {
      chipStatus.textContent = activeDateFilter ? 'Filtered' : 'Showing All';
      chipStatus.style.color = activeDateFilter ? '#10B981' : '#A1A1AA';
    }
  }

  // activeDateFilterObj declared at top

  function applyMiniCalDateFilter(dateKey, dateObj) {
    activeDateFilter = dateKey || null;
    activeDateFilterObj = dateObj || null;

    if (!dateObj && dateKey) {
      const parts = dateKey.split('-').map(Number);
      dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
      activeDateFilterObj = dateObj;
    }

    const filteredList = document.getElementById('date-filtered-activities-list');
    if (!filteredList) return;

    if (activeDateFilter && dateObj) {
      updateDateHeroHeader(dateObj);

      // Identify if a specific course filter is active in the matrix
      const courses = getPopupCoursesList();
      const activeCourse = (selectedCourseFilterId || selectedCourseFilterCode) ? courses.find(c => 
        (selectedCourseFilterId && String(c.courseId) === String(selectedCourseFilterId)) ||
        (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode)
      ) : null;

      // Activity type toggles (Notices, Tutorials, Tests, Attendance)
      const showNotice = isActivityActive('notice');
      const showTasks = isActivityActive('tutorial');
      const showTests = isActivityActive('test');
      const showAtt = isActivityActive('attendance');

      // 1. Notices for this date
      let allAnns = showNotice ? announcementsData.filter(a => {
        if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a)) return false;
        const d = a.timestamp instanceof Date ? a.timestamp : new Date(a.timestamp || 0);
        return !isNaN(d.getTime()) && formatDateKey(d) === dateKey;
      }) : [];

      const isTargetToday = (dateKey === formatDateKey(new Date()));
      // 2. Assignments & Tests due on this date (Strictly match dateKey, or open assessments on Today)
      let allAssigns = (typeof assignmentsData !== 'undefined') ? assignmentsData.filter(a => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return false;
        if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(a)) return false;
        const isTest = isTestActivity(a);
        if (isTest && !showTests) return false;
        if (!isTest && !showTasks) return false;
        const rawD = (typeof resolveAssignmentDate === 'function') ? resolveAssignmentDate(a, new Date()) : a.dueDate;
        const d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
        const isValidDate = d && !isNaN(d.getTime());
        if (isValidDate) {
          return formatDateKey(d) === dateKey;
        } else if (isTargetToday && !a.isSubmitted && !a.isOverdue) {
          // Open assessments without deadline (quizzes/assignments) appear on Today so students can access them
          return true;
        }
        return false;
      }) : [];

      // 3. Attendance sessions on this date (deduplicated by course and time window)
      const matchingAttSessions = [];
      const seenAttFilterSigs = new Set();

      let candidateAtts = showAtt ? attendancesData.filter(att => {
        if (typeof isAttendanceHidden === 'function' && isAttendanceHidden(att)) return false;
        if (activeCourse && !isActivityForCourse(att, activeCourse)) return false;
        return true;
      }) : [];

      candidateAtts.forEach(att => {
        const cCode = att.courseCode || att.courseName || att.courseId || '';
        const matchingSessions = Array.isArray(att.sessions)
          ? att.sessions.filter(s => s.dateKey === dateKey)
          : [];

        if (matchingSessions.length > 0) {
          matchingSessions.forEach(sess => {
            const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(sess.time || sess.dateStr || '') : '') || sess.time || sess.dateStr || '';
            const sig = `${cCode}_${dateKey}_${tStr}`;
            if (!seenAttFilterSigs.has(sig)) {
              seenAttFilterSigs.add(sig);
              matchingAttSessions.push({ att, sess });
            } else if (sess.isPresent || sess.statusType === 'present' || sess.statusType === 'active') {
              const idx = matchingAttSessions.findIndex(item => {
                const itemCode = item.att.courseCode || item.att.courseName || item.att.courseId || '';
                const itemTime = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(item.sess.time || item.sess.dateStr || '') : '') || item.sess.time || item.sess.dateStr || '';
                return itemCode === cCode && itemTime === tStr;
              });
              if (idx !== -1) matchingAttSessions[idx] = { att, sess };
            }
          });
        } else if (att.activeSession && (dateKey === formatDateKey(new Date()))) {
          const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(att.activeSession.time || '') : '') || 'active';
          const sig = `${cCode}_${dateKey}_${tStr}`;
          if (!seenAttFilterSigs.has(sig)) {
            seenAttFilterSigs.add(sig);
            matchingAttSessions.push({ att, sess: att.activeSession });
          }
        }
      });

      // Scoped subject filtering for this specific day!
      if (activeCourse) {
        allAnns = allAnns.filter(a => isActivityForCourse(a, activeCourse));
        allAssigns = allAssigns.filter(a => {
          if (!isActivityForCourse(a, activeCourse)) return false;
          return (typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(a, activeCourse.userOcc) : true;
        });
      }

      const total = allAnns.length + allAssigns.length + matchingAttSessions.length;

      filteredList.style.display = 'flex';
      filteredList.style.flexDirection = 'column';
      filteredList.style.gap = '8px';

      const scopeBadgeText = activeCourse 
        ? `${popupGenerateCourseAcronym(activeCourse.courseName, activeCourse.courseCode)}`
        : 'ALL COURSES';

      const scopePillHtml = activeCourse
        ? `<span class="day-scope-pill is-clickable" id="btn-clear-day-scope" title="Filtering by ${popupEscapeHtml(activeCourse.courseName || activeCourse.courseCode)}. Click to show All Courses.">${popupEscapeHtml(scopeBadgeText)} <span class="scope-clear-x">✕</span></span>`
        : `<span class="day-scope-pill">${popupEscapeHtml(scopeBadgeText)}</span>`;

      const courseNameHtml = activeCourse
        ? `<span class="day-scope-course-name" title="${popupEscapeHtml(activeCourse.courseName || '')}">${popupEscapeHtml(activeCourse.courseName || activeCourse.courseCode)}</span>`
        : '';

      const renderMetaBarHtml = (count) => {
        // User requirement: Remove the "ALL COURSES 5 ITEMS" header
        if (!activeCourse) return '';
        return `
          <div class="day-agenda-meta-bar">
            <div class="day-agenda-filters-left">
              ${scopePillHtml}
              ${courseNameHtml}
            </div>
            <span class="day-agenda-count-badge">${count} ${count === 1 ? 'ITEM' : 'ITEMS'}</span>
          </div>
        `;
      };

      if (total === 0) {
        const activeCourseName = activeCourse ? (activeCourse.courseName || activeCourse.courseCode) : '';
        const emptyMsg = activeCourse 
          ? `📅 No ${popupEscapeHtml(activeCourseName)} activities on this date`
          : '📅 No activities scheduled on this date';
        const subMsg = activeCourse
          ? `<p class="popup-empty-sub">Try another date or <button type="button" id="btn-date-show-all-courses" class="popup-empty-reset-btn">Show All Courses on this Date</button></p>`
          : `<p class="popup-empty-sub">Select another date on the calendar above.</p>`;

        filteredList.innerHTML = `
          ${renderMetaBarHtml(0)}
          <div class="popup-empty-card">
            <p class="popup-empty-title">${emptyMsg}</p>
            ${subMsg}
          </div>
        `;

        const btnResetToAll = document.getElementById('btn-date-show-all-courses');
        if (btnResetToAll) {
          btnResetToAll.addEventListener('click', (e) => {
            e.preventDefault();
            selectedCourseFilterId = null;
            selectedCourseFilterCode = null;
            renderCourseFilterMatrix();
            if (popupSidebarMode === 'calendar') renderMiniCalendar();
            applyMiniCalDateFilter(dateKey, dateObj);
          });
        }
        const btnClearScope = filteredList.querySelector('#btn-clear-day-scope');
        if (btnClearScope) {
          btnClearScope.addEventListener('click', (e) => {
            e.preventDefault();
            selectedCourseFilterId = null;
            selectedCourseFilterCode = null;
            renderCourseFilterMatrix();
            if (popupSidebarMode === 'calendar') renderMiniCalendar();
            applyMiniCalDateFilter(dateKey, dateObj);
          });
        }
      } else {
        let html = renderMetaBarHtml(total);

        if (allAnns.length) html += allAnns.map(a => typeof renderAnnouncementCardHtml === 'function' ? renderAnnouncementCardHtml(a) : '').join('');
        if (allAssigns.length) html += allAssigns.map(a => typeof renderAssignmentCardHtml === 'function' ? renderAssignmentCardHtml(a) : '').join('');
        if (matchingAttSessions.length) {
          // Sort attendance sessions chronologically by start time from earliest
          matchingAttSessions.sort((a, b) => {
            const timeA = getAttendanceSessionStartMinutes(a.att, a.sess, dateKey);
            const timeB = getAttendanceSessionStartMinutes(b.att, b.sess, dateKey);
            if (timeA !== timeB) return timeA - timeB;
            return (a.att.courseCode || '').localeCompare(b.att.courseCode || '');
          });

          matchingAttSessions.forEach(({ att, sess }) => {
            if (typeof renderAttendanceCardHtml === 'function') {
              html += renderAttendanceCardHtml(att, {
                session: sess,
                dateKey: dateKey,
                date: sess.date || dateObj,
                timeStr: sess.time || sess.dateStr || '',
                isLive: Boolean(att.activeSession && (dateKey === formatDateKey(new Date()))),
                isVerified: Boolean(sess.isPresent || sess.statusType === 'present' || sess.statusType === 'submitted'),
                cid: att.courseId
              });
            }
          });
        }

        filteredList.innerHTML = html;
        if (typeof attachCardHandlers === 'function') attachCardHandlers(filteredList);
        attachAttendanceActions(filteredList);

        const btnClearScope = filteredList.querySelector('#btn-clear-day-scope');
        if (btnClearScope) {
          btnClearScope.addEventListener('click', (e) => {
            e.preventDefault();
            selectedCourseFilterId = null;
            selectedCourseFilterCode = null;
            renderCourseFilterMatrix();
            if (popupSidebarMode === 'calendar') renderMiniCalendar();
            applyMiniCalDateFilter(dateKey, dateObj);
          });
        }

        filteredList.querySelectorAll('[data-open-url]').forEach(btn => {
          btn.addEventListener('click', () => {
            const url = btn.dataset.openUrl;
            if (url) chrome.tabs.create({ url });
          });
        });
      }

      // Hide standard sub-lists so only the date-filtered view is visible
      if (announcementsListEl) announcementsListEl.style.display = 'none';
      if (assignmentsListEl) assignmentsListEl.style.display = 'none';
      if (attendanceListEl) attendanceListEl.style.display = 'none';
    } else {
      const now = new Date();
      applyMiniCalDateFilter(formatDateKey(now), now);
    }

    updateMiniCalSummaryChip();
  }

  function syncRailCounts() {
    const courses = getPopupCoursesList();
    const activeCourse = (selectedCourseFilterId || selectedCourseFilterCode) ? courses.find(c => 
      (selectedCourseFilterId && String(c.courseId) === String(selectedCourseFilterId)) ||
      (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode)
    ) : null;

    let annCount = 0;
    let assignCount = 0;
    let testCount = 0;
    let attCount = 0;

    if (popupSidebarMode === 'courses' && activeCourse) {
      annCount = (typeof announcementsData !== 'undefined') ? announcementsData.filter(a => isActivityForCourse(a, activeCourse) && !(typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a))).length : 0;
      const cAssigns = (typeof assignmentsData !== 'undefined') ? assignmentsData.filter(a => {
        if (!isActivityForCourse(a, activeCourse)) return false;
        return (typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(a, activeCourse.userOcc) : true;
      }) : [];
      assignCount = cAssigns.filter(a => !isTestActivity(a)).length;
      testCount = cAssigns.filter(a => isTestActivity(a)).length;
      attCount = (typeof attendancesData !== 'undefined') ? attendancesData.filter(a => {
        if (typeof isAttendanceHidden === 'function' && isAttendanceHidden(a)) return false;
        return isActivityForCourse(a, activeCourse);
      }).length : 0;
    } else if (popupSidebarMode === 'calendar') {
      // Calendar mode: count activities on the selected date (filtered by activeCourse if selected)
      const targetDateKey = activeDateFilter || miniCalSelectedDateKey || formatDateKey(new Date());
      const isTargetToday = (targetDateKey === formatDateKey(new Date()));
      let dAnns = (typeof announcementsData !== 'undefined') ? announcementsData.filter(a => {
        if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a)) return false;
        const d = a.timestamp instanceof Date ? a.timestamp : new Date(a.timestamp || 0);
        return !isNaN(d.getTime()) && formatDateKey(d) === targetDateKey;
      }) : [];
      let dAssigns = (typeof assignmentsData !== 'undefined') ? assignmentsData.filter(a => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return false;
        if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(a)) return false;
        const rawD = (typeof resolveAssignmentDate === 'function') ? resolveAssignmentDate(a, new Date()) : a.dueDate;
        const d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
        const isValidDate = d && !isNaN(d.getTime());
        if (isValidDate) {
          return formatDateKey(d) === targetDateKey;
        } else if (isTargetToday && !a.isSubmitted && !a.isOverdue) {
          return true;
        }
        return false;
      }) : [];
      const seenRailAttSigs = new Set();
      if (typeof attendancesData !== 'undefined') {
        attendancesData.forEach(att => {
          if (typeof isAttendanceHidden === 'function' && isAttendanceHidden(att)) return false;
          if (activeCourse && !isActivityForCourse(att, activeCourse)) return false;
          const cCode = att.courseCode || att.courseName || att.courseId || '';
          if (att.activeSession && formatDateKey(new Date()) === targetDateKey) {
            seenRailAttSigs.add(`${cCode}_${targetDateKey}_active`);
          }
          if (Array.isArray(att.sessions)) {
            att.sessions.forEach(s => {
              if (s.dateKey === targetDateKey) {
                const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(s.time || s.dateStr || '') : '') || s.time || s.dateStr || '';
                seenRailAttSigs.add(`${cCode}_${targetDateKey}_${tStr}`);
              }
            });
          }
        });
      }

      if (activeCourse) {
        dAnns = dAnns.filter(a => isActivityForCourse(a, activeCourse));
        dAssigns = dAssigns.filter(a => isActivityForCourse(a, activeCourse) && ((typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(a, activeCourse.userOcc) : true));
      }

      annCount = dAnns.length;
      assignCount = dAssigns.filter(a => !isTestActivity(a)).length;
      testCount = dAssigns.filter(a => isTestActivity(a)).length;
      attCount = seenRailAttSigs.size;
    } else {
      annCount = (typeof announcementsData !== 'undefined') ? announcementsData.filter(a => !(typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a))).length : 0;
      const allActive = (typeof assignmentsData !== 'undefined') ? assignmentsData.filter(a => !isAssignmentHidden(a)) : [];
      assignCount = allActive.filter(a => !isTestActivity(a)).length;
      testCount = allActive.filter(a => isTestActivity(a)).length;
      attCount = (typeof attendancesData !== 'undefined') ? attendancesData.filter(a => a.activeSession).length || attendancesData.length : 0;
    }

    ['rail-count-ann', 'dock-count-ann'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = annCount; });
    ['rail-count-assign', 'dock-count-assign'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = assignCount; });
    ['rail-count-test', 'dock-count-test'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = testCount; });
    ['rail-count-att', 'dock-count-att'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = attCount; });

    // Update tooltips
    const dnBtn = document.getElementById('dock-btn-notice');
    const dtBtn = document.getElementById('dock-btn-tutorial');
    const dtestBtn = document.getElementById('dock-btn-test');
    const daBtn = document.getElementById('dock-btn-attendance');
    if (dnBtn) dnBtn.dataset.tooltip = '[ Notices (' + annCount + ') ]';
    if (dtBtn) dtBtn.dataset.tooltip = '[ Tutorials (' + assignCount + ') ]';
    if (dtestBtn) dtestBtn.dataset.tooltip = '[ Tests (' + testCount + ') ]';
    if (daBtn) daBtn.dataset.tooltip = '[ Attendance (' + attCount + ') ]';

    // Re-render mini-calendar if expanded to pick up new events
    if (isCalendarExpanded && popupSidebarMode === 'calendar') renderMiniCalendar();
  }
