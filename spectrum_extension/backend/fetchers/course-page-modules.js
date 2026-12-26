// Reads the module tree of a Moodle 4.5 course page (course/view.php) into the plain module objects
// the OCC port expects: {cmid, courseId, name, modname, section, userVisible, sectionId, instance,
// sectionItemId}. Top-level sections are li.section.course-section; delegated (sub)sections sit inside
// an li.activity.modtype_subsection and are walked recursively. OccRanges.SECTION_MARK marks a
// top-level section that owns no activities, so its title can still act as a range marker.
function readCoursePageModules(doc, courseId) {
  try {
    const cid = Number(courseId) || 0;
    if (!doc || !doc.querySelectorAll) return [];
    // closest() also matches the element itself, so an ancestor test starts at the parent.
    const ancestorSection = (el) => (el && el.parentElement ? el.parentElement.closest('li.section, section.course-section') : null);
    const topSections = Array.from(doc.querySelectorAll('li.section.course-section, section.course-section'))
      .filter((s) => !ancestorSection(s));

    const sectionTitle = (sec) => {
      const nameEl = Array.from(sec.querySelectorAll('.sectionname'))
        .find((el) => el.closest('li.section, section.course-section') === sec);
      const raw = nameEl ? (nameEl.textContent || '') : '';
      const cleaned = (typeof cleanSectionTitle === 'function') ? cleanSectionTitle(String(raw)) : String(raw).trim();
      return String(cleaned || '').trim();
    };

    const ownActivities = (sec) => Array.from(sec.querySelectorAll('li.activity'))
      .filter((a) => a.closest('li.section, section.course-section') === sec);

    const activityName = (act, modname) => {
      if (modname === 'subsection') return '';
      if (modname === 'label') {
        const src = act.querySelector('.activity-altcontent, .contentwithoutlink, .no-overflow') || act;
        const clone = src.cloneNode(true);
        clone.querySelectorAll('.accesshide, .sr-only, input, .activity-actions').forEach((el) => el.remove());
        const text = (typeof extractTextWithLineBreaks === 'function')
          ? extractTextWithLineBreaks(clone)
          : (clone.textContent || '');
        const firstLine = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).find((l) => l !== '') || '';
        return firstLine.slice(0, 50);
      }
      const inst = act.querySelector('.instancename');
      if (!inst) return '';
      const clone = inst.cloneNode(true);
      clone.querySelectorAll('.accesshide').forEach((el) => el.remove());
      return String(clone.textContent || '').replace(/\s+/g, ' ').trim();
    };

    const modnameOf = (act) => {
      for (const cls of Array.from(act.classList || [])) {
        if (cls.indexOf('modtype_') === 0) return cls.slice('modtype_'.length);
      }
      return '';
    };

    const emit = (out, act, section, sectionId, sectionItemId) => {
      const cmid = Number(act.getAttribute('data-id')) || 0;
      if (!cmid) return null;
      const modname = modnameOf(act);
      const mod = {
        cmid,
        courseId: cid,
        name: activityName(act, modname),
        modname,
        section,
        userVisible: true,
        sectionId,
        instance: 0,
        sectionItemId
      };
      out.push(mod);
      return mod;
    };

    const walkSection = (out, sec, depth, parentCmid) => {
      const title = sectionTitle(sec);
      const sid = Number(sec.getAttribute('data-id')) || 0;
      const own = ownActivities(sec);
      if (own.length === 0) {
        if (parentCmid !== 0 || sid === 0) return;
        out.push({
          cmid: -sid,
          courseId: cid,
          name: '',
          modname: OccRanges.SECTION_MARK,
          section: title,
          userVisible: true,
          sectionId: sid,
          instance: 0,
          sectionItemId: 0
        });
        return;
      }
      for (const act of own) {
        const mod = emit(out, act, title, sid, parentCmid);
        if (!mod) continue;
        if (mod.modname === 'subsection') {
          mod.instance = mod.cmid;
          const inner = Array.from(act.querySelectorAll('li.section.course-section, section.course-section, section.delegated-section, li.delegated-section'))
            .find((d) => ancestorSection(d) === sec);
          mod.name = inner ? sectionTitle(inner) : '';
          if (depth >= 5) continue;
          if (inner) walkSection(out, inner, depth + 1, mod.cmid);
        }
      }
    };

    const out = [];
    for (const sec of topSections) walkSection(out, sec, 1, 0);
    return out;
  } catch (e) {
    return [];
  }
}

// A one-section-per-page course renders most sections on course/view.php as summaries with no activities.
// This replaces each summary that has activities with the full section from course/section.php?id=<sid>,
// in place, so module order is kept. Returns the number replaced. Never throws.
async function expandSummarySections(doc, origin, parser, label) {
  const signal = (typeof currentSyncAbortController !== 'undefined' && currentSyncAbortController) ? currentSyncAbortController.signal : null;
  let count = 0;
  try {
    if (!doc || !doc.querySelectorAll) return 0;
    const startedAt = Date.now();
    const sectionSel = 'li.section, section.course-section';
    const ownName = (sec) => Array.from(sec.querySelectorAll('.sectionname'))
      .find((el) => el.closest(sectionSel) === sec) || null;
    const candidates = Array.from(doc.querySelectorAll('li.section.course-section.section-summary, section.course-section.section-summary'))
      .filter((sec) => {
        const raw = sec.getAttribute('data-id') || '';
        return /^\d+$/.test(raw) && Number(raw) > 0;
      })
      .filter((sec) => {
        const act = sec.querySelector('.section-summary-activities');
        if (!act) return true;
        const m = String(act.textContent || '').match(/\d+/);
        return !(m && Number(m[0]) === 0);
      });

    const mentionsOcc = (sec) => {
      const el = ownName(sec);
      try { return !!(el && typeof OccMatcher !== 'undefined' && OccMatcher.mentions(el.textContent || '').size > 0); } catch (e) { return false; }
    };
    const ordered = candidates.filter(mentionsOcc).concat(candidates.filter((s) => !mentionsOcc(s)));

    let next = 0;
    let attempted = 0;
    const worker = async () => {
      while (true) {
        if (signal && signal.aborted) return;
        if (Date.now() - startedAt >= 15000) return;
        const idx = next++;
        if (idx >= candidates.length) return;
        attempted++;
        const summary = ordered[idx];
        const sid = Number(summary.getAttribute('data-id'));
        try {
          const res = await fetchWithTimeout(`${origin}/course/section.php?id=${sid}`, { credentials: 'include', signal }, 8000);
          if (!res || !res.ok) continue;
          const finalUrl = String(res.url || '');
          if (finalUrl.includes('/login/') || finalUrl.includes('microsoftonline.com')) continue;
          let bodyTimer = null;
          const html = await Promise.race([
            res.text(),
            new Promise((_, reject) => { bodyTimer = setTimeout(() => reject(new Error('section body timeout')), 8000); })
          ]).finally(() => clearTimeout(bodyTimer));
          if (signal && signal.aborted) return;
          const fetched = parser.parseFromString(`<base href="${origin}/">${cleanHtmlForParser(html)}`, 'text/html');
          const found = fetched.querySelector(`li.section.course-section:not(.section-summary)[data-id="${sid}"], section.course-section:not(.section-summary)[data-id="${sid}"]`);
          if (!found) continue;
          const imported = doc.importNode(found, true);
          if (!ownName(imported)) {
            const summaryName = ownName(summary);
            if (summaryName) imported.appendChild(summaryName.cloneNode(true));
          }
          summary.replaceWith(imported);
          count++;
        } catch (err) {
          if ((err && err.name === 'AbortError') || (signal && signal.aborted)) return;
        }
      }
    };
    await Promise.all([worker(), worker()]);

    if (attempted < candidates.length) {
      logDiag('Sync:Assign', `[${label || '?'}] Section fill stopped early: ${candidates.length - attempted} of ${candidates.length} sections not fetched`);
    }
  } catch (e) {
    // Never throws; return what was replaced so far.
  }
  return count;
}
