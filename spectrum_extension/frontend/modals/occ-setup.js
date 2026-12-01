// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  async function openOccSetupModal(isMandatory = true) {
    // Disabled: modal popups suppressed per user preference. OCC is auto-detected directly.
    if (occSetupModal) occSetupModal.style.display = 'none';
    return;
    if (!occSetupModal) return;

    // Strict no-close button enforcement: NEVER show close button if mandatory or if courses lack OCCs
    const knownCourses = getKnownCoursesList();
    const hasConfiguredAllOccs = knownCourses.length > 0 && knownCourses.every(c => courseOccs && courseOccs[c.id]);
    if (btnCloseOccModal) {
      btnCloseOccModal.style.display = (!isMandatory && hasConfiguredAllOccs) ? 'block' : 'none';
    }

    if (occModalError) occModalError.style.display = 'none';
    occSetupModal.style.display = 'flex';

    const modalCourseList = document.getElementById('occ-modal-course-list');
    if (!modalCourseList) return;

    let coursesList = getKnownCoursesList();
    if (coursesList.length === 0) {
      modalCourseList.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;padding:24px 0;gap:8px;color:var(--text-muted);font-size:11.5px;">
          <div class="spinner" style="width:16px;height:16px;border-width:2px;"></div>
          <span>Discovering your enrolled courses from SPeCTRUM...</span>
        </div>
      `;

      try {
        const fetchRes = await fetchEnrolledCoursesDirectly();
        if (fetchRes && fetchRes.courses) {
          allCoursesDiscovered = fetchRes.allCourses || fetchRes.courses;
          const filtered = filterCoursesByScope(
            filterCourses(allCoursesDiscovered, chkExcludeSystem ? chkExcludeSystem.checked : true),
            courseScope
          );
          if (filtered.length > 0) {
            coursesData = filtered.map(c => createCourseTreeShell(c));
          }
          coursesList = getKnownCoursesList();
        }
      } catch (err) {
        logDiag('OCC:Modal', 'Course fetch note: ' + (err?.message || err));
      }
    }

    if (coursesList.length === 0) {
      modalCourseList.innerHTML = `
        <div style="padding:16px;text-align:center;color:var(--text-muted);font-size:11.5px;">
          No active semester courses detected. Please ensure you are logged into <a href="https://spectrum.um.edu.my" target="_blank" style="color:var(--accent);">spectrum.um.edu.my</a>.
        </div>
      `;
      return;
    }

    modalCourseList.innerHTML = coursesList.map(c => `
      <div class="occ-modal-course-row" style="display:flex;align-items:center;justify-content:space-between;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);padding:6px 10px;border-radius:6px;gap:10px;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:11.5px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${popupEscapeHtml(c.title)}">
            ${popupEscapeHtml(c.code)}
          </div>
          <div style="font-size:10.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${popupEscapeHtml(c.title)}">
            ${popupEscapeHtml(c.title)}
          </div>
        </div>
        <div class="occ-input-wrap" style="width:84px;flex-shrink:0;">
          <span class="occ-prefix" style="font-size:10px;padding:0 4px;">OCC</span>
          <input type="number" min="1" max="50" class="occ-modal-course-inp" data-course-id="${c.id}" value="${popupEscapeHtml(courseOccs[c.id] || '')}" placeholder="e.g. 4" style="font-size:12px;font-weight:700;text-align:center;padding:4px 6px;">
        </div>
      </div>
    `).join('');
  }

  function closeOccSetupModal() {
    const knownCourses = getKnownCoursesList();
    const hasConfiguredAllOccs = knownCourses.length > 0 && knownCourses.every(c => courseOccs && courseOccs[c.id]);
    if (!hasConfiguredAllOccs && (!courseOccs || Object.keys(courseOccs).length === 0)) {
      // Mandatory: Cannot close until OCCs are set!
      return;
    }
    if (occSetupModal) occSetupModal.style.display = 'none';
  }
