
// Universal Date Helper (Accessible in both UI and fetchers)
function formatDateKey(d) {
  if (!d) return '';
  const date = (d instanceof Date) ? d : new Date(d);
  if (isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Universal OCC Group Helper (Accessible in both UI and fetchers)
function extractOccs(text) {
  if (!text) return [];
  const set = new Set();
  const str = String(text);

  // 1. Range like OCC 1-5 or OCC 1–5 or Group 1-4
  const rangeRe = /\b(?:occ|group|grp|kumpulan|kump|section|seksyen)[:\s]*0*([1-9]\d*)\s*[-–to]+\s*0*([1-9]\d*)\b/gi;
  let rm;
  while ((rm = rangeRe.exec(str)) !== null) {
    const start = parseInt(rm[1], 10);
    const end = parseInt(rm[2], 10);
    if (start <= end && (end - start) < 30) {
      for (let i = start; i <= end; i++) {
        set.add(i);
      }
    }
  }

  // 2. Individual OCC or Group numbers
  const singleRe = /\b(?:occ|group|grp|kumpulan|kump|section|seksyen)[:\s]*0*([1-9]\d*)\b/gi;
  let sm;
  while ((sm = singleRe.exec(str)) !== null) {
    set.add(parseInt(sm[1], 10));
  }

  return Array.from(set);
}

function formatOccTag(rawOcc) {
  if (!rawOcc) return '';
  const str = String(rawOcc).trim();
  const numMatch = str.match(/\d+/);
  if (numMatch) {
    return `OCC ${parseInt(numMatch[0], 10)}`;
  }
  const clean = str.replace(/^occ\s*[-–—:]?\s*/i, '').trim();
  return clean ? `OCC ${clean}` : str.toUpperCase();
}

function cleanOccNumber(rawOcc) {
  if (!rawOcc) return '';
  const str = String(rawOcc).trim();
  const numMatch = str.match(/\d+/);
  if (numMatch) {
    return String(parseInt(numMatch[0], 10));
  }
  return str.replace(/^occ\s*[-–—:]?\s*/i, '').trim();
}

// Universal Helper to clean Moodle 4 section titles from screen reader text and boilerplate buttons
function cleanSectionTitle(text) {
  if (!text || typeof text !== 'string') return 'General';

  // 1. Split into lines and filter out Moodle accessibility & action button lines
  const lines = text.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
  const cleanLines = lines.filter(l => {
    const low = l.toLowerCase();
    if (low.startsWith('select section') || low.startsWith('pilih seksyen')) return false;
    if (low === 'collapse' || low === 'expand' || low === 'toggle section' || 
        low === 'collapse all' || low === 'expand all' || low === 'toggle' ||
        low === 'runtuhkan' || low === 'kembangkan' || low === 'buka' || low === 'tutup') return false;
    return true;
  });

  let result = cleanLines.join(' ').trim();
  if (!result && lines.length > 0) {
    // If all lines were filtered, strip boilerplate keywords from the first line
    result = lines[0]
      .replace(/^\s*(select\s+section|pilih\s+seksyen)\s+/i, '')
      .replace(/\b(collapse|expand|toggle\s+section|collapse\s+all|expand\s+all|runtuhkan|kembangkan|buka|tutup)\b/gi, '')
      .trim();
  }

  // 2. Regex cleanup for inline boilerplate keywords and extra whitespace
  result = (result || '')
    .replace(/\b(select\s+section|pilih\s+seksyen)\b/gi, '')
    .replace(/\b(collapse\s+all|expand\s+all|collapse|expand|toggle\s+section|toggle|runtuhkan|kembangkan)\b/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // 3. Deduplicate if identical repeated halves (e.g. "General General" from nested label+text)
  const halfMatch = result.match(/^(.+?)\s+\1$/i);
  if (halfMatch) {
    result = halfMatch[1];
  } else {
    const words = result.split(' ');
    if (words.length >= 2 && words.length % 2 === 0) {
      const half = words.length / 2;
      const firstHalf = words.slice(0, half).join(' ');
      const secondHalf = words.slice(half).join(' ');
      if (firstHalf.toLowerCase() === secondHalf.toLowerCase()) {
        result = firstHalf;
      }
    }
  }

  // If text became empty or boilerplate, normalize
  if (!result || /^general$/i.test(result) || /^am$/i.test(result) || /^overview$/i.test(result)) {
    return 'General';
  }
  return result;
}

// Universal Helper to generate a strictly unique, collision-proof ID for each course material item
function generateUniqueFileId(courseId, secName, fileIndex, url, title) {
  const cId = String(courseId || 'c').replace(/[^a-z0-9_-]/gi, '');
  const idMatch = (url || '').match(/[?&]id=(\d+)/);
  const moodleId = idMatch ? idMatch[1] : '';

  const secSlug = (secName || 'sec')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24) || 'sec';

  const titleSlug = (title || 'file')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24) || 'file';

  if (moodleId) {
    return `f_${cId}_m${moodleId}_${secSlug}_${fileIndex}`;
  }
  return `f_${cId}_${secSlug}_${fileIndex}_${titleSlug}`;
}

// Universal Fetch with Timeout and Master Cancellation Signal
async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const timeoutController = new AbortController();
  const timer = setTimeout(() => {
    timeoutController.abort(new Error(`SPeCTRUM request timed out after ${timeoutMs}ms: ${url}`));
  }, timeoutMs);

  const callerSignal = options.signal;
  const masterSignal = currentSyncAbortController ? currentSyncAbortController.signal : null;

  const onMasterAbort = () => {
    timeoutController.abort(masterSignal?.reason || 'Sync cancelled');
  };
  const onCallerAbort = () => {
    timeoutController.abort(callerSignal?.reason || 'Request cancelled');
  };

  if (masterSignal) {
    if (masterSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Sync aborted', 'AbortError');
    }
    masterSignal.addEventListener('abort', onMasterAbort, { once: true });
  }

  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timer);
      if (masterSignal) masterSignal.removeEventListener('abort', onMasterAbort);
      throw new DOMException('Request aborted', 'AbortError');
    }
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    const fetchOptions = {
      ...options,
      credentials: options.credentials || 'include',
      signal: timeoutController.signal
    };
    return await fetch(url, fetchOptions);
  } finally {
    clearTimeout(timer);
    if (masterSignal) masterSignal.removeEventListener('abort', onMasterAbort);
    if (callerSignal) callerSignal.removeEventListener('abort', onCallerAbort);
  }
}

window.fetchWithTimeout = fetchWithTimeout;
