// Moved from popup/modules/materials.js (IIFE) in the file split; edit it here.
'use strict';

  function materialsDetectFileBadge(titleOrFile, url, extraHint) {
    let title = '';
    let fileUrl = '';
    let hint = '';
    let existingExt = '';

    if (titleOrFile && typeof titleOrFile === 'object') {
      title = titleOrFile.title || '';
      fileUrl = titleOrFile.realDownloadUrl || titleOrFile.url || url || '';
      hint = `${titleOrFile.typeHint || ''} ${titleOrFile.type || ''} ${extraHint || ''}`;
      existingExt = (titleOrFile.ext || '').trim();
    } else {
      title = String(titleOrFile || '');
      fileUrl = String(url || '');
      hint = String(extraHint || '');
    }

    // 1. Explicit extension match (highest confidence)
    let cleanExt = existingExt.replace(/^\./, '').toLowerCase();

    // Check title for an explicit extension: e.g. "Tutorial 2.docx" or "Slides.pptx"
    if (!cleanExt && title) {
      const titleMatch = title.trim().match(/\.([a-zA-Z0-9]{2,5})(?:\s*\(.*?\))?$/i);
      if (titleMatch) {
        const candidate = titleMatch[1].toLowerCase();
        if (['pdf', 'docx', 'doc', 'dotx', 'pptx', 'ppt', 'pps', 'ppsx', 'xlsx', 'xls', 'csv', 'zip', 'rar', '7z', 'ipynb', 'py', 'txt', 'png', 'jpg', 'jpeg'].includes(candidate)) {
          cleanExt = candidate;
        }
      }
    }

    // Check URL path (without query params) for an explicit file extension: e.g. ".../filename.docx"
    if (!cleanExt && fileUrl) {
      const cleanPath = fileUrl.split('?')[0].split('#')[0];
      const urlMatch = cleanPath.match(/\.([a-zA-Z0-9]{2,5})$/i);
      if (urlMatch) {
        const candidate = urlMatch[1].toLowerCase();
        if (!['php', 'html', 'htm', 'asp', 'aspx', 'jsp', 'cgi', 'action'].includes(candidate)) {
          cleanExt = candidate;
        }
      }
    }

    if (cleanExt) {
      if (['pdf'].includes(cleanExt)) return { label: 'PDF', cls: 'badge-pdf' };
      if (['docx', 'doc', 'dotx'].includes(cleanExt)) return { label: 'DOCX', cls: 'badge-docx' };
      if (['pptx', 'ppt', 'pps', 'ppsx'].includes(cleanExt)) return { label: 'PPTX', cls: 'badge-pptx' };
      if (['zip', 'rar', '7z', 'tar', 'gz'].includes(cleanExt)) return { label: 'ZIP', cls: 'badge-zip' };
      if (['xlsx', 'xls'].includes(cleanExt)) return { label: 'XLSX', cls: 'badge-csv' };
      if (['csv'].includes(cleanExt)) return { label: 'CSV', cls: 'badge-csv' };
      if (['ipynb'].includes(cleanExt)) return { label: 'IPYNB', cls: 'badge-ipynb' };
      if (['py'].includes(cleanExt)) return { label: 'PY', cls: 'badge-ipynb' };
    }

    // 2. Moodle typeHint and metadata inspection (handles encoded icons and Moodle labels)
    let combined = `${title} ${fileUrl} ${hint}`.toLowerCase();
    try {
      combined += ' ' + decodeURIComponent(combined);
    } catch (e) {}

    // DOCX / Word detection:
    // Handles Moodle's "Word 2007 document", "/f/document", "image=f%2fdocument", "/f/word"
    if (
      combined.includes('.docx') ||
      combined.includes('.doc ') ||
      combined.endsWith('.doc') ||
      combined.includes('/f/document') ||
      combined.includes('/f/word') ||
      combined.includes('image=f%2fdocument') ||
      combined.includes('image=f%2fword') ||
      /\bword\b.*\bdoc/i.test(combined) ||
      /\bword\b/i.test(hint) ||
      /\bmsword\b/i.test(combined) ||
      /\bmicrosoft\s*word\b/i.test(combined) ||
      /\bword\s*20\d\d\s*document\b/i.test(combined) ||
      /\bword\s*document\b/i.test(combined)
    ) {
      return { label: 'DOCX', cls: 'badge-docx' };
    }

    // PPTX / PowerPoint detection:
    if (
      combined.includes('.pptx') ||
      combined.includes('.ppt ') ||
      combined.endsWith('.ppt') ||
      combined.includes('/f/powerpoint') ||
      combined.includes('image=f%2fpowerpoint') ||
      /\bpowerpoint\b/i.test(combined) ||
      /\bpresentation\b/i.test(combined)
    ) {
      return { label: 'PPTX', cls: 'badge-pptx' };
    }

    // PDF detection:
    if (
      combined.includes('.pdf') ||
      combined.includes('/f/pdf') ||
      combined.includes('image=f%2fpdf') ||
      combined.includes('pdf document')
    ) {
      return { label: 'PDF', cls: 'badge-pdf' };
    }

    // XLSX / Spreadsheet detection:
    if (
      combined.includes('.xlsx') ||
      combined.includes('.xls ') ||
      combined.endsWith('.xls') ||
      combined.includes('/f/spreadsheet') ||
      combined.includes('image=f%2fspreadsheet') ||
      /\bspreadsheet\b/i.test(combined) ||
      /\bexcel\b/i.test(combined)
    ) {
      return { label: 'XLSX', cls: 'badge-csv' };
    }

    // ZIP / Archive detection:
    if (
      combined.includes('.zip') ||
      combined.includes('.rar') ||
      combined.includes('/f/archive') ||
      combined.includes('image=f%2farchive') ||
      combined.includes('/mod/folder/') ||
      hint.includes('folder')
    ) {
      return { label: 'ZIP', cls: 'badge-zip' };
    }

    // Python / Jupyter detection:
    if (combined.includes('.ipynb') || combined.includes('jupyter') || combined.includes('notebook')) {
      return { label: 'IPYNB', cls: 'badge-ipynb' };
    }
    if (combined.includes('.py') || combined.includes('/f/sourcecode') || combined.includes('python')) {
      return { label: 'PY', cls: 'badge-ipynb' };
    }

    // 3. Keyword heuristics on academic course material titles
    if (/\b(slides?|presentation|powerpoint|lecture\s*slides?)\b/i.test(title)) {
      return { label: 'PPTX', cls: 'badge-pptx' };
    }
    if (/\b(dataset|archive|codebase|source\s*files?|package)\b/i.test(title)) {
      return { label: 'ZIP', cls: 'badge-zip' };
    }
    if (/\b(excel|data\s*sheet|spreadsheet)\b/i.test(title)) {
      return { label: 'XLSX', cls: 'badge-csv' };
    }
    if (/\b(word\s*doc|template|rubric\s*doc|form\b)/i.test(title)) {
      return { label: 'DOCX', cls: 'badge-docx' };
    }
    // Note: tutorial, lab, and assignment are deliberately excluded from PDF assumption
    if (/\b(proforma|pro-forma|cif|course\s*information|weekly\s*plan|syllabus|notification|policy|guideline|guide|handbook|timetable|schedule|reading|article|paper|ch\b|chapter|book\b)/i.test(title)) {
      return { label: 'PDF', cls: 'badge-pdf' };
    }

    // 4. Fallback: preserve known non-FILE badges if already present
    if (titleOrFile && typeof titleOrFile === 'object' && titleOrFile.badge && titleOrFile.badge.label && titleOrFile.badge.label !== 'FILE' && titleOrFile.badge.label !== 'PDF') {
      return titleOrFile.badge;
    }

    // 5. Default Moodle activity resource fallbacks
    if (fileUrl.includes('/mod/resource/view.php') || hint.includes('resource')) {
      return { label: 'PDF', cls: 'badge-pdf' };
    }
    if (fileUrl.includes('/mod/folder/view.php')) {
      return { label: 'ZIP', cls: 'badge-zip' };
    }

    return { label: 'FILE', cls: 'badge-file' };
  }

  function materialsSanitizeFilename(str) {
    return (str || 'unnamed').replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, ' ').trim();
  }

  function materialsEscapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.innerText = text;
    return div.innerHTML;
  }

  async function materialsFetchFileWithRedirect(url, fallbackTitle, allowedExts) {
    let fetchUrl = url;
    if (fetchUrl && fetchUrl.includes('/mod/resource/view.php') && !fetchUrl.includes('redirect=1')) {
      fetchUrl += (fetchUrl.includes('?') ? '&' : '?') + 'redirect=1';
    }

    const res = await materialsFetchWithTimeout(fetchUrl, { credentials: 'include' }, 12000);
    if (!res || !res.ok || res.url.includes('/login/') || res.url.includes('microsoftonline.com')) {
      return null;
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (contentType.includes('text/html')) {
      const htmlText = await res.text();
      const realUrl = materialsExtractMoodleRealFileUrl(htmlText, res.url);
      if (realUrl && realUrl !== url && realUrl !== fetchUrl) {
        return materialsFetchFileWithRedirect(realUrl, fallbackTitle, allowedExts);
      }
      return null;
    }

    let filename = '';
    const cd = res.headers.get('content-disposition');
    if (cd) {
      const utfMatch = cd.match(/filename\*=UTF-8''([^;]+)/i);
      if (utfMatch) filename = decodeURIComponent(utfMatch[1]);
      const stdMatch = cd.match(/filename="([^"]+)"/i) || cd.match(/filename=([^; ]+)/i);
      if (!filename && stdMatch) filename = stdMatch[1];
    }

    if (!filename) {
      const urlPath = new URL(res.url).pathname;
      const urlName = decodeURIComponent(urlPath.split('/').pop());
      if (allowedExts.some(ext => urlName.toLowerCase().endsWith(ext))) {
        filename = urlName;
      }
    }

    if (!filename) {
      let ext = '.pdf';
      if (contentType.includes('presentation') || contentType.includes('powerpoint')) ext = '.pptx';
      else if (contentType.includes('word') || contentType.includes('document')) ext = '.docx';
      else if (contentType.includes('zip') || contentType.includes('compressed')) ext = '.zip';
      else if (contentType.includes('excel') || contentType.includes('spreadsheet')) ext = '.xlsx';
      else if (contentType.includes('csv')) ext = '.csv';
      filename = `${materialsSanitizeFilename(fallbackTitle)}${ext}`;
    }

    // Ensure filename ends with a valid 2-5 character extension
    if (!/\.[a-zA-Z0-9]{2,5}$/.test(filename)) {
      let ext = '.pdf';
      if (contentType.includes('presentation') || contentType.includes('powerpoint')) ext = '.pptx';
      else if (contentType.includes('word') || contentType.includes('document')) ext = '.docx';
      else if (contentType.includes('zip') || contentType.includes('compressed')) ext = '.zip';
      else if (contentType.includes('excel') || contentType.includes('spreadsheet')) ext = '.xlsx';
      else if (contentType.includes('csv')) ext = '.csv';
      filename = `${filename}${ext}`;
    }

    filename = materialsSanitizeFilename(filename);
    const blob = await res.blob();
    return { blob, filename };
  }
