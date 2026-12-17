// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Dynamic UM Academic Semester & Week Engine
  // Specification:
  // - Month 9 - 3 (Sep to Mar of next year): SEM I
  // - Month 4 - 7 (Apr to Jul): SEM II
  // - Month 8 (Aug): SPECIAL SEM / Inter-Sem Break
  function popupGetAcademicMonday(year, monthIndex, position) {
    if (position === 'last') {
      const lastDay = new Date(year, monthIndex + 1, 0);
      const dayOfWeek = lastDay.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
      const diffToMonday = (dayOfWeek + 6) % 7;
      return new Date(year, monthIndex, lastDay.getDate() - diffToMonday);
    } else {
      const firstDay = new Date(year, monthIndex, 1);
      const dayOfWeek = firstDay.getDay();
      const diffToMonday = (8 - (dayOfWeek || 7)) % 7;
      return new Date(year, monthIndex, 1 + diffToMonday);
    }
  }

  function popupGetUmAcademicInfo(date = new Date()) {
    const d = (date instanceof Date && !isNaN(date.getTime())) ? date : new Date();

    // UM's hardcoded 2026/2027 calendar wins while the date is inside it
    const cal = (typeof UmAcademicCalendar !== 'undefined') ? UmAcademicCalendar.on(d) : null;
    if (cal) {
      const calSemType = cal.semester === 'II' ? 'SEM II' : 'SEM I';
      const calIsTeaching = cal.kind === 'teaching' || cal.kind === 'no-classes';
      const calPad = calIsTeaching ? String(cal.week).padStart(2, '0') : '';
      const calShortByKind = {
        'mid-break': 'MID-SEM BREAK',
        'revision': 'REVISION WEEK',
        'exams': 'FINAL EXAMS',
        'semester-break': 'SEM BREAK',
        'orientation': 'ORIENTATION'
      };
      const calWeekShort = calIsTeaching ? `WK ${calPad}` : (calShortByKind[cal.kind] || '');
      const calAcYear = cal.session.replace('/20', '-'); // '2026/2027' -> '2026-27'
      const calDateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        semName: `${calSemType} · ${calAcYear}`,
        semType: calSemType,
        acYearStr: calAcYear,
        weekNum: calPad,
        weekPill: `${calSemType} · ${calWeekShort}`,
        clockStr: `${calDateKey} · ${calWeekShort}`,
        monthYearStr: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase(),
        isTeachingWeek: calIsTeaching,
        weekShort: calWeekShort,
        periodKind: cal.kind
      };
    }

    const year = d.getFullYear();
    const month = d.getMonth() + 1; // 1-12

    let semType = 'SEM I';
    let acYearStart = year;
    let acYearEnd = year + 1;
    let startDate = null;

    if (month >= 9 && month <= 12) {
      // Semester 1 (Autumn term of academic year: Sep - Dec)
      semType = 'SEM I';
      acYearStart = year;
      acYearEnd = year + 1;
      if (typeof customSem1StartDate === 'string' && customSem1StartDate.trim()) {
        const parsed = new Date(customSem1StartDate.trim() + 'T00:00:00');
        if (!isNaN(parsed.getTime())) startDate = parsed;
      }
      // Start of Sem 1: First Monday of October (e.g. 5 Oct 2026)
      if (!startDate) startDate = popupGetAcademicMonday(acYearStart, 9, 'first');
    } else if (month >= 1 && month <= 3) {
      // Semester 1 (Winter/Spring term continuation into next year: Jan - Mar)
      semType = 'SEM I';
      acYearStart = year - 1;
      acYearEnd = year;
      if (typeof customSem1StartDate === 'string' && customSem1StartDate.trim()) {
        const parsed = new Date(customSem1StartDate.trim() + 'T00:00:00');
        if (!isNaN(parsed.getTime())) startDate = parsed;
      }
      // Start of Sem 1 was first Monday of October of preceding year
      if (!startDate) startDate = popupGetAcademicMonday(acYearStart, 9, 'first');
    } else if (month >= 4 && month <= 7) {
      // Semester 2 (Spring/Summer term: Apr - Jul)
      semType = 'SEM II';
      acYearStart = year - 1;
      acYearEnd = year;
      // Start of Sem 2: First Monday of April
      startDate = popupGetAcademicMonday(acYearEnd, 3, 'first');
    } else {
      // Month 8 (August): Special Term / Inter-Semester Break
      semType = 'SPECIAL SEM';
      acYearStart = year - 1;
      acYearEnd = year;
      // Start of Special Sem: First Monday of August
      startDate = popupGetAcademicMonday(acYearEnd, 7, 'first');
    }

    const msPerWeek = 7 * 24 * 3600 * 1000;
    let weekNum = 1;
    if (d >= startDate) {
      weekNum = Math.floor((d.getTime() - startDate.getTime()) / msPerWeek) + 1;
    } else {
      weekNum = 1;
    }

    // Cap to realistic semester lengths (18 weeks for Sem 1/2, 8 weeks for Special Sem)
    const maxWeeks = (semType === 'SPECIAL SEM') ? 8 : 18;
    const clampedWeek = Math.max(1, Math.min(maxWeeks, weekNum));
    const padWeek = String(clampedWeek).padStart(2, '0');

    const acYearStr = `${acYearStart}-${String(acYearEnd).slice(-2)}`;
    const semName = `${semType} · ${acYearStr}`;

    return {
      semName,
      semType,
      acYearStr,
      weekNum: padWeek,
      weekPill: `${semType} · WK ${padWeek}`,
      clockStr: `${d.toISOString().slice(0, 10)} · WK ${padWeek}`,
      monthYearStr: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase()
    };
  }

  function updateDateHeroHeader(targetDate) {
    const d = (targetDate instanceof Date && !isNaN(targetDate.getTime())) ? targetDate : new Date();
    const numeralEl = document.getElementById('cal-hero-numeral');
    const dayEl = document.getElementById('cal-hero-day');
    const subEl = document.getElementById('cal-hero-sub');
    const todayBadge = document.getElementById('cal-hero-today-badge');
    const calExpMainDate = document.getElementById('cal-exp-main-date');

    const dayNum = d.getDate();
    let weekdayName = '';
    if (currentLang === 'zh') {
      const zhDays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      weekdayName = zhDays[d.getDay()];
    } else if (currentLang === 'bm') {
      const bmDays = ['AHAD', 'ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT', 'SABTU'];
      weekdayName = bmDays[d.getDay()];
    } else {
      weekdayName = d.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
    }

    const umInfo = popupGetUmAcademicInfo(d);
    const weekNum = parseInt(umInfo.weekNum, 10) || 1;

    if (numeralEl) numeralEl.textContent = dayNum;
    if (dayEl) dayEl.textContent = weekdayName;
    if (subEl) {
      const periodKeyByKind = {
        'mid-break': 'periodMidBreak',
        'revision': 'periodRevision',
        'exams': 'periodExams',
        'semester-break': 'periodSemBreak',
        'orientation': 'periodOrientation'
      };
      if (umInfo.isTeachingWeek === false && periodKeyByKind[umInfo.periodKind]) {
        subEl.textContent = t('timetable', periodKeyByKind[umInfo.periodKind]).toUpperCase();
      } else if (currentLang === 'zh') {
        subEl.textContent = `第 ${weekNum} 周`;
      } else if (currentLang === 'bm') {
        subEl.textContent = `MINGGU ${weekNum}`;
      } else {
        subEl.textContent = `WEEK ${weekNum}`;
      }
    }

    const todayKey = formatDateKey(new Date());
    const currentKey = formatDateKey(d);
    const isToday = currentKey === todayKey;

    if (todayBadge) {
      todayBadge.style.display = isToday ? 'inline-flex' : 'none';
      todayBadge.textContent = (currentLang === 'zh') ? '今日' : ((currentLang === 'bm') ? 'HARI INI' : 'TODAY');
    }

    const segDots = document.getElementById('btn-seg-dots');
    const segCount = document.getElementById('btn-seg-count');
    if (segDots) segDots.textContent = (currentLang === 'zh') ? '圆点' : ((currentLang === 'bm') ? 'Titik' : 'Dots');
    if (segCount) segCount.textContent = (currentLang === 'zh') ? '计数' : ((currentLang === 'bm') ? 'Kiraan' : 'Count');

    if (calExpMainDate) {
      const monStr = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
      const wdStr = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
      calExpMainDate.textContent = `${String(dayNum).padStart(2, '0')} ${monStr} ${d.getFullYear()} ${wdStr}`;
    }
  }

  function updateFullTabHeader() {
    const now = new Date();
    const info = popupGetUmAcademicInfo(now);
    const semBadge = document.getElementById('fulltab-sem-badge');
    const clockDisp = document.getElementById('fulltab-clock-display');
    const monthHeading = document.getElementById('fulltab-month-heading');
    const weekPill = document.getElementById('fulltab-week-pill');
    const syncTimeEl = document.getElementById('status-sync-time');

    if (semBadge) semBadge.textContent = info.semName;
    if (clockDisp) clockDisp.textContent = info.clockStr;
    if (monthHeading) {
      if (currentFullTabMode === 'materials') {
        monthHeading.textContent = t('headers', 'materialsTitle');
      } else if (currentFullTabMode === 'preferences') {
        monthHeading.textContent = t('headers', 'preferencesTitle');
      } else if (currentFullTabMode === 'timetable') {
        monthHeading.textContent = t('headers', 'timetableTitle');
      } else if (currentFullTabMode === 'timeline') {
        monthHeading.textContent = formatMonthYearHeading(now);
        if (typeof updateTimelineHeaderFromScroll === 'function') {
          try {
            updateTimelineHeaderFromScroll();
          } catch (e) {
            console.warn('[SPeCTRUM Pro] Early timeline header update note:', e);
          }
        }
      } else if (currentFullTabMode === 'due') {
        monthHeading.textContent = t('headers', 'dueTitle');
      } else if (currentFullTabMode === 'updates') {
        monthHeading.textContent = t('headers', 'updatesTitle');
      } else if (currentFullTabMode === 'calendar') {
        monthHeading.textContent = t('headers', 'calendarTitle');
      } else if (currentFullTabMode === 'list') {
        monthHeading.textContent = (fullListGroupingMode === 'course')
          ? t('headers', 'byCourseFeed')
          : formatMonthYearHeading(fullListCurrentDate || now);
      } else {
        monthHeading.textContent = formatMonthYearHeading(now);
      }
    }
    if (weekPill && currentFullTabMode !== 'timeline') weekPill.textContent = info.weekPill;
    if (syncTimeEl) {
      syncTimeEl.textContent = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    }
    if (typeof updateAttendanceDaemonStatus === 'function') updateAttendanceDaemonStatus();
  }
