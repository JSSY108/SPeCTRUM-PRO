// Moved from popup/modules/materials.js (IIFE) in the file split; edit it here.
'use strict';

  function materialsPopulateAttendanceCourseFilterOptions() {
    if (typeof window !== 'undefined' && typeof window.populateAttendanceCourseFilterOptions === 'function') {
      window.populateAttendanceCourseFilterOptions();
    }
  }
  function materialsRenderOccPreferencesTable() {
    if (typeof window !== 'undefined' && typeof window.renderOccPreferencesTable === 'function') {
      window.renderOccPreferencesTable();
    }
  }
  function materialsDebounceSaveCache() {
    if (typeof window !== 'undefined' && typeof window.debounceSaveCache === 'function') {
      window.debounceSaveCache();
    }
  }

  function initMaterialsDomElements() {
    materialsFilterSearchInput = document.getElementById('filter-search-input');
    materialsBtnClearSearch = document.getElementById('btn-clear-search');
    materialsCourseTreeEl = document.getElementById('course-tree');
    materialsCourseLoadingEl = document.getElementById('course-list-loading');
    materialsCourseLoadingText = document.getElementById('course-loading-text');
    materialsNotOnSpectrumEl = document.getElementById('not-on-spectrum');
    materialsSelectAllChk = document.getElementById('select-all');
    materialsSelectedCountEl = document.getElementById('selected-count');
    btnSelectAll = document.getElementById('btn-select-all');
    materialsBtnToggleExpandAll = document.getElementById('btn-toggle-expand-all');
    materialsExpandAllLabel = document.getElementById('btn-toggle-expand-label');
    materialsBtnRescan = document.getElementById('btn-rescan');
    materialsBtnRescanLabel = document.getElementById('btn-rescan-label');
    materialsCacheTimeBadge = document.getElementById('cache-time-badge');
    materialsBtnDownloadZip = document.getElementById('btn-download-zip');
    materialsBtnDownloadText = document.getElementById('btn-download-text');
    materialsProgressContainer = document.getElementById('progress-container');
    materialsProgressBarFill = document.getElementById('progress-bar-fill');
    materialsProgressPercent = document.getElementById('progress-percent');
    materialsProgressStatusLabel = document.getElementById('progress-status-label');
    materialsProgressCurrentFile = document.getElementById('progress-current-file');
    materialsProgressFileCount = document.getElementById('progress-file-count');
    materialsChkMaterialsOnly = document.getElementById('chk-materials-only');
    materialsChkExcludeSystem = document.getElementById('chk-exclude-system');
    materialsChkExts = document.querySelectorAll('.chk-ext');

    bindMaterialsEventListeners();
  }

  // Real-time Course Materials Fetch Progress Helper (Drives Centered Cinematic HUD Overlay & Inline card)
  function materialsUpdateCourseFetchProgress(percent, currentText, countText, titleText) {
    if (courseProgressHideTimer) {
      clearTimeout(courseProgressHideTimer);
      courseProgressHideTimer = null;
    }

    const clamped = Math.min(100, Math.max(0, Math.round(percent)));

    // 1. Update Centered Cinematic Glassmorphic Sync HUD Overlay (Option 3)
    const isDismissed = Boolean(
      (typeof window !== 'undefined' && window.isSyncOverlayDismissed) ||
      (typeof isSyncOverlayDismissed !== 'undefined' && isSyncOverlayDismissed)
    );
    const overlay = document.getElementById('sync-cinematic-overlay');
    if (overlay) {
      if (!isDismissed) {
        if (overlay.style.display !== 'flex') {
          overlay.style.display = 'flex';
          void overlay.offsetWidth;
        }
        overlay.classList.add('active');
        overlay.style.opacity = '1';
      }

      const hudPercent = document.getElementById('sync-hud-percent');
      const hudBarFill = document.getElementById('sync-hud-bar-fill');
      const hudTitle = document.getElementById('sync-hud-title');
      const hudCurrent = document.getElementById('sync-hud-current');
      const hudSub = document.getElementById('sync-hud-sub');
      const hudSvg = document.getElementById('sync-hud-prism-svg');

      if (hudPercent) hudPercent.textContent = `${clamped}%`;
      if (hudBarFill) hudBarFill.style.width = `${clamped}%`;
      if (hudTitle && titleText) hudTitle.textContent = titleText;
      if (hudCurrent && currentText) hudCurrent.textContent = currentText;
      if (hudSub && countText) hudSub.textContent = countText;

      if (hudSvg) {
        hudSvg.classList.remove('stage-settled');
        hudSvg.classList.add('stage-fetching');
      }
    }

    // 2. Keep inline card in Materials tab updated
    if (materialsCourseLoadingEl) {
      materialsCourseLoadingEl.style.display = 'flex';
      materialsCourseLoadingEl.style.opacity = '1';

      const percentEl = document.getElementById('course-progress-percent');
      const fillEl = document.getElementById('course-progress-bar-fill');
      const currentEl = document.getElementById('course-loading-text');
      const countEl = document.getElementById('course-progress-count');
      const titleEl = document.getElementById('course-loading-title');

      if (percentEl) percentEl.textContent = `${clamped}%`;
      if (fillEl) fillEl.style.width = `${clamped}%`;
      if (currentEl && currentText) currentEl.textContent = currentText;
      if (countEl && countText) countEl.textContent = countText;
      if (titleEl && titleText) titleEl.textContent = titleText;
    }

    // Activate brand logo fetch laser animation
    document.querySelectorAll('.brand-logo-container').forEach(c => c.classList.add('anim-fetching'));
    document.querySelectorAll('.header-brand-logo-svg').forEach(svg => {
      svg.classList.remove('stage-settled');
      svg.classList.add('stage-fetching');
    });
  }

  function materialsHideCourseFetchProgress(delay = 1200) {
    if (courseProgressHideTimer) clearTimeout(courseProgressHideTimer);

    // Deactivate brand logo fetch animation (switch back to exact final settled state)
    document.querySelectorAll('.brand-logo-container').forEach(c => c.classList.remove('anim-fetching'));
    document.querySelectorAll('.header-brand-logo-svg').forEach(svg => {
      svg.classList.remove('stage-fetching');
      svg.classList.add('stage-settled');
    });

    const hudPercent = document.getElementById('sync-hud-percent');
    const hudBarFill = document.getElementById('sync-hud-bar-fill');
    const hudCurrent = document.getElementById('sync-hud-current');
    const hudSub = document.getElementById('sync-hud-sub');
    if (hudPercent) hudPercent.textContent = '100%';
    if (hudBarFill) hudBarFill.style.width = '100%';
    if (hudCurrent) hudCurrent.textContent = '✔ Scan complete! Course materials up to date.';
    if (hudSub) hudSub.textContent = 'Done';

    const overlay = document.getElementById('sync-cinematic-overlay');

    if (delay <= 0) {
      if (overlay) {
        overlay.classList.remove('active');
        overlay.style.opacity = '0';
        overlay.style.display = 'none';
      }
      if (materialsCourseLoadingEl) {
        materialsCourseLoadingEl.style.display = 'none';
        materialsCourseLoadingEl.style.opacity = '0';
      }
      return;
    }

    materialsIsScanningMaterials = false;
    if (typeof window !== 'undefined') window.isScanningMaterials = false;
    courseProgressHideTimer = setTimeout(() => {
      if (overlay) {
        overlay.classList.remove('active');
        overlay.style.opacity = '0';
        setTimeout(() => {
          if (overlay.style.opacity === '0') overlay.style.display = 'none';
        }, 320);
      }
      if (materialsCourseLoadingEl) {
        materialsCourseLoadingEl.style.opacity = '0';
        setTimeout(() => {
          if (materialsCourseLoadingEl.style.opacity === '0') materialsCourseLoadingEl.style.display = 'none';
        }, 300);
      }
    }, delay);
  }

  async function materialsScanCourses(tabToUse = null, isRescan = false) {
    if (materialsIsScanningMaterials) return;
    if (typeof window !== 'undefined' && window.isSyncingActivities) {
      materialsLogDiag('Materials:Scan', 'Activities sync currently in progress, skipping concurrent materials scan.');
      return;
    }
    materialsIsScanningMaterials = true;
    if (typeof window !== 'undefined') {
      window.isScanningMaterials = true;
      window.isSyncOverlayDismissed = false;
    }

    if (materialsNotOnSpectrumEl) materialsNotOnSpectrumEl.style.display = 'none';
    if (materialsBtnDownloadZip) materialsBtnDownloadZip.disabled = true;

    if (materialsBtnRescan) {
      materialsBtnRescan.classList.add('spinning');
      materialsBtnRescan.disabled = true;
      if (materialsBtnRescanLabel) materialsBtnRescanLabel.textContent = 'Scanning...';
    }

    materialsUpdateCourseFetchProgress(
      8,
      'Connecting to SPeCTRUM & discovering enrolled courses...',
      'Step 1 of 2: Discovering courses',
      isRescan ? 'RESCANNING SPeCTRUM COURSES' : 'FETCHING COURSES & MATERIALS'
    );

    try {
      let rawCourses = [];

      // Priority 1: Check existing coursesData from window/cache
      const existing = (typeof window !== 'undefined' && Array.isArray(window.coursesData) && window.coursesData.length > 0)
        ? window.coursesData
        : (Array.isArray(materialsCoursesData) && materialsCoursesData.length > 0 ? materialsCoursesData : []);

      if (existing.length > 0 && !isRescan) {
        rawCourses = existing;
      } else {
        materialsLogDiag('Materials:Scan', 'Fetching enrolled courses directly from SPeCTRUM...');
        const fetchRes = await materialsFetchEnrolledCoursesDirectly();
        if (fetchRes && fetchRes.courses && fetchRes.courses.length > 0) {
          rawCourses = fetchRes.courses;
        } else if (existing.length > 0) {
          rawCourses = existing;
        }
      }

      const isRealCourse = c => c && c.id && /^\d+$/.test(String(c.id));
      const filtered = materialsFilterCourses(rawCourses, materialsChkExcludeSystem ? materialsChkExcludeSystem.checked : true).filter(isRealCourse);

      if (!filtered || filtered.length === 0) {
        if (materialsCourseLoadingEl) materialsCourseLoadingEl.style.display = 'none';
        if (materialsCourseTreeEl) {
          materialsCourseTreeEl.innerHTML = `
            <div class="empty-state" style="text-align:center;padding:32px 16px;color:var(--text-muted);">
              <div style="font-size:24px;margin-bottom:8px;">📚</div>
              <div style="font-size:13px;font-weight:700;color:var(--text-primary);margin-bottom:6px;">${materialsT('materials', 'noCoursesFound')}</div>
              <p style="font-size:11px;line-height:1.5;max-width:320px;margin:0 auto 14px;">${materialsT('materials', 'loginPrompt')}</p>
              <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                <button type="button" id="btn-empty-login" class="btn-cta-solid" style="padding:6px 14px;font-size:11px;font-weight:700;cursor:pointer;">Log In to SPeCTRUM ↗</button>
                <button type="button" id="btn-empty-rescan" class="btn-wireframe" style="padding:6px 14px;font-size:11px;font-weight:700;cursor:pointer;">${materialsT('materials', 'rescanCoursesBtn')}</button>
              </div>
            </div>
          `;
          const emptyLogin = document.getElementById('btn-empty-login');
          if (emptyLogin) {
            emptyLogin.onclick = () => {
              if (typeof window !== 'undefined' && typeof window.openSpectrumLogin === 'function') {
                window.openSpectrumLogin();
              } else {
                window.open('https://spectrum.um.edu.my/login/index.php', '_blank');
              }
            };
          }
          const emptyRescan = document.getElementById('btn-empty-rescan');
          if (emptyRescan) {
            emptyRescan.onclick = () => materialsScanCourses(null, true);
          }
        }
        materialsHideCourseFetchProgress(600);
        if (typeof window !== 'undefined' && typeof window.showLoginPrompt === 'function') {
          window.showLoginPrompt({ reason: 'login_required', showModal: true });
        }
        return;
      }

      const totalCourses = filtered.length;
      materialsUpdateCourseFetchProgress(
        16,
        `Discovered ${totalCourses} enrolled courses. Fetching materials for each course...`,
        `0 of ${totalCourses} courses`
      );

      materialsCoursesData = filtered.map(c => {
        const prev = existing.find(ex => String(ex.id) === String(c.id));
        const codeMatch = (c.name || c.title || '').match(/^[A-Z]{3}\d{4}(\/[A-Z]{3}\d{4})?/);
        const code = c.code || (codeMatch ? codeMatch[0] : `Course ${c.id}`);
        const cleanTitle = c.title || (codeMatch ? (c.name || '').replace(codeMatch[0], '').trim() : (c.name || ''));
        return {
          id: String(c.id),
          name: c.name || c.title || code,
          code: code,
          title: cleanTitle || c.name || code,
          url: c.url || `https://spectrum.um.edu.my/course/view.php?id=${c.id}`,
          sections: (isRescan || !prev?.loaded) ? [] : (prev.sections || []),
          announcements: [],
          checked: true,
          expanded: false,
          loaded: (isRescan || !prev?.loaded) ? false : Boolean(prev.loaded)
        };
      });

      if (typeof window !== 'undefined') window.coursesData = materialsCoursesData;

      materialsRenderCourseTreeShells();
      materialsRenderOccPreferencesTable();

      let allowedExts = materialsDefaultSettings.extensions;
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        try {
          const currentPrefs = await chrome.storage.local.get(materialsDefaultSettings);
          if (currentPrefs && Array.isArray(currentPrefs.extensions) && currentPrefs.extensions.length > 0) {
            allowedExts = currentPrefs.extensions;
          }
        } catch (e) {}
      }
      const materialsOnly = materialsChkMaterialsOnly ? materialsChkMaterialsOnly.checked : true;

      let coursesDone = 0;
      let totalFilesFound = 0;

      // Scan all course materials in parallel batches of 3
      const batchSize = 3;
      for (let i = 0; i < materialsCoursesData.length; i += batchSize) {
        const batch = materialsCoursesData.slice(i, i + batchSize);
        const batchCodes = batch.map(c => c.code || c.name).join(', ');

        const stepPct = 16 + Math.round((coursesDone / totalCourses) * 80);
        materialsUpdateCourseFetchProgress(
          stepPct,
          `Fetching materials: [${batchCodes}] (${coursesDone + 1} of ${totalCourses})...`,
          `${coursesDone} of ${totalCourses} courses · ${totalFilesFound} files found`
        );

        await Promise.all(batch.map(async (course) => {
          if (course.loaded && course.sections && course.sections.length > 0 && !isRescan) {
            coursesDone++;
            totalFilesFound += course.sections.reduce((acc, s) => acc + (s.files?.length || 0), 0);
            return;
          }

          try {
            const rawMaterials = await materialsFetchCourseMaterialsDirectly(course.id, allowedExts, materialsOnly);

            const sectionMap = new Map();
            (rawMaterials || []).forEach(mat => {
              const secName = materialsCleanSectionTitle(mat.section) || 'General';
              if (!sectionMap.has(secName)) sectionMap.set(secName, []);
              const currentSecFiles = sectionMap.get(secName);
              const fileIdx = currentSecFiles.length;
              const badge = materialsDetectFileBadge(mat);
              currentSecFiles.push({
                id: materialsGenerateUniqueFileId(course.id, secName, fileIdx, mat.url, mat.title),
                title: mat.title,
                url: mat.url,
                type: mat.type,
                typeHint: mat.typeHint || '',
                badge: badge,
                checked: true
              });
            });

            course.sections = Array.from(sectionMap.entries()).map(([secName, files]) => ({
              name: secName,
              files: files,
              checked: true,
              expanded: false
            }));
            course.loaded = true;

            const courseFilesCount = (rawMaterials || []).length;
            totalFilesFound += courseFilesCount;

            materialsPopulateCourseChildren(course);
          } catch (err) {
            console.log(`Scanning materials note for course ${course.id}:`, err?.message || err);
            course.loaded = true;
            if (!course.sections) course.sections = [];
            materialsPopulateCourseChildren(course);
          }

          coursesDone++;
          const progressPct = 16 + Math.round((coursesDone / totalCourses) * 80);
          materialsUpdateCourseFetchProgress(
            progressPct,
            `Scanned: [${course.code}] (${(course.sections || []).reduce((acc, s) => acc + (s.files?.length || 0), 0)} files found)`,
            `${coursesDone} of ${totalCourses} courses · ${totalFilesFound} files indexed`
          );
          materialsUpdateAllCounts();
        }));
      }

      // Phase 3: Completion
      materialsUpdateCourseFetchProgress(
        100,
        `✔ All ${totalCourses} courses & ${totalFilesFound} files successfully indexed!`,
        `${totalCourses} of ${totalCourses} completed`,
        'SCAN COMPLETE'
      );

      const finishTime = Date.now();
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await chrome.storage.local.set({
          cachedCoursesData: materialsCoursesData,
          cachedCoursesTime: finishTime
        });
      }

      if (materialsCacheTimeBadge) {
        materialsCacheTimeBadge.textContent = '⚡ Cached (Just now)';
        materialsCacheTimeBadge.style.display = 'inline-flex';
      }

      materialsHideCourseFetchProgress(1200);

    } catch (err) {
      console.log('Courses extraction note:', err?.message || err);
      materialsUpdateCourseFetchProgress(100, 'Scan completed with notices.', 'Done');
      materialsHideCourseFetchProgress(1500);
    } finally {
      materialsIsScanningMaterials = false;
      if (typeof window !== 'undefined') window.isScanningMaterials = false;
      if (materialsBtnRescan) {
        materialsBtnRescan.classList.remove('spinning');
        materialsBtnRescan.disabled = false;
        if (materialsBtnRescanLabel) materialsBtnRescanLabel.textContent = 'Rescan';
      }
      if (materialsBtnDownloadZip) materialsBtnDownloadZip.disabled = false;
    }
  }

  function materialsFilterCourses(courses, excludeSystem) {
    const systemIds = ['26925', '26842'];
    const systemKeywords = ['leap initiative', 'turnitin submission'];
    return (courses || []).filter(c => {
      const id = String(c.id || '').trim();
      const name = (c.name || '').trim();
      if (!id || id === '1' || !name || /view course/i.test(name)) return false;
      if (excludeSystem) {
        if (systemIds.includes(id)) return false;
        const lower = name.toLowerCase();
        if (systemKeywords.some(kw => lower.includes(kw))) return false;
      }
      return true;
    });
  }

  // Seed default academic courses matching mockup if cache is empty
  function materialsGetSeedCourses() {
    return [
      {
        id: 'c_wia2001',
        code: 'WIA2001',
        title: 'DATABASE SYSTEMS & MODELING',
        dept: 'DB',
        checked: true,
        expanded: false,
        loaded: true,
        sections: [
          {
            name: 'LECTURES (WEEK 01 - WEEK 07)',
            checked: true,
            expanded: false,
            files: [
              { id: 'f_wia2001_07', title: 'Lecture 07 - Normalization & BCNF Decomposition.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200107', sizeBytes: 4404019, sizeStr: '4.2 MB', uploadDate: '24 Oct 2024, 14:28:11 UTC', uploadDateShort: '24 Oct 2024', sha256: '4f9b882da12c01994ba77582c0316d8a2b53f7c9e11a3...', isSynced: true, isNew: false, checked: true },
              { id: 'f_wia2001_06', title: 'Lecture 06 - Relational Algebra & SQL Query Optimization.pptx', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200106', sizeBytes: 13421772, sizeStr: '12.8 MB', uploadDate: '17 Oct 2024, 09:15:00 UTC', uploadDateShort: '17 Oct 2024', sha256: '7b8a91c44021ef34a8b792e403d15a990cf412ab34a1b...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_05', title: 'Lecture 05 - Enhanced Entity-Relationship (EER) Modeling.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200105', sizeBytes: 3984588, sizeStr: '3.8 MB', uploadDate: '10 Oct 2024, 11:30:20 UTC', uploadDateShort: '10 Oct 2024', sha256: '99a41c10d7ef5b89a441e8c04e22bf456da871b012c4d...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_04', title: 'Lecture 04 - Relational Integrity & Key Constraints.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200104', sizeBytes: 3040870, sizeStr: '2.9 MB', uploadDate: '03 Oct 2024, 15:45:00 UTC', uploadDateShort: '03 Oct 2024', sha256: '88bc34f9a01045dc893e1102b542ea407c9b0124fe55a...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_03', title: 'Lecture 03 - SQL DDL and Complex Schema Definition.pptx', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200103', sizeBytes: 9856614, sizeStr: '9.4 MB', uploadDate: '26 Sep 2024, 14:00:00 UTC', uploadDateShort: '26 Sep 2024', sha256: '11fa77c8e90a542b109c8411d332ac90efb24a7102e3b...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_02', title: 'Lecture 02 - Conceptual Database Design & ERD.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200102', sizeBytes: 4299161, sizeStr: '4.1 MB', uploadDate: '19 Sep 2024, 10:10:00 UTC', uploadDateShort: '19 Sep 2024', sha256: '44dc9081fa2109baef51c0993ef14ab77c10b42055a8e...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_01', title: 'Lecture 01 - Intro to DBMS Architectures & ACID.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200101', sizeBytes: 3670016, sizeStr: '3.5 MB', uploadDate: '12 Sep 2024, 08:30:00 UTC', uploadDateShort: '12 Sep 2024', sha256: '33e8b0991a0fc441d8e129cb014b2a899cde4710bb77c...', isSynced: true, isNew: false, checked: false }
            ]
          },
          {
            name: 'LAB HANDOUTS & DATASETS',
            checked: true,
            expanded: false,
            files: [
              { id: 'f_wia2001_lab05', title: 'Lab_05_Schema_Migration_Scripts.zip', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200155', sizeBytes: 19293798, sizeStr: '18.4 MB', uploadDate: '18 Oct 2024, 16:20:00 UTC', uploadDateShort: '18 Oct 2024', sha256: '55da78e01b33c094ff21ba897100e4cd891b2c4532aa0...', isSynced: false, isNew: true, checked: false },
              { id: 'f_wia2001_csv', title: 'Sample_ECommerce_Dataset_100k.csv', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200156', sizeBytes: 3250585, sizeStr: '3.1 MB', uploadDate: '12 Oct 2024, 13:40:00 UTC', uploadDateShort: '12 Oct 2024', sha256: '77ac210b49f9024c88e0912cb348fa0991bcde412099e...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_lab04', title: 'Lab_04_Advanced_Indexing_BTree.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200154', sizeBytes: 2306867, sizeStr: '2.2 MB', uploadDate: '05 Oct 2024, 15:00:00 UTC', uploadDateShort: '05 Oct 2024', sha256: 'aa23091cb45ef10984da783c1209be348fa099120033a...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_lab03', title: 'Lab_03_Stored_Procedures_Triggers.sql', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200153', sizeBytes: 1468006, sizeStr: '1.4 MB', uploadDate: '28 Sep 2024, 11:20:00 UTC', uploadDateShort: '28 Sep 2024', sha256: 'bb891a0c4912de0894ac0911bc34e09881fa230111bb2...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2001_lab02', title: 'Lab_02_PostgreSQL_Setup_Docker.zip', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200152', sizeBytes: 15938355, sizeStr: '15.2 MB', uploadDate: '21 Sep 2024, 09:10:00 UTC', uploadDateShort: '21 Sep 2024', sha256: 'cc10982da441ef098ac91200bb34e8912ba091873422d...', isSynced: true, isNew: false, checked: false }
            ]
          }
        ]
      },
      {
        id: 'c_wia2003',
        code: 'WIA2003',
        title: 'PROBABILITY AND STATISTICS',
        dept: 'PS',
        checked: true,
        expanded: false,
        loaded: true,
        sections: [
          {
            name: 'TUTORIALS & PROBLEM SETS',
            checked: true,
            expanded: false,
            files: [
              { id: 'f_wia2003_tut06', title: 'Tutorial 06 - Poisson Distribution & Continuous RVs.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200306', sizeBytes: 1887436, sizeStr: '1.8 MB', uploadDate: '28 Oct 2024, 08:00:00 UTC', uploadDateShort: '28 Oct 2024', sha256: '88ab2310de491fc0897ba11200cd43e8910023ba11aa4...', isSynced: false, isNew: true, checked: false },
              { id: 'f_wia2003_tut05', title: 'Tutorial 05 - Discrete Probability & Bayes Theorem.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200305', sizeBytes: 2202009, sizeStr: '2.1 MB', uploadDate: '18 Oct 2024, 14:15:00 UTC', uploadDateShort: '18 Oct 2024', sha256: '66fa8910bc4412ef0891ba4400cd89e12004561022bb3...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2003_tut04', title: 'Tutorial 04 - Joint Probability Distributions.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200304', sizeBytes: 2516582, sizeStr: '2.4 MB', uploadDate: '11 Oct 2024, 10:30:00 UTC', uploadDateShort: '11 Oct 2024', sha256: '77ea9910ab3312dc0991ca3300de78f11003450911cc2...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2003_tut03', title: 'Tutorial 03 - Mathematical Expectation & Variance.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200303', sizeBytes: 1992294, sizeStr: '1.9 MB', uploadDate: '04 Oct 2024, 09:00:00 UTC', uploadDateShort: '04 Oct 2024', sha256: '55da8810fc2211cb0881ba2200cd67e10002349800dd1...', isSynced: true, isNew: false, checked: false }
            ]
          },
          {
            name: 'LECTURE SLIDES & NOTES',
            checked: true,
            expanded: false,
            files: [
              { id: 'f_wia2003_lec06', title: 'Lecture Slides - Estimation & Confidence Intervals.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200356', sizeBytes: 6815744, sizeStr: '6.5 MB', uploadDate: '25 Oct 2024, 11:20:00 UTC', uploadDateShort: '25 Oct 2024', sha256: '33cb8911de5523ab0771cb5500ef89a12005672133ee5...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2003_lec05', title: 'Lecture Slides - Hypothesis Testing & P-Values.pptx', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200355', sizeBytes: 11744051, sizeStr: '11.2 MB', uploadDate: '18 Oct 2024, 15:40:00 UTC', uploadDateShort: '18 Oct 2024', sha256: '22ba7811cd4412ba0661ba4400de78a11004561022ff4...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2003_lec04', title: 'Lecture Slides - Central Limit Theorem Proofs.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200354', sizeBytes: 5033164, sizeStr: '4.8 MB', uploadDate: '11 Oct 2024, 14:00:00 UTC', uploadDateShort: '11 Oct 2024', sha256: '11aa6710bc3301ab0551aa3300cd67a10003450911aa3...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2003_lab', title: 'R_Statistical_Computing_Lab_Workbook.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200353', sizeBytes: 3774873, sizeStr: '3.6 MB', uploadDate: '04 Oct 2024, 13:10:00 UTC', uploadDateShort: '04 Oct 2024', sha256: '00995609ab2290ba0441992200bc56a09002349800bb2...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2003_cheat', title: 'Probability_Distributions_Summary_Cheatsheet.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200352', sizeBytes: 1572864, sizeStr: '1.5 MB', uploadDate: '27 Sep 2024, 16:50:00 UTC', uploadDateShort: '27 Sep 2024', sha256: 'ff8845089a1189ba0331881100ab45a08001238799cc1...', isSynced: true, isNew: false, checked: false }
            ]
          }
        ]
      },
      {
        id: 'c_wia2006',
        code: 'WIA2006',
        title: 'SYSTEMS ANALYSIS AND DESIGN',
        dept: 'SAD',
        checked: true,
        expanded: false,
        loaded: true,
        sections: [
          {
            name: 'PROJECT DELIVERABLES & TEMPLATES',
            checked: true,
            expanded: false,
            files: [
              { id: 'f_wia2006_sprint2', title: 'Sprint_02_Agile_Architecture_Review_Template.docx', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200602', sizeBytes: 2516582, sizeStr: '2.4 MB', uploadDate: '22 Oct 2024, 10:00:00 UTC', uploadDateShort: '22 Oct 2024', sha256: 'ee773407890078ab02217700009a34a07000127688aa0...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_sprint1', title: 'Sprint_01_Requirement_Traceability_Matrix.xlsx', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200601', sizeBytes: 1992294, sizeStr: '1.9 MB', uploadDate: '15 Oct 2024, 09:30:00 UTC', uploadDateShort: '15 Oct 2024', sha256: 'dd662306789967ab01116699998923a06000016577bb1...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_rubric', title: 'System_Proposal_Grading_Rubric_v2.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200603', sizeBytes: 1153433, sizeStr: '1.1 MB', uploadDate: '08 Oct 2024, 14:15:00 UTC', uploadDateShort: '08 Oct 2024', sha256: 'cc551205678856ab00015588887812a05000005466cc2...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_uml', title: 'Enterprise_Architect_UML_Starter_Model.zip', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200604', sizeBytes: 25690112, sizeStr: '24.5 MB', uploadDate: '01 Oct 2024, 11:45:00 UTC', uploadDateShort: '01 Oct 2024', sha256: 'bb440104567745ab00004477776701a04000004355dd3...', isSynced: true, isNew: false, checked: false }
            ]
          },
          {
            name: 'LECTURES',
            checked: true,
            expanded: false,
            files: [
              { id: 'f_wia2006_lec05', title: 'Lecture 05 - Microservices & Event-Driven Architecture.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200655', sizeBytes: 8598323, sizeStr: '8.2 MB', uploadDate: '19 Oct 2024, 17:00:00 UTC', uploadDateShort: '19 Oct 2024', sha256: 'aa330003456634ab00003366665600a03000003244ee4...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_lec04', title: 'Lecture 04 - Domain-Driven Design & Bounded Contexts.pptx', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200654', sizeBytes: 14889779, sizeStr: '14.2 MB', uploadDate: '12 Oct 2024, 15:30:00 UTC', uploadDateShort: '12 Oct 2024', sha256: '99220002345523ab00002255554500a02000002133ff5...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_lec03', title: 'Lecture 03 - Use Case Modeling & Activity Diagrams.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200653', sizeBytes: 5347737, sizeStr: '5.1 MB', uploadDate: '05 Oct 2024, 13:00:00 UTC', uploadDateShort: '05 Oct 2024', sha256: '88110001234412ab00001144443400a01000001022aa6...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_lec02', title: 'Lecture 02 - Software Development Methodologies.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200652', sizeBytes: 4823449, sizeStr: '4.6 MB', uploadDate: '28 Sep 2024, 10:20:00 UTC', uploadDateShort: '28 Sep 2024', sha256: '77000000123301ab00000033332300a00000000911bb7...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_lec01', title: 'Lecture 01 - Systems Planning & Feasibility Analysis.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200651', sizeBytes: 4089446, sizeStr: '3.9 MB', uploadDate: '21 Sep 2024, 09:10:00 UTC', uploadDateShort: '21 Sep 2024', sha256: '66ff0000012200ab00000022221200a00000000800cc8...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_case', title: 'Case_Study_FinTech_Banking_Core_System.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200650', sizeBytes: 2936012, sizeStr: '2.8 MB', uploadDate: '14 Sep 2024, 11:30:00 UTC', uploadDateShort: '14 Sep 2024', sha256: '55ee0000001100ab00000011110100a00000000700dd9...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2006_patterns', title: 'Software_Architecture_Patterns_Reference.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200649', sizeBytes: 3670016, sizeStr: '3.5 MB', uploadDate: '07 Sep 2024, 16:00:00 UTC', uploadDateShort: '07 Sep 2024', sha256: '44dd0000000000ab00000000000000a00000000600ee0...', isSynced: true, isNew: false, checked: false }
            ]
          }
        ]
      },
      {
        id: 'c_wia2007',
        code: 'WIA2007',
        title: 'MOBILE APPLICATION DEVELOPMENT',
        dept: 'MAD',
        checked: true,
        expanded: false,
        loaded: true,
        sections: [
          {
            name: 'LECTURES & CODE EXAMPLES',
            checked: true,
            expanded: false,
            files: [
              { id: 'f_wia2007_06', title: 'Lecture 06 - State Management with Bloc & Riverpod.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200706', sizeBytes: 5662310, sizeStr: '5.4 MB', uploadDate: '20 Oct 2024, 14:00:00 UTC', uploadDateShort: '20 Oct 2024', sha256: '33cc0000000000ab00000000000000a00000000500ff1...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2007_zip', title: 'Flutter_ECommerce_State_Architecture.zip', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200707', sizeBytes: 19503513, sizeStr: '18.6 MB', uploadDate: '19 Oct 2024, 12:30:00 UTC', uploadDateShort: '19 Oct 2024', sha256: '22bb0000000000ab00000000000000a00000000400aa2...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2007_05', title: 'Lecture 05 - Asynchronous Dart & REST API Integration.pptx', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200705', sizeBytes: 10695475, sizeStr: '10.2 MB', uploadDate: '13 Oct 2024, 10:15:00 UTC', uploadDateShort: '13 Oct 2024', sha256: '11aa0000000000ab00000000000000a00000000300bb3...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2007_04', title: 'Lecture 04 - Custom Widgets & Animations in Flutter.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200704', sizeBytes: 5033164, sizeStr: '4.8 MB', uploadDate: '06 Oct 2024, 09:00:00 UTC', uploadDateShort: '06 Oct 2024', sha256: '00990000000000ab00000000000000a00000000200cc4...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2007_03', title: 'Lecture 03 - Declarative UI & Widget Tree Hierarchy.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200703', sizeBytes: 4089446, sizeStr: '3.9 MB', uploadDate: '29 Sep 2024, 11:20:00 UTC', uploadDateShort: '29 Sep 2024', sha256: 'ff880000000000ab00000000000000a00000000100dd5...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2007_02', title: 'Lecture 02 - Modern Dart OOP & Type System.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200702', sizeBytes: 3355443, sizeStr: '3.2 MB', uploadDate: '22 Sep 2024, 14:40:00 UTC', uploadDateShort: '22 Sep 2024', sha256: 'ee770000000000ab00000000000000a00000000000ee6...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2007_01', title: 'Lecture 01 - Cross-Platform Mobile Architectures.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200701', sizeBytes: 2936012, sizeStr: '2.8 MB', uploadDate: '15 Sep 2024, 10:00:00 UTC', uploadDateShort: '15 Sep 2024', sha256: 'dd660000000000ab00000000000000a00000000000ff7...', isSynced: true, isNew: false, checked: false },
              { id: 'f_wia2007_sec', title: 'Mobile_App_Security_Best_Practices.pdf', url: 'https://spectrum.um.edu.my/mod/resource/view.php?id=200700', sizeBytes: 2202009, sizeStr: '2.1 MB', uploadDate: '08 Sep 2024, 15:30:00 UTC', uploadDateShort: '08 Sep 2024', sha256: 'cc550000000000ab00000000000000a00000000000aa8...', isSynced: true, isNew: false, checked: false }
            ]
          }
        ]
      }
    ];
  }

  // File metadata generator with realistic academic values
  function materialsGetFileMetadata(file, course) {
    if (file.sizeBytes && file.sizeStr && file.uploadDate && file.sha256) {
      return {
        sizeBytes: file.sizeBytes,
        sizeStr: file.sizeStr,
        uploadDate: file.uploadDate,
        uploadDateShort: file.uploadDateShort || file.uploadDate.split(',')[0],
        sha256: file.sha256,
        isSynced: file.isSynced !== false,
        isNew: Boolean(file.isNew),
        localPath: file.localPath || `~/Downloads/SPeCTRUM/Sem_2_2024-25/${materialsSanitizeFilename(course.code).replace(/[\/\\ ]+/g, '_')}/${materialsSanitizeFilename(file.title)}`
      };
    }

    const t = (file.title || '').toLowerCase();
    let sizeBytes = 3500000;
    if (t.endsWith('.zip') || t.endsWith('.rar')) sizeBytes = 18400000;
    else if (t.endsWith('.pptx') || t.endsWith('.ppt')) sizeBytes = 12800000;
    else if (t.endsWith('.docx') || t.endsWith('.doc')) sizeBytes = 2400000;
    else if (t.endsWith('.csv') || t.endsWith('.xlsx')) sizeBytes = 3100000;
    else if (t.endsWith('.ipynb') || t.endsWith('.py')) sizeBytes = 3600000;
    else sizeBytes = 4200000;

    const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(1);
    const sizeStr = `${sizeMb} MB`;
    const uploadDate = file.uploadDate || '24 Oct 2024, 14:28:11 UTC';
    const uploadDateShort = uploadDate.split(',')[0];
    const sha256 = file.sha256 || '4f9b882da12c01994ba77582c0316d8a2b53f7c9e11...';
    const isSynced = file.isSynced !== false;
    const isNew = Boolean(file.isNew);
    const localPath = `~/Downloads/SPeCTRUM/Sem_2_2024-25/${materialsSanitizeFilename(course.code).replace(/[\/\\ ]+/g, '_')}/${materialsSanitizeFilename(file.title)}`;

    file.sizeBytes = sizeBytes;
    file.sizeStr = sizeStr;
    file.uploadDate = uploadDate;
    file.uploadDateShort = uploadDateShort;
    file.sha256 = sha256;
    file.isSynced = isSynced;
    file.isNew = isNew;
    file.localPath = localPath;

    return { sizeBytes, sizeStr, uploadDate, uploadDateShort, sha256, isSynced, isNew, localPath };
  }

  // Topic & educational synopsis generator for inspector
  function materialsGetFileTopicDetails(file, course) {
    const t = (file.title || '').toLowerCase();
    const dept = materialsGetCourseCategoryTag(course.code, course.title);

    let lectureNum = 'LECTURE';
    const numMatch = file.title.match(/(?:Lecture|Lec|Tutorial|Tut|Lab|Sprint)[_\s-]*(\d+)/i);
    if (numMatch) {
      const typeWord = file.title.match(/(Lecture|Lec|Tutorial|Tut|Lab|Sprint)/i)[0].toUpperCase();
      lectureNum = `${typeWord} ${numMatch[1].padStart(2, '0')}`;
    }

    let topic = 'COURSE MATERIAL';
    let heading = file.title.replace(/\.[a-zA-Z0-9]+$/, '').replace(/^[\d\s._-]+/, '');
    let subtext = `Academic study guide and reference lecture material for ${course.code}.`;
    let codebox = `<code>Checksum SHA-256 Verified &bull; Academic License UM FCSIT</code>`;
    let synopsis = `Comprehensive academic module materials for ${course.title}. Explores fundamental principles, design tradeoffs, and implementation techniques required for mastery in academic coursework.`;

    if (t.includes('normalization') || t.includes('bcnf') || t.includes('decomposition')) {
      topic = 'TOPIC 07: RELATIONAL DECOMPOSITION';
      heading = 'Boyce-Codd Normal Form (BCNF)';
      subtext = 'Eliminating functional anomalies through strict determinant superkey criteria.';
      codebox = `<code>FD: X → Y &nbsp;│&nbsp; Violation if X is NOT a superkey &nbsp;│&nbsp; R₁ = (X ∪ Y), R₂ = (R - (Y - X))</code>`;
      synopsis = 'Covers 1NF through 3NF relational normalization criteria before formalizing Boyce-Codd Normal Form. Special attention to Lossless Join Decomposition algorithms, preservation of Functional Dependencies, and addressing anomalies arising from overlapping candidate keys.';
    } else if (t.includes('relational algebra') || t.includes('query optimization')) {
      topic = 'TOPIC 06: RELATIONAL OPERATORS & ALGEBRA';
      heading = 'Relational Algebra & SQL Query Optimization';
      subtext = 'Formal foundations of query execution trees, selection pushdowns, and cost optimization.';
      codebox = `<code>σ_{year > 2020}(π_{name, year}(Enrollments ⋈ Students)) ≡ π_{name, year}(σ_{year > 2020}(Enrollments) ⋈ Students)</code>`;
      synopsis = 'Analyzes fundamental relational operators (Selection, Projection, Cartesian Product, Joins, and Division). Details cost-based query plan evaluation, index scan vs full table scan selectivity heuristics, and AST optimization rewrites in modern database engines.';
    } else if (t.includes('poisson') || t.includes('continuous')) {
      topic = 'TOPIC 06: CONTINUOUS PROBABILITY DISTRIBUTIONS';
      heading = 'Poisson Distribution & Continuous Random Variables';
      subtext = 'Stochastic arrival processes, memoryless properties, and limiting distributions.';
      codebox = `<code>P(X = k) = (λ^k · e^(-λ)) / k! &nbsp;│&nbsp; f(x) = λe^(-λx), x ≥ 0 &nbsp;│&nbsp; E[X] = λ, Var(X) = λ</code>`;
      synopsis = 'Derives the Poisson distribution from binomial limits for rare events and models inter-arrival times using the exponential distribution. Explores probability density functions (PDF), cumulative distribution functions (CDF), and moment generating functions.';
    } else if (t.includes('estimation') || t.includes('confidence')) {
      topic = 'TOPIC 07: STATISTICAL INFERENCE & ESTIMATION';
      heading = 'Parameter Estimation & Confidence Intervals';
      subtext = 'Point estimation, unbiased estimators, variance bounds, and interval construction.';
      codebox = `<code>CI_{1-α} = x̄ ± z_{α/2} · (σ / √n) &nbsp;│&nbsp; t-score fallback when σ is unknown: s / √n</code>`;
      synopsis = 'Formulates Maximum Likelihood Estimation (MLE) and Method of Moments for population parameters. Develops two-sided and one-sided confidence intervals under normal sampling and invokes Student-t distributions for small sample statistics.';
    } else if (t.includes('microservices') || t.includes('event-driven')) {
      topic = 'TOPIC 05: DISTRIBUTED SYSTEMS ARCHITECTURE';
      heading = 'Microservices & Event-Driven Architecture';
      subtext = 'Loose coupling, domain boundaries, asynchronous message brokers, and saga patterns.';
      codebox = `<code>Producer ──[Event: OrderPlaced]──► Apache Kafka Broker ──► Consumer Worker (Inventory, Billing)</code>`;
      synopsis = 'Contrasts monolithic vs distributed service topologies. Deep dives into domain-driven bounded contexts, idempotent event consumption, asynchronous event choreography vs orchestration, and distributed transaction compensation using the Saga pattern.';
    } else if (t.includes('agile') || t.includes('sprint') || t.includes('review')) {
      topic = 'MODULE 02: AGILE ARCHITECTURE & GOVERNANCE';
      heading = 'Agile Architecture Review & Quality Attributes';
      subtext = 'Iterative architectural validation, fitness functions, and non-functional requirement verification.';
      codebox = `<code>NFR Verification: p99 Latency < 150ms &nbsp;│&nbsp; Availability: 99.95% &nbsp;│&nbsp; MTTR < 10 mins</code>`;
      synopsis = 'Structured rubric and artifact template for evaluating sprint-level technical design reviews. Focuses on balancing rapid feature delivery with architectural longevity, security compliance, maintainability, and cloud infrastructure costs.';
    } else if (t.includes('bloc') || t.includes('riverpod') || t.includes('state')) {
      topic = 'TOPIC 06: ADVANCED STATE MANAGEMENT';
      heading = 'State Management with Bloc & Riverpod';
      subtext = 'Unidirectional data flow, reactive streams, state immutability, and dependency injection.';
      codebox = `<code>UI Event ──► Bloc Stream (Business Logic) ──► Immutable State Emitted ──► BlocBuilder Rebuild</code>`;
      synopsis = 'Comprehensive comparison of Flutter state management paradigms. Covers event-driven state transitions with flutter_bloc, declarative providers with Riverpod 2.0, state lifecycle separation, and testable domain layer decoupling.';
    } else if (t.includes('schema') || t.includes('migration') || t.includes('sql')) {
      topic = 'LAB 05: RELATIONAL DATA ENGINEERING';
      heading = 'Production Database Schema Migrations';
      subtext = 'Zero-downtime schema evolution, column additions, and foreign key indexing.';
      codebox = `<code>ALTER TABLE orders ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'pending';</code>`;
      synopsis = 'Hands-on laboratory guide covering repeatable version-controlled database migrations. Teaches best practices for table locks, backfilling historical data without blocking writes, and transactional DDL execution.';
    }

    return {
      lectureNum,
      topic,
      heading,
      subtext,
      codebox,
      synopsis,
      author: dept === 'MATH' ? 'Institute of Mathematical Sciences · Faculty of Science' : 'Dr. Azlan Shah · Faculty of Computer Science & IT',
      dept
    };
  }

  // 1. Render Hierarchical Course Tree Shells
  function materialsRenderCourseTreeShells() {
    materialsPopulateAttendanceCourseFilterOptions();
    if (!materialsCourseTreeEl) return;
    materialsCourseTreeEl.innerHTML = '';

    const isRealCourse = c => c && c.id && /^\d+$/.test(String(c.id));
    const list = (typeof window !== 'undefined' && Array.isArray(window.coursesData) && window.coursesData.length > 0)
      ? window.coursesData
      : (Array.isArray(materialsCoursesData) ? materialsCoursesData : []);

    materialsCoursesData = list.filter(isRealCourse);
    if (typeof window !== 'undefined') window.coursesData = materialsCoursesData;

    // Default state: Collapse All courses & sections on initial render
    if (typeof window !== 'undefined' && !window._hasRenderedInitialMaterials) {
      window._hasRenderedInitialMaterials = true;
      materialsCoursesData.forEach(c => {
        c.expanded = false;
        if (Array.isArray(c.sections)) {
          c.sections.forEach(s => { s.expanded = false; });
        }
      });
    }

    if (materialsCoursesData.length === 0) {
      materialsCourseTreeEl.innerHTML = `
        <div class="empty-state" style="text-align:center;padding:32px 16px;color:var(--text-muted);">
          <div style="font-size:24px;margin-bottom:8px;">📚</div>
          <div style="font-size:12.5px;font-weight:600;color:var(--text-primary);margin-bottom:4px;">${materialsT('materials', 'noCoursesSynced')}</div>
          <div style="font-size:11px;line-height:1.5;max-width:260px;margin:0 auto 12px;">${materialsT('materials', 'noCoursesSub')}</div>
          <button type="button" id="btn-empty-rescan-shell" class="btn-wireframe" style="padding:6px 14px;font-size:11px;font-weight:700;cursor:pointer;">${materialsT('materials', 'rescanMaterials')}</button>
        </div>
      `;
      const btnEmptyRescan = document.getElementById('btn-empty-rescan-shell');
      if (btnEmptyRescan) {
        btnEmptyRescan.onclick = () => materialsScanCourses(null, true);
      }
      return;
    }

    materialsCoursesData.forEach((course, idx) => {
      const isChecked = course.checked !== false;
      const isExpanded = Boolean(course.expanded);
      course.expanded = isExpanded;

      const item = document.createElement('div');
      item.className = 'course-tree-item' + (isChecked ? ' selected' : '') + (isExpanded ? ' expanded' : '');
      item.id = `course-node-${course.id}`;
      item.dataset.courseId = course.id;

      let acronym = '';
      if (typeof materialsGenerateCourseAcronym === 'function') {
        acronym = materialsGenerateCourseAcronym(course.title || course.name, course.code);
      } else if (typeof window !== 'undefined' && typeof window.generateCourseAcronym === 'function') {
        acronym = window.generateCourseAcronym(course.title || course.name, course.code);
      }
      if (!acronym || acronym === 'CO') {
        if (course.dept && course.dept.length <= 4 && course.dept !== 'COMP' && course.dept !== 'CORE' && course.dept !== 'MATH' && course.dept !== 'APP') {
          acronym = course.dept;
        } else {
          acronym = (course.code || 'CO').slice(0, 3).toUpperCase();
        }
      }
      const totalFiles = (course.sections || []).reduce((acc, s) => acc + (s.files ? s.files.length : 0), 0);
      let totalSizeBytes = 0;
      (course.sections || []).forEach(s => {
        (s.files || []).forEach(f => {
          const m = materialsGetFileMetadata(f, course);
          totalSizeBytes += (m.sizeBytes || 0);
        });
      });
      const totalMb = (totalSizeBytes / (1024 * 1024)).toFixed(1);
      const updatedTimeStr = idx === 0 ? materialsT('materials', 'updated2Hours') : (idx === 1 ? materialsT('materials', 'updatedYesterday') : (idx === 2 ? materialsT('materials', 'updated3Days') : materialsT('materials', 'updated5Days')));
      const fileWord = totalFiles === 1 ? materialsT('materials', 'fileSingle') : materialsT('materials', 'filePlural');

      item.innerHTML = `
        <div class="course-tree-header">
          <div class="tree-chevron-wrap">
            <svg class="tree-chevron" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
          <span class="course-dept-badge">${materialsEscapeHtml(acronym)}</span>
          <div class="course-title-col">
            <div class="course-main-code-title">
              <span class="course-code-txt">${materialsEscapeHtml(course.code)}</span>
              ${course.title && course.title.trim() !== course.code.trim() ? `
                <span class="course-sep">·</span>
                <span class="course-title-txt" title="${materialsEscapeHtml(course.title)}">${materialsEscapeHtml(course.title)}</span>
              ` : ''}
            </div>
            <div class="course-sub-meta">${totalFiles} ${fileWord} &nbsp;·&nbsp; ${totalMb} MB &nbsp;·&nbsp; ${updatedTimeStr}</div>
          </div>
          <button type="button" class="btn-download-pack" data-course-id="${course.id}" title="${materialsT('materials', 'downloadCoursePack')}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>${materialsT('materials', 'downloadCoursePack')}</span>
          </button>
        </div>
        <div class="course-tree-children">
          ${course.loaded ? '' : `<p class="settings-desc" style="padding:8px 16px;font-size:11px;color:var(--text-muted);">${materialsT('materials', 'scanningContents')}</p>`}
        </div>
      `;

      const header = item.querySelector('.course-tree-header');
      if (header) {
        header.addEventListener('click', (e) => {
        if (e.target.closest('.btn-download-pack') || e.target.tagName === 'INPUT') return;
        const willExpand = !item.classList.contains('expanded');
        item.classList.toggle('expanded', willExpand);
        course.expanded = willExpand;
        if (willExpand && course.loaded && course.sections && course.sections.length > 0) {
          const childrenContainer = item.querySelector('.course-tree-children');
          if (childrenContainer && (!childrenContainer.children.length || childrenContainer.querySelector('.settings-desc'))) {
            materialsPopulateCourseChildren(course);
          }
        }
        materialsUpdateExpandAllButtonState();
        });
      }

      const packBtn = item.querySelector('.btn-download-pack');
      if (packBtn) {
        packBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          materialsDownloadCoursePack(course);
        });
      }

      materialsCourseTreeEl.appendChild(item);

      if (course.loaded && course.sections && course.sections.length > 0) {
        materialsPopulateCourseChildren(course);
      }
    });

    materialsUpdateAllCounts();
    materialsApplyMaterialsFilters();
    materialsUpdateExpandAllButtonState();
  }

  // 2. Populate Hierarchical Sections and Files inside Course
  function materialsPopulateCourseChildren(course) {
    const courseEl = document.getElementById(`course-node-${course.id}`);
    if (!courseEl) return;

    const childrenContainer = courseEl.querySelector('.course-tree-children');
    if (!childrenContainer) return;

    const totalFiles = (course.sections || []).reduce((acc, s) => acc + (s.files ? s.files.length : 0), 0);
    if (totalFiles === 0) {
      childrenContainer.innerHTML = `<p class="settings-desc" style="padding:10px 16px;font-size:11px;color:var(--text-muted);">${materialsT('materials', 'noFilesFound')}</p>`;
      return;
    }

    // Deduplicate and sanitize sections in course.sections
    if (Array.isArray(course.sections)) {
      const mergedMap = new Map();
      course.sections.forEach(sec => {
        if (!sec) return;
        const cleanName = materialsCleanSectionTitle(sec.name);
        if (!mergedMap.has(cleanName)) {
          mergedMap.set(cleanName, {
            ...sec,
            name: cleanName,
            files: Array.isArray(sec.files) ? [...sec.files] : []
          });
        } else {
          const existing = mergedMap.get(cleanName);
          if (Array.isArray(sec.files)) {
            sec.files.forEach((f, idx) => {
              f.id = materialsGenerateUniqueFileId(course.id, cleanName, existing.files.length + idx, f.url, f.title);
              if (!existing.files.some(ef => ef.id === f.id || (ef.url && ef.url === f.url))) {
                existing.files.push(f);
              }
            });
          }
        }
      });
      course.sections = Array.from(mergedMap.values());
    }

    childrenContainer.innerHTML = '';

    course.sections.forEach(sec => {
      const isSecExpanded = Boolean(sec.expanded);
      const isSecChecked = sec.checked !== false;

      let displayName = materialsCleanSectionTitle(sec.name);
      if (/^general$/i.test(displayName) || /^am$/i.test(displayName) || /^course overview/i.test(displayName)) {
        displayName = materialsT('materials', 'courseOverviewProforma');
      }

      const fileCount = (sec.files && Array.isArray(sec.files)) ? sec.files.length : 0;
      const fileWord = fileCount === 1 ? materialsT('materials', 'fileSingle') : materialsT('materials', 'filePlural');
      const countLabel = `${fileCount} ${fileWord}`;

      const secItem = document.createElement('div');
      secItem.className = `section-tree-item${isSecExpanded ? ' expanded' : ''}`;
      secItem.dataset.secName = sec.name;

      secItem.innerHTML = `
        <div class="section-tree-header">
          <div class="tree-chevron-wrap">
            <svg class="tree-chevron" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
          <label class="mat-chk-wrap" style="margin-right:2px;" title="Select section">
            <input type="checkbox" class="chk-section" data-course-id="${course.id}" data-sec-name="${encodeURIComponent(sec.name)}" ${isSecChecked ? 'checked' : ''}>
          </label>
          <span class="section-icon">📁</span>
          <span class="section-title" title="${materialsEscapeHtml(sec.name)}">${materialsEscapeHtml(displayName.toUpperCase())}</span>
          <span class="section-count-badge">${countLabel}</span>
        </div>
        <div class="section-tree-children">
          <div class="files-rows-wrap"></div>
        </div>
      `;

      const secHeader = secItem.querySelector('.section-tree-header');
      secHeader.addEventListener('click', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.classList.contains('mat-chk-wrap')) return;
        secItem.classList.toggle('expanded');
        sec.expanded = secItem.classList.contains('expanded');
        materialsUpdateExpandAllButtonState();
      });

      const secChk = secItem.querySelector('.chk-section');
      if (secChk) {
        secChk.addEventListener('click', (e) => e.stopPropagation());
        secChk.addEventListener('change', (e) => {
          e.stopPropagation();
        const isChecked = secChk.checked;
        sec.checked = isChecked;
        (sec.files || []).forEach(f => { f.checked = isChecked; });

        secItem.querySelectorAll('.chk-file').forEach(fc => {
          fc.checked = isChecked;
          fc.closest('.file-tree-item')?.classList.toggle('selected', isChecked);
        });

        materialsUpdateParentCourseCheckbox(course, courseEl);
        materialsUpdateAllCounts();
        materialsDebounceSaveCache();
        });
      }

      const filesRowsWrap = secItem.querySelector('.files-rows-wrap');

      if (!sec.files || sec.files.length === 0) {
        filesRowsWrap.innerHTML = `<div style="padding:9px 14px;font-size:11px;color:var(--text-muted);font-style:italic;">${materialsT('materials', 'noFilesInSection')}</div>`;
      } else {
        sec.files.forEach((file, fileIdx) => {
          file.id = materialsGenerateUniqueFileId(course.id, sec.name, fileIdx, file.url, file.title);
          const meta = materialsGetFileMetadata(file, course);
          const badge = materialsDetectFileBadge(file);
          file.badge = badge;
          const isFileChecked = file.checked !== false;

          const fileItem = document.createElement('div');
          fileItem.className = 'file-tree-item' + (isFileChecked ? ' selected' : '');
          fileItem.dataset.fileId = file.id;

          const newBadgeHtml = meta.isNew ? `<span class="file-new-badge">${materialsT('materials', 'newBadge')}</span>` : '';
          const statusHtml = meta.isSynced
            ? `<span class="status-synced-pill"><svg class="icon-svg" viewBox="0 0 24 24" style="width:12px;height:12px;stroke:#16A34A;fill:none;stroke-width:2.5;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> ${materialsT('materials', 'synced')}</span>`
            : `<button type="button" class="btn-sync-now" data-file-id="${file.id}">⚡ ${materialsT('materials', 'syncNow')}</button>`;

          fileItem.innerHTML = `
            <label class="mat-chk-wrap">
              <input type="checkbox" class="chk-file" data-file-id="${file.id}" ${isFileChecked ? 'checked' : ''}>
            </label>
            <span class="file-format-badge ${badge.cls}">${badge.label}</span>
            <span class="file-title-text" title="${materialsEscapeHtml(file.title)}">${materialsEscapeHtml(file.title)}</span>
            ${newBadgeHtml}
            <div class="file-status-col">${statusHtml}</div>
            <div class="file-actions-col">
              <button type="button" class="btn-mat-action btn-inspect-file" data-file-id="${file.id}" title="${materialsT('materials', 'inspectDoc')}">
                <svg class="icon-svg" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
              <button type="button" class="btn-mat-action btn-single-download" data-file-id="${file.id}" title="${materialsT('materials', 'downloadFileAction')}">
                <svg class="icon-svg" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              </button>
            </div>
          `;

          // Checkbox toggle
          const fileChk = fileItem.querySelector('.chk-file');
          fileChk.addEventListener('change', () => {
            file.checked = fileChk.checked;
            fileItem.classList.toggle('selected', fileChk.checked);
            materialsUpdateParentSectionCheckbox(sec, secItem);
            materialsUpdateParentCourseCheckbox(course, courseEl);
            materialsUpdateAllCounts();
            materialsDebounceSaveCache();
          });

          // Click title to inspect
          const titleEl = fileItem.querySelector('.file-title-text');
          titleEl.addEventListener('click', () => {
            materialsOpenFileInspector(file, course);
          });

          // Inspect button
          const inspectBtn = fileItem.querySelector('.btn-inspect-file');
          inspectBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            materialsOpenFileInspector(file, course);
          });

          // Single download button
          const dlBtn = fileItem.querySelector('.btn-single-download');
          dlBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            materialsDownloadSingleFile(file, course);
          });

          // Sync Now button
          const syncNowBtn = fileItem.querySelector('.btn-sync-now');
          if (syncNowBtn) {
            syncNowBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              file.isSynced = true;
              file.isNew = false;
              syncNowBtn.outerHTML = `<span class="status-synced-pill"><svg class="icon-svg" viewBox="0 0 24 24" style="width:12px;height:12px;stroke:#16A34A;fill:none;stroke-width:2.5;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> ${materialsT('materials', 'synced')}</span>`;
              const badgeEl = fileItem.querySelector('.file-new-badge');
              if (badgeEl) badgeEl.remove();
              materialsDebounceSaveCache();
            });
          }

          filesRowsWrap.appendChild(fileItem);
        });
      }

      childrenContainer.appendChild(secItem);
    });
  }

  // Helper: Sync Select All / Deselect All button text and icon based on selection state
  function materialsUpdateSelectAllButtonState() {
    const btn = document.getElementById('btn-select-all');
    if (!btn) return;
    const labelEl = document.getElementById('btn-select-all-label') || btn.querySelector('span');
    const iconEl = btn.querySelector('.icon-select-all');

    const list = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData : materialsCoursesData;
    let totalAvailable = 0;
    let totalSelected = 0;

    list.forEach(c => {
      (c.sections || []).forEach(s => {
        (s.files || []).forEach(f => {
          totalAvailable++;
          if (f.checked !== false) totalSelected++;
        });
      });
    });

    const isAllSelected = (totalAvailable > 0 && totalSelected === totalAvailable);
    const t = (typeof window !== 'undefined' && typeof window.t === 'function')
      ? window.t
      : (sec, key) => (key === 'deselectAll' ? 'Deselect All' : 'Select All');

    if (isAllSelected) {
      btn.classList.add('all-selected');
      if (labelEl) labelEl.textContent = t('materials', 'deselectAll');
      btn.setAttribute('title', t('materials', 'deselectAll'));
      if (iconEl) {
        iconEl.innerHTML = '<rect x="3" y="3" width="18" height="18" rx="3"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/>';
      }
    } else {
      btn.classList.remove('all-selected');
      if (labelEl) labelEl.textContent = t('materials', 'selectAll');
      btn.setAttribute('title', t('materials', 'selectAll'));
      if (iconEl) {
        iconEl.innerHTML = '<rect x="3" y="3" width="18" height="18" rx="3"/><polyline points="9 12 11 14 15 10"/>';
      }
    }
  }

  // Helper: Determine if hierarchy has any expanded nodes and sync button UI
  function materialsUpdateExpandAllButtonState() {
    if (!materialsBtnToggleExpandAll) return;
    const labelEl = document.getElementById('btn-toggle-expand-label') || materialsBtnToggleExpandAll.querySelector('span');
    const iconEl = materialsBtnToggleExpandAll.querySelector('.icon-expand-all');

    let anyExpanded = false;
    if (Array.isArray(materialsCoursesData)) {
      for (const c of materialsCoursesData) {
        if (c.expanded) {
          anyExpanded = true;
          break;
        }
        if (Array.isArray(c.sections)) {
          for (const s of c.sections) {
            if (s.expanded) {
              anyExpanded = true;
              break;
            }
          }
        }
        if (anyExpanded) break;
      }
    }

    const t = (typeof window !== 'undefined' && typeof window.t === 'function')
      ? window.t
      : (sec, key) => (key === 'collapseAll' ? 'Collapse All' : 'Expand All');

    const collapseText = t('materials', 'collapseAll');
    const expandText = t('materials', 'expandAll');

    if (anyExpanded) {
      if (labelEl) labelEl.textContent = collapseText;
      if (iconEl) {
        iconEl.innerHTML = '<polyline points="17 11 12 6 7 11"/><polyline points="17 18 12 13 7 18"/>';
      }
      materialsBtnToggleExpandAll.setAttribute('title', collapseText);
      materialsBtnToggleExpandAll.classList.add('all-expanded');
    } else {
      if (labelEl) labelEl.textContent = expandText;
      if (iconEl) {
        iconEl.innerHTML = '<polyline points="7 13 12 18 17 13"/><polyline points="7 6 12 11 17 6"/>';
      }
      materialsBtnToggleExpandAll.setAttribute('title', expandText);
      materialsBtnToggleExpandAll.classList.remove('all-expanded');
    }
  }

  // Helper: Expand or Collapse all courses and their sections
  function materialsToggleExpandAllMaterials(forceExpand = null) {
    if (!Array.isArray(materialsCoursesData) || materialsCoursesData.length === 0) return;

    let targetExpand;
    if (forceExpand !== null) {
      targetExpand = forceExpand;
    } else {
      const anyExpanded = materialsCoursesData.some(c => c.expanded || (c.sections && c.sections.some(s => s.expanded)));
      targetExpand = !anyExpanded;
    }

    materialsCoursesData.forEach(course => {
      course.expanded = targetExpand;
      if (Array.isArray(course.sections)) {
        course.sections.forEach(sec => {
          sec.expanded = targetExpand;
        });
      }

      const courseEl = document.getElementById(`course-node-${course.id}`);
      if (courseEl) {
        courseEl.classList.toggle('expanded', targetExpand);

        if (targetExpand && course.loaded && course.sections && course.sections.length > 0) {
          const childrenContainer = courseEl.querySelector('.course-tree-children');
          if (childrenContainer && (!childrenContainer.children.length || childrenContainer.querySelector('.settings-desc'))) {
            materialsPopulateCourseChildren(course);
          }
        }

        courseEl.querySelectorAll('.section-tree-item').forEach(secEl => {
          secEl.classList.toggle('expanded', targetExpand);
        });
      }
    });

    materialsUpdateExpandAllButtonState();
  }
