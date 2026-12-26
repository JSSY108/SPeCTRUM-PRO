// Moved from popup/modules/timetable.js (IIFE) in the file split; edit it here.
'use strict';

  function timetableInitTimetableControls() {
    loadCustomLocations();
    if (typeof document === 'undefined') return;

    const modal = document.getElementById('tt-location-modal');
    const btnClose = document.getElementById('btn-close-tt-location-modal');
    const btnCancel = document.getElementById('btn-cancel-tt-location');
    const btnSave = document.getElementById('btn-save-tt-location');
    const btnDelete = document.getElementById('btn-delete-tt-location');
    const inp = document.getElementById('tt-location-input');
    const chipsWrap = document.getElementById('tt-quick-location-chips');

    const startInp = document.getElementById('tt-time-start');
    const endInp = document.getElementById('tt-time-end');
    const btnResetTime = document.getElementById('btn-reset-tt-time');

    if (modal && !modal._hasLocationListeners) {
      modal._hasLocationListeners = true;

      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeLocationModal();
      });

      if (btnClose) btnClose.addEventListener('click', closeLocationModal);
      if (btnCancel) btnCancel.addEventListener('click', closeLocationModal);

      if (startInp) startInp.addEventListener('input', updateDurationPreview);
      if (endInp) endInp.addEventListener('input', updateDurationPreview);

      // Quick duration buttons
      modal.querySelectorAll('.btn-dur-quick').forEach(btn => {
        btn.addEventListener('click', () => {
          applyQuickDuration('tt-time-start', 'tt-time-end', 'tt-time-duration-preview', btn.dataset.dur);
        });
      });

      // Reset to Moodle time button
      if (btnResetTime) {
        btnResetTime.addEventListener('click', () => {
          if (!activeSessionForLocation) return;
          if (startInp) startInp.value = activeSessionForLocation.rawStartTime || '08:00';
          if (endInp) endInp.value = activeSessionForLocation.rawEndTime || '10:00';
          updateDurationPreview();
        });
      }

      const saveCurrentModalValues = async () => {
        if (!activeSessionForLocation) return;
        const locVal = inp ? inp.value.trim() : '';
        const startVal = startInp ? startInp.value.trim() : '';
        const endVal = endInp ? endInp.value.trim() : '';

        let hasCustomTime = false;
        let startHour = 0, startMin = 0, endHour = 0, endMin = 0;

        if (startVal && endVal && startVal.includes(':') && endVal.includes(':')) {
          const sM = parseMinutes(startVal);
          const eM = parseMinutes(endVal);
          if (eM <= sM) {
            alert('End time must be later than start time.');
            if (endInp) endInp.focus();
            return;
          }
          const sParts = startVal.split(':');
          const eParts = endVal.split(':');
          startHour = parseInt(sParts[0], 10);
          startMin = parseInt(sParts[1], 10);
          endHour = parseInt(eParts[0], 10);
          endMin = parseInt(eParts[1], 10);

          if (startVal !== activeSessionForLocation.rawStartTime || endVal !== activeSessionForLocation.rawEndTime) {
            hasCustomTime = true;
          }
        }

        const overrideData = {
          venue: locVal,
          startTime: startVal,
          endTime: endVal,
          startHour,
          startMin,
          endHour,
          endMin,
          hasCustomTime
        };

        await saveSessionOverride(activeSessionForLocation.key, activeSessionForLocation.fallbackKey, overrideData);
        closeLocationModal();
        timetableRenderTimetableMode();
      };

      if (btnSave) {
        btnSave.addEventListener('click', saveCurrentModalValues);
      }

      if (btnDelete) {
        btnDelete.addEventListener('click', async () => {
          if (!activeSessionForLocation) return;
          const cName = activeSessionForLocation.courseCode || 'this class';
          const confirmTpl = getTimetableText('timetable', 'deleteConfirm', 'Are you sure you want to delete {course} from your timetable?');
          const confirmMsg = confirmTpl.replace('{course}', cName);
          if (!confirm(confirmMsg)) return;
          await saveSessionOverride(activeSessionForLocation.key, activeSessionForLocation.fallbackKey, {
            isDeleted: true,
            hidden: true
          });
          closeLocationModal();
          timetableRenderTimetableMode();
        });
      }

      const btnResetOvr = document.getElementById('btn-reset-tt-session-overrides');
      if (btnResetOvr) {
        btnResetOvr.addEventListener('click', async () => {
          if (!activeSessionForLocation) return;
          await saveSessionOverride(activeSessionForLocation.key, activeSessionForLocation.fallbackKey, null);
          closeLocationModal();
          timetableRenderTimetableMode();
        });
      }

      if (inp) {
        inp.addEventListener('keydown', async (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            await saveCurrentModalValues();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            closeLocationModal();
          }
        });
      }

      if (chipsWrap) {
        chipsWrap.addEventListener('click', (e) => {
          const chip = e.target.closest('.btn-loc-quick');
          if (!chip) return;
          const loc = chip.dataset.loc || chip.textContent.trim();
          if (inp) {
            inp.value = loc;
            inp.focus();
          }
        });
      }
    }

    const btnOnePage = document.getElementById('btn-tt-one-page');
    if (btnOnePage && !btnOnePage._hasOnePageListener) {
      btnOnePage._hasOnePageListener = true;
      btnOnePage.addEventListener('click', timetableToggleOnePageMode);
    }
    updateOnePageButtonUI();

    // Add Manual Class button & modal listeners
    const btnAddClass = document.getElementById('btn-add-tt-session');
    if (btnAddClass && !btnAddClass._hasAddManualListener) {
      btnAddClass._hasAddManualListener = true;
      btnAddClass.addEventListener('click', () => timetableOpenManualSessionModal(null));
    }

    // Import .ics Calendar File & Active Capsule Controls
    const btnImportIcs = document.getElementById('btn-import-timetable-ics');
    const inputImportIcs = document.getElementById('input-import-timetable-ics');
    const btnIcsDelete = document.getElementById('btn-ics-delete');

    if (btnImportIcs && inputImportIcs && !btnImportIcs._hasImportListener) {
      btnImportIcs._hasImportListener = true;
      btnImportIcs.addEventListener('click', () => {
        inputImportIcs.value = '';
        inputImportIcs.click();
      });
    }

    if (btnIcsDelete && !btnIcsDelete._hasDeleteListener) {
      btnIcsDelete._hasDeleteListener = true;
      btnIcsDelete.addEventListener('click', async (e) => {
        e.stopPropagation();
        e.preventDefault();
        const confirmMsg = getTimetableText('timetable', 'removeIcsConfirm', 'Remove imported .ics calendar and restore your SPeCTRUM timetable?');
        if (!confirm(confirmMsg)) return;

        activeIcsFilename = null;
        activeIcsSessions = [];
        await chrome.storage.local.remove(['activeIcsFilename', 'activeIcsSessions']);
        updateIcsCapsuleUI();
        timetableRenderTimetableMode();
      });
    }

    if (inputImportIcs && !inputImportIcs._hasChangeListener) {
      inputImportIcs._hasChangeListener = true;
      inputImportIcs.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = parseICSCalendarData(text);
          if (parsed.length === 0) {
            alert('No valid class schedule events found in the selected .ics file. Please verify that the file contains VEVENT records.');
            return;
          }
          activeIcsFilename = file.name;
          activeIcsSessions = parsed;
          await chrome.storage.local.set({
            activeIcsFilename,
            activeIcsSessions
          });
          updateIcsCapsuleUI();
          timetableRenderTimetableMode();
          alert(`✔ Successfully loaded ${parsed.length} class session(s) from "${file.name}"! SPeCTRUM timetable has been replaced with this schedule.`);
        } catch (err) {
          console.error('[SPeCTRUM Pro] .ics import error:', err);
          alert('Failed to parse .ics file: ' + (err?.message || err));
        }
      });
    }

    const addModal = document.getElementById('tt-add-session-modal');
    if (addModal && !addModal._hasManualModalListeners) {
      addModal._hasManualModalListeners = true;

      const btnManualClose = document.getElementById('btn-close-tt-manual-modal');
      const btnModalRestore = document.getElementById('btn-modal-restore-deleted');
      if (btnModalRestore && !btnModalRestore._hasRestoreListener) {
        btnModalRestore._hasRestoreListener = true;
        btnModalRestore.addEventListener('click', async () => {
          const currentDeleted = getDeletedSessionsCount();
          const confirmTpl = getTimetableText('timetable', 'restoreConfirm', 'Restore {n} hidden/deleted class session(s) back to your timetable?');
          const confirmMsg = confirmTpl.replace('{n}', currentDeleted);
          if (!confirm(confirmMsg)) return;
          closeManualSessionModal();
          await restoreAllDeletedSessions();
        });
      }
      const btnManualCancel = document.getElementById('btn-cancel-tt-manual');
      const btnManualSave = document.getElementById('btn-save-tt-manual');
      const btnManualDelete = document.getElementById('btn-delete-tt-manual');
      const mCodeInp = document.getElementById('tt-manual-code');
      const mNameInp = document.getElementById('tt-manual-name');
      const mOccInp = document.getElementById('tt-manual-occ');
      const mDaySel = document.getElementById('tt-manual-day');
      const mStartInp = document.getElementById('tt-manual-start');
      const mEndInp = document.getElementById('tt-manual-end');
      const mLocInp = document.getElementById('tt-manual-location');
      const mCourseChips = document.getElementById('tt-manual-course-chips');
      const mTypeChips = document.getElementById('tt-manual-type-chips');
      const mLocChips = document.getElementById('tt-manual-quick-locations');

      addModal.addEventListener('click', (e) => {
        if (e.target === addModal) closeManualSessionModal();
      });
      if (btnManualClose) btnManualClose.addEventListener('click', closeManualSessionModal);
      if (btnManualCancel) btnManualCancel.addEventListener('click', closeManualSessionModal);

      if (mStartInp) mStartInp.addEventListener('input', () => updateTimeDurationPreview('tt-manual-start', 'tt-manual-end', 'tt-manual-duration-preview'));
      if (mEndInp) mEndInp.addEventListener('input', () => updateTimeDurationPreview('tt-manual-start', 'tt-manual-end', 'tt-manual-duration-preview'));

      addModal.querySelectorAll('.btn-manual-dur-quick').forEach(btn => {
        btn.addEventListener('click', () => {
          applyQuickDuration('tt-manual-start', 'tt-manual-end', 'tt-manual-duration-preview', btn.dataset.dur);
        });
      });

      if (mCourseChips) {
        mCourseChips.addEventListener('click', (e) => {
          const chip = e.target.closest('.btn-tt-course-chip');
          if (!chip) return;
          if (mCodeInp) mCodeInp.value = chip.dataset.code || '';
          if (mNameInp) mNameInp.value = chip.dataset.name || '';
          if (mOccInp && chip.dataset.occ) mOccInp.value = chip.dataset.occ;
          mCourseChips.querySelectorAll('.btn-tt-course-chip').forEach(c => c.classList.toggle('is-selected', c === chip));
        });
      }

      if (mTypeChips) {
        mTypeChips.addEventListener('click', (e) => {
          const chip = e.target.closest('.btn-tt-type-chip');
          if (!chip) return;
          setManualModalType(chip.dataset.type || 'LEC');
        });
      }

      if (mLocChips) {
        mLocChips.addEventListener('click', (e) => {
          const chip = e.target.closest('.btn-manual-loc-quick');
          if (!chip) return;
          if (mLocInp) {
            mLocInp.value = chip.dataset.loc || chip.textContent.trim();
            mLocInp.focus();
          }
        });
      }

      const saveManualSessionFromModal = async () => {
        const rawCode = mCodeInp ? mCodeInp.value.trim().toUpperCase() : '';
        const rawName = mNameInp ? mNameInp.value.trim() : '';
        if (!rawCode) {
          alert('Please enter a Course Code (e.g. WIA2003).');
          if (mCodeInp) mCodeInp.focus();
          return;
        }
        if (!rawName) {
          alert('Please enter a Course Name.');
          if (mNameInp) mNameInp.focus();
          return;
        }
        const startVal = mStartInp ? mStartInp.value.trim() : '';
        const endVal = mEndInp ? mEndInp.value.trim() : '';
        if (!startVal || !endVal || !startVal.includes(':') || !endVal.includes(':')) {
          alert('Please provide valid start and end times.');
          return;
        }
        if (parseMinutes(endVal) <= parseMinutes(startVal)) {
          alert('End time must be later than start time.');
          if (mEndInp) mEndInp.focus();
          return;
        }
        const [sH, sM] = startVal.split(':').map(n => parseInt(n, 10));
        const [eH, eM] = endVal.split(':').map(n => parseInt(n, 10));
        const selectedTypeBtn = addModal.querySelector('#tt-manual-type-chips .btn-tt-type-chip.is-selected');
        const typeLabel = selectedTypeBtn ? (selectedTypeBtn.dataset.type || 'LEC') : 'LEC';

        const record = normalizeManualSessionRecord({
          id: activeManualEditId || `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dayIndex: mDaySel ? parseInt(mDaySel.value, 10) : 1,
          courseCode: rawCode,
          courseName: rawName,
          typeLabel,
          occ: mOccInp ? mOccInp.value.trim() : 'OCC 1',
          startHour: sH,
          startMin: sM,
          endHour: eH,
          endMin: eM,
          venue: mLocInp ? mLocInp.value.trim() : ''
        });
        if (!record) return;

        const inIcsIdx = activeManualEditId ? activeIcsSessions.findIndex(m => m.id === activeManualEditId) : -1;
        if (inIcsIdx >= 0) {
          activeIcsSessions[inIcsIdx] = record;
          await chrome.storage.local.set({ activeIcsSessions });
        } else {
          const existingIdx = activeManualEditId ? manualTimetableSessions.findIndex(m => m.id === activeManualEditId) : -1;
          if (existingIdx >= 0) {
            manualTimetableSessions[existingIdx] = record;
          } else {
            manualTimetableSessions.push(record);
          }
          await persistManualTimetableSessions();
        }

        closeManualSessionModal();
        timetableRenderTimetableMode();
      };

      if (btnManualSave) btnManualSave.addEventListener('click', saveManualSessionFromModal);

      if (btnManualDelete) {
        btnManualDelete.addEventListener('click', async () => {
          if (!activeManualEditId) return;
          const confirmTpl = getTimetableText('timetable', 'deleteConfirm', 'Are you sure you want to delete {course} from your timetable?');
          const confirmMsg = confirmTpl.replace('{course}', 'this manual class');
          if (!confirm(confirmMsg)) return;
          const inIcsIdx = activeManualEditId ? activeIcsSessions.findIndex(m => m.id === activeManualEditId) : -1;
          if (inIcsIdx >= 0) {
            activeIcsSessions = activeIcsSessions.filter(m => m.id !== activeManualEditId);
            await chrome.storage.local.set({ activeIcsSessions });
          } else {
            manualTimetableSessions = manualTimetableSessions.filter(m => m.id !== activeManualEditId);
            await persistManualTimetableSessions();
          }
          closeManualSessionModal();
          timetableRenderTimetableMode();
        });
      }

      addModal.addEventListener('keydown', async (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeManualSessionModal();
        } else if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
          e.preventDefault();
          await saveManualSessionFromModal();
        }
      });
    }

    if (typeof window !== 'undefined' && !window._hasTimetableResizeListener) {
      window._hasTimetableResizeListener = true;
      window.addEventListener('resize', () => {
        if (timetableIsOnePageMode) {
          timetableApplyOnePageScaling();
        }
      });
    }

    const btnCsv = document.getElementById('btn-export-timetable-csv');
    const btnPng = document.getElementById('btn-export-timetable-png');
    const btnPdf = document.getElementById('btn-export-timetable-pdf');

    if (btnCsv && !btnCsv._hasTimetableListener) {
      btnCsv._hasTimetableListener = true;
      btnCsv.addEventListener('click', () => timetableExportTimetableCSV());
    }
    if (btnPng && !btnPng._hasTimetableListener) {
      btnPng._hasTimetableListener = true;
      btnPng.addEventListener('click', () => timetableExportTimetablePNG());
    }
    if (btnPdf && !btnPdf._hasTimetableListener) {
      btnPdf._hasTimetableListener = true;
      btnPdf.addEventListener('click', () => timetableExportTimetablePDF());
    }

    setupTimetableExportMenu();
    setupTimetableDragScroll();
  }

  function setupTimetableExportMenu() {
    const trigger = document.getElementById('btn-tt-export');
    const menu = document.getElementById('tt-export-menu');
    if (!trigger || !menu || trigger._hasExportMenuListener) return;
    trigger._hasExportMenuListener = true;

    const setOpen = (open) => {
      menu.hidden = !open;
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(menu.hidden);
    });

    // Choosing an item closes the menu; the item's own listener runs the export
    menu.addEventListener('click', (e) => {
      if (e.target.closest('button')) setOpen(false);
    });

    document.addEventListener('click', (e) => {
      if (menu.hidden) return;
      if (e.target.closest('.tt-export-wrap')) return;
      setOpen(false);
    });

    // Capture phase so Escape closes only the menu instead of the whole extension popup
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || menu.hidden) return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      trigger.focus();
    }, true);
  }

  function setupTimetableDragScroll() {
    const frame = document.getElementById('timetable-scroll-frame');
    if (!frame || frame._hasDragScroll) return;
    frame._hasDragScroll = true;

    let isDown = false;
    let startX = 0;
    let scrollLeft = 0;
    let isDragging = false;

    frame.addEventListener('dragstart', (e) => e.preventDefault());

    frame.addEventListener('mousedown', (e) => {
      if (frame.classList.contains('is-one-page-frame')) return;
      if (e.target.closest('button, input, select, a, .tt-session-card')) return;
      if (e.button !== 0) return;
      isDown = true;
      isDragging = false;
      startX = e.pageX - frame.offsetLeft;
      scrollLeft = frame.scrollLeft;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const x = e.pageX - frame.offsetLeft;
      const walk = x - startX;
      if (!isDragging && Math.abs(walk) > 4) {
        isDragging = true;
        frame.style.cursor = 'grabbing';
      }
      if (isDragging) {
        e.preventDefault();
        frame.scrollLeft = scrollLeft - walk;
      }
    });

    window.addEventListener('mouseup', () => {
      if (isDown) {
        isDown = false;
        frame.style.cursor = '';
      }
    });

    // Horizontal wheel support when timetable has horizontal overflow and nothing to scroll vertically
    frame.addEventListener('wheel', (e) => {
      if (frame.classList.contains('is-one-page-frame')) return;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const hasHorizontalOverflow = frame.scrollWidth - frame.clientWidth > 2;
      const hasVerticalOverflow = frame.scrollHeight - frame.clientHeight > 2;
      if (hasHorizontalOverflow && !hasVerticalOverflow && e.deltaY !== 0) {
        e.preventDefault();
        frame.scrollLeft += e.deltaY * 1.8;
      }
    }, { passive: false });
  }
