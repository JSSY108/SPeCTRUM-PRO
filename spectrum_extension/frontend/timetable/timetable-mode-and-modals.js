// Moved from popup/modules/timetable.js (IIFE) in the file split; edit it here.
'use strict';

  function timetableRenderTimetableMode() {
    timetableRenderPeriodBanner();
    if (typeof timetableRenderTimeEditSource === 'function') timetableRenderTimeEditSource();
    updateOnePageButtonUI();
    updateIcsCapsuleUI();
    const gridEl = document.getElementById('timetable-grid');
    const countEl = document.getElementById('timetable-session-count');
    if (!gridEl) return;

    if (!gridEl._hasLocationClickListener) {
      gridEl._hasLocationClickListener = true;
      gridEl.addEventListener('click', (e) => {
        if (e.target.closest('#btn-empty-add-tt-session')) {
          timetableOpenManualSessionModal(null);
          return;
        }
        if (e.target.closest('#btn-empty-restore-tt')) {
          const deletedCount = getDeletedSessionsCount();
          const confirmTpl = getTimetableText('timetable', 'restoreConfirm', 'Restore {n} hidden/deleted class session(s) back to your timetable?');
          const confirmMsg = confirmTpl.replace('{n}', deletedCount);
          if (!confirm(confirmMsg)) return;
          restoreAllDeletedSessions();
          return;
        }
        const card = e.target.closest('.tt-session-card');
        if (!card) return;
        if (card.dataset.isManual === '1') {
          const mId = card.dataset.manualId;
          const existing = manualTimetableSessions.find(m => m.id === mId) ||
                           activeIcsSessions.find(m => m.id === mId) || null;
          timetableOpenManualSessionModal(existing);
          return;
        }
        openLocationModal({
          key: card.dataset.sessionKey,
          fallbackKey: card.dataset.fallbackKey,
          courseCode: card.dataset.courseCode,
          courseName: card.dataset.courseName,
          typeLabel: card.dataset.typeLabel,
          occ: card.dataset.occ,
          dayName: card.dataset.dayName,
          timeStr: card.dataset.timeStr,
          rawTimeStr: card.dataset.rawTimeStr,
          startTime: card.dataset.startTime,
          endTime: card.dataset.endTime,
          rawStartTime: card.dataset.rawStartTime,
          rawEndTime: card.dataset.rawEndTime,
          isCustomTime: card.dataset.isCustomTime === '1',
          currentVenue: card.dataset.venue || ''
        });
      });
    }

    const sessions = timetableExtractWeeklyTimetableSessions();
    if (countEl) {
      if (typeof window !== 'undefined' && typeof window.updateTimetableTranslations === 'function') {
        window.updateTimetableTranslations();
      } else {
        countEl.textContent = sessions.length === 1
          ? getTimetableText('timetable', 'singleContactSession', '1 class')
          : getTimetableText('timetable', 'contactSessions', '{n} classes').replace('{n}', sessions.length);
      }
    }

    const deletedCount = getDeletedSessionsCount();
    if (countEl) {
      if (deletedCount > 0) {
        countEl.title = `${deletedCount} class${deletedCount > 1 ? 'es' : ''} deleted. Click to restore or click the + button.`;
        countEl.style.cursor = 'pointer';
        if (!countEl._hasRestoreClick) {
          countEl._hasRestoreClick = true;
          countEl.addEventListener('click', () => {
            const currentDeleted = getDeletedSessionsCount();
            if (currentDeleted > 0) {
              const confirmTpl = getTimetableText('timetable', 'restoreConfirm', 'Restore {n} hidden/deleted class session(s) back to your timetable?');
              const confirmMsg = confirmTpl.replace('{n}', currentDeleted);
              if (confirm(confirmMsg)) {
                restoreAllDeletedSessions();
              }
            }
          });
        }
      } else {
        countEl.title = '';
        countEl.style.cursor = '';
      }
    }

    if (sessions.length === 0) {
      const scalerEl = document.getElementById('timetable-scaler');
      if (scalerEl) {
        scalerEl.style.width = '100%';
        scalerEl.style.height = 'auto';
        scalerEl.style.margin = '';
      }
      gridEl.style.transform = 'none';
      gridEl.className = 'timetable-grid';
      gridEl.style.gridTemplateColumns = '1fr';
      gridEl.style.gridTemplateRows = 'none';
      gridEl.style.minWidth = '0px';
      const esc = getSafeEscapeHtml();
      const emptyTitle = esc(getTimetableText('timetable', 'noSessionsFound', 'No Timetable Sessions Found'));
      const emptyAddLabel = esc(getTimetableText('timetable', 'addEvent', 'Add event'));
      gridEl.innerHTML = `
        <div class="tt-empty-state" style="padding: 56px 24px; text-align: center; font-family: var(--font-sans); color: var(--text-muted);">
          <div style="font-size: 32px; margin-bottom: 12px;">🗓</div>
          <div style="font-size: 16px; font-weight: 700; color: var(--text-primary); margin-bottom: 6px;">${emptyTitle}</div>
          <div style="font-size: 13px; max-width: 460px; margin: 0 auto; line-height: 1.5;">
            Synchronize your course attendance to auto-populate sessions, or add your weekly classes manually if your course uses offline attendance.
          </div>
          <button type="button" id="btn-empty-add-tt-session" class="btn-cta-solid tt-empty-add-btn">
            <span>+ ${emptyAddLabel}</span>
          </button>
          ${deletedCount > 0 ? `
            <div style="margin-top: 12px;">
              <button type="button" id="btn-empty-restore-tt" class="btn-wireframe" style="color:#ef4444;border-color:rgba(239,68,68,0.35);font-size:11.5px;padding:6px 14px;">
                ↺ Restore ${deletedCount} Deleted Class${deletedCount > 1 ? 'es' : ''}
              </button>
            </div>
          ` : ''}
        </div>
      `;
      return;
    }

    renderVerticalGrid(gridEl, sessions);

    timetableApplyOnePageScaling();
    startLiveTimeTracker();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        timetableApplyOnePageScaling();
        timetableUpdateLiveTimeTracker();
      });
    }
  }

  function formatDurationMinutes(mins) {
    if (mins <= 0) return '0h 00m';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }

  function parseMinutes(timeStr) {
    if (!timeStr || !timeStr.includes(':')) return 0;
    const parts = timeStr.split(':');
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  }

  function updateTimeDurationPreview(startId, endId, previewId) {
    const startInp = document.getElementById(startId);
    const endInp = document.getElementById(endId);
    const previewEl = document.getElementById(previewId);
    if (!startInp || !endInp || !previewEl) return;

    const startM = parseMinutes(startInp.value);
    const endM = parseMinutes(endInp.value);

    if (endM <= startM) {
      previewEl.textContent = 'Invalid (End <= Start)';
      previewEl.style.color = '#ef4444';
    } else {
      previewEl.textContent = formatDurationMinutes(endM - startM);
      previewEl.style.color = 'var(--primary-accent)';
    }
  }

  function applyQuickDuration(startId, endId, previewId, durHours) {
    const startInp = document.getElementById(startId);
    const endInp = document.getElementById(endId);
    if (!startInp || !endInp) return;
    const dur = parseFloat(durHours) || 1;
    const startM = parseMinutes(startInp.value);
    const newEndM = startM + Math.round(dur * 60);
    const endH = Math.min(23, Math.floor(newEndM / 60));
    const endMin = newEndM % 60;
    const pad = n => String(n).padStart(2, '0');
    endInp.value = `${pad(endH)}:${pad(endMin)}`;
    updateTimeDurationPreview(startId, endId, previewId);
  }

  function updateDurationPreview() {
    updateTimeDurationPreview('tt-time-start', 'tt-time-end', 'tt-time-duration-preview');
  }

  function closeLocationModal() {
    const modal = document.getElementById('tt-location-modal');
    if (modal) modal.style.display = 'none';
    activeSessionForLocation = null;
  }

  function getAvailableCourseSuggestions() {
    const byCode = new Map();
    const occMap = (typeof window !== 'undefined' && window.courseOccs && typeof window.courseOccs === 'object') ? window.courseOccs : {};
    const lists = [];
    if (typeof window !== 'undefined') {
      if (Array.isArray(window.coursesData)) lists.push(...window.coursesData);
      if (Array.isArray(window.allCoursesDiscovered)) lists.push(...window.allCoursesDiscovered);
    }
    lists.forEach(c => {
      if (!c) return;
      const rawCode = c.code || c.courseCode || c.shortname || '';
      const cleanCode = timetableCleanSingleCourseCode(rawCode).toUpperCase();
      if (!cleanCode) return;
      const rawName = c.name || c.fullname || c.courseName || rawCode;
      const cleanName = timetableCleanTimetableCourseName(rawName, rawCode || cleanCode);
      const rawOcc = c.userOcc || occMap[c.id] || occMap[c.courseId] || '';
      const occMatch = String(rawOcc).match(/\d+/);
      const occ = occMatch ? `OCC ${parseInt(occMatch[0], 10)}` : (String(rawOcc).trim() || 'OCC 1');
      if (!byCode.has(cleanCode)) {
        byCode.set(cleanCode, { code: cleanCode, name: cleanName, occ });
      }
    });
    getSafeAttendances().forEach(a => {
      if (!a) return;
      const cleanCode = timetableCleanSingleCourseCode(a.courseCode || '').toUpperCase();
      if (!cleanCode || byCode.has(cleanCode)) return;
      const cleanName = timetableCleanTimetableCourseName(a.courseName || '', a.courseCode || cleanCode);
      const occMatch = String(a.userOcc || '').match(/\d+/);
      const occ = occMatch ? `OCC ${parseInt(occMatch[0], 10)}` : 'OCC 1';
      byCode.set(cleanCode, { code: cleanCode, name: cleanName, occ });
    });
    return Array.from(byCode.values()).slice(0, 12);
  }

  function populateManualCourseChips(selectedCode = '') {
    const wrap = document.getElementById('tt-manual-course-picker-wrap');
    const chipsEl = document.getElementById('tt-manual-course-chips');
    if (!wrap || !chipsEl) return;
    const suggestions = getAvailableCourseSuggestions();
    if (suggestions.length === 0) {
      wrap.style.display = 'none';
      chipsEl.innerHTML = '';
      return;
    }
    const esc = getSafeEscapeHtml();
    const normSel = timetableCleanSingleCourseCode(selectedCode).toUpperCase();
    chipsEl.innerHTML = suggestions.map(s => {
      const selClass = normSel && normSel === s.code ? ' is-selected' : '';
      return `<button type="button" class="btn-wireframe btn-tt-course-chip${selClass}" data-code="${esc(s.code)}" data-name="${esc(s.name)}" data-occ="${esc(s.occ)}" title="${esc(s.name)}">${esc(s.code)}</button>`;
    }).join('');
    wrap.style.display = 'block';
  }

  function setManualModalType(typeVal) {
    const norm = String(typeVal || 'LEC').trim().toUpperCase() || 'LEC';
    document.querySelectorAll('#tt-manual-type-chips .btn-tt-type-chip').forEach(btn => {
      btn.classList.toggle('is-selected', (btn.dataset.type || '').toUpperCase() === norm);
    });
  }

  function timetableOpenManualSessionModal(existingManual = null) {
    const modal = document.getElementById('tt-add-session-modal');
    if (!modal) return;
    const isEdit = Boolean(existingManual && existingManual.id);
    activeManualEditId = isEdit ? existingManual.id : null;

    const titleEl = document.getElementById('tt-manual-modal-title');
    const codeInp = document.getElementById('tt-manual-code');
    const nameInp = document.getElementById('tt-manual-name');
    const occInp = document.getElementById('tt-manual-occ');
    const daySel = document.getElementById('tt-manual-day');
    const startInp = document.getElementById('tt-manual-start');
    const endInp = document.getElementById('tt-manual-end');
    const locInp = document.getElementById('tt-manual-location');
    const btnDel = document.getElementById('btn-delete-tt-manual');
    const btnSave = document.getElementById('btn-save-tt-manual');

    const pad = n => String(n).padStart(2, '0');
    if (titleEl) titleEl.textContent = isEdit ? '✏️ Edit Manual Class' : '+ Add Class to Timetable';
    if (btnSave) btnSave.textContent = isEdit ? 'Save Changes' : 'Add Class';
    if (btnDel) btnDel.style.display = isEdit ? 'inline-block' : 'none';

    const defOcc = (typeof window !== 'undefined' && window.defaultOcc) ? String(window.defaultOcc).trim() : 'OCC 1';
    if (codeInp) codeInp.value = isEdit ? (existingManual.courseCode || '') : '';
    if (nameInp) nameInp.value = isEdit ? (existingManual.courseName || '') : '';
    if (occInp) occInp.value = isEdit ? (existingManual.occ || 'OCC 1') : defOcc;
    if (daySel) daySel.value = isEdit ? String(existingManual.dayIndex) : '1';
    setManualModalType(isEdit ? existingManual.typeLabel : 'LEC');
    if (startInp) startInp.value = isEdit ? `${pad(existingManual.startHour)}:${pad(existingManual.startMin || 0)}` : '09:00';
    if (endInp) endInp.value = isEdit ? `${pad(existingManual.endHour)}:${pad(existingManual.endMin || 0)}` : '11:00';
    if (locInp) locInp.value = isEdit ? (existingManual.venue || '') : '';

    populateManualCourseChips(isEdit ? existingManual.courseCode : '');
    updateTimeDurationPreview('tt-manual-start', 'tt-manual-end', 'tt-manual-duration-preview');

    const restoreWrap = document.getElementById('tt-restore-deleted-wrap');
    const restoreDesc = document.getElementById('tt-restore-deleted-desc');
    const deletedCountInModal = getDeletedSessionsCount();
    if (restoreWrap) {
      if (!isEdit && deletedCountInModal > 0) {
        restoreWrap.style.display = 'block';
        if (restoreDesc) {
          restoreDesc.textContent = `${deletedCountInModal} default class${deletedCountInModal > 1 ? 'es' : ''} deleted from timetable.`;
        }
      } else {
        restoreWrap.style.display = 'none';
      }
    }

    modal.style.display = 'flex';
    setTimeout(() => {
      if (codeInp) codeInp.focus();
    }, 50);
  }

  function closeManualSessionModal() {
    const modal = document.getElementById('tt-add-session-modal');
    if (modal) modal.style.display = 'none';
    activeManualEditId = null;
  }

  function openLocationModal(sessInfo) {
    activeSessionForLocation = sessInfo;
    const modal = document.getElementById('tt-location-modal');
    if (!modal) return;

    const codeEl = document.getElementById('tt-location-course-code');
    const typeEl = document.getElementById('tt-location-course-type');
    const nameEl = document.getElementById('tt-location-course-name');
    const timeEl = document.getElementById('tt-location-session-time');
    const inp = document.getElementById('tt-location-input');
    const startInp = document.getElementById('tt-time-start');
    const endInp = document.getElementById('tt-time-end');
    const btnDel = document.getElementById('btn-delete-tt-location');

    if (codeEl) codeEl.textContent = sessInfo.courseCode || 'Course';
    if (typeEl) {
      typeEl.textContent = sessInfo.typeLabel || 'CLASS';
      typeEl.style.display = 'inline-block';
    }
    if (nameEl) nameEl.textContent = sessInfo.courseName || '';
    if (timeEl) {
      const origNote = sessInfo.isCustomTime ? ` (Default: ${sessInfo.rawTimeStr})` : '';
      timeEl.textContent = `${sessInfo.dayName || ''} · ${sessInfo.occ || ''}${origNote}`;
    }

    if (inp) inp.value = sessInfo.currentVenue || '';
    if (startInp) startInp.value = sessInfo.startTime || sessInfo.rawStartTime || '08:00';
    if (endInp) endInp.value = sessInfo.endTime || sessInfo.rawEndTime || '10:00';

    updateDurationPreview();

    if (btnDel) {
      btnDel.textContent = getTimetableText('timetable', 'deleteClass', 'Delete Class');
      btnDel.style.display = 'inline-block';
    }
    const btnResetOvr = document.getElementById('btn-reset-tt-session-overrides');
    if (btnResetOvr) {
      btnResetOvr.textContent = getTimetableText('timetable', 'resetOverrides', 'Reset Overrides');
      const hasOverrides = Boolean(sessInfo.currentVenue || sessInfo.isCustomTime);
      btnResetOvr.style.display = hasOverrides ? 'inline-block' : 'none';
    }

    modal.style.display = 'flex';
    setTimeout(() => {
      if (startInp) {
        startInp.focus();
      }
    }, 50);
  }
