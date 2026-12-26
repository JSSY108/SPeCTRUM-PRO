// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.


  // ========================================================
  // About SPeCTRUM PRO & Developer Modal Logic
  // ========================================================
  function initAboutModal() {
    const btnAboutApp = document.getElementById('btn-about-app');
    const btnAboutAppPopup = document.getElementById('btn-about-app-popup');
    const aboutModal = document.getElementById('about-app-modal');
    const btnCloseAboutModal = document.getElementById('btn-close-about-modal');
    const btnDismissAboutModal = document.getElementById('btn-dismiss-about-modal');
    const btnAboutStoreReview = document.getElementById('btn-about-store-review');
    const aboutStoreTitle = document.getElementById('about-store-title');
    const aboutStoreSub = document.getElementById('about-store-sub');
    const btnAboutTipjar = document.getElementById('btn-about-tipjar');
    const aboutDuitnowSection = document.getElementById('about-duitnow-section');
    const aboutTipjarChevron = document.getElementById('about-tipjar-chevron');

    const versionBadge = document.getElementById('about-version-badge');
    if (versionBadge && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) {
      const ver = chrome.runtime.getManifest()?.version;
      if (ver) versionBadge.textContent = `v${ver} · Production`;
    }

    // Browser detection for Chrome Web Store vs Microsoft Edge Add-ons
    const isEdge = /Edg\//i.test(navigator.userAgent);
    if (isEdge) {
      if (aboutStoreTitle) aboutStoreTitle.textContent = 'Review on Edge Add-ons';
      if (aboutStoreSub) aboutStoreSub.textContent = 'Help fellow Edge coursemates discover SPeCTRUM PRO';
      if (btnAboutStoreReview) btnAboutStoreReview.href = 'https://microsoftedge.microsoft.com/addons/detail/spectrum-pro-um-academi/kpbmlllpkalieokkmlmjdoaelhcijoil';
    } else {
      if (aboutStoreTitle) aboutStoreTitle.textContent = 'Review on Chrome Web Store';
      if (aboutStoreSub) aboutStoreSub.textContent = 'Help fellow UM students discover this extension';
      if (btnAboutStoreReview) {
        btnAboutStoreReview.href = 'https://chromewebstore.google.com/detail/spectrum-pro-um-academic/conffhhlhmcjidpadnnmbjcihapfecgn';
      }
    }

    function openAboutModal() {
      if (!aboutModal) return;
      aboutModal.style.display = 'flex';
    }

    function closeAboutModal() {
      if (!aboutModal) return;
      aboutModal.style.display = 'none';
      if (aboutDuitnowSection) aboutDuitnowSection.style.display = 'none';
      if (aboutTipjarChevron) aboutTipjarChevron.textContent = '▼';
    }

    if (btnAboutApp) btnAboutApp.addEventListener('click', openAboutModal);
    if (btnAboutAppPopup) btnAboutAppPopup.addEventListener('click', openAboutModal);
    if (btnCloseAboutModal) btnCloseAboutModal.addEventListener('click', closeAboutModal);
    if (btnDismissAboutModal) btnDismissAboutModal.addEventListener('click', closeAboutModal);

    if (aboutModal) {
      aboutModal.addEventListener('click', (e) => {
        if (e.target === aboutModal) closeAboutModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && aboutModal && aboutModal.style.display === 'flex') {
        closeAboutModal();
      }
    });

    if (btnAboutTipjar) {
      btnAboutTipjar.addEventListener('click', () => {
        if (aboutDuitnowSection) {
          const isHidden = aboutDuitnowSection.style.display === 'none';
          aboutDuitnowSection.style.display = isHidden ? 'block' : 'none';
          if (aboutTipjarChevron) aboutTipjarChevron.textContent = isHidden ? '▲' : '▼';
        }
      });
    }
  }

  // Helper to get category tag badge for course (e.g. COMP, MATH, SE, APP)
  function popupGetCourseCategoryTag(code = '', title = '') {
    const c = (code + ' ' + title).toUpperCase();
    if (c.includes('PROBABILITY') || c.includes('STATISTICS') || c.includes('CALCULUS') || c.includes('MATHEMATIC') || c.includes('DISCRETE')) return 'MATH';
    if (c.includes('MOBILE') || c.includes('APPLICATION') || c.includes('APP')) return 'APP';
    if (c.includes('SYSTEMS ANALYSIS') || c.includes('SOFTWARE') || c.includes('REQUIREMENT') || c.includes('TESTING') || c.includes('DESIGN')) return 'SE';
    if (c.includes('DATABASE') || c.includes('DATA MODEL') || c.includes('SQL')) return 'COMP';
    if (c.includes('INTELLIGENCE') || c.includes('MACHINE LEARNING') || c.includes('NEURAL') || c.includes('NLP')) return 'AI';
    if (c.includes('NETWORK') || c.includes('SECURITY') || c.includes('OPERATING')) return 'SYS';
    if (c.includes('DATA SCIENCE') || c.includes('BIG DATA') || c.includes('ANALYTICS')) return 'DATA';
    if (code.toUpperCase().includes('WIC')) return 'AI';
    if (code.toUpperCase().includes('WIB')) return 'SE';
    if (code.toUpperCase().includes('WID')) return 'DATA';
    if (code.toUpperCase().includes('WIA')) return 'COMP';
    return 'CORE';
  }

  // Preferences OCC Table Render (Aggregates from all course caches & overrides)
  function popupRenderOccPreferencesTable() {
    if (!occCoursesTable) return;

    const map = new Map();
    if (Array.isArray(coursesData)) {
      coursesData.forEach(c => {
        if (c && c.id) map.set(String(c.id), { id: String(c.id), code: c.code || `Course ${c.id}`, title: c.title || c.name || '', name: c.name || c.title || '' });
      });
    }
    if (Array.isArray(allCoursesDiscovered)) {
      allCoursesDiscovered.forEach(c => {
        if (c && c.id && !map.has(String(c.id))) {
          const shell = createCourseTreeShell(c);
          map.set(String(c.id), { id: String(c.id), code: shell.code, title: shell.title || shell.name || '', name: shell.name || shell.title || '' });
        }
      });
    }
    if (Array.isArray(attendancesData)) {
      attendancesData.forEach(a => {
        if (a && a.courseId && !map.has(String(a.courseId))) {
          map.set(String(a.courseId), { id: String(a.courseId), code: a.courseCode || `Course ${a.courseId}`, title: a.courseName || a.courseCode || '', name: a.courseName || a.courseCode || '' });
        }
      });
    }
    if (courseOccs && typeof courseOccs === 'object') {
      Object.keys(courseOccs).forEach(cid => {
        if (!map.has(String(cid))) {
          map.set(String(cid), { id: String(cid), code: `Course ${cid}`, title: `Course ID ${cid}`, name: `Course ID ${cid}` });
        }
      });
    }

    const coursesList = Array.from(map.values()).sort((a, b) => (a.code || '').localeCompare(b.code || ''));

    if (coursesList.length === 0) {
      occCoursesTable.innerHTML = '<div class="pref-hidden-empty">' + t('settings', 'occNoCourses') + '</div>';
      prefUpdateOccSummary();
      prefSyncCapsuleSegment();
      return;
    }

    occCoursesTable.innerHTML = coursesList.map(c => {
      const val = courseOccs[c.id] || '';
      return `
        <div class="pref-course-card">
          <div class="pref-course-info">
            <div class="pref-course-code-row">
              <span class="pref-course-code">${popupEscapeHtml(c.code)}</span>
            </div>
            <div class="pref-course-title" title="${popupEscapeHtml(c.name || c.title)}">${popupEscapeHtml(c.title || c.name || '')}</div>
          </div>
          <div class="pref-course-action">
            <div class="pref-stepper">
              <button type="button" class="stepper-btn stepper-course-minus" data-course-id="${popupEscapeHtml(c.id)}" aria-label="Decrease OCC">−</button>
              <input type="text" class="stepper-input occ-table-input" data-course-id="${popupEscapeHtml(c.id)}" value="${popupEscapeHtml(val)}" placeholder="1" maxlength="3" inputmode="numeric">
              <button type="button" class="stepper-btn stepper-course-plus" data-course-id="${popupEscapeHtml(c.id)}" aria-label="Increase OCC">+</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    occCoursesTable.querySelectorAll('.stepper-course-minus').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = btn.dataset.courseId;
        const inp = occCoursesTable.querySelector(`.occ-table-input[data-course-id="${cid}"]`);
        if (!inp) return;
        let cur = parseInt(inp.value.trim() || '1', 10);
        if (isNaN(cur) || cur <= 1) cur = 1;
        else cur -= 1;
        inp.value = cur;
        courseOccs[cid] = String(cur);
        if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
        prefSetUnsaved(true);
        prefUpdateOccSummary();
      });
    });

    occCoursesTable.querySelectorAll('.stepper-course-plus').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = btn.dataset.courseId;
        const inp = occCoursesTable.querySelector(`.occ-table-input[data-course-id="${cid}"]`);
        if (!inp) return;
        let cur = parseInt(inp.value.trim() || '1', 10);
        if (isNaN(cur) || cur < 1) cur = 1;
        else cur += 1;
        inp.value = cur;
        courseOccs[cid] = String(cur);
        if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
        prefSetUnsaved(true);
        prefUpdateOccSummary();
      });
    });

    occCoursesTable.querySelectorAll('.occ-table-input').forEach(inp => {
      inp.addEventListener('input', () => {
        const cid = inp.dataset.courseId;
        const v = inp.value.trim();
        if (v) {
          courseOccs[cid] = v;
          if (typeof OccTrust !== 'undefined') OccTrust.clearGuessed(cid);
        } else {
          delete courseOccs[cid];
        }
        prefUpdateOccSummary();
      });
    });
    prefUpdateOccSummary();
    prefSyncCapsuleSegment();
  }
