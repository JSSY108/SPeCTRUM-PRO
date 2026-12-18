// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Edge case helper: if a deadline is set to exactly 00:00 (midnight), in student practice it belongs to 23:59 of the day before
  function popupNormalizeMidnightDeadline(d) {
    if (!d || isNaN(d.getTime())) return d;
    if (d.getHours() === 0 && d.getMinutes() === 0) {
      return new Date(d.getTime() - 60 * 1000); // 23:59:00 of day before
    }
    return d;
  }

  function extractAssignmentCmid(str) {
    if (!str) return '';
    const s = String(str).trim();
    const urlM = s.match(/[?&]id=(\d+)/) || s.match(/id=(\d+)/);
    if (urlM) return urlM[1];
    const trailingNum = s.match(/(?:_|^)(\d{5,})$/);
    if (trailingNum) return trailingNum[1];
    const any5 = s.match(/(\d{5,})/);
    if (any5) return any5[1];
    const endDigits = s.match(/(\d+)$/);
    return endDigits ? endDigits[1] : s;
  }

  function getUniqueHiddenAssignmentCount() {
    if (!Array.isArray(hiddenAssignmentIds) || hiddenAssignmentIds.length === 0) return 0;
    const uniqueKeys = new Set();
    hiddenAssignmentIds.forEach(id => {
      if (!id) return;
      const cmid = extractAssignmentCmid(id);
      uniqueKeys.add(cmid || String(id));
    });
    return uniqueKeys.size;
  }

  function isAssignmentHidden(assign) {
    if (!assign) return false;
    if (assign._hidden || assign.isDeleted) return true;
    if (isOtherOccAssignment(assign)) return true;
    if (!Array.isArray(hiddenAssignmentIds) || hiddenAssignmentIds.length === 0) return false;
    const id = String(assign.id || '');
    if (id && hiddenAssignmentIds.includes(id)) return true;
    const urlId = String(((assign.url || assign.viewUrl || '').match(/id=(\d+)/) || [])[1] || '');
    const cmid = urlId || extractAssignmentCmid(id);
    if (cmid) {
      if (hiddenAssignmentIds.includes(cmid)) return true;
      if (hiddenAssignmentIds.includes(`assign_${cmid}`)) return true;
      if (hiddenAssignmentIds.some(hid => String(hid).includes(cmid))) return true;
    }
    return false;
  }

  // An assignment, quiz or label test notice that belongs to another OCC (class occurrence).
  // Only a trusted OCC (user-set or detected, never a guessed fallback) hides anything; an unknown
  // OCC hides nothing, and verdicts are computed at render time so changing the OCC re-renders.
  function isOtherOccAssignment(assign) {
    try {
      if (!assign || typeof OccTrust === 'undefined' || typeof SectionOcc === 'undefined' || typeof OccMatcher === 'undefined') return false;
      const occ = OccTrust.occFor(assign.courseId);
      if (occ === null || occ === undefined) return false;
      if (assign.occSpill) return SectionOcc.verdict(String(assign.title || ''), '', occ) === OccMatcher.Verdict.OTHER;
      return SectionOcc.verdict(String(assign.title || ''), String(assign.occSection || ''), occ) === OccMatcher.Verdict.OTHER;
    } catch (e) {
      return false;
    }
  }

  // True when the item sits after another OCC's section and may not apply to this user.
  // Such items stay visible; the UI tags them instead of hiding them.
  function isMaybeOtherOccAssignment(assign) {
    try {
      if (!assign || !assign.occSpill || typeof OccTrust === 'undefined' || typeof SectionOcc === 'undefined' || typeof OccMatcher === 'undefined') return false;
      const occ = OccTrust.occFor(assign.courseId);
      if (occ === null || occ === undefined) return false;
      if (typeof OccTrust.isKept === 'function' && OccTrust.isKept(occMaybeKeepKey(assign))) return false;
      if (OccMatcher.mentions(String(assign.title || '')).size > 0 || OccMatcher.excluded(String(assign.title || '')).size > 0) return false;
      return SectionOcc.verdict(String(assign.title || ''), String(assign.occSection || ''), occ) === OccMatcher.Verdict.OTHER;
    } catch (e) {
      return false;
    }
  }

  // Where a "may not be your OCC" item sits: its own section path and the OCC section it follows.
  // occSection is "<own path> › <owner label>", the owner label always last.
  function maybeOtherOccPlace(assign) {
    const sep = (typeof SectionOcc !== 'undefined' && SectionOcc.SEP) ? SectionOcc.SEP : ' › ';
    const parts = String((assign && assign.occSection) || '').split(sep).map(s => s.trim()).filter(Boolean);
    if (parts.length === 0) return { section: '', owner: '' };
    return { section: parts.slice(0, -1).join(sep), owner: parts[parts.length - 1] };
  }

  // The storage key for an item the user kept ("It's for me"): its id, else its link, else course and title.
  function occMaybeKeepKey(assign) {
    if (!assign) return '';
    const id = (assign.id === null || assign.id === undefined) ? '' : String(assign.id).trim();
    if (id) return id;
    const link = String(assign.viewUrl || assign.url || '').trim();
    if (link) return link;
    return String(assign.courseId || '') + '|' + String(assign.title || '').trim();
  }

  function isOtherOccAnnouncement(ann) {
    try {
      if (!ann || typeof OccTrust === 'undefined' || typeof OccMatcher === 'undefined') return false;
      const occ = OccTrust.occFor(ann.courseId);
      if (occ === null || occ === undefined) return false;
      return OccMatcher.classify(String(ann.title || ''), '', occ) === OccMatcher.Verdict.OTHER;
    } catch (e) {
      return false;
    }
  }

  // Callers pass a possibly guessed OCC; the verdict is decided by OccTrust alone, so the second
  // parameter is ignored on purpose.
  function isAssignmentMatchingOcc(assign, _occ) {
    return !isOtherOccAssignment(assign);
  }

  function isAttendanceHidden(att) {
    if (!att) return false;
    if (att._hidden) return true;
    if (!Array.isArray(hiddenAttendanceIds) || hiddenAttendanceIds.length === 0) return false;
    const id = String(att.id || '');
    if (id && hiddenAttendanceIds.includes(id)) return true;
    const cmid = String(att.cmid || '');
    const urlId = String(((att.attUrl || '').match(/id=(\d+)/) || [])[1] || '');
    if (att.subType) {
      if (cmid && hiddenAttendanceIds.includes(`${cmid}_${att.subType}`)) return true;
      if (id && hiddenAttendanceIds.some(hid => hid === id || (hid.endsWith(`_${att.subType}`) && hid.includes(cmid)))) return true;
    } else {
      if (cmid && hiddenAttendanceIds.includes(cmid)) return true;
      if (urlId && hiddenAttendanceIds.includes(urlId)) return true;
    }
    return false;
  }

  // Attendance Type & Keyword Classification Helper
  function getAttendanceTypeInfo(attOrTitle, desc = '') {
    let subType = '';
    if (typeof attOrTitle === 'object' && attOrTitle !== null) {
      subType = attOrTitle.subType || '';
      if (!subType && attOrTitle.id) {
        if (String(attOrTitle.id).endsWith('_lec')) subType = 'lecture';
        else if (String(attOrTitle.id).endsWith('_tut')) subType = 'tutorial';
      }
    }
    if (subType === 'lecture') {
      return { type: 'lecture', label: 'Lecture', shortLabel: 'Lec', icon: MINI_ICONS.lecture, svgIcon: MINI_ICONS.lecture, badgeClass: 'att-type-lecture' };
    }
    if (subType === 'tutorial') {
      return { type: 'tutorial', label: 'Tutorial', shortLabel: 'Tut', icon: MINI_ICONS.tutorial, svgIcon: MINI_ICONS.tutorial, badgeClass: 'att-type-tutorial' };
    }
    if (subType === 'lab') {
      return { type: 'lab', label: 'Lab', shortLabel: 'Lab', icon: MINI_ICONS.lab, svgIcon: MINI_ICONS.lab, badgeClass: 'att-type-lab' };
    }
    if (subType === 'studio') {
      return { type: 'studio', label: 'Studio', shortLabel: 'Studio', icon: MINI_ICONS.tutorial, svgIcon: MINI_ICONS.tutorial, badgeClass: 'att-type-studio' };
    }
    if (subType === 'practical') {
      return { type: 'practical', label: 'Practical', shortLabel: 'Prac', icon: MINI_ICONS.lab, svgIcon: MINI_ICONS.lab, badgeClass: 'att-type-practical' };
    }

    let rawTitle = '';
    let rawDesc = '';
    if (typeof attOrTitle === 'object' && attOrTitle !== null) {
      rawTitle = attOrTitle.attTitle || attOrTitle.title || '';
      rawDesc = (attOrTitle.activeSession && attOrTitle.activeSession.desc) ||
                (attOrTitle.nextSession && attOrTitle.nextSession.desc) ||
                (attOrTitle.desc) || '';
    } else {
      rawTitle = String(attOrTitle || '');
      rawDesc = String(desc || '');
    }

    const combined = (rawTitle + ' ' + rawDesc + ' ' + (desc || '')).toLowerCase();

    if (/lecture|kuliah/i.test(combined)) {
      return { type: 'lecture', label: 'Lecture', shortLabel: 'Lec', icon: MINI_ICONS.lecture, svgIcon: MINI_ICONS.lecture, badgeClass: 'att-type-lecture' };
    }
    if (/tutorial|tut/i.test(combined)) {
      return { type: 'tutorial', label: 'Tutorial', shortLabel: 'Tut', icon: MINI_ICONS.tutorial, svgIcon: MINI_ICONS.tutorial, badgeClass: 'att-type-tutorial' };
    }
    if (/lab|makmal|laboratory/i.test(combined)) {
      return { type: 'lab', label: 'Lab', shortLabel: 'Lab', icon: MINI_ICONS.lab, svgIcon: MINI_ICONS.lab, badgeClass: 'att-type-lab' };
    }
    if (/studio/i.test(combined)) {
      return { type: 'studio', label: 'Studio', shortLabel: 'Studio', icon: MINI_ICONS.tutorial, svgIcon: MINI_ICONS.tutorial, badgeClass: 'att-type-studio' };
    }
    if (/practical|amali/i.test(combined)) {
      return { type: 'practical', label: 'Practical', shortLabel: 'Prac', icon: MINI_ICONS.lab, svgIcon: MINI_ICONS.lab, badgeClass: 'att-type-practical' };
    }
    return { type: 'general', label: 'Class', shortLabel: 'Class', icon: MINI_ICONS.class, svgIcon: MINI_ICONS.class, badgeClass: 'att-type-general' };
  }

  function cleanSessionDesc(desc = '', typeLabel = '') {
    if (!desc) return 'Regular Class Session';
    let clean = String(desc)
      .replace(/^Attendance\s+(for\s+)?/i, '')
      .replace(/\s*\(OCC[^)]*\)/gi, '')
      .replace(/General Attendance Attendance/i, 'General Class Attendance')
      .replace(/General Attendance/i, 'General Class')
      .trim();
    if (!clean || clean.toLowerCase() === (typeLabel || '').toLowerCase()) {
      return `${typeLabel || 'Regular Class'} Session`;
    }
    return clean;
  }

  // Extract ONLY time (e.g. "2PM - 4PM", "14:00 - 16:00", "2:00PM - 4:00PM") and remove redundant Day, Date, Month, Year
  function popupExtractOnlyTime(s) {
    if (!s) return '';
    const str = String(s).trim();

    // 1. Time range with AM/PM (e.g. "2PM - 4PM", "2:00PM - 4:00PM", "8.00AM - 10.00AM")
    const rangeMatch = str.match(/\b(\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM)?\s*(?:[-–—~]|to)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM))\b/i);
    if (rangeMatch) return rangeMatch[1].trim();

    // 2. 24-hour time range (e.g. "14:00 - 16:00", "08:30 - 10:30")
    const range24 = str.match(/\b(\d{1,2}:\d{2}\s*(?:[-–—~]|to)\s*\d{1,2}:\d{2})\b/);
    if (range24) return range24[1].trim();

    // 3. Single time with AM/PM (e.g. "2PM", "2:00 PM", "8.30AM")
    const singleMatch = str.match(/\b(\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM))\b/i);
    if (singleMatch) return singleMatch[1].trim();

    // 4. Single 24-hr time (e.g. "14:00")
    const single24 = str.match(/\b(\d{1,2}:\d{2})\b/);
    if (single24) return single24[1].trim();

    // 5. Fallback: strip leading day of week, day number, month, year
    const stripped = str.replace(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s*/i, '')
                        .replace(/^\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}\s*/i, '')
                        .replace(/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s*/, '')
                        .replace(/^[@,\-–—\s]+/, '')
                        .trim();
    return stripped || str;
  }

  // Remove unbold course code that is redundant to the bolded course code
  function popupCleanSingleCourseCode(code) {
    if (!code || typeof code !== 'string') return '';
    const trimmed = code.trim();
    const match = trimmed.match(/\b[A-Z]{2,4}\d{4}\b/i);
    if (match) return match[0].toUpperCase();
    const firstPart = trimmed.split(/[\/\\\u2013\u2014\-]/)[0].trim();
    return firstPart || trimmed;
  }
  function popupCleanDisplayCourseName(courseName, courseCode) {
    if (!courseName) return '';
    let name = String(courseName).replace(/[\r\n\t]+/g, ' ').trim();
    if (courseCode) {
      const codeTrimmed = String(courseCode).trim();
      if (codeTrimmed) {
        const escapedCode = codeTrimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const codeRegex = new RegExp('^\\s*(?:\\[?\\s*' + escapedCode + '\\s*\\]?|[\\(\\[]?\\s*' + escapedCode + '\\s*[\\)\\]]?)\\s*[-:·/|—–_~]*\\s*', 'i');
        name = name.replace(codeRegex, '').trim();
        const parts = codeTrimmed.split(/[\/\\\u2013\u2014\-]/).map(p => p.trim()).filter(Boolean);
        for (const p of parts) {
          const escP = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const partRegex = new RegExp('^\\s*(?:\\[?\\s*' + escP + '\\s*\\]?|[\\(\\[]?\\s*' + escP + '\\s*[\\)\\]]?)\\s*[-:·/|—–_~]*\\s*', 'i');
          name = name.replace(partRegex, '').trim();
        }
      }
    }

    let prev;
    do {
      prev = name;
      name = name.replace(/^\s*(?:\[\s*|\(\s*)?[-:·/|—–_~\s]*(?:[A-Z]{2,4}\d{4}[A-Z]?)(?:\s*[-:·/|—–_~\s]+(?:[A-Z]{2,4}\d{4}[A-Z]?))*(?:\s*\]|\s*\))?\s*[-:·/|—–_~\s]*/i, '').trim();
      name = name.replace(/^[-:·/|—–_~\s]+/, '').trim();
    } while (name !== prev && name.length > 0);

    return name || courseName;
  }

  function isAttendanceAlive(att) {
    if (!att) return false;
    if (att._hidden) return false;
    if (att.activeSession != null) return true;
    if (att.nextSession != null) return true;
    if (Array.isArray(att.sessions) && att.sessions.some(s => s.isFuture || s.isToday)) return true;
    return false;
  }

  // Determine if an attendance item is a duplicate and should show delete/hide buttons
  // Rules:
  // 1. Same course items are compared.
  // 2. 'general' (Class) is a fallback that counts as a duplicate of Lecture or Tutorial (or another Class) in the same course.
  // 3. If there is only 1 Lecture and 1 Tutorial (and 0 Classes) in the course, neither has duplicates (no delete button).
  // 4. If a Class exists alongside other attendance items in the course, Class duplicates with them and gets the delete button.
  // 5. Lecture or Tutorial has duplicates if there are >= 2 of the same type OR if a Class exists in that course.
  function canHideAttendanceItem(att, courseItems) {
    if (!att || !Array.isArray(courseItems) || courseItems.length <= 1) return false;
    const tInfo = getAttendanceTypeInfo(att, (att.activeSession && att.activeSession.desc) || (att.nextSession && att.nextSession.desc) || '');
    const t = tInfo.type || 'general';

    // If it's a generic 'general' / Class fallback:
    // It duplicates with any Lecture, Tutorial, or other Class in the same course.
    if (t === 'general') {
      return courseItems.length > 1;
    }

    // For specific types (lecture, tutorial, lab, etc.):
    // Count items of the exact same type, plus any 'general' (Class) fallback items in this course
    let sameTypeCount = 0;
    let classFallbackCount = 0;

    courseItems.forEach(it => {
      const itInfo = getAttendanceTypeInfo(it, (it.activeSession && it.activeSession.desc) || (it.nextSession && it.nextSession.desc) || '');
      const itType = itInfo.type || 'general';
      if (itType === t) {
        sameTypeCount++;
      } else if (itType === 'general') {
        classFallbackCount++;
      }
    });

    // Duplicates exist if:
    // - There are 2 or more of the same type (e.g. 2 Lectures)
    // - OR there is a Class fallback in this course (which duplicates with this Lecture/Tutorial)
    return (sameTypeCount > 1) || (classFallbackCount > 0);
  }

  // Duplicate Attendance Removal & Management Helpers (Permanently saved in preferences)
  async function removeAttendanceDuplicate(attId) {
    if (!attId) return;

    try {
      logDiag('Attendance:Remove', `Processing duplicate removal for ID: [${attId}]`);

      // Find in attendancesData with robust matching
      const att = attendancesData.find(a => 
        String(a.id) === String(attId) || 
        String(a.cmid) === String(attId) || 
        (a.id && String(attId).startsWith(String(a.id) + '_')) ||
        (a.id && String(a.id).startsWith(String(attId) + '_')) ||
        (a.cmid && String(attId).includes(`_${a.cmid}_`)) ||
        (a.attUrl && a.attUrl.includes(`id=${attId}`))
      );

      const fullId = att ? (att.id || String(attId)) : String(attId);
      const cmid = att ? (att.cmid || ((att.attUrl || '').match(/id=(\d+)/) || [])[1] || '') : '';
      const urlId = ((att?.attUrl || '').match(/id=(\d+)/) || [])[1] || '';

      if (!hiddenAttendanceIds.includes(fullId)) hiddenAttendanceIds.push(fullId);
      if (String(attId) !== String(fullId) && !hiddenAttendanceIds.includes(String(attId))) {
        hiddenAttendanceIds.push(String(attId));
      }

      // If not a split subType item, also hide by generic cmid and urlId
      if (!att?.subType && !attId.endsWith('_lec') && !attId.endsWith('_tut')) {
        if (cmid && !hiddenAttendanceIds.includes(cmid)) hiddenAttendanceIds.push(cmid);
        if (urlId && !hiddenAttendanceIds.includes(urlId)) hiddenAttendanceIds.push(urlId);
      }

      // Mark the item in-memory as hidden
      if (att) {
        att._hidden = true;
      }
      attendancesData.forEach(a => {
        if (String(a.id) === String(attId) || String(a.id) === String(fullId)) {
          a._hidden = true;
        }
      });

      const courseCode = att ? (att.courseCode || att.courseName || 'Course') : 'Course';
      const typeInfo = att ? getAttendanceTypeInfo(att, (att.activeSession && att.activeSession.desc) || (att.nextSession && att.nextSession.desc) || '') : { icon: '📅', label: 'Attendance' };
      const cleanDesc = att ? cleanSessionDesc((att.activeSession && att.activeSession.desc) || (att.nextSession && att.nextSession.desc) || att.attTitle || 'Attendance', typeInfo.label) : 'Duplicate Attendance Session';

      hiddenAttendanceDetails[fullId] = {
        id: fullId,
        cmid: cmid,
        courseCode: courseCode,
        title: `${typeInfo.icon} ${typeInfo.label} · ${cleanDesc}`,
        dateHidden: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      };

      await chrome.storage.local.set({
        hiddenAttendanceIds: hiddenAttendanceIds,
        hiddenAttendanceDetails: hiddenAttendanceDetails
      });

      popupDebounceSaveCache();

      logDiag('Attendance:Remove', `✔ Removed duplicate attendance [${fullId}] (${courseCode}). Total hidden: ${hiddenAttendanceIds.length}`);

      popupRenderAttendanceList();
      renderTimelineVisualizer();
      if (currentActivitiesMode === 'calendar') {
        renderCalendarView(calCurrentYear, calCurrentMonth);
      }
      if (document.getElementById('fulllist-wrapper')?.style.display !== 'none' && typeof renderFullListMode === 'function') {
        renderFullListMode();
      }
      if (typeof activeDateFilter !== 'undefined' && activeDateFilter && typeof applyMiniCalDateFilter === 'function') {
        applyMiniCalDateFilter(activeDateFilter, activeDateFilterObj);
      }
      if (typeof syncPopupActivityStreams === 'function') {
        syncPopupActivityStreams();
      }
      popupRenderHiddenAttendanceSettings();
      updateKpiCards();

      const successMsg = (currentLang === 'zh')
        ? '✔ 已删除重复出席（可在偏好设置中恢复）'
        : (currentLang === 'bm'
          ? '✔ Kehadiran pendua dipadam (boleh pulih di Tetapan)'
          : '✔ Duplicate attendance removed (can restore in Preferences)');
      if (typeof showOccNotification === 'function') showOccNotification('success', successMsg);
    } catch (err) {
      logDiag('Attendance:RemoveErr', `Error removing duplicate attendance [${attId}]: ${err?.message || err}`);
      console.error('[SPeCTRUM Pro] Error removing duplicate attendance:', err);
    }
  }

  async function restoreAttendanceActivity(attId) {
    if (!attId) return;
    hiddenAttendanceIds = hiddenAttendanceIds.filter(id => id !== attId && id !== String(attId));
    delete hiddenAttendanceDetails[attId];
    Object.keys(hiddenAttendanceDetails).forEach(k => {
      if (hiddenAttendanceDetails[k].id === attId || hiddenAttendanceDetails[k].cmid === attId) {
        delete hiddenAttendanceDetails[k];
      }
    });

    await chrome.storage.local.set({
      hiddenAttendanceIds: hiddenAttendanceIds,
      hiddenAttendanceDetails: hiddenAttendanceDetails,
      spineFocalRatio: spineFocalRatio,
      customSem1StartDate: (document.getElementById('pref-sem-start-input')?.value || '').trim()
    });
    customSem1StartDate = (document.getElementById('pref-sem-start-input')?.value || '').trim();
    updateDateHeroHeader(activeDateFilterObj || new Date());
    if (typeof renderCalendarView === 'function') {
      renderCalendarView(miniCalYear, miniCalMonth);
    }
    if (typeof updateFullTabHeader === 'function') updateFullTabHeader();

    logDiag('Attendance:Restore', `Restored attendance [${attId}]. Remaining hidden: ${hiddenAttendanceIds.length}`);

    attendancesData.forEach(a => {
      if (String(a.id) === String(attId) || (a.cmid && String(a.cmid) === String(attId))) {
        a._hidden = false;
      }
    });

    popupRenderAttendanceList();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    if (document.getElementById('fulllist-wrapper')?.style.display !== 'none' && typeof renderFullListMode === 'function') {
      renderFullListMode();
    }
    if (typeof activeDateFilter !== 'undefined' && activeDateFilter && typeof applyMiniCalDateFilter === 'function') {
      applyMiniCalDateFilter(activeDateFilter, activeDateFilterObj);
    }
    if (typeof syncPopupActivityStreams === 'function') {
      syncPopupActivityStreams();
    }
    popupRenderHiddenAttendanceSettings();
    updateKpiCards();
  }

  async function restoreAllAttendanceActivities() {
    hiddenAttendanceIds = [];
    hiddenAttendanceDetails = {};

    await chrome.storage.local.set({
      hiddenAttendanceIds: [],
      hiddenAttendanceDetails: {}
    });

    attendancesData.forEach(a => {
      a._hidden = false;
    });

    logDiag('Attendance:RestoreAll', 'Restored all hidden attendance duplicates.');

    popupRenderAttendanceList();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    if (document.getElementById('fulllist-wrapper')?.style.display !== 'none' && typeof renderFullListMode === 'function') {
      renderFullListMode();
    }
    if (typeof activeDateFilter !== 'undefined' && activeDateFilter && typeof applyMiniCalDateFilter === 'function') {
      applyMiniCalDateFilter(activeDateFilter, activeDateFilterObj);
    }
    if (typeof syncPopupActivityStreams === 'function') {
      syncPopupActivityStreams();
    }
    popupRenderHiddenAttendanceSettings();
    updateKpiCards();
  }

  function popupRenderHiddenAttendanceSettings() {
    const container = document.getElementById('hidden-att-list');
    const countEl = document.getElementById('pref-hidden-count');
    const btnRestoreAll = document.getElementById('btn-restore-all-att');
    if (!container) return;

    const detailKeys = Object.keys(hiddenAttendanceDetails);
    const items = [];
    hiddenAttendanceIds.forEach(id => {
      if (detailKeys.includes(id)) {
        if (!items.some(it => it.id === id)) {
          items.push(hiddenAttendanceDetails[id]);
        }
      } else if (!items.some(it => it.id === id || it.cmid === id)) {
        items.push({
          id: id,
          courseCode: 'Attendance',
          title: `ID: ${id}`,
          dateHidden: 'Saved'
        });
      }
    });

    if (countEl) {
      countEl.textContent = `${items.length} Hidden Activit${items.length === 1 ? 'y' : 'ies'}`;
    }

    if (btnRestoreAll) {
      btnRestoreAll.style.opacity = items.length === 0 ? '0.4' : '1';
      btnRestoreAll.style.pointerEvents = items.length === 0 ? 'none' : 'auto';
      btnRestoreAll.onclick = async () => {
        await restoreAllAttendanceActivities();
      };
    }

    if (items.length === 0) {
      container.innerHTML = `
        <div class="pref-hidden-empty">
          <span>✔ No duplicate attendances currently hidden.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = items.map(item => {
      let cleanTitle = (item.title || 'REGULAR').replace(/[\u{1F300}-\u{1F9FF}]/gu, '').replace(/^\s*·\s*/, '').trim();
      if (!cleanTitle) cleanTitle = 'REGULAR';
      const heading = item.courseCode ? `${popupEscapeHtml(item.courseCode)} · ${popupEscapeHtml(cleanTitle)}` : popupEscapeHtml(cleanTitle);
      const dateText = item.dateHidden || 'Recently';

      return `
        <div class="pref-hidden-card">
          <div class="pref-hidden-details">
            <div class="pref-hidden-title-mono">${heading}</div>
            <div class="pref-hidden-time-mono">Hidden: ${popupEscapeHtml(dateText)}</div>
          </div>
          <button type="button" class="pref-wireframe-btn btn-restore-single-att" data-att-id="${popupEscapeHtml(item.id)}">Restore</button>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.btn-restore-single-att').forEach(btn => {
      btn.addEventListener('click', async () => {
        const attId = btn.dataset.attId;
        if (attId) await restoreAttendanceActivity(attId);
      });
    });
  }

  async function popupDeleteAssignmentActivity(assignId, opts) {
    if (!assignId) return;

    // Find the assignment in assignmentsData
    const assign = assignmentsData.find(a => 
      String(a.id) === String(assignId) || 
      (a.url && a.url.includes(`id=${assignId}`)) ||
      (assignId && String(a.id).includes(String(assignId)))
    );
    const fullId = assign ? (assign.id || String(assignId)) : String(assignId);
    const courseCode = assign ? (assign.courseCode || assign.courseName || 'Course') : 'Course';
    const title = assign ? (assign.title || assign.name || 'Assignment') : 'Assignment';

    const confirmTpl = (currentLang === 'zh')
      ? '是否隐藏/删除此作业？\n\n[{course}] {title}\n\n该作业将不再计入待办提醒，您可以在“偏好设置”中随时恢复。'
      : (currentLang === 'bm'
        ? 'Padam / sembunyikan tugasan ini?\n\n[{course}] {title}\n\nTugasan ini tidak akan dikira dalam peringatan penyerahan. Anda boleh memulihkannya pada bila-bila masa di Tetapan.'
        : 'Hide / delete this assignment?\n\n[{course}] {title}\n\nIt will no longer count towards pending submissions. You can restore it anytime in Preferences.');
    const confirmMsg = confirmTpl.replace('{course}', courseCode).replace('{title}', title);
    if (!(opts && opts.skipConfirm) && !confirm(confirmMsg)) return false;

    const cmid = extractAssignmentCmid(assign?.url) || extractAssignmentCmid(assign?.viewUrl) || extractAssignmentCmid(assignId) || '';
    const canonicalKey = cmid ? `assign_${cmid}` : (fullId || String(assignId));

    // Build all alias IDs for this single assignment
    const aliasSet = new Set([canonicalKey, fullId, String(assignId), cmid, `assign_${cmid}`].filter(Boolean));

    // Remove any existing aliases from hiddenAssignmentIds so we only ever have ONE entry per assignment
    hiddenAssignmentIds = (hiddenAssignmentIds || []).filter(id => !aliasSet.has(String(id)));
    hiddenAssignmentIds.push(canonicalKey);

    // Clean up any old keys in hiddenAssignmentDetails
    aliasSet.forEach(k => {
      delete hiddenAssignmentDetails[k];
    });

    const dueDateText = (assign && assign.dueDateStr) 
      ? assign.dueDateStr 
      : (assign && assign.dueDate ? (assign.dueDate instanceof Date ? assign.dueDate.toLocaleDateString() : String(assign.dueDate)) : 'No deadline');

    hiddenAssignmentDetails[canonicalKey] = {
      id: canonicalKey,
      numericId: cmid,
      aliasIds: Array.from(aliasSet),
      courseCode: courseCode,
      courseName: assign?.courseName || '',
      title: title,
      dueDateStr: dueDateText,
      dateHidden: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    };

    if (assign) {
      assign._hidden = true;
      assign.isDeleted = true;
    }
    assignmentsData.forEach(a => {
      const aId = String(a.id || '');
      const aNum = extractAssignmentCmid(a.url) || extractAssignmentCmid(a.viewUrl) || extractAssignmentCmid(aId);
      if (aliasSet.has(aId) || (aNum && aliasSet.has(aNum))) {
        a._hidden = true;
        a.isDeleted = true;
      }
    });

    await chrome.storage.local.set({
      hiddenAssignmentIds: hiddenAssignmentIds,
      hiddenAssignmentDetails: hiddenAssignmentDetails
    });

    logDiag('Assignments:Delete', `✔ Deleted assignment [${canonicalKey}] (${courseCode} · ${title}). Total hidden: ${hiddenAssignmentIds.length}`);

    popupRenderAssignmentsList();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    if (document.getElementById('fulllist-wrapper')?.style.display !== 'none') {
      renderFullListMode();
    }
    if (typeof syncPopupActivityStreams === 'function') {
      syncPopupActivityStreams();
    }
    popupRenderHiddenAssignmentSettings();
    updateKpiCards();

    const successMsg = (currentLang === 'zh')
      ? '✔ 已删除作业（可在偏好设置中恢复）'
      : (currentLang === 'bm'
        ? '✔ Tugasan dipadam (boleh pulih di Tetapan)'
        : '✔ Assignment deleted (can restore in Preferences)');
    if (!(opts && opts.skipConfirm) && typeof showOccNotification === 'function') showOccNotification('success', successMsg);

    return true;
  }

  async function popupRestoreAssignmentActivity(assignId, optionalAllIds) {
    if (!assignId) return;

    const idsToRemove = new Set();
    idsToRemove.add(String(assignId));

    if (Array.isArray(optionalAllIds)) {
      optionalAllIds.forEach(id => { if (id) idsToRemove.add(String(id)); });
    }

    const num = extractAssignmentCmid(assignId);
    if (num) {
      idsToRemove.add(num);
      idsToRemove.add(`assign_${num}`);
      (hiddenAssignmentIds || []).forEach(hid => {
        if (String(hid).includes(num)) idsToRemove.add(String(hid));
      });
    }

    Object.keys(hiddenAssignmentDetails || {}).forEach(k => {
      const d = hiddenAssignmentDetails[k];
      if (idsToRemove.has(k) || idsToRemove.has(String(d?.id)) || (d?.numericId && idsToRemove.has(String(d.numericId)))) {
        idsToRemove.add(k);
        if (d?.id) idsToRemove.add(String(d.id));
        if (d?.numericId) idsToRemove.add(String(d.numericId));
        if (Array.isArray(d?.aliasIds)) {
          d.aliasIds.forEach(a => idsToRemove.add(String(a)));
        }
      }
    });

    hiddenAssignmentIds = (hiddenAssignmentIds || []).filter(id => !idsToRemove.has(String(id)));

    idsToRemove.forEach(k => {
      delete hiddenAssignmentDetails[k];
    });

    assignmentsData.forEach(a => {
      const aId = String(a.id || '');
      const aNum = extractAssignmentCmid(a.url) || extractAssignmentCmid(a.viewUrl) || extractAssignmentCmid(aId);
      if (idsToRemove.has(aId) || (aNum && idsToRemove.has(aNum))) {
        a._hidden = false;
        a.isDeleted = false;
      }
    });

    await chrome.storage.local.set({
      hiddenAssignmentIds: hiddenAssignmentIds,
      hiddenAssignmentDetails: hiddenAssignmentDetails
    });

    logDiag('Assignments:Restore', `Restored assignment [${assignId}]. Remaining hidden: ${hiddenAssignmentIds.length}`);

    popupRenderAssignmentsList();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    if (document.getElementById('fulllist-wrapper')?.style.display !== 'none') {
      renderFullListMode();
    }
    if (typeof syncPopupActivityStreams === 'function') {
      syncPopupActivityStreams();
    }
    popupRenderHiddenAssignmentSettings();
    updateKpiCards();
  }

  async function popupRestoreAllAssignmentActivities() {
    hiddenAssignmentIds = [];
    hiddenAssignmentDetails = {};
    assignmentsData.forEach(a => {
      a._hidden = false;
      a.isDeleted = false;
    });

    await chrome.storage.local.set({
      hiddenAssignmentIds: [],
      hiddenAssignmentDetails: {}
    });

    logDiag('Assignments:RestoreAll', 'Restored all hidden assignments.');

    popupRenderAssignmentsList();
    renderTimelineVisualizer();
    if (currentActivitiesMode === 'calendar') {
      renderCalendarView(calCurrentYear, calCurrentMonth);
    }
    if (document.getElementById('fulllist-wrapper')?.style.display !== 'none') {
      renderFullListMode();
    }
    if (typeof syncPopupActivityStreams === 'function') {
      syncPopupActivityStreams();
    }
    popupRenderHiddenAssignmentSettings();
    updateKpiCards();
  }

  function popupRenderHiddenAssignmentSettings() {
    const container = document.getElementById('hidden-assign-list');
    const countEl = document.getElementById('pref-hidden-assign-count');
    const btnRestoreAll = document.getElementById('btn-restore-all-assign');
    if (!container) return;

    // Deduplicate and group hidden items by canonical assignment key (cmid or id)
    const grouped = new Map();
    const detailKeys = Object.keys(hiddenAssignmentDetails || {});

    (hiddenAssignmentIds || []).forEach(rawId => {
      if (!rawId) return;
      const sId = String(rawId).trim();
      let detail = hiddenAssignmentDetails[sId];
      if (!detail) {
        const foundKey = detailKeys.find(k => {
          const d = hiddenAssignmentDetails[k];
          return k === sId || d?.id === sId || (Array.isArray(d?.aliasIds) && d.aliasIds.includes(sId));
        });
        if (foundKey) detail = hiddenAssignmentDetails[foundKey];
      }

      const matchingAssign = assignmentsData.find(a => {
        if (String(a.id) === sId) return true;
        const uId = extractAssignmentCmid(a.url) || extractAssignmentCmid(a.viewUrl);
        if (uId && (uId === sId || sId.includes(uId))) return true;
        return false;
      });

      const assignNum = matchingAssign ? (extractAssignmentCmid(matchingAssign.url) || extractAssignmentCmid(matchingAssign.viewUrl) || extractAssignmentCmid(matchingAssign.id)) : '';
      const groupKey = assignNum || extractAssignmentCmid(sId) || detail?.numericId || sId;

      const courseCode = detail?.courseCode || matchingAssign?.courseCode || '';
      const title = detail?.title || matchingAssign?.title || '';
      const dueDateStr = detail?.dueDateStr || matchingAssign?.dueDateStr || '';
      const dateHidden = detail?.dateHidden || 'Recently';

      if (!grouped.has(groupKey)) {
        grouped.set(groupKey, {
          groupKey: groupKey,
          targetId: detail?.id || matchingAssign?.id || sId,
          allAssociatedIds: new Set([sId, groupKey, detail?.id, matchingAssign?.id, `assign_${groupKey}`].filter(Boolean)),
          courseCode: courseCode,
          title: title,
          dueDateStr: dueDateStr,
          dateHidden: dateHidden,
          hasRichDetails: Boolean(detail && detail.courseCode && detail.courseCode !== 'Assignment')
        });
      } else {
        const existing = grouped.get(groupKey);
        existing.allAssociatedIds.add(sId);
        if (detail?.id) existing.allAssociatedIds.add(detail.id);
        if (matchingAssign?.id) existing.allAssociatedIds.add(matchingAssign.id);

        if (!existing.hasRichDetails && (detail || (matchingAssign && courseCode !== 'Assignment'))) {
          if (courseCode && courseCode !== 'Assignment') existing.courseCode = courseCode;
          if (title && !title.startsWith('ID:')) existing.title = title;
          if (dueDateStr) existing.dueDateStr = dueDateStr;
          if (detail?.dateHidden && detail.dateHidden !== 'Saved') existing.dateHidden = detail.dateHidden;
          existing.hasRichDetails = true;
          existing.targetId = detail?.id || matchingAssign?.id || existing.targetId;
        }
      }
    });

    const items = Array.from(grouped.values()).map(item => {
      const displayCourse = (item.courseCode && item.courseCode !== 'Assignment') ? item.courseCode : '';
      const displayTitle = item.title || (item.groupKey ? `ID: ${item.groupKey}` : 'Assignment');
      return {
        id: item.targetId || item.groupKey,
        allIds: Array.from(item.allAssociatedIds),
        courseCode: displayCourse,
        title: displayTitle,
        dueDateStr: item.dueDateStr,
        dateHidden: item.dateHidden || 'Recently'
      };
    });

    if (countEl) {
      countEl.textContent = `${items.length} Excluded Assignment${items.length === 1 ? '' : 's'}`;
    }

    if (btnRestoreAll) {
      btnRestoreAll.style.opacity = items.length === 0 ? '0.4' : '1';
      btnRestoreAll.style.pointerEvents = items.length === 0 ? 'none' : 'auto';
      btnRestoreAll.onclick = async () => {
        const confirmMsg = (currentLang === 'zh')
          ? '是否恢复所有已排除/隐藏的作业？'
          : 'Restore all excluded / hidden assignments back to your tasks feed?';
        if (confirm(confirmMsg)) {
          await popupRestoreAllAssignmentActivities();
        }
      };
    }

    if (items.length === 0) {
      container.innerHTML = `
        <div class="pref-hidden-empty">
          <span>✔ No assignments excluded. All course assignments are active in your feed.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = items.map(item => {
      const heading = item.courseCode ? `${popupEscapeHtml(item.courseCode)} · ${popupEscapeHtml(item.title || 'Assignment')}` : popupEscapeHtml(item.title || 'Assignment');
      const dateText = item.dateHidden || 'Recently';
      const dueInfo = item.dueDateStr ? ` · Due: ${popupEscapeHtml(item.dueDateStr)}` : '';

      return `
        <div class="pref-hidden-card">
          <div class="pref-hidden-details">
            <div class="pref-hidden-title-mono">${heading}</div>
            <div class="pref-hidden-time-mono">Excluded: ${popupEscapeHtml(dateText)}${dueInfo}</div>
          </div>
          <button type="button" class="pref-wireframe-btn btn-restore-single-assign" data-assign-id="${popupEscapeHtml(item.id)}" data-all-ids="${popupEscapeHtml(item.allIds.join(','))}">
            ↺ Restore
          </button>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.btn-restore-single-assign').forEach(btn => {
      btn.addEventListener('click', async () => {
        const assignId = btn.dataset.assignId;
        const allIdsStr = btn.dataset.allIds || '';
        const allIds = allIdsStr ? allIdsStr.split(',').filter(Boolean) : [assignId];
        if (assignId) await popupRestoreAssignmentActivity(assignId, allIds);
      });
    });
  }
