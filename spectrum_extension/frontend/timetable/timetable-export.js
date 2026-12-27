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

  function flashExportButtonSuccess() {
    // The three export buttons live in a closed menu, so the visible Export trigger shows the confirmation.
    const btn = document.getElementById('btn-tt-export');
    if (!btn || btn._isFlashingExport) return;
    btn._isFlashingExport = true;
    const origContent = btn.innerHTML;
    const lang = getTimetableLang();
    const expText = (lang === 'zh') ? '已导出' : ((lang === 'bm') ? 'Telah Dieksport' : 'Exported');
    btn.innerHTML = `
      <svg class="icon-svg" viewBox="0 0 24 24" style="stroke:currentColor;width:14px;height:14px;"><polyline points="20 6 9 17 4 12"/></svg>
      <span style="color:currentColor;font-weight:700;">${expText}</span>
    `;
    btn.disabled = true;
    setTimeout(() => {
      btn.innerHTML = origContent;
      btn.disabled = false;
      btn._isFlashingExport = false;
      if (typeof window !== 'undefined' && typeof window.updateTimetableTranslations === 'function') {
        window.updateTimetableTranslations();
      }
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
   * Read live Glass Tuner CSS custom properties so PNG/PDF exports match the
   * user's active tint, backlight opacity/size, and blur settings.
   */
  function getGlassTimetableExportOptics() {
    const defaults = {
      tintOp: 0.44,
      backlightOp: 0.44,
      backlightSize: 450,
      blurRadius: 9
    };
    if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
      return defaults;
    }
    try {
      const style = getComputedStyle(document.documentElement);
      const parseNum = (prop, fallback, min, max) => {
        const raw = style.getPropertyValue(prop);
        const val = parseFloat(raw);
        if (!Number.isFinite(val)) return fallback;
        return Math.min(max, Math.max(min, val));
      };
      return {
        tintOp: parseNum('--glass-tint-op', defaults.tintOp, 0.10, 0.85),
        backlightOp: parseNum('--glass-backlight-op', defaults.backlightOp, 0.0, 0.85),
        backlightSize: parseNum('--glass-backlight-size', defaults.backlightSize, 120, 800),
        blurRadius: parseNum('--glass-blur', defaults.blurRadius, 0, 32)
      };
    } catch (e) {
      return defaults;
    }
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

  /**
   * Draws a minimalist location pin icon onto Canvas 2D for venue display.
   */
  function drawCanvasVenuePin(ctx, x, y, size, color) {
    ctx.save();
    ctx.strokeStyle = color || '#FFFFFF';
    ctx.fillStyle = color || '#FFFFFF';
    ctx.lineWidth = Math.max(1.2, size * 0.12);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const r = size * 0.35;
    const cx = x + size * 0.5;
    const cy = y + r + size * 0.05;

    // Pin contour: circle top, pointed bottom
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.85, Math.PI * 0.15, true);
    ctx.lineTo(cx, y + size);
    ctx.closePath();
    ctx.stroke();

    // Center dot
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  async function timetableRenderTimetableToCanvas() {
    const themeMode = getActiveTimetableExportTheme();
    const theme = CANVAS_THEMES[themeMode] || CANVAS_THEMES.light;
    let bgData = null;
    if (theme.mode === 'glass') {
      bgData = await loadActiveWallpaperData();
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
    // Always include Monday to Friday (days 1..5); Saturday and Sunday only when they have sessions
    const activeDayIndices = [1, 2, 3, 4, 5];
    if (sessions.some(s => s && s.dayIndex === 6)) activeDayIndices.push(6);
    if (sessions.some(s => s && s.dayIndex === 0)) activeDayIndices.push(0);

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

    let bgDrawBounds = null;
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
        bgDrawBounds = { x: drawX, y: drawY, w: drawW, h: drawH };
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        // Subtle ambient glass tint overlay (preserves wallpaper clarity)
        ctx.fillStyle = 'rgba(10, 15, 26, 0.16)';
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

    const dayWeights = activeDayIndices.map(() => 1.0);
    const totalWeight = dayWeights.reduce((a, b) => a + b, 0);
    const unitW = availableW / totalWeight;

    // Precalculate positions & widths for all day columns
    const dayCols = [];
    let curColX = gridX + timeColW;
    activeDayIndices.forEach((dIdx, i) => {
      const colW = dayWeights[i] * unitW;
      dayCols.push({ dIdx, x: curColX, w: colW });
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
    const glassOptics = (theme.mode === 'glass') ? getGlassTimetableExportOptics() : null;
    const glassGridTintOp = glassOptics ? Math.min(0.44, Math.max(0.26, glassOptics.tintOp * 0.82)) : 0.42;
    ctx.fillStyle = glassOptics ? `rgba(15, 23, 42, ${glassGridTintOp.toFixed(3)})` : theme.gridBg;
    ctx.fillRect(gridX, gridY, gridW, gridH);
    ctx.strokeStyle = theme.gridBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(gridX, gridY, gridW, gridH);

    // Header Row background
    ctx.fillStyle = glassOptics ? `rgba(15, 23, 42, ${Math.min(0.56, glassGridTintOp + 0.10).toFixed(3)})` : theme.headerBg;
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
      const { dIdx, x: colX, w: dayColW } = colInfo;
      const dayName = DAY_NAMES[dIdx];

      if (colOffset > 0) {
        ctx.beginPath();
        ctx.moveTo(colX, gridY);
        ctx.lineTo(colX, gridY + gridH);
        ctx.strokeStyle = theme.gridBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      const fontSz = 20;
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

    // Per-course glow hues matching 33-glass-timetable.css (.tt-color-0..7)
    const GLASS_COURSE_GLOWS = [
      '207, 95, 63',   // 0: Coral / Terracotta
      '91, 167, 119',  // 1: Emerald / Sage
      '158, 102, 198', // 2: Violet / Lavender
      '224, 122, 138', // 3: Rose / Blush
      '160, 174, 192', // 4: Cool Silver / Slate
      '79, 146, 224',  // 5: Sky Blue
      '224, 170, 56',  // 6: Amber / Gold
      '56, 178, 172'   // 7: Teal / Cyan
    ];
    const uniqueCourseCodes = Array.from(new Set(
      sessions.filter(Boolean).map(s => timetableCleanSingleCourseCode(s.courseCode))
    )).sort();
    const getGlassGlowRgb = code => {
      const idx = Math.max(0, uniqueCourseCodes.indexOf(timetableCleanSingleCourseCode(code)));
      return GLASS_COURSE_GLOWS[idx % GLASS_COURSE_GLOWS.length];
    };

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

          const isGlassTheme = (theme && theme.mode === 'glass');
          const glassGlowRgb = isGlassTheme ? getGlassGlowRgb(s.courseCode) : null;
          const vCardRadius = isGlassTheme ? 13 : 8;
          const vCardMarginX = isGlassTheme ? 11 : 10;
          let cardX = colX + vCardMarginX;
          let cardW = dayColW - vCardMarginX * 2;
          if (s._totalCols > 1) {
            const singleW = (dayColW - vCardMarginX * 2) / s._totalCols;
            cardX = colX + vCardMarginX + s._colIndex * singleW;
            cardW = singleW - 8;
          }

          // Card Background & Border
          if (isGlassTheme) {
            const blOp = glassOptics ? glassOptics.backlightOp : 0.44;
            const blSize = glassOptics ? glassOptics.backlightSize : 450;
            const tintOp = glassOptics ? glassOptics.tintOp : 0.44;
            const blurRad = glassOptics ? glassOptics.blurRadius : 9;
            const hasImageBg = Boolean(bgData && bgData.type === 'image' && bgData.img && bgDrawBounds && 'filter' in ctx);

            ctx.save();
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(cardX, cardY, cardW, cardH, vCardRadius);
            } else {
              ctx.rect(cardX, cardY, cardW, cardH);
            }

            // 1. Elevation shadow + soft per-course outer glow behind floating glass card
            ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
            ctx.shadowBlur = 18;
            ctx.shadowOffsetY = 8;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
            ctx.fill();

            if (blOp > 0.01) {
              ctx.shadowColor = `rgba(${glassGlowRgb}, ${Math.min(0.60, blOp * 1.05).toFixed(3)})`;
              ctx.shadowBlur = 22;
              ctx.shadowOffsetY = 0;
              ctx.fill();
            }

            // Clear shadow for clipped interior
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            // 2. Backdrop blur of wallpaper (if custom image wallpaper)
            ctx.clip();
            const satBoost = (theme.saturateBoost !== undefined) ? theme.saturateBoost : 160;
            if (hasImageBg) {
              ctx.filter = `blur(${blurRad}px) saturate(${satBoost}%)`;
              ctx.drawImage(bgData.img, bgDrawBounds.x, bgDrawBounds.y, bgDrawBounds.w, bgDrawBounds.h);
              ctx.filter = 'none';
            }

            // 3. Dark frosted slate glass base (darker than empty grid cells for high legibility)
            const cardBaseAlpha = hasImageBg
              ? Math.min(0.84, Math.max(0.58, tintOp + 0.16))
              : Math.min(0.60, Math.max(0.32, tintOp * 0.85));
            ctx.fillStyle = `rgba(15, 23, 42, ${cardBaseAlpha.toFixed(3)})`;
            ctx.fill();

            // 4. Per-course top-left elliptical radial backlight (matches 33-glass-timetable.css)
            if (blOp > 0.005) {
              const rx = Math.max(cardW * 1.35, blSize * 1.45);
              const ry = Math.max(cardH * 1.15, 310);
              ctx.save();
              ctx.translate(cardX, cardY);
              ctx.scale(rx / ry, 1);
              const blGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
              blGrad.addColorStop(0, `rgba(${glassGlowRgb}, ${Math.min(0.85, blOp).toFixed(3)})`);
              blGrad.addColorStop(0.5, `rgba(${glassGlowRgb}, ${(blOp * 0.35).toFixed(3)})`);
              blGrad.addColorStop(1, `rgba(${glassGlowRgb}, 0)`);
              ctx.fillStyle = blGrad;
              ctx.fillRect(0, 0, cardW * (ry / rx) + 2, cardH + 2);
              ctx.restore();
            }

            // 5. Same-hue glass rim border
            ctx.strokeStyle = `rgba(${glassGlowRgb}, 0.62)`;
            ctx.lineWidth = 1.8;
            ctx.stroke();

            // 6. Inset top specular highlight reflection
            const sheen = (theme.specularSheen !== undefined) ? theme.specularSheen : 0.45;
            ctx.beginPath();
            ctx.moveTo(cardX + vCardRadius, cardY + 1.2);
            ctx.lineTo(cardX + cardW - vCardRadius, cardY + 1.2);
            ctx.strokeStyle = `rgba(255, 255, 255, ${sheen})`;
            ctx.lineWidth = 1.4;
            ctx.stroke();

            ctx.restore();
          } else {
            ctx.fillStyle = theme.cardBg;
            ctx.fillRect(cardX, cardY, cardW, cardH);
            ctx.strokeStyle = theme.cardBorder;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(cardX, cardY, cardW, cardH);
          }

          // Bold left accent stripe (Preserved for non-glass themes, removed for glass only)
          if (theme.mode !== 'glass') {
            let accentColor = theme.cardAccent;
            if (theme.mode !== 'light') {
              if (s.typeLabel === 'LEC') accentColor = '#34D399';
              else if (s.typeLabel === 'TUT') accentColor = '#FBBF24';
              else if (s.typeLabel === 'LAB') accentColor = '#C084FC';
              else accentColor = '#38BDF8';
            }
            ctx.save();
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(cardX, cardY, 6, cardH, [vCardRadius, 0, 0, vCardRadius]);
            } else {
              ctx.rect(cardX, cardY, 6, cardH);
            }
            ctx.fillStyle = accentColor;
            ctx.fill();
            ctx.restore();
          }

          const isCompactCard = (s.durHours && s.durHours < 1.5) || cardH < 130;
          const isShortCard = cardH < 58;
          const isCompactCol = cardW < 240;

          // Centered vertical stack matching live UI (.tt-session-card)
          const padX = isCompactCol ? 10 : 14;
          const maxContentW = Math.max(40, cardW - padX * 2);
          const centerX = cardX + cardW / 2;

          const codeFontSize = isTall ? (isCompactCol ? 15 : 17.5) : (isCompactCol ? 13.5 : 15);
          const codeFont = `800 ${codeFontSize}px "JetBrains Mono", monospace`;
          const tagFontSize = isTall ? 12 : 11;
          const tagFont = `700 ${tagFontSize}px "JetBrains Mono", monospace`;
          const tagH = isTall ? 21 : 18;
          const titleFontSize = isTall ? (isCompactCol ? 15.5 : 17.5) : (isCompactCol ? 13.5 : 14.5);
          const titleFont = `800 ${titleFontSize}px "Hanken Grotesk", sans-serif`;
          const metaFontSize = isTall ? (isCompactCol ? 13.5 : 14.5) : (isCompactCol ? 12 : 12.5);
          const metaFont = `600 ${metaFontSize}px "JetBrains Mono", monospace`;

          const truncateToWidth = (text, maxW) => {
            if (!text || ctx.measureText(text).width <= maxW) return text || '';
            let out = text;
            while (out.length > 3 && ctx.measureText(out + '…').width > maxW) {
              out = out.slice(0, -1);
            }
            return out + '…';
          };

          // Build header metrics: "CODE · ACRONYM" + [TYPE] pill centered on one line
          const cleanCode = timetableCleanSingleCourseCode(s.courseCode);
          const sessAcronym = getSessionAcronym(s.courseName, s.courseCode);
          const fullCodeText = sessAcronym ? `${cleanCode} · ${sessAcronym}` : cleanCode;

          ctx.font = tagFont;
          const hasTag = Boolean(s.typeLabel);
          const tagW = hasTag ? Math.max(isTall ? 40 : 34, ctx.measureText(s.typeLabel).width + (isTall ? 14 : 10)) : 0;
          const headerGap = hasTag ? (isTall ? 8 : 6) : 0;

          ctx.font = codeFont;
          let displayCodeText = fullCodeText;
          let showTag = hasTag;
          if (ctx.measureText(displayCodeText).width + headerGap + tagW > maxContentW) {
            if (ctx.measureText(cleanCode).width + headerGap + tagW <= maxContentW) {
              displayCodeText = cleanCode;
            } else if (ctx.measureText(cleanCode).width <= maxContentW) {
              displayCodeText = cleanCode;
              showTag = false;
            } else {
              showTag = false;
              displayCodeText = truncateToWidth(cleanCode, maxContentW);
            }
          }
          const codeW = ctx.measureText(displayCodeText).width;
          const headerRowH = Math.max(codeFontSize + 3, showTag ? tagH : 0);

          // Build body lines to measure total stack height for vertical centering
          const stackGap = isTall ? 5 : 2;
          const items = [{ kind: 'header', h: headerRowH }];

          if (!isShortCard) {
            ctx.font = titleFont;
            const maxTitleLines = isTall ? 2 : 1;
            const titleLines = wrapCanvasTitle(str => ctx.measureText(str).width, s.courseName, maxContentW, maxTitleLines);
            const titleLineH = isTall ? 22 : 17;
            if (titleLines.length > 0) {
              items.push({ kind: 'title', lines: titleLines, lineH: titleLineH, h: titleLines.length * titleLineH });
            }

            const metaLineH = isTall ? 19 : 15;
            if (isCompactCard && cardH < 88) {
              // Tight card: combine time · venue · occ on one line
              ctx.font = metaFont;
              const combined = [s.timeStr, s.venue, s.occ].filter(Boolean).join(' · ');
              if (combined) {
                items.push({ kind: 'meta', text: truncateToWidth(combined, maxContentW), color: theme.timeText || theme.durText, h: metaLineH });
              }
            } else {
              if (s.timeStr) {
                items.push({ kind: 'meta', text: s.timeStr, color: theme.timeText || theme.durText, h: metaLineH });
              }
              if (s.venue) {
                items.push({ kind: 'venue', text: s.venue, h: metaLineH });
              }
              if (s.occ) {
                ctx.font = metaFont;
                items.push({ kind: 'meta', text: truncateToWidth(s.occ, maxContentW), color: theme.occText, h: metaLineH });
              }
            }
          }

          // Drop trailing items if the stack would exceed card height
          const padY = isTall ? 10 : 4;
          const calcTotalH = arr => arr.reduce((sum, it) => sum + it.h, 0) + Math.max(0, arr.length - 1) * stackGap;
          while (items.length > 1 && calcTotalH(items) > cardH - padY * 2) {
            items.pop();
          }

          const totalStackH = calcTotalH(items);
          let curY = cardY + Math.max(padY, (cardH - totalStackH) / 2);

          if (isGlassTheme) {
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.60)';
            ctx.shadowBlur = 3;
            ctx.shadowOffsetY = 1;
          }

          items.forEach(item => {
            if (item.kind === 'header') {
              const totalHdrW = codeW + (showTag ? headerGap + tagW : 0);
              const hdrLeftX = centerX - totalHdrW / 2;
              const midY = curY + item.h / 2;

              ctx.font = codeFont;
              ctx.fillStyle = theme.codeText;
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(displayCodeText, hdrLeftX, midY);

              if (showTag) {
                const tagX = hdrLeftX + codeW + headerGap;
                const tagY = midY - tagH / 2;
                if (isGlassTheme) {
                  ctx.shadowColor = 'transparent';
                  ctx.shadowBlur = 0;
                  ctx.shadowOffsetY = 0;
                }
                ctx.fillStyle = isGlassTheme ? `rgba(${glassGlowRgb}, 0.28)` : theme.tagBg;
                ctx.beginPath();
                if (typeof ctx.roundRect === 'function') {
                  ctx.roundRect(tagX, tagY, tagW, tagH, 4);
                } else {
                  ctx.rect(tagX, tagY, tagW, tagH);
                }
                ctx.fill();
                ctx.strokeStyle = isGlassTheme ? `rgba(${glassGlowRgb}, 0.72)` : theme.tagBorder;
                ctx.lineWidth = 1;
                ctx.stroke();

                if (isGlassTheme) {
                  ctx.shadowColor = 'rgba(0, 0, 0, 0.50)';
                  ctx.shadowBlur = 2;
                  ctx.shadowOffsetY = 1;
                }
                ctx.fillStyle = theme.tagText;
                ctx.font = tagFont;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(s.typeLabel, tagX + tagW / 2, midY + 0.5);

                if (isGlassTheme) {
                  ctx.shadowColor = 'rgba(0, 0, 0, 0.60)';
                  ctx.shadowBlur = 3;
                  ctx.shadowOffsetY = 1;
                }
              }
            } else if (item.kind === 'title') {
              ctx.font = titleFont;
              ctx.fillStyle = theme.titleText;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              item.lines.forEach((tLine, idx) => {
                ctx.fillText(tLine, centerX, curY + idx * item.lineH + item.lineH / 2);
              });
            } else if (item.kind === 'venue') {
              ctx.font = metaFont;
              ctx.fillStyle = theme.venueText;
              const pinSize = isTall ? 13 : 11;
              const pinGap = 5;
              const displayVenue = truncateToWidth(item.text, Math.max(24, maxContentW - pinSize - pinGap));
              const vW = ctx.measureText(displayVenue).width;
              const totalVW = pinSize + pinGap + vW;
              const vStartX = centerX - totalVW / 2;
              const midY = curY + item.h / 2;

              drawCanvasVenuePin(ctx, vStartX, midY - pinSize / 2, pinSize, theme.venueText);
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(displayVenue, vStartX + pinSize + pinGap, midY);
            } else if (item.kind === 'meta') {
              ctx.font = metaFont;
              ctx.fillStyle = item.color;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(item.text, centerX, curY + item.h / 2);
            }

            curY += item.h + stackGap;
          });

          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          if (isGlassTheme) {
            ctx.restore();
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
