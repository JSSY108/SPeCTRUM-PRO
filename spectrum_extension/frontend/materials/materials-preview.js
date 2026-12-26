// Moved from popup/modules/materials.js (IIFE) in the file split; edit it here.
'use strict';

  // Rich Office Document (.pptx, .docx) Parser via JSZip
  async function materialsParseOfficePreview(arrayBuffer, ext) {
    if (typeof JSZip === 'undefined' || !arrayBuffer) return null;
    try {
      const zip = await JSZip.loadAsync(arrayBuffer);

      // 1. Embedded thumbnail image (PowerPoint & Word usually save docProps/thumbnail.jpeg or .png)
      const thumbFile = zip.file('docProps/thumbnail.jpeg') ||
                        zip.file('docProps/thumbnail.jpg') ||
                        zip.file('docProps/thumbnail.png');
      if (thumbFile) {
        const blob = await thumbFile.async('blob');
        const mime = thumbFile.name.endsWith('.png') ? 'image/png' : 'image/jpeg';
        const thumbBlob = new Blob([blob], { type: mime });
        const thumbUrl = URL.createObjectURL(thumbBlob);
        return {
          type: 'office_image',
          src: thumbUrl,
          badge: ext ? ext.toUpperCase() : 'OFFICE'
        };
      }

      // 2. DOCX Document Parser: extract paragraphs from word/document.xml
      if (ext === 'docx' || zip.file('word/document.xml')) {
        const docXml = zip.file('word/document.xml');
        if (docXml) {
          const xmlText = await docXml.async('text');
          const parser = new DOMParser();
          const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
          const pEls = xmlDoc.getElementsByTagName('w:p').length
            ? Array.from(xmlDoc.getElementsByTagName('w:p'))
            : Array.from(xmlDoc.querySelectorAll('p'));
          const paragraphs = pEls.map(p => {
            const tEls = p.getElementsByTagName('w:t').length
              ? Array.from(p.getElementsByTagName('w:t'))
              : Array.from(p.querySelectorAll('t'));
            return tEls.map(t => t.textContent || '').join('');
          }).map(p => p.trim()).filter(Boolean);

          return {
            type: 'docx_doc',
            paragraphs: paragraphs.slice(0, 50),
            badge: 'DOCX'
          };
        }
      }
    } catch (err) {
      console.warn('[SPeCTRUM Pro] Office preview parse note:', err);
    }
    return null;
  }

  async function materialsLoadMiniPreview(file) {
    const frame = document.querySelector('.insp-mini-preview-frame');
    if (!frame) return;

    // Use file.url as the primary cache key so different Moodle resource links never cross-pollinate
    const cacheKey = (file.url && file.url !== '#' && !file.url.startsWith('javascript:'))
      ? file.url
      : (file.id || `file_${Math.random()}`);
    activePreviewFileId = cacheKey;

    if (previewCache.has(cacheKey)) {
      renderCachedPreview(frame, file, previewCache.get(cacheKey));
      return;
    }

    hidePageNavControls();
    activeDocPreview = null;
    currentPreviewZoom = 1.0;
    const zoomValEl = document.getElementById('insp-zoom-val');
    if (zoomValEl) zoomValEl.textContent = '100%';
    const contentArea = document.getElementById('insp-preview-content-area') || frame;
    // Fast-path Login Pre-Check: If SPeCTRUM is known to be in not-logged-in / watcher state, prompt immediately!
    if (typeof window !== 'undefined' && window.isWatchingForLogin) {
      renderAuthPromptPlaceholder(frame, file);
      return;
    }

    // Cookie Pre-Check: If MoodleSession cookie is verified absent, prompt immediately without misleading spinner
    if (typeof chrome !== 'undefined' && chrome.cookies) {
      try {
        const sessionCookie = await chrome.cookies.get({ url: 'https://spectrum.um.edu.my', name: 'MoodleSession' });
        if (!sessionCookie || !sessionCookie.value) {
          renderAuthPromptPlaceholder(frame, file);
          return;
        }
      } catch (e) {}
    }

    contentArea.innerHTML = `
      <div class="insp-preview-loading">
        <div class="insp-loading-spinner"></div>
        <div class="insp-loading-label">Loading preview...</div>
      </div>
    `;

    if (!file.url || file.url === '#' || file.url.startsWith('javascript:')) {
      renderPlaceholder(frame, file, 'No direct URL available');
      return;
    }

    let extMatch = (file.title || '').match(/\.([a-zA-Z0-9]+)$/);
    let ext = extMatch ? extMatch[1].toLowerCase() : '';

    try {
      let currentUrl = file.realDownloadUrl || file.url;
      // Proactively append &redirect=1 for Moodle resource view URLs so Moodle directly redirects to pluginfile.php
      let fetchUrl = currentUrl;
      if (fetchUrl && fetchUrl.includes('/mod/resource/view.php') && !fetchUrl.includes('redirect=1')) {
        fetchUrl += (fetchUrl.includes('?') ? '&' : '?') + 'redirect=1';
      }
      let arrayBuffer = null;
      let contentType = '';
      const MAX_PREVIEW_BYTES = 8 * 1024 * 1024; // 8MB safe threshold for client-side inline preview

      async function doFetch(targetUrl) {
        let ab = null;
        let ct = '';
        let finalUrl = targetUrl;
        let isOversized = false;
        let isAuthRequired = false;

        try {
          const controller = new AbortController();
          const tId = setTimeout(() => controller.abort(), 6000);
          const res = await fetch(targetUrl, { credentials: 'include', redirect: 'follow', signal: controller.signal });
          clearTimeout(tId);

          if (res.ok) {
            finalUrl = res.url || targetUrl;
            if (finalUrl.includes('/login/') || finalUrl.includes('login.microsoftonline.com')) {
              isAuthRequired = true;
            } else {
              ct = (res.headers.get('content-type') || '').toLowerCase();
              const cl = parseInt(res.headers.get('content-length') || '0', 10);
              if (cl > MAX_PREVIEW_BYTES) {
                isOversized = true;
              } else {
                const buf = await res.arrayBuffer();
                if (buf.byteLength > MAX_PREVIEW_BYTES) {
                  isOversized = true;
                } else {
                  ab = buf;
                }
              }
            }
          } else if (res.status === 401 || res.status === 403) {
            isAuthRequired = true;
          }
        } catch (directErr) {
          console.log('[SPeCTRUM Pro] Direct fetch failed, trying background worker:', directErr);
        }

        if (!ab && !isOversized && !isAuthRequired) {
          try {
            const bgResp = await chrome.runtime.sendMessage({
              type: 'FETCH_FILE_PREVIEW',
              url: targetUrl
            });
            if (bgResp) {
              if (bgResp.isAuthRequired) {
                isAuthRequired = true;
              } else if (bgResp.isOversized) {
                isOversized = true;
                ct = (bgResp.mimeType || '').toLowerCase();
              } else if (bgResp.success && bgResp.dataBase64) {
                ct = (bgResp.mimeType || '').toLowerCase();
                const binaryString = atob(bgResp.dataBase64);
                const len = binaryString.length;
                const bytes = new Uint8Array(len);
                for (let i = 0; i < len; i++) {
                  bytes[i] = binaryString.charCodeAt(i);
                }
                ab = bytes.buffer;
              } else if (bgResp.error) {
                const sessionCookie = (typeof chrome !== 'undefined' && chrome.cookies)
                  ? await chrome.cookies.get({ url: 'https://spectrum.um.edu.my', name: 'MoodleSession' }).catch(() => null)
                  : null;
                if (!sessionCookie || !sessionCookie.value) {
                  isAuthRequired = true;
                }
              }
            }
          } catch (bgErr) {
            console.warn('[SPeCTRUM Pro] Background IPC failed:', bgErr);
          }
        }
        return { arrayBuffer: ab, contentType: ct, finalUrl, isOversized, isAuthRequired };
      }

      let fetchResult = await doFetch(fetchUrl);
      if (fetchResult.isAuthRequired) {
        if (activePreviewFileId !== cacheKey) return;
        renderAuthPromptPlaceholder(frame, file);
        return;
      }
      if (fetchResult.isOversized) {
        if (activePreviewFileId !== cacheKey) return;
        renderPlaceholder(frame, file, 'File is too large for inline preview (> 8MB). Please download or view on SPeCTRUM directly.');
        try {
          chrome.runtime.sendMessage({
            type: 'LOG_EVENT',
            category: 'Preview:Inspector',
            message: `📦 "${file.title || 'File'}" exceeds 8MB preview limit. Inline preview blocked; direct download prompt served.`
          });
        } catch (e) {}
        return;
      }

      arrayBuffer = fetchResult.arrayBuffer;
      contentType = fetchResult.contentType;
      if (fetchResult.finalUrl && fetchResult.finalUrl.includes('pluginfile.php') && !materialsIsExcludedMoodleFile(fetchResult.finalUrl)) {
        file.realDownloadUrl = fetchResult.finalUrl;
        const inspOpenReaderBtn = document.getElementById('insp-open-reader-btn');
        if (inspOpenReaderBtn) inspOpenReaderBtn.href = fetchResult.finalUrl;
      }

      if (!ext) {
        const urlMatch = (fetchResult.finalUrl || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
        if (urlMatch && !['php', 'html', 'htm', 'asp', 'aspx', 'jsp'].includes(urlMatch[1].toLowerCase())) {
          ext = urlMatch[1].toLowerCase();
        } else if (contentType.includes('pdf')) {
          ext = 'pdf';
        } else if (contentType.includes('presentation') || contentType.includes('powerpoint')) {
          ext = 'pptx';
        } else if (contentType.includes('word') || contentType.includes('document')) {
          ext = 'docx';
        } else if (contentType.includes('zip') || contentType.includes('compressed')) {
          ext = 'zip';
        } else {
          const badge = materialsDetectFileBadge(file);
          if (badge.label && badge.label !== 'FILE') ext = badge.label.toLowerCase();
        }
      }

      if (ext) {
        file.ext = ext;
        const freshBadge = materialsDetectFileBadge(file);
        file.badge = freshBadge;
        updateSidebarFileBadge(file.id, freshBadge);
        persistCoursesCache();
      }

      const isImage = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext);
      const isTextExt = ['txt', 'md', 'py', 'java', 'c', 'cpp', 'js', 'css', 'json', 'sql', 'r', 'sh', 'log'].includes(ext);
      const isOffice = ['ppt', 'pptx', 'doc', 'docx', 'xls', 'xlsx'].includes(ext);

      // Dynamically update inspector header badge and download button text
      const inspTypeBadge = document.getElementById('insp-type-badge');
      if (inspTypeBadge && ext) inspTypeBadge.textContent = ext.toUpperCase();
      const inspDownloadText = document.getElementById('insp-download-text');
      if (inspDownloadText && ext) inspDownloadText.textContent = `Download Local Copy (.${ext})`;

      if (!arrayBuffer) {
        throw new Error('Unable to retrieve file data');
      }

      if (activePreviewFileId !== cacheKey) return;

      let uint8 = new Uint8Array(arrayBuffer);

      // Check whether response is an HTML page (SSO redirect or Moodle page)
      const firstBytesSnippet = (new TextDecoder('utf-8')).decode(uint8.subarray(0, 1000)).trim().toLowerCase();
      let isHtmlPage = contentType.includes('text/html') ||
                       firstBytesSnippet.startsWith('<!doctype') ||
                       firstBytesSnippet.startsWith('<html') ||
                       firstBytesSnippet.includes('<form method=') ||
                       firstBytesSnippet.includes('<form name=') ||
                       firstBytesSnippet.includes('<title>');

      if (isHtmlPage) {
        const fullSnippet = (new TextDecoder('utf-8')).decode(uint8.subarray(0, 32000));

        // Step A: Handle Microsoft SSO / OIDC form POST automatically
        if (fullSnippet.includes('auth/oidc') || fullSnippet.includes('hiddenform')) {
          const renewed = await materialsSubmitOidcFormIfPresent(fullSnippet);
          if (renewed) {
            console.log('[SPeCTRUM Pro] Session renewed via OIDC. Retrying resource fetch...');
            fetchResult = await doFetch(currentUrl);
            if (fetchResult.arrayBuffer) {
              arrayBuffer = fetchResult.arrayBuffer;
              contentType = fetchResult.contentType;
              uint8 = new Uint8Array(arrayBuffer);
              const retrySnippet = (new TextDecoder('utf-8')).decode(uint8.subarray(0, 1000)).trim().toLowerCase();
              isHtmlPage = contentType.includes('text/html') || retrySnippet.startsWith('<!doctype') || retrySnippet.startsWith('<html');
            }
          }
        }

        // Step B: Check for Moodle Folder (/mod/folder/view.php)
        if (isHtmlPage && currentUrl.includes('/mod/folder/view.php')) {
          const folderFiles = materialsExtractMoodleFolderFiles(fullSnippet, currentUrl);
          if (folderFiles.length === 1) {
            // Exactly 1 file in folder: preview it directly!
            currentUrl = folderFiles[0].url;
            file.realDownloadUrl = currentUrl;
            fetchResult = await doFetch(currentUrl);
            if (fetchResult.arrayBuffer) {
              arrayBuffer = fetchResult.arrayBuffer;
              contentType = fetchResult.contentType;
              uint8 = new Uint8Array(arrayBuffer);
              const retrySnippet = (new TextDecoder('utf-8')).decode(uint8.subarray(0, 1000)).trim().toLowerCase();
              isHtmlPage = contentType.includes('text/html') || retrySnippet.startsWith('<!doctype') || retrySnippet.startsWith('<html');
            }
          } else if (folderFiles.length > 1) {
            renderFolderPreview(frame, file, folderFiles);
            previewCache.set(cacheKey, { type: 'folder_list', folderFiles });
            return;
          }
        }

        // Step C: Resolve Moodle /mod/resource/view.php wrapper to direct pluginfile.php URL
        if (isHtmlPage) {
          const latestSnippet = (new TextDecoder('utf-8')).decode(uint8.subarray(0, 32000));
          const realFileUrl = materialsExtractMoodleRealFileUrl(latestSnippet, currentUrl);
          if (realFileUrl && realFileUrl !== currentUrl) {
            console.log('[SPeCTRUM Pro] Resolved Moodle wrapper to real file URL:', realFileUrl);
            file.realDownloadUrl = realFileUrl;
            const inspOpenReaderBtn = document.getElementById('insp-open-reader-btn');
            if (inspOpenReaderBtn) inspOpenReaderBtn.href = realFileUrl;

            fetchResult = await doFetch(realFileUrl);
            if (fetchResult.arrayBuffer) {
              arrayBuffer = fetchResult.arrayBuffer;
              contentType = fetchResult.contentType;
              uint8 = new Uint8Array(arrayBuffer);
              const recheckSnippet = (new TextDecoder('utf-8')).decode(uint8.subarray(0, 1000)).trim().toLowerCase();
              isHtmlPage = contentType.includes('text/html') || recheckSnippet.startsWith('<!doctype') || recheckSnippet.startsWith('<html');
            }
          }
        }
      }

      if (activePreviewFileId !== cacheKey) return;

      // 1. PDF Preview: Check magic bytes '%PDF-' [0x25, 0x50, 0x44, 0x46, 0x2D]
      const hasPdfMagic = uint8.length >= 5 && uint8[0] === 0x25 && uint8[1] === 0x50 && uint8[2] === 0x44 && uint8[3] === 0x46;
      const isPdf = hasPdfMagic || (!isHtmlPage && (contentType.includes('application/pdf') || ext === 'pdf'));

      if (isPdf && hasPdfMagic) {
        file.ext = 'pdf';
        file.badge = { label: 'PDF', cls: 'badge-pdf' };
        updateSidebarFileBadge(file.id, file.badge);
        persistCoursesCache();

        if (typeof pdfjsLib === 'undefined') {
          throw new Error('PDF.js not available');
        }

        const loadingTask = pdfjsLib.getDocument({ data: uint8 });
        const pdf = await loadingTask.promise;
        const numPages = pdf.numPages;

        if (activePreviewFileId !== cacheKey) return;

        activeDocPreview = {
          fileId: cacheKey,
          type: 'pdf',
          pdfDoc: pdf,
          pptxData: null,
          numPages: numPages,
          currentPage: 1,
          file: file,
          isRendering: false,
          pendingPageNum: null
        };

        previewCache.set(cacheKey, {
          type: 'pdf',
          pdfDoc: pdf,
          numPages: numPages,
          realDownloadUrl: file.realDownloadUrl || file.url
        });

        await renderPdfDocPage(1);
        return;
      }

      // 2. Image Preview
      if ((isImage || contentType.startsWith('image/')) && !isHtmlPage) {
        hidePageNavControls();
        activeDocPreview = null;
        const contentArea = document.getElementById('insp-preview-content-area') || frame;
        const blob = new Blob([arrayBuffer], { type: contentType || 'image/png' });
        const blobUrl = URL.createObjectURL(blob);
        contentArea.innerHTML = '';
        const img = document.createElement('img');
        img.className = 'insp-preview-img';
        img.src = blobUrl;
        img.alt = file.title;
        img.title = file.title || 'Image Preview';
        contentArea.appendChild(img);
        previewCache.set(cacheKey, { type: 'image', src: blobUrl, realDownloadUrl: file.realDownloadUrl || file.url });
        return;
      }

// 3. PowerPoint Presentation (.pptx, .ppt) via pptx-viewer library
      const isPresentation = ext === 'pptx' || ext === 'ppt' || contentType.includes('presentation') || contentType.includes('powerpoint');
      if (isPresentation && !isHtmlPage && arrayBuffer) {
        await renderPptxWithLibrary(contentArea, file, arrayBuffer);
        return;
      }

      // 4. Other Office Documents (.docx via JSZip)
      const isZipMagic = uint8.length >= 4 && uint8[0] === 0x50 && uint8[1] === 0x4B && uint8[2] === 0x03 && uint8[3] === 0x04;
      if ((isOffice || isZipMagic) && !isHtmlPage) {
        const officeData = await materialsParseOfficePreview(arrayBuffer, ext);
        if (officeData) {
          if (activePreviewFileId !== cacheKey) return;
          const cachedOfficeData = { ...officeData, realDownloadUrl: file.realDownloadUrl || file.url };

          if (officeData.type === 'office_image') {
            hidePageNavControls();
            activeDocPreview = null;
            if (officeData.badge === 'PPTX') {
              file.ext = 'pptx';
              file.badge = { label: 'PPTX', cls: 'badge-pptx' };
              updateSidebarFileBadge(file.id, file.badge);
              persistCoursesCache();
            }
            const contentArea = document.getElementById('insp-preview-content-area') || frame;
            contentArea.innerHTML = '';
            const wrap = document.createElement('div');
            wrap.className = 'insp-canvas-wrap';
            wrap.title = file.title || 'Document Preview';
            contentArea.appendChild(wrap);
            previewCache.set(cacheKey, cachedOfficeData);
            return;
          }

          if (officeData.type === 'docx_doc') {
            hidePageNavControls();
            activeDocPreview = null;
            ext = 'docx';
            file.ext = 'docx';
            file.badge = { label: 'DOCX', cls: 'badge-docx' };
            updateSidebarFileBadge(file.id, file.badge);
            const inspTypeBadge = document.getElementById('insp-type-badge');
            if (inspTypeBadge) inspTypeBadge.textContent = 'DOCX';
            const inspDownloadText = document.getElementById('insp-download-text');
            if (inspDownloadText) inspDownloadText.textContent = 'Download Local Copy (.docx)';
            persistCoursesCache();
            renderDocCard(frame, file, officeData);
            previewCache.set(cacheKey, cachedOfficeData);
            return;
          }
        }
      }

      // 4. Plaintext / Source Code Preview
      if (isTextExt && !isHtmlPage) {
        hidePageNavControls();
        activeDocPreview = null;
        const textDecoder = new TextDecoder('utf-8');
        const decodedText = textDecoder.decode(uint8.subarray(0, 4000));
        const previewSlice = decodedText.slice(0, 1000);
        const contentArea = document.getElementById('insp-preview-content-area') || frame;
        contentArea.innerHTML = '';
        const textDiv = document.createElement('div');
        textDiv.className = 'insp-preview-text';
        textDiv.textContent = previewSlice;
        textDiv.title = file.title || 'Text Preview';
        contentArea.appendChild(textDiv);
        previewCache.set(cacheKey, { type: 'text', text: previewSlice, realDownloadUrl: file.realDownloadUrl || file.url });
        return;
      }

      // 5. Fallback for unauthenticated or non-previewable files
      if (isOffice && (ext === 'pptx' || ext === 'ppt')) {
        renderPlaceholder(frame, file, 'Click Full Reader to view PowerPoint presentation');
        return;
      }

      if (isHtmlPage) {
        renderPlaceholder(frame, file, 'Click Full Reader to open directly in SPeCTRUM');
        return;
      }

      renderPlaceholder(frame, file, isOffice ? 'Click Full Reader to download or view' : 'Document');
    } catch (err) {
      console.warn('Mini preview failed:', err);
      if (activePreviewFileId === cacheKey) {
        if (err && err.isAuthRequired) {
          renderAuthPromptPlaceholder(frame, file);
          return;
        }
        if (ext === 'pptx' || ext === 'ppt') {
          renderPlaceholder(frame, file, 'Click Full Reader to view PowerPoint presentation');
          return;
        }
        renderPlaceholder(frame, file, 'Click Full Reader to open in SPeCTRUM');
      }
    }
  }

  function attachPdfPanFeature(wrap, canvas) {
    if (!wrap || !canvas) return;

    let isPointerDown = false;
    let startX = 0;
    let startY = 0;
    let initialPanX = pdfPanX;
    let initialPanY = pdfPanY;
    let hasMoved = false;

    const updateTransform = (x, y) => {
      canvas.style.transform = `translate(${x}px, ${y}px)`;
    };
    updateTransform(pdfPanX, pdfPanY);

    const onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target.closest('.insp-page-nav-bar') || e.target.closest('.insp-side-nav-btn')) return;

      isPointerDown = true;
      hasMoved = false;
      startX = e.clientX;
      startY = e.clientY;
      initialPanX = pdfPanX;
      initialPanY = pdfPanY;

      wrap.classList.add('is-panning');
      canvas.classList.add('is-panning');

      try {
        wrap.setPointerCapture(e.pointerId);
      } catch (err) {}
    };

    const onPointerMove = (e) => {
      if (!isPointerDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!hasMoved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        hasMoved = true;
      }

      if (hasMoved) {
        pdfPanX = initialPanX + dx;
        pdfPanY = initialPanY + dy;
        updateTransform(pdfPanX, pdfPanY);
      }
    };

    const onPointerUp = (e) => {
      if (!isPointerDown) return;
      isPointerDown = false;

      wrap.classList.remove('is-panning');
      canvas.classList.remove('is-panning');

      try {
        wrap.releasePointerCapture(e.pointerId);
      } catch (err) {}
    };

    wrap.addEventListener('pointerdown', onPointerDown);
    wrap.addEventListener('pointermove', onPointerMove);
    wrap.addEventListener('pointerup', onPointerUp);
    wrap.addEventListener('pointercancel', onPointerUp);

    // Prevent native image drag
    canvas.addEventListener('dragstart', (e) => e.preventDefault());

    // Mouse wheel pan (trackpad scroll & wheel)
    wrap.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      pdfPanX -= e.deltaX;
      pdfPanY -= e.deltaY;
      updateTransform(pdfPanX, pdfPanY);
    }, { passive: false });

    // Double-click to reset pan
    wrap.addEventListener('dblclick', (e) => {
      if (e.target.closest('.insp-page-nav-bar') || e.target.closest('.insp-side-nav-btn')) return;
      e.preventDefault();
      pdfPanX = 0;
      pdfPanY = 0;
      canvas.style.transition = 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)';
      updateTransform(0, 0);
      setTimeout(() => {
        if (canvas) canvas.style.transition = '';
      }, 220);
    });

    // Prevent click propagation when dragging, do not download on preview click
    wrap.onclick = (e) => {
      if (hasMoved) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
  }

  async function renderPdfDocPage(pageNum) {
    if (!activeDocPreview || !activeDocPreview.pdfDoc) return;
    const numPages = activeDocPreview.numPages || 1;
    pageNum = Math.max(1, Math.min(pageNum, numPages));
    activeDocPreview.currentPage = pageNum;

    const frame = document.querySelector('.insp-mini-preview-frame');
    if (!frame) return;
    const contentArea = document.getElementById('insp-preview-content-area') || frame;

    updatePageNavControls(pageNum, numPages);

    if (activeDocPreview.isRendering) {
      activeDocPreview.pendingPageNum = pageNum;
      return;
    }
    activeDocPreview.isRendering = true;

    try {
      const page = await activeDocPreview.pdfDoc.getPage(pageNum);
      const rect = frame.getBoundingClientRect();
      const frameWidth = (rect.width && rect.width > 50) ? rect.width : (frame.clientWidth || 400);
      const frameHeight = (rect.height && rect.height > 50) ? rect.height : (frame.clientHeight || 450);

      const unscaledViewport = page.getViewport({ scale: 1 });
      const padX = 24;
      const padY = numPages > 1 ? 52 : 24;
      const scaleX = (frameWidth - padX) / unscaledViewport.width;
      const scaleY = (frameHeight - padY) / unscaledViewport.height;
      const fitScale = Math.min(scaleX, scaleY);
      const zoomFactor = (typeof currentPreviewZoom === 'number' && currentPreviewZoom > 0) ? currentPreviewZoom : 1.0;
      const displayScale = Math.max(fitScale, 0.35) * zoomFactor;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const renderViewport = page.getViewport({ scale: displayScale * dpr });

      const canvas = document.createElement('canvas');
      canvas.className = 'insp-preview-canvas';
      if (zoomFactor > 1.0) {
        canvas.classList.add('is-zoomed');
      }
      const context = canvas.getContext('2d');
      canvas.width = renderViewport.width;
      canvas.height = renderViewport.height;
      const cssW = Math.floor(renderViewport.width / dpr);
      const cssH = Math.floor(renderViewport.height / dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      await page.render({
        canvasContext: context,
        viewport: renderViewport
      }).promise;

      if (!activeDocPreview || activeDocPreview.currentPage !== pageNum) {
        return;
      }

            contentArea.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = 'insp-canvas-wrap';
      wrap.title = 'Drag to pan · Double-click to center';
      wrap.appendChild(canvas);

      if (numPages > 1) {
        const pill = document.createElement('div');
        pill.className = 'insp-preview-page-pill';
        pill.textContent = `${pageNum} / ${numPages} pgs`;
        wrap.appendChild(pill);
      }

      attachPdfPanFeature(wrap, canvas);
      contentArea.appendChild(wrap);
    } catch (err) {
      console.warn('[SPeCTRUM Pro] renderPdfDocPage error:', err);
    } finally {
      if (activeDocPreview) {
        activeDocPreview.isRendering = false;
        if (activeDocPreview.pendingPageNum && activeDocPreview.pendingPageNum !== pageNum) {
          const nextP = activeDocPreview.pendingPageNum;
          activeDocPreview.pendingPageNum = null;
          renderPdfDocPage(nextP);
        }
      }
    }
  }

  // --- PPTX Presentation Rendering via pptx-viewer library ---
  function openPptxFullReader(file) {
    const targetUrl = file.realDownloadUrl || file.url || '';
    const title = file.title || 'Presentation';
    const readerUrl = chrome.runtime?.getURL
      ? chrome.runtime.getURL(`popup/pptx_viewer.html?url=${encodeURIComponent(targetUrl)}&title=${encodeURIComponent(title)}`)
      : `pptx_viewer.html?url=${encodeURIComponent(targetUrl)}&title=${encodeURIComponent(title)}`;

    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: readerUrl });
    } else {
      window.open(readerUrl, '_blank');
    }
  }
  function ensurePptxLibraryLoaded() {
    if (window.pptxVanillaBundle?.createPptxViewer || window.createPptxViewer) {
      return Promise.resolve();
    }
    if (pptxScriptLoadingPromise) return pptxScriptLoadingPromise;

    pptxScriptLoadingPromise = new Promise((resolve, reject) => {
      try {
        if (!document.querySelector('link[href*="pptx-vanilla-viewer"]')) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = '../libs/pptx-vanilla-viewer.styles.css';
          document.head.appendChild(link);
        }
        const script = document.createElement('script');
        script.src = '../libs/pptx-vanilla-viewer.bundle.js';
        script.onload = () => resolve();
        script.onerror = (e) => reject(new Error('Failed to load presentation engine'));
        document.body.appendChild(script);
      } catch (e) {
        reject(e);
      }
    });
    return pptxScriptLoadingPromise;
  }

  async function renderPptxWithLibrary(contentArea, file, arrayBuffer) {
    hidePageNavControls();
    contentArea.innerHTML = '';

    if (activeDocPreview && activeDocPreview.pptxViewer) {
      try { activeDocPreview.pptxViewer.destroy?.(); } catch (e) {}
      activeDocPreview = null;
    }

    // Resolve ChristopherVR createPptxViewer factory (lazy-loaded on demand)
    let createViewerFn = (window.pptxVanillaBundle && window.pptxVanillaBundle.createPptxViewer) ||
                         window.createPptxViewer;

    if (!createViewerFn) {
      renderPlaceholder(contentArea, file, 'Loading presentation engine...');
      try {
        await ensurePptxLibraryLoaded();
        createViewerFn = (window.pptxVanillaBundle && window.pptxVanillaBundle.createPptxViewer) || window.createPptxViewer;
      } catch (lazyErr) {
        console.warn('[SPeCTRUM Pro] Failed to load ChristopherVR viewer engine:', lazyErr);
      }
    }

    if (!createViewerFn) {
      console.warn('[SPeCTRUM Pro] ChristopherVR viewer engine not ready yet.');
      renderPlaceholder(contentArea, file, 'Click Full Reader to view PowerPoint presentation');
      return;
    }

    // Update Full Reader button target
    const inspOpenReaderBtn = document.getElementById('insp-open-reader-btn');
    if (inspOpenReaderBtn) {
      const openTarget = file.realDownloadUrl || file.url || '';
      if (openTarget) {
        const fullReaderUrl = chrome.runtime?.getURL
          ? chrome.runtime.getURL(`popup/pptx_viewer.html?url=${encodeURIComponent(openTarget)}&title=${encodeURIComponent(file.title || 'Presentation')}`)
          : `pptx_viewer.html?url=${encodeURIComponent(openTarget)}&title=${encodeURIComponent(file.title || 'Presentation')}`;
        inspOpenReaderBtn.href = fullReaderUrl;
        inspOpenReaderBtn.target = '_blank';
        inspOpenReaderBtn.title = 'Open in Fullscreen Reader tab';
      }
    }

    // Create container inside contentArea
    const hostEl = document.createElement('div');
    hostEl.className = 'insp-pptx-viewer-container';
    hostEl.style.cssText = 'width:100%;height:100%;min-height:280px;position:relative;overflow:hidden;display:flex;background:transparent;';
    contentArea.appendChild(hostEl);

    const isDarkTheme = document.documentElement.getAttribute('data-theme') === 'dark' ||
                        document.documentElement.getAttribute('data-theme') === 'glass' ||
                        document.body.classList.contains('has-custom-bg');

    try {
      const viewer = createViewerFn(hostEl, {
        source: arrayBuffer,
        locale: 'en',
        editable: false,                // View mode: no editing handles or gestures
        readOnly: true,                 // Engine read-only state
        showToolbar: false,             // Suppress ribbon toolbar completely
        showThumbnails: false,          // Slide expands to 100% of the preview panel
        showInspector: false,           // Completely removes property inspector panel
        showFormatToolbar: false,       // Suppress format bar
        showCompatibilityToasts: false, // Suppress warning toasts
        googleFonts: false,             // Keep slide rendering strictly offline/local
        customization: {
          hiddenPanels: [
            'inspector',
            'selectionPane',
            'findReplace',
            'accessibilityPane',
            'comparePane',
            'notes',
            'quickAccessToolbar',
            'titleBar'
          ],
          disabledFeatures: ['ai', 'collaboration', 'comments', 'editPoints'],
          capabilities: {
            edit: false,
            comment: false
          }
        },
        fitPadding: 8,
        theme: isDarkTheme ? (window.pptxVanillaBundle?.vermilionDarkTheme || { colors: { primary: '#fb923c' } })
                           : (window.pptxVanillaBundle?.vermilionLightTheme || { colors: { primary: '#0284c7' } }),
        onLoad: ({ slideCount }) => {
          const total = slideCount || 1;
          activeDocPreview = {
            type: 'pptx',
            fileId: file.url || file.id,
            pptxViewer: viewer,
            numPages: total,
            currentPage: 1,
            file: file
          };
          initPageNavControls();
          initPreviewZoomControls();
          updatePageNavControls(1, total);

          previewCache.set(file.url || file.id, {
            type: 'pptx_loaded',
            arrayBuffer: arrayBuffer,
            totalSlides: total,
            realDownloadUrl: file.realDownloadUrl || file.url
          });

          setTimeout(() => {
            try { viewer.zoomToFit?.(); } catch (e) {}
          }, 60);
        },
        onSlideChange: (idx) => {
          if (activeDocPreview && activeDocPreview.pptxViewer === viewer) {
            activeDocPreview.currentPage = idx + 1;
            updatePageNavControls(idx + 1, activeDocPreview.numPages);
          }
        },
        onError: (err) => {
          console.warn('[SPeCTRUM Pro] PPTX Viewer Error:', err);
          renderPlaceholder(contentArea, file, 'Unable to render presentation slide.');
        }
      });

    } catch (err) {
      console.warn('[SPeCTRUM Pro] renderPptxWithLibrary error:', err);
      renderPlaceholder(contentArea, file, 'Unable to display presentation.');
    }
  }


  function goToDocPage(pageNum) {
    pdfPanX = 0; pdfPanY = 0; // reset on page change
    if (!activeDocPreview) return;
    const numPages = activeDocPreview.numPages || 1;
    if (pageNum < 1 || pageNum > numPages) return;
    if (activeDocPreview.type === 'pdf') {
      renderPdfDocPage(pageNum);
    } else if (activeDocPreview.type === 'pptx' && activeDocPreview.pptxViewer) {
      activeDocPreview.pptxViewer.goToSlide(pageNum - 1);
      activeDocPreview.currentPage = pageNum;
      updatePageNavControls(pageNum, activeDocPreview.pptxViewer.getSlideCount());
    }
  }

  function updatePageNavControls(pageNum, totalPages) {
    const counter = document.getElementById('insp-page-counter');
    const prevBtn = document.getElementById('insp-page-prev-btn');
    const nextBtn = document.getElementById('insp-page-next-btn');
    const sidePrev = document.getElementById('insp-side-prev-btn');
    const sideNext = document.getElementById('insp-side-next-btn');
    const navBar = document.getElementById('insp-page-nav-bar');

    if (totalPages > 1) {
      if (navBar) navBar.style.display = 'flex';
      if (sidePrev) sidePrev.style.display = 'flex';
      if (sideNext) sideNext.style.display = 'flex';

      const label = (activeDocPreview && activeDocPreview.type === 'pptx') ? 'slides' : 'pgs';
      if (counter) counter.textContent = `${pageNum} / ${totalPages} ${label}`;

      if (prevBtn) prevBtn.disabled = (pageNum <= 1);
      if (nextBtn) nextBtn.disabled = (pageNum >= totalPages);
      if (sidePrev) sidePrev.disabled = (pageNum <= 1);
      if (sideNext) sideNext.disabled = (pageNum >= totalPages);
    } else {
      if (navBar) navBar.style.display = 'none';
      if (sidePrev) sidePrev.style.display = 'none';
      if (sideNext) sideNext.style.display = 'none';
    }
  }

  function hidePageNavControls() {
    const navBar = document.getElementById('insp-page-nav-bar');
    const sidePrev = document.getElementById('insp-side-prev-btn');
    const sideNext = document.getElementById('insp-side-next-btn');
    if (navBar) navBar.style.display = 'none';
    if (sidePrev) sidePrev.style.display = 'none';
    if (sideNext) sideNext.style.display = 'none';
  }
  function initPageNavControls() {
    if (pageNavListenersInitialized) return;
    pageNavListenersInitialized = true;

    const btnPrevPage = document.getElementById('insp-page-prev-btn');
    const btnNextPage = document.getElementById('insp-page-next-btn');
    const btnSidePrev = document.getElementById('insp-side-prev-btn');
    const btnSideNext = document.getElementById('insp-side-next-btn');

    if (btnPrevPage) {
      btnPrevPage.addEventListener('click', (e) => {
        e.stopPropagation();
        if (activeDocPreview) goToDocPage(activeDocPreview.currentPage - 1);
      });
    }
    if (btnNextPage) {
      btnNextPage.addEventListener('click', (e) => {
        e.stopPropagation();
        if (activeDocPreview) goToDocPage(activeDocPreview.currentPage + 1);
      });
    }
    if (btnSidePrev) {
      btnSidePrev.addEventListener('click', (e) => {
        e.stopPropagation();
        if (activeDocPreview) goToDocPage(activeDocPreview.currentPage - 1);
      });
    }
    if (btnSideNext) {
      btnSideNext.addEventListener('click', (e) => {
        e.stopPropagation();
        if (activeDocPreview) goToDocPage(activeDocPreview.currentPage + 1);
      });
    }

    // Keyboard listener: Left and Right Arrow keys or PageUp/PageDown
    window.addEventListener('keydown', (e) => {
      if (!fileInspectorPane || fileInspectorPane.style.display === 'none') return;
      if (!activeDocPreview || (activeDocPreview.numPages || 1) <= 1) return;

      const activeTag = (document.activeElement && document.activeElement.tagName) || '';
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) {
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToDocPage(activeDocPreview.currentPage - 1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToDocPage(activeDocPreview.currentPage + 1);
      }
    });
  }

  function applyPreviewZoom(newZoom) {
    newZoom = Math.max(0.5, Math.min(2.5, Math.round(newZoom * 100) / 100));
    currentPreviewZoom = newZoom;

    // Update UI badge
    const zoomValEl = document.getElementById('insp-zoom-val');
    if (zoomValEl) {
      zoomValEl.textContent = `${Math.round(currentPreviewZoom * 100)}%`;
    }

    const zoomOutBtn = document.getElementById('insp-zoom-out-btn');
    const zoomInBtn = document.getElementById('insp-zoom-in-btn');
    if (zoomOutBtn) zoomOutBtn.disabled = currentPreviewZoom <= 0.5;
    if (zoomInBtn) zoomInBtn.disabled = currentPreviewZoom >= 2.5;

    // Apply to active preview
    if (activeDocPreview && activeDocPreview.type === 'pdf') {
      renderPdfDocPage(activeDocPreview.currentPage || 1);
    } else {
      const canvas = document.querySelector('.insp-preview-canvas');
      if (canvas) {
        canvas.style.transform = `scale(${currentPreviewZoom})`;
        canvas.style.transformOrigin = 'center center';
        if (currentPreviewZoom > 1.0) canvas.classList.add('is-zoomed');
        else canvas.classList.remove('is-zoomed');
      }
      const img = document.getElementById('insp-preview-img');
      if (img && img.style.display !== 'none') {
        img.style.transform = `scale(${currentPreviewZoom})`;
        img.style.transformOrigin = 'center center';
      }
      const box = document.querySelector('.insp-slide-preview-box, .insp-doc-preview-box') || document.getElementById('insp-preview-text');
      if (box) {
        box.style.transform = `scale(${currentPreviewZoom})`;
        box.style.transformOrigin = 'top left';
      }
    }
  }

  function zoomInPreview() {
    const next = ZOOM_LEVELS.find(z => z > currentPreviewZoom + 0.02);
    applyPreviewZoom(next || Math.min(2.5, currentPreviewZoom + 0.25));
  }

  function zoomOutPreview() {
    const prev = [...ZOOM_LEVELS].reverse().find(z => z < currentPreviewZoom - 0.02);
    applyPreviewZoom(prev || Math.max(0.5, currentPreviewZoom - 0.25));
  }

  function resetPreviewZoom() {
    pdfPanX = 0; pdfPanY = 0; // reset on zoom reset
    applyPreviewZoom(1.0);
  }
  function togglePreviewFrameExpand() {
    const pane = document.getElementById('file-inspector-pane');
    const expandBtn = document.getElementById('insp-frame-expand-btn');
    const maxIcon = document.getElementById('insp-expand-icon-max');
    const restoreIcon = document.getElementById('insp-expand-icon-restore');
    if (!pane) return;

    isPreviewFrameMaximized = !isPreviewFrameMaximized;
    pane.classList.toggle('is-preview-maximized', isPreviewFrameMaximized);

    if (expandBtn) {
      expandBtn.classList.toggle('is-expanded', isPreviewFrameMaximized);
      expandBtn.title = isPreviewFrameMaximized ? 'Restore Preview Layout' : 'Maximize Preview Area';
    }
    if (maxIcon) maxIcon.style.display = isPreviewFrameMaximized ? 'none' : 'block';
    if (restoreIcon) restoreIcon.style.display = isPreviewFrameMaximized ? 'block' : 'none';

    // If inspector pane is narrow, also expand the layout width for maximum comfort
    const layout = document.querySelector('.materials-workspace-layout');
    if (isPreviewFrameMaximized && layout) {
      const currentW = pane.offsetWidth;
      const targetW = Math.round(layout.clientWidth * 0.60);
      if (currentW < targetW) {
        layout.style.setProperty('--inspector-width', `${targetW}px`);
      }
    }

    // Re-render PDF to fit sharp dimensions
    if (activeDocPreview && activeDocPreview.type === 'pdf') {
      setTimeout(() => {
        renderPdfDocPage(activeDocPreview.currentPage || 1);
      }, 50);
    }
  }
  function initPreviewZoomControls() {
    if (previewZoomInitialized) return;
    previewZoomInitialized = true;

    const btnZoomOut = document.getElementById('insp-zoom-out-btn');
    const btnZoomIn = document.getElementById('insp-zoom-in-btn');
    const btnZoomReset = document.getElementById('insp-zoom-reset-btn');
    const btnFrameExpand = document.getElementById('insp-frame-expand-btn');

    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        zoomOutPreview();
      });
    }

    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        zoomInPreview();
      });
    }

    if (btnZoomReset) {
      btnZoomReset.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        resetPreviewZoom();
      });
    }

    if (btnFrameExpand) {
      btnFrameExpand.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        togglePreviewFrameExpand();
      });
    }

    // Keyboard shortcuts when inspector is open:
    // + / =: zoom in
    // - / _: zoom out
    // 0: reset zoom
    window.addEventListener('keydown', (e) => {
      const pane = document.getElementById('file-inspector-pane');
      if (!pane || pane.style.display === 'none') return;

      const activeTag = (document.activeElement && document.activeElement.tagName) || '';
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) {
        return;
      }

      if (e.key === '+' || e.key === '=' || (e.ctrlKey && (e.key === '+' || e.key === '='))) {
        e.preventDefault();
        zoomInPreview();
      } else if (e.key === '-' || e.key === '_' || (e.ctrlKey && (e.key === '-' || e.key === '_'))) {
        e.preventDefault();
        zoomOutPreview();
      } else if (e.key === '0' || (e.ctrlKey && e.key === '0')) {
        e.preventDefault();
        resetPreviewZoom();
      }
    });
  }
  function initInspectorResizer() {
    if (inspectorResizerInitialized) return;
    inspectorResizerInitialized = true;

    const resizer = document.getElementById('inspector-resizer');
    const pane = document.getElementById('file-inspector-pane');
    const layout = document.querySelector('.materials-workspace-layout');
    const btnExpand = document.getElementById('btn-toggle-expand-inspector');

    if (!resizer || !pane || !layout) return;

    // Restore saved width if available
    const savedWidthStr = localStorage.getItem('spectrum_inspector_width');
    if (savedWidthStr) {
      const savedWidth = parseInt(savedWidthStr, 10);
      if (savedWidth && savedWidth >= 320 && savedWidth <= 1600) {
        layout.style.setProperty('--inspector-width', `${savedWidth}px`);
        if (btnExpand) {
          const isNearHalf = (savedWidth / (layout.clientWidth || 1000)) >= 0.46;
          btnExpand.classList.toggle('is-expanded', isNearHalf);
        }
      }
    }

    let isDragging = false;
    let startX = 0;
    let startWidth = 0;

    resizer.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return; // Only left-click
      isDragging = true;
      startX = e.clientX;
      startWidth = pane.offsetWidth;

      document.body.classList.add('is-inspector-dragging');
      layout.classList.add('is-resizing-active');
      resizer.classList.add('is-active');

      const onMouseMove = (ev) => {
        if (!isDragging) return;
        const containerRect = layout.getBoundingClientRect();
        // Since inspector is on the right, dragging left increases width
        let newWidth = containerRect.right - ev.clientX;
        const minW = 320;
        const maxW = Math.max(minW, containerRect.width - 240);
        newWidth = Math.max(minW, Math.min(newWidth, maxW));

        layout.style.setProperty('--inspector-width', `${newWidth}px`);

        if (btnExpand) {
          const isNearHalf = (newWidth / containerRect.width) >= 0.46;
          btnExpand.classList.toggle('is-expanded', isNearHalf);
        }
      };

      const onMouseUp = () => {
        if (!isDragging) return;
        isDragging = false;
        document.body.classList.remove('is-inspector-dragging');
        layout.classList.remove('is-resizing-active');
        resizer.classList.remove('is-active');
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);

        const currentW = pane.offsetWidth;
        localStorage.setItem('spectrum_inspector_width', String(currentW));

        // Re-render PDF page at sharp new canvas dimensions
        if (activeDocPreview && activeDocPreview.type === 'pdf') {
          renderPdfDocPage(activeDocPreview.currentPage);
        }
      };

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
      e.preventDefault();
    });

    // Double-click on resizer: toggle between 50% split view and default 480px
    resizer.addEventListener('dblclick', () => {
      toggleInspectorExpand();
    });

    // Click on Expand toggle button in inspector header:
    if (btnExpand) {
      btnExpand.addEventListener('click', () => {
        toggleInspectorExpand();
      });
    }

    function updateInspectorExpandUI(isFull) {
      if (btnExpand) {
        btnExpand.classList.toggle('is-expanded', isFull);
        btnExpand.title = isFull ? 'Collapse to split view' : 'Expand to full panel';
      }
      const btnTabExpand = document.getElementById('insp-btn-toggle-expand');
      if (btnTabExpand) {
        btnTabExpand.classList.toggle('is-expanded', isFull);
        btnTabExpand.title = isFull ? 'Collapse to split view' : 'Expand to full panel';
      }
      const expandTextEl = document.getElementById('insp-expand-btn-text');
      if (expandTextEl) {
        const word = isFull
          ? (typeof materialsT === 'function' ? materialsT('materials', 'collapse') : 'Collapse')
          : (typeof materialsT === 'function' ? materialsT('materials', 'expand') : 'Expand');
        expandTextEl.textContent = word;
      }
    }

    function toggleInspectorExpand(forceState) {
      const isFull = typeof forceState === 'boolean'
        ? forceState
        : !layout.classList.contains('is-inspector-full');

      if (isFull) {
        layout.classList.add('is-inspector-full');
      } else {
        layout.classList.remove('is-inspector-full');
      }

      updateInspectorExpandUI(isFull);

      // Trigger redraw/refit for PDF and PPTX viewers to fill full panel
      setTimeout(() => {
        if (activeDocPreview && activeDocPreview.type === 'pdf') {
          renderPdfDocPage(activeDocPreview.currentPage || 1);
        } else if (activeDocPreview && activeDocPreview.type === 'pptx' && activeDocPreview.pptxViewer) {
          try { activeDocPreview.pptxViewer.zoomToFit?.(); } catch (e) {}
        }
      }, 100);

      setTimeout(() => {
        if (activeDocPreview && activeDocPreview.type === 'pdf') {
          renderPdfDocPage(activeDocPreview.currentPage || 1);
        } else if (activeDocPreview && activeDocPreview.type === 'pptx' && activeDocPreview.pptxViewer) {
          try { activeDocPreview.pptxViewer.zoomToFit?.(); } catch (e) {}
        }
      }, 250);
    }

    window.toggleInspectorExpand = toggleInspectorExpand;
    window.updateInspectorExpandUI = updateInspectorExpandUI;

    const btnTabExpand = document.getElementById('insp-btn-toggle-expand');
    if (btnTabExpand) {
      btnTabExpand.addEventListener('click', () => {
        toggleInspectorExpand();
      });
    }
  }

  function renderDocCard(frame, file, data) {
    hidePageNavControls();
    const contentArea = document.getElementById('insp-preview-content-area') || frame;
    contentArea.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'insp-doc-preview-box';

    const paragraphsHtml = (data.paragraphs || []).map(p => {
      const clean = p.trim();
      const isTitle = clean.length < 90 && /^(wia\d+|wix\d+|kue\d+|kua\d+|kcx\d+|[a-z]{3}\d{4})\b/i.test(clean);
      const isHeading = !isTitle && (
        (clean.length < 120 && /^(question\s*\d+|tutorial\s*\d+|lab\s*\d+|assignment\s*\d+|section\s*\d+|chapter\s*\d+|part\s*[a-z0-9]|task\s*\d+|activity\s*\d+|case\s*study|exercise\s*\d+)/i.test(clean)) ||
        (clean.length < 80 && clean.endsWith(':'))
      );
      const isSubheading = !isTitle && !isHeading && (clean.length < 80 && /^(learning\s*outcomes?|objectives?|instructions?|overview|background|scenario|requirements?|deliverables?)\b/i.test(clean));

      let cls = 'insp-doc-p';
      if (isTitle) cls += ' is-title';
      else if (isHeading) cls += ' is-heading';
      else if (isSubheading) cls += ' is-subheading';

      return `<p class="${cls}">${materialsEscapeHtml(clean)}</p>`;
    }).join('');

    box.innerHTML = `
      <div class="insp-slide-preview-header">
        <span class="insp-slide-badge" style="color:#2563EB;background:#EFF6FF;border-color:rgba(37,99,235,0.25);">📄 ${materialsEscapeHtml(data.badge || 'DOCX')}</span>
        <span class="insp-slide-count-pill">Word Document · ${(data.paragraphs || []).length} paragraphs</span>
      </div>
      <div class="insp-doc-body">
        ${paragraphsHtml || `<div style="font-size:13px;color:var(--text-muted);font-style:italic;padding:12px 0;">No text excerpt could be extracted. Click Open Full Reader to view this document.</div>`}
      </div>
    `;
    contentArea.appendChild(box);
  }

  function renderFolderPreview(frame, file, folderFiles) {
    hidePageNavControls();
    const contentArea = document.getElementById('insp-preview-content-area') || frame;
    contentArea.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'insp-folder-preview-box';
    box.innerHTML = `
      <div class="insp-folder-header">📁 Folder Files (${folderFiles.length})</div>
      ${folderFiles.map(ff => `
        <div class="insp-folder-item">
          <span class="insp-folder-item-name" title="${materialsEscapeHtml(ff.name)}">${materialsEscapeHtml(ff.name)}</span>
          <a href="${materialsEscapeHtml(ff.url)}" target="_blank" class="insp-folder-item-btn">Open ↗</a>
        </div>
      `).join('')}
    `;
    contentArea.appendChild(box);
  }

  function renderCachedPreview(frame, file, cached) {
    if (cached && cached.realDownloadUrl && !file.realDownloadUrl) {
      file.realDownloadUrl = cached.realDownloadUrl;
    }
    const inspOpenReaderBtn = document.getElementById('insp-open-reader-btn');
    if (inspOpenReaderBtn) {
      const openTarget = file.realDownloadUrl || file.url || '#';
      const isPpt = (file.title || '').match(/\.(pptx?|ppsx?)$/i);
      if (isPpt && openTarget !== '#') {
        const fullReaderUrl = chrome.runtime?.getURL
          ? chrome.runtime.getURL(`popup/pptx_viewer.html?url=${encodeURIComponent(openTarget)}&title=${encodeURIComponent(file.title || 'Presentation')}`)
          : `pptx_viewer.html?url=${encodeURIComponent(openTarget)}&title=${encodeURIComponent(file.title || 'Presentation')}`;
        inspOpenReaderBtn.href = fullReaderUrl;
        inspOpenReaderBtn.target = '_blank';
        inspOpenReaderBtn.title = 'Open in PPTX Presentation Reader';
      } else {
        inspOpenReaderBtn.href = openTarget;
      }
    }
    const openUrl = file.realDownloadUrl || file.url;

    if (cached.type === 'pdf' && cached.pdfDoc) {
      activeDocPreview = {
        fileId: file.url || file.id,
        type: 'pdf',
        pdfDoc: cached.pdfDoc,
        pptxData: null,
        numPages: cached.numPages,
        currentPage: 1,
        file: file,
        isRendering: false,
        pendingPageNum: null
      };
      renderPdfDocPage(1);
      return;
    } else if (cached.type === 'pdf' && cached.canvas) {
      hidePageNavControls();
      const contentArea = document.getElementById('insp-preview-content-area') || frame;
      contentArea.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = 'insp-canvas-wrap';
      wrap.title = 'Click to open document in new tab';
      wrap.appendChild(cached.canvas);
      if (cached.numPages > 1) {
        const pill = document.createElement('div');
        pill.className = 'insp-preview-page-pill';
        pill.textContent = `1 / ${cached.numPages} pgs`;
        wrap.appendChild(pill);
      }
      // No download on preview click
      contentArea.appendChild(wrap);
    } else if (cached.type === 'pptx_loaded' && cached.arrayBuffer) {
      const contentArea = document.getElementById('insp-preview-content-area') || frame;
      renderPptxWithLibrary(contentArea, file, cached.arrayBuffer);
      return;
    } else if (cached.type === 'pptx_loaded') {
      hidePageNavControls();
      renderPlaceholder(frame, file, 'PowerPoint Presentation. Click Full Reader to view.');
      return;
    } else if (cached.type === 'image' || cached.type === 'office_image') {
      hidePageNavControls();
      const contentArea = document.getElementById('insp-preview-content-area') || frame;
      contentArea.innerHTML = '';
      const img = document.createElement('img');
      img.className = 'insp-preview-img';
      img.src = cached.src;
      // No download on preview click
      contentArea.appendChild(img);
    } else if (cached.type === 'docx_doc') {
      hidePageNavControls();
      file.ext = 'docx';
      file.badge = { label: 'DOCX', cls: 'badge-docx' };
      updateSidebarFileBadge(file.id, file.badge);
      const inspTypeBadge = document.getElementById('insp-type-badge');
      if (inspTypeBadge) inspTypeBadge.textContent = 'DOCX';
      const inspDownloadText = document.getElementById('insp-download-text');
      if (inspDownloadText) inspDownloadText.textContent = 'Download Local Copy (.docx)';
      renderDocCard(frame, file, cached);
    } else if (cached.type === 'folder_list') {
      hidePageNavControls();
      renderFolderPreview(frame, file, cached.folderFiles || []);
    } else if (cached.type === 'text') {
      hidePageNavControls();
      const contentArea = document.getElementById('insp-preview-content-area') || frame;
      contentArea.innerHTML = '';
      const textDiv = document.createElement('div');
      textDiv.className = 'insp-preview-text';
      textDiv.textContent = cached.text;
      // No download on preview click
      contentArea.appendChild(textDiv);
    } else {
      hidePageNavControls();
      renderPlaceholder(frame, file, 'Course Material');
    }
  }

  function renderAuthPromptPlaceholder(frame, file) {
    hidePageNavControls();
    activeDocPreview = null;
    const contentArea = document.getElementById('insp-preview-content-area') || frame;
    const lang = (typeof currentLang !== 'undefined') ? currentLang : 'en';
    const titleText = (lang === 'zh') ? '需要登录 SPeCTRUM' : ((lang === 'bm') ? 'Log Masuk SPeCTRUM Diperlukan' : 'SPeCTRUM Login Required');
    const descText = (lang === 'zh') ? '请登录马来亚大学 SPeCTRUM 账户以在线预览与下载课件资料。' : ((lang === 'bm') ? 'Sila log masuk ke SPeCTRUM untuk pratonton dan muat turun bahan kursus.' : 'Please log in to UM SPeCTRUM to preview and download course materials.');
    const btnText = (lang === 'zh') ? '🔑 立即登录 SPeCTRUM' : ((lang === 'bm') ? '🔑 Log Masuk SPeCTRUM' : '🔑 Log In to SPeCTRUM');

    contentArea.innerHTML = `
      <div class="insp-preview-placeholder insp-preview-auth-prompt" title="SPeCTRUM Login Required">
        <div class="insp-placeholder-icon">🔐</div>
        <div class="insp-placeholder-title">${titleText}</div>
        <div class="insp-placeholder-desc">${descText}</div>
        <button type="button" class="insp-auth-login-btn" id="btn-insp-auth-login">${btnText}</button>
      </div>
    `;

    const btnLogin = contentArea.querySelector('#btn-insp-auth-login');
    if (btnLogin) {
      btnLogin.addEventListener('click', (e) => {
        e.preventDefault();
        if (typeof window.openSpectrumLogin === 'function') {
          window.openSpectrumLogin();
        } else {
          window.open('https://spectrum.um.edu.my/login/index.php', '_blank');
        }
        if (typeof window.showLoginPrompt === 'function') {
          window.showLoginPrompt({ reason: 'preview', showModal: true });
        }
      });
    }

    if (typeof window.startAutoLoginWatcher === 'function') {
      window.startAutoLoginWatcher();
    }
  }

  function renderPlaceholder(frame, file, note) {
    hidePageNavControls();
    activeDocPreview = null;
    const contentArea = document.getElementById('insp-preview-content-area') || frame;
    const extMatch = (file.title || '').match(/\.([a-zA-Z0-9]+)$/);
    const ext = extMatch ? extMatch[1].toUpperCase() : 'FILE';
    const isOversized = Boolean(note && (note.includes('8MB') || note.includes('large')));

    contentArea.innerHTML = `
      <div class="insp-preview-placeholder ${isOversized ? 'is-oversized' : ''}" title="Document Preview">
        <span class="insp-placeholder-badge">${ext}</span>
        <div class="insp-placeholder-icon">${isOversized ? '📦' : '📄'}</div>
        <div class="insp-placeholder-title">Document Preview</div>
        <div class="insp-placeholder-desc">${note || 'Click Full Reader to view entire document'}</div>
        ${isOversized ? `
          <button type="button" class="insp-placeholder-action-btn" id="btn-insp-placeholder-dl">
            <svg class="icon-svg" viewBox="0 0 24 24" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2.2;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download Local Copy</span>
          </button>
        ` : ''}
      </div>
    `;

    if (isOversized) {
      const dlBtn = contentArea.querySelector('#btn-insp-placeholder-dl');
      if (dlBtn) {
        dlBtn.addEventListener('click', (e) => {
          e.preventDefault();
          if (materialsCurrentInspectedFile && typeof materialsDownloadSingleFile === 'function') {
            materialsDownloadSingleFile(materialsCurrentInspectedFile.file, materialsCurrentInspectedFile.course);
          } else if (file.realDownloadUrl || file.url) {
            window.open(file.realDownloadUrl || file.url, '_blank');
          }
        });
      }
    }
  }

  function materialsOpenFileInspector(file, course) {
    pdfPanX = 0; pdfPanY = 0; // reset on open file
    if (!fileInspectorPane) return;
    materialsCurrentInspectedFile = { file, course };

    document.querySelectorAll('.file-tree-item').forEach(el => el.classList.remove('inspect-active'));
    const rowEl = document.querySelector(`.file-tree-item[data-file-id="${file.id}"]`);
    if (rowEl) rowEl.classList.add('inspect-active');

    const badge = materialsDetectFileBadge(file.title, file.url);

    const inspTypeBadge = document.getElementById('insp-type-badge');
    if (inspTypeBadge) {
      inspTypeBadge.textContent = badge.label || 'DOCUMENT';
    }

    const inspOpenReaderBtn = document.getElementById('insp-open-reader-btn');
    if (inspOpenReaderBtn) {
      const isPpt = (file.title || '').match(/\.(pptx?|ppsx?)$/i);
      if (isPpt && file.url) {
        const fullReaderUrl = chrome.runtime?.getURL
          ? chrome.runtime.getURL(`popup/pptx_viewer.html?url=${encodeURIComponent(file.url)}&title=${encodeURIComponent(file.title || 'Presentation')}`)
          : `pptx_viewer.html?url=${encodeURIComponent(file.url)}&title=${encodeURIComponent(file.title || 'Presentation')}`;
        inspOpenReaderBtn.href = fullReaderUrl;
        inspOpenReaderBtn.target = '_blank';
        inspOpenReaderBtn.title = 'Open in PPTX Presentation Reader';
      } else {
        inspOpenReaderBtn.href = file.url || '#';
        inspOpenReaderBtn.target = '_blank';
        inspOpenReaderBtn.title = 'Open Full Reader';
      }
    }

    // In the blue card, only show course name and file name:
    const inspSlideSubject = document.getElementById('insp-slide-subject');
    if (inspSlideSubject) {
      const courseName = (course.code ? `${course.code} · ` : '') + (course.title || course.name || '');
      inspSlideSubject.textContent = courseName || 'COURSE MATERIAL';
    }

    const inspSlideHeading = document.getElementById('insp-slide-heading');
    if (inspSlideHeading) {
      inspSlideHeading.textContent = file.title || 'Course Material';
    }

    // Preview tab & Full Reader
    const inspPreviewFilename = document.getElementById('insp-preview-filename');
    if (inspPreviewFilename) {
      inspPreviewFilename.textContent = file.title || 'Document Preview';
    }

    // Download button: keep only download button
    const inspDownloadText = document.getElementById('insp-download-text');
    if (inspDownloadText) {
      const extMatch = (file.title || '').match(/\.[a-zA-Z0-9]+$/);
      const ext = extMatch ? extMatch[0].toLowerCase() : '';
      inspDownloadText.textContent = ext ? `${materialsT('materials', 'downloadLocalCopy')} (${ext})` : materialsT('materials', 'downloadFileAction');
    }

    fileInspectorPane.style.display = 'flex';
    const layout = document.querySelector('.materials-workspace-layout');
    const isFull = layout ? layout.classList.contains('is-inspector-full') : false;
    const inspectorResizer = document.getElementById('inspector-resizer');
    if (inspectorResizer && !isFull) {
      inspectorResizer.style.display = 'flex';
    }
    if (typeof updateInspectorExpandUI === 'function') {
      updateInspectorExpandUI(isFull);
    }

    // Load rich mini preview via PDF.js or Image/Text (after pane is visible so clientHeight is measured accurately)
    materialsLoadMiniPreview(file);
  }
