
// 4. Direct Course Assignments Fetcher
// 4. Direct Course Assignments Fetcher (Assignments + Quizzes with Deadlines)
async function fetchCourseAssignments(courseId, courseCode, courseName, minTimestamp = 0) {
  const assignments = [];
  const origin = SPECTRUM_ORIGIN;
  const parser = new DOMParser();
  const seenAssignIds = new Set();
  const now = new Date();

  logDiag('Sync:Assign', `[${courseCode || courseId}] ▶ Scanning assignments for ${courseName || courseCode}...`);

  // Strategy 1A: /mod/assign/index.php?id=${courseId}
  try {
    const indexUrl = `${origin}/mod/assign/index.php?id=${courseId}`;
    const res = await fetchWithTimeout(indexUrl, { credentials: 'include' }, 12000);
    if (res.ok && !res.url.includes('/login/') && !res.url.includes('microsoftonline.com')) {
      const html = await res.text();
      const doc = parser.parseFromString(`<base href="${origin}/mod/assign/">${html}`, 'text/html');
      const rows = doc.querySelectorAll('table.generaltable tbody tr, table.generaltable tr, table tbody tr, table tr');

      // Detect header columns by name if present
      let dueColIdx = -1;
      let statusColIdx = -1;
      const ths = Array.from(doc.querySelectorAll('table thead th, table tr:first-child th'));
      ths.forEach((th, idx) => {
        const hText = (th.textContent || '').trim().toLowerCase();
        if (/due|akhir|closing|tutup/i.test(hText)) dueColIdx = idx;
        else if (/status|submission|penghantaran/i.test(hText)) statusColIdx = idx;
      });

      for (const row of Array.from(rows)) {
        if (row.querySelector('th')) continue;
        const link = row.querySelector('a[href*="view.php?id="], a[href*="/mod/assign/view.php"]');
        if (!link) continue;

        let href = link.getAttribute('href') || link.href;
        if (href.startsWith('view.php')) href = `${origin}/mod/assign/${href}`;
        else if (href.startsWith('/')) href = `${origin}${href}`;
        else if (!href.startsWith('http')) href = `${origin}/mod/assign/${href}`;

        const idMatch = href.match(/id=(\d+)/);
        const assignId = idMatch ? idMatch[1] : href;
        if (seenAssignIds.has(assignId)) continue;
        seenAssignIds.add(assignId);

        const title = (link.textContent || link.innerText || '').trim();
        const cols = Array.from(row.querySelectorAll('td'));

        let dueDateStr = '';
        let statusText = 'No attempt';

        let linkColIdx = -1;
        for (let c = 0; c < cols.length; c++) {
          if (cols[c].contains(link)) { linkColIdx = c; break; }
        }

        if (dueColIdx >= 0 && cols[dueColIdx]) {
          dueDateStr = (cols[dueColIdx].textContent || '').trim();
        }
        if (statusColIdx >= 0 && cols[statusColIdx]) {
          statusText = (cols[statusColIdx].textContent || '').trim();
        }

        // If not found via header, scan columns strictly AFTER the link column (never section column 0!)
        if (!dueDateStr) {
          const startCol = linkColIdx >= 0 ? linkColIdx + 1 : 1;
          for (let c = startCol; c < cols.length; c++) {
            const txt = (cols[c].textContent || cols[c].innerText || '').trim();
            if (!txt || txt === '-') continue;
            const parsed = parseMoodleDate(txt, courseName, now);
            if (parsed) {
              dueDateStr = txt;
              break;
            }
          }
        }

        // Positional fallback
        if (!dueDateStr) {
          if (cols.length >= 4 && linkColIdx >= 0 && cols[linkColIdx + 1]) {
            dueDateStr = (cols[linkColIdx + 1].textContent || '').trim();
          } else if (cols.length >= 3 && cols[1] && !cols[1].contains(link)) {
            dueDateStr = (cols[1].textContent || '').trim();
          }
        }

        const parsedMeta = calculateAssignmentTiming(dueDateStr, statusText, now, courseName);

        // Skip stale past semester assignments (> 120 days old or prior academic session)
        if (isPastSemesterStale(parsedMeta.dueDate, title, now, courseName)) {
          logDiag('Sync:Assign', `[${courseCode || courseId}] ⏭ Skipping stale assignment "${title}" (Due: ${dueDateStr || 'None'})`);
          continue;
        }

        assignments.push({
          id: `assign_${courseId}_${assignId}`,
          courseId,
          courseCode,
          courseName,
          title,
          url: href,
          dueDateStr: dueDateStr || 'No deadline',
          dueDate: parsedMeta.dueDate,
          statusText,
          isSubmitted: parsedMeta.isSubmitted,
          isOverdue: parsedMeta.isOverdue,
          isDueSoon: parsedMeta.isDueSoon,
          timeRemaining: parsedMeta.timeRemaining,
          badgeClass: parsedMeta.badgeClass,
          badgeLabel: parsedMeta.badgeLabel
        });
        logDiag('Sync:Assign', `[${courseCode || courseId}] Assignment "${title}" -> Due: "${dueDateStr || 'None'}", Parsed: ${parsedMeta.dueDate ? formatDateKey(parsedMeta.dueDate) : 'None'}`);
      }
    }
  } catch (err) {
    console.log(`[SPeCTRUM Pro] Assignment index note for course ${courseId}:`, err);
  }

  // Strategy 1B: Scan Quizzes (/mod/quiz/index.php?id=${courseId}) for online quizzes & test deadlines
  try {
    const quizIndexUrl = `${origin}/mod/quiz/index.php?id=${courseId}`;
    const qRes = await fetchWithTimeout(quizIndexUrl, { credentials: 'include' }, 12000);
    if (qRes.ok && !qRes.url.includes('/login/')) {
      const qHtml = await qRes.text();
      const qDoc = parser.parseFromString(`<base href="${origin}/mod/quiz/">${qHtml}`, 'text/html');
      const qRows = qDoc.querySelectorAll('table.generaltable tbody tr, table.generaltable tr, table tbody tr, table tr');

      let qDueColIdx = -1;
      const qThs = Array.from(qDoc.querySelectorAll('table thead th, table tr:first-child th'));
      qThs.forEach((th, idx) => {
        const hText = (th.textContent || '').trim().toLowerCase();
        if (/close|due|akhir|tutup/i.test(hText)) qDueColIdx = idx;
      });

      for (const row of Array.from(qRows)) {
        if (row.querySelector('th')) continue;
        const link = row.querySelector('a[href*="view.php?id="], a[href*="/mod/quiz/view.php"]');
        if (!link) continue;

        let href = link.getAttribute('href') || link.href;
        if (href.startsWith('view.php')) href = `${origin}/mod/quiz/${href}`;
        else if (href.startsWith('/')) href = `${origin}${href}`;
        else if (!href.startsWith('http')) href = `${origin}/mod/quiz/${href}`;

        const idMatch = href.match(/id=(\d+)/);
        const quizId = idMatch ? idMatch[1] : href;
        if (seenAssignIds.has(quizId)) continue;
        seenAssignIds.add(quizId);

        const title = (link.textContent || link.innerText || '').trim();
        const cols = Array.from(row.querySelectorAll('td'));

        let dueDateStr = '';
        let statusText = 'Not attempted';

        let linkColIdx = -1;
        for (let c = 0; c < cols.length; c++) {
          if (cols[c].contains(link)) { linkColIdx = c; break; }
        }

        if (qDueColIdx >= 0 && cols[qDueColIdx]) {
          dueDateStr = (cols[qDueColIdx].textContent || '').trim();
        }

        if (!dueDateStr) {
          const startCol = linkColIdx >= 0 ? linkColIdx + 1 : 1;
          for (let c = startCol; c < cols.length; c++) {
            const txt = (cols[c].textContent || cols[c].innerText || '').trim();
            if (!txt || txt === '-') continue;
            const parsed = parseMoodleDate(txt, courseName, now);
            if (parsed) {
              dueDateStr = txt;
              break;
            }
            if (/\b\d+(?:\.\d+)?\b/i.test(txt) || /submitted|graded|finished|selesai|attempt/i.test(txt)) {
              statusText = txt;
            }
          }
        }

        const parsedMeta = calculateAssignmentTiming(dueDateStr, statusText, now, courseName);

        // Skip stale past semester quizzes (> 120 days old or prior academic session)
        if (isPastSemesterStale(parsedMeta.dueDate, title, now, courseName)) {
          logDiag('Sync:Assign', `[${courseCode || courseId}] ⏭ Skipping stale quiz "${title}" (Due: ${dueDateStr || 'None'})`);
          continue;
        }

        parsedMeta.badgeLabel = parsedMeta.isSubmitted ? '✔ Quiz Done' : (parsedMeta.isOverdue ? '⚠️ Quiz Closed' : '⏳ Quiz');

        assignments.push({
          id: `quiz_${courseId}_${quizId}`,
          courseId,
          courseCode,
          courseName,
          title: `Quiz: ${title}`,
          url: href,
          dueDateStr: dueDateStr || 'No deadline',
          dueDate: parsedMeta.dueDate,
          statusText,
          isSubmitted: parsedMeta.isSubmitted,
          isOverdue: parsedMeta.isOverdue,
          isDueSoon: parsedMeta.isDueSoon,
          timeRemaining: parsedMeta.timeRemaining,
          badgeClass: parsedMeta.badgeClass,
          badgeLabel: parsedMeta.badgeLabel
        });
        logDiag('Sync:Assign', `[${courseCode || courseId}] Quiz "${title}" -> Close date: "${dueDateStr || 'None'}", Parsed: ${parsedMeta.dueDate ? formatDateKey(parsedMeta.dueDate) : 'None'}`);
      }
    }
  } catch (qErr) {
    console.log(`[SPeCTRUM Pro] Quiz index note for course ${courseId}:`, qErr);
  }

  // Strategy 2: Scan course/view.php?id=${courseId} for assignments & quizzes directly on course page
  try {
    const courseUrl = `${origin}/course/view.php?id=${courseId}`;
    const res = await fetchWithTimeout(courseUrl, { credentials: 'include' }, 12000);
    if (res.ok && !res.url.includes('/login/')) {
      const html = await res.text();
      const cleanHtml = cleanHtmlForParser(html);
      const doc = parser.parseFromString(`<base href="${origin}/">${cleanHtml}`, 'text/html');
      // Only scrape genuine Assignment and Quiz modules (do NOT scrape arbitrary mod/url or mod/page study materials)
      const directLinks = doc.querySelectorAll('a[href*="/mod/assign/view.php?id="], a[href*="mod/assign/view.php?id="], a[href*="/mod/quiz/view.php?id="], a[href*="mod/quiz/view.php?id="]');

      const itemsToInspect = [];

      for (const link of Array.from(directLinks)) {
        let href = link.getAttribute('href') || link.href;
        if (href.startsWith('/')) href = `${origin}${href}`;
        else if (!href.startsWith('http')) href = `${origin}/${href}`;

        const idMatch = href.match(/id=(\d+)/);
        const itemId = idMatch ? idMatch[1] : href;
        if (seenAssignIds.has(itemId)) continue;
        seenAssignIds.add(itemId);

        let title = '';
        const instanceEl = link.querySelector('.instancename');
        if (instanceEl) {
          const clone = instanceEl.cloneNode(true);
          clone.querySelectorAll('.accesshide').forEach(el => el.remove());
          title = (clone.textContent || clone.innerText || '').trim();
        }
        if (!title) title = (link.textContent || link.innerText || '').trim();
        if (!title) title = href.includes('/quiz/') ? 'Quiz' : 'Assignment';

        const parentActivity = link.closest('.activity, li.activity, .activityinstance') || link.parentElement;
        const contextText = `${title} ${parentActivity ? (parentActivity.textContent || '') : ''}`;

        let dueDateStr = '';
        let statusText = 'Not submitted';

        if (parentActivity) {
          const dateEl = parentActivity.querySelector('.activity-dates, .text-muted, [data-region="activity-dates"], .activity-information, [data-region="activity-information"]');
          if (dateEl) {
            const dateText = (dateEl.textContent || dateEl.innerText || '').trim();
            const dueMatch = dateText.match(/(?:Due|Tarikh akhir|Tarikh tutup|Tarikh tamat|Tarikh hantar|Due date|Closes|Closed|Tutup|Deadline|Ends):\s*([^\n\r,]+(?:,\s*[^\n\r]+)?)/i);
            if (dueMatch) dueDateStr = dueMatch[1].trim();
            else dueDateStr = dateText;
          }
          const completionEl = parentActivity.querySelector('.completion-info, .badge, [data-region="completion-info"]');
          if (completionEl) {
            statusText = (completionEl.textContent || completionEl.innerText || '').trim();
          }
        }

        // Try extracting embedded date from title/context (e.g. "Quiz Link (04.11.2026)")
        if (!dueDateStr) {
          const examInfo = extractExamDetails(title, contextText, now);
          if (examInfo && !examInfo.stale) {
            dueDateStr = `${examInfo.extractedDateStr} ${examInfo.extractedTimeStr}`.trim();
          }
        }

        // Extract inline description/instructions if present on course page
        let contentHtml = '';
        let contentText = '';
        if (parentActivity) {
          const descEl = parentActivity.querySelector('.contentwithoutlink, .activity-description, .no-overflow');
          if (descEl) {
            const clone = descEl.cloneNode(true);
            clone.querySelectorAll('.accesshide, .sr-only, input, label[for*="activity-select"], a[href*="#maincontent"], .activity-actions').forEach(el => el.remove());
            contentText = (typeof extractTextWithLineBreaks === 'function' ? extractTextWithLineBreaks(clone) : (clone.innerText || clone.textContent || '')).trim();
            contentHtml = clone.innerHTML.trim();
          }
        }
        const parsedExam = contentText ? (typeof parseStructuredTestDetails === 'function' ? parseStructuredTestDetails(contentText, title) : null) : null;

        // If dueDateStr is still missing, queue for detailed page inspection (limit to 15)
        if (!dueDateStr && itemsToInspect.length < 15) {
          itemsToInspect.push({ itemId, href, title, statusText });
        } else {
          const parsedMeta = calculateAssignmentTiming(dueDateStr, statusText, now, courseName);
          if (isPastSemesterStale(parsedMeta.dueDate, title, now, courseName)) {
            logDiag('Sync:Assign', `[${courseCode || courseId}] ⏭ Skipping stale course item "${title}"`);
            continue;
          }
          assignments.push({
            id: `assign_${courseId}_${itemId}`,
            courseId,
            courseCode,
            courseName,
            title,
            url: href,
            contentHtml: contentHtml || undefined,
            contentText: contentText || undefined,
            parsedExam: parsedExam || undefined,
            dueDateStr: dueDateStr || 'No deadline',
            dueDate: parsedMeta.dueDate,
            statusText,
            isSubmitted: parsedMeta.isSubmitted,
            isOverdue: parsedMeta.isOverdue,
            isDueSoon: parsedMeta.isDueSoon,
            timeRemaining: parsedMeta.timeRemaining,
            badgeClass: parsedMeta.badgeClass,
            badgeLabel: parsedMeta.badgeLabel
          });
          logDiag('Sync:Assign', `[${courseCode || courseId}] Course page item "${title}" -> Due: "${dueDateStr || 'None'}", Parsed: ${parsedMeta.dueDate ? formatDateKey(parsedMeta.dueDate) : 'None'}`);
        }
      }

      // Fast parallel fetch for items with missing dates
      if (itemsToInspect.length > 0) {
        await Promise.all(itemsToInspect.map(async (item) => {
          try {
            const itemRes = await fetchWithTimeout(item.href, { credentials: 'include' }, 10000);
            if (itemRes.ok) {
              const itemHtml = await itemRes.text();
              const itemDoc = parser.parseFromString(cleanHtmlForParser(itemHtml), 'text/html');

              let dStr = '';
              let sStr = item.statusText;

              const tableRows = itemDoc.querySelectorAll('table.generaltable tr, table.submissionstatustable tr, table tr');
              for (const tr of Array.from(tableRows)) {
                const header = (tr.querySelector('th, td:first-child')?.textContent || '').trim();
                const value = (tr.querySelector('td:last-child')?.textContent || '').trim();
                if (/due date|tarikh akhir|closing date|closes|tarikh tutup/i.test(header) && value) {
                  dStr = value;
                } else if (/submission status|status penghantaran|grading status/i.test(header) && value) {
                  sStr = value;
                }
              }

              if (!dStr) {
                const infoBox = itemDoc.querySelector('.quizinfo, [data-region="activity-dates"], .activity-information, .activity-dates');
                if (infoBox) {
                  const m = (infoBox.textContent || '').match(/(?:close|closed|due|tutup|akhir)[^:\d]*[:\s]+([^\n\r]+)/i);
                  if (m) dStr = m[1].trim();
                }
              }

              let contentHtml = '';
              let contentText = '';
              const introEl = itemDoc.querySelector('#intro, .quizinfo, [data-region="activity-information"], .generalbox');
              if (introEl) {
                const clone = introEl.cloneNode(true);
                clone.querySelectorAll('.accesshide, .sr-only, input, label[for*="activity-select"], a[href*="#maincontent"], .activity-actions').forEach(el => el.remove());
                contentText = (typeof extractTextWithLineBreaks === 'function' ? extractTextWithLineBreaks(clone) : (clone.innerText || clone.textContent || '')).trim();
                contentHtml = clone.innerHTML.trim();
              }
              const parsedExam = contentText ? (typeof parseStructuredTestDetails === 'function' ? parseStructuredTestDetails(contentText, item.title) : null) : null;

              const parsedMeta = calculateAssignmentTiming(dStr, sStr, now, courseName);
              if (isPastSemesterStale(parsedMeta.dueDate, item.title, now, courseName)) {
                logDiag('Sync:Assign', `[${courseCode || courseId}] ⏭ Skipping stale detail item "${item.title}"`);
                return;
              }
              assignments.push({
                id: `assign_${courseId}_${item.itemId}`,
                courseId,
                courseCode,
                courseName,
                title: item.title,
                url: item.href,
                contentHtml: contentHtml || undefined,
                contentText: contentText || undefined,
                parsedExam: parsedExam || undefined,
                dueDateStr: dStr || 'No deadline',
                dueDate: parsedMeta.dueDate,
                statusText: sStr,
                isSubmitted: parsedMeta.isSubmitted,
                isOverdue: parsedMeta.isOverdue,
                isDueSoon: parsedMeta.isDueSoon,
                timeRemaining: parsedMeta.timeRemaining,
                badgeClass: parsedMeta.badgeClass,
                badgeLabel: parsedMeta.badgeLabel
              });
              logDiag('Sync:Assign', `[${courseCode || courseId}] Detail page item "${item.title}" -> Due: "${dStr || 'None'}", Parsed: ${parsedMeta.dueDate ? formatDateKey(parsedMeta.dueDate) : 'None'}`);
            }
          } catch (itemErr) {
            console.log(`[SPeCTRUM Pro] Assignment detail note:`, itemErr?.message || itemErr);
          }
        }));
      }

      // Scan embedded test / exam notices in course labels / summary blocks (e.g. TEST 1 (25%))
      const labelEls = doc.querySelectorAll('.activity.label, li.label, .modtype_label, div[data-activityname*="label"], .modtype_label .activity-item, li[data-for="cmitem"].modtype_label, li[data-for="cmitem"].label');
      for (const lbl of Array.from(labelEls)) {
        // Target content container to avoid Moodle bulk edit checkboxes, accessibility skip links, etc.
        const contentEl = lbl.querySelector('.contentwithoutlink, .activity-description, .no-overflow') || lbl;
        const clone = contentEl.cloneNode(true);
        // Clean out accessibility text, screen reader skip links, bulk edit checkboxes
        clone.querySelectorAll('.accesshide, .sr-only, input, label[for*="activity-select"], a[href*="#maincontent"], .activity-actions').forEach(el => el.remove());

        const text = (typeof extractTextWithLineBreaks === 'function' ? extractTextWithLineBreaks(clone) : (clone.innerText || clone.textContent || '')).trim();
        if (!text || text.length < 15) continue;
        const examInfo = extractExamDetails('', text, now);
        if (examInfo && !examInfo.stale) {
          const firstLine = text.split(/\r?\n/)[0].replace(/^(?:Select activity|Bulk edit|Activity)\s+/i, '').replace(/[:\-_]+$/, '').trim();
          const lblTitle = firstLine.length > 5 && firstLine.length < 80 ? firstLine : 'Upcoming Test / Exam';
          const moduleAnchor = findCourseModuleAnchor(lbl, doc, lblTitle);
          const lblCleanId = lblTitle.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30);
          const uniqueId = `lbl_${moduleAnchor || lbl.getAttribute('id') || lblCleanId}`;
          if (seenAssignIds.has(uniqueId)) continue;
          seenAssignIds.add(uniqueId);

          const parsedMeta = calculateAssignmentTiming(`${examInfo.extractedDateStr} ${examInfo.extractedTimeStr}`.trim(), 'Upcoming Test', now, courseName);
          if (isPastSemesterStale(parsedMeta.dueDate, lblTitle, now, courseName)) continue;

          const itemUrl = moduleAnchor 
            ? `${origin}/course/view.php?id=${courseId}#${moduleAnchor}`
            : `${origin}/course/view.php?id=${courseId}`;

          const parsedExam = typeof parseStructuredTestDetails === 'function' ? parseStructuredTestDetails(text, lblTitle) : null;

          assignments.push({
            id: `label_exam_${courseId}_${uniqueId}`,
            courseId,
            courseCode,
            courseName,
            title: lblTitle,
            url: itemUrl,
            moduleAnchor: moduleAnchor || '',
            isNotice: true,
            isTestNotice: true,
            contentHtml: clone.innerHTML,
            contentText: text,
            parsedExam: parsedExam,
            dueDateStr: `${examInfo.extractedDateStr} ${examInfo.extractedTimeStr}`.trim(),
            dueDate: examInfo.parsedDate,
            statusText: 'Upcoming Test',
            isSubmitted: false,
            isOverdue: examInfo.parsedDate.getTime() < now.getTime(),
            isDueSoon: (examInfo.parsedDate.getTime() - now.getTime()) <= 72 * 3600 * 1000 && examInfo.parsedDate.getTime() >= now.getTime(),
            timeRemaining: parsedMeta.timeRemaining,
            badgeClass: 'badge-due-warning',
            badgeLabel: '📝 Test'
          });
          logDiag('Sync:Assign', `[${courseCode || courseId}] 🎯 Discovered embedded test notice: "${lblTitle}" on ${examInfo.extractedDateStr} -> ${itemUrl}`);
        }
      }

      let occPaths = new Map();
      let occSpill = new Set();
      if (assignments.length > 0) {
        try {
          let occDoc = doc;
          if (doc.querySelector('li.section.course-section.section-summary, section.course-section.section-summary')) {
            occDoc = parser.parseFromString(`<base href="${origin}/">${cleanHtml}`, 'text/html');
            const filled = await expandSummarySections(occDoc, origin, parser, courseCode || courseId);
            logDiag('Sync:Assign', `[${courseCode || courseId}] Filled ${filled} one-page sections for OCC matching`);
          }
          const mods = readCoursePageModules(occDoc, courseId);
          occPaths = OccRanges.sections(mods, SectionOcc.paths(mods));
          occSpill = OccRanges.spilled(mods);
        } catch (e) {
          occPaths = new Map();
          occSpill = new Set();
        }
      }

      // Attach the OCC range section path to every item found on this course page
      for (const item of assignments) {
        let cmid = 0;
        const anchorM = String(item.moduleAnchor || '').match(/module-(\d+)/) || String(item.url || '').match(/#module-(\d+)/);
        if (anchorM) cmid = Number(anchorM[1]);
        if (!cmid && !/\/course\/view\.php/.test(String(item.url || ''))) {
          const idM = String(item.url || '').match(/[?&]id=(\d+)/);
          if (idM) cmid = Number(idM[1]);
        }
        if (cmid > 0) {
          item.occSection = occPaths.has(cmid) ? occPaths.get(cmid) : '';
          item.occSpill = occSpill.has(cmid);
        } else {
          item.occSection = '';
          item.occSpill = false;
        }
      }
    }
  } catch (err) {
    console.log(`[SPeCTRUM Pro] Course view assignments note for course ${courseId}:`, err);
  }

  return assignments;
}

// Finds the Moodle module anchor (#module-XXXXX) for a course element or label
function findCourseModuleAnchor(el, doc, title = '') {
  if (!el) return '';
  // 1. Direct ID on the element
  if (el.id && /^module-\d+/i.test(el.id)) return el.id;

  // 2. Closest parent module container (Moodle uses <li class="activity label" id="module-1149921">)
  const parentMod = el.closest ? el.closest('[id^="module-"]') : null;
  if (parentMod && parentMod.id) return parentMod.id;

  // 3. data-id or data-cmid on element or its closest activity container
  const dataId = (el.getAttribute && el.getAttribute('data-id')) || 
                 (el.closest && el.closest('[data-id]')?.getAttribute('data-id'));
  if (dataId && /^\d+$/.test(dataId)) return `module-${dataId}`;

  const cmId = (el.getAttribute && el.getAttribute('data-cmid')) || 
               (el.closest && el.closest('[data-cmid]')?.getAttribute('data-cmid'));
  if (cmId && /^\d+$/.test(cmId)) return `module-${cmId}`;

  // 4. Child or internal elements with id/name/href matching module-XXXX
  if (el.querySelector) {
    const internalEl = el.querySelector('[id^="module-"], a[href*="#module-"], a[name^="module-"]');
    if (internalEl) {
      if (internalEl.id && /^module-\d+/i.test(internalEl.id)) return internalEl.id;
      const nameAttr = internalEl.getAttribute('name');
      if (nameAttr && /^module-\d+/i.test(nameAttr)) return nameAttr;
      const hrefAttr = internalEl.getAttribute('href') || '';
      const m = hrefAttr.match(/#(module-\d+)/i);
      if (m) return m[1];
    }
  }

  // 5. Match against Moodle 4 course index links in the sidebar
  if (doc && title && doc.querySelectorAll) {
    const cleanT = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanT.length >= 3) {
      const indexLinks = doc.querySelectorAll('.courseindex-link, [data-for="cm_name"], a[href*="#module-"]');
      for (const link of Array.from(indexLinks)) {
        const linkText = (link.textContent || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (linkText && (linkText.includes(cleanT) || cleanT.includes(linkText) || (cleanT.startsWith('test') && linkText.startsWith('test')))) {
          const href = link.getAttribute('href') || '';
          const m = href.match(/#(module-\d+)/i);
          if (m) return m[1];
          const lDataId = link.getAttribute('data-id') || (link.closest && link.closest('[data-id]')?.getAttribute('data-id'));
          if (lDataId) return `module-${lDataId}`;
        }
      }
    }
  }

  // 6. Search for any activity element in doc whose text matches title
  if (doc && title && doc.querySelectorAll) {
    const cleanT = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanT.length >= 3) {
      const candidates = doc.querySelectorAll('.activity, li.label, .modtype_label, .activity-item, li[data-for="cmitem"]');
      for (const act of Array.from(candidates)) {
        const actText = (act.textContent || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (actText.includes(cleanT)) {
          const mId = act.id || act.closest?.('[id^="module-"]')?.id;
          if (mId && /^module-\d+/i.test(mId)) return mId;
          const dId = act.getAttribute('data-id') || act.closest?.('[data-id]')?.getAttribute('data-id');
          if (dId && /^\d+$/.test(dId)) return `module-${dId}`;
          const cId = act.getAttribute('data-cmid') || act.closest?.('[data-cmid]')?.getAttribute('data-cmid');
          if (cId && /^\d+$/.test(cId)) return `module-${cId}`;
        }
      }
    }
  }

  // 7. Fallback: closest section container
  const parentSec = el.closest ? el.closest('[id^="section-"]') : null;
  if (parentSec && parentSec.id) return parentSec.id;

  return '';
}
