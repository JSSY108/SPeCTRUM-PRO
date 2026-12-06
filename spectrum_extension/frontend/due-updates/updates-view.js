// Full-tab Updates view: grouped announcement list, star toggles, new/seen state, and the announcement detail pane with lazy body loading.

const duUpdStarSvg = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>';

let duUpdSelectedId = null;
let duUpdRenderSeq = 0;
let duUpdItemsById = new Map();
let duUpdDetailEl = null;
const duUpdInFlight = new Map();

function duUpdItems() {
  const raw = Array.isArray(announcementsData) ? announcementsData : [];
  const seen = new Set();
  const out = [];

  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    if (!a) continue;

    const code = a.courseCode ? String(a.courseCode).trim() : '';
    if (!duIsCourseVisible(code)) continue;
    if (typeof isOtherOccAnnouncement === 'function' && isOtherOccAnnouncement(a)) continue;

    const rawId = (a.id !== null && a.id !== undefined) ? String(a.id) : '';
    const hasId = rawId !== '';
    if (hasId) {
      if (seen.has(rawId)) continue;
      seen.add(rawId);
    }
    const id = hasId ? rawId : `du_upd_idx_${i}`;

    const title = a.title ? String(a.title).trim() : '';
    const newTs = typeof a.timestamp === 'number' ? a.timestamp : Number(a.timestamp);
    const ts = (a.timestamp !== null && a.timestamp !== undefined && a.timestamp !== '' && Number.isFinite(newTs)) ? newTs : null;

    out.push({
      id,
      hasId,
      code,
      courseName: a.courseName ? String(a.courseName).trim() : '',
      title: title || t('dueUpdates', 'announcement'),
      author: a.author ? String(a.author).trim() : '',
      ts,
      isNew: Number.isFinite(newTs) && newTs > duState.lastSeenAt && !(hasId && duState.seenIds.has(id)),
      starred: hasId && duState.starred.has(id),
      src: a
    });
  }

  return out;
}

function duUpdSortDesc(list) {
  return list.slice().sort((x, y) => {
    if (x.ts === y.ts) return 0;
    if (x.ts === null) return 1;
    if (y.ts === null) return -1;
    return y.ts - x.ts;
  });
}

function duUpdBuildGroups(items) {
  const groups = [];

  const starred = duUpdSortDesc(items.filter((it) => it.starred));
  if (starred.length) {
    groups.push({ id: 'upd:star', title: t('dueUpdates', 'starred'), tone: 'g-star', items: starred });
  }

  const fresh = duUpdSortDesc(items.filter((it) => !it.starred && it.isNew));
  if (fresh.length) {
    groups.push({ id: 'upd:new', title: t('dueUpdates', 'newSinceVisit'), tone: 'g-new', items: fresh });
  }

  const rest = items.filter((it) => !it.starred && !it.isNew);

  if (duState.grouping === 'course') {
    const byCode = new Map();
    for (let i = 0; i < rest.length; i++) {
      const it = rest[i];
      if (!byCode.has(it.code)) byCode.set(it.code, { name: '', items: [] });
      const entry = byCode.get(it.code);
      if (!entry.name && it.courseName) entry.name = it.courseName;
      entry.items.push(it);
    }
    const codes = Array.from(byCode.keys()).sort((a, b) => a.localeCompare(b));
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i];
      const entry = byCode.get(code);
      const label = code || '—';
      groups.push({
        id: `upd:course:${code}`,
        title: entry.name ? `${label} · ${entry.name}` : label,
        tone: 'g-plain',
        items: duUpdSortDesc(entry.items)
      });
    }
  } else {
    const nowYear = new Date().getFullYear();
    const byMonth = new Map();
    const undated = [];
    for (let i = 0; i < rest.length; i++) {
      const it = rest[i];
      if (it.ts === null) {
        undated.push(it);
        continue;
      }
      const d = new Date(it.ts);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!byMonth.has(key)) byMonth.set(key, { year: d.getFullYear(), month: d.getMonth(), items: [] });
      byMonth.get(key).items.push(it);
    }
    const keys = Array.from(byMonth.keys()).sort().reverse();
    for (let i = 0; i < keys.length; i++) {
      const entry = byMonth.get(keys[i]);
      let title = new Date(entry.year, entry.month, 1).toLocaleDateString(undefined, { month: 'short' });
      if (entry.year !== nowYear) title += ` ${entry.year}`;
      groups.push({ id: `upd:date:${keys[i]}`, title, tone: 'g-plain', items: duUpdSortDesc(entry.items) });
    }
    if (undated.length) {
      groups.push({ id: 'upd:date:undated', title: t('dueUpdates', 'undated'), tone: 'g-plain', items: undated });
    }
  }

  return groups;
}

function duUpdWhen(ts) {
  if (ts === null) return { day: '—', time: '' };
  const d = new Date(ts);
  const sameDay = d.toDateString() === new Date().toDateString();
  return {
    day: sameDay
      ? t('dueUpdates', 'today')
      : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
    time: duFormatDueTime(ts)
  };
}

function duUpdStarBtnHtml(item, big) {
  if (!item.hasId) return '';
  const on = item.starred;
  const label = on ? t('dueUpdates', 'unstar') : t('dueUpdates', 'star');
  const hint = on ? t('dueUpdates', 'unstar') : t('dueUpdates', 'starHint');
  const cls = `du-star${big ? ' du-star-big' : ''}${on ? ' on' : ''}`;
  const text = big ? duEsc(on ? t('dueUpdates', 'starredLabel') : t('dueUpdates', 'starLabel')) : '';
  return (
    `<button type="button" class="${cls}" data-du-star="${duEsc(item.id)}" aria-pressed="${on ? 'true' : 'false'}" ` +
    `aria-label="${duEsc(label)}" title="${duEsc(hint)}">${duUpdStarSvg}${text}</button>`
  );
}

function duUpdRowHtml(item, isSelected, showCode) {
  let rowCls = 'du-row';
  if (isSelected) rowCls += ' sel';
  if (item.isNew) rowCls += ' unread';

  const when = duUpdWhen(item.ts);
  const codePart = (showCode && item.code) ? `<span class="du-code">${duEsc(item.code)}</span> · ` : '';
  const who = item.author || t('dueUpdates', 'lecturer');

  return (
    `<div class="${rowCls}" role="button" tabindex="0" data-du-id="${duEsc(item.id)}">` +
    `<span class="du-bar${item.isNew ? ' new' : ''}"></span>` +
    `<span class="du-when"><span class="du-d">${duEsc(when.day)}</span><span class="du-t du-mono">${duEsc(when.time)}</span></span>` +
    `<span class="du-main"><span class="du-ti">${duEsc(item.title)}</span><span class="du-sub">${codePart}${duEsc(who)}</span></span>` +
    duUpdStarBtnHtml(item, false) +
    `</div>`
  );
}

function duUpdResolveUrl(src) {
  if (!src) return '';
  let url = src.discussUrl ? String(src.discussUrl).trim() : '';
  if (!url) {
    if (src.discussionId) {
      url = `https://spectrum.um.edu.my/mod/forum/discuss.php?d=${src.discussionId}`;
    } else if (src.id) {
      const m = String(src.id).match(/_(\d+)$/);
      if (m) url = `https://spectrum.um.edu.my/mod/forum/discuss.php?d=${m[1]}`;
    }
  }
  return /^https:\/\//i.test(url) ? url : '';
}

function duUpdCrumbsHtml(item) {
  const occ = duResolveDueOcc(item.src);
  const parts = [];
  if (item.code) parts.push(`<span class="du-code">${duEsc(item.code)}</span>`);
  if (item.courseName) parts.push(`<span class="du-crumb-name">${duEsc(item.courseName)}</span>`);
  if (occ) parts.push(`<span class="du-crumb-occ">· OCC ${duEsc(occ)}</span>`);
  return parts.join('');
}

function duUpdTitleRowInnerHtml(item) {
  return `<h2 class="du-detail-title">${duEsc(item.title)}</h2>${duUpdStarBtnHtml(item, true)}`;
}

function duUpdFactsHtml(item) {
  const occ = duResolveDueOcc(item.src);
  let posted;
  if (item.ts !== null) {
    posted = `${duEsc(duFormatDueDay(item.ts))}, <span class="du-mono">${duEsc(duFormatDueTime(item.ts))}</span>`;
  } else {
    posted = duEsc(item.src.dateStr || '—');
  }
  const forVal = occ ? `OCC ${occ}` : (item.code || '—');
  const fact = (k, v) => `<div class="du-fact"><div class="du-k">${duEsc(t('dueUpdates', k))}</div><div class="du-v">${v}</div></div>`;
  return (
    fact('from', duEsc(item.author || t('dueUpdates', 'lecturer'))) +
    fact('posted', posted) +
    fact('forLabel', duEsc(forVal))
  );
}

function duUpdActionsHtml(item) {
  const url = duUpdResolveUrl(item.src);
  if (!url) return '';
  return `<a class="du-btn du-btn-primary" target="_blank" rel="noopener noreferrer" href="${duEsc(url)}">${duEsc(t('dueUpdates', 'openOnSpectrum'))} ↗</a>`;
}

function duUpdMsgHtml(key, retry) {
  return `<p class="du-muted" data-du-msg-key="${key}"${retry ? ' data-du-retry="1"' : ''}>${duEsc(t('dueUpdates', key))}</p>`;
}

function duUpdPreparedBody(item, contentHtml) {
  const base = duUpdResolveUrl(item.src) || 'https://spectrum.um.edu.my/';
  return duPrepareDueDescription(contentHtml, base);
}

function duUpdLoadOnce(item) {
  let p = duUpdInFlight.get(item.id);
  if (!p) {
    const ann = item.src;
    p = Promise.resolve()
      .then(() => {
        if (typeof loadAnnouncementBody !== 'function') {
          console.warn('[SPeCTRUM Pro] loadAnnouncementBody missing');
          return { status: 'error' };
        }
        return loadAnnouncementBody(ann);
      })
      .catch((err) => {
        console.warn('[SPeCTRUM Pro] loadAnnouncementBody failed:', err);
        return { status: 'error' };
      })
      .finally(() => { duUpdInFlight.delete(item.id); });
    duUpdInFlight.set(item.id, p);
  }
  return p;
}

function duUpdApplyBodyResult(detailEl, item, res, seq) {
  if (seq !== duUpdRenderSeq) return;
  if (duUpdSelectedId !== item.id || !detailEl.isConnected) return;
  const marker = detailEl.querySelector('[data-du-detail-for]');
  if (!marker || marker.getAttribute('data-du-detail-for') !== item.id) return;
  const bodyEl = detailEl.querySelector('.du-body-text');
  if (!bodyEl) return;

  const oldFiles = detailEl.querySelector('.du-files');
  if (oldFiles) oldFiles.remove();

  const st = (res && res.status) ? res.status : 'error';
  let state = 'msg';
  if (st === 'ok') {
    const prep = duUpdPreparedBody(item, res.contentHtml || '');
    if (prep.bodyHtml) {
      bodyEl.innerHTML = prep.bodyHtml;
      if (prep.filesHtml) bodyEl.insertAdjacentHTML('afterend', prep.filesHtml);
      state = 'ok';
    } else {
      bodyEl.innerHTML = duUpdMsgHtml('bodyEmpty', false);
    }
  } else if (st === 'empty') {
    bodyEl.innerHTML = duUpdMsgHtml('bodyEmpty', true);
  } else {
    const previewText = (item.src && typeof item.src.preview === 'string') ? item.src.preview.trim() : '';
    const previewHtml = previewText ? `<p>${duEsc(previewText)}</p>` : '';
    if (st === 'nourl') {
      bodyEl.innerHTML = previewHtml + duUpdMsgHtml('noLink', false);
    } else if (st === 'login') {
      bodyEl.innerHTML = previewHtml + duUpdMsgHtml('signInToRead', true);
    } else {
      bodyEl.innerHTML = previewHtml + duUpdMsgHtml('bodyFailed', true);
    }
  }
  detailEl.dataset.duUpdBodyState = state;

  const actionsEl = detailEl.querySelector('.du-actions');
  if (actionsEl) {
    const next = duUpdActionsHtml(item);
    if (actionsEl.innerHTML !== next) actionsEl.innerHTML = next;
  }
}

function duUpdRenderDetail(detailEl, item) {
  if (!detailEl) return;
  const seq = ++duUpdRenderSeq;

  if (!item) {
    detailEl.innerHTML = '';
    delete detailEl.dataset.duUpdBodyState;
    return;
  }

  let bodyInner = '';
  let filesHtml = '';
  let state = 'loading';
  let needsFetch = false;

  const cached = item.src.contentHtml ? String(item.src.contentHtml) : '';
  if (cached.trim()) {
    const prep = duUpdPreparedBody(item, cached);
    if (prep.bodyHtml) {
      bodyInner = prep.bodyHtml;
      filesHtml = prep.filesHtml;
      state = 'ok';
    } else {
      bodyInner = duUpdMsgHtml('bodyEmpty', false);
      state = 'msg';
    }
  } else {
    bodyInner = duUpdMsgHtml('loadingBody', false);
    needsFetch = true;
  }

  detailEl.dataset.duUpdBodyState = state;
  detailEl.innerHTML =
    `<div class="du-crumbs">${duUpdCrumbsHtml(item)}</div>` +
    `<div class="du-title-row">${duUpdTitleRowInnerHtml(item)}</div>` +
    `<div class="du-facts" data-du-detail-for="${duEsc(item.id)}">${duUpdFactsHtml(item)}</div>` +
    `<div class="du-body-text">${bodyInner}</div>` +
    filesHtml +
    `<div class="du-actions">${duUpdActionsHtml(item)}</div>`;

  if (!needsFetch) return;

  duUpdLoadOnce(item).then((res) => duUpdApplyBodyResult(detailEl, item, res, seq));
}

function duUpdUpdateDetailInPlace(detailEl, item) {
  const crumbsEl = detailEl.querySelector('.du-crumbs');
  if (crumbsEl) crumbsEl.innerHTML = duUpdCrumbsHtml(item);

  const titleRowEl = detailEl.querySelector('.du-title-row');
  if (titleRowEl) titleRowEl.innerHTML = duUpdTitleRowInnerHtml(item);

  const factsEl = detailEl.querySelector('.du-facts');
  if (factsEl) factsEl.innerHTML = duUpdFactsHtml(item);

  const actionsEl = detailEl.querySelector('.du-actions');
  if (actionsEl) {
    const next = duUpdActionsHtml(item);
    if (actionsEl.innerHTML !== next) actionsEl.innerHTML = next;
  }

  const msgEl = detailEl.querySelector('.du-body-text [data-du-msg-key]');
  if (msgEl) {
    const key = msgEl.getAttribute('data-du-msg-key');
    if (key) msgEl.textContent = t('dueUpdates', key);
  }
}

function duUpdToggleStar(id) {
  if (!id) return;
  if (duState.starred.has(id)) duState.starred.delete(id);
  else duState.starred.add(id);

  const anns = Array.isArray(announcementsData) ? announcementsData : [];
  if (anns.length > 0) {
    const existing = new Set();
    for (let i = 0; i < anns.length; i++) {
      const a = anns[i];
      if (a && a.id !== null && a.id !== undefined && String(a.id) !== '') existing.add(String(a.id));
    }
    Array.from(duState.starred).forEach((sid) => {
      if (!existing.has(sid)) duState.starred.delete(sid);
    });
  }

  duSaveState(['starredAnnouncementIds']);
  renderUpdatesView();
}

function duUpdMarkSeenInPlace(item, row) {
  if (!item.isNew || !item.hasId) return;
  item.isNew = false;
  duState.seenIds.add(item.id);
  const anns = Array.isArray(announcementsData) ? announcementsData : [];
  if (anns.length > 0) {
    const existing = new Set();
    for (let i = 0; i < anns.length; i++) {
      const a = anns[i];
      if (a && a.id !== null && a.id !== undefined && String(a.id) !== '') existing.add(String(a.id));
    }
    Array.from(duState.seenIds).forEach((sid) => {
      if (!existing.has(sid)) duState.seenIds.delete(sid);
    });
  }
  duSaveState(['updatesSeenIds']);
  if (row) {
    row.classList.remove('unread');
    const bar = row.querySelector('.du-bar');
    if (bar) bar.classList.remove('new');
  }
  const sumB = document.querySelector('#updates-summary b');
  if (sumB) sumB.textContent = t('dueUpdates', 'summaryNew', { n: duNewUpdatesCount() });
  duUpdateRailBadges();
}

function duUpdSelectRow(listEl, row) {
  const id = row.getAttribute('data-du-id');
  if (!id) return;
  const item = duUpdItemsById.get(id);
  if (!item) return;

  const wasSelected = (duUpdSelectedId === id);
  duUpdSelectedId = id;
  listEl.querySelectorAll('.du-row').forEach((el) => el.classList.toggle('sel', el === row));
  duUpdMarkSeenInPlace(item, row);

  if (wasSelected && duUpdDetailEl) {
    const retryMsg = duUpdDetailEl.querySelector('[data-du-retry="1"]');
    const marker = duUpdDetailEl.querySelector('[data-du-detail-for]');
    if (!retryMsg && marker && marker.getAttribute('data-du-detail-for') === id) return;
  }

  duUpdRenderDetail(duUpdDetailEl, item);
}

function duUpdBindList(listEl) {
  if (!listEl || listEl.dataset.duUpdListBound === '1') return;
  listEl.dataset.duUpdListBound = '1';

  listEl.addEventListener('click', (e) => {
    const starBtn = e.target.closest('[data-du-star]');
    if (starBtn && listEl.contains(starBtn)) {
      duUpdToggleStar(starBtn.getAttribute('data-du-star'));
      return;
    }

    const row = e.target.closest('.du-row');
    if (row && listEl.contains(row)) {
      duUpdSelectRow(listEl, row);
      return;
    }

    const grp = e.target.closest('.du-grp');
    if (grp && listEl.contains(grp)) {
      const curRow = duUpdSelectedId
        ? Array.from(listEl.querySelectorAll('.du-row')).find((r) => r.getAttribute('data-du-id') === duUpdSelectedId)
        : null;
      const curSec = curRow ? curRow.closest('.du-sec') : null;
      if (curSec && !curSec.classList.contains('closed')) return;

      const firstOpenRow = listEl.querySelector('.du-sec:not(.closed) .du-row');
      if (!firstOpenRow) {
        duUpdSelectedId = null;
        listEl.querySelectorAll('.du-row.sel').forEach((el) => el.classList.remove('sel'));
        duUpdRenderDetail(duUpdDetailEl, null);
        return;
      }
      const nextId = firstOpenRow.getAttribute('data-du-id');
      if (!nextId || nextId === duUpdSelectedId) return;
      const nextItem = duUpdItemsById.get(nextId);
      if (!nextItem) return;

      duUpdSelectedId = nextId;
      listEl.querySelectorAll('.du-row.sel').forEach((el) => el.classList.remove('sel'));
      firstOpenRow.classList.add('sel');
      duUpdRenderDetail(duUpdDetailEl, nextItem);
    }
  });

  listEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('[data-du-star]')) return;
    const row = e.target.closest('.du-row');
    if (!row || e.target !== row || !listEl.contains(row)) return;
    e.preventDefault();
    duUpdSelectRow(listEl, row);
  });
}

function duUpdBindDetail(detailEl) {
  if (!detailEl || detailEl.dataset.duUpdDetailBound === '1') return;
  detailEl.dataset.duUpdDetailBound = '1';

  detailEl.addEventListener('click', (e) => {
    const starBtn = e.target.closest('[data-du-star]');
    if (!starBtn || !detailEl.contains(starBtn)) return;
    duUpdToggleStar(starBtn.getAttribute('data-du-star'));
  });
}

function duCaptureUpdFocus(listEl, detailEl) {
  if (typeof document === 'undefined') return null;
  const active = document.activeElement;
  if (!active) return null;

  if (listEl && listEl.contains(active)) {
    const star = active.closest('[data-du-star]');
    if (star && listEl.contains(star)) {
      return { area: 'list', kind: 'star', id: star.getAttribute('data-du-star') };
    }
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
    const star = active.closest('[data-du-star]');
    if (star && detailEl.contains(star)) {
      return { area: 'detail', kind: 'star', id: star.getAttribute('data-du-star') };
    }
    const primaryBtn = active.closest('.du-btn-primary');
    if (primaryBtn && detailEl.contains(primaryBtn)) {
      return { area: 'detail', kind: 'primary' };
    }
  }

  return null;
}

function duRestoreUpdFocus(listEl, detailEl, saved) {
  if (!saved || typeof document === 'undefined') return;
  let target = null;

  if (saved.area === 'list' && listEl) {
    if (saved.kind === 'star') {
      target = Array.from(listEl.querySelectorAll('[data-du-star]')).find(
        (el) => el.getAttribute('data-du-star') === saved.id
      ) || null;
    } else if (saved.kind === 'row') {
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
    if (saved.kind === 'star') {
      target = Array.from(detailEl.querySelectorAll('[data-du-star]')).find(
        (el) => el.getAttribute('data-du-star') === saved.id
      ) || null;
    } else if (saved.kind === 'primary') {
      target = detailEl.querySelector('.du-btn-primary');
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

function duRenderUpdatesBody({ listEl, detailEl } = {}) {
  const savedFocus = duCaptureUpdFocus(listEl, detailEl);
  duUpdDetailEl = detailEl || null;

  if (listEl) duUpdBindList(listEl);
  if (detailEl) duUpdBindDetail(detailEl);

  const items = duUpdItems();
  duUpdItemsById = new Map();
  for (let i = 0; i < items.length; i++) {
    duUpdItemsById.set(items[i].id, items[i]);
  }

  if (items.length === 0) {
    duUpdSelectedId = null;
    duUpdRenderSeq++;
    if (listEl) listEl.innerHTML = `<div class="du-empty"><p>${duEsc(t('dueUpdates', 'noUpdates'))}</p></div>`;
    if (detailEl) {
      detailEl.innerHTML = '';
      delete detailEl.dataset.duUpdBodyState;
    }
    return;
  }

  const groups = duUpdBuildGroups(items);

  const openIds = new Set();
  let firstOpenId = null;
  for (let i = 0; i < groups.length; i++) {
    if (duIsSectionClosed(groups[i].id)) continue;
    for (let j = 0; j < groups[i].items.length; j++) {
      const gid = groups[i].items[j].id;
      openIds.add(gid);
      if (firstOpenId === null) firstOpenId = gid;
    }
  }
  if (!duUpdSelectedId || !openIds.has(duUpdSelectedId)) {
    duUpdSelectedId = firstOpenId;
  }

  if (listEl) {
    listEl.innerHTML = groups.map((g) => {
      const showCode = duState.grouping !== 'course' || g.id === 'upd:star' || g.id === 'upd:new';
      const rowsHtml = g.items.map((it) => duUpdRowHtml(it, it.id === duUpdSelectedId, showCode)).join('');
      return duSectionHtml(g.id, g.title, g.tone, g.items.length, rowsHtml);
    }).join('');
  }

  const selected = duUpdItemsById.get(duUpdSelectedId);
  if (detailEl && !selected) {
    duUpdRenderDetail(detailEl, null);
  } else if (detailEl) {
    const marker = detailEl.querySelector('[data-du-detail-for]');
    const sameRendered = marker && marker.getAttribute('data-du-detail-for') === selected.id;
    const freshBodyArrived = Boolean(
      selected.src.contentHtml &&
      String(selected.src.contentHtml).trim() &&
      detailEl.dataset.duUpdBodyState === 'loading'
    );

    if (sameRendered && !freshBodyArrived) {
      duUpdUpdateDetailInPlace(detailEl, selected);
    } else {
      duUpdRenderDetail(detailEl, selected);
    }
  }

  duRestoreUpdFocus(listEl, detailEl, savedFocus);
}
