// OccMatcher: decides whether a Spectrum post applies to the owner's occurrence (OCC), from the
// free text lecturers write. Port of the Android app's OccMatcher.kt, plus range words, Malay
// "kumpulan", and exclusions ("all OCCs except OCC 3").
//
// Formats seen on Spectrum: "OCC 15", "OCC7, OCC8, and OCC9", "Occ 10, 11, 12",
// "OCC/Group 13", "OCC5 , 10 AND 14", "OCC 1 & 2", and Moodle group names
// "GROUP 12 2026/2027_1". Lecture/tutorial codes like "K1" or "T4" can't be mapped to an OCC in an
// item's name; in a section title, T names the tutorial's OCC (see tutorialCodes).
//
// The rule leans towards showing: a missed class change costs more than an extra post.
const OccMatcher = (() => {
  const Verdict = Object.freeze({
    MINE: 'MINE',
    COURSE_WIDE: 'COURSE_WIDE',
    UNCLEAR: 'UNCLEAR',
    OTHER: 'OTHER',
  });

  const OPENING_CHARS = 300;
  const MAX_RANGE = 30;

  // A range runs "1-5" or "1 to 5" (en dash too). A word range is also read: "1 until 5", "1 till 5",
  // "1 hingga 5", "1 sampai 5", "1\u20145" (em dash). It is not read when what follows the second number
  // makes it a time or a date ("until 11:59pm", "until 5pm", "until 10 December"); the first number
  // then stands alone.
  const ci = (w) => w.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
  const TIME_WORDS = ['noon', 'midnight', 'pagi', 'petang', 'malam'];
  const MONTHS = ['jan', 'feb', 'mar', 'mac', 'apr', 'may', 'mei', 'jun', 'jul', 'aug', 'ogo', 'sep', 'oct', 'okt', 'nov', 'dec', 'dis'];
  const NOT_TIME_OR_DATE =
    String.raw`(?!\d|\s*(?:[:.]\d|[apAP]\.?[mM]\b|${TIME_WORDS.map(ci).join('|')}|(?:${MONTHS.map(ci).join('|')})[A-Za-z]*\b))`;
  const WORD_RANGE = String.raw`\s*(?:\u2014|until|till|hingga|sampai)\s*`;
  const NUM = String.raw`\d{1,2}(?:\s*(?:-|\u2013|to)\s*\d{1,2}|${WORD_RANGE}\d{1,2}${NOT_TIME_OR_DATE})?`;
  const SEP = String.raw`\s*(?:(?:,|&|\+|/|\band\b|\bdan\b)\s*)+`;

  // "OCC", "Occurrence", optionally "/Group", then a list of numbers. A repeated keyword
  // inside the list ("OCC7, OCC8") is allowed by the optional (?:occ\s*)? before each number.
  const occList = new RegExp(
    String.raw`\b(?:occ(?:urr?ences?)?|occs)\s*(?:/\s*group)?\s*[:#.]?\s*(${NUM}(?:${SEP}(?:occ\s*)?${NUM})*)(?!\d)`,
    'gi',
  );

  // Moodle group names: "GROUP 12 2026/2027_1". "Kumpulan" is Malay for group.
  const groupName = new RegExp(String.raw`\b(?:group|kumpulan|kump\.?)\s+(\d{1,2})\s+\d{4}/\d{4}`, 'gi');

  // Lecture/tutorial section codes ("K1", "T4") that don't say which OCC they mean in a post or item name
  // (a section title is read with tutorialCodes instead).
  const sectionCode = /\b[KT]\d{1,2}\b/;

  // "T4", "T6, T10, T13", "T1-3": T followed by the same number list the OCC keyword takes.
  const tutorialCode = new RegExp(String.raw`\bT(${NUM}(?:${SEP}(?:T\s*)?${NUM})*)(?!\d)`, 'g');

  const expandRe = new RegExp(
    String.raw`(\d{1,2})(?:\s*(?:-|\u2013|to)\s*(\d{1,2})|${WORD_RANGE}(\d{1,2})${NOT_TIME_OR_DATE})?`,
    'gi',
  );

  // Exclusions: "except OCC 3", "not for OCC 4", "all OCCs except OCC 3", "semua kumpulan kecuali 5".
  const EXCL = String.raw`except|exclud(?:e|es|ed|ing)|not\s+for|kecuali`;
  const GROUP_WORDS = String.raw`occ(?:urr?ences?)?|occs|groups?|kumpulan|kump\.?`;
  const LIST = String.raw`${NUM}(?:${SEP}(?:occ\s*)?${NUM})*`;
  const exclP1 = new RegExp(
    String.raw`\b(?:${EXCL})\s*(?:for\s+)?(?:${GROUP_WORDS})\s*(?:/\s*group)?\s*[:#.]?\s*(${LIST})(?!\d)`,
    'gi',
  );
  const exclP2 = new RegExp(
    String.raw`\b(?:all|every|semua)\s+(?:${GROUP_WORDS})\s+(?:${EXCL}|but|selain(?:\s+daripada)?)\s*(?:occ\s*)?(${LIST})(?!\d)`,
    'gi',
  );

  // A marker at the very start: "OCC 1", "Occ. 1", "OCC/Group 13", "Group 1 & 2", after a bullet or two.
  const leadingRe = new RegExp(
    String.raw`^[^\p{L}]{0,3}(?:(?:occ(?:urr?ences?)?|occs)\s*(?:/\s*group)?|group|kumpulan|kump\.?)\s*[:#.]?\s*(${NUM}(?:${SEP}(?:(?:occ|group|kumpulan|kump\.?)\s*)?${NUM})*)(?!\d)`,
    'iu',
  );

  const groupNameStart = /^\s*(?:group|kumpulan|kump\.?)\s+(\d{1,2})\b/i;

  function expand(list) {
    const out = new Set();
    for (const m of String(list).matchAll(expandRe)) {
      const a = parseInt(m[1], 10);
      const end = m[2] !== undefined && m[2] !== '' ? m[2] : m[3];
      const b = end === undefined || end === '' ? null : parseInt(end, 10);
      if (b !== null && b >= a && b - a <= MAX_RANGE) {
        for (let n = a; n <= b; n++) out.add(n);
      } else {
        out.add(a);
      }
    }
    return out;
  }

  // Every OCC number the exclusion phrases in the text name.
  function excluded(text) {
    const found = new Set();
    for (const re of [exclP1, exclP2]) {
      for (const m of String(text).matchAll(re)) {
        for (const n of expand(m[1])) found.add(n);
      }
    }
    return found;
  }

  // The text with every exclusion phrase replaced by one space, so mentions() never reads it.
  function withoutExcluded(text) {
    return String(text).replace(exclP2, ' ').replace(exclP1, ' ');
  }

  // OCC numbers from a section title that uses T for the tutorial's OCC: "Dr Atif Mahmood - T4",
  // "T6, T10, T13 Section". For titles only: in an item's name, "T3/L3" means tutorial 3.
  function tutorialCodes(title) {
    const found = new Set();
    for (const m of String(title).matchAll(tutorialCode)) {
      for (const n of expand(m[1])) found.add(n);
    }
    return found;
  }

  // Every OCC number the text mentions.
  function mentions(text) {
    const t = withoutExcluded(text);
    const found = new Set();
    for (const m of t.matchAll(occList)) {
      for (const n of expand(m[1])) found.add(n);
    }
    for (const m of t.matchAll(groupName)) found.add(parseInt(m[1], 10));
    return found;
  }

  // The text with every OCC phrase mentions() reads cut out, trimmed.
  function stripMentions(text) {
    return String(text).replace(occList, ' ').replace(groupName, ' ').trim();
  }

  function stripHtml(html) {
    return String(html)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&#38;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // An OCC number from whatever the caller holds: null/undefined/'' and anything non-numeric give null.
  function toOcc(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = parseInt(String(v), 10);
    return Number.isNaN(n) ? null : n;
  }

  // Classifies a post. The subject decides when it names OCCs; otherwise the opening of the
  // body is checked, since lecturers sometimes write "Dear OCC 3 students" there instead.
  // An unknown myOcc (null, undefined, not a number) reads as -1.
  function classify(subject, body, myOccIn) {
    const known = toOcc(myOccIn);
    const myOcc = known === null ? -1 : known;
    const opening = stripHtml(body).slice(0, OPENING_CHARS);
    for (const text of [subject, opening]) {
      const occs = mentions(text);
      const ex = excluded(text);
      if (occs.size > 0) {
        return occs.has(myOcc) && !ex.has(myOcc) ? Verdict.MINE : Verdict.OTHER;
      }
      if (ex.size > 0) {
        if (ex.has(myOcc)) return Verdict.OTHER;
        if (myOcc <= 0) return Verdict.UNCLEAR;
        return Verdict.COURSE_WIDE;
      }
    }
    if (sectionCode.test(subject)) return Verdict.UNCLEAR;
    return Verdict.COURSE_WIDE;
  }

  // Parses the occurrence from a Moodle group name such as "GROUP 12 2026/2027_1".
  function occFromGroupName(name) {
    const m = groupNameStart.exec(String(name));
    return m ? parseInt(m[1], 10) : null;
  }

  // A leading marker's OCC numbers and the text that follows it, or null.
  function leadingMarker(text) {
    const m = leadingRe.exec(String(text));
    if (!m) return null;
    return { occs: expand(m[1]), rest: String(text).substring(m.index + m[0].length) };
  }

  // OCC numbers when text starts with an OCC marker ("OCC 1", "OCC1:", "Occ. 1", "OCC 1 & 2",
  // "OCC 1-3", "OCC/Group 13", "Group 1", "Group 1 & 2"), after up to 3 leading non-letter
  // characters such as bullets; empty otherwise.
  function leading(text) {
    const lead = leadingMarker(text);
    return lead ? lead.occs : new Set();
  }

  return Object.freeze({
    Verdict,
    tutorialCodes,
    mentions,
    stripMentions,
    classify,
    occFromGroupName,
    stripHtml,
    leadingMarker,
    leading,
    excluded,
    toOcc,
  });
})();
