// Full-tab calendar month grid, look B1 "Quiet classes": toolbar, rounded day cells, one line per
// event and "+N more" when a cell overflows. renderCalendarView (calendar-and-full-list.js) collects
// the events and calls calMonthRender; showDayAgenda still fills the right-hand day panel.

let calMonthState = { eventsByDate: new Map() };
let calMonthObserver = null;

const CAL_MONTH_FILTERS = [
  { key: 'assign', type: 'tutorial', rail: 'rail-toggle-assign', label: 'filterAssign', cls: 'cm-t-task' },
  { key: 'test', type: 'test', rail: 'rail-toggle-test', label: 'filterTest', cls: 'cm-t-test' },
  { key: 'att', type: 'attendance', rail: 'rail-toggle-att', label: 'filterAtt', cls: 'cm-t-att' },
  { key: 'notice', type: 'notice', rail: 'rail-toggle-notice', label: 'filterNotice', cls: 'cm-t-ann' }
];

// Per event type: sort rank (tests, tutorials, notices, then classes), colour class, icon, label key.
const CAL_MONTH_TYPES = {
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
    '<div class="cm-cats" id="cm-cats">' +
    CAL_MONTH_FILTERS.map(f =>
      '<button type="button" class="cm-cat ' + f.cls + '" data-cm-act="filter" data-cm-rail="' + f.rail + '" data-cm-type="' + f.type + '" aria-pressed="true">' +
      '<span class="cm-cb">' + calMonthSvg('tick') + '</span><span class="cm-cat-label"></span></button>'
    ).join('') +
    '</div>';

  // One state: the toolbar only clicks the controls that already own it.
  bar.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-cm-act]');
    if (!btn || !bar.contains(btn)) return;
    const act = btn.dataset.cmAct;
    let target = null;
    if (act === 'prev') target = document.getElementById('btn-cal-prev');
    else if (act === 'next') target = document.getElementById('btn-cal-next');
    else if (act === 'today') target = document.getElementById('btn-cal-today');
    else if (act === 'filter') target = document.getElementById(btn.dataset.cmRail);
    if (target) target.click();
  });
  return bar;
}

// Week pill follows the selected day (today when nothing is selected).
function calMonthWeekText() {
  let d = calSelectedDateKey ? new Date(calSelectedDateKey + 'T00:00:00') : new Date();
  if (isNaN(d.getTime())) d = new Date();
  const info = popupGetUmAcademicInfo(d);
  return (info && info.weekPill) || '';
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
  document.querySelectorAll('#cm-cats .cm-cat').forEach(btn => {
    const f = CAL_MONTH_FILTERS.find(x => x.type === btn.dataset.cmType);
    const on = (typeof isActivityActive === 'function') ? !!isActivityActive(btn.dataset.cmType) : true;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    const label = btn.querySelector('.cm-cat-label');
    if (label && f) label.textContent = t('calendarMonth', f.label);
  });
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
  let rest = calMonthTitleText(ev);
  if (code && rest.toUpperCase().indexOf(code.toUpperCase()) === 0) {
    rest = rest.slice(code.length).replace(/^[\s:\u00b7\u2013\u2014-]+/, '');
  }
  const label = rest
    ? `<b>${calMonthText(rest)}</b>` + (code ? ` <span>${calMonthText(code)}</span>` : '')
    : `<b>${calMonthText(code || t('calendarMonth', info.label))}</b>`;

  let extra = '';
  if (ev.type === 'task' || ev.type === 'test') {
    extra = (ev.timeStr === 'No deadline') ? t('calendarMonth', 'noDeadline') : (/^\d{1,2}:\d{2}$/.test(ev.timeStr || '') ? ev.timeStr : '');
  }
  const inner = [code, extra].filter(Boolean).join(', ');
  const full = `${t('calendarMonth', info.label)}: ${calMonthTitleText(ev) || code}${inner ? ` (${inner})` : ''}`;
  const icon = (typeof MINI_ICONS !== 'undefined' && MINI_ICONS[info.icon]) ? MINI_ICONS[info.icon] : '';
  return `<span class="cm-chip ${info.cls}" title="${calMonthAttr(full)}">${icon}<span class="cm-lb">${label}</span></span>`;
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
  return ev.type === 'att' ? calMonthClassHtml(ev) : calMonthChipHtml(ev);
}

function calMonthDateLabel(date) {
  if (currentLang === 'zh') return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  if (currentLang === 'bm') return date.toLocaleDateString('ms-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function calMonthSelectCell(cell) {
  const grid = document.getElementById('cal-grid');
  if (!grid || !cell) return;
  const key = cell.dataset.dateKey;
  calSelectedDateKey = key;
  grid.querySelectorAll('.cal-grid-cell').forEach(c => {
    const on = c === cell;
    c.classList.toggle('is-selected', on);
    c.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const week = document.getElementById('cm-week');
  if (week) week.textContent = calMonthWeekText();
  if (typeof showDayAgenda === 'function') showDayAgenda(key, calMonthState.eventsByDate.get(key) || []);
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
  calMonthState = { eventsByDate };
  calMonthEnsureToolbar();
  calMonthBindGrid(grid);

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
    const evs = calMonthSortDay(calMonthDedupeDay(eventsByDate.get(key) || []));
    if (!isOther) monthCount += evs.length;
    cellLines.push(evs.map(calMonthLineHtml));
    const isToday = key === nowKey;
    const isSel = key === selKey;
    const countLabel = evs.length === 0
      ? t('calendarMonth', 'noItems')
      : t('calendarMonth', evs.length === 1 ? 'itemsOne' : 'itemsN', { n: evs.length });
    html += `<div class="cal-grid-cell cm-cell${isOther ? ' other-month' : ''}${isToday ? ' is-today' : ''}${isSel ? ' is-selected' : ''}${evs.length ? '' : ' cm-empty'}" data-date-key="${key}" role="button" tabindex="0" aria-pressed="${isSel ? 'true' : 'false'}" aria-label="${calMonthAttr(calMonthDateLabel(date) + ', ' + countLabel)}">` +
      `<div class="cm-ch"><span class="cm-dn">${date.getDate()}</span>${evs.length ? `<span class="cm-ct">${evs.length}</span>` : ''}</div>` +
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
  calMonthFit();

  if (calSelectedDateKey && typeof showDayAgenda === 'function') {
    showDayAgenda(calSelectedDateKey, eventsByDate.get(calSelectedDateKey) || []);
  }
}
