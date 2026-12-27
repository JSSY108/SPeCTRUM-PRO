// Full-tab calendar month grid, look B1 "Quiet classes": toolbar, rounded day cells, one line per
// event and "+N more" when a cell overflows. renderCalendarView (calendar-and-full-list.js) collects
// the events and calls calMonthRender; showDayAgenda still fills the right-hand day panel.

let calMonthState = { eventsByDate: new Map() };
let calMonthObserver = null;
let calMonthPanelOpen = true;
let calMonthActiveNotice = null;
let calMonthViewYear = null;
let calMonthViewMonth = null;
const CAL_MONTH_DENSITY_KEY = 'sp_cal_panel_density';
let calMonthPanelDensity = calMonthLoadDensity();

function calMonthLoadDensity() {
  try {
    return localStorage.getItem(CAL_MONTH_DENSITY_KEY) === 'compact' ? 'compact' : 'cards';
  } catch (_) {
    return 'cards';
  }
}

function calMonthSyncDensityUi() {
  const isCompact = calMonthPanelDensity === 'compact';
  const sidebar = document.getElementById('cal-detail-sidebar');
  if (sidebar) sidebar.classList.toggle('cm-density-compact', isCompact);
  const wrap = document.getElementById('cm-panel-density-toggle');
  if (!wrap) return;
  wrap.querySelectorAll('.cm-density-btn[data-cm-density]').forEach(btn => {
    const mode = btn.dataset.cmDensity;
    const active = (mode === 'compact') === isCompact;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.title = t('calendarMonth', mode === 'compact' ? 'densityCompactTitle' : 'densityCardsTitle');
    const lbl = btn.querySelector('[data-cm-density-label]');
    if (lbl) lbl.textContent = t('calendarMonth', mode === 'compact' ? 'densityCompact' : 'densityCards');
  });
}

function calMonthSetDensity(mode) {
  const next = mode === 'compact' ? 'compact' : 'cards';
  if (calMonthPanelDensity === next) {
    calMonthSyncDensityUi();
    return;
  }
  calMonthPanelDensity = next;
  try {
    localStorage.setItem(CAL_MONTH_DENSITY_KEY, next);
  } catch (_) {}
  calMonthSyncDensityUi();
  if (calSelectedDateKey && typeof showDayAgenda === 'function') {
    showDayAgenda(calSelectedDateKey, calMonthState.eventsByDate.get(calSelectedDateKey) || []);
  }
}

// Per event type: sort rank (reminders, tests, tutorials, notices, then classes), colour class, icon, label key.
const CAL_MONTH_TYPES = {
  reminder: { rank: -1, cls: 'cm-t-rem', icon: '', label: 'reminders' },
  test: { rank: 0, cls: 'cm-t-test', icon: 'test', label: 'filterTest' },
  task: { rank: 1, cls: 'cm-t-task', icon: 'assignment', label: 'filterAssign' },
  ann: { rank: 2, cls: 'cm-t-ann', icon: 'notice', label: 'filterNotice' },
  att: { rank: 3, cls: 'cm-t-att', icon: '', label: 'filterAtt' }
};

const CAL_MONTH_SVG = {
  prev: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  tick: '<path d="m5 12 5 5 9-10"/>'
};

function calMonthSvg(name) {
  return '<svg class="cm-ic" viewBox="0 0 24 24" aria-hidden="true">' + CAL_MONTH_SVG[name] + '</svg>';
}

function calMonthText(s) {
  return popupEscapeHtml(String(s == null ? '' : s));
}

// popupEscapeHtml does not escape quotes, so attribute values get an extra pass.
function calMonthAttr(s) {
  return calMonthText(s).replace(/"/g, '&quot;');
}

function calMonthEnsureToolbar() {
  const bar = document.getElementById('cm-toolbar');
  if (!bar || bar.dataset.cmReady === '1') return bar;
  bar.dataset.cmReady = '1';
  bar.innerHTML =
    '<button type="button" class="cm-nav-btn" data-cm-act="prev" id="cm-prev">' + calMonthSvg('prev') + '</button>' +
    '<button type="button" class="cm-nav-btn" data-cm-act="next" id="cm-next">' + calMonthSvg('next') + '</button>' +
    '<h2 class="cm-title" id="cm-title"></h2>' +
    '<button type="button" class="cm-pill" data-cm-act="today" id="cm-today"></button>' +
    '<span class="cm-pill cm-pill-wk" id="cm-week"></span>' +
    '<span class="cm-count" id="cm-count"></span>' +
    '<button type="button" class="cm-pill cm-seasonal-toggle" data-cm-act="toggle-seasonal-cells" id="cm-seasonal-toggle" aria-pressed="true" title="Toggle UM 2026/2027 holiday &amp; period art on calendar cells">' +
      '<svg class="cm-st-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>' +
      '<span class="cm-st-label">UM Calendar</span>' +
    '</button>' +
    '<button type="button" class="cm-add-rem" data-cm-act="add-rem" id="cm-add-rem">+ Reminder</button>';

  // One state: the toolbar only clicks the controls that already own it.
  bar.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-cm-act]');
    if (!btn || !bar.contains(btn)) return;
    const act = btn.dataset.cmAct;
    let target = null;
    if (act === 'prev' || act === 'next') {
      calMonthActiveNotice = null;
      calMonthPanelOpen = false;
      const sidebar = document.getElementById('cal-detail-sidebar');
      if (sidebar) sidebar.classList.remove('cm-showing-notice');
      target = document.getElementById(act === 'prev' ? 'btn-cal-prev' : 'btn-cal-next');
    } else if (act === 'today') {
      calMonthActiveNotice = null;
      calMonthPanelOpen = true;
      const sidebar = document.getElementById('cal-detail-sidebar');
      if (sidebar) sidebar.classList.remove('cm-showing-notice');
      target = document.getElementById('btn-cal-today');
    } else if (act === 'toggle-seasonal-cells') {
      if (typeof SeasonalSkins !== 'undefined' && typeof SeasonalSkins.setCalendarCellsEnabled === 'function') {
        SeasonalSkins.setCalendarCellsEnabled(!SeasonalSkins.isCalendarCellsEnabled(), true);
      }
      return;
    } else if (act === 'add-rem') {
      if (typeof calRemOpenModal === 'function') calRemOpenModal({ dateKey: calSelectedDateKey || '' });
      return;
    }
    if (target) target.click();
  });
  return bar;
}

function calMonthRangeText(year, month) {
  if (year == null || month == null) return '';
  const lastDate = new Date(year, month + 1, 0).getDate();
  const seen = new Set();
  const pills = [];
  const wkMatches = [];
  const wkRe = /^(.+?)\s*·\s*WK\s*(\d+)$/i;

  for (let d = 1; d <= lastDate; d++) {
    const info = popupGetUmAcademicInfo(new Date(year, month, d));
    const pill = (info && info.weekPill) ? String(info.weekPill).trim() : '';
    if (!pill || seen.has(pill)) continue;
    seen.add(pill);
    pills.push(pill);
    const m = pill.match(wkRe);
    if (m) wkMatches.push({ full: pill, sem: m[1].trim(), wk: m[2] });
  }

  // Prefer the month's teaching week span (WK X – Y) over break/period endpoints
  if (wkMatches.length === 1) {
    return `${wkMatches[0].sem} · WK ${wkMatches[0].wk}`;
  }
  if (wkMatches.length > 1) {
    const firstWk = wkMatches[0];
    const lastWk = wkMatches[wkMatches.length - 1];
    if (firstWk.sem === lastWk.sem) {
      return firstWk.wk === lastWk.wk
        ? `${firstWk.sem} · WK ${firstWk.wk}`
        : `${firstWk.sem} · WK ${firstWk.wk} – ${lastWk.wk}`;
    }
    return `${firstWk.full} – ${lastWk.full}`;
  }

  if (!pills.length) return '';
  if (pills.length === 1) return pills[0];

  const first = pills[0];
  const last = pills[pills.length - 1];
  const semiRe = /^(.+?)\s*·\s*(.+)$/;
  const s1 = first.match(semiRe);
  const s2 = last.match(semiRe);
  if (s1 && s2 && s1[1].trim() === s2[1].trim()) {
    return `${s1[1].trim()} · ${s1[2].trim()} – ${s2[2].trim()}`;
  }
  return `${first} – ${last}`;
}

// Week pill: selected day's week when a cell is open, otherwise the displayed month's week range.
function calMonthWeekText() {
  if (calMonthPanelOpen && calSelectedDateKey) {
    const d = new Date(calSelectedDateKey + 'T00:00:00');
    if (!isNaN(d.getTime())) {
      const info = popupGetUmAcademicInfo(d);
      if (info && info.weekPill) return info.weekPill;
    }
  }
  return calMonthRangeText(calMonthViewYear, calMonthViewMonth);
}

function calMonthUpdateToolbar(year, month, monthNames, monthCount) {
  const title = document.getElementById('cm-title');
  if (title) {
    title.textContent = (currentLang === 'zh')
      ? `${year}年 ${monthNames[month]}`
      : `${monthNames[month]} ${year}`;
  }
  const prev = document.getElementById('cm-prev');
  const next = document.getElementById('cm-next');
  if (prev) { prev.setAttribute('aria-label', t('calendarMonth', 'prevMonth')); prev.title = t('calendarMonth', 'prevMonth'); }
  if (next) { next.setAttribute('aria-label', t('calendarMonth', 'nextMonth')); next.title = t('calendarMonth', 'nextMonth'); }
  const today = document.getElementById('cm-today');
  if (today) today.textContent = t('calendarMonth', 'today');
  const week = document.getElementById('cm-week');
  if (week) week.textContent = calMonthWeekText();
  const count = document.getElementById('cm-count');
  if (count) count.textContent = t('calendarMonth', monthCount === 1 ? 'eventThisMonth' : 'eventsThisMonth', { n: monthCount });
  const addRemBtn = document.getElementById('cm-add-rem');
  if (addRemBtn && typeof calRemL === 'function') addRemBtn.textContent = calRemL('addBtn');
  const seasonalBtn = document.getElementById('cm-seasonal-toggle');
  if (seasonalBtn && typeof SeasonalSkins !== 'undefined' && typeof SeasonalSkins.isCalendarCellsEnabled === 'function') {
    const on = SeasonalSkins.isCalendarCellsEnabled();
    seasonalBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    seasonalBtn.classList.toggle('is-active', on);
  }
}

// Same signature rules as showDayAgenda, so a cell and the day panel always agree on the count.
function calMonthDedupeDay(events) {
  const out = [];
  const seen = new Set();
  const timeOf = (e) => (popupExtractOnlyTime(e.timeStr || e.sessObj?.time || e.sessObj?.dateStr || '')) || e.timeStr || '';
  (events || []).forEach(ev => {
    const cCode = ev.courseCode || ev.courseId || ev.obj?.courseCode || ev.obj?.courseId || '';
    const tStr = timeOf(ev);
    const type = ev.type || 'generic';
    const title = ev.title || ev.obj?.title || '';
    const sig = (type === 'att' || type === 'attendance')
      ? `att_${cCode}_${tStr}`
      : `${type}_${cCode}_${ev.id || title}_${tStr}`;
    if (!seen.has(sig)) {
      seen.add(sig);
      out.push(ev);
    } else if (ev.status === 'present' || ev.status === 'active' || ev.sessObj?.isPresent) {
      const idx = out.findIndex(e => {
        const ecCode = e.courseCode || e.courseId || e.obj?.courseCode || e.obj?.courseId || '';
        return (e.type === 'att' || e.type === 'attendance') && ecCode === cCode && timeOf(e) === tStr;
      });
      if (idx !== -1) out[idx] = ev;
    }
  });
  return out;
}

// Tests, tutorials, notices, then classes by start time. Stable within a group.
function calMonthSortDay(events) {
  const rows = events.map((ev, i) => {
    const info = CAL_MONTH_TYPES[ev.type];
    const isAtt = ev.type === 'att';
    return {
      ev,
      i,
      rank: info ? info.rank : 9,
      mins: (isAtt && typeof getEventStartTimeMinutes === 'function') ? getEventStartTimeMinutes(ev) : 0
    };
  });
  rows.sort((a, b) => (a.rank - b.rank) || (a.mins - b.mins) || (a.i - b.i));
  return rows.map(r => r.ev);
}

function calMonthCode(ev) {
  const raw = String(ev.courseCode || ev.obj?.courseCode || '').trim();
  if (!raw) return '';
  const cleaned = (typeof popupCleanSingleCourseCode === 'function') ? popupCleanSingleCourseCode(raw) : raw;
  return String(cleaned || raw).trim();
}

function calMonthTitleText(ev) {
  return String(ev.title || ev.obj?.title || ev.obj?.name || '')
    .replace(/^(?:Select activity|Bulk edit|Activity)\s+/i, '')
    .trim();
}

function calMonthTimeRange(ev) {
  const range = popupExtractOnlyTime(ev.timeStr || ev.sessObj?.time || ev.sessObj?.dateStr || '') || '';
  return /\d/.test(range) ? range : '';
}

function calMonthStartText(range) {
  const start = String(range || '').split(/\s*(?:[-\u2013\u2014~]|\bto\b)\s*/i)[0].trim();
  return /\d/.test(start) ? start : '';
}

function calMonthChipHtml(ev) {
  const info = CAL_MONTH_TYPES[ev.type];
  const code = calMonthCode(ev);
  const maybe = (ev.type === 'task' || ev.type === 'test') && ev.obj && typeof isMaybeOtherOccAssignment === 'function' && isMaybeOtherOccAssignment(ev.obj);
  let rest = calMonthTitleText(ev);
  if (code && rest.toUpperCase().indexOf(code.toUpperCase()) === 0) {
    rest = rest.slice(code.length).replace(/^[\s:\u00b7\u2013\u2014-]+/, '');
  }
  const label = rest
    ? `<b>${maybe ? '⚠ ' : ''}${calMonthText(rest)}</b>` + (code ? ` <span>${calMonthText(code)}</span>` : '')
    : `<b>${maybe ? '⚠ ' : ''}${calMonthText(code || t('calendarMonth', info.label))}</b>`;

  let extra = '';
  if (ev.type === 'task' || ev.type === 'test') {
    extra = (ev.timeStr === 'No deadline') ? t('calendarMonth', 'noDeadline') : (/^\d{1,2}:\d{2}$/.test(ev.timeStr || '') ? ev.timeStr : '');
  }
  const inner = [code, extra].filter(Boolean).join(', ');
  const full = `${t('calendarMonth', info.label)}: ${calMonthTitleText(ev) || code}${inner ? ` (${inner})` : ''}` + (maybe ? ` · ${t('dueUpdates', 'maybeOcc')}` : '');
  const icon = (typeof MINI_ICONS !== 'undefined' && MINI_ICONS[info.icon]) ? MINI_ICONS[info.icon] : '';
  return `<span class="cm-chip ${info.cls}${maybe ? ' cm-maybe' : ''}" title="${calMonthAttr(full)}">${icon}<span class="cm-lb">${label}</span></span>`;
}

function calMonthClassHtml(ev) {
  const code = calMonthCode(ev);
  const tinfo = ev.attTypeInfo || null;
  const kind = tinfo ? String(tinfo.shortLabel || tinfo.label || '').toUpperCase() : '';
  const range = calMonthTimeRange(ev);
  const start = calMonthStartText(range);
  const text = [code, kind].filter(Boolean).join(' ') || calMonthTitleText(ev);
  const full = [text, range].filter(Boolean).join(' \u00b7 ');
  return `<span class="cm-line cm-t-att" title="${calMonthAttr(full)}"><i class="cm-dot"></i>` +
    (start ? `<span class="cm-tm">${calMonthText(start)}</span>` : '') +
    `<span class="cm-lb">${calMonthText(text)}</span></span>`;
}

function calMonthLineHtml(ev) {
  if (ev.type === 'reminder' && typeof calRemChipHtml === 'function') return calRemChipHtml(ev);
  return ev.type === 'att' ? calMonthClassHtml(ev) : calMonthChipHtml(ev);
}

function calMonthDateLabel(date) {
  if (currentLang === 'zh') return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  if (currentLang === 'bm') return date.toLocaleDateString('ms-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function calMonthSyncPanelState() {
  const sec = document.getElementById('calendar-section');
  if (sec) sec.classList.toggle('cm-panel-open', !!calMonthPanelOpen);
  const sidebar = document.getElementById('cal-detail-sidebar');
  if (sidebar) sidebar.style.display = calMonthPanelOpen ? '' : 'none';
  const grid = document.getElementById('cal-grid');
  if (grid) {
    grid.querySelectorAll('.cal-grid-cell').forEach(c => {
      const on = !!calMonthPanelOpen && c.dataset.dateKey === calSelectedDateKey;
      c.classList.toggle('is-selected', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  const week = document.getElementById('cm-week');
  if (week) week.textContent = calMonthWeekText();
  calMonthFit();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => calMonthFit());
  }
}

function calMonthClosePanel() {
  if (!calMonthPanelOpen) return;
  calMonthPanelOpen = false;
  calMonthSyncPanelState();
}

function calMonthDotsHtml(evs) {
  if (!evs || !evs.length) return '';
  const stats = {
    reminder: { count: 0, done: 0, live: false },
    test: { count: 0, done: 0, live: false },
    task: { count: 0, done: 0, live: false },
    att: { count: 0, done: 0, live: false },
    ann: { count: 0, done: 0, live: false }
  };
  evs.forEach(ev => {
    const s = stats[ev.type];
    if (!s) return;
    s.count += 1;
    if (ev.type === 'reminder') {
      if (ev.done) s.done += 1;
    } else if (ev.type === 'att') {
      if (ev.status === 'active') s.live = true;
      if (ev.status === 'present' || ev.status === 'submitted' || ev.sessObj?.isPresent) s.done += 1;
    } else if (ev.type === 'task') {
      if (ev.status === 'submitted' || ev.obj?.submitted || ev.obj?.isSubmitted) s.done += 1;
    }
  });
  const order = ['reminder', 'test', 'task', 'ann', 'att'];
  let html = '';
  order.forEach(type => {
    const s = stats[type];
    if (!s || !s.count) return;
    const info = CAL_MONTH_TYPES[type];
    if (!info) return;
    const allDone = (type === 'reminder' || type === 'att' || type === 'task') && s.done >= s.count;
    const cls = `${info.cls}${allDone ? ' is-done' : ''}${s.live ? ' is-live' : ''}`;
    const labelText = type === 'reminder' && typeof calRemL === 'function' ? calRemL('reminders') : t('calendarMonth', info.label);
    const tip = `${labelText}: ${s.count}`;
    html += `<span class="cm-dot ${cls}" title="${calMonthAttr(tip)}">${s.count}</span>`;
  });
  return html;
}

function calMonthBuildUpdItem(a) {
  const rawId = (a && a.id !== null && a.id !== undefined) ? String(a.id) : '';
  const hasId = rawId !== '';
  const code = a && a.courseCode ? String(a.courseCode).trim() : '';
  const title = a && a.title ? String(a.title).trim() : '';
  const rawTs = a && a.timestamp;
  const numTs = typeof rawTs === 'number' ? rawTs : Number(rawTs);
  const ts = (rawTs !== null && rawTs !== undefined && rawTs !== '' && Number.isFinite(numTs)) ? numTs : null;
  const st = (typeof duState !== 'undefined' && duState) ? duState : null;
  return {
    id: hasId ? rawId : `cm_ann_${Date.now()}`,
    hasId,
    code,
    courseName: a && a.courseName ? String(a.courseName).trim() : '',
    title: title || t('dueUpdates', 'announcement'),
    author: a && a.author ? String(a.author).trim() : '',
    ts,
    isNew: !!(st && Number.isFinite(numTs) && numTs > st.lastSeenAt && !(hasId && st.seenIds && st.seenIds.has(rawId))),
    starred: !!(st && hasId && st.starred && st.starred.has(rawId)),
    src: a || {}
  };
}

function calMonthOpenNoticeInPanel(ann) {
  const sidebar = document.getElementById('cal-detail-sidebar');
  const list = document.getElementById('cal-sidebar-cards-list');
  if (!sidebar || !list || !ann || typeof duUpdRenderDetail !== 'function') return false;
  calMonthActiveNotice = ann;
  sidebar.classList.add('cm-showing-notice');

  const dateTitle = document.getElementById('cal-sidebar-date-title')?.textContent || t('calendarMonth', 'selectedDay');
  const backLabel = (currentLang === 'zh') ? `返回 ${dateTitle}` : (currentLang === 'bm' ? `Kembali ke ${dateTitle}` : `Back to ${dateTitle}`);
  const popLabel = (currentLang === 'zh') ? '弹窗打开' : 'Open popup';

  list.innerHTML =
    `<div class="cm-notice-nav">` +
    `<button type="button" class="cm-notice-back" id="cm-notice-back">${calMonthSvg('prev')}<span>${calMonthText(backLabel)}</span></button>` +
    `<button type="button" class="cm-notice-pop" id="cm-notice-pop" title="${calMonthAttr(popLabel)}">${calMonthText(popLabel)} ↗</button>` +
    `</div>` +
    `<div class="du-page cm-notice-detail" id="cm-notice-detail"></div>`;
  list.scrollTop = 0;

  const backBtn = document.getElementById('cm-notice-back');
  if (backBtn) backBtn.addEventListener('click', () => calMonthCloseNoticeInPanel());
  const popBtn = document.getElementById('cm-notice-pop');
  if (popBtn) popBtn.addEventListener('click', () => {
    if (typeof openAnnouncementModal === 'function') openAnnouncementModal(ann);
  });

  const detailEl = document.getElementById('cm-notice-detail');
  if (detailEl) {
    if (typeof duUpdBindDetail === 'function') duUpdBindDetail(detailEl);
    duUpdRenderDetail(detailEl, calMonthBuildUpdItem(ann));
  }
  return true;
}

function calMonthCloseNoticeInPanel() {
  if (!calMonthActiveNotice) return false;
  calMonthActiveNotice = null;
  const sidebar = document.getElementById('cal-detail-sidebar');
  if (sidebar) sidebar.classList.remove('cm-showing-notice');
  if (calSelectedDateKey && typeof showDayAgenda === 'function') {
    showDayAgenda(calSelectedDateKey, calMonthState.eventsByDate.get(calSelectedDateKey) || []);
  }
  return true;
}

function calMonthSelectCell(cell) {
  const grid = document.getElementById('cal-grid');
  if (!grid || !cell) return;
  const key = cell.dataset.dateKey;
  if (calMonthPanelOpen && key === calSelectedDateKey && !calMonthActiveNotice) {
    calMonthClosePanel();
    return;
  }
  calMonthActiveNotice = null;
  const sidebar = document.getElementById('cal-detail-sidebar');
  if (sidebar) sidebar.classList.remove('cm-showing-notice');
  calMonthPanelOpen = true;
  calSelectedDateKey = key;
  calMonthSyncPanelState();
  const week = document.getElementById('cm-week');
  if (week) week.textContent = calMonthWeekText();
  if (typeof showDayAgenda === 'function') showDayAgenda(key, calMonthState.eventsByDate.get(key) || []);
}

function calMonthBindPanelClose() {
  const closeBtn = document.getElementById('cm-panel-close');
  if (closeBtn && closeBtn.dataset.cmBound !== '1') {
    closeBtn.dataset.cmBound = '1';
    closeBtn.addEventListener('click', () => {
      calMonthActiveNotice = null;
      const sidebar = document.getElementById('cal-detail-sidebar');
      if (sidebar) sidebar.classList.remove('cm-showing-notice');
      calMonthClosePanel();
    });
  }
  const addRemBtn = document.getElementById('cm-panel-add-rem');
  if (addRemBtn && addRemBtn.dataset.cmBound !== '1') {
    addRemBtn.dataset.cmBound = '1';
    addRemBtn.addEventListener('click', () => {
      if (typeof calRemOpenModal === 'function') calRemOpenModal({ dateKey: calSelectedDateKey || '' });
    });
  }
  const densityToggle = document.getElementById('cm-panel-density-toggle');
  if (densityToggle && densityToggle.dataset.cmBound !== '1') {
    densityToggle.dataset.cmBound = '1';
    densityToggle.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.cm-density-btn[data-cm-density]');
      if (!btn || !densityToggle.contains(btn)) return;
      calMonthSetDensity(btn.dataset.cmDensity);
    });
  }
  calMonthSyncDensityUi();
  const list = document.getElementById('cal-sidebar-cards-list');
  if (list && list.dataset.cmNoticeBound !== '1') {
    list.dataset.cmNoticeBound = '1';
    list.addEventListener('click', (ev) => {
      const remActEl = ev.target.closest('[data-rem-act]');
      if (remActEl && list.contains(remActEl)) {
        const remRow = remActEl.closest('.cm-rem-row');
        if (remRow) {
          const remId = remRow.dataset.remId;
          const remDate = remRow.dataset.remDate;
          if (remActEl.dataset.remAct === 'toggle' && typeof calRemToggleDone === 'function') {
            ev.preventDefault();
            ev.stopPropagation();
            calRemToggleDone(remId, remDate);
            return;
          }
          if (remActEl.dataset.remAct === 'edit' && typeof calRemOpenModal === 'function' && typeof calRemList !== 'undefined') {
            const remObj = calRemList.find(r => r.id === remId);
            if (remObj) {
              ev.preventDefault();
              ev.stopPropagation();
              calRemOpenModal({ rem: remObj, dateKey: remDate });
              return;
            }
          }
        }
      }
      if (!calMonthPanelOpen || window.innerWidth <= 1000) return;
      if (typeof duUpdRenderDetail !== 'function') return;
      const openBtn = ev.target.closest('.btn-open-notice');
      const card = ev.target.closest('.announcement-card');
      if (!openBtn && !card) return;
      if (!openBtn && ev.target.closest('a, button, input, select, textarea, .btn-card-delete')) return;
      const targetCard = openBtn ? openBtn.closest('.announcement-card') : card;
      const annId = (openBtn && openBtn.dataset.annId) || (targetCard ? targetCard.dataset.annId : '');
      const ann = (typeof findAnnouncementById === 'function' ? findAnnouncementById(annId, targetCard) : null) ||
        (Array.isArray(announcementsData) ? announcementsData : []).find(a => String(a.id) === String(annId));
      if (!ann) return;
      ev.preventDefault();
      ev.stopPropagation();
      calMonthOpenNoticeInPanel(ann);
    }, true);
  }
  if (!document.body.dataset.cmEscBound) {
    document.body.dataset.cmEscBound = '1';
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !calMonthPanelOpen) return;
      const sec = document.getElementById('calendar-section');
      if (!sec || sec.style.display === 'none' || sec.offsetParent === null) return;
      if (document.querySelector('.modal-overlay.show, .modal-backdrop.show, [role="dialog"]:not([hidden])')) return;
      if (calMonthActiveNotice) {
        calMonthCloseNoticeInPanel();
        return;
      }
      calMonthClosePanel();
    });
  }
}

function calMonthBindGrid(grid) {
  if (grid.dataset.cmBound === '1') return;
  grid.dataset.cmBound = '1';
  grid.addEventListener('click', (ev) => {
    const cell = ev.target.closest('.cal-grid-cell');
    if (cell && grid.contains(cell)) calMonthSelectCell(cell);
  });
  grid.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const cell = ev.target.closest('.cal-grid-cell');
    if (!cell || ev.target !== cell) return;
    ev.preventDefault();
    calMonthSelectCell(cell);
  });
}

// Show only whole lines that fit; the last visible row becomes "+N more" when anything is hidden.
function calMonthFit() {
  const grid = document.getElementById('cal-grid');
  if (!grid) return;
  // Rendered while hidden: every cell is 0 tall. Wait, the observer calls us again when it shows.
  if (grid.getClientRects().length === 0) return;
  const cs = getComputedStyle(grid);
  const rowH = parseFloat(cs.getPropertyValue('--cm-row-h')) || 19;
  const rowGap = parseFloat(cs.getPropertyValue('--cm-row-gap')) || 3;
  const cells = Array.from(grid.querySelectorAll('.cal-grid-cell'));
  const heights = cells.map(cell => {
    const box = cell.querySelector('.cm-chips');
    return box ? box.getBoundingClientRect().height : 0;
  });
  cells.forEach((cell, idx) => {
    const box = cell.querySelector('.cm-chips');
    const lines = cell._cmLines || [];
    if (!box) return;
    const n = lines.length;
    if (!n) { box.textContent = ''; return; }
    const fit = Math.floor((heights[idx] + rowGap + 0.01) / (rowH + rowGap));
    if (fit < 1) { box.textContent = ''; return; }
    const show = n <= fit ? n : Math.max(0, fit - 1);
    box.innerHTML = lines.slice(0, show).join('') +
      (show < n ? `<span class="cm-more">${calMonthText(t('calendarMonth', 'moreN', { n: n - show }))}</span>` : '');
  });
}

function calMonthEnsureObserver(grid) {
  if (calMonthObserver) return;
  if (typeof ResizeObserver !== 'undefined') {
    calMonthObserver = new ResizeObserver(() => calMonthFit());
    calMonthObserver.observe(grid);
  } else {
    calMonthObserver = {};
    window.addEventListener('resize', calMonthFit);
  }
}

function calMonthRender(eventsByDate, year, month, umInfo, monthNames) {
  const grid = document.getElementById('cal-grid');
  if (!grid) return;
  calMonthViewYear = year;
  calMonthViewMonth = month;
  calMonthState = { eventsByDate };
  calMonthEnsureToolbar();
  calMonthBindGrid(grid);
  calMonthBindPanelClose();

  const firstDay = new Date(year, month, 1);
  const lastDate = new Date(year, month + 1, 0).getDate();
  const startingDay = (firstDay.getDay() + 6) % 7;
  const rows = Math.ceil((startingDay + lastDate) / 7);
  const nowKey = formatDateKey(new Date());
  const selKey = calSelectedDateKey;

  const cellLines = [];
  let monthCount = 0;
  let html = '';
  for (let i = 0; i < rows * 7; i++) {
    const date = new Date(year, month, 1 - startingDay + i);
    const key = formatDateKey(date);
    const isOther = date.getMonth() !== month;
    const rems = (typeof calRemEventsForDate === 'function') ? calRemEventsForDate(key) : [];
    const evs = calMonthSortDay(rems.concat(calMonthDedupeDay(eventsByDate.get(key) || [])));
    if (!isOther) monthCount += evs.length;
    cellLines.push(evs.map(calMonthLineHtml));
    const isToday = key === nowKey;
    const isSel = calMonthPanelOpen && key === selKey;
    const seasonal = (typeof SeasonalSkins !== 'undefined' && typeof SeasonalSkins.resolveCellForDate === 'function')
      ? SeasonalSkins.resolveCellForDate(date)
      : null;
    const seasonalAttrs = seasonal
      ? ` data-seasonal-cell="${calMonthAttr(seasonal.id)}" data-seasonal-group="${calMonthAttr(seasonal.source)}" data-seasonal-span="${calMonthAttr(seasonal.span)}" title="${calMonthAttr(seasonal.label)}"`
      : '';
    const showSeasonalTag = !!(seasonal && (seasonal.source === 'holiday' || seasonal.isStart || seasonal.isMonday));
    const seasonalTagHtml = showSeasonalTag
      ? `<span class="cm-seasonal-tag" title="${calMonthAttr(seasonal.label)}">${calMonthText(seasonal.short)}</span>`
      : '';
    const seasonalArtHtml = seasonal ? SeasonalSkins.renderCellMotifHtml(seasonal, 'month') : '';
    const ariaSuffix = seasonal ? ', ' + seasonal.label : '';
    const countLabel = evs.length === 0
      ? t('calendarMonth', 'noItems')
      : t('calendarMonth', evs.length === 1 ? 'itemsOne' : 'itemsN', { n: evs.length });
    html += `<div class="cal-grid-cell cm-cell${isOther ? ' other-month' : ''}${isToday ? ' is-today' : ''}${isSel ? ' is-selected' : ''}${evs.length ? '' : ' cm-empty'}${seasonal ? ' has-seasonal' : ''}" data-date-key="${key}"${seasonalAttrs} role="button" tabindex="0" aria-pressed="${isSel ? 'true' : 'false'}" aria-label="${calMonthAttr(calMonthDateLabel(date) + ariaSuffix + ', ' + countLabel)}">` +
      seasonalArtHtml +
      `<div class="cm-ch"><span class="cm-dn">${date.getDate()}</span>${seasonalTagHtml}${evs.length ? `<span class="cm-ct">${evs.length}</span>` : ''}</div>` +
      `<div class="cm-dots" aria-hidden="true">${calMonthDotsHtml(evs)}</div>` +
      '<div class="cm-chips"></div></div>';
  }

  const ae = document.activeElement;
  const focusKey = (ae && grid.contains(ae) && ae.classList.contains('cal-grid-cell')) ? ae.dataset.dateKey : null;

  grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  grid.innerHTML = html;
  // Force a fresh observation so hide -> render -> show inside one task still re-fits.
  if (calMonthObserver && typeof calMonthObserver.unobserve === 'function') {
    calMonthObserver.unobserve(grid);
    calMonthObserver.observe(grid);
  }
  Array.from(grid.children).forEach((cell, idx) => { cell._cmLines = cellLines[idx]; });
  if (focusKey) {
    const el = grid.querySelector(`[data-date-key="${focusKey}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  calMonthUpdateToolbar(year, month, monthNames, monthCount);
  calMonthEnsureObserver(grid);
  calMonthSyncPanelState();

  if (calMonthPanelOpen && calSelectedDateKey && typeof showDayAgenda === 'function') {
    showDayAgenda(calSelectedDateKey, eventsByDate.get(calSelectedDateKey) || []);
  }
}

// ---------------------------------------------------------------------------
// Day panel (#cal-detail-sidebar): header + grouped rows. showDayAgenda dedupes and sorts the
// day's events, then calls calMonthRenderDayPanel. Action buttons reuse the existing delegated
// handlers (take/PIN, test details, open notice, hide), so nothing here binds listeners.
// ---------------------------------------------------------------------------

let calMonthPanelKey = '';

const CAL_MONTH_GROUPS = [
  { key: 'reminder', cls: 'cm-t-rem', label: 'reminders' },
  { key: 'att', cls: 'cm-t-att', label: 'groupClasses' },
  { key: 'task', cls: 'cm-t-task', label: 'groupTutorials' },
  { key: 'test', cls: 'cm-t-test', label: 'groupTests' },
  { key: 'ann', cls: 'cm-t-ann', label: 'groupNotices' }
];

function calMonthPad(n) {
  return String(n).padStart(2, '0');
}

function calMonthJoin(parts) {
  return parts.filter(Boolean).join(' · ');
}

function calMonthGroupOf(ev) {
  const type = ev.type;
  if (type === 'reminder') return 'reminder';
  if (type === 'att' || type === 'attendance') return 'att';
  if (type === 'task' || type === 'assignment') return 'task';
  if (type === 'test') return 'test';
  return 'ann';
}

// "Wed 2 Dec" (en), ms-MY short form (bm), "12月2日 周三" (zh); the year is added when it is not this year.
function calMonthShortDate(date) {
  const withYear = date.getFullYear() !== new Date().getFullYear();
  if (currentLang === 'zh') {
    const wd = '日一二三四五六'.charAt(date.getDay());
    return `${withYear ? date.getFullYear() + '年' : ''}${date.getMonth() + 1}月${date.getDate()}日 周${wd}`;
  }
  const loc = currentLang === 'bm' ? 'ms-MY' : 'en-US';
  const wd = date.toLocaleDateString(loc, { weekday: 'short' });
  const mon = date.toLocaleDateString(loc, { month: 'short' });
  return `${wd} ${date.getDate()} ${mon}${withYear ? ' ' + date.getFullYear() : ''}`;
}

function calMonthDayDiff(date) {
  const now = new Date();
  return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

function calMonthRowHtml(cls, attrs, time, title, sub, action, extraCls, hideBtn) {
  return `<div class="cm-row ${cls}${time ? '' : ' cm-nt'}${extraCls ? ' ' + extraCls : ''}" ${attrs}>` +
    '<i class="cm-bar"></i>' + time +
    `<div class="cm-rm"><div class="cm-rti" title="${calMonthAttr(title)}">${calMonthText(title)}</div>` +
    (sub ? `<div class="cm-rsb" title="${calMonthAttr(sub)}">${calMonthText(sub)}</div>` : '') + '</div>' +
    `<div class="cm-ra">${action}</div>${hideBtn || ''}</div>`;
}

function calMonthAttRowHtml(ev, dateKey) {
  const att = ev.obj || {};
  const vm = popupComputeAttendanceCardViewModel(att, {
    session: ev.sessObj,
    timeStr: ev.timeStr || ev.sessObj?.time || ev.sessObj?.dateStr,
    isLive: ev.status === 'active',
    isVerified: ev.status === 'present' || ev.status === 'submitted',
    dateKey: ev.dateKey || dateKey || ev.sessObj?.dateKey,
    date: ev.date || ev.sessObj?.date,
    cid: ev.courseId || att.courseId
  });
  const kind = String(vm.shortLabel || '').toUpperCase();
  const name = (vm.cleanName && String(vm.cleanName).toUpperCase() !== String(vm.code).toUpperCase()) ? vm.cleanName : '';
  const title = name || calMonthJoin([vm.code, kind]).replace(' · ', ' ');
  const sub = calMonthJoin([vm.code, kind, vm.occNum ? 'OCC ' + vm.occNum : '']);
  const hasTime = vm.timeRangeStr && vm.timeRangeStr !== 'Class Session';
  const time = hasTime
    ? `<div class="cm-rt"><b>${calMonthPad(vm.startHour)}:${calMonthPad(vm.startMin)}</b><span>${calMonthPad(vm.endHour)}:${calMonthPad(vm.endMin)}</span></div>`
    : '';

  const act = vm.actionBtnHtml || '';
  let action;
  let wide = '';
  if (/att-btn-direct-take|att-btn-pin/.test(act)) {
    action = act;
    wide = 'cm-wide';
  } else if (vm.isVerified) {
    action = `<span class="cm-st cm-ok">${calMonthSvg('tick')}${calMonthText(t('calendarMonth', 'present'))}</span>`;
  } else {
    const dayKey = vm.dateKey || dateKey;
    let ended;
    if (hasTime) {
      const end = new Date(dayKey + 'T00:00:00');
      end.setHours(vm.endHour, vm.endMin, 0, 0);
      ended = !isNaN(end.getTime()) && end.getTime() < Date.now();
    } else {
      // No real time: the view model falls back to 09:00-11:00, so judge by the day only.
      ended = dayKey < formatDateKey(new Date());
    }
    action = `<span class="cm-st">${calMonthText(t('calendarMonth', ended ? 'ended' : 'scheduled'))}</span>`;
  }
  const hideBtn = vm.isVerified ? '' :
    `<button type="button" class="cm-x btn-delete-attendance btn-remove-att-duplicate" data-att-id="${calMonthAttr(vm.rawAttId)}" data-course-id="${calMonthAttr(vm.cid)}" title="${calMonthAttr(t('cards', 'deleteAttendanceTip'))}" aria-label="${calMonthAttr(t('cards', 'deleteAttendanceTip'))}">×</button>`;
  return calMonthRowHtml('cm-t-att att-subitem-card',
    `data-att-id="${calMonthAttr(vm.rawAttId)}" data-course-id="${calMonthAttr(vm.cid)}"`,
    time, title, sub, action, wide, hideBtn);
}

function calMonthTaskRowHtml(ev, group) {
  const a = ev.obj || ev;
  const vm = computeAssignmentCardViewModel(a);
  const rawCode = String(a.courseCode || ev.courseCode || '').trim();
  const code = rawCode ? (popupCleanSingleCourseCode(rawCode) || rawCode) : '';
  const rawName = String(a.courseName || '').trim();
  let name = rawName && typeof popupCleanDisplayCourseName === 'function' ? popupCleanDisplayCourseName(rawName, code) : rawName;
  if (name && code && String(name).toUpperCase() === code.toUpperCase()) name = '';
  const undated = ev.timeStr === 'No deadline';
  const clock = undated ? '' : ((String(vm.timestampText || '').match(/(\d{1,2}:\d{2})\s*$/) || [])[1] || '');
  const time = clock ? `<div class="cm-rt"><b>${calMonthText(clock)}</b></div>` : '';
  const sub = calMonthJoin([code, undated ? t('calendarMonth', 'noDeadline') : '', name, vm.occFormatted]);

  let action;
  if (group === 'test') {
    action = vm.hasTestDetails
      ? `<button type="button" class="cm-mini btn-test-details" data-test-id="${calMonthAttr(vm.rawId)}">${calMonthText(t('calendarMonth', 'details'))}</button>`
      : `<a class="cm-mini" href="${calMonthAttr(vm.submitUrl)}" target="_blank" rel="noopener">${calMonthText(t('calendarMonth', 'view'))}</a>`;
  } else if (vm.stateClass === 'is-submitted') {
    action = `<span class="cm-st">${calMonthSvg('tick')}${calMonthText(t('calendarMonth', 'submitted'))}</span>`;
  } else {
    const label = t('calendarMonth', vm.stateClass === 'is-overdue' ? 'submitLate' : 'submit');
    if (vm.opensCard) {
      const extLabel = calMonthAttr(t('dueUpdates', 'openOnSpectrum'));
      action = `<button type="button" class="cm-mini" data-open-due-item="${calMonthAttr(vm.rawId)}">${calMonthText(label)}</button>` +
        `<a class="cm-mini cm-ext" href="${calMonthAttr(vm.submitUrl)}" target="_blank" rel="noopener noreferrer" title="${extLabel}" aria-label="${extLabel}">↗</a>`;
    } else {
      action = `<a class="cm-mini" href="${calMonthAttr(vm.submitUrl)}" target="_blank" rel="noopener">${calMonthText(label)}</a>`;
    }
  }
  const hideBtn = `<button type="button" class="cm-x btn-delete-assignment" data-assign-id="${calMonthAttr(vm.rawId)}" title="${calMonthAttr(t('cards', 'deleteAssignmentTip'))}" aria-label="${calMonthAttr(t('cards', 'deleteAssignmentTip'))}">×</button>`;
  if (vm && vm.maybeOcc) action = `<span class="occ-maybe-pill">⚠ ${calMonthText(t('dueUpdates', 'maybeOcc'))}</span>` + action;
  return calMonthRowHtml(group === 'test' ? 'cm-t-test' : 'cm-t-task',
    `data-assign-id="${calMonthAttr(vm.rawId)}"`, time, vm.title, sub, action, '', hideBtn);
}

function calMonthNoticeRowHtml(ev) {
  const vm = computeNoticeCardViewModel(ev.obj || ev);
  if (!vm) return '';
  const a = ev.obj || ev;
  const rawCode = String(a.courseCode || ev.courseCode || '').trim();
  const code = rawCode ? (popupCleanSingleCourseCode(rawCode) || rawCode) : '';
  const sub = calMonthJoin([code, vm.author]);
  const action = `<button type="button" class="cm-mini btn-open-notice" data-ann-id="${calMonthAttr(vm.rawId)}">${calMonthText(t('calendarMonth', 'open'))}</button>`;
  return calMonthRowHtml('cm-t-ann announcement-card', `data-ann-id="${calMonthAttr(vm.rawId)}"`, '', vm.title, sub, action, '', '');
}

function calMonthAttCardHtml(ev, dateKey) {
  if (typeof popupRenderUnifiedAttendanceCardHtml !== 'function' || typeof popupComputeAttendanceCardViewModel !== 'function') {
    return calMonthAttRowHtml(ev, dateKey);
  }
  const att = ev.obj || {};
  const vm = popupComputeAttendanceCardViewModel(att, {
    session: ev.sessObj,
    timeStr: ev.timeStr || ev.sessObj?.time || ev.sessObj?.dateStr,
    isLive: ev.status === 'active',
    isVerified: ev.status === 'present' || ev.status === 'submitted',
    dateKey: ev.dateKey || dateKey || ev.sessObj?.dateKey,
    date: ev.date || ev.sessObj?.date,
    cid: ev.courseId || att.courseId
  });
  return popupRenderUnifiedAttendanceCardHtml(vm);
}

function calMonthRenderDayPanel(dateKey, events) {
  const list = document.getElementById('cal-sidebar-cards-list');
  if (!list) return;
  const rems = (typeof calRemEventsForDate === 'function') ? calRemEventsForDate(dateKey) : [];
  const evs = rems.concat((events || []).filter(e => e.type !== 'reminder'));
  const date = new Date(dateKey + 'T00:00:00');
  const valid = !isNaN(date.getTime());

  // Header: label, relative heading, sub line.
  const diff = valid ? calMonthDayDiff(date) : 99;
  const rel = diff === 0 ? 'today' : (diff === 1 ? 'tomorrow' : (diff === -1 ? 'yesterday' : ''));
  const shortDate = valid ? calMonthShortDate(date) : String(dateKey);
  const classes = evs.filter(e => calMonthGroupOf(e) === 'att').length;
  const sub = (rel ? shortDate + ' · ' : '') +
    t('calendarMonth', evs.length === 1 ? 'itemsOne' : 'itemsN', { n: evs.length }) +
    (classes ? ' · ' + t('calendarMonth', classes === 1 ? 'classOne' : 'classN', { n: classes }) : '');
  const label = document.getElementById('cal-sidebar-label');
  const heading = document.getElementById('cal-sidebar-date-title');
  const subEl = document.getElementById('cal-sidebar-item-count');
  if (label) label.textContent = t('calendarMonth', 'selectedDay');
  if (heading) heading.textContent = rel ? t('calendarMonth', rel) : shortDate;
  if (subEl) subEl.textContent = sub;

  // Groups, empty ones left out.
  calMonthSyncDensityUi();
  const isCompact = calMonthPanelDensity === 'compact';
  const seasonalBanner = (typeof SeasonalSkins !== 'undefined' && typeof SeasonalSkins.renderDayPanelBannerHtml === 'function')
    ? SeasonalSkins.renderDayPanelBannerHtml(dateKey)
    : '';
  let groupsHtml = '';
  CAL_MONTH_GROUPS.forEach(g => {
    const rows = [];
    evs.forEach(ev => {
      if (calMonthGroupOf(ev) !== g.key) return;
      try {
        if (g.key === 'reminder' && typeof calRemRowHtml === 'function') {
          rows.push(calRemRowHtml(ev));
        } else if (isCompact) {
          if (g.key === 'att') rows.push(calMonthAttRowHtml(ev, dateKey));
          else if (g.key === 'ann') rows.push(calMonthNoticeRowHtml(ev));
          else rows.push(calMonthTaskRowHtml(ev, g.key));
        } else {
          if (g.key === 'att') rows.push(calMonthAttCardHtml(ev, dateKey));
          else if (g.key === 'ann') rows.push(typeof renderAnnouncementCardHtml === 'function' ? renderAnnouncementCardHtml(ev.obj || ev) : calMonthNoticeRowHtml(ev));
          else rows.push(typeof renderAssignmentCardHtml === 'function' ? renderAssignmentCardHtml(ev.obj || ev) : calMonthTaskRowHtml(ev, g.key));
        }
      } catch (err) {
        console.warn('[SPeCTRUM Pro] day panel row skipped:', err);
      }
    });
    if (!rows.length) return;
    const gLabel = (g.key === 'reminder' && typeof calRemL === 'function') ? calRemL('reminders') : t('calendarMonth', g.label);
    groupsHtml += `<section class="cm-gsec"><div class="cm-gh">${calMonthText(gLabel)} <span>${rows.length}</span></div>` +
      `<div class="cm-rows">${rows.join('')}</div></section>`;
  });
  const html = seasonalBanner + (groupsHtml || `<div class="cm-empty-msg">${calMonthText(t('calendarMonth', 'nothingOnDay'))}</div>`);

  // A sync re-render of the same day keeps the scroll position.
  const keep = (calMonthPanelKey === dateKey) ? list.scrollTop : 0;
  list.innerHTML = html;
  list.scrollTop = keep;
  calMonthPanelKey = dateKey;
  if (typeof attachAttendanceActions === 'function') attachAttendanceActions(list);
}
