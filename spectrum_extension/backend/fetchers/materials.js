
// 2. Direct Course Materials Fetcher
async function fetchCourseMaterialsDirectly(courseId, allowedExts, materialsOnly) {
  try {
    const defaultExts = ['.pdf', '.pptx', '.zip', '.docx', '.xlsx', '.doc', '.ppt', '.txt'];
    const exts = (Array.isArray(allowedExts) && allowedExts.length > 0) ? allowedExts : defaultExts;
    const origin = SPECTRUM_ORIGIN;
    const url = `${origin}/course/view.php?id=${courseId}`;
    const res = await fetchWithTimeout(url, { credentials: 'include' }, 12000);
    if (!res.ok || res.url.includes('/login/')) return [];

    const html = await res.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<base href="${origin}/">${html}`, 'text/html');

    const materials = [];
    const seenUrls = new Set();
    const candidateSections = Array.from(doc.querySelectorAll('li.section, section.course-section, .course-content ul.topics > li, .course-content ul.weeks > li, .section.main'));
    // Filter to retain only top-level section containers (ensures no parent wrapper contains another matched element)
    const sectionEls = candidateSections.filter(el => !candidateSections.some(other => other !== el && other.contains(el)));

    function extractFromContainer(container, sectionTitle) {
      const links = container.querySelectorAll('a[href]');
      for (const a of links) {
        const href = a.href;
        if (!href || href.startsWith('javascript:') || href.startsWith('#')) continue;

        let type = 'unknown';
        const lower = href.toLowerCase();

        if (lower.includes('/mod/resource/view.php')) {
          type = 'resource';
        } else if (lower.includes('/mod/folder/view.php')) {
          type = 'folder';
        } else if (lower.includes('/pluginfile.php/')) {
          type = 'file';
        } else if (!materialsOnly && lower.includes('/mod/assign/view.php')) {
          type = 'assign';
        } else {
          const hasExt = exts.some(ext => lower.endsWith(ext) || lower.includes(ext + '?'));
          if (hasExt) type = 'direct_file';
        }

        if (type === 'unknown') continue;

        let title = '';
        const instanceEl = a.querySelector('.instancename');
        if (instanceEl) {
          const clone = instanceEl.cloneNode(true);
          clone.querySelectorAll('.accesshide').forEach(el => el.remove());
          title = (clone.innerText || clone.textContent || '').trim();
        }
        if (!title) title = (a.innerText || a.textContent || '').trim();
        if (!title) title = a.getAttribute('title') || 'Resource';

        title = title.replace(/[\r\n\t]+/g, ' ').trim();

        const parentActivity = a.closest('.activity, li.activity, .activityinstance, .activity-item, .modtype_resource') || a.parentElement;
        const iconImg = a.querySelector('img') || parentActivity?.querySelector('img.activityicon, img.icon, .activityiconcontainer img, img');
        const imgSrc = iconImg ? (iconImg.getAttribute('src') || iconImg.src || '') : '';
        const imgAlt = iconImg ? (iconImg.getAttribute('alt') || iconImg.alt || '') : '';
        const accessHideText = Array.from(a.querySelectorAll('.accesshide')).map(el => el.textContent || '').join(' ');
        const detailsEl = parentActivity?.querySelector('.resourcelinkdetails, .activity-information, [data-region="activity-information"], .activity-altcontent');
        const detailsText = detailsEl ? (detailsEl.textContent || '') : '';
        const linkTitle = a.getAttribute('title') || '';
        const linkAria = a.getAttribute('aria-label') || '';
        const typeHint = `${imgSrc} ${imgAlt} ${accessHideText} ${detailsText} ${linkTitle} ${linkAria}`.trim();

        if (!seenUrls.has(href)) {
          seenUrls.add(href);
          materials.push({
            title,
            url: href,
            type,
            typeHint,
            section: sectionTitle
          });
        }
      }
    }

    if (sectionEls.length > 0) {
      sectionEls.forEach(sec => {
        let secTitle = 'General';
        // First priority: link inside section header (cleanest in Moodle 4)
        const linkEl = sec.querySelector('.sectionname a, .section-title a, [data-for="section_title"] a, .contentheader h3 a');
        if (linkEl && linkEl.textContent && linkEl.textContent.trim()) {
          secTitle = cleanSectionTitle(linkEl.textContent);
        } else {
          const titleEl = sec.querySelector('.sectionname, h3.sectionname, h4.sectionname, .section-title, .contentheader h3, [data-for="section_title"]');
          if (titleEl) {
            const clone = titleEl.cloneNode(true);
            clone.querySelectorAll('.accesshide, button, input, .sr-only, .dropdown, svg, .badge').forEach(el => el.remove());
            secTitle = cleanSectionTitle(clone.innerText || clone.textContent);
          } else {
            const ariaLabel = sec.getAttribute('aria-label');
            if (ariaLabel && ariaLabel.trim()) secTitle = cleanSectionTitle(ariaLabel);
          }
        }
        extractFromContainer(sec, secTitle);
      });
    } else {
      extractFromContainer(doc.body, 'General');
    }

    // Multi-Section & Occurrence Deep Discovery:
    // If the course is configured with "One section per page" (e.g. GIG1003) or sections are linked via course index / navigation,
    // crawl the remaining sections so materials behind occurrences and sub-sections are not missed.
    const subSectionUrls = new Map();
    const navLinks = Array.from(doc.querySelectorAll('a[href*="/course/view.php"]'));
    navLinks.forEach(a => {
      const rawHref = a.getAttribute('href') || a.href || '';
      if (!rawHref.includes(`id=${courseId}`)) return;
      const secMatch = rawHref.match(/[?&](section=(\d+)|sectionid=(\d+))/i);
      if (secMatch) {
        const secParam = secMatch[1];
        if (secParam.toLowerCase() === 'section=0') return; // already parsed above

        if (!subSectionUrls.has(secParam)) {
          let sTitle = (a.innerText || a.textContent || '').trim();
          if (!sTitle || /^\d+$/.test(sTitle)) {
            sTitle = a.getAttribute('aria-label') || a.getAttribute('title') || `Section ${secMatch[2] || secMatch[3]}`;
          }
          const absUrl = new URL(rawHref, origin).href;
          subSectionUrls.set(secParam, { url: absUrl, title: cleanSectionTitle(sTitle) });
        }
      }
    });

    if (subSectionUrls.size > 0) {
      const secEntries = Array.from(subSectionUrls.values()).slice(0, 30);
      const batchSize = 4;
      for (let i = 0; i < secEntries.length; i += batchSize) {
        const batch = secEntries.slice(i, i + batchSize);
        await Promise.all(batch.map(async (secInfo) => {
          try {
            const secRes = await fetchWithTimeout(secInfo.url, { credentials: 'include' }, 10000);
            if (!secRes || !secRes.ok || secRes.url.includes('/login/')) return;
            const secHtml = await secRes.text();
            const secDoc = parser.parseFromString(`<base href="${origin}/">${secHtml}`, 'text/html');

            const pageSecTitleEl = secDoc.querySelector('.sectionname, .page-header-headings h1, h2.sectionname, [data-for="section_title"]');
            const pageTitle = pageSecTitleEl ? cleanSectionTitle(pageSecTitleEl.innerText || pageSecTitleEl.textContent) : '';
            const finalTitle = pageTitle || secInfo.title;

            const subCandidateSections = Array.from(secDoc.querySelectorAll('li.section, section.course-section, .course-content ul.topics > li, .course-content ul.weeks > li, .section.main'));
            if (subCandidateSections.length > 0) {
              subCandidateSections.forEach(sSec => {
                extractFromContainer(sSec, finalTitle);
              });
            } else {
              const mainSecContainer = secDoc.querySelector('#region-main, [role="main"]') || secDoc.body;
              extractFromContainer(mainSecContainer, finalTitle);
            }
          } catch (secErr) {
            console.warn(`[SPeCTRUM Pro] Failed to crawl sub-section ${secInfo.url}:`, secErr);
          }
        }));
      }
    }

    return materials;
  } catch (err) {
    console.log(`Course materials error for ${courseId}:`, err?.message || err);
    return [];
  }
}
