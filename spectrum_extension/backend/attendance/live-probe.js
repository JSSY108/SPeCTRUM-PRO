// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Parse live attendance form directly from SPeCTRUM
  async function isSpectrumSsoRedirect() {
    try {
      const probe = await fetchWithTimeout(`${SPECTRUM_ORIGIN}/my/courses.php`, {
        credentials: 'include',
        redirect: 'manual'
      }, 6000);
      return Boolean(probe && probe.type === 'opaqueredirect');
    } catch (e) {
      return false;
    }
  }

  // Same-host test for pages that are read but need not be attendance pages.
  // Returns the absolute URL to fetch, or ''. Fetch the returned string, never the input:
  // an extension page resolves values like "https:other.host/x" differently.
  function spectrumPageUrl(value) {
    try {
      const url = new URL(value, SPECTRUM_ORIGIN);
      if (url.origin !== SPECTRUM_ORIGIN || url.username || url.password) return '';
      return url.href;
    } catch (e) {
      return '';
    }
  }

  // Parse live attendance form directly from SPeCTRUM
  async function parseAttendanceFormDetails(takeUrl) {
    logDiag('Attendance:Submit', `[Form] Fetching live form from: ${takeUrl}`);
    const notSpectrum = 'This attendance link does not point to SPeCTRUM, so it was not opened.';
    const pageUrl = spectrumAttendanceUrl(takeUrl, SPECTRUM_ATT_PAGES);
    if (!pageUrl) throw new Error(notSpectrum);
    let res;
    try {
      res = await fetchWithTimeout(pageUrl, { credentials: 'include' }, 12000);
    } catch (fetchErr) {
      if (await isSpectrumSsoRedirect()) {
        logDiag('Attendance:Submit', '[Form] 🔒 Redirected to SSO login.');
        return { loginRequired: true };
      }
      throw new Error('Unable to reach SPeCTRUM. Please check your internet connection and try again.');
    }
    logDiag('Attendance:Submit', `[Form] HTTP ${res.status}, final URL: ${res.url}`);

    if (!res.ok) throw new Error(`HTTP ${res.status} when fetching attendance form.`);
    const html = await res.text();

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // Genuine login check:
    // Only flag loginRequired if final URL is explicitly login/index.php, OR if page has login inputs and NO attendance elements!
    const isLoginUrl = res.url.includes('/login/index.php') || res.url.includes('microsoftonline.com');
    const hasLoginInputs = doc.querySelector('#page-login-index, form#login, input#username') != null;
    const hasAttendanceElements = doc.querySelector('form[action*="attendance.php"], form.mform, input[name="status"], input[name="sessid"]') != null;

    if (isLoginUrl || (hasLoginInputs && !hasAttendanceElements)) {
      logDiag('Attendance:Submit', `[Form] 🔒 User is NOT logged in. Redirected to: ${res.url}`);
      return { loginRequired: true };
    }
    if (!spectrumAttendanceUrl(res.url, SPECTRUM_ATT_PAGES)) throw new Error(notSpectrum);

    let form = doc.querySelector('form[action*="attendance.php"], form[action*="take.php"], form.mform');
    if (!form || !form.querySelector('input[name="status"]')) {
      const statusForm = Array.from(doc.querySelectorAll('form')).find(f => f.querySelector('input[name="status"]'));
      if (statusForm) form = statusForm;
    }

    if (!form || !doc.querySelector('input[name="status"]')) {
      // Check if page has a link to submit attendance (e.g. if takeUrl was view.php)
      const nestedTakes = Array.from(doc.querySelectorAll('a[href*="attendance.php?sessid="], a[href*="take.php?sessid="], a.takeattendance'));
      if (nestedTakes.length) {
        // Skip links that are not SPeCTRUM attendance pages and use the first one that is.
        const nestedUrl = nestedTakes
          .map(a => spectrumAttendanceUrl(a.getAttribute('href') || a.href, SPECTRUM_ATT_FORM_PAGES))
          .find(Boolean);
        if (!nestedUrl) return { formNotFound: true, html };
        logDiag('Attendance:Submit', `[Form] Following nested take attendance link: ${nestedUrl}`);
        return parseAttendanceFormDetails(nestedUrl);
      }
      logDiag('Attendance:Submit', `[Form] ⚠️ No attendance form found in HTML. Title: "${doc.title}"`);
      return { formNotFound: true, html };
    }

    const formAction = spectrumAttendanceUrl(form.getAttribute('action') || pageUrl, SPECTRUM_ATT_FORM_PAGES);
    if (!formAction) return { formNotFound: true, html };

    const hasPasswordInput = form.querySelector('input[type="password"], input[name="studentpassword"], input[name="password"], input[name="qrpass"]') != null;

    // Extract all hidden inputs (including _qf__..., sessid, sesskey, mform_..., instance, etc.)
    const fields = {};
    form.querySelectorAll('input[type="hidden"]').forEach(inp => {
      if (inp.name && inp.value !== undefined) {
        fields[inp.name] = inp.value;
      }
    });

    // Ensure _qf__ token is present if not already matched
    if (!Object.keys(fields).some(k => k.startsWith('_qf__'))) {
      fields['_qf__mod_attendance_student_attendance_form'] = '1';
    }

    // Find radio option for "Present" / "Hadir"
    const radios = Array.from(form.querySelectorAll('input[type="radio"][name="status"]'));
    let presentValue = '';

    for (const r of radios) {
      let labelText = '';
      if (r.id) {
        const lbl = form.querySelector(`label[for="${r.id}"]`) || doc.querySelector(`label[for="${r.id}"]`);
        if (lbl) labelText += ' ' + (lbl.textContent || lbl.innerText || '');
      }
      const container = r.closest('.form-check, .fitem, tr, td, div');
      if (container) labelText += ' ' + (container.textContent || container.innerText || '');

      if (/present|hadir|\b[PH]\b/i.test(labelText)) {
        presentValue = r.value;
        break;
      }
    }

    if (!presentValue && radios.length > 0) {
      // Standard Moodle attendance always orders Present as the first status radio
      presentValue = radios[0].value;
    }

    fields['status'] = presentValue;
    fields['mform_isexpanded_id_general'] = '1';
    fields['submitbutton'] = 'Save changes';

    logDiag('Attendance:Submit', `[Form] Parsed successfully: action="${formAction}", status="${presentValue}", fields count=${Object.keys(fields).length}, PIN needed=${hasPasswordInput}`);

    return {
      formAction,
      fields,
      hasPasswordInput,
      presentValue,
      sessid: fields['sessid'] || (pageUrl.match(/sessid=(\d+)/) || [])[1] || ''
    };
  }

  // Helper: Populate Course dropdown for Attendance Filter Deck
  function popupPopulateAttendanceCourseFilterOptions() {
    if (!selAttFilterCourse) return;
    const currentVal = selAttFilterCourse.value || currentAttCourseFilter || 'all';

    const courses = [];
    const seenCids = new Set();

    (coursesData || []).forEach(c => {
      const cid = String(c.id);
      if (cid && !seenCids.has(cid)) {
        seenCids.add(cid);
        courses.push({ id: cid, code: c.code || '', name: c.name || '' });
      }
    });

    (attendancesData || []).forEach(a => {
      const cid = String(a.courseId);
      if (cid && !seenCids.has(cid)) {
        seenCids.add(cid);
        courses.push({ id: cid, code: a.courseCode || '', name: a.courseName || '' });
      }
    });

    courses.sort((a, b) => (a.code || '').localeCompare(b.code || ''));

    let optionsHtml = '<option value="all">All Enrolled Courses</option>';
    courses.forEach(c => {
      const cleanName = popupCleanDisplayCourseName(c.name, c.code);
      const label = c.code ? `[${popupEscapeHtml(c.code)}]${cleanName ? ` ${popupEscapeHtml(cleanName)}` : ''}` : popupEscapeHtml(cleanName || c.name || `Course ${c.id}`);
      optionsHtml += `<option value="${popupEscapeHtml(c.id)}">${label}</option>`;
    });

    selAttFilterCourse.innerHTML = optionsHtml;
    if (seenCids.has(currentVal)) {
      selAttFilterCourse.value = currentVal;
    } else {
      selAttFilterCourse.value = 'all';
      currentAttCourseFilter = 'all';
    }
  }

  // Fast Real-Time Live Session Probe on SPeCTRUM
  async function probeCourseAttendanceLive(courseId, attUrl, userOcc) {
    const startTime = performance.now();
    const origin = SPECTRUM_ORIGIN;
    const rawUrl = attUrl || `${origin}/mod/attendance/index.php?id=${courseId}`;
    logDiag('Attendance:Probe', `▶ [CID: ${courseId}] Probing live SPeCTRUM page: ${rawUrl}`);
    const notSpectrum = 'This attendance link does not point to SPeCTRUM, so it was not opened.';
    const targetUrl = spectrumPageUrl(rawUrl);
    if (!targetUrl) return { error: notSpectrum, refused: true };

    try {
      const res = await fetchWithTimeout(targetUrl, { credentials: 'include' }, 10000);
      const fetchElapsed = Math.round(performance.now() - startTime);
      logDiag('Attendance:Probe', `[CID: ${courseId}] Live fetch HTTP ${res.status} in ${fetchElapsed}ms (Final URL: ${res.url})`);

      if (!res.ok || res.url.includes('/login/') || res.url.includes('microsoftonline.com')) {
        logDiag('Attendance:Probe', `[CID: ${courseId}] 🔒 User is NOT logged in or session expired. Redirected to: ${res.url}`);
        return { loginRequired: true };
      }
      if (!spectrumPageUrl(res.url)) return { error: notSpectrum, refused: true };

      const html = await res.text();
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<base href="${origin}/mod/attendance/">${html}`, 'text/html');

      // 1. Check if an active "Submit attendance" / "Hantar Kehadiran" / take.php link exists right now
      let takeEl = null;
      const allAnchors = Array.from(doc.querySelectorAll('a'));
      for (const a of allAnchors) {
        const href = a.getAttribute('href') || a.href || '';
        const text = (a.textContent || '').trim();
        const isTakeHref = /(?:attendance|take)\.php\?.*sessid=\d+/i.test(href) && !/view\.php/i.test(href);
        const hasTakeText = /submit attendance|hantar kehadiran|rekod kehadiran|take attendance/i.test(text);
        const hasTakeClass = a.classList.contains('takeattendance');

        if (isTakeHref && (hasTakeText || hasTakeClass) && spectrumAttendanceUrl(href, SPECTRUM_ATT_FORM_PAGES)) {
          takeEl = a;
          break;
        }
      }

      // 2. Also inspect the attendance sessions table to check if student was already marked Present for today
      const todayStr = formatDateKey(new Date());
      let alreadyPresent = false;
      const rows = doc.querySelectorAll('table.userattendance tr, table.generaltable tr, table tr');
      for (const r of rows) {
        const txt = (r.textContent || '').trim();
        if (txt.includes(todayStr) || /today/i.test(txt)) {
          if (/present|hadir|2\s*\/\s*2|100%/i.test(txt)) {
            alreadyPresent = true;
            logDiag('Attendance:Probe', `[CID: ${courseId}] Live session table confirms already marked Present for today (${todayStr})`);
            break;
          }
        }
      }

      const fullTakeUrl = takeEl ? spectrumAttendanceUrl(takeEl.getAttribute('href') || takeEl.href, SPECTRUM_ATT_FORM_PAGES) : '';

      const totalElapsed = Math.round(performance.now() - startTime);
      logDiag('Attendance:Probe', `[CID: ${courseId}] Probe result in ${totalElapsed}ms: activeSession=${Boolean(fullTakeUrl)}, alreadyPresent=${alreadyPresent}, takeUrl="${fullTakeUrl}"`);

      return {
        hasActiveSession: Boolean(fullTakeUrl),
        takeUrl: fullTakeUrl,
        alreadyPresent,
        html
      };
    } catch (err) {
      const elapsed = Math.round(performance.now() - startTime);
      if (await isSpectrumSsoRedirect()) {
        logDiag('Attendance:Probe', `[CID: ${courseId}] 🔒 Redirected to SSO login after ${elapsed}ms.`);
        return { loginRequired: true };
      }
      logDiag('Attendance:Probe', `❌ [CID: ${courseId}] Probe exception in ${elapsed}ms: ${err?.message || err}`);
      return { error: err?.message || String(err) };
    }
  }

  // Targeted Single-Course Attendance Sync (Instant Performance: ~400ms instead of 30s!)
  async function syncSingleCourseAttendance(courseId, options = {}) {
    const startTime = performance.now();
    const cId = String(courseId);
    const knownCourse = (coursesData || []).find(c => String(c.id) === cId) || {};
    const existingAtt = (attendancesData || []).find(a => String(a.courseId) === cId);
    const courseCode = options.courseCode || knownCourse.code || existingAtt?.courseCode || 'Course';
    const courseName = options.courseName || knownCourse.name || existingAtt?.courseName || '';
    const userOcc = options.userOcc || courseOccs[cId] || defaultOcc || '';
    const dateFilter = options.dateFilter || currentAttDateFilter || 'all';
    const customDate = options.customDate || currentAttCustomDate || '';
    const timeFilter = options.timeFilter || currentAttStatusFilter || 'all';

    logDiag('Attendance:SingleSync', `▶ [${courseCode}] Targeted single-course sync initiated. CID: ${cId}, Filters: { date: "${dateFilter}", customDate: "${customDate}", status: "${timeFilter}", userOcc: "${userOcc}" }`);

    try {
      const freshAtt = await fetchCourseAttendance(cId, courseCode, courseName, userOcc, 0);
      const elapsed = Math.round(performance.now() - startTime);

      if (freshAtt) {
        const freshItems = Array.isArray(freshAtt) ? freshAtt : [freshAtt];

        // Replace old records for this course with fresh records
        const otherCoursesAtt = attendancesData.filter(a => String(a.courseId) !== cId);
        attendancesData = sanitizeAttendances([...otherCoursesAtt, ...freshItems]);

        await chrome.storage.local.set({
          cachedAttendances: attendancesData,
          cachedAttendancesTime: Date.now()
        });

        popupRenderAttendanceList();
        renderTimelineVisualizer();
        updateKpiCards();

        const totalSessions = freshItems.reduce((acc, a) => acc + (a.sessions?.length || 0), 0);
        const activeCount = freshItems.filter(a => a.activeSession != null).length;
        const statsStr = freshItems.map(a => a.pastStats ? `${a.pastStats.percentage}%` : null).filter(Boolean).join(', ');

        logDiag('Attendance:SingleSync', `✅ [${courseCode}] Targeted sync complete in ${elapsed}ms! Sessions: ${totalSessions}, Active now: ${activeCount}, Stats: [${statsStr || 'None'}]`);
        logDiag('Attendance:Perf', `⚡ Single course sync for [${courseCode}] finished in ${elapsed}ms. (Processed 1 course instead of ${coursesData.length || 'all'}).`);

        return { success: true, elapsed, items: freshItems };
      } else {
        logDiag('Attendance:SingleSync', `⚠️ [${courseCode}] Targeted sync returned 0 attendance items in ${elapsed}ms.`);
        return { success: false, elapsed, error: 'No attendance activities found or accessible' };
      }
    } catch (err) {
      const elapsed = Math.round(performance.now() - startTime);
      logDiag('Attendance:SingleSync', `❌ [${courseCode}] Error in targeted sync (${elapsed}ms): ${err?.message || err}`);
      return { success: false, elapsed, error: err?.message || String(err) };
    }
  }

  // Fast Attendance-Only Rescan Across All Courses (Skip Notices & Assignments)
  async function syncAllCoursesAttendanceFast() {
    const startTime = performance.now();
    const coursesToScan = filterCoursesByScope(coursesData, courseScope);
    logDiag('Attendance:FastScan', `▶ Starting attendance-only fast rescan across ${coursesToScan.length} courses...`);

    const allFresh = [];
    const batchSize = 3;

    for (let i = 0; i < coursesToScan.length; i += batchSize) {
      const batch = coursesToScan.slice(i, i + batchSize);
      const results = await Promise.allSettled(batch.map(async (course) => {
        const courseId = String(course.id);
        const userOcc = courseOccs[courseId] || defaultOcc || '';
        return fetchCourseAttendance(courseId, course.code, course.name, userOcc, 0);
      }));

      results.forEach(res => {
        if (res.status === 'fulfilled' && res.value) {
          if (Array.isArray(res.value)) allFresh.push(...res.value);
          else allFresh.push(res.value);
        }
      });
    }

    if (allFresh.length > 0) {
      attendancesData = sanitizeAttendances(allFresh);
      await chrome.storage.local.set({ cachedAttendances: attendancesData, cachedAttendancesTime: Date.now() });
      logDiag('Attendance:FastScan', `Updated attendancesData with ${attendancesData.length} activities (${attendancesData.reduce((acc, a) => acc + (a.sessions?.length || 0), 0)} total sessions).`);
      popupRenderAttendanceList();
      renderTimelineVisualizer();
      updateKpiCards();
    }

    const elapsed = Math.round(performance.now() - startTime);
    logDiag('Attendance:FastScan', `✅ Fast attendance scan finished in ${elapsed}ms. Total items: ${allFresh.length}`);
  }

  // Direct 1-Click Attendance Take Handler (No website navigation required!)
  async function handleDirectAttendanceTake(btn) {
    if (!btn || btn.disabled) return;
    const startTime = performance.now();
    const attId = btn.dataset.attId;
    const cardId = btn.dataset.cardId;
    const courseId = btn.dataset.courseId;
    const courseCode = btn.dataset.courseCode || 'Course';
    const courseName = btn.dataset.courseName || '';
    const attUrl = btn.dataset.attUrl;
    const subType = btn.dataset.subType;

    logDiag('Attendance:Take', `▶ [${courseCode}] Real-time 1-click take triggered by user on card "${cardId || attId}"`);

    const origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" style="width:11px;height:11px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:4px;"></span> Checking...`;

    try {
      let att = findAttendanceForButton(btn);

      // 1. If att already has activeSession from cache
      if (att && att.activeSession) {
        logDiag('Attendance:Take', `[${courseCode}] Using existing activeSession (takeUrl: ${att.activeSession.takeUrl})`);
        if (att.activeSession.requiresPassword) {
          btn.innerHTML = origHtml;
          btn.disabled = false;
          openPinModal(att);
          return;
        }
        btn.innerHTML = `<span class="spinner" style="width:11px;height:11px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:4px;"></span> Submitting...`;
        const ok = await submitCourseAttendance(att, '', btn);
        if (ok) {
          btn.innerHTML = '✔ Present';
          btn.style.background = 'var(--signal-attendance)';
          btn.style.color = '#fff';
        } else {
          btn.innerHTML = origHtml;
          btn.disabled = false;
        }
        return;
      }

      // 2. Real-time live probe on SPeCTRUM for this course
      const userOcc = att?.userOcc || courseOccs[courseId] || defaultOcc || '';
      const probeRes = await probeCourseAttendanceLive(courseId, attUrl, userOcc);

      if (probeRes.loginRequired) {
        btn.innerHTML = origHtml;
        btn.disabled = false;
        alert('SPeCTRUM session expired. Please log in to SPeCTRUM first.');
        chrome.tabs.create({ url: 'https://spectrum.um.edu.my/login/index.php' });
        return;
      }

      // A refused address is not the same as "no session open yet".
      if (probeRes.refused) {
        btn.innerHTML = origHtml;
        btn.disabled = false;
        alert(probeRes.error);
        return;
      }

      if (probeRes.alreadyPresent) {
        const elapsed = Math.round(performance.now() - startTime);
        logDiag('Attendance:Take', `[${courseCode}] Live page confirms student is ALREADY RECORDED as Present! (${elapsed}ms)`);
        btn.innerHTML = '✔ Present';
        btn.style.background = 'var(--signal-attendance)';
        btn.style.color = '#fff';
        if (att) {
          att.lastRecordedStatus = 'Present';
          att.activeSession = null;
        }
        popupDebounceSaveCache();
        popupRenderAttendanceList();
        // Quick auto-sync in background to pull latest official percentages
        syncSingleCourseAttendance(courseId, { courseCode, courseName });
        return;
      }

      if (probeRes.hasActiveSession && probeRes.takeUrl) {
        logDiag('Attendance:Take', `[${courseCode}] Active attendance session discovered! Parsing form fields...`);
        const parsed = await parseAttendanceFormDetails(probeRes.takeUrl);

        const targetAtt = att || {
          id: attId || `att_${courseId}`,
          courseId,
          courseCode,
          courseName,
          subType: subType || '',
          attUrl: probeRes.takeUrl
        };

        targetAtt.activeSession = {
          takeUrl: probeRes.takeUrl,
          sesskey: parsed.fields ? parsed.fields['sesskey'] : '',
          presentStatusId: parsed.presentValue || '',
          desc: 'Class Session',
          time: 'Active now',
          requiresPassword: parsed.hasPasswordInput
        };

        if (parsed.hasPasswordInput) {
          logDiag('Attendance:Take', `[${courseCode}] Session requires PIN. Opening PIN modal.`);
          btn.innerHTML = origHtml;
          btn.disabled = false;
          openPinModal(targetAtt);
          return;
        }

        // No password needed: Submit attendance immediately!
        btn.innerHTML = `<span class="spinner" style="width:11px;height:11px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:4px;"></span> Submitting...`;
        const ok = await submitCourseAttendance(targetAtt, '', btn);
        if (ok) {
          btn.innerHTML = '✔ Present';
          btn.style.background = 'var(--signal-attendance)';
          btn.style.color = '#fff';
        } else {
          btn.innerHTML = origHtml;
          btn.disabled = false;
        }
        return;
      }

      // 3. No active session open right now on SPeCTRUM
      const elapsed = Math.round(performance.now() - startTime);
      logDiag('Attendance:Take', `[${courseCode}] Probed live SPeCTRUM page in ${elapsed}ms: No active attendance session open yet.`);
      btn.innerHTML = '⏳ Not Open Yet';
      btn.style.background = 'var(--bg-subtle)';
      btn.style.color = 'var(--text-muted)';
      setTimeout(() => {
        btn.innerHTML = origHtml;
        btn.style.background = '';
        btn.style.color = '';
        btn.disabled = false;
      }, 2800);

      alert(`ℹ️ No active attendance session is open for ${courseCode} on SPeCTRUM right now.\n\nIf class has started, your lecturer may unlock it shortly. You can also click 'SPeCTRUM ↗' to view the attendance page directly.`);

    } catch (err) {
      logDiag('Attendance:Take', `❌ Error in handleDirectAttendanceTake: ${err?.message || err}`);
      btn.innerHTML = origHtml;
      btn.disabled = false;
      alert(`Error checking attendance: ${err.message}`);
    }
  }

  // Update Live Auto-Attendance Daemon Status in Attendance Sub-Tab & Full-Tab Header
  async function updateAttendanceDaemonStatus() {
    const dots = [document.getElementById('att-daemon-dot'), document.getElementById('fulltab-daemon-dot')].filter(Boolean);
    const labels = [document.getElementById('att-daemon-label'), document.getElementById('fulltab-daemon-label')].filter(Boolean);
    const times = [document.getElementById('att-daemon-time'), document.getElementById('fulltab-daemon-time')].filter(Boolean);
    const btns = [document.getElementById('btn-quick-auto-take'), document.getElementById('btn-fulltab-quick-auto-take')].filter(Boolean);
    const btnTexts = [document.getElementById('btn-quick-auto-take-text'), document.getElementById('btn-fulltab-quick-auto-take-text')].filter(Boolean);

    if (dots.length === 0 && labels.length === 0) return;

    try {
      const stored = await chrome.storage.local.get({
        autoAttendanceEnabled: false,
        autoAttendanceInterval: 240,
        lastAttendanceCheckTime: 0,
        nextAttendanceCheckAt: 0
      });

      const isEnabled = stored.autoAttendanceEnabled === true;
      const lastCheck = stored.lastAttendanceCheckTime || 0;
      const nextCheck = stored.nextAttendanceCheckAt || 0;

      if (!isEnabled) {
        dots.forEach(d => d.className = d.id.includes('fulltab') ? 'fulltab-daemon-dot disabled' : 'att-daemon-dot disabled');
        labels.forEach(l => l.textContent = 'Auto-Attendance: DISABLED');
        times.forEach(t => t.textContent = '· Off in Preferences');
      } else {
        dots.forEach(d => d.className = d.id.includes('fulltab') ? 'fulltab-daemon-dot' : 'att-daemon-dot');
        labels.forEach(l => l.textContent = 'Auto-Attendance: ACTIVE');
        const summary = stored.lastAttendanceCheckSummary;
        times.forEach(t => {
          const nextNote = nextCheck > Date.now() ? ` · Next ${formatClock(nextCheck)}` : '';
          if (lastCheck > 0) {
            let note = '';
            if (summary && summary.newlySubmitted > 0) {
              note = ` (${summary.newlySubmitted} auto-marked)`;
            }
            t.textContent = `· Checked ${formatTimeAgo(lastCheck)}${note}${nextNote}`;
          } else {
            t.textContent = nextCheck > Date.now() ? `· Next ${formatClock(nextCheck)}` : '· Scheduled';
          }
        });
      }

      // Check if there are active open sessions right now
      const openSessions = (attendancesData || []).filter(a => a.activeSession != null);
      btns.forEach(btn => {
        if (openSessions.length > 0) {
          btn.classList.add('has-open');
        } else {
          btn.classList.remove('has-open');
        }
      });
      btnTexts.forEach(btnText => {
        if (openSessions.length > 0) {
          btnText.textContent = `⚡ Auto-Take (${openSessions.length} Open)`;
        } else {
          btnText.textContent = 'Auto-Take Now';
        }
      });
    } catch (e) {}
  }
