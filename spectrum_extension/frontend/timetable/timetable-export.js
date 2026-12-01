// Moved from popup/modules/timetable.js (IIFE) in the file split; edit it here.
'use strict';

  function timetableDownloadBlobFile(blob, filename) {
    const blobUrl = URL.createObjectURL(blob);
    if (chrome && chrome.downloads && chrome.downloads.download) {
      chrome.downloads.download({
        url: blobUrl,
        filename: filename,
        saveAs: false
      }, () => {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);
      });
    } else {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);
    }
  }

  function flashExportButtonSuccess(btn) {
    if (!btn) return;
    const origContent = btn.innerHTML;
    const lang = getTimetableLang();
    const expText = (lang === 'zh') ? '已导出' : ((lang === 'bm') ? 'Telah Dieksport' : 'Exported');
    btn.innerHTML = `
      <svg class="icon-svg" viewBox="0 0 24 24" style="stroke:#FFFFFF;width:14px;height:14px;"><polyline points="20 6 9 17 4 12"/></svg>
      <span style="color:#FFFFFF;font-weight:700;">${expText}</span>
    `;
    btn.disabled = true;
    setTimeout(() => {
      if (typeof window !== 'undefined' && typeof window.updateTimetableTranslations === 'function') {
        window.updateTimetableTranslations();
      } else {
        btn.innerHTML = origContent;
      }
      btn.disabled = false;
    }, 2000);
  }

  function timetableExportTimetableCSV() {
    const sessions = timetableExtractWeeklyTimetableSessions();
    if (sessions.length === 0) {
      alert('No timetable sessions available to export. Please synchronize your attendance records first.');
      return;
    }

    const headers = ['Day', 'Course Code', 'Course Name', 'Type', 'OCC', 'Start Time', 'End Time', 'Duration', 'Venue'];
    const rows = [headers.join(',')];

    sessions.forEach(s => {
      const parts = s.timeStr.split('-');
      const startT = (parts[0] || '').trim();
      const endT = (parts[1] || '').trim();
      const cleanVenue = s.venue.replace(/"/g, '""');
      const cleanName = s.courseName.replace(/"/g, '""');

      const localizedDayNames = getTimetableDayNames();
      const dayLabel = (typeof s.dayIndex === 'number' && localizedDayNames[s.dayIndex]) ? localizedDayNames[s.dayIndex] : s.dayName;
      rows.push([
        `"${dayLabel}"`,
        `"${s.courseCode}"`,
        `"${cleanName}"`,
        `"${s.typeLabel}"`,
        `"${s.occ}"`,
        `"${startT}"`,
        `"${endT}"`,
        `"${s.durText}"`,
        `"${cleanVenue}"`
      ].join(','));
    });

    const csvContent = '\uFEFF' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    timetableDownloadBlobFile(blob, 'SPeCTRUM_Academic_Timetable.csv');
    flashExportButtonSuccess(document.getElementById('btn-export-timetable-csv'));
  }

  /**
   * Detect currently active theme mode for timetable canvas export.
   */
  function getActiveTimetableExportTheme() {
    const hasCustomBg = (typeof document !== 'undefined') &&
      (document.body?.classList.contains('has-custom-bg') || document.documentElement?.classList.contains('has-custom-bg'));
    const mode = (typeof document !== 'undefined')
      ? (document.documentElement.getAttribute('data-theme') || (document.body && document.body.getAttribute('data-theme')) || 'light')
      : 'light';
    if (mode === 'glass' || hasCustomBg) return 'glass';
    if (mode === 'dark') return 'dark';
    return 'light';
  }

  /**
   * Draw linear gradient background for canvas.
   */
  function drawCanvasGradient(ctx, width, height, gradStr) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    if (!gradStr || typeof gradStr !== 'string' || gradStr === 'aurora') {
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(0.35, '#1e1b4b');
      grad.addColorStop(0.70, '#064e3b');
      grad.addColorStop(1, '#090d16');
    } else if (gradStr.includes('#451a03') || gradStr.includes('sunset')) {
      grad.addColorStop(0, '#18181b');
      grad.addColorStop(0.35, '#451a03');
      grad.addColorStop(0.70, '#701a75');
      grad.addColorStop(1, '#18181b');
    } else if (gradStr.includes('#172554') || gradStr.includes('cyber')) {
      grad.addColorStop(0, '#030712');
      grad.addColorStop(0.40, '#172554');
      grad.addColorStop(0.75, '#581c87');
      grad.addColorStop(1, '#030712');
    } else if (gradStr.includes('#334155') || gradStr.includes('minimal')) {
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.50, '#334155');
      grad.addColorStop(1, '#0f172a');
    } else {
      const stopMatches = Array.from(gradStr.matchAll(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))\s*(\d+)%/g));
      if (stopMatches.length > 0) {
        stopMatches.forEach(m => {
          const color = m[1];
          const stop = Math.max(0, Math.min(1, parseInt(m[2], 10) / 100));
          grad.addColorStop(stop, color);
        });
      } else {
        grad.addColorStop(0, '#090d16');
        grad.addColorStop(0.35, '#1e1b4b');
        grad.addColorStop(0.70, '#064e3b');
        grad.addColorStop(1, '#090d16');
      }
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * Asynchronously retrieves active wallpaper image/gradient for glass export.
   */
  async function loadActiveWallpaperData() {
    let bgVal = '';
    try {
      if (typeof localStorage !== 'undefined') {
        bgVal = localStorage.getItem('spectrum_custom_bg') || '';
      }
    } catch (e) {}

    if (!bgVal && typeof document !== 'undefined') {
      const bgLayer = document.getElementById('custom-bg-layer');
      if (bgLayer && bgLayer.style.backgroundImage) {
        bgVal = bgLayer.style.backgroundImage;
      } else {
        bgVal = document.documentElement.style.getPropertyValue('--glass-thumb-bg') || '';
      }
    }

    if (!bgVal && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      try {
        const res = await new Promise(r => chrome.storage.local.get(['customBgImage'], r));
        if (res && res.customBgImage) bgVal = res.customBgImage;
      } catch (e) {}
    }

    bgVal = (bgVal || '').trim();
    if (bgVal.startsWith('url(')) {
      bgVal = bgVal.replace(/^url\(["']?/, '').replace(/["']?\)$/, '');
    }

    if (!bgVal) {
      return { type: 'gradient', value: 'aurora' };
    }

    if (bgVal.startsWith('linear-gradient') || bgVal.startsWith('radial-gradient')) {
      return { type: 'gradient', value: bgVal };
    }

    const img = await new Promise(resolve => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => {
        console.warn('[SPeCTRUM Timetable] Could not load wallpaper image for canvas, using fallback gradient');
        resolve(null);
      };
      el.src = bgVal;
    });

    if (img) {
      return { type: 'image', img };
    }

    return { type: 'gradient', value: 'aurora' };
  }

  /**
   * Draws the official SPeCTRUM PRO prism brand mark onto an HTML5 Canvas.
   * Rendered with pure mathematical vector paths for pin-sharp export at any DPI.
   */
  function drawCanvasPrismLogo(ctx, x, y, size, themeConfig) {
    ctx.save();
    const radius = 10;
    ctx.fillStyle = (themeConfig && themeConfig.logoBg) ? themeConfig.logoBg : '#18181B';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, size, size, radius);
    } else {
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + size, y, x + size, y + size, radius);
      ctx.arcTo(x + size, y + size, x, y + size, radius);
      ctx.arcTo(x, y + size, x, y, radius);
      ctx.arcTo(x, y, x + size, y, radius);
    }
    ctx.fill();

    if (themeConfig && themeConfig.logoBorder) {
      ctx.strokeStyle = themeConfig.logoBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const s = size / 200;
    const toX = vx => x + vx * s;
    const toY = vy => y + vy * s;
    const strokeColor = (themeConfig && themeConfig.logoStroke) ? themeConfig.logoStroke : '#FFFFFF';

    // 1. Triangular Prism Outline
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.8, 2.2 * s);
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(toX(100), toY(36.4));
    ctx.lineTo(toX(32.7), toY(149.5));
    ctx.lineTo(toX(167.3), toY(149.5));
    ctx.closePath();
    ctx.stroke();

    // Base subline
    ctx.beginPath();
    ctx.moveTo(toX(35.7), toY(145.9));
    ctx.lineTo(toX(164.3), toY(145.9));
    ctx.stroke();

    // 2. Incident Beam (entering from left)
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.moveTo(toX(0.2), toY(141.4));
    ctx.lineTo(toX(50.9), toY(124.6));
    ctx.lineTo(toX(49.3), toY(120.0));
    ctx.lineTo(toX(-0.2), toY(140.2));
    ctx.closePath();
    ctx.fill();

    // 3. Internal Refraction & Lightning Zig-Zag
    ctx.lineWidth = Math.max(1.5, 2.0 * s);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(toX(50.1), toY(120.7));
    ctx.lineTo(toX(100.7), toY(105.4));
    ctx.lineTo(toX(75.6), toY(87.4));
    ctx.lineTo(toX(122.4), toY(71.1));
    ctx.lineTo(toX(123.7), toY(78.2));
    ctx.lineTo(toX(98.6), toY(91.1));
    ctx.lineTo(toX(129.9), toY(111.6));
    ctx.lineTo(toX(50.1), toY(123.9));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Refracted Spectral Rays (exiting right)
    ctx.beginPath();
    ctx.moveTo(toX(122.8), toY(72.1));
    ctx.lineTo(toX(200.1), toY(39.8));
    ctx.lineTo(toX(199.9), toY(39.2));
    ctx.lineTo(toX(122.0), toY(70.1));
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(toX(123.1), toY(75.9));
    ctx.lineTo(toX(200.1), toY(51.7));
    ctx.lineTo(toX(199.9), toY(50.9));
    ctx.lineTo(toX(122.7), toY(74.3));
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(toX(124.1), toY(79.9));
    ctx.lineTo(toX(200.1), toY(64.4));
    ctx.lineTo(toX(199.9), toY(63.6));
    ctx.lineTo(toX(123.7), toY(78.3));
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function renderHorizontalTimetableToCanvas(theme, bgData) {
    if (!theme) {
      const mode = getActiveTimetableExportTheme();
      theme = CANVAS_THEMES[mode] || CANVAS_THEMES.light;
    }

    const sessions = timetableExtractWeeklyTimetableSessions();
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
    const totalDays = activeDayIndices.length;

    // ── 1. Calculate Proportional Layout Matching the 1-Page Sweet Spot ──
    const width = 2200;
    const gridX = 60;
    const gridY = 145;
    const gridW = width - 120; // 2080px
    const cornerW = 160;
    const headerH = 48;

    // Optimal Export Geometry Configured via Tuner Studio
    const exportConfig = {
      unitRowH: 160,
      emptyDayRatio: 0.42,
      emptyHourRatio: 0.45,
      cardMarginX: 8,
      cardMarginY: 6,
      cardRadius: 10,
      codeFontSize: 18,
      headerYOffset: 22,
      tagFontSize: 15,
      tagYOffset: 10,
      occFontSize: 16,
      occYOffset: 47,
      titleFontSize: 18,
      titleLineH: 20,
      titleYOffset: 73,
      venueFontSize: 17,
      footerBottomInset: 14
    };

    // Empty days take half row height (weight 0.42)
    const hasDaySession = dIdx => sessions.some(s => s.dayIndex === dIdx);
    const isDayHalf = dIdx => !hasDaySession(dIdx);

    // Empty hours take half column width (weight 0.45)
    const isHourHalf = h => !sessions.some(s => {
      if (!s) return false;
      const sStart = (typeof s.startHour === 'number') ? s.startHour + (s.startMin || 0) / 60 : 0;
      const sEnd = (typeof s.endHour === 'number') ? s.endHour + (s.endMin || 0) / 60 : 0;
      return sStart < (h + 1) && sEnd > h;
    });

    const hourColWeights = [];
    for (let h = minHour; h < maxHour; h++) {
      hourColWeights.push(isHourHalf(h) ? exportConfig.emptyHourRatio : 1.0);
    }
    const totalHourColWeight = hourColWeights.reduce((a, b) => a + b, 0);
    const availableHourW = gridW - cornerW; // 1920px
    const unitHourW = availableHourW / totalHourColWeight;

    // Proportional row height configured via Tuner Studio
    const unitRowH = exportConfig.unitRowH;

    const dayRows = [];
    let curRowY = gridY + headerH;
    activeDayIndices.forEach(dIdx => {
      const isHalf = isDayHalf(dIdx);
      const rH = isHalf ? Math.round(unitRowH * exportConfig.emptyDayRatio) : unitRowH;
      dayRows.push({ dIdx, y: curRowY, h: rH, isHalf });
      curRowY += rH;
    });

    const gridH = curRowY - gridY;
    const height = curRowY + 55; // Fitted canvas height

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Fill Canvas Background matching active theme
    ctx.fillStyle = (theme.mode === 'glass') ? '#090D16' : theme.canvasBg;
    ctx.fillRect(0, 0, width, height);

    if (theme.mode === 'glass') {
      if (bgData && bgData.type === 'image' && bgData.img) {
        const img = bgData.img;
        const imgW = img.naturalWidth || img.width || 1920;
        const imgH = img.naturalHeight || img.height || 1080;
        const scale = Math.max(width / imgW, height / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const drawX = (width - drawW) / 2;
        const drawY = (height - drawH) / 2;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        // Ambient glass tint overlay
        ctx.fillStyle = 'rgba(10, 15, 26, 0.42)';
        ctx.fillRect(0, 0, width, height);
      } else if (bgData && bgData.type === 'gradient') {
        drawCanvasGradient(ctx, width, height, bgData.value);
      } else {
        drawCanvasGradient(ctx, width, height, 'aurora');
      }
    }

    // ── 1. SPeCTRUM PRO Brand Mark (Icon Square) ──
    const iconSize = 74;
    const iconX = 60;
    const iconY = 46;
    drawCanvasPrismLogo(ctx, iconX, iconY, iconSize, theme);

    // ── 2. Elevated Brand & Title Typography ──
    const titleLeftX = iconX + iconSize + 20; // 154px
    ctx.fillStyle = theme.headerTextPrimary;
    ctx.font = '800 17px "JetBrains Mono", monospace';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1.5px';
    ctx.fillText('SPECTRUM PRO', titleLeftX, 70);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    ctx.font = '800 42px "Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const mainTitleH = getTimetableText('timetable', 'mainTitle', 'ACADEMIC TIMETABLE');
    ctx.fillText(mainTitleH, titleLeftX, 114);

    // ── 3. Right-Aligned Tabular Metadata Pill (TERM: Year / SEM) ──
    let academicYear = '2026/2027';
    let semType = 'SEM I';
    const termInfoH = (typeof window.detectActualAcademicTerm === 'function')
      ? window.detectActualAcademicTerm(new Date())
      : ((typeof window.getUmAcademicInfo === 'function') ? window.getUmAcademicInfo(new Date()) : null);
    if (termInfoH) {
      if (termInfoH.academicYear) academicYear = termInfoH.academicYear;
      if (termInfoH.semType) semType = termInfoH.semType;
    }

    const badgeW = 270;
    const badgeH = 74;
    const badgeX = width - 60 - badgeW;
    const badgeY = 46;

    ctx.fillStyle = theme.badgeBg;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 8);
    } else {
      ctx.rect(badgeX, badgeY, badgeW, badgeH);
    }
    ctx.fill();
    if (theme.badgeBorder) {
      ctx.strokeStyle = theme.badgeBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.fillStyle = theme.badgeLabel;
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText('TERM:', badgeX + 24, badgeY + 44);

    ctx.fillStyle = theme.badgeVal;
    ctx.font = '800 21px "JetBrains Mono", monospace';
    ctx.fillText(academicYear, badgeX + 96, badgeY + 35);
    ctx.fillText(semType, badgeX + 96, badgeY + 61);

    // ── 4. Calculate Hour Columns ──
    const hourCols = [];
    let curColX = gridX + cornerW;
    for (let c = 0; c < totalCols; c++) {
      const h = minHour + c;
      const cW = hourColWeights[c] * unitHourW;
      hourCols.push({ h, x: curColX, w: cW, isHalf: hourColWeights[c] === 0.45 });
      curColX += cW;
    }

    function getCanvasHorizontalX(h, m) {
      let x = gridX + cornerW;
      for (let hr = minHour; hr < h && hr < maxHour; hr++) {
        const idx = hr - minHour;
        x += hourCols[idx].w;
      }
      if (h < maxHour) {
        const idx = h - minHour;
        const fraction = Math.min(60, Math.max(0, m || 0)) / 60;
        x += fraction * hourCols[idx].w;
      }
      return x;
    }

    // Outer Grid Border & Background
    ctx.fillStyle = theme.gridBg;
    ctx.fillRect(gridX, gridY, gridW, gridH);
    ctx.strokeStyle = theme.gridBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(gridX, gridY, gridW, gridH);

    // Header Row Background
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(gridX, gridY, gridW, headerH);
    ctx.beginPath();
    ctx.moveTo(gridX, gridY + headerH);
    ctx.lineTo(gridX + gridW, gridY + headerH);
    ctx.strokeStyle = theme.headerBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Corner Header Cell (ACADEMIC WK / TIME (MYT))
    ctx.fillStyle = theme.headerTextPrimary;
    ctx.font = '800 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const acadWkText = (mainTitleH === 'JADUAL WAKTU AKADEMIK') ? 'MINGGU AKADEMIK' : 'ACADEMIC WK';
    ctx.fillText(acadWkText, gridX + cornerW / 2, gridY + 22);
    ctx.fillStyle = theme.headerTextSecondary;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText('TIME (MYT)', gridX + cornerW / 2, gridY + 38);

    ctx.beginPath();
    ctx.moveTo(gridX + cornerW, gridY);
    ctx.lineTo(gridX + cornerW, gridY + gridH);
    ctx.strokeStyle = theme.headerBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const pad = n => String(n).padStart(2, '0');

    // Time Slot Columns (Col 2..N)
    for (let c = 0; c < totalCols; c++) {
      const colInfo = hourCols[c];
      const h = colInfo.h;
      const colX = colInfo.x;
      const colW = colInfo.w;
      const isHalf = colInfo.isHalf;

      ctx.beginPath();
      ctx.moveTo(colX, gridY);
      ctx.lineTo(colX, gridY + gridH);
      ctx.strokeStyle = theme.gridBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.headerTextPrimary;
      ctx.font = `800 ${isHalf ? 12 : 15}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`${pad(h)}:00`, colX + colW / 2, gridY + 22);

      ctx.fillStyle = theme.headerTextSecondary;
      ctx.font = `600 ${isHalf ? 9.5 : 11}px "JetBrains Mono", monospace`;
      ctx.fillText(`${pad(h + 1)}:00`, colX + colW / 2, gridY + 38);
    }
    ctx.textAlign = 'left';

    // Day Rows
    dayRows.forEach(rowInfo => {
      const { dIdx, y, h: rowH, isHalf } = rowInfo;
      const dayName = DAY_NAMES[dIdx];
      const daySess = sessions.filter(s => s.dayIndex === dIdx);

      // Horizontal Row Divider
      ctx.beginPath();
      ctx.moveTo(gridX, y);
      ctx.lineTo(gridX + gridW, y);
      ctx.strokeStyle = theme.gridBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Day Label Cell (Col 1)
      ctx.fillStyle = theme.dayLabelText;
      const dFontSz = isHalf ? 12.5 : 15;
      ctx.font = `800 ${dFontSz}px "Hanken Grotesk", sans-serif`;
      ctx.fillText(dayName, gridX + 18, y + rowH / 2 + 5);

      if (daySess.length === 0) {
        // Empty Day Banner
        ctx.fillStyle = theme.emptyBannerBg;
        ctx.fillRect(gridX + cornerW + 2, y + 2, gridW - cornerW - 4, rowH - 4);
      } else {
        const occupied = new Array(totalCols).fill(false);

        daySess.forEach(s => {
          const startIdx = Math.max(0, s.startHour - minHour);
          const endIdx = Math.min(totalCols, (s.endHour - minHour) + (s.endMin > 0 ? 1 : 0));
          for (let i = startIdx; i < endIdx; i++) occupied[i] = true;

          const startX = getCanvasHorizontalX(s.startHour, s.startMin);
          const endX = getCanvasHorizontalX(s.endHour, s.endMin);

          // Card Geometry
          const cardMarginX = exportConfig.cardMarginX;
          const cardMarginY = exportConfig.cardMarginY;
          const cardX = startX + cardMarginX;
          const cardY = y + cardMarginY;
          const cardW = Math.max(60, endX - startX - cardMarginX * 2);
          const cardH = rowH - cardMarginY * 2;

          // Card Background & Border
          if (theme.mode === 'glass') {
            ctx.save();
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(cardX, cardY, cardW, cardH, exportConfig.cardRadius);
            } else {
              ctx.rect(cardX, cardY, cardW, cardH);
            }
            ctx.fillStyle = theme.cardBg;
            ctx.fill();
            const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
            cardGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
            cardGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.05)');
            cardGrad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
            ctx.fillStyle = cardGrad;
            ctx.fill();
            ctx.strokeStyle = theme.cardBorder;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.fillStyle = theme.cardBg;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(cardX, cardY, cardW, cardH, exportConfig.cardRadius);
            } else {
              ctx.rect(cardX, cardY, cardW, cardH);
            }
            ctx.fill();
            ctx.strokeStyle = theme.cardBorder;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          // Left Accent Stripe
          let accentColor = theme.cardAccent;
          if (theme.mode !== 'light') {
            if (s.typeLabel === 'LEC') accentColor = '#34D399';
            else if (s.typeLabel === 'TUT') accentColor = '#FBBF24';
            else if (s.typeLabel === 'LAB') accentColor = '#C084FC';
            else accentColor = '#38BDF8';
          }
          ctx.fillStyle = accentColor;
          ctx.fillRect(cardX, cardY, 5, cardH);

          // 1. Header Line: Code + Acronym + Type Tag
          const sessAcronym = getSessionAcronym(s.courseName, s.courseCode);
          const rawDisplayCode = sessAcronym
            ? `${timetableCleanSingleCourseCode(s.courseCode)} · ${sessAcronym}`
            : timetableCleanSingleCourseCode(s.courseCode);

          // Tag dimensions
          ctx.font = `700 ${exportConfig.tagFontSize}px "JetBrains Mono", monospace`;
          const tagW = Math.max(34, ctx.measureText(s.typeLabel).width + 14);
          const tagH = Math.max(16, Math.round(exportConfig.tagFontSize * 1.55));
          let tagX = cardX + cardW - tagW - 12;

          // Code text with collision avoidance against tag badge
          ctx.font = `800 ${exportConfig.codeFontSize}px "JetBrains Mono", monospace`;
          let displayCodeText = rawDisplayCode;
          const maxCodeW = tagX - cardX - 20;
          if (ctx.measureText(displayCodeText).width > maxCodeW) {
            const bareCode = timetableCleanSingleCourseCode(s.courseCode);
            if (ctx.measureText(bareCode).width <= maxCodeW) {
              displayCodeText = bareCode;
            } else {
              while (displayCodeText.length > 4 && ctx.measureText(displayCodeText + '…').width > maxCodeW) {
                displayCodeText = displayCodeText.slice(0, -1);
              }
              displayCodeText += '…';
            }
          }

          const headerY = cardY + exportConfig.headerYOffset;
          ctx.fillStyle = theme.codeText;
          ctx.fillText(displayCodeText, cardX + 14, headerY);

          // Type Tag Pill
          const tagY = cardY + exportConfig.tagYOffset;
          ctx.fillStyle = theme.tagBg;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(tagX, tagY, tagW, tagH, 3);
          } else {
            ctx.rect(tagX, tagY, tagW, tagH);
          }
          ctx.fill();
          ctx.strokeStyle = theme.tagBorder;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = theme.tagText;
          ctx.font = `700 ${exportConfig.tagFontSize}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          const tagTextY = tagY + Math.round(tagH * 0.72);
          ctx.fillText(s.typeLabel, tagX + tagW / 2, tagTextY);
          ctx.textAlign = 'left';

          // 2. Subtitle: OCC
          ctx.fillStyle = theme.occText;
          ctx.font = `700 ${exportConfig.occFontSize}px "JetBrains Mono", monospace`;
          const occY = cardY + exportConfig.occYOffset;
          ctx.fillText(s.occ, cardX + 14, occY);

          // 4. Footer: Anchor Venue left, Duration badge right
          const footerY = cardY + cardH - exportConfig.footerBottomInset;

          // 3. Course Title (Multi-line wrap, dynamically fitted so it never collides with footer)
          ctx.fillStyle = theme.titleText;
          ctx.font = `800 ${exportConfig.titleFontSize}px "Hanken Grotesk", sans-serif`;
          const maxTitleW = cardW - 28;
          const titleLineH = exportConfig.titleLineH;
          let maxAllowedLines = (cardH >= 95) ? 2 : 1;
          let titleLines = wrapCanvasTitle(str => ctx.measureText(str).width, s.courseName, maxTitleW, maxAllowedLines);
          let startTitleY = cardY + exportConfig.titleYOffset;

          // Guarantee zero collision against footer
          if (startTitleY + (titleLines.length - 1) * titleLineH > footerY - 18) {
            titleLines = [titleLines[0]];
            startTitleY = Math.min(startTitleY, footerY - 20);
          }

          titleLines.forEach((tLine, tIdx) => {
            ctx.fillText(tLine, cardX + 14, startTitleY + tIdx * titleLineH);
          });

          // Venue (Left) & Duration (Right)
          ctx.fillStyle = theme.venueText;
          ctx.font = `600 ${exportConfig.venueFontSize}px "JetBrains Mono", monospace`;
          if (s.venue && s.venue.trim().length > 0) {
            let vText = `${s.venue}`;
            const durW = s.durText ? ctx.measureText(s.durText).width + 16 : 0;
            const maxVenueW = cardW - durW - 32;
            if (ctx.measureText(vText).width > maxVenueW) {
              while (vText.length > 4 && ctx.measureText(vText + '…').width > maxVenueW) {
                vText = vText.slice(0, -1);
              }
              vText += '…';
            }
            ctx.fillText(vText, cardX + 14, footerY);
          }

          if (s.durText) {
            ctx.fillStyle = theme.durText;
            ctx.textAlign = 'right';
            ctx.fillText(s.durText, cardX + cardW - 14, footerY);
            ctx.textAlign = 'left';
          }
        });

        // Fill Gaps
        let gapStart = null;
        for (let i = 0; i <= totalCols; i++) {
          if (i < totalCols && !occupied[i]) {
            if (gapStart === null) gapStart = i;
          } else {
            if (gapStart !== null) {
              const gapX = getCanvasHorizontalX(gapStart + minHour, 0) + 3;
              const gapY = y + 4;
              const gapEndColX = getCanvasHorizontalX(i + minHour, 0);
              const gapW = Math.max(16, (gapEndColX - gapX) - 6);
              const gapH = rowH - 8;

              ctx.fillStyle = theme.gapCellBg;
              ctx.fillRect(gapX, gapY, gapW, gapH);
              ctx.strokeStyle = theme.gapCellBorder;
              ctx.lineWidth = 1;
              ctx.strokeRect(gapX, gapY, gapW, gapH);

              const gStartH = gapStart + minHour;
              const gEndH = i + minHour;
              const label = getEditorialGapLabel(gStartH, gEndH);

              ctx.fillStyle = theme.gapCellText;
              ctx.font = '600 11px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              if (gapW > 100) {
                ctx.fillText(label, gapX + gapW / 2, gapY + gapH / 2 + 4);
              }
              ctx.textAlign = 'left';

              gapStart = null;
            }
          }
        }
      }
    });

    // Bottom Watermark
    ctx.fillStyle = theme.watermarkText;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('SPeCTRUM PRO · ACADEMIC SUITE · UNIVERSITI MALAYA', 60, height - 20);

    return canvas;
  }

  async function timetableRenderTimetableToCanvas() {
    const themeMode = getActiveTimetableExportTheme();
    const theme = CANVAS_THEMES[themeMode] || CANVAS_THEMES.light;
    let bgData = null;
    if (theme.mode === 'glass') {
      bgData = await loadActiveWallpaperData();
    }
    if (timetableCurrentTimetableLayout === 'horizontal') {
      return renderHorizontalTimetableToCanvas(theme, bgData);
    }
    return renderVerticalTimetableToCanvas(theme, bgData);
  }

  function renderVerticalTimetableToCanvas(theme, bgData) {
    if (!theme) {
      const mode = getActiveTimetableExportTheme();
      theme = CANVAS_THEMES[mode] || CANVAS_THEMES.light;
    }

    const sessions = timetableExtractWeeklyTimetableSessions();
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

    const totalHours = maxHour - minHour;
    const totalDays = activeDayIndices.length;

    // High resolution canvas (A4 landscape ratio compatible: 2200 x 1450)
    const width = 2200;
    const height = 1450;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Fill Canvas Background matching active theme
    ctx.fillStyle = (theme.mode === 'glass') ? '#090D16' : theme.canvasBg;
    ctx.fillRect(0, 0, width, height);

    if (theme.mode === 'glass') {
      if (bgData && bgData.type === 'image' && bgData.img) {
        const img = bgData.img;
        const imgW = img.naturalWidth || img.width || 1920;
        const imgH = img.naturalHeight || img.height || 1080;
        const scale = Math.max(width / imgW, height / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const drawX = (width - drawW) / 2;
        const drawY = (height - drawH) / 2;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        // Ambient glass tint overlay
        ctx.fillStyle = 'rgba(10, 15, 26, 0.42)';
        ctx.fillRect(0, 0, width, height);
      } else if (bgData && bgData.type === 'gradient') {
        drawCanvasGradient(ctx, width, height, bgData.value);
      } else {
        drawCanvasGradient(ctx, width, height, 'aurora');
      }
    }

    // ── 1. SPeCTRUM PRO Brand Mark (Icon Square) ──
    const iconSize = 74;
    const iconX = 60;
    const iconY = 46;
    drawCanvasPrismLogo(ctx, iconX, iconY, iconSize, theme);

    // ── 2. Elevated Brand & Title Typography ──
    const titleLeftX = iconX + iconSize + 20; // 154px
    ctx.fillStyle = theme.headerTextPrimary;
    ctx.font = '800 17px "JetBrains Mono", monospace';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1.5px';
    ctx.fillText('SPECTRUM PRO', titleLeftX, 70);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    ctx.font = '800 42px "Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const mainTitleV = getTimetableText('timetable', 'mainTitle', 'ACADEMIC TIMETABLE');
    ctx.fillText(mainTitleV, titleLeftX, 114);

    // ── 3. Right-Aligned Tabular Metadata Pill (TERM: Year / SEM) ──
    let academicYear = '2026/2027';
    let semType = 'SEM I';
    const termInfoV = (typeof window.detectActualAcademicTerm === 'function')
      ? window.detectActualAcademicTerm(new Date())
      : ((typeof window.getUmAcademicInfo === 'function') ? window.getUmAcademicInfo(new Date()) : null);
    if (termInfoV) {
      if (termInfoV.academicYear) academicYear = termInfoV.academicYear;
      if (termInfoV.semType) semType = termInfoV.semType;
    }

    const badgeW = 270;
    const badgeH = 74;
    const badgeX = width - 60 - badgeW; // 1870px
    const badgeY = 46;
    const badgeR = 10;

    // Pill background container
    ctx.fillStyle = theme.badgeBg;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, badgeR);
    } else {
      ctx.rect(badgeX, badgeY, badgeW, badgeH);
    }
    ctx.fill();
    if (theme.badgeBorder) {
      ctx.strokeStyle = theme.badgeBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // "TERM:" label on left of badge
    ctx.fillStyle = theme.badgeLabel;
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('TERM:', badgeX + 22, badgeY + 44);

    // Year & Sem right-aligned on badge
    ctx.fillStyle = theme.badgeVal;
    ctx.font = '800 19px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(academicYear, badgeX + badgeW - 22, badgeY + 33);
    ctx.fillText(semType, badgeX + badgeW - 22, badgeY + 59);
    ctx.textAlign = 'left';

    // ── 4. Grid Coordinates ──
    const gridX = 60;
    const gridY = 145;
    const gridW = width - 120; // 2080px
    const gridH = height - gridY - 55; // 1250px
    const headerH = 65;
    const timeColW = 115;
    const availableW = gridW - timeColW;

    const hasDaySession = dIdx => sessions.some(s => s.dayIndex === dIdx);
    const isDayHalf = dIdx => !hasDaySession(dIdx);
    const dayWeights = activeDayIndices.map(dIdx => isDayHalf(dIdx) ? 0.5 : 1.0);
    const totalWeight = dayWeights.reduce((a, b) => a + b, 0);
    const unitW = availableW / totalWeight;

    // Precalculate positions & widths for all day columns
    const dayCols = [];
    let curColX = gridX + timeColW;
    activeDayIndices.forEach((dIdx, i) => {
      const colW = dayWeights[i] * unitW;
      dayCols.push({ dIdx, x: curColX, w: colW, isHalf: dayWeights[i] === 0.5 });
      curColX += colW;
    });

    const isHourHalf = h => !sessions.some(s => {
      if (!s) return false;
      const sStart = (typeof s.startHour === 'number') ? s.startHour + (s.startMin || 0) / 60 : 0;
      const sEnd = (typeof s.endHour === 'number') ? s.endHour + (s.endMin || 0) / 60 : 0;
      return sStart < (h + 1) && sEnd > h;
    });

    const hourWeights = [];
    for (let h = minHour; h < maxHour; h++) {
      hourWeights.push(isHourHalf(h) ? 0.45 : 1.0);
    }
    const totalHourWeight = hourWeights.reduce((a, b) => a + b, 0);
    const availableH = gridH - headerH;
    const unitH = availableH / totalHourWeight;

    const hourRows = [];
    let curRowY = gridY + headerH;
    for (let i = 0; i < totalHours; i++) {
      const h = minHour + i;
      const rH = hourWeights[i] * unitH;
      hourRows.push({ hour: h, y: curRowY, rowH: rH, isHalf: hourWeights[i] === 0.45 });
      curRowY += rH;
    }

    function getCanvasVerticalY(h, m) {
      let y = gridY + headerH;
      for (let hr = minHour; hr < h && hr < maxHour; hr++) {
        const idx = hr - minHour;
        y += hourRows[idx].rowH;
      }
      if (h < maxHour) {
        const idx = h - minHour;
        const fraction = Math.min(60, Math.max(0, m || 0)) / 60;
        y += fraction * hourRows[idx].rowH;
      }
      return y;
    }

    // Grid outer border & fill
    ctx.fillStyle = theme.gridBg;
    ctx.fillRect(gridX, gridY, gridW, gridH);
    ctx.strokeStyle = theme.gridBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(gridX, gridY, gridW, gridH);

    // Header Row background
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(gridX, gridY, gridW, headerH);
    ctx.beginPath();
    ctx.moveTo(gridX, gridY + headerH);
    ctx.lineTo(gridX + gridW, gridY + headerH);
    ctx.strokeStyle = theme.headerBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Corner Header Cell (Col 1)
    ctx.beginPath();
    ctx.moveTo(gridX + timeColW, gridY);
    ctx.lineTo(gridX + timeColW, gridY + gridH);
    ctx.strokeStyle = theme.headerBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.headerTextPrimary;
    ctx.font = '800 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('UTC+8', gridX + timeColW / 2, gridY + 36);
    ctx.fillStyle = theme.headerTextSecondary;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('TIME (MYT)', gridX + timeColW / 2, gridY + 54);

    const pad = n => String(n).padStart(2, '0');

    // Day Column Headers (Col 2..N)
    dayCols.forEach((colInfo, colOffset) => {
      const { dIdx, x: colX, w: dayColW, isHalf } = colInfo;
      const dayName = DAY_NAMES[dIdx];

      if (colOffset > 0) {
        ctx.beginPath();
        ctx.moveTo(colX, gridY);
        ctx.lineTo(colX, gridY + gridH);
        ctx.strokeStyle = theme.gridBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      const fontSz = isHalf ? 16 : 20;
      ctx.font = `800 ${fontSz}px "Hanken Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.dayLabelText;
      ctx.fillText(dayName, colX + dayColW / 2, gridY + 41);
    });

    // Time Column Labels & Horizontal Grid Lines
    for (let i = 0; i < totalHours; i++) {
      const rowInfo = hourRows[i];
      const h = rowInfo.hour;
      const rowY = rowInfo.y;
      const isHalf = rowInfo.isHalf;

      ctx.beginPath();
      ctx.moveTo(gridX, rowY);
      ctx.lineTo(gridX + gridW, rowY);
      ctx.strokeStyle = theme.gridBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.headerTextSecondary;
      ctx.font = `700 ${isHalf ? 14 : 18}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`${pad(h)}:00`, gridX + timeColW / 2, rowY + (isHalf ? 18 : 24));
    }
    ctx.textAlign = 'left';

    // Day Columns Content
    dayCols.forEach(colInfo => {
      const { dIdx, x: colX, w: dayColW } = colInfo;
      const daySess = sessions.filter(s => s.dayIndex === dIdx);

      if (daySess.length === 0) {
        // Empty day column
      } else {
        const packed = timetableComputeSessionColumns(daySess);

        packed.forEach(s => {
          const startY = getCanvasVerticalY(s.startHour, s.startMin);
          const endY = getCanvasVerticalY(s.endHour, s.endMin);
          const cardY = startY + 8;
          const cardH = Math.max(40, endY - startY - 16);
          const isTall = cardH >= 140;

          let cardX = colX + 10;
          let cardW = dayColW - 20;
          if (s._totalCols > 1) {
            const singleW = (dayColW - 20) / s._totalCols;
            cardX = colX + 10 + s._colIndex * singleW;
            cardW = singleW - 8;
          }

          // Card Background & Border
          if (theme.mode === 'glass') {
            ctx.save();
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(cardX, cardY, cardW, cardH, 8);
            } else {
              ctx.rect(cardX, cardY, cardW, cardH);
            }
            ctx.fillStyle = theme.cardBg;
            ctx.fill();
            const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
            cardGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
            cardGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.05)');
            cardGrad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
            ctx.fillStyle = cardGrad;
            ctx.fill();
            ctx.strokeStyle = theme.cardBorder;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.fillStyle = theme.cardBg;
            ctx.fillRect(cardX, cardY, cardW, cardH);
            ctx.strokeStyle = theme.cardBorder;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(cardX, cardY, cardW, cardH);
          }

          // Bold left accent stripe
          let accentColor = theme.cardAccent;
          if (theme.mode !== 'light') {
            if (s.typeLabel === 'LEC') accentColor = '#34D399';
            else if (s.typeLabel === 'TUT') accentColor = '#FBBF24';
            else if (s.typeLabel === 'LAB') accentColor = '#C084FC';
            else accentColor = '#38BDF8';
          }
          ctx.fillStyle = accentColor;
          ctx.fillRect(cardX, cardY, 6, cardH);

          const isCompactCard = (s.durHours && s.durHours < 1.5) || cardH < 95;

          // Header: Code + Tag Badge
          const isCompactCol = cardW < 240;
          ctx.font = isCompactCol
            ? '800 16px "JetBrains Mono", monospace'
            : '800 18px "JetBrains Mono", monospace';

          const sessAcronym = getSessionAcronym(s.courseName, s.courseCode);
          let rawDisplayCode = sessAcronym
            ? `${timetableCleanSingleCourseCode(s.courseCode)} · ${sessAcronym}`
            : timetableCleanSingleCourseCode(s.courseCode);

          if (isCompactCard && s.occ) {
            rawDisplayCode += ` · ${s.occ}`;
          }

          ctx.font = '700 12.5px "JetBrains Mono", monospace';
          const tagW = Math.max(40, ctx.measureText(s.typeLabel).width + 14);
          let tagX = cardX + cardW - tagW - 14;

          ctx.font = isCompactCol
            ? '800 16px "JetBrains Mono", monospace'
            : '800 18px "JetBrains Mono", monospace';
          let displayCodeText = rawDisplayCode;
          const maxCodeW = tagX - cardX - 22;
          if (ctx.measureText(displayCodeText).width > maxCodeW) {
            const bareCode = (isCompactCard && s.occ)
              ? `${timetableCleanSingleCourseCode(s.courseCode)} · ${s.occ}`
              : timetableCleanSingleCourseCode(s.courseCode);
            if (ctx.measureText(bareCode).width <= maxCodeW) {
              displayCodeText = bareCode;
            } else {
              while (displayCodeText.length > 4 && ctx.measureText(displayCodeText + '…').width > maxCodeW) {
                displayCodeText = displayCodeText.slice(0, -1);
              }
              displayCodeText += '…';
            }
          }

          const headerY = isTall ? (cardY + 30) : (cardY + 26);
          ctx.fillStyle = theme.codeText;
          ctx.fillText(displayCodeText, cardX + 16, headerY);

          // Type Tag Pill
          const tagY = isTall ? (cardY + 14) : (cardY + 11);
          ctx.fillStyle = theme.tagBg;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(tagX, tagY, tagW, 22, 3);
          } else {
            ctx.rect(tagX, tagY, tagW, 22);
          }
          ctx.fill();
          ctx.strokeStyle = theme.tagBorder;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = theme.tagText;
          ctx.font = '700 12.5px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(s.typeLabel, tagX + tagW / 2, tagY + 15.5);
          ctx.textAlign = 'left';

          const footerY = isTall ? (cardY + cardH - 16) : (cardY + cardH - 14);

          // If NOT compact card (>= 2 hours), draw Title and OCC
          if (!isCompactCard) {
            ctx.fillStyle = theme.titleText;
            ctx.font = '800 18px "Hanken Grotesk", sans-serif';
            const maxTitleW = cardW - 28;
            let maxTitleLines = (cardH >= 120) ? 2 : 1;
            const titleLines = wrapCanvasTitle(str => ctx.measureText(str).width, s.courseName, maxTitleW, maxTitleLines);
            const titleLineH = isTall ? 26 : 22;
            let startTitleY = isTall
              ? (titleLines.length > 1 ? cardY + 62 : cardY + 68)
              : (titleLines.length > 1 ? cardY + 50 : cardY + 54);

            if (startTitleY + (titleLines.length - 1) * titleLineH > footerY - 45) {
              startTitleY = Math.min(startTitleY, footerY - 50);
            }

            titleLines.forEach((tLine, tIdx) => {
              ctx.fillText(tLine, cardX + 16, startTitleY + tIdx * titleLineH);
            });

            // Subtitle: OCC
            if (cardH >= 95) {
              ctx.fillStyle = theme.occText;
              ctx.font = '600 15px "JetBrains Mono", monospace';
              let sub = s.occ || '';
              if (ctx.measureText(sub).width > cardW - 28) {
                while (sub.length > 4 && ctx.measureText(sub + '…').width > cardW - 28) {
                  sub = sub.slice(0, -1);
                }
                sub += '…';
              }
              const subY = isTall
                ? (titleLines.length > 1 ? startTitleY + titleLineH + 28 : startTitleY + 34)
                : (titleLines.length > 1 ? (cardY + 92) : (cardY + 80));
              if (subY < footerY - 14) {
                ctx.fillText(sub, cardX + 16, subY);
              }
            }
          } else {
            // Compact 1-hour Card
            ctx.fillStyle = theme.titleText;
            ctx.font = '800 15px "Hanken Grotesk", sans-serif';
            const maxTitleW = cardW - 28;
            const titleLines = wrapCanvasTitle(str => ctx.measureText(str).width, s.courseName, maxTitleW, 1);
            const titleY = cardY + 48;
            if (titleLines.length > 0 && titleY < footerY - 14) {
              ctx.fillText(titleLines[0], cardX + 16, titleY);
            }
          }

          // Footer (Venue left, Time right)
          if (cardH >= 55) {
            if (s.venue) {
              ctx.fillStyle = theme.venueText;
              ctx.font = '600 15px "JetBrains Mono", monospace';
              const vText = `${s.venue}`;
              const timeW = ctx.measureText(s.timeStr).width;
              const maxVenueW = cardW - 32 - timeW - 14;
              let displayVenue = vText;
              if (ctx.measureText(displayVenue).width > maxVenueW) {
                while (displayVenue.length > 4 && ctx.measureText(displayVenue + '…').width > maxVenueW) {
                  displayVenue = displayVenue.slice(0, -1);
                }
                displayVenue += '…';
              }
              ctx.fillText(displayVenue, cardX + 16, footerY);
            }

            ctx.fillStyle = theme.durText;
            ctx.font = '600 15px "JetBrains Mono", monospace';
            ctx.textAlign = 'right';
            ctx.fillText(s.timeStr, cardX + cardW - 14, footerY);
            ctx.textAlign = 'left';
          }
        });
      }
    });

    // Bottom Watermark
    ctx.fillStyle = theme.watermarkText;
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText('SPeCTRUM PRO · ACADEMIC SUITE · UNIVERSITI MALAYA', 60, height - 25);

    return canvas;
  }

  async function timetableExportTimetablePNG() {
    const btn = document.getElementById('btn-export-timetable-png');
    const canvas = await timetableRenderTimetableToCanvas();
    if (!canvas) {
      alert('Unable to render timetable graphic. Please ensure attendance data is loaded.');
      return;
    }

    canvas.toBlob(blob => {
      if (blob) {
        timetableDownloadBlobFile(blob, 'SPeCTRUM_Academic_Timetable.png');
        flashExportButtonSuccess(btn);
      }
    }, 'image/png');
  }

  function buildPdfFromJpegBytes(jpegBytes, imgW, imgH, widthPt = 842, heightPt = 595, marginPt = 24) {
    const binaryLen = jpegBytes.length;
    let pdf = '%PDF-1.4\n';
    const offsets = [];

    function addObj(str) {
      offsets.push(pdf.length);
      pdf += str;
    }

    addObj('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    addObj('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    addObj(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

    const obj4Header = `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${binaryLen} >>\nstream\n`;
    offsets.push(pdf.length);
    pdf += obj4Header;

    // Calculate proportional fit within page margins
    const availW = widthPt - marginPt * 2;
    const availH = heightPt - marginPt * 2;
    const imgAspect = (imgW > 0 && imgH > 0) ? (imgW / imgH) : (widthPt / heightPt);

    let drawW = availW;
    let drawH = drawW / imgAspect;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * imgAspect;
    }

    const posX = (widthPt - drawW) / 2;
    const posY = (heightPt - drawH) / 2;

    const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${posX.toFixed(2)} ${posY.toFixed(2)} cm\n/Im1 Do\nQ\n`;
    const obj5 = `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`;

    const enc = new TextEncoder();
    const p1 = enc.encode(pdf);
    const pStreamEnd = enc.encode('\nendstream\nendobj\n');

    const obj5Offset = p1.length + jpegBytes.length + pStreamEnd.length;
    offsets.push(obj5Offset);
    const p5 = enc.encode(obj5);

    const xrefOffset = obj5Offset + p5.length;
    let xref = `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach(off => {
      xref += String(off).padStart(10, '0') + ' 00000 n \n';
    });
    xref += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    const pXref = enc.encode(xref);

    const totalLen = p1.length + jpegBytes.length + pStreamEnd.length + p5.length + pXref.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    out.set(p1, pos); pos += p1.length;
    out.set(jpegBytes, pos); pos += jpegBytes.length;
    out.set(pStreamEnd, pos); pos += pStreamEnd.length;
    out.set(p5, pos); pos += p5.length;
    out.set(pXref, pos); pos += pXref.length;

    return out;
  }

  async function timetableExportTimetablePDF() {
    const btn = document.getElementById('btn-export-timetable-pdf');
    const canvas = await timetableRenderTimetableToCanvas();
    if (!canvas) {
      alert('Unable to render timetable graphic. Please ensure attendance data is loaded.');
      return;
    }

    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
      const base64 = dataUrl.split(',')[1];
      const binaryString = atob(base64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Standard A4 Landscape: 842 x 595 points
      const pdfBytes = buildPdfFromJpegBytes(bytes, canvas.width, canvas.height, 842, 595);
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      timetableDownloadBlobFile(blob, 'SPeCTRUM_Academic_Timetable.pdf');
      flashExportButtonSuccess(btn);
    } catch (err) {
      console.warn('[SPeCTRUM Timetable] Direct PDF build fallback to print dialog:', err);
      window.print();
    }
  }
