// Shared state, course filter dropdown, collapsible sections, countdowns, badges, and view shells for full-tab Due & Updates.

const DU_COURSE_PALETTE = ['#60a5fa', '#a78bfa', '#f59e0b', '#f87171', '#f472b6', '#34d399', '#22d3ee', '#fb923c'];
const DU_DEFAULT_COLLAPSED = new Set(['due:done']);

const duState = {
  loaded: false,
  layout: 'split',
  grouping: 'date',
  hiddenCourses: new Set(),
  collapsed: new Set(),
  starred: new Set(),
  lastSeenAt: 0,
  seenIds: new Set()
};

function duIsSectionClosed(id) {
  const secId = String(id || '');
  if (DU_DEFAULT_COLLAPSED.has(secId)) {
    return !duState.collapsed.has(secId + ':open');
  }
  return duState.collapsed.has(secId);
}

let duDueTickerId = null;
let duLoadPromise = null;
let duDocDropdownBound = false;
let duStorageSyncBound = false;
const duPendingWrites = new Map();
let duKeepingDropdownOpen = null;

function duNormalizeFullTabMode(mode) {
  if (mode === 'timeline') return 'due';
  if (mode === 'list') return 'updates';
  return mode;
}

function duEsc(value) {
  const str = value === null || value === undefined ? '' : String(value);
  return str.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function duArrayToSet(val) {
  if (!Array.isArray(val)) return new Set();
  const out = new Set();
  for (let i = 0; i < val.length; i++) {
    const item = val[i];
    if (item !== null && item !== undefined && item !== '') {
      out.add(String(item));
    }
  }
  return out;
}

function duLoadState() {
  if (duState.loaded) return Promise.resolve();
  if (duLoadPromise) return duLoadPromise;

  duLoadPromise = (async () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === 'function') {
        const keys = [
          'dueLayout',
          'updatesGrouping',
          'dueUpdatesHiddenCourses',
          'dueUpdatesCollapsed',
          'starredAnnouncementIds',
          'updatesSeenIds',
          'updatesLastSeenAt'
        ];
        const res = await chrome.storage.local.get(keys);
        if (res && typeof res === 'object') {
          duState.layout = (res.dueLayout === 'board' || res.dueLayout === 'split') ? res.dueLayout : 'split';
          duState.grouping = (res.updatesGrouping === 'course' || res.updatesGrouping === 'date') ? res.updatesGrouping : 'date';
          duState.hiddenCourses = duArrayToSet(res.dueUpdatesHiddenCourses);
          duState.collapsed = duArrayToSet(res.dueUpdatesCollapsed);
          duState.starred = duArrayToSet(res.starredAnnouncementIds);
          duState.seenIds = duArrayToSet(res.updatesSeenIds);

          if (typeof res.updatesLastSeenAt === 'number' && Number.isFinite(res.updatesLastSeenAt)) {
            duState.lastSeenAt = res.updatesLastSeenAt;
          } else {
            duState.lastSeenAt = Date.now();
            duSaveState(['updatesLastSeenAt']);
          }
        } else {
          duState.lastSeenAt = Date.now();
        }
      } else {
        duState.lastSeenAt = Date.now();
      }
    } catch (err) {
      duState.lastSeenAt = Date.now();
      console.warn('[SPeCTRUM Pro] duLoadState failed:', err);
    }
    duState.loaded = true;
    duBindStorageSync();
  })();

  return duLoadPromise;
}

function duSameSet(a, b) {
  if (a.size !== b.size) return false;
  for (const v of a) {
    if (!b.has(v)) return false;
  }
  return true;
}

function duOnStorageChanged(changes, area) {
  if (area !== 'local' || !changes || typeof changes !== 'object') return;

  let differs = false;

  const setLayout = (val) => {
    const next = (val === 'board' || val === 'split') ? val : 'split';
    if (next !== duState.layout) {
      duState.layout = next;
      differs = true;
    }
  };
  const setGrouping = (val) => {
    const next = (val === 'course' || val === 'date') ? val : 'date';
    if (next !== duState.grouping) {
      duState.grouping = next;
      differs = true;
    }
  };
  const setSet = (prop, val) => {
    const next = duArrayToSet(val);
    if (!duSameSet(duState[prop], next)) {
      duState[prop] = next;
      differs = true;
    }
  };

  const isOwnEcho = (key) => {
    const q = duPendingWrites.get(key);
    if (!q) return false;
    const s = JSON.stringify(changes[key].newValue);
    const idx = q.indexOf(s);
    if (idx === -1) return false;
    q.splice(0, idx + 1);
    return true;
  };

  if (changes.dueLayout && !isOwnEcho('dueLayout')) setLayout(changes.dueLayout.newValue);
  if (changes.updatesGrouping && !isOwnEcho('updatesGrouping')) setGrouping(changes.updatesGrouping.newValue);
  if (changes.dueUpdatesHiddenCourses && !isOwnEcho('dueUpdatesHiddenCourses')) setSet('hiddenCourses', changes.dueUpdatesHiddenCourses.newValue);
  if (changes.dueUpdatesCollapsed && !isOwnEcho('dueUpdatesCollapsed')) setSet('collapsed', changes.dueUpdatesCollapsed.newValue);
  if (changes.starredAnnouncementIds && !isOwnEcho('starredAnnouncementIds')) setSet('starred', changes.starredAnnouncementIds.newValue);
  if (changes.updatesSeenIds && !isOwnEcho('updatesSeenIds')) setSet('seenIds', changes.updatesSeenIds.newValue);
  if (changes.updatesLastSeenAt && !isOwnEcho('updatesLastSeenAt')) {
    const val = changes.updatesLastSeenAt.newValue;
    if (typeof val === 'number' && Number.isFinite(val) && val !== duState.lastSeenAt) {
      duState.lastSeenAt = val;
      differs = true;
    }
  }

  if (!differs) return;

  if (typeof currentFullTabMode !== 'undefined') {
    if (currentFullTabMode === 'due' && typeof renderDueView === 'function') renderDueView();
    else if (currentFullTabMode === 'updates' && typeof renderUpdatesView === 'function') renderUpdatesView();
  }
  if (typeof duUpdateRailBadges === 'function') duUpdateRailBadges();
}

function duBindStorageSync() {
  if (duStorageSyncBound) return;
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged || typeof chrome.storage.onChanged.addListener !== 'function') {
    return;
  }
  duStorageSyncBound = true;
  chrome.storage.onChanged.addListener(duOnStorageChanged);
}

function duSaveState(keys) {
  if (!Array.isArray(keys) || keys.length === 0) return;
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local || typeof chrome.storage.local.set !== 'function') {
    return;
  }

  const payload = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === 'dueLayout') payload.dueLayout = duState.layout;
    else if (k === 'updatesGrouping') payload.updatesGrouping = duState.grouping;
    else if (k === 'dueUpdatesHiddenCourses') payload.dueUpdatesHiddenCourses = Array.from(duState.hiddenCourses);
    else if (k === 'dueUpdatesCollapsed') payload.dueUpdatesCollapsed = Array.from(duState.collapsed);
    else if (k === 'starredAnnouncementIds') payload.starredAnnouncementIds = Array.from(duState.starred);
    else if (k === 'updatesLastSeenAt') payload.updatesLastSeenAt = duState.lastSeenAt;
    else if (k === 'updatesSeenIds') payload.updatesSeenIds = Array.from(duState.seenIds);
  }

  if (Object.keys(payload).length === 0) return;

  const serialized = {};
  const payloadKeys = Object.keys(payload);
  for (let i = 0; i < payloadKeys.length; i++) {
    const k = payloadKeys[i];
    const q = duPendingWrites.get(k) || [];
    serialized[k] = JSON.stringify(payload[k]);
    q.push(serialized[k]);
    if (q.length > 20) q.shift();
    duPendingWrites.set(k, q);
  }
  const forgetPending = () => {
    for (let i = 0; i < payloadKeys.length; i++) {
      const q = duPendingWrites.get(payloadKeys[i]);
      if (!q) continue;
      const idx = q.lastIndexOf(serialized[payloadKeys[i]]);
      if (idx !== -1) q.splice(idx, 1);
    }
  };

  try {
    const res = chrome.storage.local.set(payload);
    if (res && typeof res.catch === 'function') {
      res.catch((err) => {
        forgetPending();
        console.warn('[SPeCTRUM Pro] duSaveState failed:', err);
      });
    }
  } catch (err) {
    forgetPending();
    console.warn('[SPeCTRUM Pro] duSaveState failed:', err);
  }
}

function duCourseList() {
  const byCode = new Map();
  const sources = [
    Array.isArray(assignmentsData) ? assignmentsData : [],
    Array.isArray(announcementsData) ? announcementsData : []
  ];

  for (let s = 0; s < sources.length; s++) {
    const list = sources[s];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || !item.courseCode) continue;
      const code = String(item.courseCode).trim();
      if (!code) continue;
      const rawName = item.courseName ? String(item.courseName).trim() : '';
      if (!byCode.has(code)) {
        byCode.set(code, rawName);
      } else if (!byCode.get(code) && rawName) {
        byCode.set(code, rawName);
      }
    }
  }

  const codes = Array.from(byCode.keys()).sort((a, b) => a.localeCompare(b));
  return codes.map((code, index) => ({
    code,
    name: byCode.get(code) || '',
    color: DU_COURSE_PALETTE[index % DU_COURSE_PALETTE.length]
  }));
}

function duIsCourseVisible(code) {
  const norm = (code === null || code === undefined) ? '' : String(code).trim();
  return !duState.hiddenCourses.has(norm);
}

function duCloseCourseDropdowns() {
  duKeepingDropdownOpen = null;
  const drops = document.querySelectorAll('.du-cdrop');
  drops.forEach((drop) => {
    drop.classList.remove('open');
    const btn = drop.querySelector('.du-cdrop-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
}

function duEnsureDocDropdownListeners() {
  if (duDocDropdownBound || typeof document === 'undefined') return;
  duDocDropdownBound = true;

  document.addEventListener('click', (e) => {
    const openDrops = document.querySelectorAll('.du-cdrop.open');
    if (!openDrops.length) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : null;
    openDrops.forEach((drop) => {
      const clickedInside = path ? path.includes(drop) : drop.contains(e.target);
      if (!clickedInside) {
        drop.classList.remove('open');
        const btn = drop.querySelector('.du-cdrop-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const openDrop = document.querySelector('.du-cdrop.open');
    if (!openDrop) return;
    e.preventDefault();
    e.stopPropagation();
    duCloseCourseDropdowns();
    const btn = openDrop.querySelector('.du-cdrop-btn');
    if (btn) btn.focus();
  });
}

function duRenderCourseDropdown(container, onChange) {
  if (!container) return;
  duEnsureDocDropdownListeners();
  container._duOnChange = onChange;

  const keepOpen = duKeepingDropdownOpen === container || container.classList.contains('open');
  let focusCode = null;
  let focusAction = null;
  let focusBtn = false;
  if (typeof document !== 'undefined' && document.activeElement && container.contains(document.activeElement)) {
    const active = document.activeElement;
    if (active.hasAttribute('data-code')) {
      focusCode = active.getAttribute('data-code');
    } else if (active.hasAttribute('data-du-drop-action')) {
      focusAction = active.getAttribute('data-du-drop-action');
    } else if (active.classList.contains('du-cdrop-btn')) {
      focusBtn = true;
    }
  }

  const courses = duCourseList();
  const ticked = courses.filter((c) => duIsCourseVisible(c.code));

  let labelText;
  if (ticked.length === courses.length) {
    labelText = t('dueUpdates', 'allCourses');
  } else if (ticked.length === 0) {
    labelText = t('dueUpdates', 'noCourses');
  } else if (ticked.length <= 2) {
    labelText = ticked.map((c) => c.code).join(', ');
  } else {
    labelText = t('dueUpdates', 'someCourses', { n: ticked.length, m: courses.length });
  }

  const dotsHtml = ticked.map((c) => `<i style="background:${duEsc(c.color)}"></i>`).join('');
  const chevSvg = '<svg class="du-chev" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 4.5l3 3 3-3"/></svg>';
  const tickSvg = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2.5 6.2l2.3 2.3 4.7-5"/></svg>';

  const pillsHtml = courses.map((c) => {
    const isOn = duIsCourseVisible(c.code);
    return (
      `<button type="button" class="du-cpill${isOn ? ' on' : ''}" data-code="${duEsc(c.code)}" style="--cc:${duEsc(c.color)}">` +
      `<span class="du-cbox">${tickSvg}</span>` +
      `<span class="du-cpill-code">${duEsc(c.code)}</span>` +
      `<span class="du-nm">${duEsc(c.name)}</span>` +
      `</button>`
    );
  }).join('');

  container.classList.toggle('open', keepOpen);
  container.innerHTML =
    `<button type="button" class="du-cdrop-btn" aria-haspopup="true" aria-expanded="${keepOpen ? 'true' : 'false'}">` +
    `<span class="du-dots">${dotsHtml}</span>` +
    `<span class="du-lbl">${duEsc(t('dueUpdates', 'courses'))}</span>` +
    `<span class="du-cdrop-cur">${duEsc(labelText)}</span>` +
    chevSvg +
    `</button>` +
    `<div class="du-cdrop-panel">` +
    pillsHtml +
    `<div class="du-cdrop-foot">` +
    `<button type="button" data-du-drop-action="select-all">${duEsc(t('dueUpdates', 'selectAll'))}</button>` +
    `<button type="button" data-du-drop-action="clear">${duEsc(t('dueUpdates', 'clear'))}</button>` +
    `</div>` +
    `</div>`;

  if (focusCode !== null || focusAction !== null || focusBtn) {
    let targetEl = null;
    if (focusCode !== null) {
      targetEl = Array.from(container.querySelectorAll('.du-cpill')).find((el) => el.getAttribute('data-code') === focusCode) || null;
    } else if (focusAction !== null) {
      targetEl = container.querySelector(`[data-du-drop-action="${focusAction}"]`);
    } else if (focusBtn) {
      targetEl = container.querySelector('.du-cdrop-btn');
    }
    if (targetEl && typeof targetEl.focus === 'function') {
      try { targetEl.focus({ preventScroll: true }); } catch (e) { targetEl.focus(); }
    }
  }

  if (container.dataset.duBound !== '1') {
    container.dataset.duBound = '1';
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('.du-cdrop-btn');
      if (btn && container.contains(btn)) {
        const willOpen = !container.classList.contains('open');
        duCloseCourseDropdowns();
        if (willOpen) {
          container.classList.add('open');
          btn.setAttribute('aria-expanded', 'true');
        }
        return;
      }

      const pill = e.target.closest('.du-cpill');
      const footBtn = e.target.closest('[data-du-drop-action]');
      if (!pill && !footBtn) return;

      if (pill && container.contains(pill)) {
        const code = pill.getAttribute('data-code');
        if (!code) return;
        if (duState.hiddenCourses.has(code)) duState.hiddenCourses.delete(code);
        else duState.hiddenCourses.add(code);
      } else if (footBtn && container.contains(footBtn)) {
        const action = footBtn.getAttribute('data-du-drop-action');
        if (action === 'select-all') {
          duState.hiddenCourses.clear();
        } else if (action === 'clear') {
          duCourseList().forEach((c) => duState.hiddenCourses.add(c.code));
        } else {
          return;
        }
      } else {
        return;
      }

      duSaveState(['dueUpdatesHiddenCourses']);
      duKeepingDropdownOpen = container;
      duRenderCourseDropdown(container, container._duOnChange);
      const cb = container._duOnChange;
      const res = typeof cb === 'function' ? cb() : null;
      Promise.resolve(res).finally(() => {
        if (duKeepingDropdownOpen === container) duKeepingDropdownOpen = null;
      });
    });
  }
}

function duSectionHtml(id, title, toneClass, count, bodyHtml) {
  const secId = String(id || '');
  const isClosed = duIsSectionClosed(secId);
  const chevSvg = '<svg class="du-chev" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 4.5l3 3 3-3"/></svg>';
  const cls = toneClass ? `du-grp ${duEsc(toneClass)}` : 'du-grp';
  return (
    `<div class="du-sec${isClosed ? ' closed' : ''}" data-sec="${duEsc(secId)}">` +
    `<button type="button" class="${cls}" aria-expanded="${isClosed ? 'false' : 'true'}">` +
    chevSvg +
    `<span>${duEsc(title)}</span>` +
    `<span class="du-n">${duEsc(count)}</span>` +
    `</button>` +
    `<div class="du-sec-body">${bodyHtml || ''}</div>` +
    `</div>`
  );
}

function duBindSections(root) {
  if (!root || root.dataset.duSecBound === '1') return;
  root.dataset.duSecBound = '1';
  root.addEventListener('click', (e) => {
    const grp = e.target.closest('.du-grp');
    if (!grp || !root.contains(grp)) return;
    const sec = grp.closest('.du-sec');
    if (!sec) return;
    const secId = sec.getAttribute('data-sec');
    const nowClosed = sec.classList.toggle('closed');
    grp.setAttribute('aria-expanded', nowClosed ? 'false' : 'true');
    if (secId) {
      if (DU_DEFAULT_COLLAPSED.has(secId)) {
        if (nowClosed) duState.collapsed.delete(secId + ':open');
        else duState.collapsed.add(secId + ':open');
      } else {
        if (nowClosed) duState.collapsed.add(secId);
        else duState.collapsed.delete(secId);
      }
      duSaveState(['dueUpdatesCollapsed']);
    }
  });
}

function duFormatCountdown(dueMs, nowMs) {
  if (!Number.isFinite(dueMs) || !Number.isFinite(nowMs)) return { text: '', tone: 'plain' };
  const diff = dueMs - nowMs;
  const MIN = 60000;
  const HOUR = 3600000;
  const DAY = 86400000;

  if (diff < 0) {
    const ago = -diff;
    if (ago < DAY) {
      const h = Math.max(1, Math.floor(ago / HOUR));
      return { text: t('dueUpdates', 'hoursAgo', { n: h }), tone: 'late' };
    }
    const d = Math.floor(ago / DAY);
    return { text: t('dueUpdates', 'daysAgo', { n: d }), tone: 'late' };
  }

  if (diff < HOUR) {
    const m = Math.max(1, Math.floor(diff / MIN));
    return { text: t('dueUpdates', 'inMin', { n: m }), tone: 'soon' };
  }

  if (diff < DAY) {
    const h = Math.floor(diff / HOUR);
    return { text: t('dueUpdates', 'inHours', { n: h }), tone: 'soon' };
  }

  const d = Math.floor(diff / DAY);
  return { text: t('dueUpdates', 'inDays', { n: d }), tone: 'plain' };
}

function duParseDueMs(raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
  if (typeof raw === 'number') return (Number.isFinite(raw) && raw > 0) ? raw : null;
  const ms = (raw instanceof Date) ? raw.getTime() : new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function duAllCoursesHidden() {
  const courses = duCourseList();
  return courses.length > 0 && !courses.some((c) => duIsCourseVisible(c.code));
}

function duDueBucketCounts(nowMs) {
  if (duAllCoursesHidden()) return { open: 0, overdue: 0, within24h: 0 };
  const now = (typeof nowMs === 'number' && Number.isFinite(nowMs)) ? nowMs : Date.now();
  const DAY = 86400000;
  const list = Array.isArray(assignmentsData) ? assignmentsData : [];
  const seen = new Set();

  let open = 0;
  let overdue = 0;
  let within24h = 0;

  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a) continue;
    if (a.isNotice === true) continue;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) continue;

    const code = a.courseCode ? String(a.courseCode).trim() : '';
    if (!duIsCourseVisible(code)) continue;

    const idKey = (a.id !== null && a.id !== undefined && a.id !== '') ? String(a.id) : null;
    if (idKey) {
      if (seen.has(idKey)) continue;
      seen.add(idKey);
    }

    const dueMs = duParseDueMs(a.dueDate);
    const submitted = Boolean(a.isSubmitted);

    if (submitted && dueMs !== null && dueMs < now) continue;

    if (!submitted) {
      open++;
      if (dueMs !== null && dueMs < now) {
        overdue++;
      } else if (dueMs !== null && dueMs >= now && dueMs < now + DAY) {
        within24h++;
      }
    }
  }

  return { open, overdue, within24h };
}

function duNewUpdatesCount() {
  if (duAllCoursesHidden()) return 0;
  const list = Array.isArray(announcementsData) ? announcementsData : [];
  const seen = new Set();
  let count = 0;

  for (let i = 0; i < list.length; i++) {
    const ann = list[i];
    if (!ann) continue;
    const code = ann.courseCode ? String(ann.courseCode).trim() : '';
    if (!duIsCourseVisible(code)) continue;
    if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(ann)) continue;

    const idKey = (ann.id !== null && ann.id !== undefined && ann.id !== '') ? String(ann.id) : null;
    if (idKey) {
      if (seen.has(idKey)) continue;
      seen.add(idKey);
      if (duState.starred.has(idKey)) continue;
      if (duState.seenIds.has(idKey)) continue;
    }

    const ts = typeof ann.timestamp === 'number' ? ann.timestamp : Number(ann.timestamp);
    if (Number.isFinite(ts) && ts > duState.lastSeenAt) {
      count++;
    }
  }

  return count;
}

function duVisibleAnnouncementsCount() {
  if (duAllCoursesHidden()) return 0;
  const list = Array.isArray(announcementsData) ? announcementsData : [];
  const seen = new Set();
  let count = 0;

  for (let i = 0; i < list.length; i++) {
    const ann = list[i];
    if (!ann) continue;
    const code = ann.courseCode ? String(ann.courseCode).trim() : '';
    if (!duIsCourseVisible(code)) continue;
    if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(ann)) continue;

    const idKey = (ann.id !== null && ann.id !== undefined && ann.id !== '') ? String(ann.id) : null;
    if (idKey) {
      if (seen.has(idKey)) continue;
      seen.add(idKey);
    }
    count++;
  }

  return count;
}

function duUpdateRailBadges() {
  const dueBadge = document.getElementById('rail-badge-due');
  const updBadge = document.getElementById('rail-badge-updates');
  const hasAssigns = Array.isArray(assignmentsData) && assignmentsData.length > 0;
  const hasAnns = Array.isArray(announcementsData) && announcementsData.length > 0;
  const bothEmpty = !hasAssigns && !hasAnns;

  const overdue = bothEmpty ? 0 : duDueBucketCounts(Date.now()).overdue;
  const newCount = bothEmpty ? 0 : duNewUpdatesCount();

  if (dueBadge) {
    if (overdue > 0) {
      dueBadge.textContent = String(overdue);
      dueBadge.hidden = false;
    } else {
      dueBadge.textContent = '';
      dueBadge.hidden = true;
    }
  }

  if (updBadge) {
    if (newCount > 0) {
      updBadge.textContent = String(newCount);
      updBadge.hidden = false;
    } else {
      updBadge.textContent = '';
      updBadge.hidden = true;
    }
  }
}

function duEmptyStateHtml(kind) {
  if (kind === 'nocourses') {
    return (
      `<div class="du-empty">` +
      `<p>${duEsc(t('dueUpdates', 'noCoursesSelected'))}</p>` +
      `<button type="button" class="du-link-btn" data-du-action="select-all">${duEsc(t('dueUpdates', 'selectAll'))}</button>` +
      `</div>`
    );
  }
  return (
    `<div class="du-empty">` +
    `<p>${duEsc(t('dueUpdates', 'nothingSynced'))}</p>` +
    `<button type="button" class="du-btn" data-du-action="sync">${duEsc(t('dueUpdates', 'sync'))}</button>` +
    `</div>`
  );
}

function duBindPageActions(pageEl) {
  if (!pageEl || pageEl.dataset.duActionsBound === '1') return;
  pageEl.dataset.duActionsBound = '1';
  pageEl.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-du-action]');
    if (!actionBtn || !pageEl.contains(actionBtn)) return;
    const action = actionBtn.getAttribute('data-du-action');
    if (action === 'sync') {
      const syncBtn = document.getElementById('btn-fulltab-sync');
      if (syncBtn) syncBtn.click();
    } else if (action === 'select-all') {
      duState.hiddenCourses.clear();
      duSaveState(['dueUpdatesHiddenCourses']);
      if (currentFullTabMode === 'updates') renderUpdatesView();
      else renderDueView();
    }
  });
}

function duStopDueTicker() {
  if (duDueTickerId !== null) {
    clearInterval(duDueTickerId);
    duDueTickerId = null;
  }
}

async function renderDueView() {
  try {
    await duLoadState();

    const secEl = document.getElementById('due-section');
    const titleEl = document.getElementById('due-title');
    const summaryEl = document.getElementById('due-summary');
    const dropEl = document.getElementById('due-course-drop');
    const switchEl = document.getElementById('due-layout-switch');
    const refreshBtn = document.getElementById('due-refresh');
    const boardEl = document.getElementById('due-board');
    const splitEl = document.getElementById('due-split');
    const listEl = document.getElementById('due-list');
    const detailEl = document.getElementById('due-detail');

    duBindPageActions(secEl);
    duBindSections(listEl);

    if (titleEl) titleEl.textContent = t('dueUpdates', 'due');

    if (switchEl) {
      const boardBtn = switchEl.querySelector('[data-layout="board"]');
      const splitBtn = switchEl.querySelector('[data-layout="split"]');
      if (boardBtn) boardBtn.textContent = t('dueUpdates', 'board');
      if (splitBtn) splitBtn.textContent = t('dueUpdates', 'listDetail');

      Array.from(switchEl.querySelectorAll('button[data-layout]')).forEach((btn) => {
        btn.classList.toggle('on', btn.getAttribute('data-layout') === duState.layout);
      });

      if (switchEl.dataset.duBound !== '1') {
        switchEl.dataset.duBound = '1';
        switchEl.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-layout]');
          if (!b || !switchEl.contains(b)) return;
          const nextLayout = b.getAttribute('data-layout');
          if ((nextLayout === 'board' || nextLayout === 'split') && nextLayout !== duState.layout) {
            duState.layout = nextLayout;
            duSaveState(['dueLayout']);
            renderDueView();
          }
        });
      }
    }

    if (refreshBtn) {
      const refreshLabel = t('dueUpdates', 'refresh');
      refreshBtn.setAttribute('aria-label', refreshLabel);
      refreshBtn.setAttribute('title', refreshLabel);
      if (refreshBtn.dataset.duBound !== '1') {
        refreshBtn.dataset.duBound = '1';
        refreshBtn.addEventListener('click', () => {
          const syncBtn = document.getElementById('btn-fulltab-sync');
          if (syncBtn) syncBtn.click();
        });
      }
    }

    duRenderCourseDropdown(dropEl, () => renderDueView());

    const isBoard = duState.layout === 'board';
    if (boardEl) boardEl.style.display = isBoard ? '' : 'none';
    if (splitEl) splitEl.style.display = isBoard ? 'none' : '';

    const nowMs = Date.now();
    const counts = duDueBucketCounts(nowMs);
    if (summaryEl) {
      summaryEl.innerHTML =
        `<b>${duEsc(t('dueUpdates', 'summaryOpen', { n: counts.open }))}</b> · ` +
        `<span class="du-red">${duEsc(t('dueUpdates', 'summaryOverdue', { n: counts.overdue }))}</span> · ` +
        `${duEsc(t('dueUpdates', 'summary24h', { n: counts.within24h }))}`;
    }

    const assigns = Array.isArray(assignmentsData) ? assignmentsData : [];
    const anns = (Array.isArray(announcementsData) ? announcementsData : []).filter((a) => !(typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a)));
    const courses = duCourseList();
    const anyVisibleCourse = courses.some((c) => duIsCourseVisible(c.code));

    if (assigns.length === 0 && anns.length === 0) {
      const empty = duEmptyStateHtml('nosync');
      if (listEl) listEl.innerHTML = empty;
      if (boardEl) boardEl.innerHTML = empty;
      if (detailEl) detailEl.innerHTML = '';
    } else if (courses.length > 0 && !anyVisibleCourse) {
      if (duPendingItemId) {
        duPendingItemId = '';
        duShowToast(t('dueUpdates', 'notInList'));
      }
      const empty = duEmptyStateHtml('nocourses');
      if (listEl) listEl.innerHTML = empty;
      if (boardEl) boardEl.innerHTML = empty;
      if (detailEl) detailEl.innerHTML = '';
    } else if (typeof duRenderDueBody === 'function') {
      duRenderDueBody({ listEl, detailEl, boardEl, nowMs });
    } else {
      if (listEl) listEl.innerHTML = '';
      if (boardEl) boardEl.innerHTML = '';
      if (detailEl) detailEl.innerHTML = '';
    }

    duUpdateRailBadges();

    if (duDueTickerId === null && currentFullTabMode === 'due') {
      duDueTickerId = setInterval(() => {
        if (currentFullTabMode === 'due') renderDueView();
        else duStopDueTicker();
      }, 60000);
    }
  } catch (err) {
    console.warn('[SPeCTRUM Pro] renderDueView failed:', err);
  }
}

async function renderUpdatesView() {
  try {
    await duLoadState();

    const secEl = document.getElementById('updates-section');
    const titleEl = document.getElementById('updates-title');
    const summaryEl = document.getElementById('updates-summary');
    const dropEl = document.getElementById('updates-course-drop');
    const switchEl = document.getElementById('updates-group-switch');
    const markReadBtn = document.getElementById('updates-mark-read');
    const refreshBtn = document.getElementById('updates-refresh');
    const listEl = document.getElementById('updates-list');
    const detailEl = document.getElementById('updates-detail');

    duBindPageActions(secEl);
    duBindSections(listEl);

    if (titleEl) titleEl.textContent = t('dueUpdates', 'updates');

    if (switchEl) {
      const dateBtn = switchEl.querySelector('[data-grouping="date"]');
      const courseBtn = switchEl.querySelector('[data-grouping="course"]');
      if (dateBtn) dateBtn.textContent = t('dueUpdates', 'byDate');
      if (courseBtn) courseBtn.textContent = t('dueUpdates', 'byCourse');

      Array.from(switchEl.querySelectorAll('button[data-grouping]')).forEach((btn) => {
        btn.classList.toggle('on', btn.getAttribute('data-grouping') === duState.grouping);
      });

      if (switchEl.dataset.duBound !== '1') {
        switchEl.dataset.duBound = '1';
        switchEl.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-grouping]');
          if (!b || !switchEl.contains(b)) return;
          const nextGroup = b.getAttribute('data-grouping');
          if ((nextGroup === 'date' || nextGroup === 'course') && nextGroup !== duState.grouping) {
            duState.grouping = nextGroup;
            duSaveState(['updatesGrouping']);
            renderUpdatesView();
          }
        });
      }
    }

    if (markReadBtn) {
      const markLabel = t('dueUpdates', 'markAllRead');
      markReadBtn.setAttribute('aria-label', markLabel);
      markReadBtn.setAttribute('title', markLabel);
      if (markReadBtn.dataset.duBound !== '1') {
        markReadBtn.dataset.duBound = '1';
        markReadBtn.addEventListener('click', () => {
          duState.lastSeenAt = Date.now();
          duState.seenIds.clear();
          duSaveState(['updatesLastSeenAt', 'updatesSeenIds']);
          renderUpdatesView();
        });
      }
    }

    if (refreshBtn) {
      const refreshLabel = t('dueUpdates', 'refresh');
      refreshBtn.setAttribute('aria-label', refreshLabel);
      refreshBtn.setAttribute('title', refreshLabel);
      if (refreshBtn.dataset.duBound !== '1') {
        refreshBtn.dataset.duBound = '1';
        refreshBtn.addEventListener('click', () => {
          const syncBtn = document.getElementById('btn-fulltab-sync');
          if (syncBtn) syncBtn.click();
        });
      }
    }

    duRenderCourseDropdown(dropEl, () => renderUpdatesView());

    const newCnt = duNewUpdatesCount();
    const totalCnt = duVisibleAnnouncementsCount();
    if (summaryEl) {
      summaryEl.innerHTML =
        `<b>${duEsc(t('dueUpdates', 'summaryNew', { n: newCnt }))}</b> ` +
        `${duEsc(t('dueUpdates', 'summarySince'))} · ` +
        `${duEsc(t('dueUpdates', 'summaryAnnouncements', { n: totalCnt }))}`;
    }

    const anns = (Array.isArray(announcementsData) ? announcementsData : []).filter((a) => !(typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a)));
    const courses = duCourseList();
    const anyVisibleCourse = courses.some((c) => duIsCourseVisible(c.code));

    const assignsForEmpty = Array.isArray(assignmentsData) ? assignmentsData : [];
    if (anns.length === 0 && assignsForEmpty.length === 0) {
      if (listEl) listEl.innerHTML = duEmptyStateHtml('nosync');
      if (detailEl) detailEl.innerHTML = '';
    } else if (courses.length > 0 && !anyVisibleCourse) {
      if (listEl) listEl.innerHTML = duEmptyStateHtml('nocourses');
      if (detailEl) detailEl.innerHTML = '';
    } else if (typeof duRenderUpdatesBody === 'function') {
      duRenderUpdatesBody({ listEl, detailEl });
    } else {
      if (listEl) listEl.innerHTML = '';
      if (detailEl) detailEl.innerHTML = '';
    }

    duUpdateRailBadges();
  } catch (err) {
    console.warn('[SPeCTRUM Pro] renderUpdatesView failed:', err);
  }
}
