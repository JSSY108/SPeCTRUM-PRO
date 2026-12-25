// SPeCTRUM Pro Popup Controller v2.0
// Features: Activities Hub (Announcements, Assignments, Auto-Attendance), Timeline Visualizer, Group by Course, Course Materials Downloader (.ZIP)

// Security & CSP Sanitizer: Strips scripts, inline event handlers, and javascript: navigations from fetched HTML
function cleanHtmlForParser(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/gi, '')
    .replace(/\bhref\s*=\s*['"]javascript:[^'"]*['"]/gi, 'href="#"')
    .replace(/\bsrc\s*=\s*['"]javascript:[^'"]*['"]/gi, 'src=""');
}

if (typeof DOMParser !== 'undefined' && DOMParser.prototype && DOMParser.prototype.parseFromString) {
  const originalParseFromString = DOMParser.prototype.parseFromString;
  DOMParser.prototype.parseFromString = function(str, type) {
    if (type === 'text/html' && typeof str === 'string') {
      str = cleanHtmlForParser(str);
    }
    return originalParseFromString.call(this, str, type);
  };
}

const diagLogs = [];
function logDiag(category, msg, data = null) {
  const d = new Date();
  const ts = d.toTimeString().split(' ')[0] + '.' + String(d.getMilliseconds()).padStart(3, '0');
  let line = `[${ts}] [${category}] ${msg}`;
  if (data !== null) {
    if (typeof data === 'object') {
      try { line += ' ' + JSON.stringify(data); } catch (e) { line += ' [Object]'; }
    } else {
      line += ' ' + String(data);
    }
  }
  line = line.replace(/((?:sesskey|qrpass|studentpassword)["']?\s*[=:]\s*["']?)[^&"'\s,}]+/gi, '$1***');
  diagLogs.push(line);
  if (diagLogs.length > 500) diagLogs.shift();
  console.log(`[SPeCTRUM Pro] ${line}`);
  const viewEl = document.getElementById('diag-log-view');
  if (viewEl) {
    viewEl.textContent = diagLogs.join('\n');
    viewEl.scrollTop = viewEl.scrollHeight;
  }
}
