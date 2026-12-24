// Full-tab Due view: bucketed split list, four-column board, collapsible Done section, and activity detail pane.

let duDueSelectedId = null;
let duDueRenderSeq = 0;
let duDueItemsById = new Map();
let duDueLatestDetailEl = null;
let duToastTimer = null;
const duDueDescCache = new Map();
// The item openDueItem or the ?item= URL asked for, until a Due render with data takes it.
let duPendingItemId = '';

// In the full tab: show the item in Due. In the popup or floating panel: open a tab, since a file
// chooser can close a popup.
function openDueItem(id) {
  const itemId = String(id || '');
  if (!itemId) return;
  if (isFullTab) {
    duPendingItemId = itemId;
    setFullTabMode('due');
    return;
  }
  const query = `?mode=full&view=due&item=${encodeURIComponent(itemId)}`;
  if (chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url: chrome.runtime.getURL(`popup/popup.html${query}`) });
  } else {
    window.open(location.pathname + query, '_blank');
  }
}

// Selects the pending item in List + detail (without saving that layout) and opens its section.
// Returns its id, or '' when there is nothing to take.
function duTakePendingItem(boardEl) {
  const id = duPendingItemId;
  if (!id || !Array.isArray(assignmentsData) || assignmentsData.length === 0) return '';
  duPendingItemId = '';
  const item = duDueItemsById.get(id);
  if (!item) {
    duShowToast(t('dueUpdates', 'notInList'));
    return '';
  }

  duState.layout = 'split';
  const splitEl = document.getElementById('due-split');
  if (boardEl) boardEl.style.display = 'none';
  if (splitEl) splitEl.style.display = '';
  document.querySelectorAll('#due-layout-switch button[data-layout]').forEach((btn) => {
    btn.classList.toggle('on', btn.getAttribute('data-layout') === 'split');
  });

  const secId = `due:${item.bucket}`;
  if (DU_DEFAULT_COLLAPSED.has(secId)) duState.collapsed.add(`${secId}:open`);
  else duState.collapsed.delete(secId);
  duDueSelectedId = id;
  return id;
}

const DU_MAYBE_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 1.8 15 14H1z"/><path d="M8 6.5v3.2M8 11.7v.1"/></svg>';

function duMaybePillHtml() {
  return '<span class="du-maybe">' + DU_MAYBE_ICON + duEsc(t('dueUpdates', 'maybeOcc')) + '</span>';
}

function duFormatDueDay(ms) {
  return new Date(ms).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
}

function duFormatDueTime(ms) {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function duHasRealId(src) {
  return Boolean(src && src.id !== null && src.id !== undefined && String(src.id).trim() !== '');
}

function duResolveDueUrl(src) {
  if (!src) return '';
  const raw = String(src.viewUrl || src.url || '').trim();
  if (!raw || raw === '#' || !/^https?:\/\//i.test(raw)) return '';
  return raw;
}

function duResolveDueOcc(src) {
  if (!src) return '';
  const occMap = (typeof courseOccs !== 'undefined' && courseOccs && typeof courseOccs === 'object') ? courseOccs : null;
  const fallbackOcc = (typeof defaultOcc !== 'undefined' && defaultOcc) ? String(defaultOcc).trim() : '';
  const raw = src.userOcc || (src.courseId && occMap && occMap[src.courseId]) || fallbackOcc || '';
  return String(raw).replace(/^occ\s*/i, '').trim();
}

function duDueItems(nowMs) {
  const now = (typeof nowMs === 'number' && Number.isFinite(nowMs)) ? nowMs : Date.now();
  const WEEK_MS = 7 * 86400000;
  const rawList = Array.isArray(assignmentsData) ? assignmentsData : [];
  const seenIds = new Set();
  const buckets = {
    overdue: [],
    week: [],
    later: [],
    none: [],
    done: []
  };

  for (let i = 0; i < rawList.length; i++) {
    const a = rawList[i];
    if (!a) continue;
    if (a.isNotice === true) continue;
    if (typeof isAssignmentHidden === 'function' && isAssignmentHidden(a)) continue;

    const code = a.courseCode ? String(a.courseCode).trim() : '';
    if (!duIsCourseVisible(code)) continue;

    const rawId = (a.id !== null && a.id !== undefined) ? String(a.id) : '';
    if (rawId !== '') {
      if (seenIds.has(rawId)) continue;
      seenIds.add(rawId);
    }
    const id = rawId !== '' ? rawId : `du_idx_${i}`;

    const dueMs = duParseDueMs(a.dueDate);
    const isQuiz = rawId.startsWith('quiz_');
    const submitted = Boolean(a.isSubmitted);

    let bucket;
    if (dueMs !== null && dueMs < now) {
      bucket = submitted ? 'done' : 'overdue';
    } else if (dueMs === null) {
      bucket = 'none';
    } else if (dueMs < now + WEEK_MS) {
      bucket = 'week';
    } else {
      bucket = 'later';
    }

    let statusText;
    if (submitted) {
      statusText = t('dueUpdates', 'submitted');
    } else if (a.statusText && String(a.statusText).trim()) {
      statusText = String(a.statusText).trim();
    } else {
      statusText = isQuiz ? t('dueUpdates', 'notAttempted') : t('dueUpdates', 'notSubmitted');
    }

    const rawCountdown = (bucket === 'none' || bucket === 'done' || dueMs === null)
      ? null
      : duFormatCountdown(dueMs, now);
    const countdown = (rawCountdown && submitted)
      ? { text: rawCountdown.text, tone: 'plain' }
      : rawCountdown;

    const title = a.title ? String(a.title).trim() : (isQuiz ? t('dueUpdates', 'quiz') : t('dueUpdates', 'assignment'));
    const dayLabel = dueMs !== null ? duFormatDueDay(dueMs) : '';
    const timeLabel = dueMs !== null ? duFormatDueTime(dueMs) : '';

    buckets[bucket].push({
      id,
      code,
      title,
      dueMs,
      dayLabel,
      timeLabel,
      isQuiz,
      submitted,
      bucket,
      statusText,
      countdown,
      maybeOcc: (typeof isMaybeOtherOccAssignment === 'function') && isMaybeOtherOccAssignment(a),
      src: a
    });
  }

  buckets.overdue.sort((x, y) => x.dueMs - y.dueMs);
  buckets.week.sort((x, y) => x.dueMs - y.dueMs);
  buckets.later.sort((x, y) => x.dueMs - y.dueMs);
  buckets.done.sort((x, y) => y.dueMs - x.dueMs);
  buckets.none.sort((x, y) => x.code.localeCompare(y.code) || x.title.localeCompare(y.title));

  return [].concat(buckets.overdue, buckets.week, buckets.later, buckets.none, buckets.done);
}

function duDueRowHtml(item, isSelected) {
  let rowCls = 'du-row';
  if (isSelected) rowCls += ' sel';
  if (item.submitted) rowCls += ' is-done';

  let barCls = 'du-bar';
  if (!item.submitted && item.countdown) {
    if (item.countdown.tone === 'late') barCls += ' late';
    else if (item.countdown.tone === 'soon') barCls += ' soon';
  }

  const whenDay = item.dueMs !== null ? duEsc(item.dayLabel) : '—';
  const whenTime = item.dueMs !== null ? duEsc(item.timeLabel) : duEsc(t('dueUpdates', 'open'));
  const subCode = item.code ? `<span class="du-code">${duEsc(item.code)}</span> · ` : '';

  let leftHtml = '';
  if (item.countdown && item.countdown.text) {
    const toneCls = (!item.submitted && (item.countdown.tone === 'late' || item.countdown.tone === 'soon'))
      ? ` ${item.countdown.tone}`
      : '';
    leftHtml = `<span class="du-left${toneCls}">${duEsc(item.countdown.text)}</span>`;
  }

  return (
    `<button type="button" class="${rowCls}" data-du-id="${duEsc(item.id)}">` +
    `<span class="${barCls}"></span>` +
    `<span class="du-when"><span class="du-d">${whenDay}</span><span class="du-t du-mono">${whenTime}</span></span>` +
    `<span class="du-main"><span class="du-ti">${duEsc(item.title)}</span><span class="du-sub">${item.maybeOcc ? duMaybePillHtml() + ' ' : ''}${subCode}${duEsc(item.statusText)}</span></span>` +
    leftHtml +
    `</button>`
  );
}

function duDueCardHtml(item) {
  const href = duResolveDueUrl(item.src);
  const kindLabel = item.isQuiz ? t('dueUpdates', 'quiz') : t('dueUpdates', 'assignment');
  const kindCls = item.isQuiz ? 'du-kind quiz' : 'du-kind';
  const codeHtml = item.code ? `<span class="du-code">${duEsc(item.code)}</span>` : '';

  let leftHtml = '';
  if (item.countdown && item.countdown.text) {
    const toneCls = (!item.submitted && (item.countdown.tone === 'late' || item.countdown.tone === 'soon'))
      ? ` ${item.countdown.tone}`
      : '';
    leftHtml = `<span class="du-left${toneCls}">${duEsc(item.countdown.text)}</span>`;
  }

  const whenHtml = item.dueMs !== null
    ? `<span>${duEsc(item.dayLabel)} · <span class="du-mono">${duEsc(item.timeLabel)}</span></span><span>·</span>`
    : '';
  const stCls = item.submitted ? 'du-st done' : 'du-st todo';
  const stPrefix = item.submitted ? '✓ ' : '';

  const opensCard = !item.isQuiz && duHasRealId(item.src) && Boolean(SubmissionClient.cmidOf(item.src));
  // A <button> takes phrasing content only.
  const tag = opensCard ? 'span' : 'div';
  const inner =
    `<${tag} class="du-card-top">${codeHtml}<span class="${kindCls}">${duEsc(kindLabel)}</span>${leftHtml}${item.maybeOcc ? duMaybePillHtml() : ''}</${tag}>` +
    `<${tag} class="du-card-title">${duEsc(item.title)}</${tag}>` +
    `<${tag} class="du-card-bottom">${whenHtml}<span class="${stCls}">${stPrefix}${duEsc(item.statusText)}</span></${tag}>`;

  if (opensCard) {
    const extLabel = duEsc(t('dueUpdates', 'openOnSpectrum'));
    return (
      `<div class="du-card du-card-open${item.submitted ? ' is-done' : ''}">` +
      `<button type="button" class="du-card-main" data-open-due-item="${duEsc(item.id)}">${inner}</button>` +
      `<a class="du-card-ext" href="${duEsc(href)}" target="_blank" rel="noopener noreferrer" title="${extLabel}" aria-label="${extLabel}">↗</a>` +
      `</div>`
    );
  }

  if (href) {
    return (
      `<a class="du-card${item.submitted ? ' is-done' : ''}" href="${duEsc(href)}" target="_blank" rel="noopener noreferrer">` +
      inner +
      `<span class="du-go">${duEsc(t('dueUpdates', 'openLink'))} ↗</span>` +
      `</a>`
    );
  }

  return `<div class="du-card${item.submitted ? ' is-done' : ''} du-card-nolink">${inner}</div>`;
}

function duDueRenderBoard(boardEl, items, nowMs) {
  if (!boardEl) return;
  const now = (typeof nowMs === 'number' && Number.isFinite(nowMs)) ? nowMs : Date.now();
  const afterDay = duFormatDueDay(now + 7 * 86400000);

  const cols = [
    { key: 'overdue', title: t('dueUpdates', 'overdue'), range: t('dueUpdates', 'pastDeadline') },
    { key: 'week', title: t('dueUpdates', 'thisWeek'), range: t('dueUpdates', 'next7Days') },
    { key: 'later', title: t('dueUpdates', 'later'), range: t('dueUpdates', 'afterDate', { d: afterDay }) },
    { key: 'none', title: t('dueUpdates', 'noDeadline'), range: t('dueUpdates', 'openEnded') }
  ];

  boardEl.innerHTML = cols.map((col) => {
    const colItems = items.filter((it) => it.bucket === col.key);
    const body = colItems.length > 0
      ? colItems.map(duDueCardHtml).join('')
      : `<div class="du-col-empty">${duEsc(t('dueUpdates', 'nothingHere'))}</div>`;

    return (
      `<div class="du-col du-${col.key}">` +
      `<div class="du-col-head">` +
      `<h2>${duEsc(col.title)}</h2>` +
      `<span class="du-range">${duEsc(col.range)}</span>` +
      `<span class="du-n">${colItems.length}</span>` +
      `</div>` +
      `<div class="du-col-body">${body}</div>` +
      `</div>`
    );
  }).join('');
}

function duPrepareDueDescription(rawHtml, base) {
  if (!rawHtml || typeof rawHtml !== 'string') return { bodyHtml: '', filesHtml: '' };
  const sanitized = (typeof sanitizeNoticeHtml === 'function') ? sanitizeNoticeHtml(rawHtml) : '';
  if (!sanitized || !sanitized.trim()) return { bodyHtml: '', filesHtml: '' };
  const resolvedBase = (base && typeof base === 'string' && base.trim())
    ? base.trim()
    : 'https://spectrum.um.edu.my/';

  try {
    const doc = new DOMParser().parseFromString(sanitized, 'text/html');
    const seenFiles = new Set();
    const fileChips = [];

    doc.querySelectorAll('a[href]').forEach((a) => {
      const rawHref = (a.getAttribute('href') || '').trim();
      if (!rawHref) {
        a.removeAttribute('href');
        return;
      }
      let href = rawHref;
      if (!rawHref.startsWith('#')) {
        let protocol = '';
        try {
          const parsedUrl = new URL(rawHref, resolvedBase);
          protocol = parsedUrl.protocol;
          href = parsedUrl.href;
        } catch (e) {
          a.removeAttribute('href');
          return;
        }
        if (!/^(https?|mailto):$/i.test(protocol)) {
          a.removeAttribute('href');
          return;
        }
      }
      a.setAttribute('href', href);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');

      if (href.includes('pluginfile.php') && !seenFiles.has(href)) {
        seenFiles.add(href);
        let fileName = (a.textContent || '').trim();
        if (!fileName) {
          const cleanPath = href.split('#')[0].split('?')[0];
          const lastSeg = cleanPath.substring(cleanPath.lastIndexOf('/') + 1);
          try {
            fileName = decodeURIComponent(lastSeg) || 'file';
          } catch (e) {
            fileName = lastSeg || 'file';
          }
        }
        fileChips.push(
          `<a class="du-file" href="${duEsc(href)}" target="_blank" rel="noopener noreferrer">📄 ${duEsc(fileName)}</a>`
        );
      }
    });

    const bodyHtml = doc.body.innerHTML.trim();
    const filesHtml = fileChips.length > 0 ? `<div class="du-files">${fileChips.join('')}</div>` : '';
    return { bodyHtml, filesHtml };
  } catch (e) {
    return { bodyHtml: '', filesHtml: '' };
  }
}

function duDueCrumbsInnerHtml(item) {
  const src = item.src || {};
  const courseName = src.courseName ? String(src.courseName).trim() : '';
  const occ = duResolveDueOcc(src);
  const parts = [];
  if (item.code) parts.push(`<span class="du-code">${duEsc(item.code)}</span>`);
  if (courseName) parts.push(`<span class="du-crumb-name">${duEsc(courseName)}</span>`);
  if (occ) parts.push(`<span class="du-crumb-occ">· OCC ${duEsc(occ)}</span>`);
  return parts.join('');
}

function duDueFactsInnerHtml(item) {
  const dueVal = item.dueMs !== null
    ? `${duEsc(item.dayLabel)}, <span class="du-mono">${duEsc(item.timeLabel)}</span>`
    : duEsc(t('dueUpdates', 'noDeadline'));

  let timeLeftCls = 'du-v';
  let timeLeftVal = '—';
  if (item.bucket !== 'none' && item.bucket !== 'done' && item.countdown && item.countdown.text) {
    if (!item.submitted && (item.countdown.tone === 'soon' || item.countdown.tone === 'late')) {
      timeLeftCls += ` ${item.countdown.tone}`;
    }
    timeLeftVal = duEsc(item.countdown.text);
  }

  const statusCls = item.submitted ? 'du-v done' : 'du-v';

  return (
    `<div class="du-fact"><div class="du-k">${duEsc(t('dueUpdates', 'dueLabel'))}</div><div class="du-v">${dueVal}</div></div>` +
    `<div class="du-fact"><div class="du-k">${duEsc(t('dueUpdates', 'timeLeft'))}</div><div class="${timeLeftCls}">${timeLeftVal}</div></div>` +
    `<div class="du-fact"><div class="du-k">${duEsc(t('dueUpdates', 'status'))}</div><div class="${statusCls}">${duEsc(item.statusText)}</div></div>`
  );
}

function duDueMaybeCalloutHtml(item) {
  if (!item || !item.maybeOcc) return '';
  const src = item.src || {};
  const occ = (typeof OccTrust !== 'undefined') ? OccTrust.occFor(src.courseId) : null;
  const place = (typeof maybeOtherOccPlace === 'function') ? maybeOtherOccPlace(src) : { section: '', owner: '' };
  const b = (s) => `<b>${duEsc(s)}</b>`;
  const why = place.owner
    ? (place.section ? t('dueUpdates', 'maybeOccWhy', { section: b(place.section), owner: b(place.owner) }) : t('dueUpdates', 'maybeOccWhyNoSection', { owner: b(place.owner) }))
    : '';
  return (
    `<div class="du-maybe-callout" role="note"><h3>${DU_MAYBE_ICON}${duEsc(t('dueUpdates', 'maybeOccTitle', { occ: String(occ == null ? '' : occ) }))}</h3>${why ? `<p>${why}</p>` : ''}<div class="du-maybe-btns">` +
    (duHasRealId(src) ? `<button type="button" class="du-btn du-btn-amber" data-du-maybe-hide="${duEsc(item.id)}">${duEsc(t('dueUpdates', 'hideIt'))}</button>` : '') +
    `<button type="button" class="du-btn" data-du-maybe-keep="${duEsc(item.id)}">${duEsc(t('dueUpdates', 'itsForMe'))}</button></div></div>`
  );
}
function duDueActionsInnerHtml(item) {
  const actionUrl = duResolveDueUrl(item.src);
  // An assignment is submitted on the card above, so its link is only the way to SPeCTRUM.
  const hasCard = !item.isQuiz && Boolean(SubmissionClient.cmidOf(item.src));
  const labelKey = item.isQuiz ? 'openQuiz' : (hasCard ? 'openOnSpectrum' : 'submitOnSpectrum');
  const primaryLabel = t('dueUpdates', labelKey);
  const primaryHtml = actionUrl
    ? `<a class="du-btn ${hasCard ? 'du-submit-open' : 'du-btn-primary'}" target="_blank" rel="noopener noreferrer" href="${duEsc(actionUrl)}">${duEsc(primaryLabel)} ↗</a>`
    : '';
  const hideHtml = duHasRealId(item.src)
    ? `<button type="button" class="du-btn" data-du-hide="${duEsc(item.id)}">${duEsc(t('dueUpdates', 'hideFromDue'))}</button>`
    : '';
  return primaryHtml + hideHtml;
}

// The submission card sits between the description's files and the action row.
function duMountSubmission(detailEl, item) {
  if (item.isQuiz || !SubmissionClient.cmidOf(item.src)) return;
  let slot = detailEl.querySelector('.du-submit-slot');
  if (!slot) {
    const actionsEl = detailEl.querySelector('.du-actions');
    if (!actionsEl) return;
    slot = document.createElement('div');
    slot.className = 'du-submit-slot';
    actionsEl.before(slot);
  }
  SubmissionPanel.mount(slot, item);
}

function duUpdateDueDetailInPlace(detailEl, item) {
  const crumbsEl = detailEl.querySelector('.du-crumbs');
  if (crumbsEl) crumbsEl.innerHTML = duDueCrumbsInnerHtml(item);

  const titleEl = detailEl.querySelector('.du-detail-title');
  if (titleEl) titleEl.textContent = item.title;

  const factsEl = detailEl.querySelector('.du-facts');
  if (factsEl) factsEl.innerHTML = duDueFactsInnerHtml(item);

  const actionsEl = detailEl.querySelector('.du-actions');
  if (actionsEl) {
    const nextActionsHtml = duDueActionsInnerHtml(item);
    if (actionsEl.innerHTML !== nextActionsHtml) {
      actionsEl.innerHTML = nextActionsHtml;
    }
  }

  const maybeEl = detailEl.querySelector('.du-maybe-slot');
  if (maybeEl) {
    const nextMaybeHtml = duDueMaybeCalloutHtml(item);
    if (maybeEl.innerHTML !== nextMaybeHtml) {
      maybeEl.innerHTML = nextMaybeHtml;
    }
  }

  duMountSubmission(detailEl, item);

  const msgEl = detailEl.querySelector('.du-body-text [data-du-msg-key]');
  if (msgEl) {
    const key = msgEl.getAttribute('data-du-msg-key');
    if (key) msgEl.textContent = t('dueUpdates', key);
  }
}

function duRenderDueDetail(detailEl, item, nowMs) {
  if (!detailEl) return;
  const renderSeq = ++duDueRenderSeq;

  if (!item) {
    detailEl.innerHTML = '';
    delete detailEl.dataset.duHasBody;
    return;
  }

  duBindDueDetailEvents(detailEl);

  const src = item.src || {};
  const baseUrl = duResolveDueUrl(src) || 'https://spectrum.um.edu.my/';
  let bodyInnerHtml = '';
  let filesBlockHtml = '';
  let hasBody = false;
  let needsAsyncFetch = false;

  if (src.contentHtml && String(src.contentHtml).trim()) {
    const prep = duPrepareDueDescription(src.contentHtml, baseUrl);
    if (prep.bodyHtml) {
      bodyInnerHtml = prep.bodyHtml;
      filesBlockHtml = prep.filesHtml;
      hasBody = true;
    } else {
      bodyInnerHtml = `<p class="du-muted" data-du-msg-key="noDescription">${duEsc(t('dueUpdates', 'noDescription'))}</p>`;
    }
  } else {
    const cached = duDueDescCache.get(item.id);
    if (cached && cached.status === 'ok') {
      const prep = duPrepareDueDescription(cached.contentHtml, baseUrl);
      if (prep.bodyHtml) {
        bodyInnerHtml = prep.bodyHtml;
        filesBlockHtml = prep.filesHtml;
        hasBody = true;
      } else {
        bodyInnerHtml = `<p class="du-muted" data-du-msg-key="noDescription">${duEsc(t('dueUpdates', 'noDescription'))}</p>`;
      }
    } else if (cached && cached.status === 'nourl') {
      bodyInnerHtml = `<p class="du-muted" data-du-msg-key="noDescription">${duEsc(t('dueUpdates', 'noDescription'))}</p>`;
    } else {
      bodyInnerHtml = `<p class="du-muted" data-du-msg-key="loadingDescription">${duEsc(t('dueUpdates', 'loadingDescription'))}</p>`;
      needsAsyncFetch = true;
    }
  }

  detailEl.dataset.duHasBody = hasBody ? '1' : '0';
  SubmissionPanel.captureFocus();
  detailEl.innerHTML =
    `<div class="du-crumbs">${duDueCrumbsInnerHtml(item)}</div>` +
    `<h2 class="du-detail-title">${duEsc(item.title)}</h2>` +
    `<div class="du-facts" data-du-detail-for="${duEsc(item.id)}">${duDueFactsInnerHtml(item)}</div>` +
    `<div class="du-maybe-slot">${duDueMaybeCalloutHtml(item)}</div>` +
    `<div class="du-body-text">${bodyInnerHtml}</div>` +
    filesBlockHtml +
    `<div class="du-actions">${duDueActionsInnerHtml(item)}</div>`;
  duMountSubmission(detailEl, item);

  if (!needsAsyncFetch) return;

  let entry = duDueDescCache.get(item.id);
  if (!entry || entry.status !== 'pending') {
    const reqPromise = (typeof loadActivityDescription === 'function')
      ? loadActivityDescription(src, { fromDue: true })
      : Promise.resolve({ status: 'error' });

    const newEntry = { status: 'pending', promise: reqPromise, contentHtml: '' };
    duDueDescCache.set(item.id, newEntry);
    entry = newEntry;

    reqPromise.then((res) => {
      const st = (res && res.status) ? res.status : 'error';
      if (st === 'ok') {
        newEntry.status = 'ok';
        newEntry.contentHtml = (res && res.contentHtml) ? res.contentHtml : '';
      } else if (st === 'nourl') {
        newEntry.status = 'nourl';
      } else if (duDueDescCache.get(item.id) === newEntry) {
        duDueDescCache.delete(item.id);
      }
      return res;
    });
  }

  entry.promise.then((res) => {
    if (renderSeq !== duDueRenderSeq) return;
    if (duDueSelectedId !== item.id || !detailEl.isConnected) return;
    const marker = detailEl.querySelector('[data-du-detail-for]');
    if (!marker || marker.getAttribute('data-du-detail-for') !== item.id) return;
    const bodyEl = detailEl.querySelector('.du-body-text');
    if (!bodyEl) return;

    const existingFiles = detailEl.querySelector('.du-files');
    if (existingFiles) existingFiles.remove();

    const st = (res && res.status) ? res.status : 'error';
    if (st === 'ok') {
      const prep = duPrepareDueDescription(res.contentHtml || '', duResolveDueUrl(src) || 'https://spectrum.um.edu.my/');
      if (prep.bodyHtml) {
        bodyEl.innerHTML = prep.bodyHtml;
        detailEl.dataset.duHasBody = '1';
        if (prep.filesHtml) {
          bodyEl.insertAdjacentHTML('afterend', prep.filesHtml);
        }
      } else {
        bodyEl.innerHTML = `<p class="du-muted" data-du-msg-key="noDescription">${duEsc(t('dueUpdates', 'noDescription'))}</p>`;
      }
    } else if (st === 'empty') {
      bodyEl.innerHTML = `<p class="du-muted" data-du-msg-key="noDescription" data-du-retry="1">${duEsc(t('dueUpdates', 'noDescription'))}</p>`;
    } else if (st === 'nourl') {
      bodyEl.innerHTML = `<p class="du-muted" data-du-msg-key="noDescription">${duEsc(t('dueUpdates', 'noDescription'))}</p>`;
    } else if (st === 'login') {
      bodyEl.innerHTML = `<p class="du-muted" data-du-msg-key="signInToRead">${duEsc(t('dueUpdates', 'signInToRead'))}</p>`;
    } else {
      bodyEl.innerHTML = `<p class="du-muted" data-du-msg-key="descriptionFailed">${duEsc(t('dueUpdates', 'descriptionFailed'))}</p>`;
    }

    if (res && res.url) {
      const actionsEl = detailEl.querySelector('.du-actions');
      if (actionsEl) {
        const nextActionsHtml = duDueActionsInnerHtml(item);
        if (actionsEl.innerHTML !== nextActionsHtml) {
          actionsEl.innerHTML = nextActionsHtml;
        }
      }
      duMountSubmission(detailEl, item);
    }
  });
}

function duBindDueListEvents(listEl) {
  if (!listEl || listEl.dataset.duDueListBound === '1') return;
  listEl.dataset.duDueListBound = '1';

  listEl.addEventListener('click', (e) => {
    const row = e.target.closest('.du-row');
    if (row && listEl.contains(row)) {
      const id = row.getAttribute('data-du-id');
      if (!id) return;
      const item = duDueItemsById.get(id);
      if (!item) return;

      const wasSelected = (duDueSelectedId === id);
      duDueSelectedId = id;
      listEl.querySelectorAll('.du-row').forEach((el) => el.classList.toggle('sel', el === row));

      if (wasSelected && duDueLatestDetailEl) {
        const retryMsg = duDueLatestDetailEl.querySelector(
          '[data-du-msg-key="descriptionFailed"], [data-du-msg-key="signInToRead"], [data-du-msg-key="noDescription"][data-du-retry="1"]'
        );
        const marker = duDueLatestDetailEl.querySelector('[data-du-detail-for]');
        if (!retryMsg && marker && marker.getAttribute('data-du-detail-for') === id) {
          return;
        }
      }

      duRenderDueDetail(duDueLatestDetailEl, item, Date.now());
      return;
    }

    const grp = e.target.closest('.du-grp');
    if (grp && listEl.contains(grp)) {
      const curRow = duDueSelectedId
        ? Array.from(listEl.querySelectorAll('.du-row')).find((r) => r.getAttribute('data-du-id') === duDueSelectedId)
        : null;
      const curSec = curRow ? curRow.closest('.du-sec') : null;
      if (curSec && !curSec.classList.contains('closed')) return;

      const firstOpenRow = listEl.querySelector('.du-sec:not(.closed) .du-row');
      if (!firstOpenRow) {
        duDueSelectedId = null;
        listEl.querySelectorAll('.du-row.sel').forEach((el) => el.classList.remove('sel'));
        duRenderDueDetail(duDueLatestDetailEl, null, Date.now());
        return;
      }

      const nextId = firstOpenRow.getAttribute('data-du-id');
      if (!nextId || nextId === duDueSelectedId) return;
      const nextItem = duDueItemsById.get(nextId);
      if (!nextItem) return;

      duDueSelectedId = nextId;
      listEl.querySelectorAll('.du-row.sel').forEach((el) => el.classList.remove('sel'));
      firstOpenRow.classList.add('sel');
      duRenderDueDetail(duDueLatestDetailEl, nextItem, Date.now());
    }
  });
}

function duBindDueDetailEvents(detailEl) {
  if (!detailEl || detailEl.dataset.duDueDetailBound === '1') return;
  detailEl.dataset.duDueDetailBound = '1';

  detailEl.addEventListener('click', async (e) => {
    const keepBtn = e.target.closest('[data-du-maybe-keep]');
    if (keepBtn && detailEl.contains(keepBtn)) {
      const id = keepBtn.getAttribute('data-du-maybe-keep');
      if (id) {
        const item = duDueItemsById.get(id);
        if (item && typeof OccTrust !== 'undefined') {
          const key = occMaybeKeepKey(item.src);
          OccTrust.keep(key);
          renderDueView();
          if (typeof renderAllActivities === 'function') {
            try { renderAllActivities(); } catch (err) { /* next render picks it up */ }
          }
          duShowToast(t('dueUpdates', 'keptToast'), async () => {
            OccTrust.unkeep(key);
          });
        } else {
          renderDueView();
          if (typeof renderAllActivities === 'function') {
            try { renderAllActivities(); } catch (err) { /* next render picks it up */ }
          }
        }
      }
      return;
    }

    const maybeHideBtn = e.target.closest('[data-du-maybe-hide]');
    if (maybeHideBtn && detailEl.contains(maybeHideBtn)) {
      const id = maybeHideBtn.getAttribute('data-du-maybe-hide');
      if (id) {
        const item = duDueItemsById.get(id);
        if (item && duHasRealId(item.src)) {
          maybeHideBtn.disabled = true;
          let ok = false;
          try {
            if (typeof popupDeleteAssignmentActivity === 'function') {
              ok = await popupDeleteAssignmentActivity(item.src.id, { skipConfirm: true });
            }
          } catch (err) {
            console.warn('[SPeCTRUM Pro] hide maybe-other-OCC item failed:', err);
          } finally {
            renderDueView();
            if (typeof renderAllActivities === 'function') {
              try { renderAllActivities(); } catch (err) { /* next render picks it up */ }
            }
          }
          if (ok === true) duShowHiddenToast(item.src.id);
        }
      }
      return;
    }

    const hideBtn = e.target.closest('[data-du-hide]');
    if (!hideBtn || !detailEl.contains(hideBtn)) return;
    const id = hideBtn.getAttribute('data-du-hide');
    if (!id) return;

    const item = duDueItemsById.get(id);
    if (!item || !duHasRealId(item.src)) return;
    try {
      if (typeof popupDeleteAssignmentActivity === 'function') {
        await popupDeleteAssignmentActivity(item.src.id);
      }
    } catch (err) {
      console.warn('[SPeCTRUM Pro] hide from Due failed:', err);
    } finally {
      renderDueView();
    }
  });
}

// Without onUndo the toast is a plain message.
function duShowToast(message, onUndo) {
  const host = document.getElementById('due-section') || document.body;
  if (!host) return;
  let toastEl = host.querySelector('.du-toast');
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'du-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    host.appendChild(toastEl);
  }
  toastEl.textContent = '';
  const msgEl = document.createElement('span');
  msgEl.textContent = message;
  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'du-toast-undo';
  undoBtn.textContent = t('dueUpdates', 'undo');
  toastEl.appendChild(msgEl);
  if (onUndo) toastEl.appendChild(undoBtn);
  if (duToastTimer) {
    clearTimeout(duToastTimer);
    duToastTimer = null;
  }
  toastEl.classList.add('show');
  undoBtn.onclick = async () => {
    toastEl.classList.remove('show');
    if (duToastTimer) {
      clearTimeout(duToastTimer);
      duToastTimer = null;
    }
    try { await onUndo(); } catch (err) {
      console.warn('[SPeCTRUM Pro] undo failed:', err);
    }
    renderDueView();
    if (typeof renderAllActivities === 'function') {
      try { renderAllActivities(); } catch (err) { /* next render picks it up */ }
    }
  };
  duToastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
    duToastTimer = null;
  }, 6000);
}

function duShowHiddenToast(assignId) {
  duShowToast(t('dueUpdates', 'hiddenToast'), async () => {
    const details = (typeof hiddenAssignmentDetails === 'object' && hiddenAssignmentDetails) ? hiddenAssignmentDetails : {};
    const entry = Object.values(details).find(d => d && Array.isArray(d.aliasIds) && d.aliasIds.map(String).includes(String(assignId)));
    if (entry) await popupRestoreAssignmentActivity(entry.id, entry.aliasIds);
    else await popupRestoreAssignmentActivity(assignId);
  });
}

function duCaptureDueFocus(listEl, detailEl) {
  if (typeof document === 'undefined') return null;
  const active = document.activeElement;
  if (!active) return null;

  if (listEl && listEl.contains(active)) {
    const row = active.closest('.du-row');
    if (row && listEl.contains(row)) {
      const id = row.getAttribute('data-du-id');
      if (id !== null) return { area: 'list', kind: 'row', id };
    }
    const grp = active.closest('.du-grp');
    if (grp && listEl.contains(grp)) {
      const sec = grp.closest('.du-sec');
      const secId = sec ? sec.getAttribute('data-sec') : null;
      if (secId !== null) return { area: 'list', kind: 'sec', secId };
    }
  }

  if (detailEl && detailEl.contains(active)) {
    if (active.closest('.du-submit')) return null;
    if (active.closest('.du-submit-open')) return { area: 'detail', kind: 'open' };
    if (active.closest('[data-du-maybe-keep],[data-du-maybe-hide]')) {
      return { area: 'detail', kind: 'primary' };
    }
    const hideBtn = active.closest('[data-du-hide]');
    if (hideBtn && detailEl.contains(hideBtn)) {
      const id = hideBtn.getAttribute('data-du-hide');
      if (id !== null) return { area: 'detail', kind: 'hide', id };
    }
    const primaryBtn = active.closest('.du-btn-primary');
    if (primaryBtn && detailEl.contains(primaryBtn)) {
      return { area: 'detail', kind: 'primary' };
    }
  }

  return null;
}

function duRestoreDueFocus(listEl, detailEl, saved) {
  if (!saved || typeof document === 'undefined') return;
  let target = null;

  if (saved.area === 'list' && listEl) {
    if (saved.kind === 'row') {
      target = Array.from(listEl.querySelectorAll('.du-row')).find(
        (el) => el.getAttribute('data-du-id') === saved.id
      ) || null;
    } else if (saved.kind === 'sec') {
      const sec = Array.from(listEl.querySelectorAll('.du-sec')).find(
        (el) => el.getAttribute('data-sec') === saved.secId
      );
      target = sec ? sec.querySelector('.du-grp') : null;
    }
  } else if (saved.area === 'detail' && detailEl) {
    if (saved.kind === 'hide') {
      target = Array.from(detailEl.querySelectorAll('[data-du-hide]')).find(
        (el) => el.getAttribute('data-du-hide') === saved.id
      ) || null;
    } else if (saved.kind === 'open') {
      target = detailEl.querySelector('.du-submit-open');
    } else if (saved.kind === 'primary') {
      target = Array.from(detailEl.querySelectorAll('.du-btn-primary')).find((el) => !el.closest('.du-submit')) ||
        detailEl.querySelector('.du-submit-open') || detailEl.querySelector('[data-du-hide]') || detailEl.querySelector('[data-du-maybe-keep]');
    }
  }

  if (target && typeof target.focus === 'function' && document.activeElement !== target) {
    try {
      target.focus({ preventScroll: true });
    } catch (e) {
      try { target.focus(); } catch (e2) { /* focus unavailable */ }
    }
  }
}

function duRenderDueBody({ listEl, detailEl, boardEl, nowMs } = {}) {
  const now = (typeof nowMs === 'number' && Number.isFinite(nowMs)) ? nowMs : Date.now();
  const savedFocus = duCaptureDueFocus(listEl, detailEl);
  duDueLatestDetailEl = detailEl || null;

  if (listEl) duBindDueListEvents(listEl);
  if (detailEl) duBindDueDetailEvents(detailEl);

  SubmissionPanel.reapply();
  const items = duDueItems(now);
  duDueItemsById = new Map();
  for (let i = 0; i < items.length; i++) {
    duDueItemsById.set(items[i].id, items[i]);
  }

  const openedId = duTakePendingItem(boardEl);

  if (items.length === 0) {
    duDueSelectedId = null;
    const emptyHtml = `<div class="du-empty"><p>${duEsc(t('dueUpdates', 'nothingDue'))}</p></div>`;
    if (listEl) listEl.innerHTML = emptyHtml;
    if (boardEl) boardEl.innerHTML = emptyHtml;
    if (detailEl) {
      detailEl.innerHTML = '';
      delete detailEl.dataset.duHasBody;
    }
    return;
  }

  duDueRenderBoard(boardEl, items, now);

  const sectionDefs = [
    { key: 'overdue', secId: 'due:overdue', titleKey: 'overdue', tone: 'g-overdue' },
    { key: 'week', secId: 'due:week', titleKey: 'thisWeek', tone: 'g-week' },
    { key: 'later', secId: 'due:later', titleKey: 'later', tone: 'g-later' },
    { key: 'none', secId: 'due:none', titleKey: 'noDeadline', tone: 'g-plain' },
    { key: 'done', secId: 'due:done', titleKey: 'done', tone: 'g-done' }
  ];

  const activeSections = [];
  const expandedItems = [];
  for (let i = 0; i < sectionDefs.length; i++) {
    const def = sectionDefs[i];
    const secItems = items.filter((it) => it.bucket === def.key);
    if (secItems.length === 0) continue;
    activeSections.push({ def, secItems });
    if (!duIsSectionClosed(def.secId)) {
      for (let j = 0; j < secItems.length; j++) {
        expandedItems.push(secItems[j]);
      }
    }
  }

  if (duDueSelectedId && duDueItemsById.has(duDueSelectedId) && SubmissionPanel.holds(duDueSelectedId)) {
    // Keep it selected: its submission card is showing what happened.
  } else if (expandedItems.length > 0) {
    if (!duDueSelectedId || !expandedItems.some((it) => it.id === duDueSelectedId)) {
      duDueSelectedId = expandedItems[0].id;
    }
  } else {
    duDueSelectedId = null;
  }

  if (listEl) {
    listEl.innerHTML = activeSections.map(({ def, secItems }) => {
      const rowsHtml = secItems.map((it) => duDueRowHtml(it, it.id === duDueSelectedId)).join('');
      return duSectionHtml(
        def.secId,
        t('dueUpdates', def.titleKey),
        def.tone,
        secItems.length,
        rowsHtml
      );
    }).join('');
  }

  const selectedItem = duDueSelectedId ? duDueItemsById.get(duDueSelectedId) : null;
  if (detailEl) {
    if (!selectedItem) {
      duRenderDueDetail(detailEl, null, now);
    } else {
      const marker = detailEl.querySelector('[data-du-detail-for]');
      const sameRenderedId = marker && marker.getAttribute('data-du-detail-for') === selectedItem.id;
      const freshSyncBodyArrived = Boolean(
        selectedItem.src &&
        selectedItem.src.contentHtml &&
        String(selectedItem.src.contentHtml).trim() &&
        detailEl.dataset.duHasBody !== '1'
      );

      if (sameRenderedId && !freshSyncBodyArrived) {
        duUpdateDueDetailInPlace(detailEl, selectedItem);
      } else {
        duRenderDueDetail(detailEl, selectedItem, now);
      }
    }
  }

  duRestoreDueFocus(listEl, detailEl, savedFocus);

  if (openedId && listEl) {
    const row = Array.from(listEl.querySelectorAll('.du-row')).find((el) => el.getAttribute('data-du-id') === openedId);
    if (row) row.scrollIntoView({ block: 'nearest' });
  }
}
