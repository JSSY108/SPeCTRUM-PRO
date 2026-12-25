// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Universal Helper: Robust Time Range and Single Time Parser
  // Handles all Malaysian and international university time formats:
  // e.g. "8.00AM - 10.00AM", "8:00 AM - 10:00 AM", "10:00 - 12:00", "2PM - 4PM", "14:00 - 16:00", "9:00 AM"
  function popupParseTimeRangeRobust(str) {
    if (!str) return null;
    const s = String(str).trim();

    // 1. AM/PM Range: e.g. "8:00AM - 10:00AM", "8.00AM - 10.00AM", "8.00 AM - 10.00 AM", "2PM - 4PM", "2:00 PM - 4:00 PM"
    const ampmRange = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?\s*(?:[-–—~]|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)/i);
    if (ampmRange) {
      let sh = parseInt(ampmRange[1], 10);
      let sm = parseInt(ampmRange[2] || '0', 10);
      let sAmpm = (ampmRange[3] || '').toUpperCase();
      let eh = parseInt(ampmRange[4], 10);
      let em = parseInt(ampmRange[5] || '0', 10);
      let eAmpm = (ampmRange[6] || '').toUpperCase();

      if (!sAmpm && eAmpm) {
        sAmpm = (sh <= eh) ? eAmpm : (eAmpm === 'PM' ? 'AM' : 'PM');
      }

      if (sAmpm === 'PM' && sh < 12) sh += 12;
      if (sAmpm === 'AM' && sh === 12) sh = 0;
      if (eAmpm === 'PM' && eh < 12) eh += 12;
      if (eAmpm === 'AM' && eh === 12) eh = 0;

      const pad = n => String(n).padStart(2, '0');
      return {
        formatted: `${pad(sh)}:${pad(sm)} — ${pad(eh)}:${pad(em)}`,
        startHour: sh,
        startMin: sm,
        endHour: eh,
        endMin: em
      };
    }

    // 2. 24-hour range: e.g. "14:00 - 16:00", "14.00 - 16.00", "08:30 - 10:30", "08.30 - 10.30"
    const range24 = s.match(/(\d{1,2})[:.](\d{2})\s*(?:[-–—~]|to)\s*(\d{1,2})[:.](\d{2})/);
    if (range24) {
      let sh = parseInt(range24[1], 10);
      let sm = parseInt(range24[2], 10);
      let eh = parseInt(range24[3], 10);
      let em = parseInt(range24[4], 10);

      const pad = n => String(n).padStart(2, '0');
      return {
        formatted: `${pad(sh)}:${pad(sm)} — ${pad(eh)}:${pad(em)}`,
        startHour: sh,
        startMin: sm,
        endHour: eh,
        endMin: em
      };
    }

    // 3. Single time: "8:00 AM", "8.00 AM", "2:00 PM", "2 PM", "14:00", "08:30"
    const singleMatch = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)/i) ||
                        s.match(/\b(\d{1,2})[:.](\d{2})\b/);
    if (singleMatch) {
      let sh = parseInt(singleMatch[1], 10);
      let sm = parseInt(singleMatch[2] || '0', 10);
      let ampm = (singleMatch[3] || '').toUpperCase();

      if (ampm === 'PM' && sh < 12) sh += 12;
      if (ampm === 'AM' && sh === 12) sh = 0;

      let eh = (sh + 2) % 24;
      let em = sm;

      const pad = n => String(n).padStart(2, '0');
      return {
        formatted: `${pad(sh)}:${pad(sm)} — ${pad(eh)}:${pad(em)}`,
        startHour: sh,
        startMin: sm,
        endHour: eh,
        endMin: em
      };
    }

    return null;
  }

  // Helper to dynamically calculate fallback semester attendance stats from session records
  function computeFallbackStatsFromSessions(sessions) {
    if (!Array.isArray(sessions) || sessions.length === 0) return null;

    const now = new Date();
    const pastSessions = sessions.filter(s => {
      if (s.isFuture) return false;
      let d = s.date instanceof Date ? s.date : (s.date ? new Date(s.date) : null);
      if (!d || isNaN(d.getTime())) {
        if (s.dateKey) d = new Date(s.dateKey + 'T23:59:59');
        else if (s.dateStr) d = (typeof parseMoodleDate === 'function') ? parseMoodleDate(s.dateStr, '', now) : new Date(s.dateStr);
      }
      return d && !isNaN(d.getTime()) && d.getTime() <= now.getTime();
    });
    const attendedSessions = pastSessions.filter(s => s.isPresent || /present|hadir|✔/i.test(s.status || s.statusLabel || '') || (s.points && /^[12]\s*\/\s*2/.test(s.points)));

    const takenCount = pastSessions.length;
    const totalCount = sessions.length;
    const attendedCount = attendedSessions.length;

    const takenPts = attendedCount * 2;
    const takenMaxPts = takenCount * 2;
    const allPts = attendedCount * 2;
    const allMaxPts = totalCount * 2;

    const pctOverTaken = takenMaxPts > 0 ? (Math.round((takenPts / takenMaxPts) * 1000) / 10).toFixed(1) + '%' : '100.0%';
    const pctOverAll = allMaxPts > 0 ? (Math.round((allPts / allMaxPts) * 1000) / 10).toFixed(1) + '%' : '0.0%';

    const missedCount = takenCount - attendedCount;
    const maxPossiblePts = Math.max(0, allMaxPts - (missedCount * 2));
    const maxPct = allMaxPts > 0 ? (Math.round((maxPossiblePts / allMaxPts) * 1000) / 10).toFixed(1) + '%' : '100.0%';

    return {
      takenSessions: takenCount,
      passedSessions: takenCount,
      attendedSessions: attendedCount,
      pointsOverTaken: `${takenPts} / ${takenMaxPts}`,
      percentageOverTaken: pctOverTaken,
      percentageOverTakenVal: parseFloat(pctOverTaken),
      totalSessions: totalCount,
      pointsOverAll: `${allPts} / ${allMaxPts}`,
      percentageOverAll: pctOverAll,
      percentageOverAllVal: parseFloat(pctOverAll),
      maxPoints: `${maxPossiblePts} / ${allMaxPts}`,
      maxPercentage: maxPct,
      maxPercentageVal: parseFloat(maxPct)
    };
  }

  // Resolve attendance standing tone (good, warn, danger) aligned with UM's 80% rule
  function resolveAttendanceTone(attended, passed, total) {
    if (!passed || passed <= 0) return 'tone-good';
    const rate = (attended / passed) * 100;

    // Check if mathematically barred from reaching UM's 80% exam requirement
    if (total && total >= passed) {
      const remaining = total - passed;
      const maxPossibleRate = ((attended + remaining) / total) * 100;
      if (maxPossibleRate < 80) {
        return 'tone-danger'; // Critical: Cannot reach 80% final requirement even with 100% future attendance
      }
    }

    if (rate >= 80) {
      return 'tone-good'; // Good Standing: Meeting 80% rule
    } else if (rate >= 50) {
      return 'tone-warn'; // Caution: Below 80%, but still recoverable
    } else if (total && total >= passed && ((attended + (total - passed)) / total) * 100 >= 80) {
      return 'tone-warn'; // Early semester: below 50% rate so far, but still easily recoverable (>80% max possible)
    } else {
      return 'tone-danger'; // Critical: Below 50%
    }
  }

  // Helper to resolve official SPeCTRUM view=5 (all sessions) attendance URL
  function resolveAttendanceView5Url(att, sessionData = {}) {
    if (!att && !sessionData) return 'https://spectrum.um.edu.my';

    const candidateUrls = [
      sessionData.attPageUrl,
      sessionData.attUrl,
      sessionData.takeUrl,
      att?.attUrl,
      att?.activeSession?.takeUrl
    ];

    for (const raw of candidateUrls) {
      const page = typeof raw === 'string' && raw ? spectrumAttendanceUrl(raw, SPECTRUM_ATT_PAGES) : '';
      if (page) {
        try {
          const u = new URL(page);
          if (u.pathname.includes('/mod/attendance/view.php')) {
            u.searchParams.set('view', '5');
            return u.toString();
          }
          if (u.pathname.includes('/mod/attendance/take.php')) {
            const id = u.searchParams.get('id');
            if (id) {
              return `https://spectrum.um.edu.my/mod/attendance/view.php?id=${id}&view=5`;
            }
          }
        } catch (e) {}
      }
    }

    // Direct cmid property
    const cmid = att?.cmid || sessionData?.cmid;
    if (cmid && /^\d+$/.test(String(cmid))) {
      return `https://spectrum.um.edu.my/mod/attendance/view.php?id=${cmid}&view=5`;
    }

    // Extract numeric module id from att.id (e.g., att_1234_1130610_lec or 1130610)
    const rawId = String(att?.id || sessionData?.cardId || sessionData?.rawAttId || '');
    const idMatch = rawId.match(/_(\d{5,8})(?:_[a-z]+)?$/) || rawId.match(/^(\d{5,8})$/);
    if (idMatch && idMatch[1]) {
      return `https://spectrum.um.edu.my/mod/attendance/view.php?id=${idMatch[1]}&view=5`;
    }

    const cid = att?.courseId || sessionData?.cid;
    if (cid) {
      return `https://spectrum.um.edu.my/course/view.php?id=${cid}`;
    }
    return 'https://spectrum.um.edu.my';
  }

  // ── Unified Horizontal Compact Attendance Card View Model (~4:1 Ratio) ──
  function popupComputeAttendanceCardViewModel(att, sessionData = {}) {
    const now = new Date();
    const todayKey = formatDateKey(now);

    // 1. Resolve matching session for this card
    let session = sessionData.session || null;
    if (!session) {
      if (sessionData.dateKey) {
        session = Array.isArray(att.sessions) ? att.sessions.find(s => s.dateKey === sessionData.dateKey) : null;
      } else if (typeof activeDateFilter !== 'undefined' && activeDateFilter) {
        session = Array.isArray(att.sessions) ? att.sessions.find(s => s.dateKey === activeDateFilter) : null;
      }
    }
    if (!session) {
      session = att.activeSession || 
        (Array.isArray(att.sessions) ? att.sessions.find(s => s.isToday || s.dateKey === todayKey) : null) || 
        att.nextSession || 
        (Array.isArray(att.sessions) && att.sessions.length > 0 ? att.sessions[0] : null);
    }

    // Resolve target date and dateKey accurately for this specific session
    let targetDate = null;
    if (sessionData.date) {
      targetDate = (sessionData.date instanceof Date) ? sessionData.date : new Date(sessionData.date);
    } else if (session?.date) {
      targetDate = (session.date instanceof Date) ? session.date : new Date(session.date);
    } else if (sessionData.dateKey) {
      targetDate = new Date(sessionData.dateKey + 'T12:00:00');
    } else if (session?.dateKey) {
      targetDate = new Date(session.dateKey + 'T12:00:00');
    } else if (typeof activeDateFilter !== 'undefined' && activeDateFilter) {
      targetDate = new Date(activeDateFilter + 'T12:00:00');
    }
    if (!targetDate || isNaN(targetDate.getTime())) {
      const candidateStr = session?.dateStr || session?.time || sessionData?.timeStr || session?.desc || '';
      if (candidateStr) {
        const p = (typeof parseMoodleDate === 'function') ? parseMoodleDate(candidateStr) : new Date(candidateStr);
        if (p && !isNaN(p.getTime())) targetDate = p;
      }
    }
    if (!targetDate || isNaN(targetDate.getTime())) {
      targetDate = new Date();
    }

    const effectiveDateKey = sessionData.dateKey || session?.dateKey || formatDateKey(targetDate);
    const targetDateKey = effectiveDateKey;

    const isLive = Boolean(sessionData.isLive || (att.activeSession && att.activeSession.takeUrl && (effectiveDateKey === todayKey)));
    const isVerified = Boolean(
      sessionData.isVerified || 
      (session && (session.isPresent || session.statusType === 'present' || session.statusType === 'submitted')) ||
      att.isAttended || 
      att.status === 'Present' || 
      att.lastRecordedStatus === 'Present'
    );

    const crs = (typeof courses !== 'undefined' && Array.isArray(courses))
      ? courses.find(c => String(c.courseId) === String(att.courseId) || c.courseCode === att.courseCode)
      : null;

    // 2. Multi-source Time Parsing (Course info, Moodle session, activity title)
    const candidateTimeSources = [
      sessionData.timeStr,
      session?.time,
      session?.dateStr,
      session?.desc,
      sessionData.desc,
      crs?.time,
      crs?.schedule,
      crs?.timetable,
      att.activeSession?.time,
      att.activeSession?.desc,
      att.nextSession?.time,
      att.nextSession?.dateStr,
      att.nextSession?.desc,
      att.attTitle,
      att.courseName
    ];

    let parsedTime = null;
    for (const src of candidateTimeSources) {
      if (src && typeof src === 'string') {
        parsedTime = popupParseTimeRangeRobust(src);
        if (parsedTime) break;
      }
    }

    // Secondary scan across any session in att.sessions if this course has a consistent class time
    if (!parsedTime && Array.isArray(att.sessions)) {
      for (const s of att.sessions) {
        if (s.time || s.dateStr || s.desc) {
          parsedTime = popupParseTimeRangeRobust(s.time || s.dateStr || s.desc);
          if (parsedTime) break;
        }
      }
    }

    // Check weekly timetable as secondary source if no direct session time found
    if (!parsedTime && typeof popupExtractWeeklyTimetableSessions === 'function') {
      try {
        const ttSessions = popupExtractWeeklyTimetableSessions();
        const dayIdx = targetDate.getDay();
        const matchedTt = ttSessions.find(s => popupCleanSingleCourseCode(s.courseCode) === popupCleanSingleCourseCode(code) && s.dayIndex === dayIdx);
        if (matchedTt) {
          const tStr = matchedTt.time || matchedTt.timeStr || '';
          if (tStr) parsedTime = popupParseTimeRangeRobust(tStr);
        }
      } catch (ttErr) {}
    }

    // Default time fallback (sensible morning slot, only if truly unscheduled)
    const startHour = parsedTime ? parsedTime.startHour : 9;
    const startMin = parsedTime ? parsedTime.startMin : 0;
    const endHour = parsedTime ? parsedTime.endHour : 11;
    const endMin = parsedTime ? parsedTime.endMin : 0;
    const timeRangeStr = parsedTime ? parsedTime.formatted : 'Class Session';

    // 3. Date, Elapsed & Window Status Calculation
    const targetDayZero = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    const nowDayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayDiff = Math.round((nowDayZero.getTime() - targetDayZero.getTime()) / (24 * 3600 * 1000));

    const startMs = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), startHour, startMin).getTime();
    const endMs = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), endHour, endMin).getTime();
    const totalDurationMs = Math.max(1, endMs - startMs);

    let progressPct = 0;
    let minsLeft = 0;
    let isEnded = false;
    let isFuture = false;
    let endedMins = 0;

    if (dayDiff < 0 || (dayDiff === 0 && now.getTime() < startMs)) {
      // Future date or upcoming class time today: UPCOMING (never ended)
      progressPct = 0;
      isFuture = true;
      isEnded = false;
    } else if (dayDiff === 0 && now.getTime() >= startMs && now.getTime() <= endMs) {
      // Current active window today
      progressPct = Math.min(100, Math.max(8, Math.round(((now.getTime() - startMs) / totalDurationMs) * 100)));
      minsLeft = Math.max(1, Math.round((endMs - now.getTime()) / 60000));
      isFuture = false;
      isEnded = false;
    } else {
      // Past day or class has already ended earlier today: ENDED
      progressPct = 100;
      isEnded = true;
      isFuture = false;
      endedMins = Math.round((now.getTime() - endMs) / 60000);
    }

    if (isLive) {
      isEnded = false;
      isFuture = false;
      if (progressPct === 0) progressPct = 30;
      if (progressPct >= 100) progressPct = 85;
      if (minsLeft <= 0 && parsedTime) {
        minsLeft = Math.max(1, Math.round((endMs - now.getTime()) / 60000));
      } else if (minsLeft <= 0) {
        minsLeft = 30;
      }
    }

    // 4. Course & OCC
    const code = popupCleanSingleCourseCode(att.courseCode || sessionData.courseCode || 'COURSE');
    const rawName = att.courseName || sessionData.courseName || code;
    const cleanName = (typeof popupCleanDisplayCourseName === 'function') ? popupCleanDisplayCourseName(rawName, code) : rawName;
    const occRaw = att.userOcc || sessionData.userOcc || courseOccs[att.courseId || sessionData.cid] || defaultOcc || '1';
    const occNum = cleanOccNumber(occRaw) || '1';

    // 5. Action / Status Routing
    const rawAttId = att.id || sessionData.cardId || sessionData.attId || (att.cmid ? `att_${att.courseId || ''}_${att.cmid}` : '') || (att.attUrl ? (att.attUrl.match(/id=(\d+)/) || [])[1] : '') || '';
    const cid = att.courseId || sessionData.cid || '';
    const safeUrl = (raw) => (raw ? spectrumAttendanceUrl(raw, SPECTRUM_ATT_PAGES) : '');
    const takeUrl = safeUrl(sessionData.takeUrl) || safeUrl(att.activeSession?.takeUrl) || safeUrl(att.attUrl) || 'https://spectrum.um.edu.my';
    const attPageUrl = safeUrl(att.attUrl) || takeUrl || (cid ? `https://spectrum.um.edu.my/course/view.php?id=${cid}` : 'https://spectrum.um.edu.my');
    const sesskey = sessionData.sesskey || att.activeSession?.sesskey || '';
    const statusId = sessionData.statusId || att.activeSession?.presentStatusId || '';
    const subType = sessionData.subType || att.subType || '';
    const requiresPassword = Boolean(sessionData.requiresPassword || att.activeSession?.requiresPassword || session?.requiresPassword);

    let stateClass = '';
    let statusPillHtml = '';
    let stateBadgeHtml = '';
    let windowSubHtml = '';
    let actionBtnHtml = '';

    const pad = n => String(n).padStart(2, '0');

    if (isLive) {
      stateClass = 'state-open';
      if (minsLeft > 0 && minsLeft <= 30) {
        statusPillHtml = `<span class="att-urgent-pill">${t('cards', 'leftMin', { m: minsLeft })}</span>`;
      } else {
        statusPillHtml = `<span class="att-status-pill pill-active">${t('cards', 'active')}</span>`;
      }

      if (requiresPassword) {
        stateBadgeHtml = `<span class="att-state-badge state-password">🔒 ${t('cards', 'password')}</span>`;
        actionBtnHtml = `
          <button type="button" class="btn-att-action btn-att-black att-btn-pin"
            data-att-id="${popupEscapeHtml(rawAttId)}"
            data-card-id="${popupEscapeHtml(rawAttId)}"
            data-course-id="${popupEscapeHtml(cid)}"
            data-take-url="${popupEscapeHtml(takeUrl)}"
            data-sesskey="${popupEscapeHtml(sesskey)}"
            data-status-id="${popupEscapeHtml(statusId)}"
            data-sub-type="${popupEscapeHtml(subType)}"
            data-course-code="${popupEscapeHtml(code)}"
            data-course-name="${popupEscapeHtml(rawName)}"
            title="Enter Attendance PIN">
            ${t('cards', 'pinRequired')}
          </button>
        `;
      } else {
        stateBadgeHtml = `<span class="att-state-badge state-open"><span class="dot-green">●</span> OPEN</span>`;
        actionBtnHtml = `
          <button type="button" class="btn-att-action btn-att-black att-btn-direct-take"
            data-att-id="${popupEscapeHtml(rawAttId)}"
            data-card-id="${popupEscapeHtml(rawAttId)}"
            data-course-id="${popupEscapeHtml(cid)}"
            data-att-url="${popupEscapeHtml(takeUrl)}"
            data-sesskey="${popupEscapeHtml(sesskey)}"
            data-status-id="${popupEscapeHtml(statusId)}"
            data-sub-type="${popupEscapeHtml(subType)}"
            data-course-code="${popupEscapeHtml(code)}"
            data-course-name="${popupEscapeHtml(rawName)}"
            title="Take attendance directly in SPeCTRUM Pro">
            ⚡ ${t('cards', 'takeAttendance')}
          </button>
        `;
      }
    } else if (isVerified) {
      stateClass = 'state-recorded';
      statusPillHtml = ''; // Redundant small word "RECORDED" removed per user request
      stateBadgeHtml = '';
      windowSubHtml = `<span class="att-window-sub">${t('cards', 'attended')}</span>`;
      actionBtnHtml = `<a href="${popupEscapeHtml(attPageUrl)}" target="_blank" class="btn-att-action btn-att-present" data-att-url="${popupEscapeHtml(attPageUrl)}" title="Open attendance in SPeCTRUM for manual checking">${t('cards', 'present')}</a>`;
    } else if (isEnded) {
      stateClass = 'state-ended';
      statusPillHtml = ''; // Redundant small word "ENDED" removed per user request
      stateBadgeHtml = '';
      windowSubHtml = `<span class="att-window-sub">${t('cards', 'sessionEnded')}</span>`;
      actionBtnHtml = `<a href="${popupEscapeHtml(takeUrl)}" target="_blank" class="btn-att-action btn-att-faint" title="Open attendance in SPeCTRUM">${t('cards', 'checkPortal')}</a>`;
    } else if (isFuture) {
      stateClass = '';
      statusPillHtml = `<span class="att-status-pill pill-upcoming">${t('cards', 'upcoming')}</span>`;
      stateBadgeHtml = '';
      let upcomingLabel = `${t('cards', 'opensAt')} ${pad(startHour)}:${pad(startMin)}`;
      if (dayDiff < 0) {
        const absDays = Math.abs(dayDiff);
        upcomingLabel = (absDays === 1) 
          ? `${t('cards', 'tomorrow')} · ${pad(startHour)}:${pad(startMin)}` 
          : `${t('cards', 'inDays', { d: absDays })} · ${pad(startHour)}:${pad(startMin)}`;
      }
      windowSubHtml = `<span class="att-window-sub">${upcomingLabel}</span>`;
      actionBtnHtml = `<a href="${popupEscapeHtml(takeUrl)}" target="_blank" class="btn-att-action btn-att-wireframe" title="Open attendance in SPeCTRUM">${t('cards', 'openSpectrum')}</a>`;
    }

    // Resolve Attendance Type Info (Lecture, Tutorial, Lab, etc.)
    const rawDescCandidate = session?.desc || sessionData?.desc || sessionData?.title || att.attTitle || '';
    const typeInfo = getAttendanceTypeInfo(att, rawDescCandidate);
    const typeLabel = typeInfo.label || 'Class';
    const shortLabel = typeInfo.shortLabel || (typeLabel === 'Lecture' ? 'Lec' : (typeLabel === 'Tutorial' ? 'Tut' : (typeLabel === 'Practical' ? 'Prac' : typeLabel)));
    const typeBadgeClass = typeInfo.badgeClass || 'att-type-general';
    const typeIconHtml = MINI_ICONS.attendance;
    const typeSubBadgeHtml = `<span class="badge-session-type badge-session-sub ${typeBadgeClass}">${popupEscapeHtml(shortLabel)}</span>`;
    const typeBadgeHtml = `<span class="badge-session-type ${typeBadgeClass}">${popupEscapeHtml(typeLabel)}</span>`;

    // Extract real attendance stats (persisted from view=5 or computed from sessions)
    const stats = att.summaryStats || (att.pastStats && (att.pastStats.overallPercentage || att.pastStats.takenPercentage) ? {
      percentageOverAll: att.pastStats.overallPercentage || (att.pastStats.percentage ? att.pastStats.percentage + '%' : ''),
      percentageOverAllVal: parseFloat(att.pastStats.overallPercentage || att.pastStats.percentage || 0),
      percentageOverTaken: att.pastStats.takenPercentage || (att.pastStats.percentage ? att.pastStats.percentage + '%' : ''),
      percentageOverTakenVal: parseFloat(att.pastStats.takenPercentage || att.pastStats.percentage || 0),
      pointsOverTaken: att.pastStats.pointsOverTaken || '',
      pointsOverAll: att.pastStats.pointsOverAll || '',
      attendedSessions: att.pastStats.attended ? parseInt(att.pastStats.attended, 10) : null,
      passedSessions: att.pastStats.passed ? parseInt(att.pastStats.passed, 10) : (att.pastStats.attended ? parseInt(att.pastStats.attended, 10) : null),
      takenSessions: att.pastStats.attended ? parseInt(att.pastStats.attended, 10) : null,
      totalSessions: att.pastStats.total ? parseInt(att.pastStats.total, 10) : null,
      maxPercentage: att.pastStats.maxPercentage || '100.0%',
      maxPoints: att.pastStats.maxPoints || ''
    } : null) || computeFallbackStatsFromSessions(att.sessions);

    let rateBadgeHtml = '';

    if (stats && (stats.percentageOverAll || stats.percentageOverTaken)) {
      let totalSess = stats.totalSessions || (att.sessions ? att.sessions.length : 0);
      let passedSess = stats.passedSessions != null ? stats.passedSessions : (stats.takenSessions || 0);
      let attendedSess = stats.attendedSessions;

      // Always synchronize against actual elapsed sessions in att.sessions (dates on or before now)
      if (Array.isArray(att.sessions) && att.sessions.length > 0) {
        const pastList = att.sessions.filter(s => {
          if (s.isFuture) return false;
          let d = s.date instanceof Date ? s.date : (s.date ? new Date(s.date) : null);
          if (!d || isNaN(d.getTime())) {
            if (s.dateKey) d = new Date(s.dateKey + 'T23:59:59');
            else if (s.dateStr) d = (typeof parseMoodleDate === 'function') ? parseMoodleDate(s.dateStr, '', now) : new Date(s.dateStr);
          }
          return d && !isNaN(d.getTime()) && d.getTime() <= now.getTime();
        });
        if (pastList.length > 0) {
          passedSess = pastList.length;
          attendedSess = pastList.filter(s => s.isPresent || /present|hadir|✔/i.test(s.status || s.statusLabel || '') || (s.points && /^[12]\s*\/\s*2/.test(s.points))).length;
        }
        if (att.sessions.length > totalSess) {
          totalSess = att.sessions.length;
        }
      }

      if (attendedSess == null) {
        if (stats.percentageOverTakenVal != null && passedSess > 0) {
          attendedSess = Math.round((stats.percentageOverTakenVal / 100) * passedSess);
        } else {
          attendedSess = passedSess;
        }
      }

      const takenPct = passedSess > 0 
        ? ((Math.round((attendedSess / passedSess) * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%')
        : ((stats.percentageOverTaken || '100.0%').replace(/\.0%$/, '%'));

      const allPct = (totalSess > 0 && attendedSess != null)
        ? ((Math.round((attendedSess / totalSess) * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%')
        : ((stats.percentageOverAll || '0.0%').replace(/\.0%$/, '%'));

      const toneClass = resolveAttendanceTone(attendedSess, passedSess, totalSess);

      const view5Url = resolveAttendanceView5Url(att, sessionData);

      rateBadgeHtml = `
        <a href="${popupEscapeHtml(view5Url)}" target="_blank" rel="noopener noreferrer" 
           class="att-rate-badge ${toneClass}" 
           data-view5-url="${popupEscapeHtml(view5Url)}"
           data-attended="${attendedSess}"
           data-passed="${passedSess}"
           data-taken-pct="${popupEscapeHtml(takenPct)}"
           data-all-pct="${popupEscapeHtml(allPct)}"
           data-total="${totalSess}"
           data-tone="${toneClass}"
           aria-label="Attendance: ${popupEscapeHtml(takenPct)} (${attendedSess}/${passedSess}), ${popupEscapeHtml(allPct)} of ${totalSess}">
          <span class="att-rate-primary">${popupEscapeHtml(takenPct)} (${attendedSess}/${passedSess})</span>
          <span class="att-rate-sep">·</span>
          <span class="att-rate-secondary">${popupEscapeHtml(allPct)} of ${totalSess}</span>
          <span class="att-rate-link-icon">↗</span>
        </a>
      `;
    }

    return {
      stateClass,
      timeRangeStr,
      statusPillHtml,
      stateBadgeHtml,
      rateBadgeHtml,
      typeLabel,
      shortLabel,
      typeSubBadgeHtml,
      typeBadgeClass,
      typeBadgeHtml,
      typeIconHtml,
      code,
      cleanName,
      occNum,
      windowSubHtml,
      progressPct,
      actionBtnHtml,
      rawAttId,
      cid,
      dateKey: targetDateKey,
      startHour,
      startMin,
      endHour,
      endMin,
      isVerified: Boolean(isVerified)
    };
  }

  function popupRenderUnifiedAttendanceCardHtml(vm) {
    return `
      <div class="spectrum-card card-attendance attendance-card ${vm.stateClass}" id="att-card-${popupEscapeHtml(vm.rawAttId)}" data-att-id="${popupEscapeHtml(vm.rawAttId)}" data-course-id="${popupEscapeHtml(vm.cid)}" data-date-key="${popupEscapeHtml(vm.dateKey)}">
        <div class="att-card-aside">
          <div class="card-bounded-icon icon-box-attendance">
            ${MINI_ICONS.attendance}
          </div>
          ${vm.typeSubBadgeHtml || ''}
        </div>
        <div class="card-content-wrap">
          <div class="att-row-header">
            <div class="att-header-left">
              <span class="att-code-pill">${popupEscapeHtml(vm.code)}</span>
              <span class="att-header-sep">/</span>
              <span class="att-course-title" data-tooltip="${popupEscapeHtml(vm.cleanName)}" title="${popupEscapeHtml(vm.cleanName)}">${popupEscapeHtml(vm.cleanName)}</span>
            </div>
            <div class="att-header-right">
              ${vm.stateBadgeHtml}
              <span class="att-occ-tag">OCC ${popupEscapeHtml(vm.occNum)}</span>
              ${!vm.isVerified ? `
                <button type="button" class="btn-delete-assignment btn-delete-attendance btn-remove-att-duplicate" data-att-id="${popupEscapeHtml(vm.rawAttId)}" data-course-id="${popupEscapeHtml(vm.cid)}" title="${popupEscapeHtml(t('cards', 'deleteAttendanceTip', 'Not my OCC / Delete duplicate attendance'))}" aria-label="Delete attendance duplicate">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 6L6 18M6 6l12 12"></path>
                  </svg>
                </button>
              ` : ''}
            </div>
          </div>
          <div class="att-row-hero">
            <div class="att-hero-left">
              <span class="att-time-hero">${popupEscapeHtml(vm.timeRangeStr)}</span>
              ${vm.statusPillHtml}
              ${vm.rateBadgeHtml || ''}
            </div>
          </div>
          <div class="att-row-action">
            <div class="att-progress-section">
              <div class="att-progress-header">
                <span class="att-window-label">${t('cards', 'checkInWindow')}</span>
                ${vm.windowSubHtml}
              </div>
              <div class="att-progress-track">
                <div class="att-progress-fill" style="width: ${vm.progressPct}%;"></div>
              </div>
            </div>
            <div class="att-action-wrap">
              ${vm.actionBtnHtml}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderScopedAttendanceCard(data, fallbackDate, fallbackDateKey) {
    const att = data.att || data;
    const sessionData = {
      ...data,
      date: data.date || fallbackDate || data.session?.date,
      dateKey: data.dateKey || fallbackDateKey || data.session?.dateKey
    };
    const vm = popupComputeAttendanceCardViewModel(att, sessionData);
    return popupRenderUnifiedAttendanceCardHtml(vm);
  }

    // Extract start time in minutes from midnight (0..1439) for precise chronological ascending sorting
  function getEventStartTimeMinutes(ev) {
    if (!ev) return 720;

    const dataObj = ev.data || ev;
    const attObj = dataObj.att || dataObj.obj || (dataObj.type === 'attendance' || dataObj.type === 'att' ? dataObj : null);
    const sessObj = dataObj.session || dataObj.sessObj || (ev.sessObj || ev.session) || null;

    if (attObj && typeof popupComputeAttendanceCardViewModel === 'function') {
      try {
        const vm = popupComputeAttendanceCardViewModel(attObj, {
          session: sessObj,
          timeStr: dataObj.timeStr || ev.timeStr || sessObj?.time || sessObj?.dateStr,
          dateKey: dataObj.dateKey || ev.dateKey || (dataObj.date ? formatDateKey(dataObj.date) : undefined),
          date: dataObj.date || ev.date || sessObj?.date
        });
        if (vm && typeof vm.startHour === 'number' && !isNaN(vm.startHour)) {
          return vm.startHour * 60 + (vm.startMin || 0);
        }
      } catch (e) {}
    }

    const timeCandidates = [
      dataObj.timeStr,
      ev.timeStr,
      sessObj?.time,
      sessObj?.dateStr,
      sessObj?.desc,
      dataObj.time,
      ev.time,
      dataObj.title,
      ev.title
    ];

    for (const cand of timeCandidates) {
      if (cand && typeof cand === 'string') {
        const parsed = (typeof popupParseTimeRangeRobust === 'function') ? popupParseTimeRangeRobust(cand) : null;
        if (parsed && typeof parsed.startHour === 'number' && !isNaN(parsed.startHour)) {
          return parsed.startHour * 60 + (parsed.startMin || 0);
        }
      }
    }

    const d = dataObj.date || ev.date || sessObj?.date;
    if (d instanceof Date && !isNaN(d.getTime())) {
      const h = d.getHours();
      const m = d.getMinutes();
      if (h !== 0 || m !== 0) {
        return h * 60 + m;
      }
    }

    return 720;
  }
