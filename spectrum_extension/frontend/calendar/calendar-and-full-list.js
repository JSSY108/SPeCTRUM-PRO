// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Dedicated Timeline & Day Agenda Attendance Card Renderer
  function renderTimelineAttendanceCardHtml(ev, fallbackDateKey) {
    const att = ev.obj || {};
    const dKey = ev.dateKey || fallbackDateKey || ev.sessObj?.dateKey;
    const vm = popupComputeAttendanceCardViewModel(att, {
      session: ev.sessObj,
      timeStr: ev.timeStr || ev.sessObj?.time || ev.sessObj?.dateStr,
      isLive: ev.status === 'active',
      isVerified: ev.status === 'present' || ev.status === 'submitted',
      dateKey: dKey,
      date: ev.date || ev.sessObj?.date,
      cid: ev.courseId || att.courseId
    });
    return popupRenderUnifiedAttendanceCardHtml(vm);
  }

  function renderAttendanceCardHtml(att, sessionOrData = {}) {
    let sessionData = {};
    if (typeof sessionOrData === 'object' && sessionOrData !== null) {
      if (sessionOrData.dateKey || sessionOrData.session || sessionOrData.timeStr || sessionOrData.isLive !== undefined) {
        sessionData = sessionOrData;
      }
    }
    const vm = popupComputeAttendanceCardViewModel(att, sessionData);
    return popupRenderUnifiedAttendanceCardHtml(vm);
  }

  // Robust Attendance Item Lookup helper for buttons
  function findAttendanceForButton(btn) {
    if (!btn) return null;
    const attId = btn.dataset.attId;
    const cardId = btn.dataset.cardId;
    const cid = btn.dataset.courseId;
    const subType = btn.dataset.subType;
    const takeUrl = btn.dataset.takeUrl;

    // 1. Direct match on attId
    let att = attendancesData.find(a => attId && String(a.id) === String(attId));

    // 2. Match on cardId or cleaned ID (strip date suffix like _2026-10-26)
    if (!att && (attId || cardId)) {
      const raw = attId || cardId;
      const cleanId = raw.replace(/_\d{4}-\d{2}-\d{2}$/, '');
      att = attendancesData.find(a => String(a.id) === cleanId || String(a.id).startsWith(cleanId));
    }

    // 3. Search by courseId: prioritize activeSession and matching subType!
    if (!att && cid) {
      att = attendancesData.find(a => String(a.courseId) === String(cid) && a.activeSession != null && (!subType || a.subType === subType))
         || attendancesData.find(a => String(a.courseId) === String(cid) && a.activeSession != null)
         || attendancesData.find(a => String(a.courseId) === String(cid) && (!subType || a.subType === subType))
         || attendancesData.find(a => String(a.courseId) === String(cid));
    }

    // 4. If found att exists but its activeSession is null, check if another attendance entry for the same course has activeSession
    if (att && !att.activeSession && cid) {
      const activeEntry = attendancesData.find(a => String(a.courseId) === String(cid) && a.activeSession != null);
      if (activeEntry) att = activeEntry;
    }

    // 5. Fallback if still not found or missing activeSession, but button dataset has takeUrl
    if ((!att || !att.activeSession) && takeUrl) {
      att = {
        id: attId || cardId || `att_${cid || 'item'}`,
        courseId: cid || '',
        courseCode: btn.dataset.courseCode || '',
        courseName: btn.dataset.courseName || '',
        subType: subType || '',
        attUrl: takeUrl,
        activeSession: {
          takeUrl,
          sesskey: btn.dataset.sesskey || '',
          presentStatusId: btn.dataset.statusId || '',
          desc: 'Class Session',
          time: 'Active now'
        }
      };
    }

    return att;
  }

  // Handle Attend Button Click (Routes to handleDirectAttendanceTake for unified live probe & submission)
  async function handleAttendanceSubmit(btn) {
    if (!btn || btn.disabled) return;
    await handleDirectAttendanceTake(btn);
  }

  // Handle Attendance PIN Button Click
  function handleAttendancePin(btn) {
    if (!btn) return;
    const att = findAttendanceForButton(btn);
    if (att && att.activeSession) {
      openPinModal(att);
    } else {
      const directUrl = btn.dataset.takeUrl || (att && att.attUrl);
      if (directUrl && directUrl !== '#') {
        chrome.tabs.create({ url: directUrl });
      }
    }
  }

  function attachAttendanceActions(container = document) {
    const root = container || document;

    // Delegated click handlers on document to guarantee dynamic cards NEVER drop listeners
    if (!document._hasAttGlobalDelegation) {
      document._hasAttGlobalDelegation = true;
      document.addEventListener('click', async (e) => {
        const takeBtn = e.target.closest('.att-btn-direct-take, .att-btn-submit, .btn-take-single-att');
        if (takeBtn) {
          e.preventDefault();
          e.stopPropagation();
          await handleDirectAttendanceTake(takeBtn);
          return;
        }
        const pinBtn = e.target.closest('.att-btn-pin');
        if (pinBtn) {
          e.preventDefault();
          e.stopPropagation();
          handleAttendancePin(pinBtn);
          return;
        }
        const presentBtn = e.target.closest('.btn-att-present');
        if (presentBtn) {
          const directUrl = presentBtn.getAttribute('href') || presentBtn.dataset.attUrl;
          if (directUrl && directUrl !== '#' && !directUrl.startsWith('javascript:')) {
            e.preventDefault();
            e.stopPropagation();
            if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
              chrome.tabs.create({ url: directUrl });
            } else {
              window.open(directUrl, '_blank');
            }
            return;
          }
        }
        const syncSingleBtn = e.target.closest('.btn-sync-single-course');
        if (syncSingleBtn) {
          e.preventDefault();
          e.stopPropagation();
          const cid = syncSingleBtn.dataset.courseId;
          const code = syncSingleBtn.dataset.courseCode || 'Course';
          syncSingleBtn.disabled = true;
          syncSingleBtn.classList.add('spinning');
          const prevText = syncSingleBtn.textContent;
          syncSingleBtn.textContent = '⏳ Syncing...';
          try {
            await syncSingleCourseAttendance(cid, { courseCode: code });
            syncSingleBtn.textContent = '✔ Synced!';
          } catch (err) {
            syncSingleBtn.textContent = '❌ Error';
          } finally {
            setTimeout(() => {
              syncSingleBtn.disabled = false;
              syncSingleBtn.classList.remove('spinning');
              syncSingleBtn.textContent = prevText;
            }, 1400);
          }
          return;
        }
      });
    }

    // Delegated click handler on root to guarantee clicks on .btn-remove-att-duplicate are never dropped
    if (root && !root._hasRemoveAttListener) {
      root._hasRemoveAttListener = true;
      root.addEventListener('click', async (e) => {
        const btn = e.target.closest('.btn-remove-att-duplicate');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const attId = btn.dataset.attId;
        if (attId) {
          const card = btn.closest('.att-subitem-card') || btn.closest('.attendance-card');
          if (card) {
            card.style.opacity = '0.35';
            card.style.pointerEvents = 'none';
          }
          await removeAttendanceDuplicate(attId);
        }
      });
    }

    root.querySelectorAll('.btn-remove-att-duplicate').forEach(btn => {
      btn.onclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const attId = btn.dataset.attId;
        if (attId) {
          const card = btn.closest('.att-subitem-card') || btn.closest('.attendance-card');
          if (card) {
            card.style.opacity = '0.35';
            card.style.pointerEvents = 'none';
          }
          await removeAttendanceDuplicate(attId);
        }
      };
    });

    root.querySelectorAll('.btn-toggle-sessions').forEach(btn => {
      btn.addEventListener('click', () => {
        const cardId = btn.dataset.cardId;
        const drawer = document.getElementById(`att-sessions-${cardId}`);
        if (drawer) {
          const isShown = drawer.style.display !== 'none';
          drawer.style.display = isShown ? 'none' : 'block';
          btn.textContent = isShown ? `📋 View All Sessions (${drawer.querySelectorAll('.att-session-row').length}) ▾` : `📋 Hide Sessions ▴`;
        }
      });
    });
    root.querySelectorAll('.btn-edit-occ').forEach(btn => {
      btn.addEventListener('click', () => {
        const cardId = btn.dataset.cardId || btn.dataset.courseId;
        const form = document.getElementById(`occ-form-${cardId}`);
        if (form) form.style.display = 'flex';
      });
    });

    root.querySelectorAll('.btn-save-inline-occ').forEach(btn => {
      btn.addEventListener('click', async () => {
        const cid = btn.dataset.courseId;
        const cardId = btn.dataset.cardId || cid;
        const input = document.getElementById(`occ-input-${cardId}`);
        const val = input ? input.value.trim() : '';
        await applyUserOcc(cid, val);
      });
    });

    root.querySelectorAll('.btn-clear-inline-occ').forEach(btn => {
      btn.addEventListener('click', async () => {
        const cid = btn.dataset.courseId;
        await applyUserOcc(cid, '');
      });
    });

    root.querySelectorAll('.att-btn-submit').forEach(btn => {
      btn.onclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await handleAttendanceSubmit(btn);
      };
    });

    root.querySelectorAll('.att-btn-pin').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleAttendancePin(btn);
      };
    });
  }

  function attachCourseGroupToggle(container) {
    container.querySelectorAll('.course-group-header').forEach(header => {
      header.addEventListener('click', (e) => {
        if (e.target.closest('button, input, .occ-inline-form, a')) return;
        header.closest('.course-group-card').classList.toggle('expanded');
      });
    });
  }

  // ========================================================
  // 10. Interactive Monthly Calendar View Mode
  // ========================================================
  function renderCalendarView(targetYear = calCurrentYear, targetMonth = calCurrentMonth) {
    if (!calendarSection || !calGrid) return;

    calCurrentYear = targetYear;
    calCurrentMonth = targetMonth;

    const monthNamesEn = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const monthNamesBm = [
      'Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun',
      'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'
    ];
    const monthNamesZh = [
      '一月', '二月', '三月', '四月', '五月', '六月',
      '七月', '八月', '九月', '十月', '十一月', '十二月'
    ];
    const monthNames = (currentLang === 'zh') ? monthNamesZh : ((currentLang === 'bm') ? monthNamesBm : monthNamesEn);

    if (calMonthTitle) {
      calMonthTitle.textContent = (currentLang === 'zh')
        ? `${calCurrentYear}年 ${monthNames[calCurrentMonth]}`
        : `${monthNames[calCurrentMonth]} ${calCurrentYear}`;
    }
    const fulltabHeading = document.getElementById('fulltab-month-heading');
    if (fulltabHeading && currentFullTabMode === 'calendar') {
      fulltabHeading.textContent = (currentLang === 'zh')
        ? `${calCurrentYear}年 ${monthNames[calCurrentMonth]}`
        : `${monthNames[calCurrentMonth].toUpperCase()} ${calCurrentYear}`;
    }
    const calTargetDate = new Date(calCurrentYear, calCurrentMonth, 1);
    const calUmInfo = popupGetUmAcademicInfo(calTargetDate);
    const fulltabSemBadge = document.getElementById('fulltab-sem-badge');
    const fulltabWeekPill = document.getElementById('fulltab-week-pill');
    if (fulltabSemBadge && currentFullTabMode === 'calendar') fulltabSemBadge.textContent = calUmInfo.semName;
    if (fulltabWeekPill && currentFullTabMode === 'calendar') fulltabWeekPill.textContent = calUmInfo.weekPill;

    // Collect all events for this month (with strict deduplication for identical attendance sessions)
    const eventsByDate = new Map();

    function addCalEvent(dateKey, ev) {
      if (!eventsByDate.has(dateKey)) eventsByDate.set(dateKey, []);
      const dayEvents = eventsByDate.get(dateKey);
      if (ev.type === 'att') {
        const cCode = ev.courseCode || ev.obj?.courseCode || ev.obj?.courseId || '';
        const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(ev.timeStr || ev.sessObj?.time || ev.sessObj?.dateStr || '') : '') || ev.timeStr || '';
        const existingIdx = dayEvents.findIndex(e => {
          if (e.type !== 'att') return false;
          const ecCode = e.courseCode || e.obj?.courseCode || e.obj?.courseId || '';
          const etStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(e.timeStr || e.sessObj?.time || e.sessObj?.dateStr || '') : '') || e.timeStr || '';
          return ecCode === cCode && etStr === tStr;
        });
        if (existingIdx !== -1) {
          // If already present, upgrade if the new one is marked present or active
          const isBetter = ev.status === 'present' || ev.status === 'active' || ev.sessObj?.isPresent;
          if (isBetter) dayEvents[existingIdx] = ev;
          return;
        }
      }
      dayEvents.push(ev);
    }

    const showTasks = (typeof isActivityActive === 'function') ? isActivityActive('tutorial') : (chkCalTasks ? chkCalTasks.checked : true);
    const showTests = (typeof isActivityActive === 'function') ? isActivityActive('test') : true;
    const showAtt = (typeof isActivityActive === 'function') ? isActivityActive('attendance') : (chkCalAtt ? chkCalAtt.checked : true);
    const showAnn = (typeof isActivityActive === 'function') ? isActivityActive('notice') : (chkCalAnn ? chkCalAnn.checked : true);

    // 1. Assignments & Tests
    if (showTasks || showTests) {
      assignmentsData.forEach(assign => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(assign)) return;
        if (typeof isNonAssessmentItem === 'function' && isNonAssessmentItem(assign)) return;
        const isTest = (typeof isTestActivity === 'function') ? isTestActivity(assign) : false;
        if (isTest && !showTests) return;
        if (!isTest && !showTasks) return;

        const d = resolveAssignmentDate(assign, new Date());
        const isPending = !assign.isSubmitted && !assign.isOverdue;
        const isValidDate = d && !isNaN(d.getTime());

        if (isValidDate) {
          assign.dueDate = d;
          const key = formatDateKey(d);
          const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
          addCalEvent(key, {
            type: isTest ? 'test' : 'task',
            id: assign.id,
            title: assign.title,
            courseCode: assign.courseCode || assign.courseName,
            status: assign.isSubmitted ? 'submitted' : (assign.isOverdue ? 'overdue' : 'pending'),
            badgeClass: assign.badgeClass || (isTest ? 'badge-test' : 'upcoming'),
            badgeLabel: assign.badgeLabel || (isTest ? 'Test' : 'Assignment'),
            timeStr,
            url: assign.url,
            obj: assign
          });
        } else if (isPending) {
          const todayKey = formatDateKey(new Date());
          addCalEvent(todayKey, {
            type: isTest ? 'test' : 'task',
            id: assign.id,
            title: assign.title,
            courseCode: assign.courseCode || assign.courseName,
            status: 'pending',
            badgeClass: isTest ? 'badge-test' : 'badge-due-warning',
            badgeLabel: assign.badgeLabel || (isTest ? '⏳ Open Test' : '⏳ Open Task'),
            timeStr: 'No deadline',
            url: assign.url,
            obj: assign
          });
        }
      });
    }

    // 2. Attendance
    if (showAtt) {
      const todayKey = formatDateKey(new Date());
      attendancesData.forEach(att => {
        if (isAttendanceHidden(att)) return;
        if (att.activeSession && shouldIncludeInTimelineOrCalendar(att, null)) {
          const typeInfo = getAttendanceTypeInfo(att, att.activeSession.desc || '');
          const cleanDesc = cleanSessionDesc(att.activeSession.desc || 'Current Class Session', typeInfo.label);
          addCalEvent(todayKey, {
            type: 'att',
            id: `att_active_${att.courseId}`,
            title: cleanDesc,
            attTypeInfo: typeInfo,
            courseCode: att.courseCode || att.courseName,
            status: 'active',
            badgeClass: 'active',
            badgeLabel: att.activeSession.requiresPassword ? '🔑 PIN' : '🟢 OPEN NOW',
            timeStr: 'Active Now',
            url: att.attUrl,
            obj: att
          });
        }
        if (Array.isArray(att.sessions)) {
          att.sessions.forEach((sess, sessIdx) => {
            if (!shouldIncludeInTimelineOrCalendar(att, sess)) return;
            if (sess.dateKey) {
              if (sess.dateKey === todayKey && att.activeSession) return;
              let status = sess.statusType || 'scheduled';
              let badgeClass = 'upcoming';
              let badgeLabel = sess.statusLabel || '⏳ Scheduled';

              if (sess.isPresent) {
                status = 'present';
                badgeClass = 'present';
                badgeLabel = '✔ Present';
              } else if (sess.statusType === 'late') {
                status = 'late';
                badgeClass = 'late';
                badgeLabel = '⚠️ Late';
              } else if (sess.statusType === 'absent') {
                status = 'absent';
                badgeClass = 'absent';
                badgeLabel = '❌ Absent';
              } else if (sess.statusType === 'excused') {
                status = 'excused';
                badgeClass = 'excused';
                badgeLabel = 'ℹ️ Excused';
              }

              const typeInfo = getAttendanceTypeInfo(att, sess.desc || '');
              const cleanDesc = cleanSessionDesc(sess.desc || 'Class Session', typeInfo.label);

              addCalEvent(sess.dateKey, {
                type: 'att',
                id: `att_sess_${att.courseId}_${sess.dateKey}_${sessIdx}`,
                title: cleanDesc,
                attTypeInfo: typeInfo,
                courseCode: att.courseCode || att.courseName,
                status,
                badgeClass,
                badgeLabel,
                timeStr: sess.dateStr || '',
                url: att.attUrl,
                obj: att,
                sessObj: sess,
                dateKey: sess.dateKey,
                date: sess.date
              });
            }
          });
        }
      });
    }

    // 3. Announcements
    if (showAnn) {
      announcementsData.forEach(ann => {
        if (ann.timestamp) {
          const d = (ann.timestamp instanceof Date) ? ann.timestamp : new Date(ann.timestamp);
          if (!isNaN(d.getTime())) {
            const key = formatDateKey(d);
            addCalEvent(key, {
              type: 'ann',
              id: ann.id,
              title: ann.title,
              courseCode: ann.courseCode || ann.courseName,
              status: 'notice',
              badgeClass: 'upcoming',
              badgeLabel: 'Notice',
              timeStr: ann.dateStr || '',
              url: ann.discussUrl,
              obj: ann
            });
          }
        }
      });
    }

    // Set uniform 7 equal columns for Monday through Sunday
    if (calGrid) calGrid.style.setProperty('--cal-col-template', 'repeat(7, minmax(0, 1fr))');
    const weekdaysHeader = document.getElementById('cal-weekdays-header');
    if (weekdaysHeader) weekdaysHeader.style.setProperty('--cal-col-template', 'repeat(7, minmax(0, 1fr))');

    // Build Monthly Grid Days (Monday through Sunday)
    const firstDay = new Date(calCurrentYear, calCurrentMonth, 1);
    const lastDate = new Date(calCurrentYear, calCurrentMonth + 1, 0).getDate();
    const startingDay = (firstDay.getDay() + 6) % 7;
    const prevMonthLastDate = new Date(calCurrentYear, calCurrentMonth, 0).getDate();

    let gridHtml = '';
    const nowKey = formatDateKey(new Date());

    // Previous month padding days
    for (let i = startingDay - 1; i >= 0; i--) {
      const pDay = prevMonthLastDate - i;
      const pDate = new Date(calCurrentYear, calCurrentMonth - 1, pDay);
      const pKey = formatDateKey(pDate);
      const pEvents = eventsByDate.get(pKey) || [];
      gridHtml += renderCalCellHtml(pDate, pKey, pEvents, true, nowKey, false);
    }

    // Current month days
    for (let day = 1; day <= lastDate; day++) {
      const cDate = new Date(calCurrentYear, calCurrentMonth, day);
      const cKey = formatDateKey(cDate);
      const cEvents = eventsByDate.get(cKey) || [];
      gridHtml += renderCalCellHtml(cDate, cKey, cEvents, false, nowKey, false);
    }

    // Next month padding days to complete grid
    const totalRendered = startingDay + lastDate;
    const remaining = (7 - (totalRendered % 7)) % 7;
    for (let n = 1; n <= remaining; n++) {
      const nDate = new Date(calCurrentYear, calCurrentMonth + 1, n);
      const nKey = formatDateKey(nDate);
      const nEvents = eventsByDate.get(nKey) || [];
      gridHtml += renderCalCellHtml(nDate, nKey, nEvents, true, nowKey, false);
    }

    calGrid.innerHTML = gridHtml;

    // Attach click events to cells -> shrinks to 65% width and opens 35% right details sidebar
    calGrid.querySelectorAll('.cal-grid-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const key = cell.dataset.dateKey;
        calSelectedDateKey = key;
        calGrid.querySelectorAll('.cal-grid-cell').forEach(c => c.classList.remove('is-selected'));
        cell.classList.add('is-selected');
        showDayAgenda(key, eventsByDate.get(key) || []);
      });
    });

    if (calSelectedDateKey) {
      showDayAgenda(calSelectedDateKey, eventsByDate.get(calSelectedDateKey) || []);
    }

    renderOccBanners();
  }

  function renderCalCellHtml(date, dateKey, events, isOtherMonth, nowKey, isCompressed = false) {
    const isToday = dateKey === nowKey;
    const isSelected = dateKey === calSelectedDateKey;

    const taskCount = events.filter(e => e.type === 'task').length;
    const testCount = events.filter(e => e.type === 'test').length;
    const attCount = events.filter(e => e.type === 'att').length;
    const annCount = events.filter(e => e.type === 'ann').length;

    const labelNotice = currentLang === 'zh' ? '通知' : (currentLang === 'bm' ? 'Notis' : 'Notice');
    const labelAssign = currentLang === 'zh' ? '作业' : (currentLang === 'bm' ? 'Tugasan' : 'Tutorial');
    const labelTest = currentLang === 'zh' ? '测验' : (currentLang === 'bm' ? 'Ujian' : 'Test');
    const labelAtt = currentLang === 'zh' ? '签到' : (currentLang === 'bm' ? 'Kehadiran' : 'Attendance');

    let pillsHtml = '';
    if (annCount > 0) {
      pillsHtml += `
        <div class="cal-count-pill pill-notice">
          <span class="pill-left">${MINI_ICONS.notice} ${labelNotice}</span>
          <span class="pill-count">${annCount}</span>
        </div>
      `;
    }
    if (taskCount > 0) {
      pillsHtml += `
        <div class="cal-count-pill pill-assignment">
          <span class="pill-left">${MINI_ICONS.assignment} ${labelAssign}</span>
          <span class="pill-count">${taskCount}</span>
        </div>
      `;
    }
    if (testCount > 0) {
      pillsHtml += `
        <div class="cal-count-pill pill-test">
          <span class="pill-left">${MINI_ICONS.test} ${labelTest}</span>
          <span class="pill-count">${testCount}</span>
        </div>
      `;
    }
    if (attCount > 0) {
      pillsHtml += `
        <div class="cal-count-pill pill-attendance">
          <span class="pill-left">${MINI_ICONS.attendance} ${labelAtt}</span>
          <span class="pill-count">${attCount}</span>
        </div>
      `;
    }

    return `
      <div class="cal-grid-cell ${isOtherMonth ? 'other-month' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${isCompressed ? 'is-compressed' : ''}" data-date-key="${dateKey}">
        <div class="cal-cell-header">
          <span class="cal-cell-num">${date.getDate()}</span>
          ${isToday ? '<span class="cal-cell-today-dot"></span>' : ''}
        </div>
        <div class="cal-pills-stack">
          ${pillsHtml}
        </div>
      </div>
    `;
  }

  function showDayAgenda(dateKey, events = []) {
    // 1. Full-Tab 35% Right Details Sidebar (Spec 4.1 Master-Detail)
    const sidebar = document.getElementById('cal-detail-sidebar');
    const calSection = document.getElementById('calendar-section');
    const sidebarTitle = document.getElementById('cal-sidebar-date-title');
    const sidebarCount = document.getElementById('cal-sidebar-item-count');
    const sidebarList = document.getElementById('cal-sidebar-cards-list');

    // Strict deduplication of items for this date (prevents duplicate attendance cards and inflated counts)
    const uniqueEvents = [];
    const seenAgendaSigs = new Set();
    (events || []).forEach(ev => {
      const cCode = ev.courseCode || ev.courseId || ev.obj?.courseCode || ev.obj?.courseId || '';
      const tStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(ev.timeStr || ev.sessObj?.time || ev.sessObj?.dateStr || '') : '') || ev.timeStr || '';
      const type = ev.type || 'generic';
      const title = ev.title || ev.obj?.title || '';
      const sig = (type === 'att' || type === 'attendance')
        ? `att_${cCode}_${tStr}`
        : `${type}_${cCode}_${ev.id || title}_${tStr}`;

      if (!seenAgendaSigs.has(sig)) {
        seenAgendaSigs.add(sig);
        uniqueEvents.push(ev);
      } else if (ev.status === 'present' || ev.status === 'active' || ev.sessObj?.isPresent) {
        const idx = uniqueEvents.findIndex(e => {
          const ecCode = e.courseCode || e.courseId || e.obj?.courseCode || e.obj?.courseId || '';
          const etStr = (typeof popupExtractOnlyTime === 'function' ? popupExtractOnlyTime(e.timeStr || e.sessObj?.time || e.sessObj?.dateStr || '') : '') || e.timeStr || '';
          return (e.type === 'att' || e.type === 'attendance') && ecCode === cCode && etStr === tStr;
        });
        if (idx !== -1) uniqueEvents[idx] = ev;
      }
    });

    // Sort items for this day: attendance cards chronologically from earliest start time, then assessments, then notices
    uniqueEvents.sort((a, b) => {
      const isAttA = (a.type === 'att' || a.type === 'attendance');
      const isAttB = (b.type === 'att' || b.type === 'attendance');

      if (isAttA && isAttB) {
        const timeA = getEventStartTimeMinutes(a);
        const timeB = getEventStartTimeMinutes(b);
        if (timeA !== timeB) return timeA - timeB;
        return (a.courseCode || '').localeCompare(b.courseCode || '');
      }

      const pMap = { att: 1, attendance: 1, task: 2, assignment: 2, test: 2, announcement: 3, notice: 3 };
      const pA = pMap[a.type] || 9;
      const pB = pMap[b.type] || 9;
      if (pA !== pB) return pA - pB;

      const timeA = getEventStartTimeMinutes(a);
      const timeB = getEventStartTimeMinutes(b);
      if (timeA !== timeB) return timeA - timeB;

      return (a.courseCode || a.title || '').localeCompare(b.courseCode || b.title || '');
    });

    const parsedDate = new Date(dateKey + 'T00:00:00');
    let formattedDate = dateKey;
    if (!isNaN(parsedDate.getTime())) {
      if (currentLang === 'zh') {
        formattedDate = `${parsedDate.getFullYear()}年${parsedDate.getMonth() + 1}月${parsedDate.getDate()}日`;
      } else if (currentLang === 'bm') {
        formattedDate = parsedDate.toLocaleDateString('ms-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      } else {
        formattedDate = parsedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      }
    }
    if (!isNaN(parsedDate.getTime())) {
      const dayUmInfo = popupGetUmAcademicInfo(parsedDate);
      const semBadgeEl = document.getElementById('fulltab-sem-badge');
      const weekPillEl = document.getElementById('fulltab-week-pill');
      if (semBadgeEl) semBadgeEl.textContent = dayUmInfo.semName;
      if (weekPillEl) weekPillEl.textContent = dayUmInfo.weekPill;
    }

    const countLabel = currentLang === 'zh'
      ? `${uniqueEvents.length} 项`
      : (currentLang === 'bm'
        ? `${uniqueEvents.length} item`
        : `${uniqueEvents.length} item${uniqueEvents.length === 1 ? '' : 's'}`);

    if (sidebar && sidebarTitle && sidebarList) {
      if (calSection) calSection.classList.add('has-sidebar');
      sidebar.style.display = 'flex';
      sidebarTitle.textContent = formattedDate;
      if (sidebarCount) sidebarCount.textContent = countLabel;

      if (uniqueEvents.length === 0) {
        sidebarList.innerHTML = `<div style="text-align:center;padding:24px 12px;color:var(--text-muted);font-size:12px;">${t('cards', 'noActToday')}</div>`;
      } else {
        sidebarList.innerHTML = uniqueEvents.map(ev => {
          if (ev.type === 'task' || ev.type === 'assignment' || ev.type === 'test') return renderAssignmentCardHtml(ev.obj || ev);
          if (ev.type === 'att' || ev.type === 'attendance') return renderTimelineAttendanceCardHtml(ev, dateKey);
          return renderAnnouncementCardHtml(ev.obj || ev);
        }).join('');
        attachAttendanceActions(sidebarList);
      }
    }

    // 2. Compatibility with existing calDayAgenda drawer
    if (calDayAgenda && calAgendaDate && calAgendaList) {
      calAgendaDate.textContent = formattedDate;
      if (calAgendaCount) calAgendaCount.textContent = countLabel;
      if (uniqueEvents.length === 0) {
        calAgendaList.innerHTML = `<div style="text-align:center;padding:18px;color:var(--text-muted);font-size:11.5px;">${t('cards', 'noActToday')}</div>`;
      } else {
        calAgendaList.innerHTML = uniqueEvents.map(ev => {
          if (ev.type === 'task' || ev.type === 'assignment' || ev.type === 'test') return renderAssignmentCardHtml(ev.obj || ev);
          if (ev.type === 'att' || ev.type === 'attendance') return renderTimelineAttendanceCardHtml(ev);
          return renderAnnouncementCardHtml(ev.obj || ev);
        }).join('');
        attachAttendanceActions(calAgendaList);
      }

      calAgendaList.querySelectorAll('.btn-read-agenda-ann').forEach(btn => {
        btn.addEventListener('click', () => {
          const ann = announcementsData.find(a => String(a.id) === String(btn.dataset.annId));
          if (ann) openAnnouncementModal(ann);
        });
      });

      calAgendaList.querySelectorAll('.btn-take-single-att').forEach(btn => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.courseId;
          const attId = btn.dataset.attId;
          const att = attendancesData.find(a => (attId && String(a.id) === String(attId)) || String(a.courseId) === String(cid));
          if (att && att.activeSession) {
            if (att.activeSession.requiresPassword) {
              openPinModal(att);
            } else {
              submitCourseAttendance(att, '');
            }
          }
        });
      });

      calAgendaList.querySelectorAll('.btn-remove-att-duplicate, .btn-remove-agenda-att').forEach(btn => {
        btn.onclick = async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const targetId = btn.dataset.attId;
          if (targetId) {
            const card = btn.closest('.attendance-card');
            if (card) {
              card.style.opacity = '0.35';
              card.style.pointerEvents = 'none';
            }
            await removeAttendanceDuplicate(targetId);
            if (calDayAgenda && calDayAgenda.style.display !== 'none') {
              const activeDayCell = calGrid.querySelector('.cal-day-cell.selected, .cal-day-cell.is-selected');
              if (activeDayCell && activeDayCell.dataset.dateKey) {
                const k = activeDayCell.dataset.dateKey;
                showDayAgenda(k, eventsByDate.get(k) || []);
              } else {
                calDayAgenda.style.display = 'none';
              }
            }
          }
        };
      });

      calDayAgenda.style.display = 'block';
    }
  }

  function popupFormatDateKeyToShort(key) {
    if (!key) return '';
    const parts = key.split('-').map(Number);
    if (parts.length < 3 || isNaN(parts[0])) return key;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function getFullListActiveDateKeys(showTasks, showAtt, showAnn) {
    const dateSet = new Set();
    const now = new Date();
    const todayKey = formatDateKey(now);
    dateSet.add(todayKey);

    if (showTasks) {
      assignmentsData.forEach(assign => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(assign)) return;
        const d = resolveAssignmentDate(assign, now);
        if (d && !isNaN(d.getTime())) dateSet.add(formatDateKey(d));
      });
    }

    if (showAtt) {
      attendancesData.forEach(att => {
        if (isAttendanceHidden(att)) return;
        if (att.activeSession) dateSet.add(todayKey);
        if (Array.isArray(att.sessions)) {
          att.sessions.forEach(s => {
            const k = s.dateKey || (s.date ? formatDateKey(s.date) : '');
            if (k) dateSet.add(k);
          });
        }
        if (att.nextSession) {
          const k = att.nextSession.dateKey || (att.nextSession.date ? formatDateKey(att.nextSession.date) : '');
          if (k) dateSet.add(k);
        }
      });
    }

    if (showAnn) {
      announcementsData.forEach(ann => {
        if (ann.timestamp) {
          const d = (ann.timestamp instanceof Date) ? ann.timestamp : new Date(ann.timestamp);
          if (d && !isNaN(d.getTime())) dateSet.add(formatDateKey(d));
        }
      });
    }

    return Array.from(dateSet).sort();
  }

  function getFullListActivitiesForDate(targetDateKey, showTasks = true, showAtt = true, showAnn = true) {
    const events = [];
    const now = new Date();
    const todayKey = formatDateKey(now);
    const isTargetToday = (targetDateKey === todayKey);

    // 1. Assignments & Tests
    if (showTasks || isActivityActive('test')) {
      const showTestsActive = isActivityActive('test');
      assignmentsData.forEach(assign => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(assign)) return;
        const isTest = isTestActivity(assign);
        if (isTest && !showTestsActive) return;
        if (!isTest && !showTasks) return;
        const d = resolveAssignmentDate(assign, now);
        const isValidDate = d && !isNaN(d.getTime());

        if (isValidDate) {
          assign.dueDate = d;
          const key = formatDateKey(d);
          if (key === targetDateKey) {
            events.push({
              type: isTest ? 'test' : 'task',
              id: assign.id,
              title: assign.title,
              courseCode: assign.courseCode || assign.courseName || (isTest ? 'Test' : 'Task'),
              courseName: assign.courseName || '',
              status: assign.isSubmitted ? 'submitted' : (assign.isOverdue ? 'overdue' : (assign.isDueSoon ? 'duesoon' : 'upcoming')),
              badgeLabel: assign.badgeLabel || (isTest ? 'Test' : 'Assignment'),
              date: d,
              dateKey: key,
              url: assign.url,
              obj: assign
            });
          }
        } else if (isTargetToday && !assign.isSubmitted && !assign.isOverdue) {
          events.push({
            type: isTest ? 'test' : 'task',
            id: assign.id,
            title: assign.title,
            courseCode: assign.courseCode || assign.courseName || (isTest ? 'Test' : 'Task'),
            courseName: assign.courseName || '',
            status: 'upcoming',
            badgeLabel: assign.badgeLabel || (isTest ? '⏳ Open Test' : '⏳ Open Task'),
            date: now,
            dateKey: todayKey,
            url: assign.url,
            obj: assign
          });
        }
      });
    }

    // 2. Attendance
    if (showAtt) {
      attendancesData.forEach(att => {
        if (isAttendanceHidden(att)) return;

        // If viewing Today, include active session if open
        if (isTargetToday && att.activeSession && shouldIncludeInTimelineOrCalendar(att, null)) {
          const typeInfo = getAttendanceTypeInfo(att, att.activeSession.desc || '');
          const cleanDesc = cleanSessionDesc(att.activeSession.desc || 'Current Class Session', typeInfo.label);
          events.push({
            type: 'att',
            id: `att_active_${att.courseId}`,
            title: cleanDesc,
            attTypeInfo: typeInfo,
            courseCode: att.courseCode || att.courseName || 'Course',
            courseName: att.courseName || '',
            status: 'active',
            statusLabel: `${typeInfo.icon} ${typeInfo.label} · ${att.activeSession.requiresPassword ? '🔑 PIN' : '🟢 OPEN NOW'}`,
            date: now,
            dateKey: todayKey,
            url: att.attUrl,
            obj: att,
            sessObj: {
              date: now,
              dateKey: todayKey,
              dateStr: att.activeSession.time || 'Active Now',
              desc: cleanDesc,
              statusType: 'active',
              statusLabel: '🟢 OPEN NOW'
            }
          });
        }

        // Check scheduled / historical sessions
        if (Array.isArray(att.sessions)) {
          att.sessions.forEach(sess => {
            if (!shouldIncludeInTimelineOrCalendar(att, sess)) return;
            const sessDateKey = sess.dateKey || (sess.date ? formatDateKey(sess.date) : '');
            if (sessDateKey === targetDateKey) {
              if (isTargetToday && att.activeSession) return;
              const rawDate = sess.date;
              const d = (rawDate instanceof Date && !isNaN(rawDate.getTime()))
                ? rawDate
                : (rawDate && !isNaN(new Date(rawDate).getTime()) ? new Date(rawDate) : new Date(targetDateKey + 'T12:00:00'));

              let status = sess.statusType || 'scheduled';
              let statusLabel = sess.statusLabel || '⏳ Scheduled';
              if (sess.isPresent) {
                status = 'submitted';
                statusLabel = '✔ Present';
              } else if (sess.statusType === 'late') {
                status = 'late';
                statusLabel = '⚠️ Late';
              } else if (sess.statusType === 'absent') {
                status = 'overdue';
                statusLabel = '❌ Absent';
              } else if (sess.statusType === 'excused') {
                status = 'upcoming';
                statusLabel = 'ℹ️ Excused';
              }

              const typeInfo = getAttendanceTypeInfo(att, sess.desc || '');
              const cleanDesc = cleanSessionDesc(sess.desc || 'Class Session', typeInfo.label);
              events.push({
                type: 'att',
                id: `att_${att.courseId}_${sessDateKey}`,
                title: cleanDesc,
                attTypeInfo: typeInfo,
                courseCode: att.courseCode || att.courseName || 'Course',
                courseName: att.courseName || '',
                status,
                statusLabel: `${typeInfo.icon} ${typeInfo.label} · ${statusLabel}`,
                date: d,
                dateKey: sessDateKey,
                url: att.attUrl,
                obj: att,
                sessObj: sess
              });
            }
          });
        }

        // Check att.nextSession (ensure scheduled classes not yet in sessions show up on their day)
        if (att.nextSession && shouldIncludeInTimelineOrCalendar(att, att.nextSession)) {
          const nextSess = att.nextSession;
          const nsDateKey = nextSess.dateKey || (nextSess.date ? formatDateKey(nextSess.date) : '');
          if (nsDateKey === targetDateKey) {
            const alreadyAdded = events.some(e => e.type === 'att' && e.obj?.courseId === att.courseId);
            if (!alreadyAdded && (!isTargetToday || !att.activeSession)) {
              const rawDate = nextSess.date;
              const d = (rawDate instanceof Date && !isNaN(rawDate.getTime()))
                ? rawDate
                : (rawDate && !isNaN(new Date(rawDate).getTime()) ? new Date(rawDate) : new Date(targetDateKey + 'T12:00:00'));
              const typeInfo = getAttendanceTypeInfo(att, nextSess.desc || '');
              const cleanDesc = cleanSessionDesc(nextSess.desc || 'Scheduled Class Session', typeInfo.label);
              events.push({
                type: 'att',
                id: `att_${att.courseId}_${nsDateKey}`,
                title: cleanDesc,
                attTypeInfo: typeInfo,
                courseCode: att.courseCode || att.courseName || 'Course',
                courseName: att.courseName || '',
                status: 'upcoming',
                statusLabel: `${typeInfo.icon} ${typeInfo.label} · ⏳ Scheduled`,
                date: d,
                dateKey: nsDateKey,
                url: att.attUrl,
                obj: att,
                sessObj: nextSess
              });
            }
          }
        }
      });
    }

    // 3. Announcements
    if (showAnn) {
      announcementsData.forEach(ann => {
        if (ann.timestamp) {
          const rawD = ann.timestamp;
          const d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
          if (d && !isNaN(d.getTime())) {
            const annKey = formatDateKey(d);
            if (annKey === targetDateKey) {
              events.push({
                type: 'ann',
                id: ann.id,
                title: ann.title || 'Announcement',
                courseCode: ann.courseCode || ann.courseName || 'Notice',
                courseName: ann.courseName || '',
                status: 'upcoming',
                statusLabel: '📢 Notice',
                date: d,
                dateKey: annKey,
                url: ann.discussUrl,
                obj: ann
              });
            }
          }
        }
      });
    }

    return events;
  }

  function renderFullListMode(targetDate = null, direction = 1) {
    const feed = document.getElementById('fulllist-cards-feed');
    if (!feed) return;

    if (targetDate) {
      fullListCurrentDate = (targetDate instanceof Date) ? targetDate : new Date(targetDate);
    }
    if (!fullListCurrentDate || isNaN(fullListCurrentDate.getTime())) {
      fullListCurrentDate = new Date();
    }

    const showTasks = chkCalTasks ? chkCalTasks.checked : (chkTlTasks ? chkTlTasks.checked : true);
    const showAtt = chkCalAtt ? chkCalAtt.checked : (chkTlAtt ? chkTlAtt.checked : true);
    const showAnn = chkCalAnn ? chkCalAnn.checked : (chkTlAnn ? chkTlAnn.checked : true);

    // Update Top Toolbar buttons (Date vs Course and Newest vs Oldest)
    const btnDate = document.getElementById('btn-fulllist-group-date');
    const btnCourse = document.getElementById('btn-fulllist-group-course');
    if (btnDate) btnDate.classList.toggle('active', fullListGroupingMode === 'date');
    if (btnCourse) btnCourse.classList.toggle('active', fullListGroupingMode === 'course');

    const btnSortNew = document.getElementById('btn-fulllist-sort-newest');
    const btnSortOld = document.getElementById('btn-fulllist-sort-oldest');
    if (btnSortNew) btnSortNew.classList.toggle('active', currentSortOrder === 'newest');
    if (btnSortOld) btnSortOld.classList.toggle('active', currentSortOrder === 'oldest');

    const sideDatePane = document.getElementById('fulllist-side-date-pane');
    const sideCoursePane = document.getElementById('fulllist-side-course-pane');
    const feedBody = document.getElementById('fulllist-feed-body') || feed;
    const summaryEl = document.getElementById('fulllist-toolbar-summary');

    if (fullListGroupingMode === 'course') {
      // ----------------------------------------------------
      // Full-Tab List Mode: Focused By Course (Exact Popup By-Course Architecture)
      // ----------------------------------------------------
      if (sideDatePane) sideDatePane.style.display = 'none';
      if (sideCoursePane) sideCoursePane.style.display = 'flex';

      const courses = getPopupCoursesList();
      let cInfo = courses.find(c => 
        (selectedCourseFilterId && String(c.courseId) === String(selectedCourseFilterId)) ||
        (selectedCourseFilterCode && c.courseCode === selectedCourseFilterCode)
      );

      // Default to first course if none selected
      if (!cInfo && courses.length > 0) {
        cInfo = courses[0];
        selectedCourseFilterId = cInfo.courseId;
        selectedCourseFilterCode = cInfo.courseCode;
      }

      // Compute activity counts for each course for navigator badges
      const courseCountsMap = new Map();
      let totalAllActivities = 0;

      courses.forEach(c => {
        const cAnns = announcementsData.filter(a => isActivityForCourse(a, c)).length;
        const cAssigns = assignmentsData.filter(a => !isAssignmentHidden(a) && isActivityForCourse(a, c) && ((typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(a, c.userOcc) : true)).length;
        const cAtt = attendancesData.filter(a => (typeof isAttendanceHidden !== 'function' || !isAttendanceHidden(a)) && isActivityForCourse(a, c)).length;
        const count = cAnns + cAssigns + cAtt;
        courseCountsMap.set(String(c.courseId), count);
        totalAllActivities += count;
      });

      // Update Side Course Pane (Course count & navigator jump items)
      const courseCountEl = document.getElementById('fulllist-course-count');
      const courseCountLabel = document.getElementById('fulllist-course-count-label') || document.querySelector('#fulllist-side-course-pane .sticky-date-month');
      const courseItemsEl = document.getElementById('fulllist-course-items-count');
      const courseJumpList = document.getElementById('fulllist-course-jump-list');
      if (courseCountEl) courseCountEl.textContent = courses.length;
      if (courseCountLabel) {
        courseCountLabel.textContent = currentLang === 'zh' ? '个课程' : (currentLang === 'bm' ? 'KURSUS' : 'COURSES');
      }
      if (courseItemsEl) {
        courseItemsEl.textContent = currentLang === 'zh'
          ? `${totalAllActivities} 个活动`
          : (currentLang === 'bm'
            ? `${totalAllActivities} Aktiviti`
            : `${totalAllActivities} Activities`);
      }
      if (summaryEl) summaryEl.textContent = '';

      if (courseJumpList) {
        courseJumpList.innerHTML = courses.map(c => {
          const isSel = (cInfo && (String(cInfo.courseId) === String(c.courseId) || cInfo.courseCode === c.courseCode));
          const monogram = (typeof popupGenerateCourseAcronym === 'function') ? popupGenerateCourseAcronym(c.courseName, c.courseCode) : (c.courseCode || 'CO').slice(0, 3).toUpperCase();
          const occClean = c.userOcc ? cleanOccNumber(c.userOcc) : '';
          const cCount = courseCountsMap.get(String(c.courseId)) || 0;
          return `
            <button type="button" class="fulllist-course-nav-item ${isSel ? 'active' : ''}" data-course-id="${popupEscapeHtml(String(c.courseId))}" data-course-code="${popupEscapeHtml(c.courseCode || '')}">
              <span class="course-nav-monogram">${popupEscapeHtml(monogram)}</span>
              <div class="course-nav-text">
                <span class="course-nav-code">${popupEscapeHtml(c.courseCode || 'Course')}</span>
                ${occClean ? `<span class="course-nav-occ">OCC ${popupEscapeHtml(occClean)}</span>` : ''}
              </div>
              <span class="course-nav-badge">${cCount}</span>
            </button>
          `;
        }).join('');

        courseJumpList.querySelectorAll('.fulllist-course-nav-item').forEach(item => {
          item.addEventListener('click', () => {
            selectedCourseFilterId = item.dataset.courseId;
            selectedCourseFilterCode = item.dataset.courseCode;
            renderFullListMode();
            const scrollTarget = document.getElementById('fulllist-cards-feed') || document.getElementById('fulllist-wrapper');
            if (scrollTarget) scrollSpineToToday(scrollTarget, true);
          });
        });
      }

      if (!cInfo) {
        feedBody.innerHTML = `
          <div class="fulllist-empty-day-card">
            <div class="empty-day-icon">📚</div>
            <div class="empty-day-title">No courses available</div>
            <div class="empty-day-sub">Sync SPeCTRUM or enroll in courses to view activities here.</div>
          </div>
        `;
        return;
      }

      // Gather activities for selected course cInfo based on active activity toggles
      const showNotice = isActivityActive('notice');
      const showTasks = isActivityActive('tutorial');
      const showAtt = isActivityActive('attendance');

      const matchedAnns = showNotice ? announcementsData.filter(a => isActivityForCourse(a, cInfo)) : [];
      const matchedAssigns = showTasks ? assignmentsData.filter(a => {
        if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) return false;
        if (!isActivityForCourse(a, cInfo)) return false;
        return (typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(a, cInfo.userOcc) : true;
      }) : [];
      const matchedAtt = showAtt ? attendancesData.filter(a => {
        if (typeof isAttendanceHidden === 'function' && isAttendanceHidden(a)) return false;
        return isActivityForCourse(a, cInfo);
      }) : [];

      const todayKey = formatDateKey(new Date());
      const nowZero = new Date();
      nowZero.setHours(0, 0, 0, 0);
      const nowTime = nowZero.getTime();
      const allEvents = [];

      // 1. Assignments & Tests
      matchedAssigns.forEach(assign => {
        let d = assign.dueDate ? (assign.dueDate instanceof Date ? assign.dueDate : new Date(assign.dueDate)) : null;
        if (!d || isNaN(d.getTime())) d = new Date();
        allEvents.push({
          type: isTestActivity(assign) ? 'test' : 'assignment',
          date: d,
          dateKey: formatDateKey(d),
          data: assign
        });
      });

      // 2. Attendance
      matchedAtt.forEach(att => {
        const typeInfo = getAttendanceTypeInfo(att, att.attTitle || '');
        let sessionsAdded = 0;

        if (att.activeSession) {
          allEvents.push({
            type: 'attendance',
            date: new Date(),
            dateKey: todayKey,
            data: {
              att,
              date: new Date(),
              dateKey: todayKey,
              isLive: true,
              title: cleanSessionDesc(att.activeSession.desc || att.attTitle || 'Active Class Session', typeInfo.label),
              timeStr: popupExtractOnlyTime(att.activeSession.time || '') || 'Active Now',
              isVerified: false,
              statusLabel: att.activeSession.requiresPassword ? '🔑 PIN Required' : '🟢 Active Session',
              takeUrl: att.activeSession.takeUrl || att.attUrl,
              requiresPassword: att.activeSession.requiresPassword,
              sesskey: att.activeSession.sesskey,
              statusId: att.activeSession.presentStatusId,
              subType: att.subType || ''
            }
          });
          sessionsAdded++;
        }

        if (Array.isArray(att.sessions) && att.sessions.length > 0) {
          att.sessions.forEach(sess => {
            if (sess.isToday && att.activeSession) return;
            const rawD = sess.date;
            const d = (rawD instanceof Date && !isNaN(rawD.getTime()))
              ? rawD
              : (rawD && !isNaN(new Date(rawD).getTime()) ? new Date(rawD) : (sess.dateKey ? new Date(sess.dateKey + 'T12:00:00') : null));

            if (d && !isNaN(d.getTime())) {
              const sessTypeInfo = getAttendanceTypeInfo(att, sess.desc || '');
              const sessTitle = cleanSessionDesc(sess.desc || att.attTitle || 'Class Session', sessTypeInfo.label);
              const onlyTime = popupExtractOnlyTime(sess.dateStr || '') || (sess.time || 'Class Time');
              const dKey = sess.dateKey || formatDateKey(d);

              allEvents.push({
                type: 'attendance',
                date: d,
                dateKey: dKey,
                data: {
                  att,
                  date: d,
                  dateKey: dKey,
                  isLive: false,
                  session: sess,
                  title: sessTitle,
                  timeStr: onlyTime,
                  isVerified: Boolean(sess.isPresent || sess.statusType === 'present'),
                  statusType: sess.statusType,
                  statusLabel: sess.statusLabel || (sess.isPresent ? 'Verified 100% ✓' : (sess.isFuture ? 'Scheduled' : 'Past Session')),
                  takeUrl: att.attUrl,
                  subType: att.subType || ''
                }
              });
              sessionsAdded++;
            }
          });
        } else if (att.nextSession && sessionsAdded === 0) {
          const nextSess = att.nextSession;
          const rawD = nextSess.date;
          const d = (rawD instanceof Date && !isNaN(rawD.getTime()))
            ? rawD
            : (rawD && !isNaN(new Date(rawD).getTime()) ? new Date(rawD) : (nextSess.dateKey ? new Date(nextSess.dateKey + 'T12:00:00') : null));

          if (d && !isNaN(d.getTime())) {
            const sessTypeInfo = getAttendanceTypeInfo(att, nextSess.desc || '');
            const sessTitle = cleanSessionDesc(nextSess.desc || att.attTitle || 'Class Session', sessTypeInfo.label);
            const onlyTime = popupExtractOnlyTime(nextSess.time || nextSess.dateStr || '') || 'Class Time';
            const dKey = nextSess.dateKey || formatDateKey(d);

            allEvents.push({
              type: 'attendance',
              date: d,
              dateKey: dKey,
              data: {
                att,
                date: d,
                dateKey: dKey,
                isLive: false,
                session: nextSess,
                title: sessTitle,
                timeStr: onlyTime,
                isVerified: false,
                statusType: 'scheduled',
                statusLabel: 'Scheduled',
                takeUrl: att.attUrl,
                subType: att.subType || ''
              }
            });
            sessionsAdded++;
          }
        }
      });

      // 3. Announcements
      matchedAnns.forEach(ann => {
        let d = ann.timestamp ? (ann.timestamp instanceof Date ? ann.timestamp : new Date(ann.timestamp)) : null;
        if (!d || isNaN(d.getTime())) d = new Date();
        allEvents.push({
          type: 'notice',
          date: d,
          dateKey: formatDateKey(d),
          data: ann
        });
      });

      // Focused Scope Bar Header
      let occClean = cInfo.userOcc ? cleanOccNumber(cInfo.userOcc) : '';
      const scopeBarHtml = `
        <div class="popup-focused-scope-bar" style="margin-bottom:16px;">
          <div class="scope-bar-top-row">
            <div class="scope-bar-breadcrumb">
              <span class="scope-crumb-label">COURSES /</span>
              <span class="scope-crumb-code">${popupEscapeHtml(cInfo.courseCode)}</span>
              ${occClean ? `<span class="scope-crumb-sep">·</span><span class="scope-crumb-occ">OCC ${popupEscapeHtml(occClean)}</span>` : ''}
            </div>
          </div>
          <div class="scope-bar-title-row">
            <div class="popup-focused-scope-name">${popupEscapeHtml(popupCleanDisplayCourseName(cInfo.courseName, cInfo.courseCode))}</div>
          </div>
        </div>
      `;

      if (allEvents.length === 0) {
        feedBody.innerHTML = `
          ${scopeBarHtml}
          <div class="fulllist-empty-day-card">
            <div class="empty-day-icon">☕</div>
            <div class="empty-day-title">No activities matching this course</div>
            <div class="empty-day-sub">Check your filter settings on the left rail or sync SPeCTRUM.</div>
          </div>
        `;
        return;
      }

      // Group events by dateKey
      const groupsMap = new Map();
      allEvents.forEach(ev => {
        if (!groupsMap.has(ev.dateKey)) {
          groupsMap.set(ev.dateKey, {
            dateKey: ev.dateKey,
            date: ev.date,
            events: []
          });
        }
        groupsMap.get(ev.dateKey).events.push(ev);
      });

      // Always guarantee TODAY node is present in the chronological spine
      // If today has activities: render them as usual; if no activity: render node with no cards
      if (!groupsMap.has(todayKey)) {
        groupsMap.set(todayKey, {
          dateKey: todayKey,
          date: new Date(),
          events: []
        });
      }

      // Unified chronological spine sort:
      // Guarantees continuous monotonic ordering across all months (Oct -> Nov -> Dec -> Jan)
      // Respects currentSortOrder ('oldest' = chronological ascending, 'newest' = reverse chronological descending)
      const groups = Array.from(groupsMap.values()).sort((a, b) => {
        const keyA = a.dateKey || (a.date ? formatDateKey(a.date) : '');
        const keyB = b.dateKey || (b.date ? formatDateKey(b.date) : '');
        const comp = keyA.localeCompare(keyB);
        if (comp !== 0) {
          return (currentSortOrder === 'newest') ? -comp : comp;
        }
        const aTime = (a.date instanceof Date && !isNaN(a.date.getTime())) ? a.date.getTime() : 0;
        const bTime = (b.date instanceof Date && !isNaN(b.date.getTime())) ? b.date.getTime() : 0;
        return (currentSortOrder === 'newest') ? (bTime - aTime) : (aTime - bTime);
      });

      let spineHtml = '<div class="chronological-spine-timeline">';

      groups.forEach(group => {
        const isToday = (group.dateKey === todayKey);
        const isFuture = (group.date.getTime() >= nowTime);
        const d = group.date;
        const day = String(d.getDate()).padStart(2, '0');
        let titleHtml = '';
        const todayWord = t('cards', 'today');
        if (currentLang === 'zh') {
          const mon = String(d.getMonth() + 1);
          titleHtml = isToday 
            ? `${todayWord} <span class="spine-node-date">${mon}月${day}日</span>` 
            : `${mon}月${day}日`;
        } else if (currentLang === 'bm') {
          const mon = d.toLocaleDateString('ms-MY', { month: 'short' }).toUpperCase();
          const wd = d.toLocaleDateString('ms-MY', { weekday: 'short' }).toUpperCase();
          titleHtml = isToday 
            ? `${todayWord} <span class="spine-node-date">${day} ${mon}</span>` 
            : `${day} ${mon} ${wd}`;
        } else {
          const mon = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
          const wd = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
          titleHtml = isToday 
            ? `${todayWord} <span class="spine-node-date">${day} ${mon}</span>` 
            : `${day} ${mon} ${wd}`;
        }
        const dotClass = isToday ? 'spine-node-dot is-today is-active' : 'spine-node-dot';

        // Sort cards within group: assignments/tests (1), attendance (2, ascending by start time), notices (3)
        const sortedEvents = group.events.sort((a, b) => {
          const order = { assignment: 1, test: 1, attendance: 2, notice: 3 };
          const diff = (order[a.type] || 9) - (order[b.type] || 9);
          if (diff !== 0) return diff;
          if (a.type === 'attendance') {
            const timeA = getEventStartTimeMinutes(a);
            const timeB = getEventStartTimeMinutes(b);
            if (timeA !== timeB) return timeA - timeB; // Ascending order!
          }
          return (a.courseCode || '').localeCompare(b.courseCode || '');
        });

        const cardsHtml = sortedEvents.map(ev => {
          if (ev.type === 'assignment' || ev.type === 'test') return renderScopedAssignmentCard(ev.data);
          if (ev.type === 'attendance') {
            return renderScopedAttendanceCard(ev.data, ev.date || group.date, ev.dateKey || group.dateKey);
          }
          if (ev.type === 'notice') return renderScopedNoticeCard(ev.data);
          return '';
        }).join('');

        spineHtml += `
          <div class="spine-date-group ${isToday ? 'group-today is-active' : ''}" data-date-key="${popupEscapeHtml(group.dateKey)}">
            <div class="spine-node-header">
              <span class="${dotClass}"></span>
              <div class="spine-node-title">${titleHtml}</div>
            </div>
            ${cardsHtml ? `
              <div class="spine-date-cards">
                ${cardsHtml}
              </div>
            ` : ''}
          </div>
        `;
      });

      spineHtml += '</div>';
      feedBody.innerHTML = scopeBarHtml + spineHtml;

      attachAttendanceActions(feedBody);

      const fulllistFeed = document.getElementById('fulllist-cards-feed');
      const fulllistWrap = document.getElementById('fulllist-wrapper');
      const scrollTarget = fulllistFeed || fulllistWrap;
      if (scrollTarget && !scrollTarget._hasFullListScrollListener) {
        scrollTarget._hasFullListScrollListener = true;
        scrollTarget.addEventListener('scroll', updateActiveSpineNode, { passive: true });
        scrollTarget.addEventListener('wheel', () => requestAnimationFrame(updateActiveSpineNode), { passive: true });
        window.addEventListener('scroll', updateActiveSpineNode, { passive: true });
      }

      initSpineFocalControls();
      // Default scroll position: centered at TODAY (future dates above, past dates below)
      scrollSpineToToday(scrollTarget, true);

    } else {
      // ----------------------------------------------------
      // Full-Tab List Mode: Grouped By Date (Day Page)
      // ----------------------------------------------------
      if (sideDatePane) sideDatePane.style.display = 'flex';
      if (sideCoursePane) sideCoursePane.style.display = 'none';

      const targetKey = formatDateKey(fullListCurrentDate);
      const now = new Date();
      const todayKey = formatDateKey(now);
      const isToday = (targetKey === todayKey);
      const umInfo = popupGetUmAcademicInfo(fullListCurrentDate);

      // Update Sticky Date Card (Day, Month, Weekday, Sem Week)
      const dayEl = document.getElementById('fulllist-box-day');
      const monthEl = document.getElementById('fulllist-box-month');
      const weekdayEl = document.getElementById('fulllist-box-weekday');
      const semweekEl = document.getElementById('fulllist-box-semweek');
      const stickyCard = document.getElementById('fulllist-sticky-card') || document.querySelector('#fulllist-wrapper .sticky-date-card');

      if (dayEl) dayEl.textContent = String(fullListCurrentDate.getDate()).padStart(2, '0');
      if (monthEl) monthEl.textContent = fullListCurrentDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
      if (weekdayEl) weekdayEl.textContent = fullListCurrentDate.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
      if (semweekEl) semweekEl.textContent = `SEM WK ${umInfo.weekNum}`;

      // Sticky card updated without reflow thrashing

      // Update Header month display
      const monthHeading = document.getElementById('fulltab-month-heading');
      if (monthHeading) {
        monthHeading.textContent = formatMonthYearHeading(fullListCurrentDate);
      }

      // Collect activities for this specific date
      const dayEvents = getFullListActivitiesForDate(targetKey, showTasks, showAtt, showAnn);

      // Sort activities on this day chronologically in ascending order (earliest time first: e.g. 11:00, 12:00, 15:00, 16:00)
      dayEvents.sort((a, b) => {
        if (a.status === 'active' && b.status !== 'active') return -1;
        if (a.status !== 'active' && b.status === 'active') return 1;

        const timeA = getEventStartTimeMinutes(a);
        const timeB = getEventStartTimeMinutes(b);
        if (timeA !== timeB) return timeA - timeB; // Ascending order!

        return (a.courseCode || '').localeCompare(b.courseCode || '');
      });

      // Active event dates for jump buttons
      const activeDateKeys = getFullListActiveDateKeys(showTasks, showAtt, showAnn);
      const prevActKey = [...activeDateKeys].reverse().find(k => k < targetKey);
      const nextActKey = activeDateKeys.find(k => k > targetKey);

      let fullDateFormatted = '';
      if (currentLang === 'zh') {
        fullDateFormatted = `${fullListCurrentDate.getFullYear()}年${fullListCurrentDate.getMonth() + 1}月${fullListCurrentDate.getDate()}日`;
      } else if (currentLang === 'bm') {
        fullDateFormatted = fullListCurrentDate.toLocaleDateString('ms-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      } else {
        fullDateFormatted = fullListCurrentDate.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      }
      const countText = currentLang === 'zh'
        ? `${dayEvents.length} 个活动`
        : (currentLang === 'bm'
          ? `${dayEvents.length} Aktiviti`
          : `${dayEvents.length} Activit${dayEvents.length === 1 ? 'y' : 'ies'}`);

      if (summaryEl) summaryEl.textContent = '';

      let cardsHtml = '';
      if (dayEvents.length === 0) {
        cardsHtml = `
          <div class="fulllist-empty-day-card">
            <div class="empty-day-icon">☕</div>
            <div class="empty-day-title">No activities scheduled for this day</div>
            <div class="empty-day-sub">${popupEscapeHtml(fullDateFormatted)} has no assignment deadlines, classes, or notices scheduled.</div>
            <div class="empty-day-actions">
              ${!isToday ? `<button type="button" class="empty-day-btn" id="empty-btn-today">📅 ${t('headers', 'returnToToday')}</button>` : ''}
              ${nextActKey ? `<button type="button" class="empty-day-btn primary" id="empty-btn-next-act">Jump to Next Activity (${popupEscapeHtml(popupFormatDateKeyToShort(nextActKey))}) →</button>` : ''}
            </div>
          </div>
        `;
      } else {
        cardsHtml = dayEvents.map(ev => {
          if (ev.type === 'task' || ev.type === 'assignment' || ev.type === 'test') return renderScopedAssignmentCard(ev.obj || ev);
          if (ev.type === 'att' || ev.type === 'attendance') {
            return renderScopedAttendanceCard({
              att: ev.obj || ev.att || ev,
              session: ev.sessObj || ev.session,
              isLive: ev.status === 'active',
              isVerified: ev.status === 'submitted',
              timeStr: ev.timeStr || ev.sessObj?.time || ev.sessObj?.dateStr,
              date: ev.date,
              dateKey: ev.dateKey
            });
          }
          return renderScopedNoticeCard(ev.obj || ev);
        }).join('');
      }

      const slideClass = direction >= 0 ? 'slide-next' : 'slide-prev';

      feedBody.innerHTML = `
        <div class="fulllist-day-header-bar">
          <div class="day-header-title-wrap">
            <span class="day-header-title">${popupEscapeHtml(fullDateFormatted)}</span>
            ${isToday ? ('<span class="day-header-today-pill">' + t('cards', 'today') + '</span>') : ''}
            <span class="day-header-count-pill">${countText}</span>
          </div>
          <div class="day-header-actions">
            <button type="button" class="fulllist-header-nav-btn" id="fulllist-header-prev" title="Previous Day">‹ ${t('headers', 'prevDay')}</button>
            <button type="button" class="fulllist-header-nav-btn" id="fulllist-header-today" title="Jump to Today">${t('headers', 'today')}</button>
            <button type="button" class="fulllist-header-nav-btn" id="fulllist-header-next" title="Next Day">${t('headers', 'nextDay')} ›</button>
          </div>
        </div>

        <div class="fulllist-cards-page ${slideClass}" id="fulllist-cards-page-container">
          ${cardsHtml}
        </div>

        <div class="day-page-footer">
          <button type="button" class="btn-page-step" id="fulllist-bottom-next-btn">
            <span>Proceed to Next Day (${popupEscapeHtml(nextDayShortLabel)})</span>
            <span style="font-size:14px;display:inline-block;transition:transform 0.2s;">↓</span>
          </button>
        </div>
      `;

      attachAttendanceActions(feedBody);

      // Update disabled state on side jump buttons
      const sidePrevAct = document.getElementById('fulllist-side-prev-act');
      const sideNextAct = document.getElementById('fulllist-side-next-act');
      if (sidePrevAct) sidePrevAct.disabled = !prevActKey;
      if (sideNextAct) sideNextAct.disabled = !nextActKey;

      // Attach Day Navigation Listeners
      const bindNavBtn = (id, handler) => {
        const el = document.getElementById(id);
        if (el) el.onclick = (e) => { e.preventDefault(); handler(); };
      };

      bindNavBtn('fulllist-header-prev', () => stepFullListDay(-1));
      bindNavBtn('fulllist-side-prev', () => stepFullListDay(-1));

      bindNavBtn('fulllist-header-next', () => stepFullListDay(1));
      bindNavBtn('fulllist-side-next', () => stepFullListDay(1));
      bindNavBtn('fulllist-bottom-next-btn', () => stepFullListDay(1));

      bindNavBtn('fulllist-header-today', () => goToFullListDay(new Date()));
      bindNavBtn('fulllist-side-today', () => goToFullListDay(new Date()));
      bindNavBtn('empty-btn-today', () => goToFullListDay(new Date()));

      bindNavBtn('fulllist-side-prev-act', () => {
        if (prevActKey) goToFullListDay(new Date(prevActKey + 'T12:00:00'), -1);
      });
      bindNavBtn('fulllist-side-next-act', () => {
        if (nextActKey) goToFullListDay(new Date(nextActKey + 'T12:00:00'), 1);
      });
      bindNavBtn('empty-btn-next-act', () => {
        if (nextActKey) goToFullListDay(new Date(nextActKey + 'T12:00:00'), 1);
      });
    }

    // Reset scroll smoothly to top of feed
    if (feed) feed.scrollTop = 0;
    const wrapper = document.getElementById('fulllist-wrapper');
    if (wrapper) wrapper.scrollTop = 0;

    initFullListMoveHandlers();
  }

  function stepFullListDay(deltaDays = 1) {
    if (!fullListCurrentDate || isNaN(fullListCurrentDate.getTime())) fullListCurrentDate = new Date();
    const nextDate = new Date(fullListCurrentDate.getTime() + deltaDays * 86400000);
    renderFullListMode(nextDate, deltaDays >= 0 ? 1 : -1);
  }

  function goToFullListDay(date, direction = 1) {
    renderFullListMode(date, direction);
  }

  // Scroll / Wheel Down and Keyboard Day Navigation Handlers
  function initFullListMoveHandlers() {
    const feed = document.getElementById('fulllist-cards-feed');
    const wrapper = document.getElementById('fulllist-wrapper');
    const scrollTarget = feed || wrapper;
    if (!scrollTarget || scrollTarget._hasMoveHandlers) return;
    scrollTarget._hasMoveHandlers = true;
    scrollTarget.tabIndex = 0;

    let wheelDeltaAccumulator = 0;

    // Detect user moving down past the bottom of the day page to step to next day (Date mode only)
    scrollTarget.addEventListener('wheel', (e) => {
      if (wrapper && wrapper.style.display === 'none') return;
      if (fullListGroupingMode === 'course') return; // Do not step days when viewing by course
      const now = Date.now();
      if (now - popupFullListWheelCooldown < 450) return;

      const isAtBottom = (scrollTarget.scrollTop + scrollTarget.clientHeight >= scrollTarget.scrollHeight - 15);
      const isAtTop = (scrollTarget.scrollTop <= 5);

      if (e.deltaY > 25 && isAtBottom) {
        wheelDeltaAccumulator += e.deltaY;
        if (wheelDeltaAccumulator > 70) {
          wheelDeltaAccumulator = 0;
          popupFullListWheelCooldown = now;
          stepFullListDay(1);
        }
      } else if (e.deltaY < -25 && isAtTop) {
        wheelDeltaAccumulator += e.deltaY;
        if (wheelDeltaAccumulator < -70) {
          wheelDeltaAccumulator = 0;
          popupFullListWheelCooldown = now;
          stepFullListDay(-1);
        }
      } else {
        wheelDeltaAccumulator = 0;
      }
    }, { passive: true });

    // Keyboard Arrow navigation for Day Page
    const handleKeyNav = (e) => {
      if (wrapper && wrapper.style.display === 'none') return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        stepFullListDay(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        stepFullListDay(-1);
      } else if (e.key === 'Home' || e.key.toLowerCase() === 't') {
        e.preventDefault();
        goToFullListDay(new Date());
      }
    };

    scrollTarget.addEventListener('keydown', handleKeyNav);
    if (wrapper && wrapper !== scrollTarget) wrapper.addEventListener('keydown', handleKeyNav);
  }
