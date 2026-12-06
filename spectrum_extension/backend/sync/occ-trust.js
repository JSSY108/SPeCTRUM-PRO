// OccTrust: which course OCCs are trusted (set by the user) versus guessed (the '1' fallback the
// sync writes, or a value that still equals its guess). Only a trusted OCC may hide another OCC's
// assignments, quizzes, label test notices and announcements; an unknown or guessed OCC hides
// nothing. The guess map lives in chrome.storage.local as courseOccGuessed, migrated once from
// stored courseOccs entries equal to '1'.
const OccTrust = (() => {
  let guessed = {};
  let loaded = false;
  const pending = []; // [op, cid, value] ops queued while the storage read is in flight

  const save = () => {
    try {
      if (globalThis.chrome && chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === 'function') {
        chrome.storage.local.set({ courseOccGuessed: guessed });
      }
    } catch (e) { /* storage unavailable: keep the in-memory map */ }
  };

  try {
    if (globalThis.chrome && chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === 'function') {
      const load = (attempt) => {
        chrome.storage.local.get(['courseOccGuessed', 'courseOccGuessMigrated', 'courseOccs'])
          .then((res) => {
            guessed = (res && res.courseOccGuessed && typeof res.courseOccGuessed === 'object')
              ? Object.assign({}, res.courseOccGuessed)
              : {};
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

  // Applies a queued op to the in-memory map. No save(): the caller batches.
  function apply(op) {
    if (op[0] === 'mark') guessed[String(op[1])] = String(op[2]);
    else delete guessed[String(op[1])];
  }

  // Ops that arrived before the storage read finished, applied in order once it has.
  function flush() {
    if (pending.length === 0) return;
    for (const op of pending) apply(op);
    pending.length = 0;
    save();
  }

  function markGuessed(courseId, value) {
    if (!loaded) { pending.push(['mark', courseId, value]); return; }
    guessed[String(courseId)] = String(value);
    save();
  }

  function clearGuessed(courseId) {
    if (!loaded) { pending.push(['clear', courseId]); return; }
    delete guessed[String(courseId)];
    save();
  }

  return { occFor, isGuessed, markGuessed, clearGuessed };
})();
