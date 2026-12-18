// UM's hardcoded 2026/2027 bachelor academic calendar (Semester I and II, no public holidays, no Special
// Semester). Pure data and date maths, no DOM and no storage. Dates are plain local calendar days, so a
// Date is reduced to its local year/month/day before any lookup (never toISOString, which is UTC).
const UmAcademicCalendar = (() => {
  const SESSION = '2026/2027'; // the latest session in the table
  const WEEKS_IN_SEMESTER = 14;
  const DAY_MS = 86400000;

  // end is inclusive. A 'no-classes' row sits inside a teaching row and overrides it on its days.
  const PERIODS = [
    { session: '2026/2027', semester: 'I', kind: 'orientation', start: '2026-09-26', end: '2026-10-04', label: 'Orientation week' },
    { session: '2026/2027', semester: 'I', kind: 'teaching', start: '2026-10-05', end: '2026-11-29', label: 'Teaching' },
    { session: '2026/2027', semester: 'I', kind: 'mid-break', start: '2026-11-30', end: '2026-12-06', label: 'Mid-semester break' },
    { session: '2026/2027', semester: 'I', kind: 'teaching', start: '2026-12-07', end: '2027-01-17', label: 'Teaching' },
    { session: '2026/2027', semester: 'I', kind: 'revision', start: '2027-01-18', end: '2027-01-24', label: 'Revision week' },
    { session: '2026/2027', semester: 'I', kind: 'exams', start: '2027-01-25', end: '2027-02-04', label: 'Final exams' },
    { session: '2026/2027', semester: 'I', kind: 'semester-break', start: '2027-02-05', end: '2027-02-28', label: 'Semester break' },
    { session: '2026/2027', semester: 'II', kind: 'teaching', start: '2027-03-01', end: '2027-04-18', label: 'Teaching' },
    { session: '2026/2027', semester: 'II', kind: 'mid-break', start: '2027-04-19', end: '2027-04-25', label: 'Mid-semester break' },
    { session: '2026/2027', semester: 'II', kind: 'teaching', start: '2027-04-26', end: '2027-06-13', label: 'Teaching' },
    { session: '2026/2027', semester: 'II', kind: 'no-classes', start: '2027-06-08', end: '2027-06-11', label: 'UM iFest' },
    { session: '2026/2027', semester: 'II', kind: 'revision', start: '2027-06-14', end: '2027-06-20', label: 'Revision week' },
    { session: '2026/2027', semester: 'II', kind: 'exams', start: '2027-06-21', end: '2027-07-04', label: 'Final exams' },
    { session: '2026/2027', semester: 'II', kind: 'semester-break', start: '2027-07-05', end: '2027-07-25', label: 'Semester break' }
  ];

  function dayNumber(y, m, d) {
    return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
  }

  function dateToNumber(date) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return null;
    return dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  function numberToDate(n) {
    const u = new Date(n * DAY_MS);
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
  }

  function mondayOf(n) {
    const dow = new Date(n * DAY_MS).getUTCDay();
    return n - ((dow + 6) % 7);
  }

  function keyToNumber(key) {
    const parts = key.split('-').map(Number);
    return dayNumber(parts[0], parts[1], parts[2]);
  }

  const ROWS = PERIODS.map(p => Object.assign({}, p, { s: keyToNumber(p.start), e: keyToNumber(p.end) }));
  const FIRST_DAY = Math.min(...ROWS.map(r => r.s));
  const LAST_DAY = Math.max(...ROWS.map(r => r.e));

  const semKey = (session, semester) => `${session}|${semester}`;

  // Per session and semester, the sorted Mondays of every Monday-based week that holds at least one teaching day
  const TEACHING_MONDAYS = {};
  ROWS.forEach(r => {
    if (r.kind !== 'teaching') return;
    const k = semKey(r.session, r.semester);
    const set = TEACHING_MONDAYS[k] || (TEACHING_MONDAYS[k] = new Set());
    for (let n = r.s; n <= r.e; n++) set.add(mondayOf(n));
  });
  Object.keys(TEACHING_MONDAYS).forEach(k => {
    TEACHING_MONDAYS[k] = Array.from(TEACHING_MONDAYS[k]).sort((a, b) => a - b);
  });

  function rowAt(n) {
    let found = null;
    for (const r of ROWS) {
      if (n < r.s || n > r.e) continue;
      if (r.kind === 'no-classes') return r;
      if (!found) found = r;
    }
    return found;
  }

  function teachingWeeksUpTo(row, n) {
    const monday = mondayOf(n);
    const list = TEACHING_MONDAYS[semKey(row.session, row.semester)] || [];
    let count = 0;
    for (const m of list) {
      if (m <= monday) count++;
    }
    return count;
  }

  // The period a date falls in, or null outside 2026-09-26..2027-07-25 (or for an invalid date).
  function on(date) {
    const n = dateToNumber(date);
    if (n === null || n < FIRST_DAY || n > LAST_DAY) return null;
    const row = rowAt(n);
    if (!row) return null;
    const isTeachingLike = row.kind === 'teaching' || row.kind === 'no-classes';
    const upTo = teachingWeeksUpTo(row, n);
    return {
      session: row.session,
      semester: row.semester,
      kind: row.kind,
      label: row.label,
      week: isTeachingLike ? upTo : null,
      weeksInSemester: WEEKS_IN_SEMESTER,
      periodStart: numberToDate(row.s),
      periodEnd: numberToDate(row.e),
      // Week count reached so far in this semester, at least 1 (used where a number is always needed)
      lastTeachingWeek: Math.max(1, upTo)
    };
  }

  // First Mon-Fri teaching day on or after the date, or null
  function nextTeachingDay(date) {
    const n = dateToNumber(date);
    if (n === null) return null;
    for (let i = Math.max(n, FIRST_DAY); i <= LAST_DAY; i++) {
      const row = rowAt(i);
      if (!row || row.kind !== 'teaching') continue;
      const dow = new Date(i * DAY_MS).getUTCDay();
      if (dow >= 1 && dow <= 5) return numberToDate(i);
    }
    return null;
  }

  function examRange(semester) {
    const row = ROWS.find(r => r.semester === semester && r.kind === 'exams');
    return row ? { start: numberToDate(row.s), end: numberToDate(row.e) } : null;
  }

  // The earliest-starting (session, semester) whose first teaching day is after the date, or null
  function nextSemesterInfo(date) {
    const n = dateToNumber(date);
    if (n === null) return null;
    const firsts = {};
    ROWS.forEach(r => {
      if (r.kind !== 'teaching') return;
      const k = semKey(r.session, r.semester);
      if (!firsts[k] || r.s < firsts[k].s) firsts[k] = { session: r.session, semester: r.semester, s: r.s };
    });
    let best = null;
    Object.keys(firsts).forEach(k => {
      const f = firsts[k];
      if (f.s > n && (best === null || f.s < best.s)) best = f;
    });
    return best === null ? null : { session: best.session, semester: best.semester, start: numberToDate(best.s) };
  }

  // First teaching day of a semester that starts after the date, or null
  function nextSemesterStart(date) {
    const info = nextSemesterInfo(date);
    return info ? info.start : null;
  }

  return { SESSION, WEEKS_IN_SEMESTER, on, nextTeachingDay, examRange, nextSemesterStart, nextSemesterInfo };
})();
