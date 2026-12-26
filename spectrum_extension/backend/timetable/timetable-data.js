// Moved from popup/modules/timetable.js (IIFE) in the file split; edit it here.
'use strict';

  function getSafeAttendances() {
    if (typeof attendancesData !== 'undefined' && Array.isArray(attendancesData)) return attendancesData;
    if (window.attendancesData && Array.isArray(window.attendancesData)) return window.attendancesData;
    return [];
  }

  function getSafeTimeParser() {
    if (typeof parseTimeRangeRobust === 'function') return parseTimeRangeRobust;
    if (typeof window.parseTimeRangeRobust === 'function') return window.parseTimeRangeRobust;
    return null;
  }

  function getSafeEscapeHtml() {
    if (typeof escapeHtml === 'function') return escapeHtml;
    if (typeof window.escapeHtml === 'function') return window.escapeHtml;
    return (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getTimetableLang() {
    if (typeof currentLang !== 'undefined') return currentLang;
    if (typeof window !== 'undefined' && window.currentLang) return window.currentLang;
    return 'en';
  }

  function getTimetableText(section, key, fallback) {
    if (typeof window !== 'undefined' && typeof window.t === 'function') {
      const res = window.t(section, key);
      if (res && res !== key) return res;
    }
    return fallback;
  }

  function getTimetableDayNames() {
    const lang = getTimetableLang();
    if (lang === 'zh') {
      return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    }
    if (lang === 'bm') {
      return ['AHAD', 'ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT', 'SABTU'];
    }
    return ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  }

  function normalizeManualSessionRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const dayIndex = Number(raw.dayIndex);
    const startHour = Number(raw.startHour);
    const startMin = Number(raw.startMin || 0);
    const endHour = Number(raw.endHour);
    const endMin = Number(raw.endMin || 0);
    if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex > 6) return null;
    if (!Number.isInteger(startHour) || !Number.isInteger(endHour)) return null;
    const sMins = startHour * 60 + startMin;
    const eMins = endHour * 60 + endMin;
    if (eMins <= sMins) return null;

    const courseCode = timetableCleanSingleCourseCode(String(raw.courseCode || '').trim().toUpperCase()) || 'COURSE';
    const courseName = String(raw.courseName || courseCode).trim() || courseCode;
    let typeLabel = String(raw.typeLabel || 'LEC').trim().toUpperCase() || 'LEC';
    if (typeLabel.includes('/')) {
      typeLabel = typeLabel.split('/')[0].trim() || 'LEC';
    }
    let occ = String(raw.occ || 'OCC 1').trim().toUpperCase();
    if (occ && !occ.startsWith('OCC')) occ = `OCC ${occ}`;
    const venue = String(raw.venue || '').trim();
    const id = String(raw.id || `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

    return {
      id,
      dayIndex,
      courseCode,
      courseName,
      typeLabel,
      occ: occ || 'OCC 1',
      startHour,
      startMin,
      endHour,
      endMin,
      venue
    };
  }

  async function loadCustomLocations() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        const res = await chrome.storage.local.get([
          'timetableLocations',
          'timetableSessionOverrides',
          'manualTimetableSessions',
          'activeIcsFilename',
          'activeIcsSessions',
          'timeeditTimetable'
        ]);
        if (res) {
          const teAllowed = typeof TimeEditFetcher !== 'undefined' && await TimeEditFetcher.hasPermission();
          timeeditTimetableData = (teAllowed && res.timeeditTimetable && Array.isArray(res.timeeditTimetable.classes)) ? res.timeeditTimetable : null;
          const locs = (res.timetableLocations && typeof res.timetableLocations === 'object') ? res.timetableLocations : {};
          const ovrs = (res.timetableSessionOverrides && typeof res.timetableSessionOverrides === 'object') ? res.timetableSessionOverrides : {};
          customSessionOverrides = Object.assign({}, locs, ovrs);
          if (Array.isArray(res.manualTimetableSessions)) {
            manualTimetableSessions = res.manualTimetableSessions.map(normalizeManualSessionRecord).filter(Boolean);
          }
          if (typeof res.activeIcsFilename === 'string') {
            activeIcsFilename = res.activeIcsFilename;
          } else {
            activeIcsFilename = null;
          }
          if (Array.isArray(res.activeIcsSessions)) {
            activeIcsSessions = res.activeIcsSessions.map(normalizeManualSessionRecord).filter(Boolean);
          } else {
            activeIcsSessions = [];
          }

          // Seamless auto-migration: if user previously imported an .ics into manualTimetableSessions,
          // migrate them to activeIcsSessions and set activeIcsFilename so they get clean replace mode immediately!
          if (!activeIcsFilename && Array.isArray(manualTimetableSessions)) {
            const legacyIcs = manualTimetableSessions.filter(m => m.source === 'ics' || (m.id && String(m.id).startsWith('ics_')));
            if (legacyIcs.length > 0) {
              activeIcsSessions = legacyIcs;
              activeIcsFilename = 'Calendar.ics';
              manualTimetableSessions = manualTimetableSessions.filter(m => m.source !== 'ics' && !(m.id && String(m.id).startsWith('ics_')));
              await chrome.storage.local.set({ activeIcsFilename, activeIcsSessions, manualTimetableSessions });
            }
          }
        }
      }
    } catch (e) {
      console.warn('Failed to load custom timetable session overrides:', e);
    }
    customOverridesLoaded = true;
    if (typeof updateIcsCapsuleUI === 'function') {
      updateIcsCapsuleUI();
    }
    if (typeof document !== 'undefined') {
      const ttPane = document.getElementById('tab-timetable');
      if (ttPane && ttPane.style.display !== 'none') {
        timetableRenderTimetableMode();
      }
    }
    return customSessionOverrides;
  }

  async function persistManualTimetableSessions() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await chrome.storage.local.set({ manualTimetableSessions });
      }
    } catch (e) {
      console.warn('Failed to save manual timetable sessions:', e);
    }
  }

  async function saveSessionOverride(key, fallbackKey, overrideData) {
    if (!key && !fallbackKey) return;
    const isOverrideActive = Boolean(
      overrideData && (
        overrideData.venue ||
        overrideData.hasCustomTime ||
        overrideData.isDeleted ||
        overrideData.hidden
      )
    );
    if (!isOverrideActive) {
      if (key) delete customSessionOverrides[key];
      if (fallbackKey) delete customSessionOverrides[fallbackKey];
    } else {
      if (key) customSessionOverrides[key] = overrideData;
      if (fallbackKey) customSessionOverrides[fallbackKey] = overrideData;
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await chrome.storage.local.set({
          timetableLocations: customSessionOverrides,
          timetableSessionOverrides: customSessionOverrides
        });
      }
    } catch (e) {
      console.warn('Failed to save timetable session override:', e);
    }
  }

  function getDeletedSessionsCount() {
    if (!customSessionOverrides || typeof customSessionOverrides !== 'object') return 0;
    const deletedEntries = Object.entries(customSessionOverrides).filter(([k, v]) => v && (v.isDeleted || v.hidden));
    if (deletedEntries.length === 0) return 0;
    const primaryKeys = deletedEntries.filter(([k]) => /^\d+_/.test(k));
    if (primaryKeys.length > 0) return primaryKeys.length;
    return Math.ceil(deletedEntries.length / 2);
  }

  async function restoreAllDeletedSessions() {
    if (!customSessionOverrides) return;
    let modified = false;
    for (const k of Object.keys(customSessionOverrides)) {
      if (customSessionOverrides[k] && (customSessionOverrides[k].isDeleted || customSessionOverrides[k].hidden)) {
        delete customSessionOverrides[k];
        modified = true;
      }
    }
    if (modified && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({
        timetableLocations: customSessionOverrides,
        timetableSessionOverrides: customSessionOverrides
      });
    }
    timetableRenderTimetableMode();
  }

  function getVenueIconSvg(isOnline) {
    if (isOnline) {
      return `<svg class="icon-svg tt-venue-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`;
    }
    return `<svg class="icon-svg tt-venue-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;
  }

  function getSessionAcronym(courseName, courseCode) {
    if (typeof generateCourseAcronym === 'function') {
      return generateCourseAcronym(courseName, courseCode);
    }
    if (typeof window !== 'undefined' && typeof window.generateCourseAcronym === 'function') {
      return window.generateCourseAcronym(courseName, courseCode);
    }
    const clean = (courseName || '').replace(/^[A-Z]{2,4}\d{4}(?:\/[A-Z]{2,4}\d{4})?\s*[-–:]*\s*/i, '').trim() || (courseCode || '');
    const stopWords = new Set(['and', 'or', 'the', 'of', 'to', 'in', 'for', 'with', 'dan', 'pada', 'untuk', '&', '-']);
    const words = clean.split(/[\s\-_/]+/).filter(w => w.length > 0 && !stopWords.has(w.toLowerCase()));
    if (words.length >= 2) return words.slice(0, 3).map(w => w[0].toUpperCase()).join('');
    return (words[0] || courseCode || 'CO').slice(0, 3).toUpperCase();
  }

  function wrapCanvasTitle(measureFn, text, maxWidth, maxLines = 2) {
    if (!text) return [];
    const words = String(text).trim().split(/\s+/);
    if (words.length === 0) return [];

    const lines = [];
    let currentLine = '';

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (measureFn(testLine) <= maxWidth) {
        currentLine = testLine;
      } else {
        if (lines.length === maxLines - 1) {
          // Last allowed line: append remaining words and truncate with ellipsis if needed
          const remaining = words.slice(i).join(' ');
          let lastLine = currentLine ? `${currentLine} ${remaining}` : remaining;
          if (measureFn(lastLine) > maxWidth) {
            while (lastLine.length > 3 && measureFn(lastLine + '…') > maxWidth) {
              lastLine = lastLine.slice(0, -1).trim();
            }
            lastLine += '…';
          }
          lines.push(lastLine);
          return lines;
        }
        if (currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          lines.push(word);
          currentLine = '';
        }
      }
    }

    if (currentLine) {
      if (measureFn(currentLine) > maxWidth) {
        while (currentLine.length > 3 && measureFn(currentLine + '…') > maxWidth) {
          currentLine = currentLine.slice(0, -1).trim();
        }
        currentLine += '…';
      }
      lines.push(currentLine);
    }

    return lines.slice(0, maxLines);
  }

  function timetableCleanSingleCourseCode(code) {
    if (!code || typeof code !== 'string') return '';
    const trimmed = code.trim();
    const match = trimmed.match(/\b[A-Z]{2,4}\d{4}\b/i);
    if (match) return match[0].toUpperCase();
    const firstPart = trimmed.split(/[\/\\\u2013\u2014\-]/)[0].trim();
    return firstPart || trimmed;
  }
  function timetableCleanTimetableCourseName(name, code) {
    if (!name) return '';
    let str = String(name).replace(/[\r\n\t]+/g, ' ').trim();
    if (code) {
      const codeTrimmed = String(code).trim();
      if (codeTrimmed) {
        const escapedCode = codeTrimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        str = str.replace(new RegExp('^\\s*(?:\\[?\\s*' + escapedCode + '\\s*\\]?|[\\(\\[]?\\s*' + escapedCode + '\\s*[\\)\\]]?)\\s*[-:·/|—–_~]*\\s*', 'i'), '').trim();
        const parts = codeTrimmed.split(/[\/\\\u2013\u2014\-]/).map(p => p.trim()).filter(Boolean);
        for (const p of parts) {
          const escP = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          str = str.replace(new RegExp('^\\s*(?:\\[?\\s*' + escP + '\\s*\\]?|[\\(\\[]?\\s*' + escP + '\\s*[\\)\\]]?)\\s*[-:·/|—–_~]*\\s*', 'i'), '').trim();
        }
      }
    }

    let prev;
    do {
      prev = str;
      str = str.replace(/^\s*(?:\[\s*|\(\s*)?[-:·/|—–_~\s]*(?:[A-Z]{2,4}\d{4}[A-Z]?)(?:\s*[-:·/|—–_~\s]+(?:[A-Z]{2,4}\d{4}[A-Z]?))*(?:\s*\]|\s*\))?\s*[-:·/|—–_~\s]*/i, '').trim();
      str = str.replace(/^[-:·/|—–_~\s]+/, '').trim();
    } while (str !== prev && str.length > 0);

    if (str === str.toUpperCase() && str.length > 3) {
      str = str.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    }
    return str.trim() || name;
  }

  // RFC 5545 iCalendar (.ics) Parser for Recurring University Timetables
  function parseICSCalendarData(icsText) {
    if (!icsText || typeof icsText !== 'string') return [];

    // Unfold multi-line iCal properties (lines starting with space or tab continue previous line)
    const unfolded = icsText.replace(/\r\n[ \t]|\r[ \t]|\n[ \t]/g, '');
    const lines = unfolded.split(/\r\n|\r|\n/);

    const events = [];
    let inEvent = false;
    let current = {};

    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (trimmed === 'BEGIN:VEVENT') {
        inEvent = true;
        current = {};
        return;
      }
      if (trimmed === 'END:VEVENT') {
        if (inEvent && (current.dtstart || current.summary)) {
          events.push(current);
        }
        inEvent = false;
        current = {};
        return;
      }
      if (!inEvent) return;

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) return;
      const keyPart = trimmed.slice(0, colonIdx).toUpperCase();
      const val = trimmed.slice(colonIdx + 1).trim();

      const mainKey = keyPart.split(';')[0];
      if (mainKey === 'SUMMARY') current.summary = val;
      else if (mainKey === 'LOCATION') current.location = val;
      else if (mainKey === 'DESCRIPTION') current.description = val;
      else if (mainKey === 'DTSTART') current.dtstart = val;
      else if (mainKey === 'DTEND') current.dtend = val;
      else if (mainKey === 'RRULE') current.rrule = val;
    });

    const DAY_MAP = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
    const parsedSlots = [];
    const seenSlotKeys = new Set();

    events.forEach((ev, idx) => {
      const rawSummary = ev.summary || 'Class';
      const codeMatch = rawSummary.match(/\b([A-Z]{2,4}\s*\d{4}[A-Z]?)\b/i);
      const courseCode = codeMatch ? timetableCleanSingleCourseCode(codeMatch[1].replace(/\s+/g, '')) : rawSummary.slice(0, 8).toUpperCase();
      let courseName = rawSummary;
      if (codeMatch) {
        courseName = rawSummary.replace(codeMatch[0], '').replace(/^[-–—:\s/]+|[-–—:\s/]+$/g, '').trim() || courseCode;
      }

      let typeLabel = 'LEC';
      const descAll = `${rawSummary} ${ev.description || ''}`.toLowerCase();
      if (descAll.includes('tut') || descAll.includes('tuto')) typeLabel = 'TUT';
      else if (descAll.includes('lab')) typeLabel = 'LAB';
      else if (descAll.includes('sem')) typeLabel = 'SEM';
      else if (descAll.includes('wrk') || descAll.includes('workshop')) typeLabel = 'WRK';

      let occ = 'OCC 1';
      const occMatch = descAll.match(/occ[- ]*(\d+)/i);
      if (occMatch) occ = `OCC ${parseInt(occMatch[1], 10)}`;

      const venue = ev.location || '';

      const parseICSTime = (dtStr) => {
        if (!dtStr) return null;
        const clean = dtStr.replace(/[^\dTZ]/g, '');
        const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
        if (!m) return null;
        const year = parseInt(m[1], 10);
        const month = parseInt(m[2], 10) - 1;
        const day = parseInt(m[3], 10);
        const isUtc = Boolean(m[7]);

        if (m[4] && m[5]) {
          let h = parseInt(m[4], 10);
          let min = parseInt(m[5], 10);
          if (isUtc) {
            const dateObj = new Date(Date.UTC(year, month, day, h, min));
            return {
              date: dateObj,
              dayIndex: dateObj.getDay(),
              hour: dateObj.getHours(),
              min: dateObj.getMinutes()
            };
          } else {
            const dateObj = new Date(year, month, day, h, min);
            return {
              date: dateObj,
              dayIndex: dateObj.getDay(),
              hour: h,
              min
            };
          }
        }
        const dateObj = new Date(year, month, day);
        return {
          date: dateObj,
          dayIndex: dateObj.getDay(),
          hour: 9,
          min: 0
        };
      };

      const start = parseICSTime(ev.dtstart);
      const end = parseICSTime(ev.dtend);
      if (!start) return;

      let dayIndex = start.dayIndex;
      if (ev.rrule) {
        const byDayMatch = ev.rrule.match(/BYDAY=([A-Z,]+)/i);
        if (byDayMatch) {
          const firstDay = byDayMatch[1].split(',')[0].trim().toUpperCase();
          if (DAY_MAP[firstDay] !== undefined) {
            dayIndex = DAY_MAP[firstDay];
          }
        }
      }

      const startHour = start.hour;
      const startMin = start.min;
      const endHour = end ? end.hour : (startHour + 2);
      const endMin = end ? end.min : startMin;

      const dedupeKey = `${dayIndex}_${startHour}_${startMin}_${endHour}_${endMin}_${courseCode}_${typeLabel}`;
      if (seenSlotKeys.has(dedupeKey)) return;
      seenSlotKeys.add(dedupeKey);

      parsedSlots.push({
        id: `ics_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        courseCode,
        courseName,
        typeLabel,
        occ,
        dayIndex,
        startHour,
        startMin,
        endHour,
        endMin,
        venue,
        isManual: true,
        source: 'ics'
      });
    });

    return parsedSlots;
  }

  function formatIcsCapsuleName(name, maxLen = 14) {
    if (!name || typeof name !== 'string') return 'Schedule.ics';
    const trimmed = name.trim();
    if (trimmed.length <= maxLen) return trimmed;

    const extMatch = trimmed.match(/(\.[a-zA-Z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '.ics';
    const base = extMatch ? trimmed.slice(0, -ext.length) : trimmed;

    const remaining = maxLen - ext.length - 3; // 3 for '...'
    if (remaining <= 2) {
      return trimmed.slice(0, 3) + '...' + ext;
    }
    const frontLen = Math.ceil(remaining / 2);
    const backLen = Math.floor(remaining / 2);
    return base.slice(0, frontLen) + '...' + base.slice(-backLen) + ext;
  }

  function updateIcsCapsuleUI() {
    if (typeof document === 'undefined') return;
    const btnImportIcs = document.getElementById('btn-import-timetable-ics');
    const capsule = document.getElementById('ics-active-capsule');
    const filenameEl = document.getElementById('ics-capsule-filename-text');

    const hasActiveIcs = Boolean(activeIcsFilename && Array.isArray(activeIcsSessions) && activeIcsSessions.length > 0);

    if (hasActiveIcs) {
      if (btnImportIcs) btnImportIcs.style.display = 'none';
      if (capsule) {
        capsule.style.display = 'inline-flex';
        capsule.title = `${activeIcsFilename} (${activeIcsSessions.length} session${activeIcsSessions.length === 1 ? '' : 's'}) is replacing your SPeCTRUM timetable. Use x to remove it.`;
      }
      if (filenameEl) {
        filenameEl.textContent = formatIcsCapsuleName(activeIcsFilename, 18);
      }
    } else {
      if (btnImportIcs) btnImportIcs.style.display = 'inline-flex';
      if (capsule) capsule.style.display = 'none';
    }
  }

  function buildFormattedSessionSlot(opts) {
    const pad = n => String(n).padStart(2, '0');
    const venue = String(opts.venue || '').trim();
    const isOnline = /online|zoom|teams|google meet|meet|webex/i.test(venue);
    const venueIcon = isOnline ? '🌐' : '📍';
    const durHours = Math.max(0.5, (opts.endHour + opts.endMin / 60) - (opts.startHour + opts.startMin / 60));
    const durText = `${durHours.toFixed(durHours % 1 === 0 ? 0 : 1)}h`;
    const timeStr = `${pad(opts.startHour)}:${pad(opts.startMin)} - ${pad(opts.endHour)}:${pad(opts.endMin)}`;
    const rawTimeStr = `${pad(opts.rawStartHour)}:${pad(opts.rawStartMin)} - ${pad(opts.rawEndHour)}:${pad(opts.rawEndMin)}`;
    const venueDisplay = venue ? `${venueIcon} ${venue} · ${durText}` : durText;

    return {
      key: opts.key,
      fallbackKey: opts.fallbackKey || '',
      manualId: opts.manualId || '',
      isManual: Boolean(opts.isManual),
      dayIndex: opts.dayIndex,
      dayName: opts.dayName,
      courseCode: opts.courseCode,
      courseName: opts.courseName,
      typeLabel: (String(opts.typeLabel || 'LEC').split('/')[0].trim().toUpperCase()) || 'LEC',
      occ: opts.occ,
      timeStr,
      rawTimeStr,
      startHour: opts.startHour,
      startMin: opts.startMin,
      endHour: opts.endHour,
      endMin: opts.endMin,
      rawStartHour: opts.rawStartHour,
      rawStartMin: opts.rawStartMin,
      rawEndHour: opts.rawEndHour,
      rawEndMin: opts.rawEndMin,
      isCustomTime: Boolean(opts.isCustomTime),
      durHours,
      durText,
      venue,
      venueDisplay,
      venueIcon
    };
  }

  function timetableExtractWeeklyTimetableSessions(atts = null) {
    const records = atts || getSafeAttendances();
    const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const rawSlots = [];
    const parseTime = getSafeTimeParser();
    const hasActiveIcs = Boolean(activeIcsFilename && Array.isArray(activeIcsSessions) && activeIcsSessions.length > 0);
    // Only classes the merge below can actually draw count, so a course whose saved classes are all
    // invalid keeps its attendance sessions.
    const teClasses = (!hasActiveIcs && timeeditTimetableData && Array.isArray(timeeditTimetableData.classes))
      ? timeeditTimetableData.classes.filter(c => {
          if (!c || typeof c !== 'object') return false;
          if (!Number.isInteger(c.dayIndex) || c.dayIndex < 0 || c.dayIndex > 6) return false;
          if (![c.startHour, c.startMin, c.endHour, c.endMin].every(Number.isInteger)) return false;
          if ((c.endHour * 60 + c.endMin) <= (c.startHour * 60 + c.startMin)) return false;
          // Saved for an OCC the user has since changed: not drawn until the next sync replaces it.
          if (c.courseId !== undefined && c.courseId !== null && c.courseId !== ''
              && typeof TimeEditFetcher !== 'undefined' && TimeEditFetcher && typeof TimeEditFetcher.currentOcc === 'function') {
            const nowOcc = TimeEditFetcher.currentOcc(c.courseId);
            if (!nowOcc || c.occ !== 'OCC ' + nowOcc) return false;
          }
          return Boolean(timetableCleanSingleCourseCode(String(c.courseCode || '')));
        })
      : [];
    const teCodes = new Set();
    teClasses.forEach(c => {
      const code = timetableCleanSingleCourseCode(String(c.courseCode || '')).toUpperCase();
      if (code) teCodes.add(code);
    });

    // If an .ics file is uploaded & active, it completely replaces the SPeCTRUM timetable.
    // Raw SPeCTRUM attendances are bypassed so only authoritative .ics classes are shown.
    if (!hasActiveIcs && Array.isArray(records) && records.length > 0) {
      records.forEach(att => {
        const rawCourseCode = att.courseCode || '';
        const courseCode = timetableCleanSingleCourseCode(rawCourseCode);
        if (courseCode && teCodes.has(courseCode.toUpperCase())) return;
        const courseName = timetableCleanTimetableCourseName(att.courseName || '', rawCourseCode || courseCode);
        const userOcc = att.userOcc || '';

        const allSess = [];
        if (Array.isArray(att.sessions) && att.sessions.length > 0) {
          allSess.push(...att.sessions);
        } else {
          if (att.activeSession) allSess.push(att.activeSession);
          if (att.nextSession) allSess.push(att.nextSession);
        }

        // Compute recurring slot frequencies across semester logs (>= 6 sessions)
        // to filter out one-off replacement/ad-hoc classes that only occurred once in the entire semester
        const slotFrequencies = new Map();
        if (Array.isArray(att.sessions) && att.sessions.length >= 6) {
          att.sessions.forEach(s => {
            let sDate = s.date instanceof Date ? s.date : (s.dateKey ? new Date(s.dateKey + 'T12:00:00') : (s.date ? new Date(s.date) : null));
            let sDay = (sDate && !isNaN(sDate.getTime())) ? sDate.getDay() : -1;
            if (sDay < 0 && s.dateStr) {
              const m = String(s.dateStr).match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i);
              if (m) {
                const map = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
                sDay = map[m[1].toLowerCase()] ?? -1;
              }
            }
            if (sDay < 0) return;
            const tInfo = parseTime ? parseTime(s.time || s.dateStr || s.desc || '') : null;
            if (!tInfo) return;
            const key = `${sDay}_${tInfo.startHour}_${tInfo.startMin}`;
            slotFrequencies.set(key, (slotFrequencies.get(key) || 0) + 1);
          });
        }
        let maxFreq = 0;
        slotFrequencies.forEach(freq => { if (freq > maxFreq) maxFreq = freq; });

        allSess.forEach(sess => {
          let d = sess.date instanceof Date ? sess.date : null;
          if (!d && sess.dateKey) d = new Date(sess.dateKey + 'T12:00:00');
          if (!d && sess.date && !isNaN(new Date(sess.date).getTime())) d = new Date(sess.date);

          let dayIndex = (d && !isNaN(d.getTime())) ? d.getDay() : -1;
          if (dayIndex < 0 && sess.dateStr) {
            const dayMatch = String(sess.dateStr).match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i);
            if (dayMatch) {
              const map = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
              dayIndex = map[dayMatch[1].toLowerCase()] ?? -1;
            }
          }
          if (dayIndex < 0) return;

          // Filter out ad-hoc, placeholder, or fabricated non-recurring entries
          // e.g. "One attendance for lecture and tutorial"
          const descText = String(sess.desc || '').trim();
          if (/one attendance for lecture/i.test(descText) || /satu kehadiran/i.test(descText)) {
            return;
          }

          const cleanCode = timetableCleanSingleCourseCode(courseCode);

          const dayName = DAY_NAMES[dayIndex];
          const sessTimeDesc = sess.time || sess.dateStr || sess.desc || '';
          const timeInfo = parseTime ? parseTime(sessTimeDesc) : null;
          if (!timeInfo) return;

          let typeLabel = 'LEC';
          const descLower = (sess.desc || att.attTitle || '').toLowerCase();
          if (descLower.includes('tut') || descLower.includes('tuto')) typeLabel = 'TUT';
          else if (descLower.includes('lab')) typeLabel = 'LAB';
          else if (descLower.includes('sem')) typeLabel = 'SEM';
          else if (descLower.includes('workshop')) typeLabel = 'WRK';

          // If this slot occurred only 1 time across a course with >= 6 logged sessions,
          // it was a one-off replacement session and should not be pinned to every week.
          if (maxFreq >= 4) {
            const freqKey = `${dayIndex}_${timeInfo.startHour}_${timeInfo.startMin}`;
            const freq = slotFrequencies.get(freqKey) || 0;
            if (freq <= 1) return;
          }

          let occStr = '';
          const sessOccM = (sess.desc || '').match(/OCC[- ]*(\d+)/i) ||
                           (sess.desc || '').match(/kumpulan[- ]*(\d+)/i) ||
                           (sess.desc || '').match(/group[- ]*(\d+)/i);
          const sessOccNum = sessOccM ? parseInt(sessOccM[1], 10) : null;

          if (userOcc) {
            const userOccM = String(userOcc).match(/\d+/);
            const userOccNum = userOccM ? parseInt(userOccM[0], 10) : null;

            // If session explicitly indicates another OCC cohort, skip it!
            if (userOccNum !== null && sessOccNum !== null && sessOccNum !== userOccNum) {
              return;
            }
            occStr = userOccM ? `OCC ${userOccNum}` : String(userOcc).trim();
            if (!occStr.toLowerCase().startsWith('occ')) occStr = `OCC ${occStr}`;
          } else {
            occStr = sessOccNum !== null ? `OCC ${sessOccNum}` : 'OCC 1';
          }

          const rawStartHour = timeInfo.startHour;
          const rawStartMin = timeInfo.startMin;
          const rawEndHour = timeInfo.endHour;
          const rawEndMin = timeInfo.endMin;
          const rawKey = `${dayIndex}_${rawStartHour}_${rawStartMin}_${rawEndHour}_${rawEndMin}_${cleanCode}_${typeLabel}`;
          const fallbackKey = `${cleanCode}_${dayIndex}_${typeLabel}`;

          // Check custom user-defined override (location, custom time, or hidden)
          const override = (customSessionOverrides && (customSessionOverrides[rawKey] || customSessionOverrides[fallbackKey] || customSessionOverrides[`${cleanCode}_${dayIndex}_${rawStartHour}`])) || null;
          if (override && (override.hidden || override.isDeleted)) return;

          let startHour = rawStartHour;
          let startMin = rawStartMin;
          let endHour = rawEndHour;
          let endMin = rawEndMin;
          let isCustomTime = false;
          let customLoc = '';

          if (override) {
            if (typeof override === 'object') {
              if (override.venue) customLoc = override.venue.trim();
              if (override.hasCustomTime && typeof override.startHour === 'number' && typeof override.endHour === 'number') {
                startHour = override.startHour;
                startMin = override.startMin;
                endHour = override.endHour;
                endMin = override.endMin;
                isCustomTime = true;
              }
            } else if (typeof override === 'string') {
              customLoc = override.trim();
            }
          }

          let venue = customLoc || '';
          if (!venue) {
            const rawDesc = (sess.desc || '').replace(/^(?:lecture|tutorial|lab|workshop)\s*[-–—:]?\s*/i, '').trim();
            // Filter out dummy/placeholder session descriptions from Spectrum Moodle (including "sessions", "session")
            const isDummyDesc = !rawDesc ||
              /^(?:regular\s+class(?:\s+session)?|sesi\s+kelas\s+biasa|class\s+sessions?|sessions?|sesi\s+kelas|none|null|tba|tbd)$/i.test(rawDesc) ||
              /^occ[- ]*\d+$/i.test(rawDesc) ||
              /^(?:all\s+groups?|kumpulan\s+semua)$/i.test(rawDesc);
            if (!isDummyDesc && rawDesc.length >= 2) {
              venue = rawDesc;
            }
          }

          rawSlots.push(buildFormattedSessionSlot({
            key: rawKey,
            fallbackKey,
            isManual: false,
            dayIndex,
            dayName,
            courseCode,
            courseName,
            typeLabel,
            occ: occStr,
            startHour,
            startMin,
            endHour,
            endMin,
            rawStartHour,
            rawStartMin,
            rawEndHour,
            rawEndMin,
            isCustomTime,
            venue
          }));
        });
      });
    } else if (hasActiveIcs) {
      activeIcsSessions.forEach(m => {
        const norm = normalizeManualSessionRecord(m);
        if (!norm) return;
        const cleanCode = timetableCleanSingleCourseCode(norm.courseCode);
        const dayIndex = norm.dayIndex;
        if (dayIndex < 0 || dayIndex > 6) return;
        const rawKey = `${dayIndex}_${norm.startHour}_${norm.startMin}_${norm.endHour}_${norm.endMin}_${cleanCode}_${norm.typeLabel}`;
        const fallbackKey = `${cleanCode}_${dayIndex}_${norm.typeLabel}`;

        const override = (customSessionOverrides && (customSessionOverrides[rawKey] || customSessionOverrides[fallbackKey])) || null;
        if (override && (override.hidden || override.isDeleted)) return;

        let startHour = norm.startHour;
        let startMin = norm.startMin;
        let endHour = norm.endHour;
        let endMin = norm.endMin;
        let isCustomTime = false;
        let customLoc = norm.venue || '';

        if (override) {
          if (typeof override === 'object') {
            if (override.venue) customLoc = override.venue.trim();
            if (override.hasCustomTime) {
              if (Number.isInteger(override.startHour)) startHour = override.startHour;
              if (Number.isInteger(override.startMin)) startMin = override.startMin;
              if (Number.isInteger(override.endHour)) endHour = override.endHour;
              if (Number.isInteger(override.endMin)) endMin = override.endMin;
              isCustomTime = true;
            }
          } else if (typeof override === 'string') {
            customLoc = override.trim();
          }
        }

        rawSlots.push(buildFormattedSessionSlot({
          key: `ics_${norm.id}`,
          fallbackKey,
          manualId: norm.id,
          isManual: true,
          dayIndex,
          dayName: DAY_NAMES[dayIndex],
          courseCode: cleanCode,
          courseName: norm.courseName,
          typeLabel: norm.typeLabel,
          occ: norm.occ,
          startHour,
          startMin,
          endHour,
          endMin,
          rawStartHour: norm.startHour,
          rawStartMin: norm.startMin,
          rawEndHour: norm.endHour,
          rawEndMin: norm.endMin,
          isCustomTime,
          venue: customLoc
        }));
      });
    }

    // Saved TimeEdit classes (per course) replace the attendance guess for the courses they cover.
    if (!hasActiveIcs && teClasses.length > 0) {
      teClasses.forEach(c => {
        if (!c || typeof c !== 'object') return;
        const dayIndex = c.dayIndex;
        const rawStartHour = c.startHour;
        const rawStartMin = c.startMin;
        const rawEndHour = c.endHour;
        const rawEndMin = c.endMin;
        if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex > 6) return;
        if (![rawStartHour, rawStartMin, rawEndHour, rawEndMin].every(Number.isInteger)) return;
        if ((rawEndHour * 60 + rawEndMin) <= (rawStartHour * 60 + rawStartMin)) return;

        const cleanCode = timetableCleanSingleCourseCode(String(c.courseCode || ''));
        if (!cleanCode) return;
        const typeLabel = String(c.typeLabel || 'LEC').toUpperCase();
        const rawKey = `${dayIndex}_${rawStartHour}_${rawStartMin}_${rawEndHour}_${rawEndMin}_${cleanCode}_${typeLabel}`;
        const fallbackKey = `${cleanCode}_${dayIndex}_${typeLabel}`;

        const override = (customSessionOverrides && (customSessionOverrides[rawKey] || customSessionOverrides[fallbackKey] || customSessionOverrides[`${cleanCode}_${dayIndex}_${rawStartHour}`])) || null;
        if (override && (override.hidden || override.isDeleted)) return;

        let startHour = rawStartHour;
        let startMin = rawStartMin;
        let endHour = rawEndHour;
        let endMin = rawEndMin;
        let isCustomTime = false;
        let customLoc = '';

        if (override) {
          if (typeof override === 'object') {
            if (override.venue) customLoc = override.venue.trim();
            if (override.hasCustomTime && typeof override.startHour === 'number' && typeof override.endHour === 'number') {
              startHour = override.startHour;
              startMin = override.startMin;
              endHour = override.endHour;
              endMin = override.endMin;
              isCustomTime = true;
            }
          } else if (typeof override === 'string') {
            customLoc = override.trim();
          }
        }

        const venue = customLoc || String(c.room || '').trim();
        const courseName = timetableCleanTimetableCourseName(c.courseName || '', cleanCode) || cleanCode;

        rawSlots.push(buildFormattedSessionSlot({
          key: rawKey,
          fallbackKey,
          isManual: false,
          dayIndex,
          dayName: DAY_NAMES[dayIndex],
          courseCode: cleanCode,
          courseName,
          typeLabel,
          occ: c.occ || 'OCC 1',
          startHour,
          startMin,
          endHour,
          endMin,
          rawStartHour,
          rawStartMin,
          rawEndHour,
          rawEndMin,
          isCustomTime,
          venue
        }));
      });
    }

    // Merge user-added manual sessions when rendering the active workspace timetable
    if (atts === null && Array.isArray(manualTimetableSessions) && manualTimetableSessions.length > 0) {
      manualTimetableSessions.forEach(m => {
        if (m.source === 'ics' || (m.id && String(m.id).startsWith('ics_'))) return;
        const norm = normalizeManualSessionRecord(m);
        if (!norm) return;
        rawSlots.push(buildFormattedSessionSlot({
          key: `manual_${norm.id}`,
          fallbackKey: '',
          manualId: norm.id,
          isManual: true,
          dayIndex: norm.dayIndex,
          dayName: DAY_NAMES[norm.dayIndex],
          courseCode: norm.courseCode,
          courseName: norm.courseName,
          typeLabel: norm.typeLabel,
          occ: norm.occ,
          startHour: norm.startHour,
          startMin: norm.startMin,
          endHour: norm.endHour,
          endMin: norm.endMin,
          rawStartHour: norm.startHour,
          rawStartMin: norm.startMin,
          rawEndHour: norm.endHour,
          rawEndMin: norm.endMin,
          isCustomTime: false,
          venue: norm.venue
        }));
      });
    }

    function getDaySortOrder(d) {
      return d === 0 ? 7 : d;
    }

    // Sort all raw slots by day, start time, and duration (longer sessions first)
    const sortedSlots = [...rawSlots].sort((a, b) => {
      const dayDiff = getDaySortOrder(a.dayIndex) - getDaySortOrder(b.dayIndex);
      if (dayDiff !== 0) return dayDiff;
      const aStart = a.startHour * 60 + a.startMin;
      const bStart = b.startHour * 60 + b.startMin;
      if (aStart !== bStart) return aStart - bStart;
      const aEnd = a.endHour * 60 + a.endMin;
      const bEnd = b.endHour * 60 + b.endMin;
      return (bEnd - bStart) - (aEnd - aStart);
    });

    // Coalesce identical, overlapping, or contiguous sessions for the same course on the same day
    const coalesced = [];
    sortedSlots.forEach(curr => {
      const currCode = timetableCleanSingleCourseCode(curr.courseCode).toUpperCase();
      const currStart = curr.startHour * 60 + curr.startMin;
      const currEnd = curr.endHour * 60 + curr.endMin;

      // Find an existing session on the same day with matching course code that overlaps or touches
      const matchIdx = coalesced.findIndex(prev => {
        if (prev.dayIndex !== curr.dayIndex) return false;
        const prevCode = timetableCleanSingleCourseCode(prev.courseCode).toUpperCase();
        if (prevCode !== currCode) return false;

        // Distinct session types (e.g. Lecture vs Tutorial, Lab vs Lecture) are separate classes
        // and must NEVER be merged together into a hybrid card
        const prevType = String(prev.typeLabel || '').trim().toUpperCase();
        const currType = String(curr.typeLabel || '').trim().toUpperCase();
        if (prevType && currType && prevType !== currType) {
          return false;
        }

        const prevStart = prev.startHour * 60 + prev.startMin;
        const prevEnd = prev.endHour * 60 + prev.endMin;

        // Exact match or subset (one completely within the other)
        if ((currStart >= prevStart && currEnd <= prevEnd) || (prevStart >= currStart && prevEnd <= currEnd)) {
          return true;
        }

        // Overlapping or contiguous (e.g. 09:00-09:30 and 09:30-10:00)
        // Allow a small 5-minute gap tolerance for classes split by break/roll-call
        const maxGap = 5;
        const overlaps = Math.max(prevStart, currStart) <= Math.min(prevEnd, currEnd);
        const contiguous = Math.abs(currStart - prevEnd) <= maxGap || Math.abs(prevStart - currEnd) <= maxGap;

        return overlaps || contiguous;
      });

      if (matchIdx >= 0) {
        // Merge with existing session
        const prev = coalesced[matchIdx];
        const prevStart = prev.startHour * 60 + prev.startMin;
        const prevEnd = prev.endHour * 60 + prev.endMin;

        const mergedStart = Math.min(prevStart, currStart);
        const mergedEnd = Math.max(prevEnd, currEnd);

        // Update bounds
        prev.startHour = Math.floor(mergedStart / 60);
        prev.startMin = mergedStart % 60;
        prev.endHour = Math.floor(mergedEnd / 60);
        prev.endMin = mergedEnd % 60;
        prev.durHours = Math.max(0.5, (mergedEnd - mergedStart) / 60);
        prev.durText = `${prev.durHours.toFixed(prev.durHours % 1 === 0 ? 0 : 1)}h`;

        const pad = n => String(n).padStart(2, '0');
        prev.timeStr = `${pad(prev.startHour)}:${pad(prev.startMin)} - ${pad(prev.endHour)}:${pad(prev.endMin)}`;

        if (!prev.typeLabel && curr.typeLabel) {
          prev.typeLabel = curr.typeLabel;
        }
        // Retain venue if missing
        if (!prev.venue && curr.venue) {
          prev.venue = curr.venue;
          const isOnline = /online|zoom|teams|google meet|meet|webex/i.test(curr.venue);
          const venueIcon = isOnline ? '🌐' : '📍';
          prev.venueDisplay = `${venueIcon} ${curr.venue} · ${prev.durText}`;
        }
      } else {
        coalesced.push(curr);
      }
    });

    const timetable = coalesced.sort((a, b) => {
      const dayDiff = getDaySortOrder(a.dayIndex) - getDaySortOrder(b.dayIndex);
      if (dayDiff !== 0) return dayDiff;
      if (a.startHour !== b.startHour) return a.startHour - b.startHour;
      return a.startMin - b.startMin;
    });

    return timetable;
  }

  function timetableComputeSessionColumns(daySessions) {
    if (!daySessions || daySessions.length <= 1) {
      if (daySessions && daySessions.length === 1) {
        daySessions[0]._colIndex = 0;
        daySessions[0]._totalCols = 1;
      }
      return daySessions || [];
    }

    const sorted = [...daySessions].sort((a, b) => {
      const aStart = a.startHour * 60 + a.startMin;
      const bStart = b.startHour * 60 + b.startMin;
      if (aStart !== bStart) return aStart - bStart;
      return b.durHours - a.durHours;
    });

    // Overlap clusters: a session that starts at or after the latest end so far opens a new cluster,
    // so one overlap only narrows the classes it actually touches.
    let columns = [];
    let clusterSessions = [];
    let clusterEnd = -1;
    const closeCluster = () => {
      clusterSessions.forEach(s => { s._totalCols = columns.length; });
      columns = [];
      clusterSessions = [];
    };
    sorted.forEach(sess => {
      const sessStart = sess.startHour * 60 + sess.startMin;
      if (clusterSessions.length > 0 && sessStart >= clusterEnd) {
        closeCluster();
        clusterEnd = -1;
      }
      clusterEnd = Math.max(clusterEnd, sess.endHour * 60 + sess.endMin);
      clusterSessions.push(sess);
      let placed = false;
      for (let i = 0; i < columns.length; i++) {
        const lastInCol = columns[i][columns[i].length - 1];
        const lastEnd = lastInCol.endHour * 60 + lastInCol.endMin;
        if (lastEnd <= sessStart) {
          columns[i].push(sess);
          sess._colIndex = i;
          placed = true;
          break;
        }
      }
      if (!placed) {
        sess._colIndex = columns.length;
        columns.push([sess]);
      }
    });

    closeCluster();

    return sorted;
  }
