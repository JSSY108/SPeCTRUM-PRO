// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Extract start time in minutes for attendance session objects (0..1439)
  function getAttendanceSessionStartMinutes(att, sess, dateKey) {
    if (!att && !sess) return 720;
    try {
      if (typeof popupComputeAttendanceCardViewModel === 'function') {
        const vm = popupComputeAttendanceCardViewModel(att || {}, {
          session: sess,
          timeStr: sess?.time || sess?.dateStr || att?.activeSession?.time,
          dateKey: dateKey || sess?.dateKey,
          date: sess?.date
        });
        if (vm && typeof vm.startHour === 'number' && !isNaN(vm.startHour)) {
          return vm.startHour * 60 + (vm.startMin || 0);
        }
      }
    } catch (e) {}

    const cand = sess?.time || sess?.dateStr || sess?.desc || att?.activeSession?.time || '';
    if (cand && typeof cand === 'string') {
      const parsed = (typeof popupParseTimeRangeRobust === 'function') ? popupParseTimeRangeRobust(cand) : null;
      if (parsed && typeof parsed.startHour === 'number' && !isNaN(parsed.startHour)) {
        return parsed.startHour * 60 + (parsed.startMin || 0);
      }
    }
    return 720;
  }

  function setSpineFocalRatio(ratio, showGuideline = false) {
    const r = Math.max(0.15, Math.min(0.85, ratio));
    spineFocalRatio = r;
    try {
      localStorage.setItem('spectrum_spine_focal_ratio', String(r));
    } catch (e) {}
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ spineFocalRatio: r });
    }
    syncSpineFocalUI();
    updateActiveSpineNode();

    if (showGuideline) {
      renderSpineFocalGuideline();
    }
  }
  function renderSpineFocalGuideline() {
    const fulllistWrap = document.getElementById('fulllist-wrapper');
    const isFullTabList = fulllistWrap && fulllistWrap.style.display !== 'none';
    const stream = isFullTabList ? (document.getElementById('fulllist-cards-feed') || fulllistWrap) : (document.getElementById('popup-cards-stream') || document.querySelector('.split-cards-stream'));
    if (!stream) return;

    let guideline = stream.querySelector('#spine-focal-guideline');
    if (!guideline) {
      guideline = document.createElement('div');
      guideline.id = 'spine-focal-guideline';
      guideline.className = 'spine-focal-guideline';
      guideline.innerHTML = `<span class="focal-guideline-badge">● Dot Trigger: ${Math.round(spineFocalRatio * 100)}%</span>`;
      stream.appendChild(guideline);
    }

    const targetY = stream.scrollTop + (stream.clientHeight * spineFocalRatio);
    guideline.style.top = `${targetY}px`;
    const badge = guideline.querySelector('.focal-guideline-badge');
    if (badge) {
      const pct = Math.round(spineFocalRatio * 100);
      badge.textContent = `● Dot Trigger: ${pct}% ${pct === 50 ? '(Middle)' : ''}`;
    }

    guideline.classList.add('is-visible');
    clearTimeout(guidelineTimeout);
    guidelineTimeout = setTimeout(() => {
      guideline.classList.remove('is-visible');
    }, 1400);
  }

  function syncSpineFocalUI() {
    const percent = Math.round(spineFocalRatio * 100);
    const labelText = `${percent}% ${percent === 50 ? '(Mid)' : (percent < 50 ? '(Upper)' : '(Lower)')}`;

    const toolSlider = document.getElementById('toolbar-spine-focal-slider');
    const toolVal = document.getElementById('toolbar-spine-focal-val');
    if (toolSlider) toolSlider.value = percent;
    if (toolVal) toolVal.textContent = labelText;

    const prefSlider = document.getElementById('pref-spine-focal-slider');
    const prefVal = document.getElementById('pref-spine-focal-label');
    const prefBadge = document.getElementById('pref-spine-focal-badge');
    if (prefSlider) prefSlider.value = percent;
    if (prefVal) prefVal.textContent = `${percent}% ${percent === 50 ? '(Middle of Screen)' : ''}`;
    if (prefBadge) prefBadge.textContent = `${percent}% ${percent === 50 ? 'MID' : ''}`;
  }

  function initSpineFocalControls() {
    syncSpineFocalUI();

    const toolSlider = document.getElementById('toolbar-spine-focal-slider');
    if (toolSlider && !toolSlider._hasFocalListener) {
      toolSlider._hasFocalListener = true;
      toolSlider.addEventListener('input', (e) => {
        setSpineFocalRatio(parseFloat(e.target.value) / 100, true);
      });
    }

    const prefSlider = document.getElementById('pref-spine-focal-slider');
    if (prefSlider && !prefSlider._hasFocalListener) {
      prefSlider._hasFocalListener = true;
      prefSlider.addEventListener('input', (e) => {
        setSpineFocalRatio(parseFloat(e.target.value) / 100, true);
      });
    }

    document.querySelectorAll('.btn-focal-preset').forEach(btn => {
      if (!btn._hasPresetListener) {
        btn._hasPresetListener = true;
        btn.addEventListener('click', () => {
          const val = parseFloat(btn.dataset.val);
          if (!isNaN(val)) setSpineFocalRatio(val / 100, true);
        });
      }
    });
  }

  function updateActiveSpineNode() {
    // Collect all visible date groups across feeds
    const groups = Array.from(document.querySelectorAll('.spine-date-group')).filter(g => g.offsetParent !== null);
    if (!groups.length) return;

    const fulllistWrap = document.getElementById('fulllist-wrapper');
    const isFullTabList = fulllistWrap && fulllistWrap.style.display !== 'none';
    const stream = isFullTabList ? (document.getElementById('fulllist-cards-feed') || fulllistWrap) : (document.getElementById('popup-cards-stream') || document.querySelector('.split-cards-stream'));
    const streamRect = stream ? stream.getBoundingClientRect() : { top: 0, height: window.innerHeight };

    // Focal line: uses spineFocalRatio (default 0.40 = balanced focal zone)
    const ratio = (typeof spineFocalRatio === 'number' && !isNaN(spineFocalRatio)) ? spineFocalRatio : 0.40;
    const focalLine = streamRect.top + (streamRect.height * ratio);

    const todayGroup = groups.find(g => g.classList.contains('group-today'));

    let activeGroup = null;

    // Priority 1: Scrolled to top
    if (stream && stream.scrollTop <= 15) {
      if (todayGroup && stream._isScrollingToToday) {
        // While programmatically scrolling/settling to Today, preserve Today as active
        activeGroup = todayGroup;
      } else {
        if (todayGroup) {
          const tRect = todayGroup.getBoundingClientRect();
          // If today is within upper viewport area, start with Today as default active
          if (tRect.top >= streamRect.top - 20 && tRect.top <= streamRect.top + (streamRect.height * 0.65)) {
            activeGroup = todayGroup;
          }
        }
        if (!activeGroup) activeGroup = groups[0];
      }
    }
    // Priority 2: Scrolled to bottom
    else if (stream && (stream.scrollTop + stream.clientHeight >= stream.scrollHeight - 25)) {
      activeGroup = groups[groups.length - 1];
    }
    // Priority 3: Determine which date group / card is occupying the focal line
    else {
      // First check if todayGroup is in the focal vicinity (±45px)
      if (todayGroup) {
        const tRect = todayGroup.getBoundingClientRect();
        if (tRect.top - 45 <= focalLine && tRect.bottom + 45 >= focalLine) {
          activeGroup = todayGroup;
        }
      }

      if (!activeGroup) {
        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          const gr = g.getBoundingClientRect();
          const isEmpty = !g.querySelector('.spine-date-cards') || g.querySelectorAll('.spectrum-card').length === 0;
          const topBound = isEmpty ? (gr.top - 35) : gr.top;
          const bottomBound = isEmpty ? (gr.bottom + 35) : gr.bottom;

          // If the group (header + cards, or empty node reach) spans across the focal line
          if (topBound <= focalLine && bottomBound >= focalLine) {
            activeGroup = g;
            break;
          }

          // If group is before focalLine, keep as candidate
          if (gr.top <= focalLine) {
            activeGroup = g;
          } else {
            // This group starts below the focalLine
            break;
          }
        }
      }
    }

    if (!activeGroup && groups.length > 0) {
      activeGroup = todayGroup || groups[0];
    }

    groups.forEach(g => {
      const isActive = (g === activeGroup);
      g.classList.toggle('is-active', isActive);
      const dot = g.querySelector('.spine-node-dot');
      if (dot) dot.classList.toggle('is-active', isActive);
    });
  }

  function scrollSpineToToday(container, immediate = true) {
    if (!container) return;

    // Helper to dynamically find the today group or closest date node
    function findTodayNode() {
      if (!container || !container.isConnected) return null;
      let tg = container.querySelector('.spine-date-group.group-today');
      if (tg && tg.isConnected) return tg;

      const allGroups = Array.from(container.querySelectorAll('.spine-date-group'));
      if (!allGroups.length) return null;

      const todayMs = new Date().setHours(0, 0, 0, 0);
      let closest = allGroups[0];
      let minDiff = Infinity;
      allGroups.forEach(g => {
        const k = g.dataset.dateKey;
        if (k) {
          const dMs = new Date(k + 'T12:00:00').getTime();
          if (!isNaN(dMs)) {
            const diff = Math.abs(dMs - todayMs);
            if (diff < minDiff) {
              minDiff = diff;
              closest = g;
            }
          }
        }
      });
      return closest;
    }

    // Set scroll lock flag to prevent premature activeGroup stealing before layout settles
    container._isScrollingToToday = true;
    if (container._todayScrollTimer) clearTimeout(container._todayScrollTimer);
    container._todayScrollTimer = setTimeout(() => {
      container._isScrollingToToday = false;
    }, 700);

    // Bind manual user scroll listener to instantly cancel programmatic scroll flag
    if (!container._hasUserManualScrollDetector) {
      container._hasUserManualScrollDetector = true;
      const cancelProgrammatic = () => { container._isScrollingToToday = false; };
      container.addEventListener('wheel', cancelProgrammatic, { passive: true });
      container.addEventListener('touchmove', cancelProgrammatic, { passive: true });
    }

    // Immediately grant active focal dot to TODAY so it starts solid black without waiting
    const initialTarget = findTodayNode();
    if (initialTarget) {
      const allGroups = container.querySelectorAll('.spine-date-group');
      allGroups.forEach(g => {
        const isTarget = (g === initialTarget);
        g.classList.toggle('is-active', isTarget);
        const dot = g.querySelector('.spine-node-dot');
        if (dot) dot.classList.toggle('is-active', isTarget);
      });
    }

    const doScroll = () => {
      const target = findTodayNode();
      if (!target) return;

      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const viewH = container.clientHeight || cRect.height || 400;

      // 1. Static offset calculation (independent of transient paint or scroll states)
      let staticOffset = 0;
      let el = target;
      while (el && el !== container && el !== document.body) {
        staticOffset += el.offsetTop;
        el = el.offsetParent;
      }

      // 2. Dynamic offset from bounding client rects (when rendered and painted)
      const dynamicOffset = (tRect.top - cRect.top) + container.scrollTop;
      const useDynamic = (tRect.height > 0 && cRect.height > 0 && dynamicOffset > 0 && Math.abs(dynamicOffset - staticOffset) < 300);
      const chosenOffset = useDynamic ? dynamicOffset : staticOffset;

      const focalRatio = (typeof spineFocalRatio === 'number' && !isNaN(spineFocalRatio)) ? spineFocalRatio : 0.40;
      const targetScroll = Math.max(0, Math.round(chosenOffset - (viewH * focalRatio)));

      // 3. Scroll container directly
      const prevBehavior = container.style.scrollBehavior;
      container.style.scrollBehavior = immediate ? 'auto' : 'smooth';
      container.scrollTop = targetScroll;
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: targetScroll, behavior: immediate ? 'auto' : 'smooth' });
      }

      // 4. Native fallback if direct scroll did not move but target is far from top
      if (typeof target.scrollIntoView === 'function' && container.scrollTop === 0 && targetScroll > 40) {
        try {
          target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: immediate ? 'auto' : 'smooth' });
        } catch (e) {}
      }

      // 5. Restore scroll behavior and update active dot
      requestAnimationFrame(() => {
        container.style.scrollBehavior = prevBehavior || 'smooth';
        updateActiveSpineNode();
      });
    };

    // Staggered attempts to guarantee layout settling across font/image expansions
    [0, 25, 75, 180, 350, 600].forEach(delay => {
      setTimeout(doScroll, delay);
    });
  }
