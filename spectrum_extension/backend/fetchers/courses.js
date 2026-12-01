// ========================================================
// Direct Extension Fetchers (Manifest V3 with Host Permissions)
// Runs directly inside extension with session cookies,
// completely independent of open tabs or tab state.
// ========================================================

const SPECTRUM_ORIGIN = 'https://spectrum.um.edu.my';

// 1. Direct Enrolled Courses Fetcher
async function fetchEnrolledCoursesDirectly() {
  const origin = SPECTRUM_ORIGIN;
  const parser = new DOMParser();
  const results = [];
  const seen = new Set();

  try {
    const res = await fetchWithTimeout(`${origin}/my/courses.php`, { credentials: 'include', redirect: 'manual' }, 12000);
    if (!res || res.type === 'opaqueredirect' || !res.ok || (res.url && res.url.includes('/login/'))) {
      return { loggedIn: false, courses: [] };
    }

    const html = await res.text();

    // 1. Extract sesskey and userId from HTML for Moodle AJAX
    let sesskey = '';
    const sessMatch = html.match(/"sesskey":"([^"]+)"/) || html.match(/sesskey=([a-zA-Z0-9]+)/);
    if (sessMatch) sesskey = sessMatch[1];

    let userId = 0;
    const userMatch = html.match(/"userId":(\d+)/i) || html.match(/"userid":(\d+)/i);
    if (userMatch) userId = parseInt(userMatch[1], 10);

    let userName = '';
    const nameMatch = html.match(/class="[^"]*usertext[^"]*"[^>]*>([^<]+)<\/span>/i) || html.match(/"userfullname":"([^"]+)"/);
    if (nameMatch) userName = nameMatch[1].trim();

    // Try Moodle timeline AJAX service
    if (sesskey) {
      try {
        const ajaxRes = await fetchWithTimeout(`${origin}/lib/ajax/service.php?sesskey=${sesskey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([
            {
              index: 0,
              methodname: 'core_course_get_enrolled_courses_by_timeline_classification',
              args: { classification: 'inprogress', limit: 0, offset: 0, sort: 'fullname' }
            },
            {
              index: 1,
              methodname: 'core_course_get_enrolled_courses_by_timeline_classification',
              args: { classification: 'all', limit: 0, offset: 0, sort: 'fullname' }
            },
            {
              index: 2,
              methodname: 'core_enrol_get_users_courses',
              args: { userid: userId || 0 }
            },
            {
              index: 3,
              methodname: 'core_course_get_enrolled_courses_by_timeline_classification',
              args: { classification: 'future', limit: 0, offset: 0, sort: 'fullname' }
            }
          ]),
          credentials: 'include'
        });

        if (ajaxRes.ok) {
          const data = await ajaxRes.json();
          const inProgressList = (data[0] && data[0].data && Array.isArray(data[0].data.courses)) ? data[0].data.courses : [];
          const allList = (data[1] && data[1].data && Array.isArray(data[1].data.courses)) ? data[1].data.courses : [];
          const userList = (data[2] && data[2].data && Array.isArray(data[2].data)) ? data[2].data : [];
          const futureList = (data[3] && data[3].data && Array.isArray(data[3].data.courses)) ? data[3].data.courses : [];

          const inProgressIds = new Set(inProgressList.map(c => String(c.id)));
          const futureIds = new Set(futureList.map(c => String(c.id)));

          [...inProgressList, ...futureList, ...allList, ...userList].forEach(c => {
            const id = String(c.id);
            if (id && id !== '1' && /^\d+$/.test(id) && !seen.has(id)) {
              seen.add(id);
              const isInProgress = inProgressIds.has(id) || futureIds.has(id);
              const enddate = c.enddate ? Number(c.enddate) : 0;
              const startdate = c.startdate ? Number(c.startdate) : 0;
              const isPast = !isInProgress && enddate > 0 && (enddate * 1000 < Date.now());

              const rawName = (c.fullname || c.shortname || `Course ${id}`).replace(/[\r\n\t]+/g, ' ').replace(/^Course name\s*/i, '').trim();

              results.push({
                id: id,
                name: rawName,
                url: c.viewurl || `${origin}/course/view.php?id=${id}`,
                isInProgress,
                isPast,
                enddate,
                startdate
              });
            }
          });
        }
      } catch (e) {
        console.log('Moodle AJAX courses fetch note:', e?.message || e);
      }
    }

    // Fallback: Parse course cards directly from HTML
    if (results.length === 0) {
      const doc = parser.parseFromString(`<base href="${origin}/">${html}`, 'text/html');
      const candidateLinks = Array.from(doc.querySelectorAll('a[href*="/course/view.php?id="]'));
      for (const a of candidateLinks) {
        const match = a.href.match(/id=(\d+)/);
        if (!match) continue;
        const id = match[1];
        if (id === '1' || seen.has(id)) continue;

        let name = '';
        const card = a.closest('.dashboard-card, .coursebox, .card');
        if (card) {
          const titleEl = card.querySelector('.coursename, .course-name, .card-title, h3, h4, h5');
          if (titleEl) name = (titleEl.innerText || titleEl.textContent || '').trim();
        }
        if (!name) name = (a.innerText || a.textContent || '').trim();
        name = name.replace(/^Course name\s*/i, '').trim();
        if (!name || /view course/i.test(name)) name = `Course ${id}`;

        seen.add(id);
        results.push({ id, name, url: a.href, isInProgress: true, isPast: false });
      }
    }

    const sorted = results.sort((a, b) => a.name.localeCompare(b.name));
    return { loggedIn: true, courses: sorted, allCourses: sorted, sesskey, userId, userName };
  } catch (err) {
    console.log('[SPeCTRUM Pro] Enrolled courses fetch note:', err?.message || err);
    return { loggedIn: false, courses: [] };
  }
}

// ========================================================
// 1B. Automated Course OCC Group Discovery
// Resolves student's enrolled OCC groups automatically:
// Tier 1: Batched Moodle WebService AJAX (core_group_get_course_user_groups) - 1 request for all courses
// Tier 2: Direct Course User Profile (/user/view.php?id={uid}&course={cid}) - no search needed
// Tier 3: Participants Page Search (/user/index.php?id={cid}&search={name}) - targeted fallback
// ========================================================

function extractOccNumberFromGroupText(str) {
  if (!str || typeof str !== 'string') return null;
  const clean = str.trim();
  // 1. Explicit OCC matches: "OCC 1", "OCC01", "OCC-2", "OCC_3", "OCC4"
  const mOcc = clean.match(/\bOCC[-_\s]*0*(\d{1,2})\b/i);
  if (mOcc) return String(parseInt(mOcc[1], 10));

  // 2. Group / Kumpulan matches: "Group 1", "Kumpulan 02", "KUMP 3", "Grp 4"
  const mGrp = clean.match(/\b(?:group|kumpulan|kump|grp)[-_\s]*0*(\d{1,2})\b/i);
  if (mGrp) return String(parseInt(mGrp[1], 10));

  // 3. Fallback: If string contains "OCC" anywhere with numbers
  if (/occ/i.test(clean)) {
    const mNum = clean.match(/\d+/);
    if (mNum) return String(parseInt(mNum[0], 10));
  }
  return null;
}

async function fetchUserCourseOccs(courses, options = {}) {
  const origin = SPECTRUM_ORIGIN;
  const parser = new DOMParser();
  const results = {}; // courseId -> occ string (e.g. "1")
  if (!Array.isArray(courses) || courses.length === 0) return results;

  let sesskey = options.sesskey || '';
  let userId = options.userId || 0;
  let userName = options.userName || '';

  // 1. Ensure we have sesskey, userId, and userName from /my/courses.php if not provided
  if (!sesskey || !userId || !userName) {
    try {
      const res = await fetchWithTimeout(`${origin}/my/courses.php`, { credentials: 'include', redirect: 'manual' }, 8000);
      if (res && res.type !== 'opaqueredirect' && res.ok && (!res.url || !res.url.includes('/login/'))) {
        const html = await res.text();
        if (!sesskey) {
          const sMatch = html.match(/"sesskey":"([^"]+)"/) || html.match(/sesskey=([a-zA-Z0-9]+)/);
          if (sMatch) sesskey = sMatch[1];
        }
        if (!userId) {
          const uMatch = html.match(/"userId":(\d+)/i) || html.match(/"userid":(\d+)/i);
          if (uMatch) userId = parseInt(uMatch[1], 10);
        }
        if (!userName) {
          const nMatch = html.match(/class="[^"]*usertext[^"]*"[^>]*>([^<]+)<\/span>/i) ||
                        html.match(/"userfullname":"([^"]+)"/);
          if (nMatch) userName = nMatch[1].trim();
        }
      }
    } catch (e) {
      console.log('[OCC:Discovery] Note fetching user session:', e?.message || e);
    }
  }

  const pendingCourses = courses.filter(c => c && c.id && /^\d+$/.test(String(c.id)));
  if (pendingCourses.length === 0) return results;

  // -------------------------------------------------------------
  // TIER 1: Batched Moodle AJAX Service (core_group_get_course_user_groups)
  // 1 single HTTP request queries ALL courses simultaneously!
  // -------------------------------------------------------------
  if (sesskey && userId) {
    try {
      const requests = pendingCourses.map((c, idx) => ({
        index: idx,
        methodname: 'core_group_get_course_user_groups',
        args: {
          courseid: parseInt(c.id, 10),
          userid: parseInt(userId, 10)
        }
      }));

      const ajaxRes = await fetchWithTimeout(`${origin}/lib/ajax/service.php?sesskey=${sesskey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requests),
        credentials: 'include'
      }, 10000);

      if (ajaxRes.ok) {
        const data = await ajaxRes.json();
        if (Array.isArray(data)) {
          data.forEach((item, idx) => {
            const course = pendingCourses[idx];
            if (!course) return;
            const groups = item?.data?.groups;
            if (Array.isArray(groups) && groups.length > 0) {
              for (const g of groups) {
                const num = extractOccNumberFromGroupText(g.name);
                if (num) {
                  results[String(course.id)] = num;
                  break;
                }
              }
            }
          });
        }
      }
    } catch (e) {
      console.log('[OCC:Discovery] Tier 1 AJAX note:', e?.message || e);
    }
  }

  // -------------------------------------------------------------
  // TIER 2: Direct Course User Profile (/user/view.php?id={uid}&course={cid})
  // For any courses still unresolved, fetch the user's course profile card
  // -------------------------------------------------------------
  const remainingTier2 = pendingCourses.filter(c => !results[String(c.id)]);
  if (remainingTier2.length > 0 && userId) {
    const chunkSize = 4;
    for (let i = 0; i < remainingTier2.length; i += chunkSize) {
      const chunk = remainingTier2.slice(i, i + chunkSize);
      await Promise.all(chunk.map(async (course) => {
        try {
          const profileUrl = `${origin}/user/view.php?id=${userId}&course=${course.id}`;
          const res = await fetchWithTimeout(profileUrl, { credentials: 'include' }, 8000);
          if (res.ok && !res.url.includes('/login/')) {
            const html = await res.text();
            const doc = parser.parseFromString(html, 'text/html');
            const labelNodes = Array.from(doc.querySelectorAll('dt, th, .label, .contentnode strong'));
            for (const lbl of labelNodes) {
              if (/groups?|kumpulan/i.test(lbl.textContent || '')) {
                const valueEl = lbl.nextElementSibling || lbl.closest('dl, tr, div')?.querySelector('dd, td, .content');
                if (valueEl) {
                  const num = extractOccNumberFromGroupText(valueEl.textContent || '');
                  if (num) {
                    results[String(course.id)] = num;
                    return;
                  }
                }
              }
            }
          }
        } catch (e) {
          console.log(`[OCC:Discovery] Tier 2 profile note for course ${course.id}:`, e?.message || e);
        }
      }));
    }
  }

  // -------------------------------------------------------------
  // TIER 3: Participants Page Search (/user/index.php?id={cid}&search={name})
  // Resilient fallback: search participants by user's name
  // -------------------------------------------------------------
  const remainingTier3 = pendingCourses.filter(c => !results[String(c.id)]);
  if (remainingTier3.length > 0 && userName) {
    const searchKw = userName.split(/\s+/).slice(0, 2).join(' ');
    const chunkSize = 3;
    for (let i = 0; i < remainingTier3.length; i += chunkSize) {
      const chunk = remainingTier3.slice(i, i + chunkSize);
      await Promise.all(chunk.map(async (course) => {
        try {
          const partUrl = `${origin}/user/index.php?id=${course.id}&search=${encodeURIComponent(searchKw)}`;
          const res = await fetchWithTimeout(partUrl, { credentials: 'include' }, 8000);
          if (res.ok && !res.url.includes('/login/')) {
            const html = await res.text();
            const doc = parser.parseFromString(html, 'text/html');
            let targetTr = null;
            if (userId) {
              targetTr = doc.querySelector(`tr[data-uid="${userId}"], a[href*="id=${userId}"]`)?.closest('tr');
            }
            if (!targetTr) {
              const rows = Array.from(doc.querySelectorAll('tbody tr, table tr'));
              targetTr = rows.find(r => r.textContent.toLowerCase().includes(userName.toLowerCase()));
            }

            if (targetTr) {
              const groupCell = targetTr.querySelector('.groups, td[class*="group"], td.c4, td.c3');
              if (groupCell) {
                const num = extractOccNumberFromGroupText(groupCell.textContent || '');
                if (num) {
                  results[String(course.id)] = num;
                  return;
                }
              }
            }
          }
        } catch (e) {
          console.log(`[OCC:Discovery] Tier 3 search note for course ${course.id}:`, e?.message || e);
        }
      }));
    }
  }

  return results;
}
