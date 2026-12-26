// TimeEditClasses: pure parser for TimeEdit's reservation list (ri.json), turning it into a student's
// weekly class slots. No DOM, no chrome.*, never throws. The reply shape is unverified against a live
// signed-in session, so every field is checked and a bad row is skipped rather than trusted.
const TimeEditClasses = (() => {
  function cell(columns, index) {
    if (!Array.isArray(columns) || index < 0) return '';
    const v = columns[index];
    return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  }

  function headerIndex(headers, name) {
    for (let i = 0; i < headers.length; i++) {
      if (typeof headers[i] === 'string' && headers[i].trim().toLowerCase() === name) return i;
    }
    return -1;
  }

  // "dd/MM/yyyy" as a real calendar date, or null.
  function parseDate(value) {
    if (typeof value !== 'string') return null;
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return { year, month, day, dayIndex: d.getDay() };
  }

  // "H:mm" or "HH:mm", or null.
  function parseTime(value) {
    if (typeof value !== 'string') return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (!m) return null;
    const hour = Number(m[1]);
    const min = Number(m[2]);
    if (hour > 23 || min > 59) return null;
    return { hour, min };
  }

  // "WIA2003/2025/S1/1, WIA2003/2025/S1/11" -> [{code, year, term, occ}]. Parts with under four pieces are skipped.
  function parseOfferings(text) {
    const out = [];
    if (!text) return out;
    for (const part of text.split(',')) {
      const pieces = part.trim().split('/');
      if (pieces.length < 4) continue;
      const code = pieces[0].trim();
      if (!code) continue;
      const occ = pieces[3].trim();
      out.push({ code, year: pieces[1].trim(), term: pieces[2].trim(), occ: /^\d+$/.test(occ) ? occ : null });
    }
    return out;
  }

  function parseReservations(text) {
    try {
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.columnheaders) || !Array.isArray(data.reservations)) return [];
      const iOffering = headerIndex(data.columnheaders, 'module offering');
      const iActivity = headerIndex(data.columnheaders, 'activity');
      const iRoom = headerIndex(data.columnheaders, 'room');
      if (iOffering < 0 || iActivity < 0) return [];
      const rows = [];
      for (const r of data.reservations) {
        try {
          if (!r || typeof r !== 'object') continue;
          if (typeof r.id !== 'string' && typeof r.id !== 'number') continue;
          const id = String(r.id).trim();
          if (!id) continue;
          const date = parseDate(r.startdate);
          const start = parseTime(r.starttime);
          const end = parseTime(r.endtime);
          if (!date || !start || !end) continue;
          if (end.hour * 60 + end.min <= start.hour * 60 + start.min) continue;
          rows.push({
            id,
            year: date.year,
            month: date.month,
            day: date.day,
            dayIndex: date.dayIndex,
            startHour: start.hour,
            startMin: start.min,
            endHour: end.hour,
            endMin: end.min,
            offerings: parseOfferings(cell(r.columns, iOffering)),
            activity: cell(r.columns, iActivity),
            room: cell(r.columns, iRoom),
          });
        } catch (e) {
          // skip this row
        }
      }
      return rows;
    } catch (e) {
      return [];
    }
  }

  // True only when the reply has the shape parseReservations needs (an empty reservations list is fine).
  function replyShapeOk(text) {
    try {
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.columnheaders) || !Array.isArray(data.reservations)) return false;
      return headerIndex(data.columnheaders, 'module offering') >= 0 && headerIndex(data.columnheaders, 'activity') >= 0;
    } catch (e) {
      return false;
    }
  }

  // How many reservation rows the reply carries before parsing (0 when it is not JSON or has no list).
  function rawReservationCount(text) {
    try {
      const data = JSON.parse(text);
      return data && Array.isArray(data.reservations) ? data.reservations.length : 0;
    } catch (e) {
      return 0;
    }
  }

  function typeLabelFor(activity) {
    const a = String(activity || '').toLowerCase();
    if (/\blab(?![a-z])|\blabs\b|laboratory|makmal|prac|amali/.test(a)) return 'LAB';
    if (/tut/.test(a)) return 'TUT';
    if (/seminar/.test(a)) return 'SEM';
    if (/workshop|bengkel/.test(a)) return 'WRK';
    return 'LEC';
  }

  const dateKey = (r) => r.year * 10000 + r.month * 100 + r.day;
  const byDateThenId = (a, b) => dateKey(a) - dateKey(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  function mostCommonRoom(sortedRows) {
    const counts = new Map();
    for (const r of sortedRows) {
      if (!r.room) continue;
      counts.set(r.room, (counts.get(r.room) || 0) + 1);
    }
    let best = '';
    let bestCount = 0;
    for (const [room, n] of counts) {
      if (n > bestCount) {
        best = room;
        bestCount = n;
      }
    }
    return best;
  }

  // todayKey (optional, yyyymmdd number) lets the rule follow the calendar: the term and the weekly slots
  // that are still running win over ones that have already ended.
  function weeklyClasses(rows, courseCode, occNumber, todayKey) {
    const hasToday = typeof todayKey === 'number' && Number.isInteger(todayKey) && todayKey >= 10000101 && todayKey <= 99991231;
    const list = Array.isArray(rows) ? rows : [];
    const code = String(courseCode || '').trim().toLowerCase();
    const occMatch = /\d+/.exec(String(occNumber === null || occNumber === undefined ? '' : occNumber));
    const occNum = occMatch ? parseInt(occMatch[0], 10) : NaN;
    const offeringMatches = (o) =>
      o.occ !== null && o.occ !== undefined && parseInt(o.occ, 10) === occNum && String(o.code).trim().toLowerCase() === code;
    const termKey = (o) => String(o.year || '').trim().toLowerCase() + '/' + String(o.term || '').trim().toLowerCase();
    const allMatched = list.filter((r) => r && Array.isArray(r.offerings) && r.offerings.some(offeringMatches));

    // A wide fetch range can mix two terms (same OCC numbers). Keep only one term: the term of the earliest
    // row dated today or later when todayKey is given, otherwise the term of the latest matched row.
    let matched = allMatched;
    if (allMatched.length > 0) {
      const sorted = allMatched.slice().sort(byDateThenId);
      const upcoming = hasToday ? sorted.find((r) => dateKey(r) >= todayKey) : undefined;
      const latest = upcoming || sorted[sorted.length - 1];
      const latestOffering = latest.offerings.find(offeringMatches);
      const latestKey = termKey(latestOffering);
      if (latestKey !== '/') {
        matched = allMatched.filter((r) => r.offerings.some((o) => offeringMatches(o) && termKey(o) === latestKey));
      }
    }

    const groupMap = new Map();
    for (const r of matched) {
      const key = [r.dayIndex, r.startHour, r.startMin, r.endHour, r.endMin, String(r.activity).toLowerCase()].join('|');
      if (!groupMap.has(key)) groupMap.set(key, []);
      groupMap.get(key).push(r);
    }
    const groups = [...groupMap.values()].map((g) => g.slice().sort(byDateThenId));
    let repeating = groups.filter((g) => g.length >= 2);
    const someRepeat = repeating.length > 0;
    // A weekly slot whose last row is already past (moved or ended) is dropped, as long as another weekly
    // slot is still running. In break or exam weeks nothing weekly is upcoming, so the past ones stay.
    if (hasToday && repeating.some((g) => dateKey(g[g.length - 1]) >= todayKey)) {
      repeating = repeating.filter((g) => dateKey(g[g.length - 1]) >= todayKey);
    }
    const candidates = someRepeat ? repeating : groups;
    let oneOffs = someRepeat ? groups.length - repeating.length : 0;

    // Same day + start + type: keep the largest group (tie: the one that starts earlier in the term).
    const slotMap = new Map();
    for (const g of candidates) {
      const first = g[0];
      const key = [first.dayIndex, first.startHour, first.startMin, typeLabelFor(first.activity)].join('|');
      const current = slotMap.get(key);
      if (!current) {
        slotMap.set(key, g);
      } else if (g.length > current.length || (g.length === current.length && byDateThenId(g[0], current[0]) < 0)) {
        slotMap.set(key, g);
        oneOffs++;
      } else {
        oneOffs++;
      }
    }

    const classes = [...slotMap.values()].map((g) => ({
      dayIndex: g[0].dayIndex,
      startHour: g[0].startHour,
      startMin: g[0].startMin,
      endHour: g[0].endHour,
      endMin: g[0].endMin,
      activity: g[0].activity,
      typeLabel: typeLabelFor(g[0].activity),
      room: mostCommonRoom(g),
    }));
    classes.sort(
      (a, b) => a.dayIndex - b.dayIndex || a.startHour - b.startHour || a.startMin - b.startMin || a.endHour - b.endHour || a.endMin - b.endMin
    );
    return { classes, oneOffs, matchedRows: matched.length, totalRows: list.length };
  }

  return { parseReservations, weeklyClasses, typeLabelFor, replyShapeOk, rawReservationCount };
})();
