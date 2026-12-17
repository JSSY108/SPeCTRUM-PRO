// OccRanges: the owner's OCC range rule for course pages: what sits before the first OCC marker is
// common; everything from a marker to the next marker belongs to that marker's OCCs, and the last
// marker's range runs to the end of the page. A section title or subsection name naming a T code
// ("T4") is a marker too, since some courses use T for the tutorial's OCC. Nothing else is common,
// with one exception the owner approved: a top-level section titled just "Week N" ends the
// current range. An item between two markers belongs to the earlier marker even in a later section;
// only items after the last marker can be spilled (owner's rule, 2026-12-17; differs from the
// Android app). Port of the Android app's OccRanges.kt.
//
// Entries are plain objects: {kind:'marker', text}, {kind:'item', id}, {kind:'end'}.
// Modules are plain objects {cmid, courseId, name, modname, section, userVisible, sectionId,
// instance, sectionItemId}. OccMatcher and SectionOcc are read at call time only.
const OccRanges = (() => {
  // Modname of the placeholder a course-page read emits for a top-level section with no modules.
  const SECTION_MARK = 'sectionmark';
  const MAX_DEPTH = 5;
  const PATH_CHARS = 80;
  const LABEL_REST_CHARS = 25;

  const occKeyword = /^[^\p{L}]{0,3}occ/iu;

  // A plain week section title: "Week 2", "Weeks 3", "Week 2 (12 October 2026)".
  const weekTitle = /^weeks?\s*\d{1,2}(\s*\([^)]*\))?$/i;

  // What may follow a leading marker: nothing, or punctuation, but not more words ("Group 2 Project").
  const leadRest = /^\s*($|[^\p{L}\s])/u;

  const num = (v) => Number(v) || 0;
  const text = (v) => (v === undefined || v === null ? '' : String(v));
  const marker = (t) => ({ kind: 'marker', text: t });
  const item = (id) => ({ kind: 'item', id });
  const END = Object.freeze({ kind: 'end' });

  function sameSet(a, b) {
    if (a.size !== b.size) return false;
    for (const v of a) if (!b.has(v)) return false;
    return true;
  }

  // Item id to the text of the marker whose range holds it. Items before the first marker are absent.
  function owners(entries) {
    const out = new Map();
    let current = null;
    for (const e of entries) {
      if (e.kind === 'marker') current = e.text;
      else if (e.kind === 'end') current = null;
      else if (current !== null) out.set(e.id, current);
    }
    return out;
  }

  function numbers(t) {
    let found = OccMatcher.mentions(t);
    if (found.size === 0) found = OccMatcher.leading(t);
    if (found.size === 0) found = OccMatcher.tutorialCodes(t);
    const ex = OccMatcher.excluded(t);
    return ex.size === 0 ? found : new Set(Array.from(found).filter((n) => !ex.has(n)));
  }

  // Item ids that sit under a marker which doesn't name myOcc. Empty when myOcc is unknown.
  function hidden(entries, myOccIn) {
    const out = new Set();
    const myOcc = OccMatcher.toOcc(myOccIn);
    if (myOcc === null) return out;
    for (const [id, t] of owners(entries)) {
      if (!numbers(t).has(myOcc)) out.add(id);
    }
    return out;
  }

  // The marker as it goes into a section path, which SectionOcc.verdict reads with
  // OccMatcher.mentions. A marker like "Group 1" that only OccMatcher.leading reads, or one whose
  // OCCs run past the cut, is rewritten as "OCC 1, 2".
  function pathLabel(markerText) {
    const cut = markerText.slice(0, PATH_CHARS);
    const nums = numbers(markerText);
    if (sameSet(OccMatcher.mentions(cut), nums)) return cut;
    return 'OCC ' + Array.from(nums).sort((a, b) => a - b).join(', ');
  }

  // The section path for an item in marker's range, or for a common item when marker is null. Only the
  // range decides, so OCC names anywhere in the path are dropped; a title that isn't a marker decides nothing.
  function sectionPath(freshPath, markerText) {
    const kept = text(freshPath)
      .split(SectionOcc.SEP)
      .filter((s) => s.trim() !== '' && OccMatcher.mentions(s).size === 0);
    const all = markerText === null || markerText === undefined ? kept : kept.concat([pathLabel(markerText)]);
    return all.join(SectionOcc.SEP);
  }

  // The section path for every module of one course page: fresh (a Map cmid -> path) with OCC names
  // dropped, plus the marker of the range the module sits in. Empty paths stay in the map so they
  // override a stale known path.
  function sections(modules, fresh) {
    const own = owners(entries(modules));
    const out = new Map();
    for (const m of modules) {
      const id = num(m.cmid);
      const owner = own.has(id) ? own.get(id) : null;
      out.set(id, sectionPath(fresh.has(id) ? fresh.get(id) : null, owner));
    }
    return out;
  }

  // Modules in page order: a subsection's modules follow the subsection module; unreached modules come last.
  function pageOrder(modules) {
    return walk(modules).map((s) => s.module);
  }

  function isMarkerLabel(name) {
    if (name === '') return false;
    const lead = OccMatcher.leadingMarker(name);
    if (lead !== null && lead.occs.size > 0 && leadRest.test(lead.rest)) return true;
    return OccMatcher.mentions(name).size > 0 && OccMatcher.stripMentions(name).length < LABEL_REST_CHARS;
  }

  function keywordLabel(name) {
    return isMarkerLabel(name) && (OccMatcher.mentions(name).size > 0 || occKeyword.test(name));
  }

  // The page as marker/item entries, in page order. A marker comes from a top-level section title (when
  // the section changes), a label, or a subsection module. A label is body text, so it must open with an
  // OCC marker or name OCCs with little else (isMarkerLabel); a section title or subsection name is a
  // marker when it names an OCC number at all, however long, or names a tutorial code ("Dr Atif Mahmood - T4",
  // where T is the tutorial's OCC), or passes the label test. A bare "Group N"
  // only counts when some label, subsection or section title on the page uses the OCC keyword. A label
  // that isn't a marker is dropped and a subsection that isn't a marker is an item. Only a marker ends a
  // range, except a top-level section titled just "Week N" (weekTitle), which adds an end entry; subsection
  // names and child sections never do. A module with no page position (not reached from its section, or no
  // section name) is common: its item goes first and the running range is left alone, unless its own
  // section title is a marker. A SECTION_MARK placeholder only lets an empty section's title act as a
  // marker or an end.
  function build(modules) {
    const steps = walk(modules);
    const titleKeyword = (name) => OccMatcher.mentions(name).size > 0 || keywordLabel(name);
    const keyworded = steps.some((s) => {
      const m = s.module;
      return (
        (m.modname === 'label' && keywordLabel(text(m.name).trim())) ||
        (m.modname === 'subsection' && titleKeyword(text(m.name).trim())) ||
        titleKeyword(text(m.section).trim())
      );
    });
    const qualifies = (name) => isMarkerLabel(name) && (keyworded || keywordLabel(name));
    const qualifiesTitle = (name) =>
      OccMatcher.mentions(name).size > 0 ||
      (OccMatcher.tutorialCodes(name).size > 0 && !weekTitle.test(name)) ||
      qualifies(name);
    const front = [];
    const out = [];
    const outKeys = [];
    const push = (entry, k) => {
      out.push(entry);
      outKeys.push(k);
    };
    let lastKey = null;
    const subStack = [];
    let cur = null; // cur = { text, key } of the open marker, or null
    for (const s of steps) {
      const m = s.module;
      const title = text(m.section).trim();
      const titleMarker = qualifiesTitle(title);
      if (!s.placed && !titleMarker) {
        if (m.modname !== 'label' && m.modname !== SECTION_MARK) front.push(item(num(m.cmid)));
        continue;
      }
      while (subStack.length > 0 && s.depth <= subStack[subStack.length - 1].depth) {
        const top = subStack.pop();
        if (top.outer) { push(marker(top.outer.text), top.outer.key); cur = top.outer; }
        else { push(END, s.key); cur = null; }
      }
      if (s.key !== lastKey) {
        if (titleMarker) { push(marker(title), s.key); cur = { text: title, key: s.key }; }
        else if (weekTitle.test(title) || (OccMatcher.excluded(title).size > 0 && OccMatcher.mentions(title).size === 0)) { push(END, s.key); cur = null; }
      }
      lastKey = s.key;
      const name = text(m.name).trim();
      if (m.modname === SECTION_MARK) {
        // Only the section title above counts.
      } else if (m.modname === 'label') {
        if (qualifies(name)) {
          push(marker(name), s.key);
          cur = { text: name, key: s.key };
        }
      } else if (m.modname === 'subsection') {
        if (qualifiesTitle(name)) {
          subStack.push({ depth: s.depth, outer: cur });
          push(marker(name), s.key);
          cur = { text: name, key: s.key };
        } else {
          push(item(num(m.cmid)), s.key);
        }
      } else {
        push(item(num(m.cmid)), s.key);
      }
    }
    return { list: front.concat(out), keys: front.map(() => null).concat(outKeys) };
  }

  function entries(modules) {
    return build(modules).list;
  }

  // Item ids whose owning marker was pushed in a different top-level section than the item:
  // the range ran on past its own section, so the item may or may not belong to those OCCs.
  // Items between two markers belong to the earlier one (owner's rule, 2026-12-17), so only items
  // after the last marker, in a later top-level section than it, can be spilled; whether those are
  // common is an open question to the owner.
  function spilled(modules) {
    const { list, keys } = build(modules);
    let lastMarkerIdx = -1;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].kind === 'marker') { lastMarkerIdx = i; break; }
    }
    const out = new Set();
    let markerKey = null;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.kind === 'marker') markerKey = keys[i];
      else if (e.kind === 'end') markerKey = null;
      else if (markerKey !== null && keys[i] !== markerKey && i > lastMarkerIdx) out.add(e.id);
    }
    return out;
  }

  function sectionKey(m) {
    return num(m.sectionId) > 0 ? `id:${num(m.sectionId)}` : `name:${text(m.section)}`;
  }

  // Each module in page order with the key of the top-level section it belongs to.
  // placed is false for a module the page walk never reached from its section, or with no section name.
  function walk(modules) {
    const children = new Map();
    for (const m of modules) {
      const id = num(m.sectionItemId);
      if (id !== 0) {
        if (!children.has(id)) children.set(id, []);
        children.get(id).push(m);
      }
    }
    const out = [];
    const emitted = new Set();
    const entered = new Set();
    function emit(m, key, placed, depth) {
      const cmid = num(m.cmid);
      if (emitted.has(cmid)) return;
      emitted.add(cmid);
      out.push({ module: m, key, placed: placed && text(m.section).trim() !== '', depth });
      if (m.modname === 'subsection' && num(m.instance) > 0 && depth < MAX_DEPTH && !entered.has(num(m.instance))) {
        entered.add(num(m.instance));
        for (const child of children.get(num(m.instance)) || []) emit(child, key, placed, depth + 1);
      }
    }
    for (const m of modules) {
      if (num(m.sectionItemId) === 0) emit(m, sectionKey(m), true, 0);
    }
    for (const m of modules) emit(m, sectionKey(m), false, 0);
    return out;
  }

  return Object.freeze({ owners, hidden, pathLabel, sectionPath, sections, pageOrder, entries, spilled, SECTION_MARK });
})();
