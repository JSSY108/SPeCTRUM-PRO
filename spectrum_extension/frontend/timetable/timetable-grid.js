// Moved from popup/modules/timetable.js (IIFE) in the file split; edit it here.
'use strict';

  function updateOnePageButtonUI() {
    const btn = document.getElementById('btn-tt-one-page');
    if (!btn) return;
    // The label names what the next click does: "Fit" when scrolling, "Expand" when fitted.
    const fitted = Boolean(timetableIsOnePageMode);
    const label = fitted
      ? getTimetableText('timetable', 'expand', 'Expand')
      : getTimetableText('timetable', 'fit', 'Fit');
    btn.classList.toggle('is-fitted', fitted);
    btn.removeAttribute('aria-pressed');
    btn.setAttribute('aria-label', label);
    btn.title = fitted
      ? getTimetableText('timetable', 'expandTitle', 'Show the timetable at full size')
      : getTimetableText('timetable', 'fitTitle', 'Fit the whole timetable on one screen');
    const labelSpan = document.getElementById('btn-tt-one-page-label');
    if (labelSpan) labelSpan.textContent = label;
  }

  function timetableToggleOnePageMode() {
    timetableIsOnePageMode = !timetableIsOnePageMode;
    try {
      localStorage.setItem('spectrum_pro_timetable_one_page', timetableIsOnePageMode ? 'true' : 'false');
    } catch (e) { }
    updateOnePageButtonUI();
    timetableRenderTimetableMode();
  }

  function timetableApplyOnePageScaling() {
    const frame = document.getElementById('timetable-scroll-frame');
    const grid = document.getElementById('timetable-grid');
    const scaler = document.getElementById('timetable-scaler');
    if (!frame || !grid) return;

    // Attach dynamic ResizeObserver to frame to handle window, dock, or layout shifts
    if (typeof ResizeObserver !== 'undefined' && !frame._hasOnePageObserver) {
      frame._hasOnePageObserver = true;
      const runResize = () => {
        frame._resizePending = false;
        timetableApplyOnePageScaling();
        timetableUpdateLiveTimeTracker();
      };
      // One pass per frame, however many resize notifications arrive
      const ro = new ResizeObserver(() => {
        if (typeof requestAnimationFrame !== 'function') { runResize(); return; }
        if (frame._resizePending) return;
        frame._resizePending = true;
        requestAnimationFrame(runResize);
      });
      ro.observe(frame);
    }

    const isFullTab = (typeof window !== 'undefined' && window.location && window.location.search.includes('mode=full')) ||
      (typeof document !== 'undefined' && document.body && document.body.classList.contains('is-full-tab'));

    if (!timetableIsOnePageMode) {
      frame.classList.remove('is-one-page-frame');
      grid.classList.remove('is-one-page-grid');

      if (isFullTab) {
        // Workstation Full-Tab Mode: 100% natural desktop scale
        grid.style.transform = '';
        grid.style.transformOrigin = '';
        grid.style.width = '';
        grid.style.height = '';
        if (scaler) {
          scaler.style.width = '';
          scaler.style.height = '';
          scaler.style.margin = '';
        }
        timetableFitCardHeaders();
        return;
      }

      // Extension Compact Mode (Non-One-Page):
      // Proportional 80% scale of the entire timetable canvas.
      // Keeps the EXACT layout, aspect ratios, and column proportions of the original
      // without squeezing or compressing columns into the viewport width.
      const scale = 0.8;

      // Temporarily clear inline transforms to measure natural uncompressed layout dimensions
      grid.style.transform = 'none';
      grid.style.width = '';
      grid.style.height = '';
      if (scaler) {
        scaler.style.width = '100%';
        scaler.style.height = 'auto';
        scaler.style.margin = '';
      }

      const clientW = frame.clientWidth;
      const availW = Math.max(280, clientW - 40);

      const minW = parseInt(grid.style.minWidth, 10) || 915;
      const naturalW = Math.max(minW, grid.scrollWidth, grid.offsetWidth);
      const naturalH = Math.max(grid.scrollHeight, grid.offsetHeight, 380);

      grid.style.width = `${naturalW}px`;
      grid.style.height = `${naturalH}px`;
      grid.style.transformOrigin = 'top left';
      grid.style.transform = `scale(${scale})`;

      const scaledW = Math.round(naturalW * scale);
      const scaledH = Math.round(naturalH * scale);

      if (scaler) {
        scaler.style.width = `${scaledW}px`;
        scaler.style.height = `${scaledH}px`;
        scaler.style.margin = (scaledW > availW) ? '0' : '0 auto';
      }
      timetableFitCardHeaders();
      return;
    }

    frame.classList.add('is-one-page-frame');
    grid.classList.add('is-one-page-grid');

    // Reset previous modifications before measuring natural dimensions
    grid.style.transform = 'none';
    grid.style.width = '';
    grid.style.height = '';
    if (scaler) {
      scaler.style.width = '100%';
      scaler.style.height = 'auto';
      scaler.style.margin = '0 auto';
    }

    const clientW = frame.clientWidth;
    const clientH = frame.clientHeight;
    if (clientW <= 0 || clientH <= 0) return;

    // Available viewport area (accounting for frame padding)
    const availW = Math.max(280, clientW - 24);
    // Padding is read from CSS: it reserves room for the add button at the bottom right
    const frameStyle = getComputedStyle(frame);
    const padV = (parseFloat(frameStyle.paddingTop) || 0) + (parseFloat(frameStyle.paddingBottom) || 0);
    const availH = Math.max(200, clientH - padV);

    const naturalH = Math.max(grid.scrollHeight, grid.offsetHeight, 380);

    // All hours (rows) must fit within availH.
    // Minimum base width is determined by day columns + time header.
    const minBaseW = parseInt(grid.style.minWidth, 10) || 915;
    const scaleY = availH / naturalH;
    const scaleX = availW / minBaseW;
    const scale = Math.min(scaleX, scaleY, 1.0);

    // Expand base width so that after scaling down, the grid spans the full available width
    // preventing the 'narrow centered column' artifact while ensuring true proportional scaling.
    const targetBaseW = Math.max(minBaseW, Math.round(availW / Math.max(scale, 0.05)));

    grid.style.width = `${targetBaseW}px`;

    const scaledW = Math.min(availW, Math.round(targetBaseW * scale));
    const scaledH = Math.round(naturalH * scale);

    if (scaler) {
      scaler.style.width = `${scaledW}px`;
      scaler.style.height = `${scaledH}px`;
      scaler.style.margin = '0 auto';
    }

    grid.style.transformOrigin = 'top left';
    grid.style.transform = `scale(${scale})`;
    timetableFitCardHeaders();
  }

  // Header fit by measured width: show everything, then drop the acronym, then wrap the tag/pill
  // onto their own line, then hide the tag and the pill. The course code itself is never cut.
  function timetableFitCardHeaders() {
    const grid = document.getElementById('timetable-grid');
    if (!grid) return;
    const states = [
      [],
      ['hdr-no-acr'],
      ['hdr-no-acr', 'hdr-wrap'],
      ['hdr-no-acr', 'hdr-no-tag'],
      ['hdr-no-acr', 'hdr-no-tag', 'hdr-no-pill']
    ];
    const all = ['hdr-no-acr', 'hdr-wrap', 'hdr-no-tag', 'hdr-no-pill'];
    let pending = [];
    grid.querySelectorAll('.tt-session-card').forEach(card => {
      const header = card.querySelector('.tt-card-header');
      const badge = card.querySelector('.tt-card-code-badge');
      if (header && badge && card.offsetWidth !== 0) pending.push({ card, header, badge });
    });
    // One write pass and one read pass per state across all cards: at most 5 layouts per call
    for (let i = 0; i < states.length && pending.length > 0; i++) {
      const st = states[i];
      pending.forEach(p => {
        p.card.classList.remove(...all);
        p.card.classList.add(...st);
      });
      const wraps = st.includes('hdr-wrap');
      const results = pending.map(p => {
        const fitsWidth = wraps
          ? p.badge.scrollWidth <= p.badge.clientWidth + 1
          : p.header.scrollWidth <= p.header.clientWidth + 1;
        return fitsWidth && p.card.scrollHeight <= p.card.clientHeight;
      });
      pending = pending.filter((p, idx) => !results[idx]);
    }
    timetableUpdateGlassCutouts();
  }

  // Computes an evenodd clip-path for each day column's ::before frosted glass layer,
  // punching out each .tt-session-card's rounded rect so column glass and card glass never stack.
  function timetableUpdateGlassCutouts() {
    const grid = document.getElementById('timetable-grid');
    if (!grid) return;
    grid.querySelectorAll('.tt-day-column').forEach(col => {
      const w = col.offsetWidth;
      const h = col.offsetHeight;
      if (!w || !h) {
        col.style.removeProperty('--tt-col-cutout');
        return;
      }
      const cards = col.querySelectorAll('.tt-session-card');
      if (!cards.length) {
        col.style.setProperty('--tt-col-cutout', 'none');
        return;
      }
      const parts = [`M 0 0 H ${w} V ${h} H 0 Z`];
      cards.forEach(card => {
        const cw = card.offsetWidth;
        const ch = card.offsetHeight;
        if (!cw || !ch) return;
        const x = card.offsetLeft;
        const y = card.offsetTop;
        const r = Math.min(8, cw / 2, ch / 2);
        parts.push(
          `M ${x + r} ${y} H ${x + cw - r} A ${r} ${r} 0 0 1 ${x + cw} ${y + r} V ${y + ch - r} A ${r} ${r} 0 0 1 ${x + cw - r} ${y + ch} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + ch - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`
        );
      });
      col.style.setProperty('--tt-col-cutout', `path(evenodd, "${parts.join(' ')}")`);
    });
  }

  function renderVerticalGrid(gridEl, sessions) {
    const esc = getSafeEscapeHtml();
    const DAY_NAMES = getTimetableDayNames();
    // Always include Monday to Friday (days 1..5); Saturday and Sunday only when they have sessions
    const activeDayIndices = [1, 2, 3, 4, 5];
    if (sessions.some(s => s && s.dayIndex === 6)) activeDayIndices.push(6);
    if (sessions.some(s => s && s.dayIndex === 0)) activeDayIndices.push(0);

    const todayDayIndex = new Date().getDay();

    // Monday of today's Monday-based week (local), to turn a column into a real date for the calendar
    const nowForWeek = new Date();
    const weekMonday = new Date(nowForWeek.getFullYear(), nowForWeek.getMonth(), nowForWeek.getDate() - ((nowForWeek.getDay() + 6) % 7));

    let minHour = 8;
    let maxHour = 18;
    sessions.forEach(s => {
      if (!s) return;
      if (typeof s.startHour === 'number' && !isNaN(s.startHour) && s.startHour < minHour) minHour = s.startHour;
      if (typeof s.endHour === 'number' && !isNaN(s.endHour) && s.endHour > maxHour) maxHour = s.endHour;
      if (s.endMin > 0 && typeof s.endHour === 'number' && !isNaN(s.endHour) && s.endHour >= maxHour) maxHour = s.endHour + 1;
    });

    let hourHeight = 104;
    try {
      if (typeof document !== 'undefined') {
        const rootVal = getComputedStyle(document.documentElement).getPropertyValue('--tt-hour-row-height') ||
          getComputedStyle(gridEl).getPropertyValue('--tt-hour-row-height');
        const parsed = parseInt(rootVal, 10);
        if (!isNaN(parsed) && parsed >= 40 && parsed <= 300) {
          hourHeight = parsed;
        }
      }
    } catch (e) { }

    const HOUR_HEIGHT = hourHeight;
    const EMPTY_HOUR_HEIGHT = Math.max(28, Math.round(HOUR_HEIGHT * 0.5));
    const pad = n => String(n).padStart(2, '0');

    // Empty hour across the whole week shrinks to half height
    const isHourEmpty = h => !sessions.some(s => {
      if (!s) return false;
      const sStart = (typeof s.startHour === 'number' ? s.startHour : 0) + (s.startMin || 0) / 60;
      const sEnd = (typeof s.endHour === 'number' ? s.endHour : 0) + (s.endMin || 0) / 60;
      return sStart < (h + 1) && sEnd > h;
    });

    const hourHeights = {};
    const hourTops = {};
    let runningTop = 0;
    for (let h = minHour; h < maxHour; h++) {
      hourTops[h] = runningTop;
      const hh = isHourEmpty(h) ? EMPTY_HOUR_HEIGHT : HOUR_HEIGHT;
      hourHeights[h] = hh;
      runningTop += hh;
    }
    hourTops[maxHour] = runningTop;
    const totalHeight = runningTop;

    // Empty day with zero sessions shrinks to half width (0.5fr)
    const TIME_COL_W = 75;
    const DAY_COL_MIN_W = 140;
    const EMPTY_DAY_MIN_W = Math.round(DAY_COL_MIN_W * 0.5);
    const hasDaySession = dIdx => sessions.some(s => s && s.dayIndex === dIdx);
    const colTracks = [`${TIME_COL_W}px`];
    let totalMinWidth = TIME_COL_W;
    activeDayIndices.forEach(dIdx => {
      if (hasDaySession(dIdx)) {
        colTracks.push(`minmax(${DAY_COL_MIN_W}px, 1fr)`);
        totalMinWidth += DAY_COL_MIN_W;
      } else {
        colTracks.push(`minmax(${EMPTY_DAY_MIN_W}px, 0.5fr)`);
        totalMinWidth += EMPTY_DAY_MIN_W;
      }
    });

    // One hue per course: position of the cleaned code in the sorted list of unique codes, mod 8
    const uniqueCodes = Array.from(new Set(
      sessions.filter(Boolean).map(s => timetableCleanSingleCourseCode(s.courseCode))
    )).sort();
    const colorIndexFor = code => Math.max(0, uniqueCodes.indexOf(code)) % 8;

    function getVerticalTop(h, m) {
      const fraction = Math.min(60, Math.max(0, m || 0)) / 60;
      if (h < minHour) return 0;
      if (h >= maxHour) return totalHeight;
      return Math.round(hourTops[h] + fraction * hourHeights[h]);
    }

    gridEl.className = 'timetable-grid timetable-vertical-grid' + (timetableIsOnePageMode ? ' is-one-page-grid' : '');
    gridEl.style.gridTemplateColumns = colTracks.join(' ');
    gridEl.style.gridTemplateRows = 'none';
    gridEl.style.minWidth = `${totalMinWidth}px`;

    let html = '';

    // Row 1, Col 1: Corner Header Cell
    const timeMytVertText = getTimetableText('timetable', 'timeMyt', 'TIME (MYT)');
    html += `
      <div class="tt-header-cell tt-corner-cell" style="grid-column: 1; grid-row: 1;">
        <span class="tt-corner-tz">UTC+8</span>
        <span class="tt-corner-label">${esc(timeMytVertText)}</span>
      </div>
    `;

    // Row 1, Col 2..N: Day Headers (pure days of week, with Today highlighted)
    activeDayIndices.forEach((dIdx, colOffset) => {
      const col = colOffset + 2;
      const dayName = DAY_NAMES[dIdx];
      const isToday = (dIdx === todayDayIndex);
      const isLastDay = (colOffset === activeDayIndices.length - 1);
      const todayClass = isToday ? ' is-today' : '';
      const lastClass = isLastDay ? ' is-last-day' : '';
      const headerContent = isToday
        ? `<span class="tt-today-indicator">●</span> ${esc(dayName)}`
        : esc(dayName);

      html += `
        <div class="tt-header-cell tt-day-header-cell${todayClass}${lastClass}" style="grid-column: ${col}; grid-row: 1;">
          ${headerContent}
        </div>
      `;
    });

    // Row 2, Col 1: Left Time Track Column (labels sit on their hour line)
    html += `
      <div class="tt-time-track" style="grid-column: 1; grid-row: 2; height: ${totalHeight}px;">
    `;
    for (let h = minHour; h < maxHour; h++) {
      html += `
        <div class="tt-time-cell" data-hour="${h}" style="height: ${hourHeights[h]}px;">
          <span class="tt-time-text">${pad(h)}:00</span>
        </div>
      `;
    }
    html += `</div>`;

    // Row 2, Col 2..N: Day Columns
    activeDayIndices.forEach((dIdx, colOffset) => {
      const col = colOffset + 2;
      const isToday = (dIdx === todayDayIndex);
      const isLastDay = (colOffset === activeDayIndices.length - 1);
      const todayClass = isToday ? ' is-today' : '';
      const lastClass = isLastDay ? ' is-last-day' : '';
      const daySess = sessions.filter(s => s.dayIndex === dIdx);

      // Cards fade on days that are not teaching days (breaks, exams, iFest); dates outside the table are normal
      let isOffDay = false;
      if (typeof UmAcademicCalendar !== 'undefined') {
        const colDate = new Date(weekMonday.getFullYear(), weekMonday.getMonth(), weekMonday.getDate() + (dIdx === 0 ? 6 : dIdx - 1));
        const colCal = UmAcademicCalendar.on(colDate);
        isOffDay = Boolean(colCal) && colCal.kind !== 'teaching';
      }

      html += `
        <div class="tt-day-column${todayClass}${lastClass}" data-day-index="${dIdx}" style="grid-column: ${col}; grid-row: 2; height: ${totalHeight}px;">
      `;

      // Background hourly grid lines
      for (let h = minHour; h < maxHour; h++) {
        html += `<div class="tt-grid-hour-line" style="height: ${hourHeights[h]}px;"></div>`;
      }

      if (daySess.length > 0) {
        const packed = timetableComputeSessionColumns(daySess);

        packed.forEach(s => {
          const isLiveNow = !isOffDay && isSessionLiveNow(dIdx, s.startHour, s.startMin, s.endHour, s.endMin);
          const liveClass = isLiveNow ? ' is-live-session' : '';
          const offDayClass = isOffDay ? ' is-off-day' : '';
          const isNarrowCard = s._totalCols > 1;
          const liveBadgeHtml = isLiveNow
            ? (isNarrowCard ? '<span class="tt-live-pill" title="LIVE" aria-label="LIVE">●</span>' : '<span class="tt-live-pill">● LIVE</span>')
            : '';

          const startTop = getVerticalTop(s.startHour, s.startMin);
          const endTop = getVerticalTop(s.endHour, s.endMin);
          const slotPx = endTop - startTop;
          const topPx = startTop + 4;
          // Never taller than its slot: the 26px floor shrinks for very short sessions
          const heightPx = Math.min(Math.max(Math.min(26, slotPx - 4), slotPx - 8, 8), Math.max(slotPx - 2, 4));
          const durMinutes = (s.endHour * 60 + (s.endMin || 0)) - (s.startHour * 60 + (s.startMin || 0));
          // Header only below 40 minutes; use compact one-line layout only when height < 84px (or narrow non-tall)
          const isShort = durMinutes < 40;
          const isTall = heightPx >= 120;
          const showTitle = heightPx >= 58;
          const isCompact = !isShort && (heightPx < 84 || (isNarrowCard && !isTall));
          const sizeClass = (isShort ? ' is-short' : '') + (isCompact ? ' is-compact' : '') + (isTall ? ' is-tall' : '') + (isNarrowCard ? ' is-narrow' : '') + (s._totalCols >= 3 ? ' is-very-narrow' : '');

          let posStyle = '';
          if (s._totalCols > 1) {
            const colW = 100 / s._totalCols;
            const left = s._colIndex * colW;
            posStyle = `left: calc(${left}% + 4px); width: calc(${colW}% - 8px);`;
          } else {
            posStyle = 'left: 5px; width: calc(100% - 10px);';
          }

          const cleanCode = timetableCleanSingleCourseCode(s.courseCode);
          const colorClass = ` tt-color-${colorIndexFor(cleanCode)}`;
          const hasVenue = Boolean(s.venue && s.venue.trim().length > 0);
          const acronym = getSessionAcronym(s.courseName, s.courseCode);
          const acronymHtml = acronym ? `<span class="tt-code-dot">·</span><span class="tt-code-acronym">${esc(acronym)}</span>` : '';
          const isOnlineV = /online|zoom|teams|google meet|meet|webex/i.test(s.venue || '');
          const venueIconSvgV = getVenueIconSvg(isOnlineV);

          const startTimeVal = `${pad(s.startHour)}:${pad(s.startMin)}`;
          const endTimeVal = `${pad(s.endHour)}:${pad(s.endMin)}`;
          const rawStartTimeVal = `${pad(s.rawStartHour)}:${pad(s.rawStartMin)}`;
          const rawEndTimeVal = `${pad(s.rawEndHour)}:${pad(s.rawEndMin)}`;

          const cardTitleTipV = `${cleanCode} ${s.courseName}, ${s.typeLabel}, ${s.occ}, ${s.timeStr}${hasVenue ? ', ' + s.venue : ''}. Click to edit`;

          let bodyHtml = '';
          if (isShort) {
            bodyHtml = '';
          } else if (isCompact) {
            const metaText = [s.timeStr, hasVenue ? s.venue : '', s.occ].filter(Boolean).join(' · ');
            bodyHtml = `${showTitle ? `
              <div class="tt-card-title">${esc(s.courseName)}</div>` : ''}
              <div class="tt-card-meta">${esc(metaText)}</div>`;
          } else {
            bodyHtml = `
              <div class="tt-card-title">${esc(s.courseName)}</div>
              <div class="tt-time-range">${esc(s.timeStr)}</div>
              ${hasVenue ? `<div class="tt-venue">${venueIconSvgV}<span class="tt-venue-text">${esc(s.venue)}</span></div>` : ''}
              <div class="tt-card-subtitle">${esc(s.occ)}</div>`;
          }

          html += `
            <div class="tt-session-card${colorClass}${sizeClass}${liveClass}${offDayClass}"
                 data-session-key="${esc(s.key)}"
                 data-fallback-key="${esc(s.fallbackKey)}"
                 data-is-manual="${s.isManual ? '1' : '0'}"
                 data-manual-id="${esc(s.manualId || '')}"
                 data-course-code="${esc(s.courseCode)}"
                 data-course-name="${esc(s.courseName)}"
                 data-type-label="${esc(s.typeLabel)}"
                 data-occ="${esc(s.occ)}"
                 data-day-name="${esc(s.dayName)}"
                 data-time-str="${esc(s.timeStr)}"
                 data-raw-time-str="${esc(s.rawTimeStr)}"
                 data-start-time="${startTimeVal}"
                 data-end-time="${endTimeVal}"
                 data-raw-start-time="${rawStartTimeVal}"
                 data-raw-end-time="${rawEndTimeVal}"
                 data-is-custom-time="${s.isCustomTime ? '1' : '0'}"
                 data-venue="${esc(s.venue || '')}"
                 title="${esc(cardTitleTipV)}"
                 style="top: ${topPx}px; height: ${heightPx}px; ${posStyle}">
              <div class="tt-card-header">
                <div class="tt-card-code-badge">
                  <span class="tt-code">${esc(cleanCode)}</span>${acronymHtml}
                </div>
                <span class="tt-type-tag">${esc(s.typeLabel)}</span>
                ${liveBadgeHtml}
              </div>${bodyHtml}
            </div>
          `;
        });
      }

      html += `</div>`;
    });

    // Real-Time Timetable Tracker Overlay
    html += `
      <div class="tt-live-tracker-overlay vertical" style="grid-column: 1 / -1; grid-row: 2; height: ${totalHeight}px;">
        <div id="tt-vertical-live-tracker" class="tt-live-tracker vertical">
          <div class="tt-tracker-badge vertical">
            <span class="tt-tracker-time">--:--</span>
          </div>
          <div class="tt-tracker-line vertical"></div>
          <div class="tt-tracker-pulse-dot vertical"></div>
        </div>
      </div>
    `;

    gridEl.innerHTML = html;
  }

  // Shows today's non-teaching period (break, revision, exams, orientation, iFest) above the grid
  function timetableRenderPeriodBanner() {
    const el = document.getElementById('tt-period-banner');
    if (!el) return;
    const today = new Date();
    const cal = (typeof UmAcademicCalendar !== 'undefined') ? UmAcademicCalendar.on(today) : null;
    if (!cal || cal.kind === 'teaching') {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }

    const esc = getSafeEscapeHtml();
    const locale = currentLang === 'zh' ? 'zh-CN' : (currentLang === 'bm' ? 'ms-MY' : 'en-GB');
    const fmt = d => (d instanceof Date)
      ? d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })
      : '';

    let nameKey = '';
    let sentence = '';
    if (cal.kind === 'mid-break') {
      nameKey = 'periodMidBreak';
      const next = UmAcademicCalendar.nextTeachingDay(today);
      if (next) sentence = t('timetable', 'bannerResume', { date: fmt(next) });
    } else if (cal.kind === 'semester-break') {
      nameKey = 'periodSemBreak';
      const nextSem = UmAcademicCalendar.nextSemesterInfo(today);
      if (nextSem) sentence = t('timetable', nextSem.semester === 'II' ? 'bannerNextSem' : 'bannerNextSemI', { date: fmt(nextSem.start) });
    } else if (cal.kind === 'revision') {
      nameKey = 'periodRevision';
      const range = UmAcademicCalendar.examRange(cal.semester);
      if (range) sentence = t('timetable', 'bannerExamsStart', { date: fmt(range.start) });
    } else if (cal.kind === 'exams') {
      nameKey = 'periodExams';
      const range = UmAcademicCalendar.examRange(cal.semester);
      if (range) sentence = t('timetable', 'bannerExamsRange', { start: fmt(range.start), end: fmt(range.end) });
    } else if (cal.kind === 'orientation') {
      nameKey = 'periodOrientation';
      const next = UmAcademicCalendar.nextTeachingDay(today);
      if (next) sentence = t('timetable', 'bannerLecturesStart', { date: fmt(next) });
    } else if (cal.kind === 'no-classes') {
      nameKey = 'periodIfest';
      sentence = t('timetable', 'bannerIfest', { start: fmt(cal.periodStart), end: fmt(cal.periodEnd) });
    } else {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }

    const icon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
    el.innerHTML = `${icon}<span><strong>${esc(t('timetable', nameKey))}</strong>${sentence ? ' ' + esc(sentence) : ''}</span>`;
    el.hidden = false;
  }

  function isSessionLiveNow(dayIndex, startH, startM, endH, endM) {
    const now = new Date();
    if (now.getDay() !== dayIndex) return false;
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const startMins = startH * 60 + (startM || 0);
    const endMins = endH * 60 + (endM || 0);
    return nowMins >= startMins && nowMins < endMins;
  }

  function updateVerticalTracker(gridEl) {
    const tracker = gridEl.querySelector('#tt-vertical-live-tracker');
    if (!tracker) return;

    const now = new Date();
    const nowH = now.getHours();
    const nowM = now.getMinutes();
    const pad = n => String(n).padStart(2, '0');
    const timeStr = `${pad(nowH)}:${pad(nowM)}`;

    const timeSpan = tracker.querySelector('.tt-tracker-time');
    if (timeSpan) timeSpan.textContent = timeStr;

    const hourCell = gridEl.querySelector(`.tt-time-cell[data-hour="${nowH}"]`);
    if (!hourCell) {
      tracker.style.display = 'none';
      return;
    }

    const topPx = Math.round(hourCell.offsetTop + (nowM / 60) * hourCell.offsetHeight);
    tracker.style.top = `${topPx}px`;
    tracker.style.display = 'block';

    const dot = tracker.querySelector('.tt-tracker-pulse-dot');
    if (dot) {
      const todayCol = gridEl.querySelector('.tt-day-column.is-today');
      if (todayCol && todayCol.offsetLeft > 0) {
        dot.style.left = `${todayCol.offsetLeft}px`;
        dot.style.display = 'block';
      } else {
        dot.style.display = 'none';
      }
    }
  }

  function timetableUpdateLiveTimeTracker() {
    const gridEl = document.getElementById('timetable-grid');
    if (!gridEl) return;
    updateVerticalTracker(gridEl);
  }

  function startLiveTimeTracker() {
    if (liveTrackerTimer) {
      clearInterval(liveTrackerTimer);
      liveTrackerTimer = null;
    }
    timetableUpdateLiveTimeTracker();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => timetableUpdateLiveTimeTracker());
    }
    // Update every 30s to stay synchronized with real-time clock
    liveTrackerTimer = setInterval(timetableUpdateLiveTimeTracker, 30000);
  }
