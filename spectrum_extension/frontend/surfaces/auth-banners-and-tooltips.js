// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Reactive Language UI Refresh Bridge (triggers live re-render without requiring browser refresh)
  function applyLanguageUiRefresh() {
    updateSidebarLabels();
    updateHeaderTranslations();
    updatePreferencesTranslations();
    updateMaterialsTranslations();
    updateTimetableTranslations();
    updateFullTabHeader();

    const isFull = document.body.classList.contains('is-full-tab');
    if (isFull) {
      if (typeof setFullTabMode === 'function') {
        setFullTabMode(currentFullTabMode);
      }
      if (currentFullTabMode === 'materials') {
        if (typeof popupRenderCourseTreeShells === 'function') popupRenderCourseTreeShells();
        else if (typeof window !== 'undefined' && typeof window.renderCourseTreeShells === 'function') window.renderCourseTreeShells();
      }
    } else {
      const activeBtn = document.querySelector('.primary-tab-btn.active');
      const tabId = activeBtn ? activeBtn.dataset.tab : (typeof currentTab !== 'undefined' ? currentTab : 'tab-activities');
      if (typeof switchTab === 'function') {
        switchTab(tabId);
      }
      if (tabId === 'tab-activities') {
        if (typeof renderAllActivities === 'function') renderAllActivities();
        if (typeof syncPopupActivityStreams === 'function') syncPopupActivityStreams();
        if (typeof renderMiniCalendar === 'function') renderMiniCalendar();
        let targetD = activeDateFilterObj;
        if (!targetD && miniCalSelectedDateKey) {
          const parts = miniCalSelectedDateKey.split('-').map(Number);
          if (parts.length >= 3 && !isNaN(parts[0])) {
            targetD = new Date(parts[0], parts[1] - 1, parts[2]);
          }
        }
        if (typeof updateDateHeroHeader === 'function') updateDateHeroHeader(targetD || new Date());
        if (typeof renderCourseFilterMatrix === 'function') renderCourseFilterMatrix();
      } else if (tabId === 'tab-timetable') {
        if (typeof renderTimetableMode === 'function') renderTimetableMode();
      } else if (tabId === 'tab-materials') {
        if (typeof popupRenderCourseTreeShells === 'function') popupRenderCourseTreeShells();
      } else if (tabId === 'tab-filters') {
        if (typeof popupRenderOccPreferencesTable === 'function') popupRenderOccPreferencesTable();
        if (typeof popupRenderHiddenAttendanceSettings === 'function') popupRenderHiddenAttendanceSettings();
      }
    }
    if (typeof syncRailCounts === 'function') syncRailCounts();
  }

  // ── Global Event-Delegated Card Tooltip & Popover System ──
  function popupInitCardTooltips() {
    function getAttPopover() {
      let el = document.getElementById('attendance-rate-popover');
      if (!el) {
        el = document.createElement('div');
        el.id = 'attendance-rate-popover';
        el.className = 'attendance-rate-popover';
        document.body.appendChild(el);
      }
      return el;
    }

    function getRailOverlay() {
      let el = document.getElementById('rail-tooltip-overlay');
      if (!el) {
        el = document.createElement('div');
        el.id = 'rail-tooltip-overlay';
        document.body.appendChild(el);
      }
      return el;
    }

    let activeAttTarget = null;
    let activeGeneralTarget = null;
    let tooltipTimer = null;

    document.addEventListener('mouseover', (e) => {
      // 0. Exclude all sidebar rail items: they have built-in .rail-expand-label attached to the icon
      if (e.target.closest('.left-rail, .rail-btn-icon, .rail-toggle-pill, .rail-mode-item, .rail-lang-btn')) {
        const railOverlay = document.getElementById('rail-tooltip-overlay');
        if (railOverlay) railOverlay.classList.remove('visible');
        return;
      }

      // 1. Dedicated Rich Attendance Stats Popover
      const attBadge = e.target.closest('.att-rate-badge, .course-att-rate-badge');
      if (attBadge) {
        const attPopover = getAttPopover();
        if (activeAttTarget === attBadge) return;
        activeAttTarget = attBadge;
        clearTimeout(tooltipTimer);

        const railOverlay = document.getElementById('rail-tooltip-overlay');
        if (railOverlay) railOverlay.classList.remove('visible');

        const attended = attBadge.dataset.attended || '0';
        const passed = attBadge.dataset.passed || '0';
        const takenPct = attBadge.dataset.takenPct || '100%';
        const allPct = attBadge.dataset.allPct || '0%';
        const total = attBadge.dataset.total || '0';
        const tone = attBadge.dataset.tone || 'tone-good';
        const statusLabel = (tone === 'tone-good') ? 'Good Standing' : (tone === 'tone-warn' ? 'Caution' : 'Critical');

        attPopover.innerHTML = `
          <div class="att-pop-header">
            <span class="att-pop-title">Attendance Overview</span>
            <span class="att-pop-status-badge ${popupEscapeHtml(tone)}">${popupEscapeHtml(statusLabel)}</span>
          </div>
          <div class="att-pop-grid">
            <div class="att-pop-row">
              <span class="att-pop-label">Sessions Attended</span>
              <span class="att-pop-val">${popupEscapeHtml(attended)} / ${popupEscapeHtml(passed)} passed <span class="att-pop-val-sub">(${popupEscapeHtml(takenPct)})</span></span>
            </div>
            <div class="att-pop-row">
              <span class="att-pop-label">Semester Progress</span>
              <span class="att-pop-val">${popupEscapeHtml(allPct)} <span class="att-pop-val-sub">(${popupEscapeHtml(attended)} of ${popupEscapeHtml(total)} total)</span></span>
            </div>
          </div>
          <div class="att-pop-footer">
            <span>↗ Click badge to verify on SPeCTRUM</span>
          </div>
        `;

        const rect = attBadge.getBoundingClientRect();
        const popWidth = 265;
        const popHeight = 98;

        let left = rect.left + (rect.width / 2) - (popWidth / 2);
        left = Math.max(10, Math.min(window.innerWidth - popWidth - 10, left));

        const isAbove = (rect.top >= popHeight + 12);
        let top = isAbove ? (rect.top - popHeight - 6) : (rect.bottom + 6);
        top = Math.max(10, Math.min(window.innerHeight - popHeight - 10, top));

        attPopover.style.left = `${left}px`;
        attPopover.style.top = `${top}px`;
        attPopover.classList.add('visible');
        return;
      }

      // 2. General Simple Tooltips (Course title, etc.) — exclude rail monograms handled cleanly to their right
      const target = e.target.closest('[data-tooltip]:not(.has-rail-tooltip):not(.rail-monogram-btn):not(.matrix-monogram-btn):not(.att-rate-badge):not(.course-att-rate-badge)');
      if (!target) return;
      if (activeGeneralTarget === target) return;

      const text = target.dataset.tooltip || target.getAttribute('title');
      if (!text) return;

      const railOverlay = getRailOverlay();
      activeGeneralTarget = target;
      clearTimeout(tooltipTimer);

      railOverlay.textContent = text;
      const rect = target.getBoundingClientRect();
      const isAbove = rect.top >= 65;
      const top = isAbove ? (rect.top - 6) : (rect.bottom + 6);
      const left = Math.max(140, Math.min(window.innerWidth - 140, rect.left + (rect.width / 2)));
      const baseTransform = isAbove ? 'translate(-50%, -100%)' : 'translate(-50%, 0)';

      railOverlay.style.left = `${left}px`;
      railOverlay.style.top = `${top}px`;
      railOverlay.style.transform = `${baseTransform} scale(0.95)`;

      tooltipTimer = requestAnimationFrame(() => {
        railOverlay.classList.add('visible');
        railOverlay.style.transform = `${baseTransform} scale(1)`;
      });
    });

    document.addEventListener('mouseout', (e) => {
      if (activeAttTarget) {
        if (!e.relatedTarget || !activeAttTarget.contains(e.relatedTarget)) {
          const attPopover = document.getElementById('attendance-rate-popover');
          if (attPopover) attPopover.classList.remove('visible');
          activeAttTarget = null;
        }
      }
      if (activeGeneralTarget) {
        if (!e.relatedTarget || !activeGeneralTarget.contains(e.relatedTarget)) {
          clearTimeout(tooltipTimer);
          const railOverlay = document.getElementById('rail-tooltip-overlay');
          if (railOverlay) railOverlay.classList.remove('visible');
          activeGeneralTarget = null;
        }
      }
    });

    // Delegated click handler to guarantee view=5 opens in a new tab even inside Chrome extension popup
    document.addEventListener('click', (e) => {
      const badge = e.target.closest('.att-rate-badge, .course-att-rate-badge');
      if (badge && badge.dataset.view5Url) {
        e.preventDefault();
        e.stopPropagation();
        const url = badge.dataset.view5Url;
        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url });
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      }
    });

    window.addEventListener('scroll', () => {
      const attPopover = document.getElementById('attendance-rate-popover');
      if (attPopover) attPopover.classList.remove('visible');
      const railOverlay = document.getElementById('rail-tooltip-overlay');
      if (railOverlay) railOverlay.classList.remove('visible');
      activeAttTarget = null;
      activeGeneralTarget = null;
    }, true);
  }
