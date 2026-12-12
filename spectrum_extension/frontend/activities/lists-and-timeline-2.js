// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // ========================================================
  // 9. Render Attendance (Timeline vs By Course)
  // ========================================================
  function popupRenderAttendanceList() {
    if (!attendanceListEl) return;

    if (attendancesData.length === 0) {
      attendanceListEl.innerHTML = `
        <div style="text-align:center;padding:32px 16px;color:var(--text-muted);">
          <p style="font-size:14px;margin-bottom:6px;font-weight:600;color:var(--text-primary);">📅 No attendance records loaded</p>
          <p style="font-size:11.5px;max-width:330px;margin:0 auto 14px;line-height:1.4;">If you are enrolled in courses with attendance, inspect the diagnostic trace to see which step is failing or clear the local cache.</p>
          <div style="display:flex;justify-content:center;gap:8px;">
            <button type="button" id="btn-empty-diag" class="btn-secondary" style="font-size:11px;padding:6px 12px;cursor:pointer;">🔍 Open Diagnostic Log</button>
            <button type="button" id="btn-empty-hard-sync" class="btn-primary" style="font-size:11px;padding:6px 12px;cursor:pointer;">🧹 Clear Cache & Rescan</button>
          </div>
        </div>
      `;
      const btnEmptyDiag = document.getElementById('btn-empty-diag');
      if (btnEmptyDiag && diagBody && diagPanel) {
        btnEmptyDiag.addEventListener('click', () => {
          diagBody.style.display = 'block';
          diagPanel.classList.add('open');
          diagPanel.scrollIntoView({ behavior: 'smooth' });
        });
      }
      const btnEmptyHardSync = document.getElementById('btn-empty-hard-sync');
      if (btnEmptyHardSync) {
        btnEmptyHardSync.addEventListener('click', async () => {
          await hardRescanAll();
        });
      }
      if (occMultiAlert) occMultiAlert.style.display = 'none';
      return;
    }

    const hasUnresolvedOcc = attendancesData.some(a => a.detectedOccs && a.detectedOccs.length > 1 && !a.userOcc);
    if (occMultiAlert) {
      occMultiAlert.style.display = hasUnresolvedOcc ? 'flex' : 'none';
    }

    // Actively filter to show only active & upcoming attendance (hides dead records and hidden duplicates)
    let filteredAtt = attendancesData.filter(att => !isAttendanceHidden(att) && isAttendanceAlive(att));

    // Apply Fine-Grained Attendance Filters for Maximum Performance & Focus
    if (currentAttCourseFilter && currentAttCourseFilter !== 'all') {
      filteredAtt = filteredAtt.filter(att => String(att.courseId) === String(currentAttCourseFilter));
    }

    if (currentAttDateFilter === 'today') {
      const todayKey = formatDateKey(new Date());
      filteredAtt = filteredAtt.filter(att => {
        if (att.activeSession) return true;
        const hasTodaySess = (att.sessions || []).some(s => s.dateKey === todayKey || s.isToday);
        const nextIsToday = att.nextSession && (att.nextSession.dateKey === todayKey || formatDateKey(att.nextSession.date) === todayKey);
        return hasTodaySess || nextIsToday;
      });
    } else if (currentAttDateFilter === 'custom' && currentAttCustomDate) {
      filteredAtt = filteredAtt.filter(att => {
        const hasCustomSess = (att.sessions || []).some(s => s.dateKey === currentAttCustomDate);
        const nextMatches = att.nextSession && (att.nextSession.dateKey === currentAttCustomDate || formatDateKey(att.nextSession.date) === currentAttCustomDate);
        return hasCustomSess || nextMatches;
      });
    }

    if (currentAttStatusFilter === 'active-now') {
      filteredAtt = filteredAtt.filter(att => att.activeSession != null);
    } else if (currentAttStatusFilter === 'upcoming') {
      filteredAtt = filteredAtt.filter(att => att.nextSession != null && att.activeSession == null);
    } else if (currentAttStatusFilter === 'present') {
      filteredAtt = filteredAtt.filter(att => /present|hadir/i.test(att.lastRecordedStatus || '') || (att.sessions || []).some(s => s.isPresent));
    }

    if (filteredAtt.length === 0) {
      const hasActiveFilters = (currentAttCourseFilter !== 'all') || (currentAttDateFilter !== 'all') || (currentAttStatusFilter !== 'all');
      attendanceListEl.innerHTML = `
        <div style="text-align:center;padding:32px 16px;color:var(--text-muted);">
          <p style="font-size:14px;margin-bottom:6px;font-weight:600;color:var(--text-primary);">${hasActiveFilters ? '🔍 No matching attendance records' : '📅 No Active or Upcoming Attendance Sessions'}</p>
          <p style="font-size:11.5px;max-width:330px;margin:0 auto 12px;line-height:1.4;">${hasActiveFilters ? 'No attendance sessions match the current course, date, or status filter.' : 'There are currently no open attendance submission links or scheduled upcoming classes found across your courses.'}</p>
          ${hasActiveFilters ? `<button type="button" id="btn-reset-att-filters" class="btn-wireframe" style="font-size:11px;padding:4px 10px;margin:0 auto;cursor:pointer;">Reset Filters</button>` : ''}
        </div>
      `;
      const btnReset = document.getElementById('btn-reset-att-filters');
      if (btnReset) {
        btnReset.addEventListener('click', () => {
          currentAttCourseFilter = 'all';
          currentAttDateFilter = 'all';
          currentAttStatusFilter = 'all';
          if (selAttFilterCourse) selAttFilterCourse.value = 'all';
          if (selAttFilterDate) selAttFilterDate.value = 'all';
          if (selAttFilterStatus) selAttFilterStatus.value = 'all';
          if (inputAttFilterDatePicker) inputAttFilterDatePicker.style.display = 'none';
          if (btnSyncFilteredAttText) btnSyncFilteredAttText.textContent = 'Sync Course';
          popupRenderAttendanceList();
        });
      }
      return;
    }

    if (currentActivitiesMode === 'bycourse') {
      // Group by Course (Hierarchical Structure)
      const courseMap = new Map();
      filteredAtt.forEach(att => {
        const cid = att.courseId || 'general';
        if (!courseMap.has(cid)) {
          courseMap.set(cid, {
            courseId: cid,
            courseCode: att.courseCode,
            courseName: att.courseName,
            userOcc: att.userOcc || courseOccs[cid] || defaultOcc || '',
            detectedOccs: Array.isArray(att.detectedOccs) ? [...att.detectedOccs] : [],
            items: []
          });
        }
        const group = courseMap.get(cid);
        if (!group.userOcc && (att.userOcc || courseOccs[cid])) {
          group.userOcc = att.userOcc || courseOccs[cid];
        }
        if (Array.isArray(att.detectedOccs)) {
          att.detectedOccs.forEach(o => {
            if (!group.detectedOccs.includes(o)) group.detectedOccs.push(o);
          });
        }
        group.items.push(att);
      });

      const sortedCourseEntries = Array.from(courseMap.entries()).map(([cid, group]) => {
        // Sort sessions inside each attendance item in ascending chronological order
        group.items.forEach(att => {
          if (Array.isArray(att.sessions)) {
            att.sessions.sort((s1, s2) => {
              const t1 = s1.date ? new Date(s1.date).getTime() : (s1.dateKey ? new Date(s1.dateKey + 'T12:00:00').getTime() : 0);
              const t2 = s2.date ? new Date(s2.date).getTime() : (s2.dateKey ? new Date(s2.dateKey + 'T12:00:00').getTime() : 0);
              if (t1 !== t2) return t1 - t2;
              const min1 = getEventStartTimeMinutes(s1);
              const min2 = getEventStartTimeMinutes(s2);
              return min1 - min2;
            });
          }
        });

        // Sort items inside course: active first, then ascending order
        group.items = sortAttendanceItems(group.items, 'oldest');
        return [cid, group];
      });

      // Sort courses by their top attendance item timestamp
      sortedCourseEntries.sort((a, b) => {
        const hasOpenA = a[1].items.some(it => it.activeSession != null);
        const hasOpenB = b[1].items.some(it => it.activeSession != null);
        if (hasOpenA && !hasOpenB) return -1;
        if (!hasOpenA && hasOpenB) return 1;

        const itemA = a[1].items[0];
        const itemB = b[1].items[0];
        const timeA = itemA ? getItemTimestamp(itemA, 'attendance') : 0;
        const timeB = itemB ? getItemTimestamp(itemB, 'attendance') : 0;
        return (currentSortOrder === 'newest') ? (timeB - timeA) : (timeA - timeB);
      });

      attendanceListEl.innerHTML = sortedCourseEntries.map(([cid, group]) => {
        const userOcc = cleanOccNumber(group.userOcc);
        const hasOpen = group.items.some(a => a.activeSession != null);
        const hasMultipleOccs = group.detectedOccs && group.detectedOccs.length > 1;
        const detectedOccsFormatted = (group.detectedOccs || []).map(cleanOccNumber).filter(Boolean);

        const cleanGroupCourse = popupCleanDisplayCourseName(group.courseName, group.courseCode);
        const courseSessions = group.items ? group.items.flatMap(a => a.sessions || []) : [];
        const courseStats = group.items.find(a => a.summaryStats)?.summaryStats || (typeof computeFallbackStatsFromSessions === 'function' ? computeFallbackStatsFromSessions(courseSessions) : null);
        let courseRateBadgeHtml = '';
        if (courseStats && (courseStats.percentageOverAll || courseStats.percentageOverTaken)) {
          let totalSess = courseStats.totalSessions || courseSessions.length;
          let passedSess = courseStats.passedSessions != null ? courseStats.passedSessions : (courseStats.takenSessions || 0);
          let attendedSess = courseStats.attendedSessions;

          if (courseSessions.length > 0) {
            const now = new Date();
            const pastList = courseSessions.filter(s => {
              if (s.isFuture) return false;
              let d = s.date instanceof Date ? s.date : (s.date ? new Date(s.date) : null);
              if (!d || isNaN(d.getTime())) {
                if (s.dateKey) d = new Date(s.dateKey + 'T23:59:59');
                else if (s.dateStr) d = (typeof parseMoodleDate === 'function') ? parseMoodleDate(s.dateStr, '', now) : new Date(s.dateStr);
              }
              return d && !isNaN(d.getTime()) && d.getTime() <= now.getTime();
            });
            if (pastList.length > 0) {
              passedSess = pastList.length;
              attendedSess = pastList.filter(s => s.isPresent || /present|hadir|✔/i.test(s.status || s.statusLabel || '') || (s.points && /^[12]\s*\/\s*2/.test(s.points))).length;
            }
            if (courseSessions.length > totalSess) {
              totalSess = courseSessions.length;
            }
          }

          if (attendedSess == null) {
            if (courseStats.percentageOverTakenVal != null && passedSess > 0) {
              attendedSess = Math.round((courseStats.percentageOverTakenVal / 100) * passedSess);
            } else {
              attendedSess = passedSess;
            }
          }

          const takenPct = passedSess > 0 
            ? ((Math.round((attendedSess / passedSess) * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%')
            : ((courseStats.percentageOverTaken || '100.0%').replace(/\.0%$/, '%'));

          const allPct = (totalSess > 0 && attendedSess != null)
            ? ((Math.round((attendedSess / totalSess) * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%')
            : ((courseStats.percentageOverAll || '0.0%').replace(/\.0%$/, '%'));

          const toneClass = resolveAttendanceTone(attendedSess, passedSess, totalSess);

          const courseAttItem = group.items ? (group.items.find(a => a.attUrl || a.cmid) || group.items[0]) : null;
          const courseView5Url = resolveAttendanceView5Url(courseAttItem, { cid });

          courseRateBadgeHtml = `
            <a href="${popupEscapeHtml(courseView5Url)}" target="_blank" rel="noopener noreferrer" 
               class="course-att-rate-badge ${toneClass}" 
               data-view5-url="${popupEscapeHtml(courseView5Url)}"
               data-attended="${attendedSess}"
               data-passed="${passedSess}"
               data-taken-pct="${popupEscapeHtml(takenPct)}"
               data-all-pct="${popupEscapeHtml(allPct)}"
               data-total="${totalSess}"
               data-tone="${toneClass}"
               aria-label="Course Attendance: ${popupEscapeHtml(takenPct)} (${attendedSess}/${passedSess}), ${popupEscapeHtml(allPct)} of ${totalSess}">
              <span class="att-rate-primary">${popupEscapeHtml(takenPct)} (${attendedSess}/${passedSess})</span>
              <span class="att-rate-sep">·</span>
              <span class="att-rate-secondary">${popupEscapeHtml(allPct)} of ${totalSess}</span>
              <span class="att-rate-link-icon">↗</span>
            </a>
          `;
        }

        return `
          <div class="course-group-card expanded" id="att-course-${cid}">
            <div class="course-group-header">
              <div class="course-group-info" style="display:flex;flex-direction:column;gap:3px;align-items:flex-start;flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="course-group-code">${popupEscapeHtml(group.courseCode || 'Course')}</span>
                  ${cleanGroupCourse ? `<span class="course-group-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:280px;" title="${popupEscapeHtml(cleanGroupCourse)}">${popupEscapeHtml(cleanGroupCourse)}</span>` : ''}
                </div>
                <div class="course-occ-header-row" style="font-size:11px;color:var(--text-secondary);display:flex;align-items:center;gap:6px;margin-top:2px;">
                  <span>OCC Group:</span>
                  ${userOcc ? `
                    <span class="occ-tag-pill">OCC ${popupEscapeHtml(userOcc)}</span>
                    <button class="btn-text-action btn-edit-occ" data-card-id="${cid}" data-course-id="${cid}" style="padding:1px 6px;font-size:10px;">Edit</button>
                  ` : hasMultipleOccs ? `
                    <span style="color:var(--warning);font-weight:600;">Multiple Available (${detectedOccsFormatted.join(', ')})</span>
                    <button class="btn-text-action btn-edit-occ" data-card-id="${cid}" data-course-id="${cid}" style="padding:1px 6px;font-size:10px;">Set</button>
                  ` : `
                    <span style="color:var(--text-muted);">Standard (All OCCs)</span>
                    <button class="btn-text-action btn-edit-occ" data-card-id="${cid}" data-course-id="${cid}" style="padding:1px 6px;font-size:10px;">Set</button>
                  `}
                  <div class="occ-inline-form" id="occ-form-${cid}" style="${userOcc ? 'display:none;' : 'display:flex;'} align-items:center; gap:4px; margin-left:4px;">
                    <input type="text" class="occ-input-inline" id="occ-input-${cid}" value="${popupEscapeHtml(userOcc)}" placeholder="e.g. 3" maxlength="4">
                    <button class="btn-secondary btn-save-inline-occ" data-card-id="${cid}" data-course-id="${cid}" style="padding:2px 8px;font-size:10.5px;">Save</button>
                    <button class="btn-text-action btn-clear-inline-occ" data-card-id="${cid}" data-course-id="${cid}" style="padding:2px 6px;font-size:10.5px;color:#f87171;">Clear</button>
                  </div>
                </div>
              </div>
              <div class="course-group-meta">
                ${hasOpen ? '<span class="att-open-pulse"><span class="dot"></span> OPEN NOW</span>' : ''}
                ${courseRateBadgeHtml}
                <button type="button" class="btn-wireframe btn-sync-single-course" data-course-id="${cid}" data-course-code="${popupEscapeHtml(group.courseCode || '')}" title="Fast Sync this course only (~500ms)" style="padding:2px 7px;font-size:10px;display:inline-flex;align-items:center;gap:3px;">🔄 Sync</button>
                <span class="badge-count">${group.items.length} Type${group.items.length === 1 ? '' : 's'}</span>
                <span class="course-group-chevron">▼</span>
              </div>
            </div>
            <div class="course-group-body">
              ${group.items.map(att => {
                const canHideDuplicate = canHideAttendanceItem(att, group.items);
                return renderAttendanceHierarchicalSubItemHtml(att, canHideDuplicate);
              }).join('')}
            </div>
          </div>
        `;
      }).join('');

      attachCourseGroupToggle(attendanceListEl);
    } else {
      // Timeline Mode (Flat List): Active first, then currentSortOrder (newest vs oldest)
      const itemsByCourse = {};
      filteredAtt.forEach(it => {
        const cid = String(it.courseId || 'general');
        if (!itemsByCourse[cid]) itemsByCourse[cid] = [];
        itemsByCourse[cid].push(it);
      });

      const sorted = sortAttendanceItems(filteredAtt, 'oldest');
      // Eliminate redundant phantom duplicates for the same course on the same target date
      const renderedCourseKeys = new Set();
      const deduplicated = sorted.filter(att => {
        const cid = String(att.courseId || 'general');
        const sess = att.activeSession || (Array.isArray(att.sessions) ? att.sessions.find(s => s.isToday || s.dateKey === formatDateKey(new Date())) : null) || att.nextSession;
        const dKey = sess?.dateKey || (sess?.date ? formatDateKey(sess.date) : formatDateKey(new Date()));
        const uniqueKey = `${cid}_${dKey}_${att.subType || ''}`;
        if (renderedCourseKeys.has(uniqueKey)) return false;
        renderedCourseKeys.add(uniqueKey);
        return true;
      });

      attendanceListEl.innerHTML = deduplicated.map(att => {
        const cid = String(att.courseId || 'general');
        const courseItems = itemsByCourse[cid] || [att];
        const canHideDuplicate = canHideAttendanceItem(att, courseItems);
        return renderAttendanceCardHtml(att, canHideDuplicate);
      }).join('');
    }

    // Attach Inline OCC and Actions
    attachAttendanceActions();
    if (typeof updateAttendanceDaemonStatus === 'function') updateAttendanceDaemonStatus();
  }

  function renderAttendanceHierarchicalSubItemHtml(att, canHideDuplicate = false) {
    return renderAttendanceCardHtml(att, canHideDuplicate);
  }
