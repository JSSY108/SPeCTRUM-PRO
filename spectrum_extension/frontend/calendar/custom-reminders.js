// Custom user reminders for the full-tab Calendar view.
// Stored under chrome.storage.local['custom_reminders'], independent of SPeCTRUM sync.

const CAL_REM_STORAGE_KEY = 'custom_reminders';
let calRemList = [];
let calRemLoaded = false;
let calRemFilterOn = true;

const CAL_REM_LABELS = {
  en: {
    reminders: 'Reminders',
    addBtn: '+ Event',
    addTitle: 'New event',
    editTitle: 'Edit event',
    titlePh: 'Add title…',
    startDate: 'Start date',
    endDate: 'End date',
    allDay: 'All day',
    startTime: 'Start time',
    endTime: 'End time',
    repeat: 'Repeat',
    repeatNone: 'Does not repeat',
    repeatDaily: 'Daily',
    repeatWeekly: 'Weekly',
    repeatMonthly: 'Monthly',
    location: 'Location',
    locationPh: 'Optional location or room…',
    note: 'Notes',
    notePh: 'Optional details or link…',
    save: 'Save',
    cancel: 'Cancel',
    del: 'Delete',
    markDone: 'Mark done',
    markUndone: 'Mark not done',
    repeatTagDaily: 'Daily',
    repeatTagWeekly: 'Weekly',
    repeatTagMonthly: 'Monthly',
    allDayTag: 'All day',
    edit: 'Edit'
  },
  bm: {
    reminders: 'Peringatan',
    addBtn: '+ Acara',
    addTitle: 'Acara baharu',
    editTitle: 'Sunting acara',
    titlePh: 'Tambah tajuk…',
    startDate: 'Tarikh mula',
    endDate: 'Tarikh tamat',
    allDay: 'Sepanjang hari',
    startTime: 'Masa mula',
    endTime: 'Masa tamat',
    repeat: 'Ulang',
    repeatNone: 'Tidak berulang',
    repeatDaily: 'Setiap hari',
    repeatWeekly: 'Setiap minggu',
    repeatMonthly: 'Setiap bulan',
    location: 'Lokasi',
    locationPh: 'Lokasi atau bilik (pilihan)…',
    note: 'Nota',
    notePh: 'Butiran tambahan atau pautan…',
    save: 'Simpan',
    cancel: 'Batal',
    del: 'Padam',
    markDone: 'Tandakan selesai',
    markUndone: 'Tandakan belum selesai',
    repeatTagDaily: 'Harian',
    repeatTagWeekly: 'Mingguan',
    repeatTagMonthly: 'Bulanan',
    allDayTag: 'Sepanjang hari',
    edit: 'Sunting'
  },
  zh: {
    reminders: '自定义提醒',
    addBtn: '+ 事件',
    addTitle: '新建事件',
    editTitle: '编辑事件',
    titlePh: '添加标题…',
    startDate: '开始日期',
    endDate: '结束日期',
    allDay: '全天',
    startTime: '开始时间',
    endTime: '结束时间',
    repeat: '重复',
    repeatNone: '不重复',
    repeatDaily: '每天',
    repeatWeekly: '每周',
    repeatMonthly: '每月',
    location: '地点',
    locationPh: '可选：教室、地点或线上会议…',
    note: '备注',
    notePh: '可选：链接或补充说明…',
    save: '保存',
    cancel: '取消',
    del: '删除',
    markDone: '标记完成',
    markUndone: '取消完成',
    repeatTagDaily: '每天',
    repeatTagWeekly: '每周',
    repeatTagMonthly: '每月',
    allDayTag: '全天',
    edit: '编辑'
  }
};

function calRemL(key) {
  const lang = (typeof currentLang !== 'undefined' && CAL_REM_LABELS[currentLang]) ? currentLang : 'en';
  return CAL_REM_LABELS[lang][key] || CAL_REM_LABELS.en[key] || key;
}

function calRemEsc(s) {
  return popupEscapeHtml(String(s == null ? '' : s)).replace(/"/g, '&quot;');
}

function calRemLoad() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get([CAL_REM_STORAGE_KEY], (res) => {
      calRemList = Array.isArray(res && res[CAL_REM_STORAGE_KEY]) ? res[CAL_REM_STORAGE_KEY] : [];
      calRemLoaded = true;
      if (typeof renderCalendarView === 'function') {
        const sec = document.getElementById('calendar-section');
        if (sec && sec.style.display !== 'none') renderCalendarView();
      }
    });
    return;
  }
  try {
    const raw = localStorage.getItem(CAL_REM_STORAGE_KEY);
    calRemList = raw ? JSON.parse(raw) : [];
  } catch (_) {
    calRemList = [];
  }
  calRemLoaded = true;
}

function calRemSave() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ [CAL_REM_STORAGE_KEY]: calRemList });
  } else {
    try { localStorage.setItem(CAL_REM_STORAGE_KEY, JSON.stringify(calRemList)); } catch (_) {}
  }
  if (typeof renderCalendarView === 'function') renderCalendarView();
}

function calRemMatchesDate(rem, dateKey) {
  if (!rem || !rem.date || !dateKey) return false;
  if (dateKey < rem.date) return false;
  const endDate = (rem.endDate && rem.endDate >= rem.date) ? rem.endDate : rem.date;
  const repeat = rem.repeat || 'none';
  if (repeat === 'none') return dateKey >= rem.date && dateKey <= endDate;
  if (repeat === 'daily') return true;
  const start = new Date(rem.date + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');
  const target = new Date(dateKey + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(target.getTime())) return false;
  const spanDays = Math.min(30, Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000)));
  if (repeat === 'weekly') {
    const diff = Math.round((target.getTime() - start.getTime()) / 86400000);
    return (diff % 7) <= spanDays;
  }
  if (repeat === 'monthly') {
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    const expected = Math.min(start.getDate(), lastDay);
    return target.getDate() >= expected && target.getDate() <= expected + spanDays;
  }
  return false;
}

function calRemEventsForDate(dateKey) {
  if (!calRemLoaded || !calRemFilterOn) return [];
  const out = [];
  for (let i = 0; i < calRemList.length; i++) {
    const rem = calRemList[i];
    if (!calRemMatchesDate(rem, dateKey)) continue;
    const done = Array.isArray(rem.doneDates) && rem.doneDates.includes(dateKey);
    const startTime = rem.allDay ? '' : (rem.time || '');
    const endTime = rem.allDay ? '' : (rem.endTime || '');
    const timeRange = (startTime && endTime) ? `${startTime} – ${endTime}` : startTime;
    const endDate = (rem.endDate && rem.endDate >= rem.date) ? rem.endDate : rem.date;
    out.push({
      type: 'reminder',
      id: rem.id,
      dateKey,
      endDate,
      isMultiDay: endDate > rem.date,
      title: rem.title || '',
      timeStr: startTime,
      endTime,
      timeRange,
      allDay: !!rem.allDay,
      repeat: rem.repeat || 'none',
      location: rem.location || '',
      note: rem.note || '',
      done,
      obj: rem
    });
  }
  out.sort((a, b) => {
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    if (a.done !== b.done) return a.done ? 1 : -1;
    return String(a.timeStr || '').localeCompare(String(b.timeStr || ''));
  });
  return out;
}

function calRemRepeatLabel(repeat) {
  if (repeat === 'daily') return calRemL('repeatTagDaily');
  if (repeat === 'weekly') return calRemL('repeatTagWeekly');
  if (repeat === 'monthly') return calRemL('repeatTagMonthly');
  return '';
}

function calRemChipHtml(ev) {
  const timePart = ev.allDay ? '' : (ev.timeStr ? ` ${ev.timeStr}` : '');
  const full = `${calRemL('reminders')}: ${ev.title}${timePart ? ` (${timePart.trim()})` : ''}`;
  return `<span class="cm-chip cm-t-rem cm-rem-chip${ev.done ? ' is-done' : ''}" title="${calRemEsc(full)}">` +
    `<span class="cm-rem-dot" aria-hidden="true"></span>` +
    `<span class="cm-lb"><b>${calRemEsc(ev.title)}</b>${timePart ? ` <span>${calRemEsc(timePart.trim())}</span>` : ''}</span></span>`;
}

function calRemRowHtml(ev) {
  const timeHtml = ev.allDay
    ? `<div class="cm-rt"><span>${calRemEsc(calRemL('allDayTag'))}</span></div>`
    : (ev.timeStr ? `<div class="cm-rt"><b>${calRemEsc(ev.timeStr)}</b>${ev.endTime ? `<span>${calRemEsc(ev.endTime)}</span>` : ''}</div>` : '');
  const rep = calRemRepeatLabel(ev.repeat);
  const subParts = [];
  if (ev.isMultiDay) subParts.push(`${ev.obj.date.slice(5)} → ${ev.endDate.slice(5)}`);
  if (rep) subParts.push(`↻ ${rep}`);
  if (ev.location) subParts.push(ev.location);
  if (ev.note) subParts.push(ev.note);
  const sub = subParts.join(' · ');
  const tickSvg = '<svg class="cm-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
  return `<div class="cm-row cm-rem-row cm-t-rem${ev.done ? ' is-done' : ''}${timeHtml ? '' : ' cm-nt'}" data-rem-id="${calRemEsc(ev.id)}" data-rem-date="${calRemEsc(ev.dateKey)}">` +
    `<i class="cm-bar"></i>` +
    `<button type="button" class="cm-rem-check" data-rem-act="toggle" aria-pressed="${ev.done ? 'true' : 'false'}" title="${calRemEsc(ev.done ? calRemL('markUndone') : calRemL('markDone'))}">${tickSvg}</button>` +
    timeHtml +
    `<div class="cm-rm" data-rem-act="edit" title="${calRemEsc(calRemL('edit'))}">` +
    `<div class="cm-rti">${calRemEsc(ev.title)}</div>` +
    (sub ? `<div class="cm-rsb">${calRemEsc(sub)}</div>` : '') +
    `</div>` +
    `<div class="cm-ra"><button type="button" class="cm-mini" data-rem-act="edit">${calRemEsc(calRemL('edit'))}</button></div>` +
    `</div>`;
}

function calRemToggleDone(remId, dateKey) {
  const rem = calRemList.find(r => r.id === remId);
  if (!rem || !dateKey) return;
  if (!Array.isArray(rem.doneDates)) rem.doneDates = [];
  const idx = rem.doneDates.indexOf(dateKey);
  if (idx >= 0) rem.doneDates.splice(idx, 1);
  else rem.doneDates.push(dateKey);
  calRemSave();
}

function calRemCloseModal() {
  const modal = document.getElementById('cm-rem-modal');
  if (modal) modal.remove();
}

function calRemOpenModal({ rem = null, dateKey = '' } = {}) {
  calRemCloseModal();
  const isEdit = !!rem;
  const defDate = (rem && rem.date) || dateKey || formatDateKey(new Date());
  const defEndDate = (rem && rem.endDate && rem.endDate >= defDate) ? rem.endDate : defDate;
  const allDay = rem ? !!rem.allDay : false;
  const defTime = (rem && rem.time) || '09:00';
  const defEndTime = (rem && rem.endTime) || '10:00';
  const defRepeat = (rem && rem.repeat) || 'none';
  const defLocation = (rem && rem.location) || '';
  const defNote = (rem && rem.note) || '';
  const defTitle = (rem && rem.title) || '';

  const wrap = document.createElement('div');
  wrap.id = 'cm-rem-modal';
  wrap.className = 'cm-rem-backdrop';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.innerHTML =
    `<form class="cm-rem-dialog" id="cm-rem-form">` +
    `<div class="cm-rem-head">` +
    `<h3>${calRemEsc(isEdit ? calRemL('editTitle') : calRemL('addTitle'))}</h3>` +
    `<button type="button" class="cm-rem-x" id="cm-rem-x" aria-label="${calRemEsc(calRemL('cancel'))}">×</button>` +
    `</div>` +
    `<div class="cm-rem-body">` +
    `<input type="text" class="cm-rem-input cm-rem-title-in" id="cm-rem-title" maxlength="120" required placeholder="${calRemEsc(calRemL('titlePh'))}" value="${calRemEsc(defTitle)}" />` +
    `<div class="cm-rem-grid">` +
    `<label class="cm-rem-field"><span>${calRemEsc(calRemL('startDate'))}</span><input type="date" class="cm-rem-input" id="cm-rem-date" required value="${calRemEsc(defDate)}" /></label>` +
    `<label class="cm-rem-field"><span>${calRemEsc(calRemL('endDate'))}</span><input type="date" class="cm-rem-input" id="cm-rem-end-date" required value="${calRemEsc(defEndDate)}" /></label>` +
    `</div>` +
    `<label class="cm-rem-checkline"><input type="checkbox" id="cm-rem-allday"${allDay ? ' checked' : ''} /><span>${calRemEsc(calRemL('allDay'))}</span></label>` +
    `<div class="cm-rem-grid" id="cm-rem-time-wrap"${allDay ? ' style="opacity:0.45;"' : ''}>` +
    `<label class="cm-rem-field"><span>${calRemEsc(calRemL('startTime'))}</span><input type="time" class="cm-rem-input" id="cm-rem-time" value="${calRemEsc(defTime)}"${allDay ? ' disabled' : ''} /></label>` +
    `<label class="cm-rem-field"><span>${calRemEsc(calRemL('endTime'))}</span><input type="time" class="cm-rem-input" id="cm-rem-end-time" value="${calRemEsc(defEndTime)}"${allDay ? ' disabled' : ''} /></label>` +
    `</div>` +
    `<label class="cm-rem-field"><span>${calRemEsc(calRemL('repeat'))}</span>` +
    `<select class="cm-rem-input" id="cm-rem-repeat">` +
    `<option value="none"${defRepeat === 'none' ? ' selected' : ''}>${calRemEsc(calRemL('repeatNone'))}</option>` +
    `<option value="daily"${defRepeat === 'daily' ? ' selected' : ''}>${calRemEsc(calRemL('repeatDaily'))}</option>` +
    `<option value="weekly"${defRepeat === 'weekly' ? ' selected' : ''}>${calRemEsc(calRemL('repeatWeekly'))}</option>` +
    `<option value="monthly"${defRepeat === 'monthly' ? ' selected' : ''}>${calRemEsc(calRemL('repeatMonthly'))}</option>` +
    `</select></label>` +
    `<label class="cm-rem-field"><span>${calRemEsc(calRemL('location'))}</span><input type="text" class="cm-rem-input" id="cm-rem-location" maxlength="120" placeholder="${calRemEsc(calRemL('locationPh'))}" value="${calRemEsc(defLocation)}" /></label>` +
    `<label class="cm-rem-field"><span>${calRemEsc(calRemL('note'))}</span><textarea class="cm-rem-input cm-rem-note" id="cm-rem-note" rows="2" maxlength="400" placeholder="${calRemEsc(calRemL('notePh'))}">${calRemEsc(defNote)}</textarea></label>` +
    `</div>` +
    `<div class="cm-rem-foot">` +
    (isEdit ? `<button type="button" class="cm-rem-btn cm-rem-del" id="cm-rem-del">${calRemEsc(calRemL('del'))}</button>` : '<span></span>') +
    `<div class="cm-rem-foot-r">` +
    `<button type="button" class="cm-rem-btn" id="cm-rem-cancel">${calRemEsc(calRemL('cancel'))}</button>` +
    `<button type="submit" class="cm-rem-btn cm-rem-save">${calRemEsc(calRemL('save'))}</button>` +
    `</div></div></form>`;

  document.body.appendChild(wrap);

  const titleEl = document.getElementById('cm-rem-title');
  const dateEl = document.getElementById('cm-rem-date');
  const endDateEl = document.getElementById('cm-rem-end-date');
  const timeEl = document.getElementById('cm-rem-time');
  const endTimeEl = document.getElementById('cm-rem-end-time');
  const timeWrap = document.getElementById('cm-rem-time-wrap');
  const allDayEl = document.getElementById('cm-rem-allday');
  const repeatEl = document.getElementById('cm-rem-repeat');
  const locationEl = document.getElementById('cm-rem-location');
  const noteEl = document.getElementById('cm-rem-note');
  const form = document.getElementById('cm-rem-form');

  if (titleEl) titleEl.focus();

  dateEl.addEventListener('change', () => {
    if (!endDateEl.value || endDateEl.value < dateEl.value) {
      endDateEl.value = dateEl.value;
    }
  });

  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) calRemCloseModal();
  });
  const onKey = (e) => {
    if (e.key === 'Escape') {
      calRemCloseModal();
      document.removeEventListener('keydown', onKey);
    }
  };
  document.addEventListener('keydown', onKey);

  document.getElementById('cm-rem-x').addEventListener('click', calRemCloseModal);
  document.getElementById('cm-rem-cancel').addEventListener('click', calRemCloseModal);

  allDayEl.addEventListener('change', () => {
    const off = allDayEl.checked;
    timeEl.disabled = off;
    endTimeEl.disabled = off;
    timeWrap.style.opacity = off ? '0.45' : '';
  });

  const delBtn = document.getElementById('cm-rem-del');
  if (delBtn && rem) {
    delBtn.addEventListener('click', () => {
      calRemList = calRemList.filter(r => r.id !== rem.id);
      calRemCloseModal();
      calRemSave();
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleEl.value.trim();
    const date = dateEl.value;
    const endDate = (endDateEl.value && endDateEl.value >= date) ? endDateEl.value : date;
    if (!title || !date) return;
    const item = {
      id: rem ? rem.id : `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      date,
      endDate,
      allDay: allDayEl.checked,
      time: allDayEl.checked ? '' : (timeEl.value || '09:00'),
      endTime: allDayEl.checked ? '' : (endTimeEl.value || ''),
      repeat: repeatEl.value || 'none',
      location: locationEl.value.trim(),
      note: noteEl.value.trim(),
      doneDates: (rem && Array.isArray(rem.doneDates)) ? rem.doneDates.slice() : []
    };
    if (rem) {
      const idx = calRemList.findIndex(r => r.id === rem.id);
      if (idx >= 0) calRemList[idx] = item;
    } else {
      calRemList.push(item);
    }
    calRemCloseModal();
    calRemSave();
  });
}

function calRemBindRailToggle() {
  const btn = document.getElementById('rail-toggle-rem');
  if (!btn || btn.dataset.cmBound === '1') return;
  btn.dataset.cmBound = '1';
  btn.classList.toggle('active', calRemFilterOn);
  btn.addEventListener('click', () => {
    calRemFilterOn = !calRemFilterOn;
    btn.classList.toggle('active', calRemFilterOn);
    if (typeof renderCalendarView === 'function') renderCalendarView();
  });
}

calRemLoad();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', calRemBindRailToggle);
} else {
  calRemBindRailToggle();
}
