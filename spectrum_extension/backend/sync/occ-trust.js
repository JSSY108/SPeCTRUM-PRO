// OccTrust: which course OCCs are trusted (set by the user) versus guessed (the '1' fallback the
// sync writes, or a value that still equals its guess). Only a trusted OCC may hide another OCC's
// assignments, quizzes, label test notices and announcements; an unknown or guessed OCC hides
// nothing. The guess map lives in chrome.storage.local as courseOccGuessed, migrated once from
// stored courseOccs entries equal to '1'.
// Items the user kept ("It's for me" on a may-not-be-your-OCC item) live in occMaybeKept.
const OccTrust = (() => {
  let guessed = {};
  let kept = {};
  let loaded = false;
  const pending = []; // [op, cid, value] ops queued while the storage read is in flight

  const saveGuessed = () => {
    try {
      if (globalThis.chrome && chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === 'function') {
        chrome.storage.local.set({ courseOccGuessed: guessed });
      }
    } catch (e) { /* storage unavailable: keep the in-memory map */ }
  };

  const saveKept = () => {
    try {
      if (globalThis.chrome && chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === 'function') {
        chrome.storage.local.set({ occMaybeKept: kept });
      }
    } catch (e) { /* storage unavailable: keep the in-memory map */ }
  };

  try {
    if (globalThis.chrome && chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === 'function') {
      const load = (attempt) => {
        chrome.storage.local.get(['courseOccGuessed', 'courseOccGuessMigrated', 'courseOccs', 'occMaybeKept'])
          .then((res) => {
            guessed = (res && res.courseOccGuessed && typeof res.courseOccGuessed === 'object')
              ? Object.assign({}, res.courseOccGuessed)
              : {};
            kept = (res && res.occMaybeKept && typeof res.occMaybeKept === 'object') ? Object.assign({}, res.occMaybeKept) : {};
            if (!res || !res.courseOccGuessMigrated) {
              const stored = (res && res.courseOccs && typeof res.courseOccs === 'object') ? res.courseOccs : {};
              for (const cid of Object.keys(stored)) {
                if (String(stored[cid]).trim() === '1') guessed[cid] = '1';
              }
              try {
                chrome.storage.local.set({ courseOccGuessed: guessed, courseOccGuessMigrated: true });
              } catch (e) { /* best effort */ };
            }
            loaded = true;
            flush();
            try {
              if (typeof document !== 'undefined') document.dispatchEvent(new Event('occtrust-loaded'));
            } catch (e) { /* no DOM (service worker): nothing to re-render */ }
          })
          .catch(() => { if (attempt < 3) setTimeout(() => load(attempt + 1), 2000); });
      };
      load(1);
      if (chrome.storage.onChanged && typeof chrome.storage.onChanged.addListener === 'function') {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === 'local' && changes.courseOccGuessed) {
            guessed = changes.courseOccGuessed.newValue || {};
          }
          if (area === 'local' && changes.occMaybeKept) {
            kept = changes.occMaybeKept.newValue || {};
          }
        });
      }
    } else {
      loaded = true;
    }
  } catch (e) {
    loaded = true;
  }

  // The trusted OCC for a course, or null when unknown, empty, or still equal to its guess.
  function occFor(courseId) {
    if (!loaded) return null;
    const cid = String(courseId);
    const raw = (typeof courseOccs === 'object' && courseOccs) ? courseOccs[cid] : undefined;
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    if (guessed[cid] !== undefined && String(guessed[cid]).trim() === String(raw).trim()) return null;
    return OccMatcher.toOcc((String(raw).match(/\d+/) || [])[0]);
  }

  function isGuessed(courseId) {
    return guessed[String(courseId)] !== undefined;
  }

  function guessFor(courseId) {
    const g = guessed[String(courseId)];
    return g === undefined ? null : String(g);
  }

  // Applies a queued op to the in-memory map. No save(): the caller batches.
  function apply(op) {
    if (op[0] === 'mark') guessed[String(op[1])] = String(op[2]);
    else if (op[0] === 'clear') delete guessed[String(op[1])];
    else if (op[0] === 'keep') kept[String(op[1])] = true;
    else if (op[0] === 'unkeep') delete kept[String(op[1])];
  }

  // Ops that arrived before the storage read finished, applied in order once it has.
  function flush() {
    if (pending.length === 0) return;
    let guessedDirty = false;
    let keptDirty = false;
    for (const op of pending) {
      apply(op);
      if (op[0] === 'mark' || op[0] === 'clear') guessedDirty = true;
      else if (op[0] === 'keep' || op[0] === 'unkeep') keptDirty = true;
    }
    pending.length = 0;
    if (guessedDirty) saveGuessed();
    if (keptDirty) saveKept();
  }

  function markGuessed(courseId, value) {
    if (!loaded) { pending.push(['mark', courseId, value]); return; }
    guessed[String(courseId)] = String(value);
    saveGuessed();
  }

  function clearGuessed(courseId) {
    if (!loaded) { pending.push(['clear', courseId]); return; }
    delete guessed[String(courseId)];
    saveGuessed();
  }

  function isKept(itemId) {
    return kept[String(itemId)] === true;
  }

  function keep(itemId) {
    if (!loaded) { pending.push(['keep', itemId]); return; }
    kept[String(itemId)] = true;
    saveKept();
  }

  function unkeep(itemId) {
    if (!loaded) { pending.push(['unkeep', itemId]); return; }
    delete kept[String(itemId)];
    saveKept();
  }

  return { occFor, isGuessed, guessFor, markGuessed, clearGuessed, isKept, keep, unkeep };
})();
