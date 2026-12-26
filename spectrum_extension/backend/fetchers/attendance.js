// Attendance pages are only opened, and forms only posted, on SPeCTRUM.
// Keep in sync with workerAttendanceUrl in backend/background/background.js.
const SPECTRUM_ATT_PAGES = ['attendance', 'take', 'view'];
const SPECTRUM_ATT_FORM_PAGES = ['attendance', 'take'];

// Returns the absolute URL if raw is one of the listed attendance pages, else ''.
function spectrumAttendanceUrl(raw, pages) {
  try {
    const value = String(raw || '').trim().replace(/&amp;/g, '&');
    const url = new URL(value, 'https://spectrum.um.edu.my/mod/attendance/');
    if (url.origin !== 'https://spectrum.um.edu.my' || url.username || url.password) return '';
    const page = url.pathname.match(/^\/mod\/attendance\/(attendance|take|view)\.php$/);
    return page && pages.includes(page[1]) ? url.href : '';
  } catch (e) {
    return '';
  }
}

// 4b. Parse official summary stats table (from view=5 "All" view)
function parseAttendanceSummaryStats(doc, html = '', sessions = []) {
  const text = (doc?.body?.textContent || html || '').replace(/\s+/g, ' ');

  let takenSessions = null;
  let pointsOverTaken = '';
  let percentageOverTaken = '';
  let totalSessions = null;
  let pointsOverAll = '';
  let percentageOverAll = '';
  let maxPoints = '';
  let maxPercentage = '';

  // 1. Precise DOM table parsing from Moodle's summary table (e.g. table.attwidth, table.generaltable)
  if (doc && typeof doc.querySelectorAll === 'function') {
    const rows = doc.querySelectorAll('table.generaltable tr, table.attwidth tr, table.attlist tr, table tr');
    rows.forEach(r => {
      const th = r.querySelector('th');
      const td = r.querySelector('td');
      if (th && td) {
        const label = (th.textContent || '').trim().replace(/\s+/g, ' ');
        const val = (td.textContent || '').trim().replace(/\s+/g, ' ');
        if (/taken sessions|sesi diambil/i.test(label) && takenSessions == null) {
          const m = val.match(/\d+/);
          if (m) takenSessions = parseInt(m[0], 10);
        } else if (/points over taken sessions|mata (?:ke )?atas sesi (?:yang )?diambil/i.test(label) && !pointsOverTaken) {
          pointsOverTaken = val;
        } else if (/percentage over taken sessions|peratusan (?:ke )?atas sesi diambil/i.test(label) && !percentageOverTaken) {
          percentageOverTaken = val.endsWith('%') ? val : val + '%';
        } else if (/total (?:number of )?sessions|jumlah sesi/i.test(label) && totalSessions == null) {
          const m = val.match(/\d+/);
          if (m) totalSessions = parseInt(m[0], 10);
        } else if (/points over all sessions|mata (?:ke )?atas semua sesi/i.test(label) && !pointsOverAll) {
          pointsOverAll = val;
        } else if (/percentage over all sessions|peratusan (?:ke )?atas semua sesi/i.test(label) && !percentageOverAll) {
          percentageOverAll = val.endsWith('%') ? val : val + '%';
        } else if (/max(?:imum)? possible points|maksimum mata/i.test(label) && !maxPoints) {
          maxPoints = val;
        } else if (/max(?:imum)? possible percentage|maksimum peratusan/i.test(label) && !maxPercentage) {
          maxPercentage = val.endsWith('%') ? val : val + '%';
        }
      }
    });
  }

  // 2. Text-level regex extraction fallback
  const getMatch = (re) => {
    const m = text.match(re);
    return m ? m[1].trim() : null;
  };

  if (takenSessions == null) {
    const m = getMatch(/(?:taken sessions|sesi diambil)[:\t\s]+(\d+)/i);
    if (m) takenSessions = parseInt(m, 10);
  }
  if (!pointsOverTaken) {
    const m = getMatch(/(?:points over taken sessions|mata (?:ke )?atas sesi (?:yang )?diambil)[:\t\s]+([\d\.\s\/]+)/i);
    if (m) pointsOverTaken = m;
  }
  if (!percentageOverTaken) {
    const m = getMatch(/(?:percentage over taken sessions|peratusan (?:ke )?atas sesi diambil)[:\t\s]+([\d\.]+\s*%?)/i);
    if (m) percentageOverTaken = m.endsWith('%') ? m : m + '%';
  }
  if (totalSessions == null) {
    const m = getMatch(/(?:total (?:number of )?sessions|jumlah sesi)[:\t\s]+(\d+)/i);
    if (m) totalSessions = parseInt(m, 10);
  }
  if (!pointsOverAll) {
    const m = getMatch(/(?:points over all sessions|mata (?:ke )?atas semua sesi)[:\t\s]+([\d\.\s\/]+)/i);
    if (m) pointsOverAll = m;
  }
  if (!percentageOverAll) {
    const m = getMatch(/(?:percentage over all sessions|peratusan (?:ke )?atas semua sesi)[:\t\s]+([\d\.]+\s*%?)/i);
    if (m) percentageOverAll = m.endsWith('%') ? m : m + '%';
  }
  if (!maxPoints) {
    const m = getMatch(/(?:max(?:imum)? possible points|maksimum mata(?: yang mungkin)?)[:\t\s]+([\d\.\s\/]+)/i);
    if (m) maxPoints = m;
  }
  if (!maxPercentage) {
    const m = getMatch(/(?:max(?:imum)? possible percentage|maksimum peratusan(?: yang mungkin)?)[:\t\s]+([\d\.]+\s*%?)/i);
    if (m) maxPercentage = m.endsWith('%') ? m : m + '%';
  }

  // 3. Count actual elapsed sessions from calendar dates (scheduled on or before today)
  const now = new Date();
  let pastSessionsList = [];
  let attendedSessionsList = [];

  if (Array.isArray(sessions) && sessions.length > 0) {
    pastSessionsList = sessions.filter(s => {
      if (s.isFuture) return false;
      let d = s.date instanceof Date ? s.date : (s.date ? new Date(s.date) : null);
      if (!d || isNaN(d.getTime())) {
        if (s.dateKey) d = new Date(s.dateKey + 'T23:59:59');
        else if (s.dateStr) d = parseMoodleDate(s.dateStr, '', now);
      }
      return d && !isNaN(d.getTime()) && d.getTime() <= now.getTime();
    });

    attendedSessionsList = pastSessionsList.filter(s => {
      return s.isPresent || /present|hadir|✔/i.test(s.status || s.statusLabel || '') || (s.points && /^[12]\s*\/\s*2/.test(s.points));
    });
  }

  // Real passed sessions = number of sessions whose scheduled date has elapsed (<= today)
  // Moodle's "taken sessions" table row only counts sessions where attendance was recorded, ignoring missed sessions!
  let passedSessions = pastSessionsList.length > 0 ? pastSessionsList.length : (takenSessions != null ? takenSessions : 0);
  let attendedSessions = pastSessionsList.length > 0 ? attendedSessionsList.length : null;

  if (attendedSessions == null && pointsOverTaken) {
    const m = pointsOverTaken.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (m) {
      const earned = parseFloat(m[1]);
      attendedSessions = Math.round(earned / 2);
    }
  }

  if (attendedSessions == null && percentageOverTaken && passedSessions > 0) {
    attendedSessions = Math.round((parseFloat(percentageOverTaken) / 100) * passedSessions);
  }

  if (attendedSessions == null) {
    attendedSessions = passedSessions;
  }

  // When session calendar dates exist, calculate the truthful attendance rate over elapsed/passed sessions
  if (pastSessionsList.length > 0 && passedSessions > 0) {
    percentageOverTaken = `${(Math.round((attendedSessions / passedSessions) * 1000) / 10).toFixed(1)}%`;
    pointsOverTaken = `${attendedSessions * 2} / ${passedSessions * 2}`;
  }

  if (totalSessions == null && Array.isArray(sessions) && sessions.length > 0) {
    totalSessions = sessions.length;
  } else if (Array.isArray(sessions) && sessions.length > totalSessions) {
    totalSessions = sessions.length;
  }

  if (!percentageOverAll && totalSessions > 0) {
    percentageOverAll = `${(Math.round((attendedSessions / totalSessions) * 1000) / 10).toFixed(1)}%`;
  }
  if (!pointsOverAll && totalSessions > 0) {
    pointsOverAll = `${attendedSessions * 2} / ${totalSessions * 2}`;
  }

  if (!maxPoints && totalSessions > 0 && passedSessions > 0) {
    const missed = passedSessions - attendedSessions;
    maxPoints = `${(totalSessions * 2) - (missed * 2)} / ${totalSessions * 2}`;
  }
  if (!maxPercentage && totalSessions > 0 && passedSessions > 0) {
    const missed = passedSessions - attendedSessions;
    maxPercentage = `${(Math.round((((totalSessions * 2) - (missed * 2)) / (totalSessions * 2)) * 1000) / 10).toFixed(1)}%`;
  }

  const percentageOverTakenVal = percentageOverTaken ? parseFloat(percentageOverTaken) : null;
  const percentageOverAllVal = percentageOverAll ? parseFloat(percentageOverAll) : null;
  const maxPercentageVal = maxPercentage ? parseFloat(maxPercentage) : null;

  return {
    takenSessions,
    passedSessions,
    attendedSessions,
    pointsOverTaken,
    percentageOverTaken,
    percentageOverTakenVal,
    totalSessions,
    pointsOverAll,
    percentageOverAll,
    percentageOverAllVal,
    maxPoints,
    maxPercentage,
    maxPercentageVal
  };
}

// 5. Direct Course Attendance Fetcher (Lightning-Fast: Early OCC Prune + Current & Future 1 Only)
async function fetchCourseAttendance(courseId, courseCode, courseName, userOcc, minTimestamp = 0) {
  const origin = SPECTRUM_ORIGIN;
  const parser = new DOMParser();
  const attendancesFound = [];
  const now = new Date();
  const userOccNum = userOcc ? parseInt(String(userOcc).replace(/\D/g, ''), 10) : NaN;
  const hasUserOcc = !isNaN(userOccNum);

  logDiag('Attendance', `[${courseId}] ▶ Scanning attendance for ${courseCode || courseName} (OCC pref: "${userOcc || 'None'}")`);

  try {
    const candidateLinks = [];

    function addCandidate(rawUrl, label = '', source = '') {
      if (!rawUrl) return;
      let u = String(rawUrl).replace(/&amp;/g, '&').trim();
      if (!u || u.startsWith('javascript:') || u === '#') return;

      const anchorMatch = u.match(/#(?:coursecontentcollapse|module-)(\d+)/);
      if (anchorMatch) {
        const cmid = anchorMatch[1];
        u = `${origin}/mod/attendance/view.php?id=${cmid}`;
      } else {
        if (u.startsWith('//')) u = 'https:' + u;
        else if (u.startsWith('/')) u = `${origin}${u}`;
        else if (!u.startsWith('http')) {
          u = u.includes('mod/attendance') ? `${origin}/${u}` : `${origin}/mod/attendance/${u}`;
        }
        u = u.replace(/\/mod\/attendance\/\.\//, '/mod/attendance/').split('#')[0];
      }

      u = spectrumAttendanceUrl(u, SPECTRUM_ATT_PAGES);
      if (!u) return;
      if (!/(?:view|take)\.php\?.*id=\d+/i.test(u)) return;

      // Early Network-Level OCC Pruning!
      if (hasUserOcc && label) {
        const labelOccs = extractOccs(label);
        if (labelOccs.length > 0 && !labelOccs.includes(userOccNum)) {
          logDiag('Attendance:Prune', `[${courseId}] ⚡ Pruned non-matching OCC activity "${label.slice(0, 45)}" (requires OCC ${labelOccs.join(',')}, user is OCC ${userOccNum})`);
          return;
        }
      }

      if (!candidateLinks.some(c => c.url === u)) {
        candidateLinks.push({ url: u, label: label || 'Attendance' });
        logDiag('Attendance:Found', `[${courseId}] Added candidate (${source}): "${label || 'Attendance'}" -> ${u}`);
      }
    }

    // Strategy 1: Check Moodle attendance index (/mod/attendance/index.php?id=${courseId})
    try {
      const indexUrl = `${origin}/mod/attendance/index.php?id=${courseId}`;
      const indexRes = await fetchWithTimeout(indexUrl, { credentials: 'include' }, 12000);
      logDiag('Attendance:Index', `[${courseId}] mod/attendance/index.php -> HTTP ${indexRes.status} (Final: ${indexRes.url})`);
      if (indexRes.ok && !indexRes.url.includes('/login/') && !indexRes.url.includes('microsoftonline.com')) {
        if (indexRes.url.includes('/mod/attendance/view.php')) {
          // Direct single-attendance redirect
          addCandidate(indexRes.url, 'Course Attendance', 'index-redirect');
        } else {
          const indexHtml = await indexRes.text();
          const indexDoc = parser.parseFromString(`<base href="${origin}/mod/attendance/">${indexHtml}`, 'text/html');

          // Process index table rows
          indexDoc.querySelectorAll('table.generaltable tr, table tr').forEach(row => {
            const a = row.querySelector('a[href*="view.php"], a[href*="take.php"]');
            if (a) {
              const fullRowText = (row.textContent || '').trim().replace(/\s+/g, ' ');
              const linkText = (a.textContent || '').trim();
              const label = `${fullRowText} ${linkText}`.trim();
              addCandidate(a.getAttribute('href') || a.href, label, 'index-table-row');
            }
          });

          // Any other links on index page
          if (candidateLinks.length === 0) {
            indexDoc.querySelectorAll('a[href*="view.php"], a[href*="take.php"]').forEach(a => {
              addCandidate(a.getAttribute('href') || a.href, (a.textContent || '').trim(), 'index-any-a');
            });
          }
        }
      }
    } catch (idxErr) {
      logDiag('Attendance:Index', `[${courseId}] index.php note: ${idxErr?.message || idxErr}`);
    }

    // Strategy 2: Fallback ONLY if index.php did not yield any candidates
    if (candidateLinks.length === 0) {
      logDiag('Attendance:Fallback', `[${courseId}] index.php found 0 candidates. Falling back to course view / drawer...`);
      try {
        const courseUrl = `${origin}/course/view.php?id=${courseId}`;
        const courseRes = await fetchWithTimeout(courseUrl, { credentials: 'include' }, 12000);
        if (courseRes.ok && !courseRes.url.includes('/login/') && !courseRes.url.includes('microsoftonline.com')) {
          const courseHtml = await courseRes.text();
          const courseDoc = parser.parseFromString(`<base href="${origin}/">${courseHtml}`, 'text/html');

          // Check drawer / sidelist
          courseDoc.querySelectorAll('#courseindex a, .courseindex a, [data-region="course-index"] a, nav.courseindex a, .course-index a, .courseindex-item').forEach(el => {
            const txt = (el.textContent || '').trim();
            if (!/attendance|kehadiran|kedatangan/i.test(txt)) return;
            const a = el.tagName === 'A' ? el : el.querySelector('a');
            const rawHref = a ? (a.getAttribute('href') || a.href || '') : '';
            addCandidate(rawHref, txt, 'sidelist');
          });

          // Check standard activities in body
          courseDoc.querySelectorAll('a[href*="/mod/attendance/"], li.modtype_attendance a, .activity.attendance a, a.aalink[href*="attendance"], .activity-item[data-activityname*="Attendance" i] a').forEach(a => {
            const sectionEl = a.closest('.section, .course-section, [data-region="section"]');
            const sectionTitle = sectionEl ? (sectionEl.querySelector('.sectionname, .section-title, h3, h4')?.textContent || '') : '';
            const parentText = a.closest('.activity, .activity-item, li, tr')?.textContent || '';
            const linkText = a.textContent || '';
            const label = `${sectionTitle} ${linkText} ${parentText}`.trim().replace(/\s+/g, ' ');
            addCandidate(a.getAttribute('href') || a.href, label, 'course-activity');
          });
        }
      } catch (cErr) {
        logDiag('Attendance:Fallback', `[${courseId}] course view fallback error: ${cErr?.message || cErr}`);
      }
    }

    logDiag('Attendance:Total', `[${courseId}] Scanning ${candidateLinks.length} target attendance instance(s): ` + candidateLinks.map(c => `"${c.label}"`).join(', '));

    if (candidateLinks.length === 0) {
      logDiag('Attendance:Total', `[${courseId}] 0 attendance activities found.`);
      return null;
    }

    // Helper to parse sessions from attendance document table
    function parseSessionsFromDoc(doc) {
      if (!doc) return [];
      const list = [];
      const attTable = doc.querySelector('table.userattendance, table.attlist, table.generaltable, table.attwidth');
      const rows = attTable ? attTable.querySelectorAll('tr') : doc.querySelectorAll('table tr');
      let parsedRowCount = 0;
      let skippedOccCount = 0;

      for (const row of Array.from(rows)) {
        if (row.closest('thead')) continue;
        const ths = row.querySelectorAll('th');
        const tds = row.querySelectorAll('td');
        if (tds.length === 0 && ths.length > 0) continue;

        const rowText = (row.textContent || '').trim();
        if (/taken sessions|points over|percentage over|peratusan kehadiran|sesi diambil/i.test(rowText)) {
          continue;
        }

        const cols = Array.from(row.querySelectorAll('th, td'));
        if (cols.length < 2) continue;

        let sessDate = null;
        let dateColText = '';
        let descColText = '';
        let statusColText = '';

        let timeColText = '';

        for (let c = 0; c < cols.length; c++) {
          const col = cols[c];
          const txt = (col?.textContent || col?.innerText || '').trim();
          if (!txt || txt === '-') continue;

          if (/^\s*#?\d+\s*$/.test(txt)) continue;

          // Check if column contains a time or time range
          const extractedTime = extractOnlyTime(txt);
          if (extractedTime && !timeColText && (/\b(am|pm)\b/i.test(extractedTime) || /\d{1,2}[:.]\d{2}\s*(?:[-–—~]|to)\s*\d{1,2}[:.]\d{2}/.test(extractedTime))) {
            timeColText = extractedTime;
            continue;
          }

          if (!sessDate) {
            const parsed = parseMoodleDate(txt, courseName, now);
            if (parsed) {
              sessDate = parsed;
              dateColText = txt;
              const embeddedTime = extractOnlyTime(txt);
              if (embeddedTime && embeddedTime !== txt && !timeColText) {
                timeColText = embeddedTime;
              }
              continue;
            }
          }

          if (/present|hadir|late|lewat|absent|tidak|excused|dimaafkan|\b[PHLAE]\b|\d+\s*\/\s*\d+|points|mata|\?/i.test(txt) || (col.classList && col.classList.contains('status'))) {
            if (!statusColText) statusColText = txt;
          } else if (!descColText) {
            descColText = txt;
          }
        }

        // Secondary fallback: check entire row text for time range
        if (!timeColText) {
          const rowExtracted = extractOnlyTime(rowText);
          if (rowExtracted && rowExtracted !== rowText) {
            timeColText = rowExtracted;
          }
        }

        if (sessDate && !isNaN(sessDate.getTime())) {
          parsedRowCount++;
          const isFuture = sessDate.getTime() > now.getTime();
          const isToday = formatDateKey(sessDate) === formatDateKey(now);
          const isPresent = /present|hadir|\b[PH]\b|2\s*\/\s*2|100%/i.test(statusColText);
          const isLate = /late|lewat|\bL\b/i.test(statusColText);
          const isAbsent = /absent|tidak\s*hadir|ponteng|\bA\b|0\s*\/\s*2/i.test(statusColText);
          const isExcused = /excused|dimaafkan|\bE\b/i.test(statusColText);

          let statusType = 'scheduled';
          let statusLabel = '⏳ Scheduled';

          if (row.querySelector('a[href*="sessid="]')) {
            statusType = 'active';
            statusLabel = '🟢 OPEN NOW';
          } else if (isPresent) {
            statusType = 'present';
            statusLabel = '✔ Present';
          } else if (isLate) {
            statusType = 'late';
            statusLabel = '⚠️ Late';
          } else if (isAbsent) {
            statusType = 'absent';
            statusLabel = '❌ Absent';
          } else if (isExcused) {
            statusType = 'excused';
            statusLabel = 'ℹ️ Excused';
          } else if (isFuture) {
            statusType = 'future';
            statusLabel = '⏳ Scheduled';
          } else {
            statusType = 'unrecorded';
            statusLabel = (statusColText === '?' || !statusColText) ? 'Unrecorded' : statusColText;
          }

          // Check if row has OCC numbers
          let occMatches = true;
          if (hasUserOcc) {
            const rowOccs = extractOccs(row.textContent || '');
            if (rowOccs.length > 0 && !rowOccs.includes(userOccNum)) {
              occMatches = false;
            }
          }

          if (occMatches) {
            const finalTime = timeColText || (sessDate && (sessDate.getHours() !== 0 || sessDate.getMinutes() !== 0) ? `${String(sessDate.getHours()).padStart(2, '0')}:${String(sessDate.getMinutes()).padStart(2, '0')}` : '');
            const finalDateStr = (finalTime && !dateColText.includes(finalTime)) ? `${dateColText} ${finalTime}` : dateColText;
            const dKey = formatDateKey(sessDate);
            const normTime = extractOnlyTime(finalTime) || finalTime;

            const existingIdx = list.findIndex(s => {
              const sNormTime = extractOnlyTime(s.time) || s.time;
              return s.dateKey === dKey && sNormTime === normTime;
            });

            const newSess = {
              date: sessDate,
              dateKey: dKey,
              dateStr: finalDateStr,
              time: finalTime,
              desc: descColText || 'Class Session',
              status: statusColText || statusLabel,
              statusType,
              statusLabel,
              isFuture,
              isToday,
              isPresent
            };

            if (existingIdx !== -1) {
              if (isPresent || statusType === 'present' || statusType === 'active') {
                list[existingIdx] = newSess;
              }
            } else {
              list.push(newSess);
            }
          }
        }
      }
      return list;
    }

    for (let i = 0; i < candidateLinks.length; i++) {
      const { url: fullAttUrl, label: initialLabel } = candidateLinks[i];
      let attHtml = '';

      // Direct view=5 URL ("All" semester sessions + real stats summary table)
      let targetAttUrl = fullAttUrl;
      if (!/[?&]view=/i.test(targetAttUrl)) {
        targetAttUrl = targetAttUrl.includes('?') ? `${targetAttUrl}&view=5` : `${targetAttUrl}?view=5`;
      }

      logDiag('Attendance:Fetch', `[${courseId}] [${i + 1}/${candidateLinks.length}] Requesting student attendance (view=5 all): "${initialLabel}" -> ${targetAttUrl}`);
      try {
        let res = await fetchWithTimeout(targetAttUrl, { credentials: 'include' }, 12000);
        logDiag('Attendance:Fetch', `[${courseId}] HTTP ${res.status} ("${initialLabel}") from ${res.url}`);
        if (res.ok && !res.url.includes('/login/') && spectrumAttendanceUrl(res.url, SPECTRUM_ATT_PAGES)) {
          attHtml = await res.text();
        }
        // Fallback to base URL if view=5 was rejected or returned permission restriction
        if (!attHtml || /you do not have permission|tiada kebenaran|not available unless|access denied|tidak dibenarkan/i.test(attHtml)) {
          if (targetAttUrl !== fullAttUrl) {
            logDiag('Attendance:Fetch', `[${courseId}] Falling back to base URL: ${fullAttUrl}`);
            const baseRes = await fetchWithTimeout(fullAttUrl, { credentials: 'include' }, 12000);
            if (baseRes.ok && !baseRes.url.includes('/login/') && spectrumAttendanceUrl(baseRes.url, SPECTRUM_ATT_PAGES)) {
              const baseHtml = await baseRes.text();
              if (!/you do not have permission|tiada kebenaran|not available unless|access denied|tidak dibenarkan/i.test(baseHtml)) {
                attHtml = baseHtml;
              }
            }
          }
        }
      } catch (err) {
        logDiag('Attendance:Fetch', `[${courseId}] Fetch error on ${targetAttUrl}: ${err?.message || err}`);
      }

      if (!attHtml) {
        logDiag('Attendance:Skip', `[${courseId}] Empty response or error for "${initialLabel}". Skipping.`);
        continue;
      }

      // Skip restricted / locked attendance activities where the student lacks permission
      if (/you do not have permission|tiada kebenaran|not available unless|access denied|tidak dibenarkan/i.test(attHtml)) {
        logDiag('Attendance:Restricted', `[${courseId}] 🔒 Restricted activity (student lacks permission) for "${initialLabel}"`);
        continue;
      }

      let attDoc = parser.parseFromString(attHtml, 'text/html');
      let baseSessions = parseSessionsFromDoc(attDoc);
      logDiag('Attendance:Sessions', `[${courseId}] Student view parsed ${baseSessions.length} session(s) for "${initialLabel}"`);

      // If for any reason sessions are 0, check if there's an allTabLink or alternative view
      if (baseSessions.length === 0) {
        const allTabLink = Array.from(attDoc.querySelectorAll('a')).find(a => {
          const txt = (a.textContent || '').trim().toLowerCase();
          const href = a.getAttribute('href') || a.href || '';
          return (/^(?:all|all\s+sessions?|semua|semua\s+sesi)$/i.test(txt) || /[?&]view=(?:5|all)\b/i.test(href)) && href.includes('view.php');
        });

        if (allTabLink) {
          let rawHref = allTabLink.getAttribute('href') || allTabLink.href || '';
          const probeAllUrl = spectrumAttendanceUrl(rawHref, SPECTRUM_ATT_PAGES);
          if (probeAllUrl) try {
            const probeRes = await fetchWithTimeout(probeAllUrl, { credentials: 'include' }, 12000);
            if (probeRes.ok && !probeRes.url.includes('/login/') && spectrumAttendanceUrl(probeRes.url, SPECTRUM_ATT_PAGES)) {
              const probeHtml = await probeRes.text();
              if (!/you do not have permission|tiada kebenaran|not available unless|access denied|tidak dibenarkan/i.test(probeHtml)) {
                attHtml = probeHtml;
                attDoc = parser.parseFromString(attHtml, 'text/html');
                baseSessions = parseSessionsFromDoc(attDoc);
              }
            }
          } catch (pErr) {}
        }
      }

      if (baseSessions.length === 0) {
        logDiag('Attendance:Sessions', `[${courseId}] "${initialLabel}" has 0 student sessions. Skipping inactive/unassigned activity.`);
        continue;
      }

      // Extract title
      let attTitle = initialLabel || '';
      const h2El = attDoc.querySelector('h2, .page-header-headings h1, .page-header-headings h2, .breadcrumb-item.active, h1');
      if (h2El) {
        const extracted = (h2El.textContent || h2El.innerText || '').trim();
        if (extracted && extracted !== 'Attendance') attTitle = extracted;
      }

      // Check OCC in title / breadcrumb / heading
      const pageHeading = (attDoc.querySelector('.page-header-headings, .breadcrumb, h1, h2')?.textContent || '').trim();
      const titleOccs = extractOccs(attTitle);
      const headingOccs = extractOccs(pageHeading);
      const combinedTitleOccs = Array.from(new Set([...titleOccs, ...headingOccs]));

      if (hasUserOcc && combinedTitleOccs.length > 0 && !combinedTitleOccs.includes(userOccNum)) {
        logDiag('Attendance:Inst', `[${courseId}] Activity "${attTitle}" is specifically for OCC ${combinedTitleOccs.join(',')}, user is OCC ${userOccNum}. Skipping.`);
        continue;
      }

      const detectedOccs = extractOccs(attTitle + ' ' + (attDoc.body?.textContent?.slice(0, 3000) || ''));
      if (hasUserOcc && detectedOccs.length === 1 && detectedOccs[0] !== userOccNum) {
        logDiag('Attendance:Inst', `[${courseId}] Activity is specifically for OCC ${detectedOccs[0]}, user is OCC ${userOccNum}. Skipping.`);
        continue;
      }

      // 2. Active Session Detection (Submit attendance link open right now)
      let activeSession = null;
      let takeEl = Array.from(attDoc.querySelectorAll('a')).find(a => {
        const href = a.getAttribute('href') || a.href || '';
        const text = (a.textContent || '').trim();
        const isTakeHref = /(?:attendance|take)\.php\?.*sessid=\d+/i.test(href) && !/view\.php/i.test(href);
        const hasTakeText = /submit attendance|hantar kehadiran|rekod kehadiran|take attendance/i.test(text);
        const hasTakeClass = a.classList.contains('takeattendance');
        return isTakeHref && (hasTakeText || hasTakeClass) && Boolean(spectrumAttendanceUrl(href, SPECTRUM_ATT_FORM_PAGES));
      });

      if (takeEl) {
        const fullTakeUrl = spectrumAttendanceUrl(takeEl.getAttribute('href') || takeEl.href, SPECTRUM_ATT_FORM_PAGES);

        const sessidMatch = fullTakeUrl.match(/sessid=(\d+)/);
        const sessid = sessidMatch ? sessidMatch[1] : '';

        let sessionDesc = 'Regular Class';
        let sessionTime = '';
        const sessionRow = takeEl.closest('tr');
        if (sessionRow) {
          const descCol = sessionRow.querySelector('td.c2, td.description') || sessionRow.querySelector('td:nth-child(3)');
          const text = (descCol?.textContent || descCol?.innerText || '').trim();
          if (text) sessionDesc = text;

          const rowText = (sessionRow.textContent || '').trim();
          const extractedTime = extractOnlyTime(rowText);
          if (extractedTime) sessionTime = extractedTime;
        }

        let shouldInclude = true;
        if (hasUserOcc) {
          const sessionText = sessionRow ? (sessionRow.textContent || sessionRow.innerText || '') : '';
          const occsInSess = extractOccs(sessionText);
          if (occsInSess.length > 0 && !occsInSess.includes(userOccNum)) {
            shouldInclude = false;
          }
        }

        if (shouldInclude) {
          let sesskey = '';
          let hasPasswordInput = false;
          let presentStatusId = '';

          try {
            const formRes = await fetchWithTimeout(fullTakeUrl, { credentials: 'include' }, 12000);
            if (formRes.ok && spectrumAttendanceUrl(formRes.url, SPECTRUM_ATT_PAGES)) {
              const formHtml = await formRes.text();
              const formDoc = parser.parseFromString(formHtml, 'text/html');

              // Scope strictly to the attendance form (contains input[name="status"] or action*="attendance.php")
              const attForm = formDoc.querySelector('form[action*="attendance.php"], form[action*="take.php"], form.mform') ||
                              Array.from(formDoc.querySelectorAll('form')).find(f => f.querySelector('input[name="status"]'));

              const sesskeyInput = (attForm ? attForm.querySelector('input[name="sesskey"]') : null) ||
                                   formDoc.querySelector('input[name="sesskey"]') ||
                                   attDoc.querySelector('input[name="sesskey"]');
              sesskey = sesskeyInput ? sesskeyInput.value : '';
              if (!sesskey) {
                const skm = formHtml.match(/name="sesskey"\s+value="([^"]+)"/) || attHtml.match(/sesskey=([a-zA-Z0-9]+)/);
                if (skm) sesskey = skm[1];
              }

              // Check for password/PIN input ONLY inside the verified attendance form itself!
              hasPasswordInput = attForm
                ? (attForm.querySelector('input[type="password"], input[name="studentpassword"], input[name="password"], input[name="qrpass"]') != null)
                : false;

              const radioEls = attForm ? attForm.querySelectorAll('input[type="radio"][name="status"]') : formDoc.querySelectorAll('input[type="radio"][name="status"]');
              for (const radio of radioEls) {
                const label = (radio.closest('label')?.textContent || radio.closest('label')?.innerText || '');
                if (/present|hadir|p\b/i.test(label) || !presentStatusId) {
                  presentStatusId = radio.value;
                  if (/present|hadir/i.test(label)) break;
                }
              }

              if (!presentStatusId) {
                const rMatch = formHtml.match(/<input[^>]+type="radio"[^>]+name="status"[^>]+value="(\d+)"/i);
                if (rMatch) presentStatusId = rMatch[1];
              }
            }
          } catch (fErr) {
            logDiag('Attendance:Form', `[${courseId}] Form fetch note: ${fErr?.message || fErr}`);
          }

          if (presentStatusId || hasPasswordInput) {
            const isWindowOpen = sessionTime
              ? ((typeof isSessionWindowActive === 'function') ? isSessionWindowActive(sessionTime) : (typeof window.isSessionWindowActive === 'function' ? window.isSessionWindowActive(sessionTime) : true))
              : true;

            if (isWindowOpen) {
              activeSession = {
                sessid,
                sesskey,
                takeUrl: fullTakeUrl,
                desc: sessionDesc,
                time: sessionTime || 'Active now',
                requiresPassword: hasPasswordInput,
                presentStatusId
              };
              logDiag('Attendance:ActiveNow', `[${courseId}] 🟢 Found OPEN attendance session! Desc: "${sessionDesc}", Requires PIN: ${hasPasswordInput}`);
            } else {
              logDiag('Attendance:ActiveNow', `[${courseId}] ⏳ Attendance session link found but window not open yet (Scheduled: "${sessionTime}").`);
            }
          }
        }
      }

      // 3. Parse all sessions present in the default view
      const allSessions = parseSessionsFromDoc(attDoc);
      allSessions.sort((a, b) => {
        const dDiff = a.date.getTime() - b.date.getTime();
        if (dDiff !== 0) return dDiff;
        const parseMin = (s) => {
          const t = extractOnlyTime(s.time || s.dateStr || '');
          const m = t.match(/(\d{1,2})[:.](\d{2})/);
          if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
          return 0;
        };
        return parseMin(a) - parseMin(b);
      });

      // Extract overall Attendance Stats from attDoc (real percentage from view=5 summary table)
      const summaryStats = parseAttendanceSummaryStats(attDoc, attHtml, allSessions);
      let pastStats = summaryStats ? {
        percentage: summaryStats.percentageOverAllVal != null ? String(summaryStats.percentageOverAllVal) : (summaryStats.percentageOverTakenVal != null ? String(summaryStats.percentageOverTakenVal) : ''),
        takenPercentage: summaryStats.percentageOverTaken || '',
        overallPercentage: summaryStats.percentageOverAll || '',
        attended: summaryStats.attendedSessions != null ? String(summaryStats.attendedSessions) : (summaryStats.takenSessions != null ? String(summaryStats.takenSessions) : ''),
        passed: summaryStats.passedSessions != null ? String(summaryStats.passedSessions) : (summaryStats.takenSessions != null ? String(summaryStats.takenSessions) : ''),
        total: summaryStats.totalSessions != null ? String(summaryStats.totalSessions) : '',
        pointsOverTaken: summaryStats.pointsOverTaken || '',
        pointsOverAll: summaryStats.pointsOverAll || '',
        maxPercentage: summaryStats.maxPercentage || '',
        maxPoints: summaryStats.maxPoints || ''
      } : null;

      let lastRecordedStatus = '';
      const recordedMatches = attHtml.match(/Status:\s*<[^>]+>([^<]+)<\/[^>]+>/i) || attHtml.match(/Status:\s*([A-Za-z]+)/i);
      if (recordedMatches) lastRecordedStatus = recordedMatches[1];

      const idMatch = fullAttUrl.match(/id=(\d+)/);
      const attInstanceId = idMatch ? idMatch[1] : String(i + 1);

      // Check if title has a specific single keyword (e.g. ONLY "Lecture" or ONLY "Tutorial")
      const titleHasLecture = /lecture|kuliah/i.test(attTitle || '');
      const titleHasTutorial = /tutorial|tut|lab|makmal|studio|amali|practical/i.test(attTitle || '');
      const titleHasSpecificKeyword = (titleHasLecture && !titleHasTutorial) || (!titleHasLecture && titleHasTutorial);

      // Check session descriptions
      const isLecDesc = desc => /lecture|kuliah/i.test(desc || '');
      const isTutDesc = desc => /tutorial|tut|lab|makmal|studio|amali|practical/i.test(desc || '');

      const lecSessions = allSessions.filter(s => isLecDesc(s.desc));
      const tutSessions = allSessions.filter(s => isTutDesc(s.desc));
      const isCombinedPage = !titleHasSpecificKeyword && (lecSessions.length > 0 && tutSessions.length > 0);

      if (isCombinedPage) {
        // PERFORMANCE & USER REQUIREMENT:
        // Combined lecture + tutorial page detected!
        // Split into 2 items: 1 upcoming lecture + 1 upcoming tutorial (total 2 for that week)

        // A. Lecture item
        const pastLecSessions = lecSessions.filter(s => !s.isFuture);
        const futureLecSessions = lecSessions.filter(s => s.isFuture);
        const currentLec = lecSessions.find(s => s.isToday || s.statusType === 'active') || 
                           (pastLecSessions.length > 0 ? pastLecSessions[pastLecSessions.length - 1] : null);
        const nextLec = futureLecSessions[0] || (currentLec && (currentLec.isFuture || currentLec.isToday) ? currentLec : null);

        let activeLecSession = null;
        if (activeSession) {
          if (isLecDesc(activeSession.desc)) {
            activeLecSession = activeSession;
          } else if (!isTutDesc(activeSession.desc) && currentLec && currentLec.isToday) {
            activeLecSession = activeSession;
          }
        }

        let summaryStatsLec = parseAttendanceSummaryStats(null, '', lecSessions);
        let pastStatsLec = summaryStatsLec ? {
          percentage: summaryStatsLec.percentageOverAllVal != null ? String(summaryStatsLec.percentageOverAllVal) : (summaryStats?.percentageOverAllVal != null ? String(summaryStats.percentageOverAllVal) : ''),
          takenPercentage: summaryStatsLec.percentageOverTaken || summaryStats?.percentageOverTaken || '',
          overallPercentage: summaryStatsLec.percentageOverAll || summaryStats?.percentageOverAll || '',
          attended: summaryStatsLec.attendedSessions != null ? String(summaryStatsLec.attendedSessions) : (summaryStatsLec.takenSessions != null ? String(summaryStatsLec.takenSessions) : ''),
          passed: summaryStatsLec.passedSessions != null ? String(summaryStatsLec.passedSessions) : (summaryStatsLec.takenSessions != null ? String(summaryStatsLec.takenSessions) : ''),
          total: summaryStatsLec.totalSessions != null ? String(summaryStatsLec.totalSessions) : '',
          pointsOverTaken: summaryStatsLec.pointsOverTaken || '',
          pointsOverAll: summaryStatsLec.pointsOverAll || '',
          maxPercentage: summaryStatsLec.maxPercentage || '',
          maxPoints: summaryStatsLec.maxPoints || ''
        } : pastStats;

        const lastRecordedLecStatus = currentLec ? (currentLec.status || currentLec.statusLabel || '') : '';

        // B. Tutorial item
        const pastTutSessions = tutSessions.filter(s => !s.isFuture);
        const futureTutSessions = tutSessions.filter(s => s.isFuture);
        const currentTut = tutSessions.find(s => s.isToday || s.statusType === 'active') || 
                           (pastTutSessions.length > 0 ? pastTutSessions[pastTutSessions.length - 1] : null);
        const nextTut = futureTutSessions[0] || (currentTut && (currentTut.isFuture || currentTut.isToday) ? currentTut : null);

        let activeTutSession = null;
        if (activeSession) {
          if (isTutDesc(activeSession.desc)) {
            activeTutSession = activeSession;
          } else if (!isLecDesc(activeSession.desc) && currentTut && currentTut.isToday) {
            activeTutSession = activeSession;
          }
        }

        let summaryStatsTut = parseAttendanceSummaryStats(null, '', tutSessions);
        let pastStatsTut = summaryStatsTut ? {
          percentage: summaryStatsTut.percentageOverAllVal != null ? String(summaryStatsTut.percentageOverAllVal) : (summaryStats?.percentageOverAllVal != null ? String(summaryStats.percentageOverAllVal) : ''),
          takenPercentage: summaryStatsTut.percentageOverTaken || summaryStats?.percentageOverTaken || '',
          overallPercentage: summaryStatsTut.percentageOverAll || summaryStats?.percentageOverAll || '',
          attended: summaryStatsTut.attendedSessions != null ? String(summaryStatsTut.attendedSessions) : (summaryStatsTut.takenSessions != null ? String(summaryStatsTut.takenSessions) : ''),
          passed: summaryStatsTut.passedSessions != null ? String(summaryStatsTut.passedSessions) : (summaryStatsTut.takenSessions != null ? String(summaryStatsTut.takenSessions) : ''),
          total: summaryStatsTut.totalSessions != null ? String(summaryStatsTut.totalSessions) : '',
          pointsOverTaken: summaryStatsTut.pointsOverTaken || '',
          pointsOverAll: summaryStatsTut.pointsOverAll || '',
          maxPercentage: summaryStatsTut.maxPercentage || '',
          maxPoints: summaryStatsTut.maxPoints || ''
        } : pastStats;

        const lastRecordedTutStatus = currentTut ? (currentTut.status || currentTut.statusLabel || '') : '';

        // If an active session is open right now but neither assigned, assign to whichever is not null or default to lecture
        if (activeSession && !activeLecSession && !activeTutSession) {
          activeLecSession = activeSession;
        }

        logDiag('Attendance:Sessions', `[${courseId}] "${attTitle || 'Attendance'}" (Combined Page) -> Split into Lecture (${lecSessions.length} sess) + Tutorial (${tutSessions.length} sess)`);

        if (lecSessions.length > 0 || activeLecSession) {
          attendancesFound.push({
            id: `att_${courseId}_${attInstanceId}_lec`,
            cmid: attInstanceId,
            courseId,
            courseCode,
            courseName,
            attTitle: `${attTitle || 'Attendance'} (Lecture)`,
            subType: 'lecture',
            attUrl: targetAttUrl || fullAttUrl,
            detectedOccs: detectedOccs.map(String),
            userOcc: userOcc || '',
            activeSession: activeLecSession,
            nextSession: nextLec,
            summaryStats: summaryStatsLec || summaryStats,
            pastStats: pastStatsLec,
            lastRecordedStatus: lastRecordedLecStatus,
            sessions: lecSessions
          });
        }

        if (tutSessions.length > 0 || activeTutSession) {
          attendancesFound.push({
            id: `att_${courseId}_${attInstanceId}_tut`,
            cmid: attInstanceId,
            courseId,
            courseCode,
            courseName,
            attTitle: `${attTitle || 'Attendance'} (Tutorial)`,
            subType: 'tutorial',
            attUrl: targetAttUrl || fullAttUrl,
            detectedOccs: detectedOccs.map(String),
            userOcc: userOcc || '',
            activeSession: activeTutSession,
            nextSession: nextTut,
            summaryStats: summaryStatsTut || summaryStats,
            pastStats: pastStatsTut,
            lastRecordedStatus: lastRecordedTutStatus,
            sessions: tutSessions
          });
        }
      } else {
        // 4. Retain all semester sessions in storage so Calendar, Timetable, and History have full data
        const pastSessions = allSessions.filter(s => !s.isFuture);
        const futureSessions = allSessions.filter(s => s.isFuture);

        // A. Most current session (active today, or latest past session for status verification)
        const currentSession = allSessions.find(s => s.isToday || s.statusType === 'active') || 
                               (pastSessions.length > 0 ? pastSessions[pastSessions.length - 1] : null);

        // B. Next upcoming session
        const nextSession = futureSessions[0] || (currentSession && (currentSession.isFuture || currentSession.isToday) ? currentSession : null);

        logDiag('Attendance:Sessions', `[${courseId}] "${attTitle || 'Attendance'}" -> Kept all ${allSessions.length} session(s). Overall stats: ${summaryStats?.percentageOverAll || pastStats?.percentage || 'N/A'}`);

        if (allSessions.length === 0) {
          logDiag('Attendance:Sessions', `[${courseId}] "${attTitle || 'Attendance'}" has 0 matching sessions. Skipping.`);
          continue;
        }

        let determinedSubType = '';
        if (/lecture|kuliah/i.test(attTitle || '')) determinedSubType = 'lecture';
        else if (/tutorial|tut/i.test(attTitle || '')) determinedSubType = 'tutorial';
        else if (/lab|makmal/i.test(attTitle || '')) determinedSubType = 'lab';
        else if (lecSessions.length > 0 && tutSessions.length === 0) determinedSubType = 'lecture';
        else if (tutSessions.length > 0 && lecSessions.length === 0) determinedSubType = 'tutorial';

        attendancesFound.push({
          id: `att_${courseId}_${attInstanceId}`,
          cmid: attInstanceId,
          courseId,
          courseCode,
          courseName,
          attTitle: attTitle || 'Attendance',
          subType: determinedSubType,
          attUrl: targetAttUrl || fullAttUrl,
          detectedOccs: detectedOccs.map(String),
          userOcc: userOcc || '',
          activeSession,
          nextSession,
          summaryStats,
          pastStats,
          lastRecordedStatus,
          sessions: allSessions
        });
      }
    }

    if (attendancesFound.length === 0) {
      logDiag('Attendance:Result', `[${courseId}] 0 attendance activities kept (all were restricted or empty).`);
      return null;
    }

    // Prioritize accessible ones with active sessions or parsed sessions
    const withSessions = attendancesFound.filter(a => a.activeSession != null || (a.sessions && a.sessions.length > 0));
    const toReturn = withSessions.length > 0 ? withSessions : attendancesFound;
    logDiag('Attendance:Result', `[${courseId}] ✔ Returning ${Array.isArray(toReturn) ? toReturn.length : 1} attendance activit(ies) with ${toReturn.reduce ? toReturn.reduce((acc, a) => acc + (a.sessions?.length || 0), 0) : toReturn.sessions?.length || 0} total session(s).`);
    return toReturn.length === 1 ? toReturn[0] : toReturn;
  } catch (err) {
    logDiag('Attendance:Crash', `[${courseId}] Unhandled exception in fetchCourseAttendance: ${err?.message || err}`, err?.stack);
    console.log(`[SPeCTRUM Pro] Attendance fetch error for course ${courseId}:`, err);
    return null;
  }
}

// 6. Direct Attendance Submit
async function submitAttendanceDirect(takeUrl, statusId, sesskey, password = '') {
  try {
    if (!takeUrl) return false;
    const okUrl = spectrumAttendanceUrl(takeUrl, SPECTRUM_ATT_FORM_PAGES);
    if (!okUrl) return false;
    const postUrl = okUrl.split('?')[0];
    const sessidMatch = takeUrl.match(/sessid=(\d+)/);
    const sessid = sessidMatch ? sessidMatch[1] : '';

    const formData = new URLSearchParams();
    if (sessid) formData.append('sessid', sessid);
    if (sesskey) formData.append('sesskey', sesskey);
    if (statusId) formData.append('status', statusId);
    formData.append('_qf__mod_attendance_student_attendance_form', '1');
    formData.append('mform_isexpanded_id_general', '1');
    formData.append('submitbutton', 'Save changes');
    if (password) {
      formData.append('password', password);
    }

    const res = await fetchWithTimeout(postUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
      credentials: 'include',
      redirect: 'follow'
    });

    const resText = await res.text();
    const finalUrl = res.url || '';
    const isSuccess = (finalUrl.includes('/mod/attendance/view.php') ||
                      /status:\s*(?:present|hadir)|attendance has been recorded|kehadiran anda telah direkodkan|sudah direkod|attendance has been taken/i.test(resText) ||
                      resText.includes('Your attendance in this session has been recorded')) &&
                      !finalUrl.includes('/login/');

    return isSuccess;
  } catch (e) {
    console.log('[SPeCTRUM Pro] Direct attendance submit error:', e);
    return false;
  }
}
