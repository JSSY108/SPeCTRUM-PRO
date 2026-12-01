// Moved from popup/modules/timetable.js (IIFE) in the file split; edit it here.
'use strict';

  function updateLayoutSwitchUI() {
    const btnVert = document.getElementById('btn-tt-vertical');
    const btnHoriz = document.getElementById('btn-tt-horizontal');
    if (btnVert) btnVert.classList.toggle('active', timetableCurrentTimetableLayout === 'vertical');
    if (btnHoriz) btnHoriz.classList.toggle('active', timetableCurrentTimetableLayout === 'horizontal');
  }

  function timetableSetTimetableLayout(layout) {
    timetableCurrentTimetableLayout = (layout === 'horizontal') ? 'horizontal' : 'vertical';
    try {
      localStorage.setItem('spectrum_pro_timetable_layout', timetableCurrentTimetableLayout);
    } catch (e) { }
    updateLayoutSwitchUI();
    timetableRenderTimetableMode();
  }

  function getEditorialGapLabel(startH, endH) {
    // Return empty string to keep gap cells completely clean and uncluttered
    return '';
  }

  function updateOnePageButtonUI() {
    const btn = document.getElementById('btn-tt-one-page');
    if (!btn) return;
    btn.classList.toggle('active', timetableIsOnePageMode);
    btn.setAttribute('aria-pressed', timetableIsOnePageMode ? 'true' : 'false');
    const labelSpan = document.getElementById('btn-tt-one-page-label');
    if (labelSpan) {
      labelSpan.textContent = getTimetableText('timetable', 'onePage', '1 Page');
    }
    btn.title = timetableIsOnePageMode
      ? 'Switch to Standard Scroll View'
      : 'Fit full timetable to 1 page without scrolling';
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
      const ro = new ResizeObserver(() => {
        timetableApplyOnePageScaling();
        timetableUpdateLiveTimeTracker();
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
        return;
      }

      // Extension Compact Mode (Non-One-Page):
      // Proportional 50% scale of the entire timetable canvas.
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

      const minW = parseInt(grid.style.minWidth, 10) || 1000;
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
    const availH = Math.max(200, clientH - 16);

    const isVertical = grid.classList.contains('timetable-vertical-grid');
    const naturalW = Math.max(grid.scrollWidth, grid.offsetWidth, 700);
    const naturalH = Math.max(grid.scrollHeight, grid.offsetHeight, 380);

    let scale;
    let targetBaseW;

    if (isVertical) {
      // In vertical layout, all hours (rows) must fit within availH.
      // Minimum base width is determined by day columns + time header.
      const minBaseW = parseInt(grid.style.minWidth, 10) || 1000;
      const scaleY = availH / naturalH;
      const scaleX = availW / minBaseW;
      scale = Math.min(scaleX, scaleY, 1.0);

      // Expand base width so that after scaling down, the grid spans the full available width
      // preventing the 'narrow centered column' artifact while ensuring true proportional scaling.
      targetBaseW = Math.max(minBaseW, Math.round(availW / Math.max(scale, 0.05)));
    } else {
      // In horizontal layout, width (time hours) is the main constraint
      const scaleX = availW / naturalW;
      const scaleY = availH / naturalH;
      scale = Math.min(scaleX, scaleY, 1.0);
      targetBaseW = naturalW;
    }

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
  }

  function renderHorizontalGrid(gridEl, sessions) {
    const esc = getSafeEscapeHtml();
    const DAY_NAMES = getTimetableDayNames();
    // Always include Monday to Saturday (days 1..6)
    const activeDayIndices = [1, 2, 3, 4, 5, 6];
    if (sessions.some(s => s.dayIndex === 0)) activeDayIndices.push(0);

    const todayDayIndex = new Date().getDay();

    let minHour = 8;
    let maxHour = 18;
    sessions.forEach(s => {
      if (!s) return;
      if (typeof s.startHour === 'number' && !isNaN(s.startHour) && s.startHour < minHour) minHour = s.startHour;
      if (typeof s.endHour === 'number' && !isNaN(s.endHour) && s.endHour > maxHour) maxHour = s.endHour;
      if (s.endMin > 0 && typeof s.endHour === 'number' && !isNaN(s.endHour) && s.endHour >= maxHour) maxHour = s.endHour + 1;
    });
    const totalCols = maxHour - minHour;
    const pad = n => String(n).padStart(2, '0');

    // Dynamically read horizontal column width & row height from CSS tuning dashboard
    let horizColWidth = timetableIsOnePageMode ? 136 : 196;
    let horizRowHeight = timetableIsOnePageMode ? 78 : 98;
    try {
      if (typeof document !== 'undefined') {
        const rootStyle = getComputedStyle(document.documentElement);
        const gridStyle = getComputedStyle(gridEl);
        if (!timetableIsOnePageMode) {
          const colVal = parseInt(rootStyle.getPropertyValue('--tt-horiz-col-width') || gridStyle.getPropertyValue('--tt-horiz-col-width'), 10);
          if (!isNaN(colVal) && colVal >= 80 && colVal <= 400) {
            horizColWidth = colVal;
          }
          const rowVal = parseInt(rootStyle.getPropertyValue('--tt-horiz-row-height') || gridStyle.getPropertyValue('--tt-horiz-row-height'), 10);
          if (!isNaN(rowVal) && rowVal >= 40 && rowVal <= 300) {
            horizRowHeight = rowVal;
          }
        }
      }
    } catch (e) { }

    // Any day without a single course scheduled (e.g. Friday, Saturday) takes half a row height (weight 0.5)!
    const hasDaySession = dIdx => sessions.some(s => s.dayIndex === dIdx);
    const isDayHalf = dIdx => !hasDaySession(dIdx);
    const rowTracks = ['38px'];
    activeDayIndices.forEach(dIdx => {
      if (isDayHalf(dIdx)) {
        rowTracks.push(`minmax(${Math.round(horizRowHeight * 0.45)}px, 0.5fr)`);
      } else {
        rowTracks.push(`minmax(${horizRowHeight}px, 1fr)`);
      }
    });

    // Any hour without a single course across the week takes half a column width (0.45x)!
    const isHourHalf = h => !sessions.some(s => {
      if (!s) return false;
      const sStart = (typeof s.startHour === 'number') ? s.startHour + (s.startMin || 0) / 60 : 0;
      const sEnd = (typeof s.endHour === 'number') ? s.endHour + (s.endMin || 0) / 60 : 0;
      return sStart < (h + 1) && sEnd > h;
    });

    const colTracks = [];
    let totalColWidth = 0;
    for (let h = minHour; h < maxHour; h++) {
      if (isHourHalf(h)) {
        const cW = Math.round(horizColWidth * 0.45);
        colTracks.push(`minmax(${cW}px, 0.45fr)`);
        totalColWidth += cW;
      } else {
        colTracks.push(`minmax(${horizColWidth}px, 1fr)`);
        totalColWidth += horizColWidth;
      }
    }

    gridEl.className = 'timetable-grid timetable-horizontal-grid' + (timetableIsOnePageMode ? ' is-one-page-grid' : '');
    const dayColWidth = timetableIsOnePageMode ? 84 : 98;
    gridEl.style.gridTemplateColumns = `${dayColWidth}px ${colTracks.join(' ')}`;
    gridEl.style.gridTemplateRows = rowTracks.join(' ');
    gridEl.style.minWidth = `${dayColWidth + totalColWidth}px`;

    let html = '';

    // Corner Header Cell (Row 1, Col 1)
    const acadWkText = getTimetableText('timetable', 'academicWk', 'ACADEMIC WK');
    const timeMytText = getTimetableText('timetable', 'timeMyt', 'TIME (MYT)');
    html += `
      <div class="tt-header-cell tt-corner-cell" style="grid-column: 1; grid-row: 1;">
        <div class="tt-corner-acad-wk" style="font-size: 8.5px; font-weight: 800; letter-spacing: 0.8px;">${esc(acadWkText)}</div>
        <div class="tt-corner-time-myt" style="font-size: 8px; font-weight: 600; margin-top: 1px;">${esc(timeMytText)}</div>
      </div>
    `;

    // Time Columns Header (Row 1, Col 2..N)
    for (let h = minHour; h < maxHour; h++) {
      const colIdx = (h - minHour) + 2;
      const halfClass = isHourHalf(h) ? ' is-half-hour' : '';
      html += `
        <div class="tt-header-cell tt-time-col-header${halfClass}" data-hour="${h}" style="grid-column: ${colIdx}; grid-row: 1;">
          <span class="tt-time-top">${pad(h)}:00</span>
          <span class="tt-time-bot">${pad(h + 1)}:00</span>
        </div>
      `;
    }

    // Day Rows (Row 2..N)
    activeDayIndices.forEach((dIdx, dayRowOffset) => {
      const rowNum = dayRowOffset + 2;
      const dayName = DAY_NAMES[dIdx];
      const isToday = (dIdx === todayDayIndex);
      const isHalf = isDayHalf(dIdx);
      const todayClass = isToday ? ' is-today' : '';
      const halfClass = isHalf ? ' is-half-row' : '';
      const daySess = sessions.filter(s => s.dayIndex === dIdx);

      // Day Label Cell (Col 1)
      html += `
        <div class="tt-day-label-cell${todayClass}${halfClass}" data-day-index="${dIdx}" style="grid-column: 1; grid-row: ${rowNum};">
          <div class="tt-day-name">${isToday ? `<span class="tt-today-indicator">●</span> ${dayName}` : dayName}</div>
        </div>
      `;

      if (daySess.length === 0) {
        html += `
          <div class="tt-empty-day-banner${halfClass}" style="grid-column: 2 / ${totalCols + 2}; grid-row: ${rowNum};"></div>
        `;
      } else {
        const occupied = new Array(totalCols).fill(false);

        daySess.forEach(s => {
          const isLiveNow = isSessionLiveNow(dIdx, s.startHour, s.startMin, s.endHour, s.endMin);
          const liveClass = isLiveNow ? ' is-live-session' : '';
          const liveBadgeHtml = isLiveNow ? '<span class="tt-live-pill">● LIVE</span>' : '';

          const startCol = Math.max(2, (s.startHour - minHour) + 2);
          const endCol = Math.min(totalCols + 2, Math.max(startCol + 1, (s.endHour - minHour) + (s.endMin > 0 ? 1 : 0) + 2));

          const startIdx = Math.max(0, s.startHour - minHour);
          const endIdx = Math.min(totalCols, (s.endHour - minHour) + (s.endMin > 0 ? 1 : 0));
          for (let i = startIdx; i < endIdx; i++) occupied[i] = true;

          const hasVenue = Boolean(s.venue && s.venue.trim().length > 0);
          const venuePlaceholder = getTimetableText('timetable', 'venuePlaceholder', '+ Add Location');
          const acronym = getSessionAcronym(s.courseName, s.courseCode);
          const acronymHtml = acronym ? `<span class="tt-code-dot">·</span><span class="tt-code-acronym">${esc(acronym)}</span>` : '';
          const isOnlineH = /online|zoom|teams|google meet|meet|webex/i.test(s.venue || '');
          const venueIconSvgH = getVenueIconSvg(isOnlineH);
          const venueHtml = hasVenue
            ? `<span class="tt-venue" title="${esc(s.venue)}">${venueIconSvgH} ${esc(s.venue)}</span>`
            : `<span class="tt-venue tt-venue-empty"></span>`;

          const startTimeVal = `${pad(s.startHour)}:${pad(s.startMin)}`;
          const endTimeVal = `${pad(s.endHour)}:${pad(s.endMin)}`;
          const rawStartTimeVal = `${pad(s.rawStartHour)}:${pad(s.rawStartMin)}`;
          const rawEndTimeVal = `${pad(s.rawEndHour)}:${pad(s.rawEndMin)}`;

          const cardTitleTip = s.isManual ? 'Click to edit or delete manual class' : 'Click to edit or delete class session';

          html += `
            <div class="tt-session-card${liveClass}"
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
                 title="${cardTitleTip}"
                 style="grid-column: ${startCol} / ${endCol}; grid-row: ${rowNum};">
              <div class="tt-card-header">
                <div class="tt-card-code-badge">
                  <span class="tt-code">${esc(timetableCleanSingleCourseCode(s.courseCode))}</span>
                  ${acronymHtml}
                  <span class="tt-type-tag">${esc(s.typeLabel)}</span>
                  ${liveBadgeHtml}
                </div>
                <span class="tt-time-range">${esc(s.timeStr)}</span>
              </div>
              <div class="tt-card-subtitle">${esc(s.occ)}</div>
              <div class="tt-card-title" title="${esc(s.courseName)}">${esc(s.courseName)}</div>
              <div class="tt-card-footer">
                ${venueHtml}
                <span class="tt-card-dur">${esc(s.durText)}</span>
              </div>
            </div>
          `;
        });

        // Fill remaining empty gaps
        let gapStart = null;
        for (let i = 0; i <= totalCols; i++) {
          if (i < totalCols && !occupied[i]) {
            if (gapStart === null) gapStart = i;
          } else {
            if (gapStart !== null) {
              const gStartCol = gapStart + 2;
              const gEndCol = i + 2;
              const gStartH = gapStart + minHour;
              const gEndH = i + minHour;
              const label = getEditorialGapLabel(gStartH, gEndH);

              html += `
                <div class="tt-gap-cell" style="grid-column: ${gStartCol} / ${gEndCol}; grid-row: ${rowNum};">
                  ${label}
                </div>
              `;
              gapStart = null;
            }
          }
        }
      }
    });

    // Real-Time Timetable Tracker Overlay (Horizontal Layout)
    html += `
      <div class="tt-live-tracker-overlay horizontal" style="grid-column: 1 / -1; grid-row: 1 / -1;">
        <div id="tt-horizontal-live-tracker" class="tt-live-tracker horizontal">
          <div class="tt-tracker-badge horizontal">
            <span class="tt-tracker-time">--:--</span>
          </div>
          <div class="tt-tracker-line horizontal"></div>
          <div class="tt-tracker-pulse-dot horizontal"></div>
        </div>
      </div>
    `;

    gridEl.innerHTML = html;
  }

  function renderVerticalGrid(gridEl, sessions) {
    const esc = getSafeEscapeHtml();
    const DAY_NAMES = getTimetableDayNames();
    // Always include Monday to Saturday (days 1..6)
    const activeDayIndices = [1, 2, 3, 4, 5, 6];
    if (sessions.some(s => s.dayIndex === 0)) activeDayIndices.push(0);

    const todayDayIndex = new Date().getDay();

    let minHour = 8;
    let maxHour = 18;
    sessions.forEach(s => {
      if (!s) return;
      if (typeof s.startHour === 'number' && !isNaN(s.startHour) && s.startHour < minHour) minHour = s.startHour;
      if (typeof s.endHour === 'number' && !isNaN(s.endHour) && s.endHour > maxHour) maxHour = s.endHour;
      if (s.endMin > 0 && typeof s.endHour === 'number' && !isNaN(s.endHour) && s.endHour >= maxHour) maxHour = s.endHour + 1;
    });

    let hourHeight = 115;
    try {
      if (typeof document !== 'undefined') {
        const rootVal = getComputedStyle(document.documentElement).getPropertyValue('--tt-hour-row-height') ||
          getComputedStyle(gridEl).getPropertyValue('--tt-hour-row-height');
        const parsed = parseInt(rootVal, 10);
        if (!isNaN(parsed) && parsed >= 60 && parsed <= 300) {
          hourHeight = parsed;
        }
      }
    } catch (e) { }

    const totalHours = maxHour - minHour;
    const HOUR_HEIGHT = hourHeight;
    const pad = n => String(n).padStart(2, '0');

    // Any day without a single course scheduled (e.g. Friday, Saturday) takes half a cell (0.5fr)!
    const hasDaySession = dIdx => sessions.some(s => s.dayIndex === dIdx);
    const isDayHalf = dIdx => !hasDaySession(dIdx);
    const colTracks = activeDayIndices.map(dIdx => {
      const isHalf = isDayHalf(dIdx);
      return isHalf ? 'minmax(95px, 0.5fr)' : 'minmax(185px, 1fr)';
    });
    const totalMinWidth = 75 + activeDayIndices.reduce((sum, dIdx) => {
      return sum + (isDayHalf(dIdx) ? 95 : 185);
    }, 0);

    // Any hour without a single course across the week takes half cell height (0.45x)!
    const isHourHalf = h => !sessions.some(s => {
      if (!s) return false;
      const sStart = (typeof s.startHour === 'number') ? s.startHour + (s.startMin || 0) / 60 : 0;
      const sEnd = (typeof s.endHour === 'number') ? s.endHour + (s.endMin || 0) / 60 : 0;
      return sStart < (h + 1) && sEnd > h;
    });

    const hourHeights = {};
    let totalHeight = 0;
    for (let h = minHour; h < maxHour; h++) {
      const hH = isHourHalf(h) ? Math.round(HOUR_HEIGHT * 0.45) : HOUR_HEIGHT;
      hourHeights[h] = hH;
      totalHeight += hH;
    }

    function getVerticalTop(h, m) {
      let top = 0;
      for (let hr = minHour; hr < h && hr < maxHour; hr++) {
        top += hourHeights[hr];
      }
      if (h < maxHour) {
        const fraction = Math.min(60, Math.max(0, m || 0)) / 60;
        top += Math.round(fraction * hourHeights[h]);
      }
      return top;
    }

    gridEl.className = 'timetable-grid timetable-vertical-grid' + (timetableIsOnePageMode ? ' is-one-page-grid' : '');
    gridEl.style.gridTemplateColumns = `75px ${colTracks.join(' ')}`;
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
      const isHalf = isDayHalf(dIdx);
      const todayClass = isToday ? ' is-today' : '';
      const halfClass = isHalf ? ' is-half-cell' : '';
      const headerContent = isToday
        ? `<span class="tt-today-indicator">●</span> ${dayName}`
        : dayName;

      html += `
        <div class="tt-header-cell tt-day-header-cell${todayClass}${halfClass}" style="grid-column: ${col}; grid-row: 1;">
          ${headerContent}
        </div>
      `;
    });

    // Row 2, Col 1: Left Time Track Column
    html += `
      <div class="tt-time-track" style="grid-column: 1; grid-row: 2; height: ${totalHeight}px;">
    `;
    for (let h = minHour; h < maxHour; h++) {
      const isHalf = isHourHalf(h);
      const halfClass = isHalf ? ' is-half-hour' : '';
      html += `
        <div class="tt-time-cell${halfClass}" data-hour="${h}" style="height: ${hourHeights[h]}px;">
          <span class="tt-time-text">${pad(h)}:00</span>
        </div>
      `;
    }
    html += `</div>`;

    // Row 2, Col 2..N: Day Columns
    activeDayIndices.forEach((dIdx, colOffset) => {
      const col = colOffset + 2;
      const isHalf = isDayHalf(dIdx);
      const halfClass = isHalf ? ' is-half-cell' : '';
      const isToday = (dIdx === todayDayIndex);
      const todayClass = isToday ? ' is-today' : '';
      const daySess = sessions.filter(s => s.dayIndex === dIdx);

      html += `
        <div class="tt-day-column${halfClass}${todayClass}" data-day-index="${dIdx}" style="grid-column: ${col}; grid-row: 2; height: ${totalHeight}px;">
      `;

      // Background hourly grid lines
      for (let h = minHour; h < maxHour; h++) {
        const isHalf = isHourHalf(h);
        const halfClass = isHalf ? ' is-half-hour' : '';
        html += `<div class="tt-grid-hour-line${halfClass}" style="height: ${hourHeights[h]}px;"></div>`;
      }

      if (daySess.length === 0) {
        // Empty day column: keep clean without watermark text
      } else {
        const packed = timetableComputeSessionColumns(daySess);

        packed.forEach(s => {
          const isLiveNow = isSessionLiveNow(dIdx, s.startHour, s.startMin, s.endHour, s.endMin);
          const liveClass = isLiveNow ? ' is-live-session' : '';
          const liveBadgeHtml = isLiveNow ? '<span class="tt-live-pill">● LIVE</span>' : '';

          const startTop = getVerticalTop(s.startHour, s.startMin);
          const endTop = getVerticalTop(s.endHour, s.endMin);
          const topPx = startTop + 4;
          const heightPx = Math.max(48, endTop - startTop - 8);
          const isCompact = s.durHours < 1.5;
          const compactClass = isCompact ? ' is-compact' : '';

          let posStyle = '';
          if (s._totalCols > 1) {
            const colW = 100 / s._totalCols;
            const left = s._colIndex * colW;
            posStyle = `left: calc(${left}% + 4px); width: calc(${colW}% - 8px);`;
          } else {
            posStyle = 'left: 6px; width: calc(100% - 12px);';
          }

          const hasVenue = Boolean(s.venue && s.venue.trim().length > 0);
          const acronym = getSessionAcronym(s.courseName, s.courseCode);
          const acronymHtml = acronym ? `<span class="tt-code-dot">·</span><span class="tt-code-acronym">${esc(acronym)}</span>` : '';
          const subtitleText = esc(s.occ);
          const venuePlaceholder = getTimetableText('timetable', 'venuePlaceholder', '+ Add Location');
          const isOnlineV = /online|zoom|teams|google meet|meet|webex/i.test(s.venue || '');
          const venueIconSvgV = getVenueIconSvg(isOnlineV);
          const venueHtml = hasVenue
            ? `<span class="tt-venue" title="${esc(s.venue)}">${venueIconSvgV} ${esc(s.venue)}</span>`
            : `<span class="tt-venue tt-venue-empty"></span>`;

          const startTimeVal = `${pad(s.startHour)}:${pad(s.startMin)}`;
          const endTimeVal = `${pad(s.endHour)}:${pad(s.endMin)}`;
          const rawStartTimeVal = `${pad(s.rawStartHour)}:${pad(s.rawStartMin)}`;
          const rawEndTimeVal = `${pad(s.rawEndHour)}:${pad(s.rawEndMin)}`;

          const cardTitleTipV = s.isManual ? 'Click to edit or delete manual class' : 'Click to edit or delete class session';

          html += `
            <div class="tt-session-card${compactClass}${liveClass}"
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
                 title="${cardTitleTipV}"
                 style="top: ${topPx}px; height: ${heightPx}px; ${posStyle}">
              <div class="tt-card-header">
                <div class="tt-card-code-badge">
                  <span class="tt-code">${esc(timetableCleanSingleCourseCode(s.courseCode))}</span>
                  ${acronymHtml}
                  ${isCompact ? `<span class="tt-card-occ-inline">${subtitleText}</span>` : ''}
                  ${liveBadgeHtml}
                </div>
                <span class="tt-type-tag">${esc(s.typeLabel)}</span>
              </div>
              <div class="tt-card-title" title="${esc(s.courseName)}">${esc(s.courseName)}</div>
              ${isCompact ? '' : `<div class="tt-card-subtitle">${subtitleText}</div>`}
              <div class="tt-card-footer">
                ${venueHtml}
                <span class="tt-time-range">${esc(s.timeStr)}</span>
              </div>
            </div>
          `;
        });
      }

      html += `</div>`;
    });

    // Real-Time Timetable Tracker Overlay (Vertical Layout)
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

  function updateHorizontalTracker(gridEl) {
    const tracker = gridEl.querySelector('#tt-horizontal-live-tracker');
    if (!tracker) return;

    const now = new Date();
    const nowH = now.getHours();
    const nowM = now.getMinutes();
    const pad = n => String(n).padStart(2, '0');
    const timeStr = `${pad(nowH)}:${pad(nowM)}`;

    const timeSpan = tracker.querySelector('.tt-tracker-time');
    if (timeSpan) timeSpan.textContent = timeStr;

    const colEl = gridEl.querySelector(`.tt-time-col-header[data-hour="${nowH}"]`);
    if (!colEl) {
      tracker.style.display = 'none';
      return;
    }

    const leftPx = Math.round(colEl.offsetLeft + (nowM / 60) * colEl.offsetWidth);
    tracker.style.left = `${leftPx}px`;
    tracker.style.display = 'block';

    const dot = tracker.querySelector('.tt-tracker-pulse-dot');
    if (dot) {
      const todayRow = gridEl.querySelector('.tt-day-label-cell.is-today');
      if (todayRow && todayRow.offsetTop > 0) {
        dot.style.top = `${todayRow.offsetTop}px`;
        dot.style.display = 'block';
      } else {
        dot.style.display = 'none';
      }
    }
  }

  function timetableUpdateLiveTimeTracker() {
    const gridEl = document.getElementById('timetable-grid');
    if (!gridEl) return;
    if (timetableCurrentTimetableLayout === 'horizontal') {
      updateHorizontalTracker(gridEl);
    } else {
      updateVerticalTracker(gridEl);
    }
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
