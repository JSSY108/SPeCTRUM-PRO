// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // ACADEMIC WEEKLY TIMETABLE MODE & EXPORT SYSTEM (Spec 5.0)
  // Modularized into ./modules/timetable.js (loaded via popup.html)

  function createCourseTreeShell(c) {
    const rawName = (c.name || '').replace(/[\r\n\t]+/g, ' ').replace(/^Course name\s*/i, '').trim();
    const codeMatch = rawName.match(/^[A-Z]{2,4}\d{4}/);
    const code = popupCleanSingleCourseCode(codeMatch ? codeMatch[0] : (c.code || `Course ${c.id}`));
    const cleanTitle = popupCleanDisplayCourseName(rawName, code);
    return {
      id: String(c.id),
      name: rawName || c.name,
      code: code,
      title: cleanTitle || rawName || c.name,
      url: c.url,
      sections: [],
      announcements: [],
      checked: true,
      expanded: false,
      loaded: false,
      isInProgress: Boolean(c.isInProgress),
      isPast: Boolean(c.isPast)
    };
  }

  function filterCoursesByScope(courses, scope = 'active') {
    if (!courses || !Array.isArray(courses)) return [];
    if (scope === 'all') return courses;

    // First find the latest academic session year (e.g. 2025/2026 or 2026/2027)
    let maxYear = 0;
    courses.forEach(c => {
      const m = (c.name || '').match(/20(\d{2})\/20(\d{2})/);
      if (m) {
        const yr = parseInt(m[2], 10);
        if (yr > maxYear) maxYear = yr;
      }
    });

    // Active filter:
    // 1. Exclude courses marked explicitly isPast
    // 2. If a course has a session year tag, check if it matches the latest academic year
    // 3. If a course has NO session year tag (e.g. "WIA2001/WIB2001 DATABASE"), include it as an active semester course
    const activeCourses = courses.filter(c => {
      if (c.isInProgress) return true;
      if (c.isPast) return false;
      const m = (c.name || '').match(/20(\d{2})\/20(\d{2})/);
      if (m) {
        return maxYear > 0 ? (parseInt(m[2], 10) === maxYear) : true;
      }
      return true;
    });

    logDiag('Courses:Scope', `Scope "${scope}": filtered ${courses.length} courses to ${activeCourses.length} (maxYear: ${maxYear})`);
    return activeCourses.length > 0 ? activeCourses : courses;
  }

  function getKnownCoursesList() {
    const isRealCourse = c => c && c.id && /^\d+$/.test(String(c.id));
    const map = new Map();
    if (Array.isArray(coursesData)) {
      coursesData.filter(isRealCourse).forEach(c => {
        map.set(String(c.id), { id: String(c.id), code: c.code || `Course ${c.id}`, title: c.title || c.name || '' });
      });
    }
    if (Array.isArray(allCoursesDiscovered)) {
      const scoped = (courseScope === 'active') ? filterCoursesByScope(allCoursesDiscovered, 'active') : allCoursesDiscovered;
      scoped.filter(isRealCourse).forEach(c => {
        if (!map.has(String(c.id))) {
          const shell = createCourseTreeShell(c);
          map.set(String(c.id), { id: String(c.id), code: shell.code, title: shell.title || shell.name || '' });
        }
      });
    }
    if (Array.isArray(attendancesData)) {
      attendancesData.filter(a => a && a.courseId && /^\d+$/.test(String(a.courseId))).forEach(a => {
        if (!map.has(String(a.courseId))) {
          map.set(String(a.courseId), { id: String(a.courseId), code: a.courseCode || `Course ${a.courseId}`, title: a.courseName || a.courseCode || '' });
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  }

  // ── SPeCTRUM Authentication & Login Management ──
  async function popupOpenSpectrumLogin() {
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
        const tabs = await chrome.tabs.query({ url: ['https://spectrum.um.edu.my/*'] });
        const existingTab = tabs.find(t => t.url && t.url.includes('spectrum.um.edu.my'));
        if (existingTab && existingTab.id) {
          await chrome.tabs.update(existingTab.id, { active: true });
          if (existingTab.windowId && chrome.windows) {
            try { await chrome.windows.update(existingTab.windowId, { focused: true }); } catch (wErr) {}
          }
          return existingTab;
        }
        if (chrome.tabs.create) {
          return await chrome.tabs.create({ url: 'https://spectrum.um.edu.my/login/index.php' });
        }
      }
      window.open('https://spectrum.um.edu.my/login/index.php', '_blank');
    } catch (err) {
      window.open('https://spectrum.um.edu.my/login/index.php', '_blank');
    }
  }

  async function popupCheckAndAutoSyncIfLoggedIn() {
    if (isVerifyingLogin || isSyncingActivities) return false;
    try {
      const consentStore = await chrome.storage.local.get({ privacyConsentAccepted: false });
      if (!consentStore || !consentStore.privacyConsentAccepted) return false;
    } catch (e) {
      return false;
    }
    isVerifyingLogin = true;
    try {
      const specTab = await popupFindSpectrumTab();
      if (!specTab || !specTab.url) return false;
      if (specTab.url.includes('/login/') || specTab.url.includes('login.microsoftonline.com')) {
        return false;
      }

      // Check MoodleSession cookie if chrome.cookies is accessible
      if (typeof chrome !== 'undefined' && chrome.cookies) {
        try {
          const cookie = await chrome.cookies.get({ url: 'https://spectrum.um.edu.my', name: 'MoodleSession' });
          if (!cookie || !cookie.value) return false;
        } catch (cErr) {}
      }

      // Verify session probe via fetch
      let isAuthed = false;
      try {
        const probe = await fetchWithTimeout('https://spectrum.um.edu.my/my/courses.php', {
          credentials: 'include',
          redirect: 'manual'
        }, 5000);
        if (probe && probe.status === 200 && probe.type !== 'opaqueredirect') {
          isAuthed = true;
        }
      } catch (fErr) {
        try {
          const fullRes = await fetchWithTimeout('https://spectrum.um.edu.my/my/courses.php', {
            credentials: 'include'
          }, 5000);
          if (fullRes && fullRes.status === 200 && !fullRes.url.includes('/login/') && !fullRes.url.includes('microsoftonline.com')) {
            isAuthed = true;
          }
        } catch (e2) {}
      }

      if (isAuthed) {
        logDiag('Auth:Watcher', '✔ SPeCTRUM login verified! Dismissing login prompt and starting auto-sync...');
        popupStopAutoLoginWatcher();
        popupHideLoginPrompt();

        const statusIndicatorEl = document.getElementById('connection-status');
        if (statusIndicatorEl) {
          const textEl = document.getElementById('status-indicator-text');
          if (textEl) {
            textEl.textContent = 'Connected to UM SPeCTRUM';
          } else {
            statusIndicatorEl.className = 'status-indicator ready';
            statusIndicatorEl.innerHTML = '<span class="dot"></span> <span id="status-text">Connected</span>';
          }
        }

        if (!isSyncingActivities) {
          await refreshActivities(true);
        }
        return true;
      }
    } catch (err) {
      logDiag('Auth:Watcher', `Login watch error: ${err?.message || err}`);
    } finally {
      isVerifyingLogin = false;
    }
    return false;
  }
