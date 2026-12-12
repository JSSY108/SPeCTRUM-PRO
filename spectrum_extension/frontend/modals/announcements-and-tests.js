// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  // Announcement Reader Modal (with Multi-Selector, Auto-Fallback & Universal Delegation)
  function findAnnouncementById(targetId, cardEl) {
    if (!targetId && !cardEl) return null;
    const cleanId = String(targetId || '').trim();

    // 1. Direct match on id or discussionId
    let found = announcementsData.find(a => a && (String(a.id) === cleanId || String(a.discussionId) === cleanId));
    if (found) return found;

    // 2. Fuzzy subpart match
    if (cleanId) {
      found = announcementsData.find(a => {
        if (!a) return false;
        const aid = String(a.id || '');
        const did = String(a.discussionId || '');
        return aid.endsWith(`_${cleanId}`) || cleanId.endsWith(`_${aid}`) ||
               aid.includes(cleanId) || cleanId.includes(aid) ||
               (did && cleanId.includes(did));
      });
      if (found) return found;
    }

    // 3. Fallback synthesis from DOM card attributes & text content
    if (cardEl) {
      const cardTitle = cardEl.querySelector('.card-bold-title')?.innerText?.trim() || '';
      const cardCourse = cardEl.querySelector('.card-course-code')?.innerText?.trim() || '';
      const cardCourseName = cardEl.querySelector('.card-course-name')?.innerText?.trim() || '';
      const cardAuthor = cardEl.querySelector('.card-meta-author')?.innerText?.replace(/^[^\w\s]+/, '').trim() || '';
      const cardPreview = cardEl.querySelector('.card-text-preview')?.innerText?.trim() || '';
      const cardDate = cardEl.querySelector('.wireframe-pill')?.innerText?.trim() || '';
      const storedId = cardEl.dataset.annId || cleanId;

      if (cardTitle) {
        found = announcementsData.find(a => a && a.title === cardTitle && (!cardCourse || a.courseCode === cardCourse));
        if (found) return found;
      }

      return {
        id: storedId || `ann_fallback_${Date.now()}`,
        title: cardTitle || 'Announcement',
        courseCode: cardCourse || 'NOTICE',
        courseName: cardCourseName || '',
        author: cardAuthor || 'Lecturer',
        dateStr: cardDate || '',
        preview: cardPreview || '',
        discussUrl: (storedId && storedId.match(/\d+/)) ? `https://spectrum.um.edu.my/mod/forum/discuss.php?d=${storedId.match(/\d+/)[0]}` : ''
      };
    }

    return null;
  }

  function handleOpenAnnouncement(targetId, cardEl) {
    const ann = findAnnouncementById(targetId, cardEl);
    if (ann) {
      openAnnouncementModal(ann);
    } else {
      console.warn('[SPeCTRUM Pro] Could not find announcement for ID:', targetId, cardEl);
    }
  }

  function findTestOrAssignmentById(id, cardEl) {
    if (!id && cardEl) {
      id = cardEl.dataset.assignId || cardEl.dataset.id || cardEl.dataset.testId;
    }
    if (!id) return null;
    const sId = String(id);
    let found = assignmentsData.find(a => 
      String(a.id) === sId ||
      String(a.id).endsWith(`_${sId}`) ||
      (a.url && a.url.includes(`id=${sId}`)) ||
      (a.moduleAnchor && a.moduleAnchor === sId)
    );
    if (!found && cardEl) {
      const cardTitle = cardEl.querySelector('.assign-title-text')?.textContent?.trim();
      const cardCourse = cardEl.querySelector('.assign-header-left')?.textContent?.split('/')[0]?.trim();
      if (cardTitle) {
        found = assignmentsData.find(a => (a.title && a.title.includes(cardTitle)) || (cardTitle.includes(a.title || '---')));
      }
      if (!found && cardTitle) {
        found = {
          id: sId,
          title: cardTitle,
          courseCode: cardCourse || 'TEST',
          url: cardEl.querySelector('a')?.href || 'https://spectrum.um.edu.my',
          dueDateStr: cardEl.querySelector('.assign-timestamp')?.textContent?.trim() || '',
          contentText: cardTitle
        };
      }
    }
    return found || null;
  }

  function popupParseStructuredTestDetails(rawText = '', title = '') {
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

  function buildTestMetaGridHtml(parsed) {
    if (!parsed) return '';
    const chips = [];
    if (parsed.date) chips.push(`<div class="test-meta-card"><span class="test-meta-label">${TEST_META_ICONS.date} DATE</span><span class="test-meta-val">${popupEscapeHtml(parsed.date)}</span></div>`);
    if (parsed.time) chips.push(`<div class="test-meta-card"><span class="test-meta-label">${TEST_META_ICONS.time} TIME</span><span class="test-meta-val">${popupEscapeHtml(parsed.time)}</span></div>`);
    if (parsed.duration) chips.push(`<div class="test-meta-card"><span class="test-meta-label">${TEST_META_ICONS.duration} DURATION</span><span class="test-meta-val">${popupEscapeHtml(parsed.duration)}</span></div>`);
    if (parsed.venue || parsed.platform) chips.push(`<div class="test-meta-card"><span class="test-meta-label">${TEST_META_ICONS.venue} VENUE / PLATFORM</span><span class="test-meta-val">${popupEscapeHtml(parsed.venue || parsed.platform)}</span></div>`);
    if (parsed.format) chips.push(`<div class="test-meta-card"><span class="test-meta-label">${TEST_META_ICONS.format} FORMAT</span><span class="test-meta-val">${popupEscapeHtml(parsed.format)}</span></div>`);
    if (parsed.topic) chips.push(`<div class="test-meta-card"><span class="test-meta-label">${TEST_META_ICONS.topic} TOPIC</span><span class="test-meta-val">${popupEscapeHtml(parsed.topic)}</span></div>`);
    if (parsed.weightage) chips.push(`<div class="test-meta-card"><span class="test-meta-label">${TEST_META_ICONS.weightage} WEIGHTAGE</span><span class="test-meta-val">${popupEscapeHtml(parsed.weightage)}</span></div>`);

    if (chips.length === 0) return '';
    return `<div class="test-meta-grid">${chips.join('')}</div>`;
  }

  function sanitizeNoticeHtml(html) {
    if (!html || typeof html !== 'string') return '';
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      // Strip out any potentially executable elements
      doc.querySelectorAll('script, iframe, object, embed, style, link, meta, form, input, button, textarea').forEach(el => el.remove());
      // Strip out inline on* event listeners and javascript: schemes
      doc.querySelectorAll('*').forEach(el => {
        const toRemove = [];
        for (let i = 0; i < el.attributes.length; i++) {
          const attr = el.attributes[i];
          const name = attr.name.toLowerCase();
          const val = attr.value.toLowerCase().trim();
          if (name.startsWith('on') || val.startsWith('javascript:') || val.startsWith('data:text/html')) {
            toRemove.push(attr.name);
          }
        }
        toRemove.forEach(n => el.removeAttribute(n));
      });
      return doc.body.innerHTML;
    } catch (e) {
      return '';
    }
  }

  function renderTestModalBody(contentHtml = '', rawText = '', parsed = null) {
    if (!modalAnnContent) return;

    // Sanitize any residual Moodle boilerplate and potentially unsafe elements
    if (contentHtml) {
      contentHtml = sanitizeNoticeHtml(contentHtml)
        .replace(/Skip to main content/gi, '')
        .replace(/Select activity\s*/gi, '')
        .trim();
    }
    if (rawText) {
      rawText = rawText
        .replace(/Skip to main content/gi, '')
        .replace(/Select activity\s*/gi, '')
        .trim();
    }

    const gridHtml = buildTestMetaGridHtml(parsed);
    const hasSummary = Boolean(gridHtml);

    let originalHtml = '';
    if (contentHtml && contentHtml.length > 20) {
      originalHtml = `<div class="test-content-html">${contentHtml}</div>`;
    } else if (rawText) {
      originalHtml = `<div class="test-content-body">${popupEscapeHtml(rawText)}</div>`;
    } else {
      originalHtml = `<p style="color:var(--text-muted);font-size:12px;">No written notice attached to this test item.</p>`;
    }

    const origLabel = (currentLang === 'zh') ? '原始内容' : ((currentLang === 'bm') ? 'Notis Asal' : 'Original Notice');
    const summaryLabel = (currentLang === 'zh') ? '要点速览' : ((currentLang === 'bm') ? 'Perkara Utama' : 'Key Points');

    modalAnnContent.innerHTML = `
      <div class="test-details-container">
        ${hasSummary ? `
          <div class="test-modal-nav">
            <div class="test-view-toggle" id="test-view-toggle">
              <button type="button" class="test-toggle-btn active" data-view="original">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                  <polyline points="14 2 14 8 20 8"></polyline>
                  <line x1="16" y1="13" x2="8" y2="13"></line>
                  <line x1="16" y1="17" x2="8" y2="17"></line>
                </svg>
                <span>${origLabel}</span>
              </button>
              <button type="button" class="test-toggle-btn" data-view="summary">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 11 12 14 22 4"></polyline>
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                </svg>
                <span>${summaryLabel}</span>
              </button>
            </div>
          </div>
        ` : ''}

        <div class="test-view-pane test-original-view" style="display:block;">
          ${originalHtml}
        </div>

        ${hasSummary ? `
          <div class="test-view-pane test-summary-view" style="display:none;">
            ${gridHtml}
            ${(contentHtml || rawText) ? `
              <div style="margin-top:16px;padding-top:14px;border-top:1px dashed var(--border-hairline);opacity:0.9;">
                <div style="font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:8px;letter-spacing:0.5px;">Context / Notes</div>
                ${originalHtml}
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;

    // Hook up view toggle clicks
    const toggleContainer = modalAnnContent.querySelector('#test-view-toggle');
    if (toggleContainer) {
      const origPane = modalAnnContent.querySelector('.test-original-view');
      const summPane = modalAnnContent.querySelector('.test-summary-view');
      const buttons = toggleContainer.querySelectorAll('.test-toggle-btn');

      buttons.forEach(btn => {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const view = btn.dataset.view;
          buttons.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');

          if (view === 'summary') {
            if (origPane) origPane.style.display = 'none';
            if (summPane) summPane.style.display = 'block';
          } else {
            if (origPane) origPane.style.display = 'block';
            if (summPane) summPane.style.display = 'none';
          }
        });
      });
    }
  }

  async function loadActivityDescription(item, opts = {}) {
    if (!item) {
      return { status: 'error', contentHtml: '', text: '', parsed: null, url: '' };
    }
    const fromDue = Boolean(opts && opts.fromDue);

    const cleanTitle = (item.title || 'Test Details').replace(/^(?:Select activity|Bulk edit|Activity)\s+/i, '').trim();

    // Resolve course page and fetch full notice
    let targetUrl = item.url || item.viewUrl || '';
    const courseId = item.courseId ||
                     (targetUrl.match(/id=(\d+)/) || [])[1] ||
                     (String(item.id || '').match(/_(\d+)_/) || [])[1] || '';

    // If targetUrl is missing or just spectrum home, build course URL
    if (!targetUrl || targetUrl === '#' || (!targetUrl.includes('/course/view.php') && !targetUrl.includes('/mod/'))) {
      if (courseId) {
        targetUrl = `https://spectrum.um.edu.my/course/view.php?id=${courseId}`;
      } else {
        return { status: 'nourl', contentHtml: '', text: '', parsed: null, url: item.url };
      }
    }

    try {
      const res = await fetchWithTimeout(targetUrl, { credentials: 'include' }, 12000);
      if (!res || !res.ok) {
        return { status: 'error', contentHtml: '', text: '', parsed: null, url: item.url };
      }
      if ((res.url || '').includes('/login/')) {
        return { status: 'login', contentHtml: '', text: '', parsed: null, url: item.url };
      }

      const html = await res.text();
      const origin = 'https://spectrum.um.edu.my';
      const cleanH = typeof cleanHtmlForParser === 'function' ? cleanHtmlForParser(html) : html;
      const doc = new DOMParser().parseFromString(`<base href="${origin}/">${cleanH}`, 'text/html');

      let introEl = null;
      const isDueModPage = fromDue && targetUrl.includes('/mod/');

      if (isDueModPage) {
        if (targetUrl.includes('/mod/quiz/')) {
          introEl = doc.querySelector('#intro, .quizinfo, [data-region="activity-information"], .generalbox');
        } else {
          introEl = doc.querySelector('#intro, .activity-description, [data-region="activity-information"]');
        }
      } else {
        let resolvedAnchor = (targetUrl.match(/module-\d+/i) || [])[0] || item.moduleAnchor || '';

        // A. If we have a specific module anchor in URL or item
        if (resolvedAnchor) {
          const numOnly = resolvedAnchor.replace(/^module-/, '');
          introEl = doc.getElementById(resolvedAnchor) ||
                    doc.querySelector(`[data-id="${numOnly}"]`) ||
                    doc.querySelector(`[data-cmid="${numOnly}"]`) ||
                    doc.querySelector(`li#${resolvedAnchor}`) ||
                    doc.querySelector(`div#${resolvedAnchor}`);
        }

        // B. If not found by anchor, search by course index link matching cleanTitle
        if (!introEl) {
          const cleanT = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (cleanT.length >= 3) {
            const indexLinks = Array.from(doc.querySelectorAll('.courseindex-link, [data-for="cm_name"], a[href*="#module-"]'));
            for (const link of indexLinks) {
              const linkText = (link.textContent || '').toLowerCase().replace(/[^a-z0-9]/g, '');
              if (linkText && (linkText.includes(cleanT) || cleanT.includes(linkText) || (cleanT.startsWith('test') && linkText.startsWith('test')))) {
                const href = link.getAttribute('href') || '';
                const m = href.match(/#(module-\d+)/i);
                if (m) resolvedAnchor = m[1];
                const lDataId = link.getAttribute('data-id') || (m && m[1].replace('module-', ''));
                if (lDataId) {
                  resolvedAnchor = `module-${lDataId}`;
                  introEl = doc.getElementById(resolvedAnchor) ||
                            doc.querySelector(`[data-id="${lDataId}"]`) ||
                            doc.querySelector(`[data-cmid="${lDataId}"]`) ||
                            doc.querySelector(`li#${resolvedAnchor}`);
                  if (introEl) break;
                }
              }
            }
          }
        }

        // C. If still not found, search all activities/labels in course body matching title
        if (!introEl) {
          const cleanT = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
          const candidates = Array.from(doc.querySelectorAll('.activity, li.label, .modtype_label, .activity-item, li[data-for="cmitem"]'));
          for (const act of candidates) {
            const actText = (act.textContent || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            if (actText.includes(cleanT)) {
              introEl = act;
              const mId = act.id || act.closest?.('[id^="module-"]')?.id;
              if (mId && /^module-\d+/i.test(mId)) {
                resolvedAnchor = mId;
              } else {
                const dId = act.getAttribute('data-id') || act.closest?.('[data-id]')?.getAttribute('data-id');
                if (dId && /^\d+$/.test(dId)) resolvedAnchor = `module-${dId}`;
              }
              break;
            }
          }
        }

        // D. Fallback for quiz pages
        if (!introEl && targetUrl.includes('/mod/quiz/')) {
          introEl = doc.querySelector('#intro, .quizinfo, [data-region="activity-information"], .generalbox');
        }

        // Update target URL if we resolved the exact module anchor
        if (resolvedAnchor && courseId) {
          item.moduleAnchor = resolvedAnchor;
          if (!fromDue) {
            item.url = `${origin}/course/view.php?id=${courseId}#${resolvedAnchor}`;
          }
        }
      }

      let contentHtml = '';
      let text = '';
      if (introEl) {
        const contentContainer = introEl.querySelector('.contentwithoutlink, .activity-description, .no-overflow, .activity-clean') || introEl;
        const clone = contentContainer.cloneNode(true);
        clone.querySelectorAll('.accesshide, .sr-only, input, label[for*="activity-select"], a[href*="#maincontent"], .activity-actions').forEach(el => el.remove());
        contentHtml = clone.innerHTML.trim();
        text = (typeof extractTextWithLineBreaks === 'function' ? extractTextWithLineBreaks(clone) : (clone.innerText || clone.textContent || '')).trim();
      }

      if (text && text.length > 15) {
        const parsed = (typeof popupParseStructuredTestDetails === 'function') ? popupParseStructuredTestDetails(text, cleanTitle) : null;
        item.contentHtml = contentHtml;
        item.contentText = text;
        item.parsedExam = parsed;

        // Also update the cached entry in assignmentsData
        if (Array.isArray(assignmentsData)) {
          let idx = assignmentsData.indexOf(item);
          if (idx === -1 && item.id !== undefined && item.id !== null && item.id !== '') {
            idx = assignmentsData.findIndex(a => a && a.id === item.id);
          }
          if (idx === -1 && item.title) {
            idx = assignmentsData.findIndex(a => a && a.title === item.title);
          }
          if (idx !== -1) {
            assignmentsData[idx].contentHtml = contentHtml;
            assignmentsData[idx].contentText = text;
            assignmentsData[idx].parsedExam = parsed;
            if (!isDueModPage && item.moduleAnchor) assignmentsData[idx].moduleAnchor = item.moduleAnchor;
            if (!fromDue && item.url) assignmentsData[idx].url = item.url;
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === 'function') {
              const saveRes = chrome.storage.local.set({ cachedAssignments: assignmentsData });
              if (saveRes && typeof saveRes.catch === 'function') saveRes.catch(() => {});
            }
          }
        }

        return { status: 'ok', contentHtml, text, parsed, url: item.url };
      }

      return { status: 'empty', contentHtml: '', text: '', parsed: null, url: item.url };
    } catch (e) {
      return { status: 'error', contentHtml: '', text: '', parsed: null, url: item.url };
    }
  }

  async function openTestDetailsModal(testItem) {
    if (!testItem || !annModal) return;

    const courseCode = testItem.courseCode || popupCleanSingleCourseCode(testItem.courseName) || 'TEST';
    if (modalAnnCourseBadge) modalAnnCourseBadge.textContent = courseCode;
    if (modalAnnDate) modalAnnDate.textContent = testItem.dueDateStr || '';

    const cleanTitle = (testItem.title || 'Test Details').replace(/^(?:Select activity|Bulk edit|Activity)\s+/i, '').trim();
    if (modalAnnTitle) modalAnnTitle.textContent = cleanTitle;

    const authorText = (currentLang === 'zh') ? '测试 / 考试通知' : ((currentLang === 'bm') ? 'Notis Ujian / Peperiksaan' : 'Test / Exam Notice');
    if (modalAnnAuthor) {
      modalAnnAuthor.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;">${TEST_META_ICONS.format} ${authorText}</span>`;
    }

    const viewSpectrumText = (currentLang === 'zh') ? '在 SPeCTRUM 查看 ↗' : ((currentLang === 'bm') ? 'Lihat di SPeCTRUM ↗' : 'View on SPeCTRUM ↗');
    if (modalAnnLink) {
      modalAnnLink.href = testItem.url || testItem.viewUrl || '#';
      modalAnnLink.textContent = viewSpectrumText;
      modalAnnLink.style.display = 'inline-flex';
    }

    // 1. If we already have full contentHtml or parsedExam cached
    let rawText = testItem.contentText || testItem.description || '';
    let parsed = testItem.parsedExam || (typeof popupParseStructuredTestDetails === 'function' ? popupParseStructuredTestDetails(rawText || cleanTitle, cleanTitle) : null);

    if (testItem.contentHtml || (rawText && rawText.length > 25 && parsed && (parsed.date || parsed.time || parsed.topic || parsed.format))) {
      renderTestModalBody(testItem.contentHtml, rawText, parsed);
      annModal.style.display = 'flex';
      return;
    }

    // Show loading spinner while fetching full details from course page
    if (modalAnnContent) {
      modalAnnContent.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px 16px;gap:10px;color:var(--text-secondary);">
          <div class="spinner" style="width:22px;height:22px;border-width:2.5px;"></div>
          <p style="font-size:11.5px;color:var(--text-muted);">Loading details from SPeCTRUM...</p>
        </div>
      `;
    }
    annModal.style.display = 'flex';

    const r = await loadActivityDescription(testItem);
    if (modalAnnLink && r.url) {
      modalAnnLink.href = testItem.url;
    }
    try {
      if (r.status === 'ok') {
        renderTestModalBody(r.contentHtml, r.text, r.parsed);
      } else {
        renderTestModalBody('', rawText || `Scheduled Date: ${testItem.dueDateStr || 'Refer to SPeCTRUM'}`, parsed);
      }
    } catch (e) {
      renderTestModalBody('', rawText || `Scheduled Date: ${testItem.dueDateStr || 'Refer to SPeCTRUM'}`, parsed);
    }
  }

  async function loadAnnouncementBody(ann) {
    if (!ann) return { status: 'error', error: 'Network timeout or session error' };

    // Auto-resolve discussUrl if missing
    if (!ann.discussUrl) {
      if (ann.discussionId) {
        ann.discussUrl = `https://spectrum.um.edu.my/mod/forum/discuss.php?d=${ann.discussionId}`;
      } else if (ann.id) {
        const dMatch = String(ann.id).match(/_(\d+)$/);
        if (dMatch) {
          ann.discussUrl = `https://spectrum.um.edu.my/mod/forum/discuss.php?d=${dMatch[1]}`;
        }
      }
    }

    if (!ann.discussUrl) return { status: 'nourl' };

    try {
      const res = await fetchWithTimeout(ann.discussUrl, { credentials: 'include' }, 12000);
      if (!res.ok) {
        return { status: 'error', error: `HTTP ${res.status}: ${res.statusText}` };
      }

      const html = await res.text();
      const origin = 'https://spectrum.um.edu.my';

      if (res.url.includes('/login/') || html.includes('id="page-login-index"')) {
        return { status: 'login' };
      }

      const doc = new DOMParser().parseFromString(`<base href="${origin}/">${html}`, 'text/html');

      // Comprehensive multi-selector strategy for all Moodle 3.x / 4.x / Boost forum templates
      const candidateSelectors = [
        '.forumpost .posting',
        '.forumpost .post-content-container',
        '.forumpost [data-region="post-content"]',
        '.forumpost [data-region="post-content-container"]',
        '.forumpost [data-region="post-message"]',
        '.forumpost .text_to_html',
        '.forumpost .content',
        '.forumpost .maincontent',
        'article.forum-post-container .post-content-container',
        'article.forum-post-container .posting',
        'div[id^="post-content-"]',
        '.forumpost .fullpost',
        '.forumpost .body',
        '.forumpost',
        'article.forum-post-container',
        '[data-region="discussion-post"]'
      ];

      let extractedEl = null;
      for (const sel of candidateSelectors) {
        const found = doc.querySelector(sel);
        if (found && found.innerText && found.innerText.trim().length > 0) {
          extractedEl = found;
          break;
        }
      }

      let contentHtml = '';
      if (extractedEl) {
        const clone = extractedEl.cloneNode(true);
        // Clean out header buttons, avatar photos, reply links, action commands from post body
        clone.querySelectorAll('.header, .author, .userpicture, .post-actions, .commands, [data-region="post-actions"], a.btn, .dropdown, .reply, [data-region="author-name"]').forEach(el => el.remove());
        contentHtml = clone.innerHTML.trim();
      }

      // If still empty, check for generalbox or main region
      if (!contentHtml) {
        const generalBox = doc.querySelector('.box.generalbox, #region-main .content, #region-main');
        if (generalBox) {
          const clone = generalBox.cloneNode(true);
          clone.querySelectorAll('nav, header, h1, h2, h3, .breadcrumb, footer, .page-header-headings').forEach(el => el.remove());
          contentHtml = clone.innerHTML.trim();
        }
      }

      if (contentHtml) {
        // Rewrite relative URLs to absolute so images and links work inside extension
        contentHtml = contentHtml
          .replace(/src="\/?(pluginfile\.php|theme\/)/gi, `src="${origin}/$1`)
          .replace(/href="\/?(pluginfile\.php|mod\/)/gi, `href="${origin}/$1`);

        // Check for attached images/files
        const attachmentsEl = doc.querySelector('.forumpost .attachments, .forumpost .attachedimages');
        if (attachmentsEl && !contentHtml.includes('attachments')) {
          const attClone = attachmentsEl.cloneNode(true);
          attClone.querySelectorAll('a').forEach(a => {
            const rawHref = a.getAttribute('href');
            if (rawHref && !rawHref.startsWith('http')) {
              a.href = `${origin}/${rawHref.replace(/^\//, '')}`;
            }
          });
          contentHtml += `<div class="ann-attachments" style="margin-top:14px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);">${attClone.innerHTML}</div>`;
        }

        ann.contentHtml = contentHtml;
        popupDebounceSaveCache();
        return { status: 'ok', contentHtml };
      }

      return { status: 'empty' };
    } catch (err) {
      console.log('[SPeCTRUM Pro] Failed to load full announcement:', err);
      return { status: 'error', error: err?.message || 'Network timeout or session error' };
    }
  }

  async function openAnnouncementModal(ann) {
    if (!annModal) return;
    if (modalAnnCourseBadge) modalAnnCourseBadge.textContent = ann.courseCode || ann.courseName || 'NOTICE';
    if (modalAnnDate) modalAnnDate.textContent = ann.dateStr || '';
    if (modalAnnTitle) modalAnnTitle.textContent = ann.title || 'Announcement';
    if (modalAnnAuthor) modalAnnAuthor.textContent = ann.author || 'Lecturer';

    // Auto-resolve discussUrl if missing
    if (!ann.discussUrl) {
      if (ann.discussionId) {
        ann.discussUrl = `https://spectrum.um.edu.my/mod/forum/discuss.php?d=${ann.discussionId}`;
      } else if (ann.id) {
        const dMatch = String(ann.id).match(/_(\d+)$/);
        if (dMatch) {
          ann.discussUrl = `https://spectrum.um.edu.my/mod/forum/discuss.php?d=${dMatch[1]}`;
        }
      }
    }

    if (modalAnnLink) {
      if (ann.discussUrl) {
        modalAnnLink.href = ann.discussUrl;
        modalAnnLink.style.display = 'inline-flex';
      } else {
        modalAnnLink.style.display = 'none';
      }
    }

    // If already cached, display immediately
    if (ann.contentHtml && modalAnnContent) {
      const parsedTest = popupParseStructuredTestDetails(ann.contentHtml || ann.preview, ann.title);
      renderTestModalBody(ann.contentHtml, ann.preview || '', parsedTest);
      annModal.style.display = 'flex';
      return;
    }

    // Animated loading spinner + immediate preview
    if (modalAnnContent) {
      modalAnnContent.innerHTML = `
        ${ann.preview ? `
          <div style="margin-bottom:14px;padding:12px;background:var(--bg-subtle);border:1px solid var(--border-hairline);border-radius:var(--radius-xs);font-size:12px;line-height:1.55;color:var(--text-secondary);">
            ${popupEscapeHtml(ann.preview)}
          </div>
        ` : ''}
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px 16px;gap:10px;color:var(--text-secondary);">
          <div class="spinner" style="width:22px;height:22px;border-width:2.5px;"></div>
          <p style="font-size:11.5px;color:var(--text-muted);">Loading full announcement from SPeCTRUM...</p>
        </div>
      `;
    }
    annModal.style.display = 'flex';

    const r = await loadAnnouncementBody(ann);

    if (r.status === 'nourl') {
      if (modalAnnContent) {
        modalAnnContent.innerHTML = ann.preview ? `
          <div style="padding:14px;background:var(--bg-subtle);border-radius:var(--radius-xs);font-size:12.5px;line-height:1.55;color:var(--text-primary);">
            ${popupEscapeHtml(ann.preview)}
          </div>
        ` : `<p style="padding:16px;color:var(--text-muted);font-size:12px;">No direct discussion link available.</p>`;
      }
      return;
    }

    if (r.status === 'login') {
      if (modalAnnContent) {
        modalAnnContent.innerHTML = `
          <div style="padding:16px;background:rgba(239,68,68,0.1);border-radius:8px;border:1px solid rgba(239,68,68,0.25);font-size:12px;color:var(--text-secondary);text-align:center;">
            <p style="margin-bottom:8px;font-weight:600;color:var(--signal-urgent);">⚠️ SPeCTRUM Session Expired</p>
            <p style="margin-bottom:12px;">Please log in to your SPeCTRUM account to read this announcement.</p>
            <a href="https://spectrum.um.edu.my/login/index.php" target="_blank" class="btn-cta-solid" style="display:inline-block;padding:6px 14px;font-size:11.5px;text-decoration:none;">Log In to SPeCTRUM ↗</a>
          </div>
        `;
      }
      return;
    }

    if (r.status === 'ok') {
      try {
        const parsedTest = popupParseStructuredTestDetails(r.contentHtml, ann.title);
        renderTestModalBody(r.contentHtml, '', parsedTest);
      } catch (err) {
        console.log('[SPeCTRUM Pro] Failed to load full announcement:', err);
        if (modalAnnContent) {
          modalAnnContent.innerHTML = `
            <div style="padding:16px;text-align:center;color:var(--text-secondary);font-size:12px;">
              <p style="color:var(--signal-urgent);font-weight:600;margin-bottom:6px;">⚠️ Could not connect to SPeCTRUM</p>
              <p style="font-size:11px;color:var(--text-muted);margin-bottom:12px;">${popupEscapeHtml(err?.message || 'Network timeout or session error')}</p>
              <a href="${popupEscapeHtml(ann.discussUrl)}" target="_blank" class="btn-wireframe" style="display:inline-block;padding:6px 14px;font-size:11px;text-decoration:none;">Open in SPeCTRUM ↗</a>
            </div>
          `;
        }
      }
      return;
    }

    if (r.status === 'empty') {
      if (modalAnnContent) {
        modalAnnContent.innerHTML = `
          <div style="padding:20px;text-align:center;color:var(--text-muted);font-size:12px;">
            <p style="margin-bottom:12px;">The announcement text could not be loaded into this preview window.</p>
            <a href="${popupEscapeHtml(ann.discussUrl)}" target="_blank" class="btn-cta-solid" style="display:inline-flex;align-items:center;gap:6px;padding:7px 16px;font-size:11.5px;text-decoration:none;border-radius:6px;font-weight:600;">
              Read Full Notice on SPeCTRUM ↗
            </a>
          </div>
        `;
      }
      return;
    }

    if (modalAnnContent) {
      modalAnnContent.innerHTML = `
        <div style="padding:16px;text-align:center;color:var(--text-secondary);font-size:12px;">
          <p style="color:var(--signal-urgent);font-weight:600;margin-bottom:6px;">⚠️ Could not connect to SPeCTRUM</p>
          <p style="font-size:11px;color:var(--text-muted);margin-bottom:12px;">${popupEscapeHtml(r.error || 'Network timeout or session error')}</p>
          <a href="${popupEscapeHtml(ann.discussUrl)}" target="_blank" class="btn-wireframe" style="display:inline-block;padding:6px 14px;font-size:11px;text-decoration:none;">Open in SPeCTRUM ↗</a>
        </div>
      `;
    }
  }
