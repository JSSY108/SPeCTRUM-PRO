// Moved from popup/modules/materials.js (IIFE) in the file split; edit it here.
'use strict';

  // Helper: auto-submit Microsoft SSO / OIDC form in the background if session was redirected
  async function materialsSubmitOidcFormIfPresent(htmlText) {
    if (!htmlText || typeof htmlText !== 'string') return false;
    if (!htmlText.includes('auth/oidc') && !htmlText.includes('hiddenform')) return false;

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');
      const form = doc.querySelector('form[action*="/auth/oidc"], form[name="hiddenform"], form');
      if (!form) return false;

      let action = form.getAttribute('action') || 'https://spectrum.um.edu.my/auth/oidc/';
      if (action.startsWith('/')) {
        action = `https://spectrum.um.edu.my${action}`;
      }

      const inputs = form.querySelectorAll('input[name]');
      if (!inputs.length) return false;

      const formData = new URLSearchParams();
      let hasCode = false;
      inputs.forEach(inp => {
        const name = inp.getAttribute('name');
        const val = inp.getAttribute('value') || '';
        if (name) {
          formData.append(name, val);
          if (name.toLowerCase() === 'code' && val.length > 5) hasCode = true;
        }
      });

      if (!hasCode) return false;

      console.log('[SPeCTRUM Pro] Auto-submitting OIDC authentication form in background to renew session...');
      const oidcRes = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
        credentials: 'include',
        redirect: 'follow'
      });

      console.log('[SPeCTRUM Pro] OIDC auth form submitted. Status:', oidcRes.status);
      return oidcRes.ok;
    } catch (err) {
      console.warn('[SPeCTRUM Pro] Failed to auto-submit OIDC form:', err);
      return false;
    }
  }

  // Helper: check if URL is an excluded non-resource link (like CIF course summary, avatars, UI icons)
  function materialsIsExcludedMoodleFile(url) {
    if (!url || typeof url !== 'string') return true;
    const lower = url.toLowerCase();
    return lower.includes('/course/summary/') ||
           lower.includes('/course/overviewfiles/') ||
           lower.includes('/course/section/') ||
           lower.includes('proforma') ||
           lower.includes('cif') ||
           lower.includes('maklumat_kursus') ||
           lower.includes('course_information') ||
           lower.includes('syllabus') ||
           lower.includes('/user/icon/') ||
           lower.includes('/theme/') ||
           lower.includes('/pix/') ||
           (lower.includes('/f/') && (lower.endsWith('.png') || lower.endsWith('.svg') || lower.endsWith('.gif')));
  }

  // Helper: extract direct file download link from Moodle resource wrapper page (/mod/resource/view.php)
  function materialsExtractMoodleRealFileUrl(htmlText, baseUrl) {
    if (!htmlText || typeof htmlText !== 'string') return null;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');

      // Specifically search inside the main content region of Moodle
      const mainRegion = doc.querySelector('#region-main, [role="main"], #content, .course-content, body');
      if (!mainRegion) return null;

      // 1. Highest priority: explicit resource containers in main region
      // Note: In Moodle, .resourceworkaround contains the actual download link (e.g. ?redirect=1 or pluginfile.php)
      const workaroundLink = mainRegion.querySelector('.resourceworkaround a, .resourcecontent a, #resourceobject a');
      if (workaroundLink) {
        const rawUrl = workaroundLink.getAttribute('href') || workaroundLink.href;
        if (rawUrl && !rawUrl.startsWith('javascript:') && rawUrl !== '#' && !materialsIsExcludedMoodleFile(rawUrl)) {
          return new URL(rawUrl, baseUrl || 'https://spectrum.um.edu.my').href;
        }
      }

      // 2. Embedded object / embed / iframe in .resourcecontent
      const embedEl = mainRegion.querySelector(
        '.resourcecontent object[data], ' +
        '.resourcecontent embed[src], ' +
        '.resourcecontent iframe[src], ' +
        '#resourceobject[data]'
      );
      if (embedEl) {
        const rawUrl = embedEl.getAttribute('data') || embedEl.getAttribute('src');
        if (rawUrl && !materialsIsExcludedMoodleFile(rawUrl)) {
          return new URL(rawUrl, baseUrl || 'https://spectrum.um.edu.my').href;
        }
      }

      // 3. Specific /mod_resource/content/ links inside main region
      const modResEl = mainRegion.querySelector(
        'a[href*="/mod_resource/content/"], ' +
        'object[data*="/mod_resource/content/"], ' +
        'embed[src*="/mod_resource/content/"], ' +
        'iframe[src*="/mod_resource/content/"]'
      );
      if (modResEl) {
        const rawUrl = modResEl.getAttribute('href') || modResEl.href || modResEl.getAttribute('data') || modResEl.getAttribute('src');
        if (rawUrl && !materialsIsExcludedMoodleFile(rawUrl)) {
          return new URL(rawUrl, baseUrl || 'https://spectrum.um.edu.my').href;
        }
      }

      // 4. Any /mod_folder/content/ link if viewing inside a folder
      const modFolderEl = mainRegion.querySelector('a[href*="/mod_folder/content/"]');
      if (modFolderEl) {
        const rawUrl = modFolderEl.getAttribute('href') || modFolderEl.href;
        if (rawUrl && !materialsIsExcludedMoodleFile(rawUrl)) {
          return new URL(rawUrl, baseUrl || 'https://spectrum.um.edu.my').href;
        }
      }
    } catch (e) {
      console.warn('[SPeCTRUM Pro] extractMoodleRealFileUrl error:', e);
    }
    return null;
  }

  // Helper: extract files from Moodle folder page (/mod/folder/view.php)
  function materialsExtractMoodleFolderFiles(htmlText, baseUrl) {
    if (!htmlText || typeof htmlText !== 'string') return [];
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');
      const main = doc.querySelector('#region-main, [role="main"], body');
      if (!main) return [];

      const links = Array.from(main.querySelectorAll('.fp-filename a, a[href*="/mod_folder/content/"]'));
      const results = [];
      const seen = new Set();
      links.forEach(a => {
        const href = a.href || a.getAttribute('href');
        if (href && !href.startsWith('javascript:') && !materialsIsExcludedMoodleFile(href) && !seen.has(href)) {
          seen.add(href);
          const absUrl = new URL(href, baseUrl || 'https://spectrum.um.edu.my').href;
          const name = (a.textContent || '').trim() || absUrl.split('/').pop() || 'File';
          results.push({ name, url: absUrl });
        }
      });
      return results;
    } catch (e) {
      console.warn('[SPeCTRUM Pro] extractMoodleFolderFiles error:', e);
      return [];
    }
  }

  // Helper: Live update file badge in sidebar tree DOM
  function updateSidebarFileBadge(fileId, badge) {
    if (!fileId || !badge) return;
    const rowEl = document.querySelector(`.file-tree-item[data-file-id="${fileId}"]`);
    if (rowEl) {
      const badgeEl = rowEl.querySelector('.file-format-badge');
      if (badgeEl) {
        badgeEl.className = `file-format-badge ${badge.cls}`;
        badgeEl.textContent = badge.label;
      }
    }
  }
  function persistCoursesCache() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && Array.isArray(materialsCoursesData)) {
          chrome.storage.local.set({ cachedCoursesData: materialsCoursesData, cachedCoursesTime: Date.now() });
        }
      } catch (e) {
        console.warn('[SPeCTRUM Pro] Save cache note:', e);
      }
    }, 300);
  }
