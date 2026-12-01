
// Parses structured test, mid-sem, quiz, or exam metadata (date, time, venue, platform, topic, format, duration)
function parseStructuredTestDetails(rawText = '', title = '') {
  if (!rawText && !title) return null;
  let full = `${title || ''}\n${rawText || ''}`
    .replace(/Skip to main content/gi, '')
    .replace(/Select activity\s*/gi, '')
    .replace(/Bulk action\s*/gi, '')
    .trim();
  if (!full) return null;

  const lines = full.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const result = {
    title: (title || '').replace(/^(?:Select activity|Bulk edit|Activity)\s+/i, '').trim(),
    date: '',
    time: '',
    duration: '',
    venue: '',
    platform: '',
    format: '',
    topic: '',
    weightage: ''
  };

  // 1. Weightage
  const wMatch = full.match(/\((\d{1,2}%)\)/) || full.match(/(?:weightage|pemberat|percentage|peratus)[:\s]+(\d{1,2}%)/i) || full.match(/\b(\d{1,2}%)\b/);
  if (wMatch) result.weightage = wMatch[1];

  // 2. Line-by-line structured scan
  for (const line of lines) {
    if (!result.date) {
      const m = line.match(/^(?:date|tarikh|date of exam|date of test)[:\s]+([^\n\r]+)/i);
      if (m) result.date = m[1].replace(/[:\-_]+$/, '').trim();
    }
    if (!result.time) {
      const m = line.match(/^(?:time open|time|masa buka|masa|waktu)[:\s]+([^\n\r]+)/i);
      if (m) result.time = m[1].replace(/[:\-_]+$/, '').trim();
    }
    if (!result.duration) {
      const m = line.match(/^(?:duration|tempoh|time limit|masa menjawab)[:\s]+([^\n\r]+)/i);
      if (m) result.duration = m[1].replace(/[:\-_]+$/, '').trim();
    }
    if (!result.venue) {
      const m = line.match(/^(?:venue|location|tempat|lokasi|bilik|dewan)[:\s]+([^\n\r]+)/i);
      if (m) result.venue = m[1].replace(/[:\-_]+$/, '').trim();
    }
    if (!result.platform) {
      const m = line.match(/^(?:platform|saluran|portal)[:\s]+([^\n\r]+)/i);
      if (m) result.platform = m[1].replace(/[:\-_]+$/, '').trim();
    }
    if (!result.format) {
      const m = line.match(/^(?:format|type|bentuk soalan|jenis soalan)[:\s]+([^\n\r]+)/i);
      if (m) result.format = m[1].replace(/[:\-_]+$/, '').trim();
    }
    if (!result.topic) {
      const m = line.match(/^(?:topic|scope|syllabus|topik|skop|sukatan|coverage|bab)[:\s]+([^\n\r]+)/i);
      if (m) result.topic = m[1].replace(/[:\-_]+$/, '').trim();
    }
  }

  // 3. Fallbacks from sentence patterns
  if (!result.date) {
    const m = full.match(/(?:held on|held|taking place on|takes place on|exam on|test on)\s+([A-Za-z]+,?\s*\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+,?\s*20\d{2})/i) ||
              full.match(/(?:held on|held|taking place on|takes place on|exam on|test on)\s+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i) ||
              full.match(/\bopen on\s+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i) ||
              full.match(/\b(open\s+on\s+[A-Za-z]+,?\s*\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+,?\s*20\d{2})/i);
    if (m) result.date = (m[1] || '').replace(/^open\s+on\s+/i, '').trim();
  }

  if (!result.time) {
    const m = full.match(/(?:from|dari)\s+([0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm)?\s*(?:until|to|hingga|[-–—])\s*[0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm)?)/i) ||
              full.match(/\b([0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm)\s*[-–—to]\s*[0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm))\b/i);
    if (m) result.time = m[1].trim();
  }

  if (!result.duration) {
    const m = full.match(/\b(\d+\s*(?:minutes?|mins?|hours?|jam|minit))\b/i);
    if (m) result.duration = m[1].trim();
  }

  if (!result.venue && !result.platform) {
    const m = full.match(/\b(Spectrum\s*Exam|SPeCTRUM|DK\s*\d+|Dewan\s+[^\n\r,]+|Lab\s*\d+|Makmal\s+[^\n\r,]+|Auditorium\s*[^\n\r,]*|Online)\b/i);
    if (m) result.venue = m[1].trim();
  }

  if (!result.format) {
    const m = full.match(/\b(\d+\s*(?:MCQs?|Multiple Choice Questions?|Soalan Objektif))\b/i) ||
              full.match(/\b(Multiple Choice|MCQs?|Objective|Short Answer|Essay|Struktur|Esei)\b/i);
    if (m) result.format = m[1].trim();
  }

  if (!result.topic) {
    const m = full.match(/\b(?:covers?|covering)\s+((?:Week|Minggu|Chapter|Bab)\s*[\d\s\-–—to,]+)/i);
    if (m) result.topic = m[1].trim();
  }

  const hasDetails = Boolean(result.date || result.time || result.duration || result.venue || result.platform || result.format || result.topic);
  return hasDetails ? result : null;
}

// Clean date and time text: strip ordinal suffixes (26th -> 26), normalize dashes and a.m./p.m.
function cleanDateText(str) {
  if (!str) return '';
  return String(str)
    .replace(/(\b\d{1,2})(?:st|nd|rd|th)\b/gi, '$1')
    .replace(/[\u2013\u2014~]/g, '-')
    .replace(/a\.m\./gi, 'AM')
    .replace(/p\.m\./gi, 'PM')
    .trim();
}

// Determines if an assignment, quiz, or announcement is from a past semester
function isPastSemesterStale(dueDate, title = '', now = new Date(), courseName = '') {
  // 1. If dueDate is known and valid:
  if (dueDate && !isNaN(dueDate.getTime())) {
    const diffDays = (now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24);
    // If deadline passed more than 90 days ago (~3 months / prior semester), it's stale
    if (diffDays > 90) return true;
    // If due in a past year (e.g. 2025 or earlier when current year is 2026)
    if (dueDate.getFullYear() < now.getFullYear()) return true;
  }

  // 2. Explicit past academic session in title vs current course session
  // e.g. "MID SEM TEST SEM 1, 2025/2026"
  const titleSessMatch = (title || '').match(/\b20(\d{2})\/20(\d{2})\b/);
  if (titleSessMatch) {
    const itemEndYear = 2000 + parseInt(titleSessMatch[2], 10);
    const courseSessMatch = (courseName || '').match(/\b20(\d{2})\/20(\d{2})\b/);
    if (courseSessMatch) {
      const courseEndYear = 2000 + parseInt(courseSessMatch[2], 10);
      if (itemEndYear < courseEndYear) return true;
    } else {
      if (itemEndYear <= now.getFullYear()) return true;
    }
  }

  // 3. Explicit old year pattern in title (e.g. "2025" or earlier when now is 2026)
  const oldYearMatch = (title || '').match(/\b(20[12][0-9])\b/);
  if (oldYearMatch) {
    const y = parseInt(oldYearMatch[1], 10);
    if (y < now.getFullYear()) return true;
  }

  // 4. Stale weekly quizzes with no deadline from early weeks (e.g. Week 1 to 4) when semester is in Week 7+
  if (!dueDate || isNaN(dueDate.getTime())) {
    const weekMatch = (title || '').match(/\bweek\s*0?([1-4])\b/i);
    if (weekMatch && (now.getMonth() >= 10 || now.getMonth() <= 1)) {
      return true;
    }
  }

  return false;
}

// Edge case helper: if a deadline is set to exactly 00:00 (midnight), in student practice it belongs to 23:59 of the day before
function normalizeMidnightDeadline(d) {
  if (!d || isNaN(d.getTime())) return d;
  if (d.getHours() === 0 && d.getMinutes() === 0) {
    return new Date(d.getTime() - 60 * 1000); // 23:59:00 of day before
  }
  return d;
}

// Intelligent Moodle Date Parser with Multi-Language (EN/BM) & Academic Year Inference
function parseMoodleDate(str, courseName = '', now = new Date()) {
  if (!str) return null;
  let clean = String(str).replace(/[\u00a0\s]+/g, ' ').trim();
  clean = clean.replace(/^(Due|Opened|Due date|Tarikh akhir|Tarikh tutup|Tarikh tamat|Tarikh serahan|Tarikh hantar|Closing date|Session|Tarikh|Closes|Closed|Buka|Tutup|Deadline|Ends|Cut-off date):\s*/i, '').trim();
  if (!clean || clean === '-' || /none|no due|no deadline|tiada/i.test(clean)) return null;

  // Normalize en/em-dashes, tildes, and dots in a.m./p.m.
  clean = clean.replace(/[\u2013\u2014~]/g, '-');
  clean = clean.replace(/a\.m\./gi, 'AM').replace(/p\.m\./gi, 'PM');

  // Strip English ordinal suffixes (e.g. 26th -> 26, 1st -> 1, 2nd -> 2, 3rd -> 3)
  clean = clean.replace(/(\b\d{1,2})(?:st|nd|rd|th)\b/gi, '$1');

  // If string contains embedded close/due marker (e.g. 'Opens: ... Closes: ...')
  const closeSubMatch = clean.match(/(?:Due|Tarikh akhir|Tarikh tutup|Tarikh tamat|Tarikh hantar|Closes|Closed|Tutup|Deadline):\s*([^\n\r]+)/i);
  if (closeSubMatch) {
    clean = closeSubMatch[1].trim();
  }

  // If string contains a date range e.g. "12 October - 18 October" or "12 - 18 October", extract the ending deadline
  // Guard against time ranges like "8.00 AM - 10.00 AM", "8.00 pagi - 10.00 pagi", or "08:00 - 10:00"
  const rangeMatch = clean.match(/\s+[-–]\s+([0-9]{1,2}[^\n\r]*)$/);
  if (rangeMatch) {
    const candidate = rangeMatch[1].trim();
    const isTime = /\b(?:am|pm|pagi|petang|malam)\b/i.test(candidate) || /^\d{1,2}[:.]\d{2}/.test(candidate);
    const hasMonth = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Januari|Februari|Mac|Mei|Jun|Julai|Ogos|Oktober|Disember)\b/i.test(candidate);
    const hasFullDate = /\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/.test(candidate);
    if (!isTime && (hasMonth || hasFullDate)) {
      clean = candidate;
    }
  }

  // Handle relative days (Today / Tomorrow / Yesterday / Hari ini / Esok / Semalam)
  if (/\b(today|hari ini)\b/i.test(clean)) {
    const timeMatch = clean.match(/(\d{1,2})[:\.](\d{2})(?:\s*(AM|PM))?/i);
    let hours = 23, mins = 59;
    if (timeMatch) {
      hours = parseInt(timeMatch[1], 10);
      mins = parseInt(timeMatch[2], 10);
      if (timeMatch[3]) {
        const isPM = timeMatch[3].toUpperCase() === 'PM';
        if (isPM && hours < 12) hours += 12;
        if (!isPM && hours === 12) hours = 0;
      }
    }
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, mins, 0);
    return normalizeMidnightDeadline(d);
  }
  if (/\b(tomorrow|esok)\b/i.test(clean)) {
    const timeMatch = clean.match(/(\d{1,2})[:\.](\d{2})(?:\s*(AM|PM))?/i);
    let hours = 23, mins = 59;
    if (timeMatch) {
      hours = parseInt(timeMatch[1], 10);
      mins = parseInt(timeMatch[2], 10);
      if (timeMatch[3]) {
        const isPM = timeMatch[3].toUpperCase() === 'PM';
        if (isPM && hours < 12) hours += 12;
        if (!isPM && hours === 12) hours = 0;
      }
    }
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hours, mins, 0);
    return normalizeMidnightDeadline(d);
  }

  // Handle relative day count: e.g. "Due in 4 days", "4 days remaining", "Due in 4d", "baki 4 hari", "dalam 4 hari"
  const relDayMatch = clean.match(/(?:due in|in|baki|dalam)?\s*(\d+)\s*(?:days?|hari|d)\b/i);
  if (relDayMatch) {
    const days = parseInt(relDayMatch[1], 10);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59, 0);
  }

  // Handle relative hour count: e.g. "Due in 4 hours", "4 hours remaining", "Due in 4h"
  const relHrMatch = clean.match(/(?:due in|in|baki|dalam)?\s*(\d+)\s*(?:hours?|jam|h)\b/i);
  if (relHrMatch) {
    const hrs = parseInt(relHrMatch[1], 10);
    return new Date(now.getTime() + hrs * 3600 * 1000);
  }

  // Handle "lusa" (day after tomorrow)
  if (/\b(lusa)\b/i.test(clean)) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 23, 59, 0);
  }

  // 0. Separate year immediately attached to time (e.g. "202612PM" -> "2026 12PM" or "202611AM" -> "2026 11AM")
  clean = clean.replace(/(\b20\d{2})(\d{1,2}(?::\d{2})?\s*(?:AM|PM))/gi, '$1 $2');
  clean = clean.replace(/(\b20\d{2})(\d{1,2})/g, '$1 $2');

  // 1. Strip weekday names in English and Malay (full and 3-letter abbreviations)
  clean = clean.replace(/\((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Isnin|Selasa|Rabu|Khamis|Jumaat|Sabtu|Ahad|Isn|Sel|Rab|Kha|Jum|Sab|Ahd)\)/gi, ' ');
  clean = clean.replace(/\b(Isnin|Selasa|Rabu|Khamis|Jumaat|Sabtu|Ahad)\b/gi, ' ');
  clean = clean.replace(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/gi, ' ');
  clean = clean.replace(/\b(Isn|Sel|Rab|Kha|Jum|Sab|Ahd)\b/gi, ' ');
  clean = clean.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/gi, ' ');

  // 2. Translate Malay month names to English
  const malayMonths = {
    'januari': 'January', 'februari': 'February', 'mac': 'March',
    'april': 'April', 'mei': 'May', 'jun': 'June',
    'julai': 'July', 'ogos': 'August', 'september': 'September',
    'oktober': 'October', 'okt': 'Oct', 'november': 'November',
    'disember': 'December', 'dis': 'Dec'
  };
  for (const [m, eng] of Object.entries(malayMonths)) {
    clean = clean.replace(new RegExp('\\b' + m + '\\b', 'gi'), eng);
  }

  // Must contain either an English month name or a numeric date separator pattern
  const hasMonth = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i.test(clean);
  const hasNumericDate = /\b\d{1,2}[\/\-]\d{1,2}\b|\b\d{1,2}\.\d{1,2}\.(?:\d{2,4})?\b|\b20\d{2}[\/\-\.]\d{1,2}\b/.test(clean);
  if (!hasMonth && !hasNumericDate) {
    return null;
  }

  // 3. Convert Malay time indicators (pagi/pg -> AM, petang/ptg/malam/mlm -> PM)
  clean = clean.replace(/\b(pagi|pg)\b/gi, 'AM');
  clean = clean.replace(/\b(petang|ptg|malam|mlm)\b/gi, 'PM');
  clean = clean.replace(/\b(tengah hari|tengahari|th)\b/gi, 'PM');

  // 4. Remove time range tail e.g. ' - 10:00 AM' (without stripping hyphen in DD-MM-YYYY)
  clean = clean.replace(/\s+-\s+\d{1,2}(?:[:\.]\d{2})?(?:\s*(?:AM|PM))?/i, '');

  // 5. Normalize dot-time or colon-time before AM/PM
  clean = clean.replace(/(\d{1,2})\.(\d{2})\s*(AM|PM)/gi, '$1:$2 $3');
  clean = clean.replace(/(\d{1,2}:\d{2})\s*(AM|PM)/i, '$1 $2');
  clean = clean.replace(/(^|[^\d:])(\d{1,2})\s*(AM|PM)/gi, '$1$2:00 $3');

  clean = clean.replace(/[\(\)]/g, ' ');
  clean = clean.trim().replace(/^,\s*/, '').replace(/\s+,/g, ',').replace(/\s+/g, ' ');

  // 6. Pattern A: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY or DD/MM/YY
  const dmyMatch = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})(.*)$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    let year = parseInt(dmyMatch[3], 10);
    if (year < 100) year += 2000;
    const rest = dmyMatch[4].trim();
    let hours = 12, mins = 0;
    const timeMatch = rest.match(/(\d{1,2})[:\.](\d{2})(?:\s*(AM|PM))?/i);
    if (timeMatch) {
      hours = parseInt(timeMatch[1], 10);
      mins = parseInt(timeMatch[2], 10);
      if (timeMatch[3]) {
        const isPM = timeMatch[3].toUpperCase() === 'PM';
        if (isPM && hours < 12) hours += 12;
        if (!isPM && hours === 12) hours = 0;
      }
    }
    const d = new Date(year, month - 1, day, hours, mins, 0);
    if (!isNaN(d.getTime()) && d.getFullYear() >= 2020) return normalizeMidnightDeadline(d);
  }

  // Deduce correct academic year upfront
  let targetYear = now.getFullYear();
  const sessMatch = courseName ? courseName.match(/20(\d{2})\/20(\d{2})/) : null;
  const monthMatch = clean.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i);

  if (sessMatch) {
    const startYr = 2000 + parseInt(sessMatch[1], 10);
    const endYr = 2000 + parseInt(sessMatch[2], 10);
    if (monthMatch) {
      const m = monthMatch[1].toLowerCase().slice(0, 3);
      const isFirstHalf = ['sep', 'oct', 'nov', 'dec'].includes(m);
      targetYear = isFirstHalf ? startYr : endYr;
    } else {
      // Default to start year for first semester (Sep-Dec), end year for second semester (Jan-Jun)
      const curM = now.getMonth();
      targetYear = (curM >= 8 && curM <= 11) ? startYr : endYr;
    }
  } else if (monthMatch) {
    const mStr = monthMatch[1].toLowerCase().slice(0, 3);
    const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const targetMonthIdx = monthNames.indexOf(mStr);
    const currentMonthIdx = now.getMonth();
    if (targetMonthIdx - currentMonthIdx > 6) {
      targetYear = now.getFullYear() - 1;
    } else {
      targetYear = now.getFullYear();
    }
  }

  // Pattern A2: DD/MM or DD.MM without year (e.g. 23.10, 23/10)
  const dmNoYearMatch = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})(?:\s+(.*))?$/);
  if (dmNoYearMatch) {
    const day = parseInt(dmNoYearMatch[1], 10);
    const month = parseInt(dmNoYearMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      let hours = 12, mins = 0;
      const rest = (dmNoYearMatch[3] || '').trim();
      const timeMatch = rest.match(/(\d{1,2})[:\.](\d{2})(?:\s*(AM|PM))?/i);
      if (timeMatch) {
        hours = parseInt(timeMatch[1], 10);
        mins = parseInt(timeMatch[2], 10);
        if (timeMatch[3]) {
          const isPM = timeMatch[3].toUpperCase() === 'PM';
          if (isPM && hours < 12) hours += 12;
          if (!isPM && hours === 12) hours = 0;
        }
      }
      let chosenYear = targetYear;
      if (sessMatch) {
        const startYr = 2000 + parseInt(sessMatch[1], 10);
        const endYr = 2000 + parseInt(sessMatch[2], 10);
        chosenYear = (month >= 8 && month <= 12) ? startYr : endYr;
      }
      const d = new Date(chosenYear, month - 1, day, hours, mins, 0);
      if (!isNaN(d.getTime())) return normalizeMidnightDeadline(d);
    }
  }

  // 7. Pattern B: Explicit 4-digit year already present (e.g. 23 Oct 2026, 9 January 2026)
  const explicitYearMatch = clean.match(/\b(20\d{2})\b/);
  if (explicitYearMatch) {
    const p = Date.parse(clean);
    if (!isNaN(p)) {
      const d = new Date(p);
      if (d.getFullYear() >= 2020) return normalizeMidnightDeadline(d);
    }
  }

  // 8. Pattern C: Missing year - deduce correct academic year (requires month match)
  if (!monthMatch) return null;
  const mIdx = clean.indexOf(monthMatch[0]) + monthMatch[0].length;
  const withYear = clean.slice(0, mIdx) + ' ' + targetYear + clean.slice(mIdx);

  const p = Date.parse(withYear);
  if (!isNaN(p)) {
    const parsedDate = new Date(p);
    if (parsedDate.getFullYear() >= 2020) {
      return normalizeMidnightDeadline(parsedDate);
    }
  }

  return null;
}

// Intelligent Assessment/Exam notice extractor from unstructured text / labels / notices
function extractExamDetails(title = '', content = '', now = new Date()) {
  const fullText = `${title || ''}\n${content || ''}`;

  // 1. Assessment keyword check: test, mid-sem, exam, quiz, assessment, etc.
  const isAssessment = /test\s*\d|mid[\s-]?sem|examination|peperiksaan|ujian\s*\d|quiz|kuiz|assessment|pentaksiran|final\s*exam/i.test(fullText);
  if (!isAssessment) return null;

  let extractedDateStr = '';
  let extractedTimeStr = '';

  const lines = fullText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // Line-by-line scan for structured key-value pairs (e.g. Date: 26th November 2026)
  for (const line of lines) {
    if (!extractedDateStr) {
      const mDateLine = line.match(/^(?:Date|Tarikh|Date of Exam|Date of Test)[:\s]+([^\n\r]+)/i);
      if (mDateLine) {
        extractedDateStr = mDateLine[1].trim();
      }
    }
    if (!extractedTimeStr) {
      const mTimeLine = line.match(/^(?:Time Open|Time|Masa|Masa Buka|Window|Duration)[:\s]+([^\n\r]+)/i);
      if (mTimeLine) {
        extractedTimeStr = mTimeLine[1].trim();
      }
    }
  }

  // Sentence-level regex fallback (e.g. "held on Thursday, 19 Nov, 2026" or "open on 26/11/2026")
  if (!extractedDateStr) {
    const mSentence = fullText.match(/(?:held on|held|taking place on|takes place on|on|pada)\s+([A-Za-z]+,?\s*\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+,?\s*20\d{2})/i) ||
                      fullText.match(/(?:held on|held|taking place on|takes place on|on|pada)\s+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i) ||
                      fullText.match(/\bopen on\s+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i);
    if (mSentence) {
      extractedDateStr = mSentence[1].trim();
    }
  }

  // Title-embedded date fallback (e.g. "Quiz Link (04.11.2026)" or "Test (15 Oct 2026)")
  if (!extractedDateStr) {
    const mTitleDate = (title || '').match(/(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/) ||
                       (title || '').match(/(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+(?:,?\s*20\d{2})?)/i);
    if (mTitleDate) {
      extractedDateStr = mTitleDate[1].trim();
    }
  }

  if (!extractedDateStr) return null;

  // Time extraction from sentence if line didn't catch it
  if (!extractedTimeStr) {
    const mTime = fullText.match(/(?:from|dari)\s+([0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm|a\.m\.|p\.m\.)?\s*(?:until|to|hingga|[-–—])\s*[0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm|a\.m\.|p\.m\.)?)/i) ||
                  fullText.match(/\b([0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm|a\.m\.|p\.m\.)?\s*[-–—to]\s*[0-9]{1,2}[:.][0-9]{2}\s*(?:am|pm|a\.m\.|p\.m\.)?)\b/i);
    if (mTime) {
      extractedTimeStr = mTime[1].trim();
    }
  }

  const cleanDate = cleanDateText(extractedDateStr);
  const cleanTime = cleanDateText(extractedTimeStr);

  const parsedDate = parseMoodleDate(`${cleanDate} ${cleanTime}`.trim(), '', now) || parseMoodleDate(cleanDate, '', now);
  if (!parsedDate || isNaN(parsedDate.getTime())) return null;

  const stale = isPastSemesterStale(parsedDate, title, now);

  return {
    stale,
    parsedDate,
    extractedDateStr: cleanDate,
    extractedTimeStr: cleanTime || ''
  };
}

function calculateAssignmentTiming(dueDateStr, statusText, now = new Date(), courseName = '') {
  const isSubmitted = /submitted|graded|hantar|done|complete/i.test(statusText);
  let dueDate = parseMoodleDate(dueDateStr, courseName, now);
  if (!dueDate && dueDateStr) {
    const dMatch = dueDateStr.match(/(?:due in|in|baki|dalam)?\s*(\d+)\s*(?:d|days?|hari)\b/i);
    const hMatch = dueDateStr.match(/(?:due in|in|baki|dalam)?\s*(\d+)\s*(?:h|hours?|jam)\b/i);
    if (dMatch) {
      const days = parseInt(dMatch[1], 10);
      dueDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59, 0);
    } else if (hMatch) {
      const hrs = parseInt(hMatch[1], 10);
      dueDate = new Date(now.getTime() + hrs * 3600 * 1000);
    }
  }
  let isOverdue = false;
  let isDueSoon = false;
  let timeRemaining = '';

  if (dueDate) {
    const diffMs = dueDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.ceil(diffMs / (1000 * 60 * 60));

    if (!isSubmitted) {
      if (diffMs < 0) {
        isOverdue = true;
        const absDays = Math.abs(diffDays);
        if (absDays === 0) {
          timeRemaining = 'Overdue today';
        } else if (absDays === 1) {
          timeRemaining = 'Overdue by 1d';
        } else {
          timeRemaining = `Overdue by ${absDays}d`;
        }
      } else if (diffHours <= 72) {
        isDueSoon = true;
        if (diffHours <= 24) {
          timeRemaining = `Due in ${Math.max(1, diffHours)}h`;
        } else {
          timeRemaining = `Due in ${diffDays}d`;
        }
      } else {
        timeRemaining = `Due in ${diffDays}d`;
      }
    }
  }

  let badgeClass = 'badge-due-ok';
  let badgeLabel = 'Upcoming';

  if (isSubmitted) {
    badgeClass = 'badge-submitted';
    badgeLabel = '✔ Submitted';
  } else if (isOverdue) {
    badgeClass = 'badge-due-urgent';
    badgeLabel = '⚠️ Overdue';
  } else if (isDueSoon) {
    badgeClass = 'badge-due-warning';
    badgeLabel = '⏳ Due Soon';
  }

  return { dueDate, isSubmitted, isOverdue, isDueSoon, timeRemaining, badgeClass, badgeLabel };
}

// Extract ONLY time (e.g. "2PM - 4PM", "14:00 - 16:00", "2:00PM - 4:00PM") and remove redundant Day, Date, Month, Year
function extractOnlyTime(s) {
  if (!s) return '';
  const str = String(s).trim();

  // 1. Time range with AM/PM (e.g. "2PM - 4PM", "2:00PM - 4:00PM", "8.00AM - 10.00AM") or Malay indicators
  const rangeMatch = str.match(/\b(\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM|pagi|petang|ptg|malam|mlm|tgh)?\s*(?:[-–—~]|to|hingga)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM|pagi|petang|ptg|malam|mlm|tgh))\b/i);
  if (rangeMatch) return rangeMatch[1].trim();

  // 2. 24-hour time range (e.g. "14:00 - 16:00", "08:30 - 10:30")
  const range24 = str.match(/\b(\d{1,2}:\d{2}\s*(?:[-–—~]|to|hingga)\s*\d{1,2}:\d{2})\b/);
  if (range24) return range24[1].trim();

  // 3. Single time with AM/PM or Malay
  const singleMatch = str.match(/\b(\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM|pagi|petang|ptg|malam|mlm|tgh))\b/i);
  if (singleMatch) return singleMatch[1].trim();

  // 4. Single 24-hr time (e.g. "14:00")
  const single24 = str.match(/\b(\d{1,2}:\d{2})\b/);
  if (single24) return single24[1].trim();

  // 5. Fallback: strip leading day of week, day number, month, year
  const stripped = str.replace(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Isnin|Selasa|Rabu|Khamis|Jumaat|Sabtu|Ahad)[a-z]*,?\s*/i, '')
                      .replace(/^\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}\s*/i, '')
                      .replace(/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s*/, '')
                      .replace(/^[@,\-–—\s]+/, '')
                      .trim();
  return stripped || str;
}
