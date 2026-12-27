// Seasonal & Academic Period Monoline Skin Engine (UM 2026/2027 Calendar)
// Priority: Public & Festive Holidays > Campus Events & Academic Periods > Default
const SeasonalSkins = (() => {
  const STORAGE_MODE_KEY = 'seasonalSkinMode';
  const STORAGE_INTENSITY_KEY = 'seasonalSkinIntensity';
  const STORAGE_CAL_CELLS_KEY = 'seasonalCalendarCells';
  const LS_MODE_KEY = 'spectrum_seasonal_skin_mode';
  const LS_INTENSITY_KEY = 'spectrum_seasonal_skin_intensity';
  const LS_CAL_CELLS_KEY = 'spectrum_seasonal_cal_cells';

  // Priority 1: All 18 Public & Festive Holidays from UM Academic Calendar 2026/2027
  // Format: YYYY-MM-DD (local date, inclusive)
  const HOLIDAY_SCHEDULE = [
    { id: 'deepavali', start: '2026-11-07', end: '2026-11-09', label: 'Deepavali' },
    { id: 'christmas', start: '2026-12-24', end: '2026-12-26', label: 'Christmas Day' },
    { id: 'new-year', start: '2026-12-31', end: '2027-01-02', label: 'New Year' },
    { id: 'thaipusam', start: '2027-01-22', end: '2027-01-22', label: 'Thaipusam' },
    { id: 'federal-territory', start: '2027-02-01', end: '2027-02-01', label: 'Federal Territory Day' },
    { id: 'cny', start: '2027-02-05', end: '2027-02-09', label: 'Chinese New Year' },
    { id: 'nuzul-quran', start: '2027-02-24', end: '2027-02-24', label: 'Nuzul Al-Quran' },
    { id: 'eid-fitri', start: '2027-03-09', end: '2027-03-13', label: 'Eidul Fitri' },
    { id: 'labour-day', start: '2027-05-01', end: '2027-05-01', label: 'Labour Day' },
    { id: 'eid-adha', start: '2027-05-17', end: '2027-05-18', label: 'Eidul Adha' },
    { id: 'wesak', start: '2027-05-20', end: '2027-05-20', label: 'Wesak Day' },
    { id: 'kaamatan', start: '2027-05-30', end: '2027-05-31', label: 'Kaamatan Festival' },
    { id: 'gawai', start: '2027-06-01', end: '2027-06-02', label: 'Gawai Day' },
    { id: 'awal-muharram', start: '2027-06-06', end: '2027-06-06', label: 'Awal Muharram' },
    { id: 'king-birthday', start: '2027-06-07', end: '2027-06-07', label: "King's Birthday" },
    { id: 'maulidur-rasul', start: '2027-08-15', end: '2027-08-15', label: 'Maulidur Rasul' },
    { id: 'national-day', start: '2027-08-30', end: '2027-08-31', label: 'National Day' },
    { id: 'malaysia-day', start: '2027-09-15', end: '2027-09-16', label: 'Malaysia Day' }
  ];

  // Priority 2: Campus Events & Academic Periods (covers Sem I, Sem II, Special Sem & Page 2 events)
  const ACADEMIC_SCHEDULE = [
    { id: 'academia-day', start: '2026-10-05', end: '2026-10-05', label: 'Academia Day' },
    { id: 'international-week', start: '2026-10-19', end: '2026-10-23', label: 'International Week' },
    { id: 'mid-break', start: '2026-11-30', end: '2026-12-06', label: 'Mid-Sem I Break' },
    { id: 'revision', start: '2027-01-18', end: '2027-01-24', label: 'Revision Week' },
    { id: 'exams', start: '2027-01-25', end: '2027-02-04', label: 'Final Exams' },
    { id: 'semester-break', start: '2027-02-05', end: '2027-02-28', label: 'Semester I Break' },
    { id: 'mid-break', start: '2027-04-19', end: '2027-04-25', label: 'Mid-Sem II Break' },
    { id: 'revision', start: '2027-06-14', end: '2027-06-20', label: 'Revision Week' },
    { id: 'exams', start: '2027-06-21', end: '2027-07-04', label: 'Final Exams' },
    { id: 'semester-break', start: '2027-07-05', end: '2027-07-25', label: 'Semester II Break' },
    { id: 'exams', start: '2027-09-06', end: '2027-09-12', label: 'Special Sem Exams' },
    { id: 'semester-break', start: '2027-09-13', end: '2027-09-19', label: 'Special Sem Break' }
  ];

  // Skin Catalog: metadata + dual-channel mask assets (when generated under icons/seasonal/<id>/)
  const CATALOG = {
    'cny': {
      name: 'Chinese New Year',
      short: 'CNY',
      group: 'holiday',
      art: { header1: 'lantern', header2: 'firecrackers', pill: 'lantern', bgHero: 'lion', bgSub: 'cloud', sway: true }
    },
    'deepavali': {
      name: 'Deepavali',
      short: 'DEEPAVALI',
      group: 'holiday',
      art: { header1: 'garland', header2: 'diya', pill: 'diya', bgHero: 'kolam', bgSub: 'peacock', sway: false }
    },
    'christmas': {
      name: 'Christmas Day',
      short: 'CHRISTMAS',
      group: 'holiday',
      art: { header1: 'bells', header2: 'snowflake', pill: 'snowflake', bgHero: 'tree', bgSub: 'holly', sway: true }
    },
    'new-year': {
      name: 'New Year',
      short: 'NEW YEAR',
      group: 'holiday',
      art: { header1: 'firework', header2: 'clock', pill: 'firework', bgHero: 'flutes', bgSub: 'ribbon', sway: false }
    },
    'thaipusam': {
      name: 'Thaipusam',
      short: 'THAIPUSAM',
      group: 'holiday',
      art: { header1: 'vel', header2: 'pot', pill: 'vel', bgHero: 'kavadi', bgSub: 'temple', sway: false }
    },
    'federal-territory': {
      name: 'Federal Territory Day',
      short: 'FT DAY',
      group: 'holiday',
      art: { header1: 'kl-tower', header2: 'emblem', pill: 'emblem', bgHero: 'twin-towers', bgSub: 'skyline', sway: false }
    },
    'nuzul-quran': {
      name: 'Nuzul Al-Quran',
      short: 'NUZUL QURAN',
      group: 'holiday',
      art: { header1: 'fanous', header2: 'star', pill: 'star', bgHero: 'rehal', bgSub: 'mihrab', sway: true }
    },
    'eid-fitri': {
      name: 'Eidul Fitri',
      short: 'EIDUL FITRI',
      group: 'holiday',
      art: { header1: 'crescent', header2: 'ketupat', pill: 'crescent', bgHero: 'pelita', bgSub: 'mosque', sway: true }
    },
    'labour-day': {
      name: 'Labour Day',
      short: 'LABOUR DAY',
      group: 'holiday',
      art: { header1: 'gear', header2: 'wheat', pill: 'gear', bgHero: 'handshake', bgSub: 'wrench', sway: false }
    },
    'eid-adha': {
      name: 'Eidul Adha',
      short: 'EIDUL ADHA',
      group: 'holiday',
      art: { header1: 'fanoos', header2: 'palm', pill: 'fanoos', bgHero: 'arch', bgSub: 'border', sway: true }
    },
    'wesak': {
      name: 'Wesak Day',
      short: 'WESAK',
      group: 'holiday',
      art: { header1: 'lantern', header2: 'leaf', pill: 'lotus', bgHero: 'lotus', bgSub: 'wheel', sway: true }
    },
    'kaamatan': {
      name: 'Kaamatan Festival',
      short: 'KAAMATAN',
      group: 'holiday',
      art: { header1: 'paddy', header2: 'sompoton', pill: 'paddy', bgHero: 'kinabalu', bgSub: 'weave', sway: false }
    },
    'gawai': {
      name: 'Gawai Day',
      short: 'GAWAI',
      group: 'holiday',
      art: { header1: 'paddy', header2: 'jar', pill: 'hornbill', bgHero: 'hornbill', bgSub: 'shield', sway: false }
    },
    'awal-muharram': {
      name: 'Awal Muharram',
      short: 'MAAL HIJRAH',
      group: 'holiday',
      art: { header1: 'lantern', header2: 'star', pill: 'crescent', bgHero: 'crescent', bgSub: 'arch', sway: true }
    },
    'king-birthday': {
      name: "King's Birthday",
      short: 'AGONG DAY',
      group: 'holiday',
      art: { header1: 'hibiscus', header2: 'crest', pill: 'crown', bgHero: 'crown', bgSub: 'keris', sway: false }
    },
    'maulidur-rasul': {
      name: 'Maulidur Rasul',
      short: 'MAULIDUR RASUL',
      group: 'holiday',
      art: { header1: 'lantern', header2: 'crescent', pill: 'dome', bgHero: 'dome', bgSub: 'geometric', sway: true }
    },
    'national-day': {
      name: 'National Day',
      short: 'MERDEKA',
      group: 'holiday',
      art: { header1: 'star', header2: 'ribbon', pill: 'hibiscus', bgHero: 'hibiscus', bgSub: 'towers', sway: false }
    },
    'malaysia-day': {
      name: 'Malaysia Day',
      short: 'MALAYSIA DAY',
      group: 'holiday',
      art: { header1: 'crescent-star', header2: 'hibiscus', pill: 'hibiscus', bgHero: 'skyline', bgSub: 'hornbill', sway: false }
    },
    'exams': {
      name: 'Final Examination',
      short: 'FINAL EXAMS',
      group: 'academic',
      art: { header1: 'lamp', header2: 'night', pill: 'hourglass', bgHero: 'hourglass', bgSub: 'pen', sway: false }
    },
    'revision': {
      name: 'Revision Week',
      short: 'REVISION',
      group: 'academic',
      art: { header1: 'timer', header2: 'tea', pill: 'books', bgHero: 'books', bgSub: 'notebook', sway: false }
    },
    'mid-break': {
      name: 'Mid-Semester Break',
      short: 'MID-SEM BREAK',
      group: 'academic',
      art: { header1: 'coffee', header2: 'plant', pill: 'coffee', bgHero: 'book', bgSub: 'headphones', sway: false }
    },
    'semester-break': {
      name: 'Semester Break',
      short: 'SEM BREAK',
      group: 'academic',
      art: { header1: 'palm', header2: 'sunglasses', pill: 'suitcase', bgHero: 'suitcase', bgSub: 'camera', sway: false }
    },
    'academia-day': {
      name: 'Academia Day',
      short: 'ACADEMIA DAY',
      group: 'academic',
      art: { header1: 'scroll', header2: 'laurel', pill: 'cap', bgHero: 'cap', bgSub: 'torch', sway: false }
    },
    'international-week': {
      name: 'International Week',
      short: 'INTL WEEK',
      group: 'academic',
      art: { header1: 'plane', header2: 'compass', pill: 'globe', bgHero: 'globe', bgSub: 'bridge', sway: false }
    }
  };

  let currentMode = 'auto';
  let currentIntensity = 'subtle';
  let calendarCellsEnabled = true;
  let layoutSeed = 1;
  const LS_SEED_KEY = 'spectrum_seasonal_skin_seed';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createSparkleSvg(size) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('class', 'seasonal-sparkle');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', 'M12 2 L14.2 9.8 L22 12 L14.2 14.2 L12 22 L9.8 14.2 L2 12 L9.8 9.8 Z');
    svg.appendChild(p);
    return svg;
  }

  function formatDateKey(date) {
    const d = (date instanceof Date && !isNaN(date.getTime())) ? date : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseDateKey(dateOrKey) {
    if (typeof dateOrKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateOrKey)) {
      const p = dateOrKey.split('-').map(Number);
      return { key: dateOrKey, date: new Date(p[0], p[1] - 1, p[2]) };
    }
    const d = (dateOrKey instanceof Date && !isNaN(dateOrKey.getTime())) ? dateOrKey : new Date();
    return { key: formatDateKey(d), date: new Date(d.getFullYear(), d.getMonth(), d.getDate()) };
  }

  function shiftDateKey(dateObj, deltaDays) {
    const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + deltaDays);
    return formatDateKey(d);
  }

  function resolveRawEntry(key, dateObj) {
    // Priority 1: Public & Festive Holidays always win on overlap
    for (let i = 0; i < HOLIDAY_SCHEDULE.length; i++) {
      const h = HOLIDAY_SCHEDULE[i];
      if (key >= h.start && key <= h.end) {
        return { id: h.id, label: h.label, source: 'holiday', start: h.start, end: h.end };
      }
    }

    // Priority 2: Campus events & academic periods
    for (let i = 0; i < ACADEMIC_SCHEDULE.length; i++) {
      const a = ACADEMIC_SCHEDULE[i];
      if (key >= a.start && key <= a.end) {
        return { id: a.id, label: a.label, source: 'academic', start: a.start, end: a.end };
      }
    }

    // Fallback to UmAcademicCalendar if date falls into a non-teaching period
    if (typeof UmAcademicCalendar !== 'undefined' && typeof UmAcademicCalendar.on === 'function') {
      const cal = UmAcademicCalendar.on(dateObj || new Date());
      if (cal && cal.kind && CATALOG[cal.kind]) {
        return { id: cal.kind, label: cal.label || CATALOG[cal.kind].name, source: 'academic', start: key, end: key };
      }
    }

    return null;
  }

  function resolveForDate(date) {
    const parsed = parseDateKey(date);
    const entry = resolveRawEntry(parsed.key, parsed.date);
    if (!entry) return null;
    return { id: entry.id, label: entry.label, source: entry.source };
  }

  function resolveCellForDate(dateOrKey) {
    const parsed = parseDateKey(dateOrKey);
    const entry = resolveRawEntry(parsed.key, parsed.date);
    if (!entry || !CATALOG[entry.id]) return null;

    const prevKey = shiftDateKey(parsed.date, -1);
    const nextKey = shiftDateKey(parsed.date, 1);
    const prevDate = new Date(parsed.date.getFullYear(), parsed.date.getMonth(), parsed.date.getDate() - 1);
    const nextDate = new Date(parsed.date.getFullYear(), parsed.date.getMonth(), parsed.date.getDate() + 1);
    const prevEntry = resolveRawEntry(prevKey, prevDate);
    const nextEntry = resolveRawEntry(nextKey, nextDate);

    const isStart = !prevEntry || prevEntry.id !== entry.id;
    const isEnd = !nextEntry || nextEntry.id !== entry.id;
    const span = (isStart && isEnd) ? 'single' : (isStart ? 'start' : (isEnd ? 'end' : 'mid'));

    // Day offset inside the schedule entry (for cycling through the 4 monoline motifs)
    let dayIndex = 0;
    if (entry.start && /^\d{4}-\d{2}-\d{2}$/.test(entry.start)) {
      const sp = entry.start.split('-').map(Number);
      const startDt = new Date(sp[0], sp[1] - 1, sp[2]);
      dayIndex = Math.max(0, Math.round((parsed.date - startDt) / 86400000));
    }

    const meta = CATALOG[entry.id];
    const art = meta.art || null;
    let motifKey = null;
    let p1Url = null;
    let p2Url = null;
    if (art) {
      const pool = Array.from(new Set([art.bgHero, art.header1, art.header2, art.bgSub].filter(Boolean)));
      motifKey = pool[dayIndex % pool.length] || art.bgHero;
      p1Url = assetUrl(entry.id, motifKey, 'p1');
      p2Url = assetUrl(entry.id, motifKey, 'p2');
    }

    return {
      id: entry.id,
      label: entry.label,
      short: meta.short,
      source: entry.source,
      isStart,
      isEnd,
      span,
      dayIndex,
      isMonday: parsed.date.getDay() === 1,
      hasArt: !!art,
      motifKey,
      p1Url,
      p2Url
    };
  }

  function escapeAttr(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderCellMotifHtml(cellInfo, variant) {
    if (!cellInfo || !cellInfo.hasArt || !cellInfo.p1Url || !cellInfo.p2Url) return '';
    const m1 = `-webkit-mask-image:url(&quot;${escapeAttr(cellInfo.p1Url)}&quot;);mask-image:url(&quot;${escapeAttr(cellInfo.p1Url)}&quot;);`;
    const m2 = `-webkit-mask-image:url(&quot;${escapeAttr(cellInfo.p2Url)}&quot;);mask-image:url(&quot;${escapeAttr(cellInfo.p2Url)}&quot;);`;
    const inner = `<span class="seasonal-motif"><span class="seasonal-motif-layer seasonal-motif-p1" style="${m1}"></span><span class="seasonal-motif-layer seasonal-motif-p2" style="${m2}"></span></span>`;
    if (variant === 'mini') {
      return `<span class="mini-cal-seasonal-art" aria-hidden="true">${inner}</span>`;
    }
    if (variant === 'panel') {
      return `<span class="cm-panel-seasonal-icon" aria-hidden="true">${inner}</span>`;
    }
    return `<div class="cm-seasonal-art" aria-hidden="true">${inner}</div>`;
  }

  function renderDayPanelBannerHtml(dateOrKey) {
    if (!calendarCellsEnabled) return '';
    const info = resolveCellForDate(dateOrKey);
    if (!info) return '';
    const iconHtml = renderCellMotifHtml(info, 'panel');
    const kindText = info.source === 'holiday' ? 'Public Holiday' : 'Academic Period';
    return `<div class="cm-panel-seasonal-banner" data-seasonal-cell="${escapeAttr(info.id)}" data-seasonal-group="${escapeAttr(info.source)}">` +
      iconHtml +
      `<div class="cm-panel-seasonal-text"><span class="cm-panel-seasonal-title">${escapeAttr(info.label)}</span>` +
      `<span class="cm-panel-seasonal-kind">${kindText}</span></div></div>`;
  }

  function assetUrl(skinId, motifKey, channel) {
    const rel = `../icons/seasonal/${skinId}/${motifKey}-${channel}.png`;
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
      return chrome.runtime.getURL(`icons/seasonal/${skinId}/${motifKey}-${channel}.png`);
    }
    return rel;
  }

  function createMotifNode(skinId, motifKey, widthPx, heightPx, sway) {
    const wrap = document.createElement('span');
    wrap.className = 'seasonal-motif' + (sway ? ' seasonal-motif-sway' : '');
    wrap.style.width = widthPx + 'px';
    wrap.style.height = heightPx + 'px';

    const p1 = document.createElement('span');
    p1.className = 'seasonal-motif-layer seasonal-motif-p1';
    const url1 = `url("${assetUrl(skinId, motifKey, 'p1')}")`;
    p1.style.webkitMaskImage = url1;
    p1.style.maskImage = url1;

    const p2 = document.createElement('span');
    p2.className = 'seasonal-motif-layer seasonal-motif-p2';
    const url2 = `url("${assetUrl(skinId, motifKey, 'p2')}")`;
    p2.style.webkitMaskImage = url2;
    p2.style.maskImage = url2;

    wrap.appendChild(p1);
    wrap.appendChild(p2);
    return wrap;
  }

  function clearSlots() {
    document.querySelectorAll(
      '.seasonal-atmosphere-layer, .seasonal-hanging-art, .seasonal-bleed-hero, .seasonal-bleed-companion, .seasonal-scatter-layer, .seasonal-pill-chip'
    ).forEach(el => el.remove());
  }

  function renderSlots(skinId, resolvedLabel) {
    clearSlots();
    const root = document.documentElement;
    if (!skinId || !CATALOG[skinId]) {
      if (root) root.removeAttribute('data-seasonal-has-art');
      return;
    }
    const entry = CATALOG[skinId];
    const art = entry.art;
    const isFull = root && root.classList.contains('is-full-tab');

    if (root) {
      if (art) {
        root.setAttribute('data-seasonal-has-art', '1');
        root.style.setProperty('--seasonal-mask-hero', `url("${assetUrl(skinId, art.bgHero, 'p1')}")`);
        root.style.setProperty('--seasonal-mask-sub', `url("${assetUrl(skinId, art.bgSub, 'p1')}")`);
        root.style.setProperty('--seasonal-mask-h1', `url("${assetUrl(skinId, art.header1, 'p1')}")`);
        root.style.setProperty('--seasonal-mask-h2', `url("${assetUrl(skinId, art.header2, 'p1')}")`);
      } else {
        root.removeAttribute('data-seasonal-has-art');
      }
    }

    // 0. Full-surface atmospheric vignette + subtle accent frame
    if (document.body) {
      const atmo = document.createElement('div');
      atmo.className = 'seasonal-atmosphere-layer';
      atmo.setAttribute('aria-hidden', 'true');
      document.body.appendChild(atmo);
    }

    if (art && document.body) {
      // 1. Staggered hanging top ornaments on 1px cords (high/low offset, button-safe)
      const hang = document.createElement('div');
      hang.className = 'seasonal-hanging-art';
      hang.setAttribute('aria-hidden', 'true');
      const sz1 = isFull ? 58 : 44;
      const sz2 = isFull ? 44 : 34;

      if (art.header1) {
        const drop1 = document.createElement('div');
        drop1.className = 'seasonal-hang-drop' + (art.sway ? ' seasonal-motif-sway' : '');
        const cord1 = document.createElement('span');
        cord1.className = 'seasonal-cord';
        cord1.style.height = (isFull ? 16 : 8) + 'px';
        drop1.appendChild(cord1);
        drop1.appendChild(createMotifNode(skinId, art.header1, sz1, Math.round(sz1 * 1.18), false));
        hang.appendChild(drop1);
      }
      if (art.header2) {
        const drop2 = document.createElement('div');
        drop2.className = 'seasonal-hang-drop';
        const cord2 = document.createElement('span');
        cord2.className = 'seasonal-cord';
        cord2.style.height = (isFull ? 38 : 22) + 'px';
        drop2.appendChild(cord2);
        drop2.appendChild(createMotifNode(skinId, art.header2, sz2, Math.round(sz2 * 1.32), false));
        hang.appendChild(drop2);
      }
      document.body.appendChild(hang);

      // 2. Diagonal Bleed Hero (bottom-right) + Companion (bottom-left)
      if (art.bgHero) {
        const hero = document.createElement('div');
        hero.className = 'seasonal-bleed-hero';
        hero.setAttribute('aria-hidden', 'true');
        const hw = isFull ? 275 : 196;
        const hh = isFull ? 290 : 208;
        hero.appendChild(createMotifNode(skinId, art.bgHero, hw, hh, false));
        document.body.appendChild(hero);
      }
      if (art.bgSub) {
        const comp = document.createElement('div');
        comp.className = 'seasonal-bleed-companion';
        comp.setAttribute('aria-hidden', 'true');
        const cw = isFull ? 156 : 108;
        const ch = isFull ? 96 : 68;
        comp.appendChild(createMotifNode(skinId, art.bgSub, cw, ch, false));
        document.body.appendChild(comp);
      }

      // 3. Far-ground Seeded Scatter Field (varied sizes, angles, safe pockets)
      const scatter = document.createElement('div');
      scatter.className = 'seasonal-scatter-layer';
      scatter.setAttribute('aria-hidden', 'true');

      const rng = mulberry32(hashString(skinId + ':' + layoutSeed));
      const motifPool = [art.bgSub, art.header1, art.header2, art.bgHero].filter(Boolean);
      // Safe negative-space anchor pockets [leftPct, topPct, minSize, maxSize]
      const pockets = isFull
        ? [
            [7, 13, 34, 52],
            [42, 11, 30, 48],
            [63, 15, 22, 34],
            [90, 34, 42, 68],
            [52, 46, 36, 58],
            [80, 56, 48, 76],
            [36, 74, 34, 56],
            [62, 82, 44, 72],
            [48, 28, 16, 24],
            [73, 40, 14, 22],
            [86, 68, 16, 24]
          ]
        : [
            [6, 18, 28, 42],
            [52, 16, 24, 38],
            [86, 36, 34, 52],
            [42, 72, 30, 46],
            [66, 56, 14, 20],
            [24, 84, 14, 20]
          ];

      const isExp = currentIntensity === 'expressive';
      pockets.forEach((p, idx) => {
        const [bx, by, minS, maxS] = p;
        const x = bx + (rng() - 0.5) * 6;
        const y = by + (rng() - 0.5) * 6;
        const size = Math.round(minS + rng() * (maxS - minS));
        const angle = Math.round((rng() - 0.5) * 44);
        const op = (isExp ? 0.18 : 0.10) + rng() * (isExp ? 0.14 : 0.09);

        const item = document.createElement('div');
        item.className = 'seasonal-scatter-item';
        item.style.left = x.toFixed(1) + '%';
        item.style.top = y.toFixed(1) + '%';
        item.style.opacity = op.toFixed(2);
        item.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`;

        const inner = document.createElement('div');
        inner.className = 'seasonal-scatter-inner';
        inner.style.setProperty('--float-dur', (6.5 + rng() * 5.5).toFixed(1) + 's');
        inner.style.setProperty('--float-delay', (-rng() * 6).toFixed(1) + 's');

        // Last 2-3 small pockets render crisp 4-point sparkles for depth contrast
        const isSparkle = maxS <= 24;
        if (isSparkle) {
          inner.appendChild(createSparkleSvg(size));
        } else {
          const mk = motifPool[(idx + Math.floor(rng() * motifPool.length)) % motifPool.length];
          inner.appendChild(createMotifNode(skinId, mk, size, size, false));
        }

        item.appendChild(inner);
        scatter.appendChild(item);
      });

      document.body.appendChild(scatter);
    }

    // 4. Seasonal chip next to header title / week pill
    const pillHosts = [
      document.querySelector('.popup-logo'),
      document.querySelector('.header-center-title')
    ].filter(Boolean);
    pillHosts.forEach(host => {
      const chip = document.createElement('span');
      chip.className = 'seasonal-pill-chip';
      chip.title = resolvedLabel || entry.name;
      if (art && art.pill) {
        chip.appendChild(createMotifNode(skinId, art.pill, 14, 14, false));
      }
      const txt = document.createElement('span');
      txt.textContent = entry.short;
      chip.appendChild(txt);
      host.appendChild(chip);
    });
  }

  function apply(mode, intensity, broadcast) {
    currentMode = mode || 'auto';
    currentIntensity = (intensity === 'expressive') ? 'expressive' : 'subtle';

    let activeSkin = null;
    let activeLabel = '';

    if (currentMode === 'auto') {
      const resolved = resolveForDate(new Date());
      if (resolved) {
        activeSkin = resolved.id;
        activeLabel = resolved.label;
      }
    } else if (currentMode !== 'off' && CATALOG[currentMode]) {
      activeSkin = currentMode;
      activeLabel = CATALOG[currentMode].name;
    }

    const root = document.documentElement;
    if (root) {
      if (activeSkin) {
        root.setAttribute('data-seasonal-skin', activeSkin);
      } else {
        root.removeAttribute('data-seasonal-skin');
      }
      root.setAttribute('data-seasonal-intensity', currentIntensity);
    }

    renderSlots(activeSkin, activeLabel);
    syncPreferencesUi(activeSkin, activeLabel);

    try {
      localStorage.setItem(LS_MODE_KEY, currentMode);
      localStorage.setItem(LS_INTENSITY_KEY, currentIntensity);
    } catch (e) {}

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const payload = {};
      payload[STORAGE_MODE_KEY] = currentMode;
      payload[STORAGE_INTENSITY_KEY] = currentIntensity;
      chrome.storage.local.set(payload);
      if (broadcast && chrome.runtime && chrome.runtime.sendMessage) {
        try {
          chrome.runtime.sendMessage({
            type: 'SEASONAL_SKIN_CHANGED',
            mode: currentMode,
            intensity: currentIntensity
          });
        } catch (e) {}
      }
    }
  }

  function syncPreferencesUi(activeSkin, activeLabel) {
    const sel = document.getElementById('sel-seasonal-skin-mode');
    if (sel && sel.value !== currentMode) sel.value = currentMode;

    const selInt = document.getElementById('sel-seasonal-skin-intensity');
    if (selInt && selInt.value !== currentIntensity) selInt.value = currentIntensity;

    const badge = document.getElementById('pref-seasonal-badge');
    if (badge) {
      if (currentMode === 'off') {
        badge.textContent = 'OFF';
      } else if (activeSkin && CATALOG[activeSkin]) {
        badge.textContent = (currentMode === 'auto' ? 'AUTO · ' : 'PREVIEW · ') + CATALOG[activeSkin].short;
      } else {
        badge.textContent = 'AUTO (DEFAULT)';
      }
    }

    const statusEl = document.getElementById('pref-seasonal-status-text');
    if (statusEl) {
      if (currentMode === 'off') {
        statusEl.textContent = 'Seasonal skins disabled';
      } else if (activeSkin && CATALOG[activeSkin]) {
        const hasArt = !!CATALOG[activeSkin].art;
        statusEl.textContent = `${activeLabel || CATALOG[activeSkin].name}${hasArt ? ' · Monoline art active' : ' · Palette active (line art pending)'}`;
      } else {
        statusEl.textContent = 'Regular teaching week · Clean default grid';
      }
    }

    const previewBox = document.querySelector('#group-seasonal-skins .seasonal-pref-preview');
    if (previewBox) {
      let strip = previewBox.querySelector('.seasonal-pref-motifs');
      if (!strip) {
        strip = document.createElement('div');
        strip.className = 'seasonal-pref-motifs';
        previewBox.appendChild(strip);
      }
      strip.innerHTML = '';
      if (activeSkin && CATALOG[activeSkin] && CATALOG[activeSkin].art) {
        const art = CATALOG[activeSkin].art;
        const keys = [art.bgHero, art.header1, art.header2, art.bgSub].filter(Boolean);
        const unique = Array.from(new Set(keys));
        unique.forEach(k => {
          strip.appendChild(createMotifNode(activeSkin, k, 34, 34, false));
        });
      }
    }
  }

  function populateSelectOptions() {
    const sel = document.getElementById('sel-seasonal-skin-mode');
    if (!sel || sel.dataset.populated === '1') return;
    sel.dataset.populated = '1';
    sel.innerHTML = '';

    const optAuto = document.createElement('option');
    optAuto.value = 'auto';
    optAuto.textContent = 'Auto (UM 2026/2027 Calendar)';
    sel.appendChild(optAuto);

    const optOff = document.createElement('option');
    optOff.value = 'off';
    optOff.textContent = 'Off (Default Minimal)';
    sel.appendChild(optOff);

    const grpHolidays = document.createElement('optgroup');
    grpHolidays.label = 'Public & Festive Holidays (Priority 1)';
    const grpAcademic = document.createElement('optgroup');
    grpAcademic.label = 'Academic Periods & Campus Events (Priority 2)';

    Object.keys(CATALOG).forEach(id => {
      const item = CATALOG[id];
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = item.name + (item.art ? ' ✦' : '');
      if (item.group === 'holiday') grpHolidays.appendChild(opt);
      else grpAcademic.appendChild(opt);
    });

    sel.appendChild(grpHolidays);
    sel.appendChild(grpAcademic);
  }

  function applyCalendarCellsState(enabled, broadcast) {
    calendarCellsEnabled = enabled !== false;
    const root = document.documentElement;
    if (root) {
      root.setAttribute('data-seasonal-cal-cells', calendarCellsEnabled ? 'on' : 'off');
    }
    const chk = document.getElementById('chk-seasonal-cal-cells');
    if (chk && chk.checked !== calendarCellsEnabled) {
      chk.checked = calendarCellsEnabled;
    }
    const calBtn = document.getElementById('cm-seasonal-toggle');
    if (calBtn) {
      calBtn.setAttribute('aria-pressed', calendarCellsEnabled ? 'true' : 'false');
      calBtn.classList.toggle('is-active', calendarCellsEnabled);
    }
    try {
      localStorage.setItem(LS_CAL_CELLS_KEY, calendarCellsEnabled ? '1' : '0');
    } catch (e) {}
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const payload = {};
      payload[STORAGE_CAL_CELLS_KEY] = calendarCellsEnabled;
      chrome.storage.local.set(payload);
      if (broadcast && chrome.runtime && chrome.runtime.sendMessage) {
        try {
          chrome.runtime.sendMessage({
            type: 'SEASONAL_SKIN_CHANGED',
            mode: currentMode,
            intensity: currentIntensity,
            calCells: calendarCellsEnabled
          });
        } catch (e) {}
      }
    }
  }

  function bindUi() {
    populateSelectOptions();
    const sel = document.getElementById('sel-seasonal-skin-mode');
    if (sel && !sel.dataset.bound) {
      sel.dataset.bound = '1';
      sel.addEventListener('change', () => {
        apply(sel.value, currentIntensity, true);
      });
    }
    const selInt = document.getElementById('sel-seasonal-skin-intensity');
    if (selInt && !selInt.dataset.bound) {
      selInt.dataset.bound = '1';
      selInt.addEventListener('change', () => {
        apply(currentMode, selInt.value, true);
      });
    }
    const btnShuffle = document.getElementById('btn-seasonal-shuffle');
    if (btnShuffle && !btnShuffle.dataset.bound) {
      btnShuffle.dataset.bound = '1';
      btnShuffle.addEventListener('click', () => {
        layoutSeed = (layoutSeed + 1) % 9999;
        try { localStorage.setItem(LS_SEED_KEY, String(layoutSeed)); } catch (e) {}
        apply(currentMode, currentIntensity, false);
      });
    }
    const chkCal = document.getElementById('chk-seasonal-cal-cells');
    if (chkCal && !chkCal.dataset.bound) {
      chkCal.dataset.bound = '1';
      chkCal.addEventListener('change', () => {
        applyCalendarCellsState(chkCal.checked, true);
      });
    }
  }

  function init() {
    bindUi();

    let savedMode = 'auto';
    let savedIntensity = 'subtle';
    let savedCalCells = true;
    try {
      savedMode = localStorage.getItem(LS_MODE_KEY) || 'auto';
      savedIntensity = localStorage.getItem(LS_INTENSITY_KEY) || 'subtle';
      const rawCal = localStorage.getItem(LS_CAL_CELLS_KEY);
      if (rawCal === '0') savedCalCells = false;
      const s = parseInt(localStorage.getItem(LS_SEED_KEY) || '1', 10);
      if (isFinite(s) && s > 0) layoutSeed = s;
    } catch (e) {}

    applyCalendarCellsState(savedCalCells, false);
    apply(savedMode, savedIntensity, false);

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([STORAGE_MODE_KEY, STORAGE_INTENSITY_KEY, STORAGE_CAL_CELLS_KEY], (res) => {
        if (!res) return;
        const m = res[STORAGE_MODE_KEY] || savedMode;
        const i = res[STORAGE_INTENSITY_KEY] || savedIntensity;
        if (typeof res[STORAGE_CAL_CELLS_KEY] === 'boolean' && res[STORAGE_CAL_CELLS_KEY] !== calendarCellsEnabled) {
          applyCalendarCellsState(res[STORAGE_CAL_CELLS_KEY], false);
        }
        if (m !== currentMode || i !== currentIntensity) {
          apply(m, i, false);
        }
      });
    }

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg && msg.type === 'SEASONAL_SKIN_CHANGED') {
          if (typeof msg.calCells === 'boolean' && msg.calCells !== calendarCellsEnabled) {
            applyCalendarCellsState(msg.calCells, false);
          }
          if (msg.mode !== currentMode || msg.intensity !== currentIntensity) {
            apply(msg.mode, msg.intensity, false);
          }
        }
      });
    }
  }

  return {
    init,
    apply,
    resolveForDate,
    resolveCellForDate,
    renderCellMotifHtml,
    renderDayPanelBannerHtml,
    isCalendarCellsEnabled: () => calendarCellsEnabled,
    setCalendarCellsEnabled: applyCalendarCellsState,
    getCatalog: () => CATALOG
  };
})();

function initSeasonalSkins() {
  if (typeof SeasonalSkins !== 'undefined' && typeof SeasonalSkins.init === 'function') {
    SeasonalSkins.init();
  }
}
