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
