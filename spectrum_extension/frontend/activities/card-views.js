// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Popup Dynamic Sticky Date Observer
  function initStickyDateObserver() {
    const stream = document.getElementById('popup-cards-stream');
    if (!stream) return;

    const dayEl = document.getElementById('sticky-box-day');
    const monthEl = document.getElementById('sticky-box-month');
    const weekdayEl = document.getElementById('sticky-box-weekday');
    const semweekEl = document.getElementById('sticky-box-semweek');

    // Also update expanded cal header date when scrolling
    const calExpMainDate = document.getElementById('cal-exp-main-date');
    const calExpSemweek = document.getElementById('cal-exp-semweek');

    let lastObservedDateKey = '';
    const updateFromCard = (card) => {
      if (!card) return;
      const key = card.dataset.dateKey;
      if (!key) return;
      if (key === lastObservedDateKey) return;
      const parts = key.split('-').map(Number);
      if (parts.length < 3 || isNaN(parts[0])) return;
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      if (isNaN(d.getTime())) return;

      lastObservedDateKey = key;

      // Date update without reflow thrashing
      const stickyCard = document.querySelector('#popup-sticky-date-box .sticky-date-card') || document.querySelector('.split-date-sticky-box .sticky-date-card');

      const dayStr = String(d.getDate()).padStart(2, '0');
      const monStr = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
      const wdStr = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
      const umInfo = popupGetUmAcademicInfo(d);

      if (dayEl) dayEl.textContent = dayStr;
      if (monthEl) monthEl.textContent = monStr;
      if (weekdayEl) weekdayEl.textContent = wdStr;
      if (semweekEl) semweekEl.textContent = umInfo.isTeachingWeek === false ? umInfo.weekShort : `SEM WK ${umInfo.weekNum}`;

      // Keep expanded hero header in sync
      updateDateHeroHeader(d);
      if (calExpSemweek) {
        calExpSemweek.textContent = umInfo.isTeachingWeek === false ? umInfo.weekShort : `SEM WK ${String(umInfo.weekNum).padStart(2, '0')}`;
      }
    };

    if (!stream._hasScrollObserver) {
      stream._hasScrollObserver = true;
      stream.addEventListener('scroll', () => {
        const cards = stream.querySelectorAll('.spectrum-card');
        const streamRect = stream.getBoundingClientRect();
        for (const card of cards) {
          const rect = card.getBoundingClientRect();
          if (rect.bottom >= streamRect.top + 30) {
            updateFromCard(card);
            break;
          }
        }
        if (typeof updateActiveSpineNode === 'function') {
          updateActiveSpineNode();
        }
      }, { passive: true });
    }

    // Set initial date from first visible card or current date
    const firstCard = stream.querySelector('.spectrum-card');
    if (firstCard) {
      updateFromCard(firstCard);
    } else {
      const now = new Date();
      const dayStr = String(now.getDate()).padStart(2, '0');
      const monStr = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
      const wdStr = now.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
      if (dayEl) dayEl.textContent = dayStr;
      if (monthEl) monthEl.textContent = monStr;
      if (weekdayEl) weekdayEl.textContent = wdStr;
      const umInfo = popupGetUmAcademicInfo(now);
      if (semweekEl) semweekEl.textContent = umInfo.isTeachingWeek === false ? umInfo.weekShort : `SEM WK ${umInfo.weekNum}`;
      updateDateHeroHeader(now);
      if (calExpSemweek) calExpSemweek.textContent = umInfo.isTeachingWeek === false ? umInfo.weekShort : `SEM WK ${String(umInfo.weekNum).padStart(2, '0')}`;
    }
  }

  function isTestActivity(item) {
    if (!item) return false;
    const id = String(item.id || '');
    if (id.startsWith('quiz_') || id.startsWith('url_quiz_') || id.startsWith('label_exam_')) return true;
    const url = String(item.url || item.viewUrl || '');
    if (url.includes('/mod/quiz/')) return true;
    const badge = String(item.badgeLabel || '');
    if (/quiz|exam|test|ujian|kuiz/i.test(badge)) return true;
    const title = String(item.title || item.name || '');
    return /\b(?:quiz|kuiz|mid[\s-]?sem|exam(?:ination)?|peperiksaan|ujian)\b|\btest\s*\d+/i.test(title);
  }

  function isNonAssessmentItem(item) {
    if (!item) return true;
    const title = String(item.title || item.name || '').trim();
    const lower = title.toLowerCase();
    const url = String(item.url || item.viewUrl || '').toLowerCase();
    const id = String(item.id || '');

    // 1. Explicit non-assessment keywords in title
    if (/\b(?:sketchpad|example of|query example|recursive query|ted intros|effective openings|good\/bad examples|skills survey|sample code|proforma|reading list)\b/i.test(lower)) {
      return true;
    }

    // 2. /mod/url/ or /mod/page/ or id starting with url_quiz_
    const isUrlOrPage = url.includes('/mod/url/') || url.includes('/mod/page/') || id.startsWith('url_quiz_');
    if (isUrlOrPage) {
      const isExplicitExam = /\b(?:mid[\s-]?sem|final\s*exam|examination|peperiksaan)\b|\btest\s*\d+\b/i.test(lower);
      if (!isExplicitExam || !item.dueDate) {
        return true;
      }
    }
    return false;
  }

  function isActivityActive(type) {
    if (document.body && document.body.classList.contains('is-full-tab')) {
      if (type === 'notice') {
        const btn = document.getElementById('rail-toggle-notice');
        if (btn) return btn.classList.contains('active');
      } else if (type === 'tutorial' || type === 'assignment') {
        const btn = document.getElementById('rail-toggle-assign');
        if (btn) return btn.classList.contains('active');
      } else if (type === 'test' || type === 'quiz' || type === 'exam') {
        const btn = document.getElementById('rail-toggle-test');
        if (btn) return btn.classList.contains('active');
      } else if (type === 'attendance') {
        const btn = document.getElementById('rail-toggle-att');
        if (btn) return btn.classList.contains('active');
      }
    }
    const map = {
      notice: 'dock-btn-notice',
      tutorial: 'dock-btn-tutorial',
      assignment: 'dock-btn-tutorial',
      test: 'dock-btn-test',
      quiz: 'dock-btn-test',
      exam: 'dock-btn-test',
      attendance: 'dock-btn-attendance'
    };
    const btn = document.getElementById(map[type]);
    if (!btn) return true;
    return btn.classList.contains('active');
  }

  function popupGenerateCourseAcronym(name, code) {
    if (!name && !code) return 'CO';
    let clean = (name || '').replace(/^[A-Z]{2,4}\d{4}(?:\/[A-Z]{2,4}\d{4})?\s*[-–:]*\s*/i, '').trim();
    if (!clean) clean = code || '';
    const cleanLower = clean.toLowerCase();
    if (cleanLower.includes('database')) return 'DB';
    if (cleanLower.includes('systems analysis') || cleanLower.includes('sad')) return 'SAD';
    if (cleanLower.includes('mobile')) return 'MAD';
    if (cleanLower.includes('machine learning')) return 'ML';
    if (cleanLower.includes('project management') || cleanLower.includes('project mgmt')) return 'PM';
    if (cleanLower.includes('thinking skills') || cleanLower.includes('thinking and communication') || cleanLower.includes('thinking')) return 'TS';
    if (cleanLower.includes('probability') && cleanLower.includes('statistic')) return 'PS';
    if (cleanLower.includes('software engineering')) return 'SE';
    if (cleanLower.includes('web application') || cleanLower.includes('web dev')) return 'WAD';
    if (cleanLower.includes('data structure')) return 'DS';
    if (cleanLower.includes('artificial intelligence') || cleanLower.includes('ai')) return 'AI';
    if (cleanLower.includes('operating system')) return 'OS';
    if (cleanLower.includes('computer network') || cleanLower.includes('networking')) return 'CN';
    if (cleanLower.includes('computer architecture')) return 'CA';
    if (cleanLower.includes('information security') || cleanLower.includes('cyber')) return 'IS';
    if (cleanLower.includes('programming') || cleanLower.includes('problem solving')) return 'PS';

    const stopWords = new Set(['and', 'or', 'the', 'of', 'to', 'in', 'for', 'with', 'dan', 'pada', 'untuk', '&', '-']);
    const words = clean.split(/[\s\-_/]+/).filter(w => w.length > 0 && !stopWords.has(w.toLowerCase()));

    if (words.length >= 2) {
      return words.slice(0, 3).map(w => w[0].toUpperCase()).join('');
    } else if (words.length === 1) {
      const w = words[0];
      if (w.length >= 2) return w.slice(0, 2).toUpperCase();
      return w.toUpperCase();
    }
    return (code || 'CO').slice(0, 2).toUpperCase();
  }

  function formatRelativeCadence(dateInput, type = 'assignment') {
    if (!dateInput) return '';
    const d = (dateInput instanceof Date) ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);

    const now = new Date();
    const diffMs = d.getTime() - now.getTime();
    const diffHours = Math.round(diffMs / (1000 * 60 * 60));
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    const isToday = d.toDateString() === now.toDateString();

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = d.toDateString() === tomorrow.toDateString();

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();

    if (type === 'notice') {
      if (diffMs > 0 && diffMs < 3600000) return `${timeStr} (Just now)`;
      if (diffHours >= -24 && diffHours < 0) {
        const absH = Math.abs(diffHours);
        return `${timeStr} (${absH}h ago)`;
      }
      if (isToday) return `${timeStr} (Today)`;
      if (isYesterday) return `${timeStr} (Yesterday)`;
      const day = d.getDate();
      const mon = d.toLocaleDateString('en-US', { month: 'short' });
      return `${day} ${mon} · ${Math.abs(diffDays)}d ago`;
    }

    if (type === 'attendance') {
      const day = d.getDate();
      const mon = d.toLocaleDateString('en-US', { month: 'short' });
      const timeRange = (typeof dateInput === 'object' && dateInput.timeWindow) || timeStr;
      if (isToday) return `TODAY ${timeRange}`;
      return `${day} ${mon} ${timeRange}`;
    }

    // Default: Assignment / Quiz
    if (diffMs < 0) {
      const absD = Math.abs(diffDays);
      if (absD === 0) return `OVERDUE (TODAY ${timeStr})`;
      return `OVERDUE (${absD}D AGO)`;
    }
    if (isToday) {
      if (diffHours <= 6 && diffHours > 0) return `DUE IN ${diffHours}H · ${timeStr} DEADLINE`;
      return `DUE TODAY ${timeStr}`;
    }
    if (isTomorrow) return `DUE TOMORROW ${timeStr}`;
    if (diffDays <= 7) return `DUE IN ${diffDays}D · ${timeStr}`;
    const day = d.getDate();
    const mon = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
    return `DUE ${day} ${mon} ${timeStr}`;
  }

  function getPopupCoursesList() {
    const map = new Map();

    const registerCourse = (cid, code, name, occ) => {
      if (!cid) return null;
      const key = String(cid);
      if (!map.has(key)) {
        const rawName = (name || '').replace(/[\r\n\t]+/g, ' ').replace(/^Course name\s*/i, '').trim();
        const codeMatch = rawName.match(/\b([A-Z]{2,4}\d{4})\b/);
        const cCode = popupCleanSingleCourseCode(code || (codeMatch ? codeMatch[0] : 'COURSE'));
        const cleanName = (typeof popupCleanDisplayCourseName === 'function') ? popupCleanDisplayCourseName(rawName, cCode) : rawName;
        map.set(key, {
          courseId: key,
          courseCode: cCode,
          courseName: cleanName || rawName,
          userOcc: occ || courseOccs[key] || defaultOcc || '',
          lecturer: '',
          annCount: 0,
          taskCount: 0,
          pendingCount: 0,
          submittedCount: 0,
          attCount: 0
        });
      }
      return map.get(key);
    };

    // 1. Enrolled courses from coursesData
    if (Array.isArray(coursesData)) {
      coursesData.forEach(c => {
        if (c && c.id) registerCourse(c.id, c.code, c.name, courseOccs[c.id]);
      });
    }

    // 2. Discoveries
    if (Array.isArray(allCoursesDiscovered)) {
      allCoursesDiscovered.forEach(c => {
        if (c && c.id) registerCourse(c.id, c.code, c.name, courseOccs[c.id]);
      });
    }

    // 3. Scan announcementsData
    announcementsData.forEach(ann => {
      if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(ann)) return;
      const cid = String(ann.courseId || 'general');
      if (cid !== 'general') {
        const item = registerCourse(cid, ann.courseCode, ann.courseName, null);
        if (item) {
          item.annCount++;
          if (!item.lecturer && ann.author) item.lecturer = ann.author;
        }
      }
    });

    // 4. Scan assignmentsData
    assignmentsData.forEach(assign => {
      if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(assign)) return;
      const cid = String(assign.courseId || 'general');
      if (cid !== 'general') {
        const item = registerCourse(cid, assign.courseCode, assign.courseName, null);
        if (item) {
          const matchesOcc = (typeof isAssignmentMatchingOcc === 'function') ? isAssignmentMatchingOcc(assign, item.userOcc) : true;
          if (matchesOcc) {
            item.taskCount++;
            const isSubmitted = Boolean(assign.hasSubmitted || (assign.statusText && assign.statusText.toLowerCase().includes('submitted')));
            if (isSubmitted) {
              item.submittedCount++;
            } else {
              item.pendingCount++;
            }
          }
        }
      }
    });

    // 5. Scan attendancesData
    attendancesData.forEach(att => {
      if (typeof isAttendanceHidden === 'function' && isAttendanceHidden(att)) return;
      const cid = String(att.courseId || 'general');
      if (cid !== 'general') {
        const item = registerCourse(cid, att.courseCode, att.courseName, att.userOcc);
        if (item) {
          item.attCount++;
          if (!item.userOcc && att.userOcc) item.userOcc = att.userOcc;
        }
      }
    });

    return Array.from(map.values());
  }

  function isActivityForCourse(item, cInfo) {
    if (!item || !cInfo) return false;

    // 1. Strict numeric courseId match
    if (cInfo.courseId && item.courseId && String(cInfo.courseId) !== 'general' && String(item.courseId) !== 'general') {
      if (String(cInfo.courseId) === String(item.courseId)) return true;
      // If both items have different valid course IDs, they belong to different courses!
      return false;
    }

    // 2. Exact course code match (ignoring generic placeholder tokens like 'COURSE', 'ATT', 'GENERAL')
    const genericCodes = new Set(['COURSE', 'ATT', 'GENERAL', 'ANNOUNCEMENT', 'ASSIGNMENT']);
    if (cInfo.courseCode && item.courseCode) {
      const cUpper = cInfo.courseCode.trim().toUpperCase();
      const iUpper = item.courseCode.trim().toUpperCase();
      if (!genericCodes.has(cUpper) && !genericCodes.has(iUpper)) {
        if (cUpper === iUpper) return true;
        const cParts = cUpper.split(/[\/\s,-]+/).map(s => s.trim()).filter(s => s.length >= 4 && !genericCodes.has(s));
        const itemParts = iUpper.split(/[\/\s,-]+/).map(s => s.trim()).filter(s => s.length >= 4 && !genericCodes.has(s));
        if (cParts.length > 0 && itemParts.length > 0 && cParts.some(cp => itemParts.includes(cp))) return true;
      }
    }

    // 3. Fallback match by exact normalized course title (must not be empty or generic)
    if (cInfo.courseName && item.courseName) {
      const cNorm = cInfo.courseName.trim().toLowerCase();
      const iNorm = item.courseName.trim().toLowerCase();
      if (cNorm.length > 3 && cNorm === iNorm) return true;
    }

    return false;
  }

  // ── Unified Swiss Academic Editorial Assignment Card View Model (Variant B · Option 1) ──
  function computeAssignmentCardViewModel(assign) {
    const isSubmitted = Boolean(
      assign.isSubmitted || 
      assign.hasSubmitted || 
      (assign.statusText && /submitted|dihantar/i.test(assign.statusText))
    );

    const rawD = assign.dueDate;
    let d = (rawD instanceof Date) ? rawD : (rawD ? new Date(rawD) : null);
    if (!d || isNaN(d.getTime())) {
      if (typeof resolveAssignmentDate === 'function') {
        d = resolveAssignmentDate(assign);
      }
    }
    if (d && !isNaN(d.getTime()) && typeof popupNormalizeMidnightDeadline === 'function') {
      d = popupNormalizeMidnightDeadline(d);
    }

    const now = new Date();
    const hasValidDate = Boolean(d && !isNaN(d.getTime()));
    const isOverdue = Boolean(!isSubmitted && (assign.isOverdue || (hasValidDate && d.getTime() < now.getTime())));

    // 1. Unified Top Baseline: Course Code / Title · OCC
    const code = popupCleanSingleCourseCode((assign.courseCode || 'TASK').trim());
    const rawName = (assign.courseName || '').trim();
    const cleanName = (typeof popupCleanDisplayCourseName === 'function') ? popupCleanDisplayCourseName(rawName, code) : rawName;
    const headerLeftText = cleanName 
      ? `${code} / ${cleanName.toUpperCase()}`
      : code;

    const rawOcc = assign.userOcc || (assign.courseId && courseOccs[assign.courseId]) || defaultOcc || '';
    const occFormatted = formatOccTag(rawOcc);

    // 2. Assignment Title
    const title = (assign.title || assign.name || 'Assignment').replace(/^(?:Select activity|Bulk edit|Activity)\s+/i, '').trim();

    // 3. Unified Bottom Baseline (Indicator · Token · Timestamp · Inline 28px CTA)
    let dotClass = 'dot-upcoming';
    let tokenClass = 'token-upcoming';
    let tokenText = t('cards', 'upcoming');
    let btnClass = 'btn-assign-normal';
    let btnText = t('cards', 'submit');

    if (isSubmitted) {
      dotClass = 'dot-submitted';
      tokenClass = 'token-submitted';
      tokenText = t('cards', 'submitted');
      btnClass = 'btn-assign-submitted';
      btnText = t('cards', 'submitted');
    } else if (isOverdue) {
      dotClass = 'dot-overdue';
      tokenClass = 'token-overdue';
      let daysOverdue = 1;
      if (hasValidDate) {
        daysOverdue = Math.max(1, Math.round((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
      } else if (assign.timeRemaining) {
        const m = String(assign.timeRemaining).match(/(\d+)\s*d/i);
        if (m) daysOverdue = parseInt(m[1], 10);
      }
      tokenText = t('cards', 'overdueDays', { d: daysOverdue });
      btnClass = 'btn-assign-overdue';
      btnText = t('cards', 'submitLate');
    } else if (hasValidDate) {
      const diffMs = d.getTime() - now.getTime();
      const diffHours = Math.round(diffMs / (1000 * 60 * 60));
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (diffMs <= 0) {
        tokenText = t('cards', 'overdueToday');
        dotClass = 'dot-overdue';
        tokenClass = 'token-overdue';
        btnClass = 'btn-assign-overdue';
        btnText = t('cards', 'submitLate');
      } else if (diffMs < 60 * 60 * 1000) {
        const mins = Math.max(1, Math.round(diffMs / (1000 * 60)));
        tokenText = t('cards', 'leftMin', { m: mins });
        dotClass = 'dot-overdue';
        tokenClass = 'token-overdue';
        btnText = t('cards', 'submit');
      } else if (diffHours <= 24) {
        const h = Math.max(1, diffHours);
        tokenText = t('cards', 'dueInHours', { h });
        dotClass = 'dot-overdue';
        tokenClass = 'token-overdue';
        btnText = t('cards', 'submit');
      } else if (diffDays === 1 || diffHours <= 36) {
        tokenText = t('cards', 'dueTomorrow');
        btnText = t('cards', 'submit');
      } else {
        tokenText = t('cards', 'dueInDays', { d: diffDays });
        btnText = t('cards', 'submit');
      }
    }

    // Format timestamp (e.g., "Wed 28 Oct, 23:00" or Chinese "10月28日 23:00")
    let timestampText = '';
    if (hasValidDate) {
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const mins = String(d.getMinutes()).padStart(2, '0');
      if (currentLang === 'zh') {
        const mon = String(d.getMonth() + 1);
        timestampText = `${mon}月${day}日 ${hours}:${mins}`;
      } else if (currentLang === 'bm') {
        const mon = d.toLocaleDateString('ms-MY', { month: 'short' });
        const wd = d.toLocaleDateString('ms-MY', { weekday: 'short' });
        timestampText = `${wd} ${day} ${mon}, ${hours}:${mins}`;
      } else {
        const wd = d.toLocaleDateString('en-US', { weekday: 'short' });
        const mon = d.toLocaleDateString('en-US', { month: 'short' });
        timestampText = `${wd} ${day} ${mon}, ${hours}:${mins}`;
      }
    } else {
      const rawDue = assign.dueDateStr || assign.timeStr || assign.dateStr || '';
      if (!rawDue || /no\s*deadline|no\s*due\s*date|tiada/i.test(rawDue)) {
        timestampText = t('cards', 'noDeadline');
      } else {
        timestampText = rawDue;
      }
    }

    const submitUrl = assign.viewUrl || assign.url || 'https://spectrum.um.edu.my';
    const dateKey = hasValidDate ? formatDateKey(d) : formatDateKey(now);
    const rawId = assign.id || '';

    let stateClass = '';
    if (isSubmitted) stateClass = 'is-submitted';
    else if (isOverdue) stateClass = 'is-overdue';

    const isTest = (typeof isTestActivity === 'function') ? isTestActivity(assign) : false;
    const isNoticeLike = Boolean(
      assign.isNotice || 
      assign.isTestNotice || 
      String(assign.id || '').startsWith('label_exam_') ||
      assign.statusText === 'Upcoming Test' ||
      (assign.url && String(assign.url).includes('/course/view.php'))
    );

    const hasTestDetails = isTestNoticeOrDetails(assign);

    if (isTest) {
      if (hasTestDetails) {
        btnText = t('cards', 'details', 'Details →');
        btnClass = 'btn-assign-normal btn-assign-details btn-test-details';
      } else {
        // Routine quizzes with NO special test notice/details -> direct View button to module
        btnText = t('cards', 'view', 'View →');
        btnClass = isOverdue ? 'btn-assign-overdue btn-assign-view' : 'btn-assign-normal btn-assign-view';
      }
    } else if (isNoticeLike && !isSubmitted) {
      btnText = t('cards', 'view', 'View →');
      btnClass = isOverdue ? 'btn-assign-overdue btn-assign-view' : 'btn-assign-normal btn-assign-view';
    }

    return {
      rawId,
      dateKey,
      stateClass,
      headerLeftText,
      occFormatted,
      title,
      dotClass,
      tokenClass,
      tokenText,
      timestampText,
      btnClass,
      btnText,
      submitUrl,
      isTest,
      isNoticeLike,
      hasTestDetails,
      // An assignment with a "Your submission" card on the Due page.
      opensCard: !isTest && !isNoticeLike && Boolean(rawId) && !String(rawId).startsWith('quiz_') && SubmissionClient.cmidOf(assign) !== '',
      maybeOcc: (typeof isMaybeOtherOccAssignment === 'function') && isMaybeOtherOccAssignment(assign)
    };
  }

  function isTestNoticeOrDetails(assign) {
    if (!assign) return false;
    const title = String(assign.title || assign.name || '').trim();
    const id = String(assign.id || '');
    const isNotice = Boolean(
      assign.isNotice || 
      assign.isTestNotice || 
      id.startsWith('label_exam_') ||
      assign.statusText === 'Upcoming Test' ||
      (assign.url && String(assign.url).includes('/course/view.php'))
    );
    // Explicit tests / exams / mid-semesters ALWAYS have details modal
    const isExplicitTestTitle = /\b(?:test\s*\d+|mid[\s-]?sem|examination|peperiksaan|ujian\s*\d+|final\s*exam)\b/i.test(title);
    const hasContent = Boolean(
      (assign.contentText && assign.contentText.trim().length > 25) ||
      (assign.contentHtml && assign.contentHtml.trim().length > 30) ||
      (assign.parsedExam && (assign.parsedExam.date || assign.parsedExam.time || assign.parsedExam.venue || assign.parsedExam.format || assign.parsedExam.topic))
    );

    return isExplicitTestTitle || isNotice || hasContent;
  }

  function renderUnifiedAssignmentCardHtml(vm) {
    const isTest = vm && vm.isTest;
    const isNoticeLike = vm && vm.isNoticeLike;
    const hasTestDetails = vm && vm.hasTestDetails;
    const cardScopeClass = isTest ? 'scoped-card-test' : 'scoped-card-assignment';
    const cardTypeClass = isTest ? 'card-test' : 'card-assignment assignment-card';
    const iconBoxClass = isTest ? 'icon-box-test' : 'icon-box-assignment';
    const iconSvg = isTest ? MINI_ICONS.test : MINI_ICONS.assignment;

    return `
      <div class="spectrum-card ${cardTypeClass} scoped-card ${cardScopeClass} ${vm.stateClass}" data-assign-id="${popupEscapeHtml(vm.rawId)}" data-id="${popupEscapeHtml(vm.rawId)}" data-date-key="${popupEscapeHtml(vm.dateKey)}" data-activity-type="${isTest ? 'test' : 'tutorial'}">
        <div class="card-bounded-icon ${iconBoxClass} ${vm.stateClass}">
          ${iconSvg}
        </div>
        <div class="card-content-wrap">
          <div class="assign-row-header">
            <div class="assign-header-left" title="${popupEscapeHtml(vm.headerLeftText)}">${popupEscapeHtml(vm.headerLeftText)}</div>
            <div class="assign-header-right">
              ${vm.occFormatted ? `
                <span class="assign-occ-pill">${popupEscapeHtml(vm.occFormatted)}</span>
              ` : ''}
              <button type="button" class="btn-delete-assignment" data-assign-id="${popupEscapeHtml(vm.rawId)}" title="${popupEscapeHtml(t('cards', 'deleteAssignmentTip', 'Not required for my OCC / Delete assignment'))}" aria-label="Delete assignment">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
              </button>
            </div>
          </div>
          <div class="assign-row-title">
            <span class="assign-title-text" title="${popupEscapeHtml(vm.title)}">${popupEscapeHtml(vm.title)}</span>
            ${vm.maybeOcc ? `<span class="occ-maybe-pill" title="${popupEscapeHtml(t('dueUpdates', 'maybeOcc'))}">⚠ ${popupEscapeHtml(t('dueUpdates', 'maybeOcc'))}</span>` : ''}
          </div>
          <div class="assign-row-footer">
            <div class="assign-footer-left">
              <span class="assign-dot ${vm.dotClass}">●</span>
              <span class="assign-token ${vm.tokenClass}">${popupEscapeHtml(vm.tokenText)}</span>
              ${vm.timestampText ? `
                <span class="assign-footer-sep">·</span>
                <span class="assign-timestamp">${popupEscapeHtml(vm.timestampText)}</span>
              ` : ''}
            </div>
            <div class="assign-footer-right">
              ${isTest && hasTestDetails ? `
                <button type="button" class="btn-assign-action btn-test-details ${vm.btnClass}" data-test-id="${popupEscapeHtml(vm.rawId)}" title="View test details in SPeCTRUM Pro">
                  ${popupEscapeHtml(vm.btnText)}
                </button>
              ` : vm.opensCard ? `
                <button type="button" class="btn-assign-action ${vm.btnClass}" data-open-due-item="${popupEscapeHtml(vm.rawId)}">
                  ${popupEscapeHtml(vm.btnText)}
                </button>
                <a href="${popupEscapeHtml(vm.submitUrl)}" target="_blank" rel="noopener noreferrer" class="btn-assign-action btn-assign-normal btn-assign-ext" title="${popupEscapeHtml(t('dueUpdates', 'openOnSpectrum'))}" aria-label="${popupEscapeHtml(t('dueUpdates', 'openOnSpectrum'))}">↗</a>
              ` : `
                <a href="${popupEscapeHtml(vm.submitUrl)}" target="_blank" class="btn-assign-action ${vm.btnClass}" title="${isNoticeLike ? 'View details in SPeCTRUM' : 'Open in SPeCTRUM'}">
                  ${popupEscapeHtml(vm.btnText)}
                </a>
              `}
            </div>
          </div>
        </div>
      </div>
    `;
  }

    function renderScopedAssignmentCard(assign) {
    const vm = computeAssignmentCardViewModel(assign);
    return renderUnifiedAssignmentCardHtml(vm);
  }

  // ── Unified Swiss Academic Editorial Notice Card View Model ──
  function computeNoticeCardViewModel(ann) {
    if (!ann) return null;
    if (!ann.id) {
      const discId = ann.discussionId || (ann.discussUrl ? ((ann.discussUrl.match(/[?&]d=(\d+)/) || [])[1]) : '');
      ann.id = `ann_${ann.courseId || 'c'}_${discId || (ann.timestamp || Math.random().toString(36).slice(2, 7))}`;
    }

    const d = ann.timestamp ? (ann.timestamp instanceof Date ? ann.timestamp : new Date(ann.timestamp)) : null;
    const dateKey = (d && !isNaN(d.getTime())) ? formatDateKey(d) : formatDateKey(new Date());

    // 1. Top Baseline: Course Code / Title on Left | Date on Right
    const code = popupCleanSingleCourseCode((ann.courseCode || 'NOTICE').trim());
    const rawName = (ann.courseName || '').trim();
    const cleanName = (typeof popupCleanDisplayCourseName === 'function') ? popupCleanDisplayCourseName(rawName, code) : rawName;
    const headerLeftText = cleanName 
      ? `${code} / ${cleanName.toUpperCase()}`
      : code;

    // Date: e.g. "17 OCT 2026"
    let formattedDate = 'ANNOUNCEMENT';
    if (d && !isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const year = d.getFullYear();
      if (currentLang === 'zh') {
        const mon = d.getMonth() + 1;
        formattedDate = `${year}年${mon}月${day}日`;
      } else if (currentLang === 'bm') {
        const mon = d.toLocaleDateString('ms-MY', { month: 'short' }).toUpperCase();
        formattedDate = `${day} ${mon} ${year}`;
      } else {
        const mon = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
        formattedDate = `${day} ${mon} ${year}`;
      }
    } else if (ann.dateStr) {
      formattedDate = ann.dateStr.toUpperCase();
    }

    // 2. Title
    const title = ann.title || 'Notice';

    // 3. Bottom Baseline: Author on Left | Action on Right
    let rawAuthor = ann.author || 'Course Lecturer';
    if (typeof rawAuthor === 'string') {
      rawAuthor = rawAuthor.split(/\r?\n/)[0].trim();
      rawAuthor = rawAuthor.replace(/\s+\d{1,2}\s+[A-Za-z]{3,}\s+\d{4}.*$/, '');
      rawAuthor = rawAuthor.replace(/[•·.\s]+$/, '').trim();
    }
    const author = rawAuthor || 'Course Lecturer';
    const annId = String(ann.id);

    return {
      rawId: annId,
      dateKey,
      headerLeftText,
      formattedDate,
      title,
      author,
      isExamNotice: !!ann.isExamNotice
    };
  }

  function renderUnifiedNoticeCardHtml(vm) {
    if (!vm) return '';
    return `
      <div class="spectrum-card card-notice announcement-card scoped-card scoped-card-notice" data-ann-id="${popupEscapeHtml(vm.rawId)}" data-date-key="${popupEscapeHtml(vm.dateKey)}">
        <div class="card-bounded-icon icon-box-notice">
          ${MINI_ICONS.notice}
        </div>
        <div class="card-content-wrap">
          <div class="notice-row-header">
            <div class="notice-header-left" title="${popupEscapeHtml(vm.headerLeftText)}">${popupEscapeHtml(vm.headerLeftText)}</div>
            <div class="notice-header-right">
              <span class="notice-dot">●</span>
              <span class="notice-date-text">${popupEscapeHtml(vm.formattedDate)}</span>
            </div>
          </div>
          <div class="notice-row-title">
            <span class="notice-title-text" title="${popupEscapeHtml(vm.title)}">${popupEscapeHtml(vm.title)}</span>
          </div>
          <div class="notice-row-footer">
            <div class="notice-footer-left">
              <span class="notice-type-tag">${t('cards', 'notice')}</span>
              ${vm.isExamNotice ? `<span class="notice-exam-badge" style="font-size:10px;font-weight:700;color:#c97a00;background:rgba(201,122,0,0.12);padding:1px 6px;border-radius:4px;border:1px solid rgba(201,122,0,0.25);margin-left:4px;">📝 EXAM</span>` : ''}
              <span class="notice-sep">·</span>
              <span class="notice-author" title="${popupEscapeHtml(vm.author)}">${popupEscapeHtml(vm.author)}</span>
            </div>
            <div class="notice-footer-right">
              <button type="button" class="btn-notice-open btn-open-notice" data-ann-id="${popupEscapeHtml(vm.rawId)}" title="Read Announcement in SPeCTRUM Pro">
                ${t('cards', 'openFull')}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderScopedNoticeCard(ann) {
    const vm = computeNoticeCardViewModel(ann);
    return renderUnifiedNoticeCardHtml(vm);
  }
