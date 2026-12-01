
// 3. Direct Course Announcements Fetcher (Supports multi-forum scanning & embedded exam announcements)
async function fetchCourseAnnouncements(courseId, courseCode, courseName, minTimestamp = 0) {
  const announcements = [];
  const origin = SPECTRUM_ORIGIN;
  const parser = new DOMParser();
  const now = new Date();

  try {
    const courseRes = await fetchWithTimeout(`${origin}/course/view.php?id=${courseId}`, { credentials: 'include' }, 12000);
    if (!courseRes.ok || courseRes.url.includes('/login/') || courseRes.url.includes('microsoftonline.com')) return [];

    const courseHtml = await courseRes.text();
    const courseDoc = parser.parseFromString(`<base href="${origin}/">${courseHtml}`, 'text/html');

    // Find all forum / announcement links (e.g. Announcements forum, Week 7 Mid Sem Exam forum)
    const allLinks = Array.from(courseDoc.querySelectorAll('a[href*="/mod/forum/view.php?id="]'));
    const forumUrlsToScan = [];
    const seenForumIds = new Set();

    for (const a of allLinks) {
      let href = a.getAttribute('href') || a.href;
      if (href.startsWith('/')) href = `${origin}${href}`;
      const fMatch = href.match(/id=(\d+)/);
      const fId = fMatch ? fMatch[1] : href;
      if (seenForumIds.has(fId)) continue;

      const text = (a.innerText || a.getAttribute('title') || '').trim();
      if (/announcement|pengumuman|news|notis|makluman|exam|peperiksaan|mid[\s-]?sem|test|ujian|assessment/i.test(text)) {
        seenForumIds.add(fId);
        forumUrlsToScan.push({ url: href, name: text });
      }
    }

    if (forumUrlsToScan.length === 0 && allLinks.length > 0) {
      let firstHref = allLinks[0].getAttribute('href') || allLinks[0].href;
      if (firstHref.startsWith('/')) firstHref = `${origin}${firstHref}`;
      forumUrlsToScan.push({ url: firstHref, name: 'Announcements' });
    }

    // Limit to scanning at most 4 forums per course to keep network fast
    const targetForums = forumUrlsToScan.slice(0, 4);

    for (const fItem of targetForums) {
      try {
        const forumRes = await fetchWithTimeout(fItem.url, { credentials: 'include' }, 10000);
        if (!forumRes.ok) continue;

        const forumHtml = await forumRes.text();
        const forumDoc = parser.parseFromString(`<base href="${origin}/">${forumHtml}`, 'text/html');

        const discussLinks = Array.from(forumDoc.querySelectorAll('a[href*="/mod/forum/discuss.php?d="]'));
        const seenDiscussions = new Set();

        for (const link of discussLinks) {
          const href = link.href;
          const dMatch = href.match(/d=(\d+)/);
          const discussionId = dMatch ? dMatch[1] : href;
          if (seenDiscussions.has(discussionId)) continue;
          seenDiscussions.add(discussionId);

          const title = (link.innerText || link.getAttribute('title') || '').trim();
          if (!title) continue;

          const container = link.closest('tr, .discussion, [data-region="discussion-list-item"], .forumpost, li') || link.parentElement;

          let author = 'Lecturer';
          let dateStr = 'Recent';
          let timestamp = Date.now();
          let isUnread = false;

          if (container) {
            const authorEl = container.querySelector('.author, [data-region="author-name"], td.author, .userpicture + a');
            if (authorEl && authorEl.innerText.trim()) author = authorEl.innerText.trim();

            const timeEl = container.querySelector('time, [data-region="post-date"], td.lastpost, .created');
            if (timeEl) {
              dateStr = (timeEl.innerText || timeEl.getAttribute('title') || '').trim();
              const datetimeAttr = timeEl.getAttribute('datetime');
              const parsed = Date.parse(datetimeAttr || dateStr);
              if (!isNaN(parsed)) timestamp = parsed;
            }

            isUnread = container.querySelector('.unread, .badge-unread, [data-region="unread-count"]') != null;
          }

          // Filter out stale announcements (> 120 days old or past minTimestamp)
          if (minTimestamp && timestamp < minTimestamp) continue;
          if ((now.getTime() - timestamp) > 120 * 24 * 3600 * 1000) continue;

          // Check if announcement or title carries an exam / test notice
          let isExamNotice = false;
          let examDate = null;
          let examTimeStr = '';
          const examDetails = extractExamDetails(title, '', now);
          if (examDetails && !examDetails.stale) {
            isExamNotice = true;
            examDate = examDetails.parsedDate;
            examTimeStr = examDetails.extractedTimeStr;
          }

          announcements.push({
            id: `ann_${courseId}_${discussionId}`,
            courseId,
            courseCode,
            courseName,
            title,
            discussUrl: href,
            discussionId,
            author,
            dateStr,
            timestamp,
            preview: '',
            unread: isUnread,
            isExamNotice,
            examDate,
            examTimeStr
          });
        }
      } catch (fErr) {
        console.log(`[SPeCTRUM Pro] Note reading forum ${fItem.url}:`, fErr?.message || fErr);
      }
    }
  } catch (err) {
    console.log(`[SPeCTRUM Pro] Failed fetching announcements for course ${courseId}:`, err);
  }

  return announcements;
}
