// SectionOcc: classifies an assignment by the course-page section it sits in as well as by its name.
// Lecturers put other groups' work under sections like "OCC/Group 69 | Dr. X", often without
// naming the group on the assignment itself. Port of the Android app's SectionOcc.kt, plus
// exclusion phrases in section names ("All OCC except OCC 7").
//
// Modules are plain objects {cmid, courseId, name, modname, section, userVisible, sectionId,
// instance, sectionItemId}. OccMatcher is read at call time only.
const SectionOcc = (() => {
  const MAX_LEVELS = 5;
  const SEP = ' › ';

  const text = (v) => (v === undefined || v === null ? '' : String(v));
  const num = (v) => Number(v) || 0;
  const key = (courseId, value) => `${num(courseId)}\u0000${value}`;

  // Section path per cmid, e.g. "Lecture & Class Acitivites > OCC/Group 48| Dr. X". A module inside a
  // subsection reports only the subsection's own name, so the path walks up through the subsection
  // modules to their parents. Lecturers reuse one subsection name for every group, so the walk goes
  // by id (the child section's itemid is the subsection module's instance). Only cached data without
  // ids falls back to names, and stops at the leaf when a name has more than one parent.
  // Modules with no section are left out.
  function paths(modules) {
    const subs = modules.filter((m) => m.modname === 'subsection');
    const byInstance = new Map();
    for (const m of subs) {
      if (num(m.instance) > 0) {
        const k = key(m.courseId, num(m.instance));
        if (!byInstance.has(k)) byInstance.set(k, m);
      }
    }
    const byName = new Map();
    for (const m of subs) {
      const k = key(m.courseId, text(m.name).trim());
      if (!byName.has(k)) byName.set(k, []);
      byName.get(k).push(m);
    }

    function parent(node) {
      if (num(node.sectionId) > 0) {
        const itemId = num(node.sectionItemId);
        return itemId > 0 ? byInstance.get(key(node.courseId, itemId)) || null : null;
      }
      const same = byName.get(key(node.courseId, text(node.section).trim())) || [];
      const distinct = new Set(same.map((s) => text(s.section).trim()));
      return distinct.size === 1 ? same[0] : null;
    }

    const out = new Map();
    for (const m of modules) {
      const segs = new Set();
      let node = m;
      while (node) {
        const name = text(node.section).trim();
        if (name === '' || segs.size >= MAX_LEVELS || segs.has(name)) break;
        segs.add(name);
        node = parent(node);
      }
      if (segs.size > 0) out.set(num(m.cmid), Array.from(segs).join(SEP));
    }
    return out;
  }

  function unionMentions(parts, read) {
    const out = new Set();
    for (const part of parts) {
      for (const n of read(part)) out.add(n);
    }
    return out;
  }

  // The name decides when it mentions an OCC. Otherwise the section path does (each segment read
  // on its own, so numbers never merge across segments), and with neither the plain name rule
  // applies. An unknown own OCC makes OCC-specific work "unclear", never hidden. A section that
  // excludes OCCs ("All OCC except OCC 7") hides the work from the excluded ones only.
  function verdict(name, sectionPath, occ) {
    const myOcc = OccMatcher.toOcc(occ);
    const Verdict = OccMatcher.Verdict;
    if (OccMatcher.mentions(name).size === 0) {
      const segs = text(sectionPath).split(SEP);
      const named = unionMentions(segs, OccMatcher.mentions);
      const exAll = unionMentions(segs, OccMatcher.excluded);
      for (const n of OccMatcher.excluded(name)) exAll.add(n);
      if (named.size > 0) {
        if (myOcc === null) return Verdict.UNCLEAR;
        return named.has(myOcc) && !exAll.has(myOcc) ? Verdict.MINE : Verdict.OTHER;
      }
      if (exAll.size > 0) {
        if (myOcc === null) return Verdict.UNCLEAR;
        return exAll.has(myOcc) ? Verdict.OTHER : Verdict.COURSE_WIDE;
      }
    }
    if (myOcc === null) {
      const v = OccMatcher.classify(name, '', -1);
      return v === Verdict.OTHER ? Verdict.UNCLEAR : v;
    }
    return OccMatcher.classify(name, '', myOcc);
  }

  return Object.freeze({ SEP, paths, verdict });
})();
