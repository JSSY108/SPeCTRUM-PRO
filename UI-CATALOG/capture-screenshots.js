'use strict';
// Renders every UI surface of the extension offline (smoke-harness stub + fixture) and screenshots it.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = process.argv[2];
const OUT = process.argv[3];
const ONLY = process.argv[4] ? new RegExp(process.argv[4]) : null;
const EXT = path.join(ROOT, 'spectrum_extension');
const SMOKE = path.join(ROOT, 'dev', 'smoke');
const POPUP = 'file:///' + path.join(EXT, 'popup', 'popup.html').replace(/\\/g, '/');
const PPTX = 'file:///' + path.join(EXT, 'popup', 'pptx_viewer.html').replace(/\\/g, '/');
const FROZEN = new Date('2026-10-14T09:30:00+08:00');
const fixture = JSON.parse(fs.readFileSync(path.join(SMOKE, 'fixture.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

const POP = { width: 780, height: 600 };
const FULL = { width: 1440, height: 900 };
const FLOAT = { width: 440, height: 680 };

async function settle(page, ms = 5000) {
  try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch (e) {}
  await page.clock.fastForward(ms);
  await page.waitForTimeout(400);
}
async function forceShow(page, sel, display = 'flex') {
  await page.evaluate(([s, d]) => {
    const el = document.querySelector(s);
    el.style.setProperty('display', d, 'important');
    el.style.setProperty('visibility', 'visible', 'important');
    el.style.setProperty('opacity', '1', 'important');
    el.classList.add('active', 'open', 'visible', 'is-open', 'show');
  }, [sel, display]);
  await page.waitForTimeout(400);
}
async function clickRail(page, mode) { await page.click(`#rail-mode-${mode}`, { timeout: 5000 }); await settle(page); }
async function tab(page, t) { await page.click(`.tab-btn[data-tab="${t}"]`, { timeout: 5000 }); await settle(page); }

// id, url query, viewport, theme, steps(page) -> optional element selector to clip
const shots = [
  // ---- Popup surface
  ['popup-activities-light', '', POP, 'light'],
  ['popup-activities-dark', '', POP, 'dark'],
  ['popup-activities-glass', '', POP, 'glass'],
  ['popup-activities-courses-rail', '', POP, 'light', async (p) => { await p.click('#btn-sidebar-mode-courses'); await settle(p); }],
  ['popup-timetable', '', POP, 'light', (p) => tab(p, 'tab-timetable')],
  ['popup-materials', '', POP, 'light', (p) => tab(p, 'tab-materials')],
  ['popup-materials-expanded', '', POP, 'light', async (p) => {
    await tab(p, 'tab-materials');
    await p.evaluate(() => { const c = document.querySelector('#tab-materials .course-tree-item'); (c.querySelector('[class*="chevron"],[class*="toggle"],[class*="header"]') || c).click(); });
    await settle(p, 1000);
    await p.evaluate(() => { const d = Array.from(document.querySelectorAll('#tab-materials [class*="folder"]')).find((e) => e.offsetParent && /WEEK/i.test(e.textContent)); if (d) d.click(); });
    await settle(p, 1000);
    await p.evaluate(() => { const f = Array.from(document.querySelectorAll('#tab-materials .file-tree-item')).find((e) => e.offsetParent); if (f) (f.querySelector('[class*="name"],[class*="title"]') || f).click(); });
    await settle(p, 2000);
  }],
  ['popup-preferences', '', POP, 'light', (p) => tab(p, 'tab-filters')],
  ['popup-support-tipjar', '', POP, 'light', async (p) => {
    await p.evaluate(() => {
      document.querySelectorAll('.tab-content').forEach((s) => { s.style.display = 'none'; s.classList.remove('active'); });
      const s = document.getElementById('tab-support'); s.style.display = 'flex'; s.classList.add('active');
    });
    await p.waitForTimeout(300);
  }],
  // ---- Full-tab workstation
  ['full-calendar', '?mode=full&view=calendar', FULL, 'light', (p) => clickRail(p, 'calendar')],
  ['full-calendar-dark', '?mode=full&view=calendar', FULL, 'dark', (p) => clickRail(p, 'calendar')],
  ['full-calendar-glass', '?mode=full&view=calendar', FULL, 'glass', (p) => clickRail(p, 'calendar')],
  ['full-due', '?mode=full&view=calendar', FULL, 'light', (p) => clickRail(p, 'due')],
  ['full-due-dark', '?mode=full&view=calendar', FULL, 'dark', (p) => clickRail(p, 'due')],
  ['full-due-glass', '?mode=full&view=calendar', FULL, 'glass', (p) => clickRail(p, 'due')],
  ['full-due-board', '?mode=full&view=calendar', FULL, 'light', async (p) => { await clickRail(p, 'due'); await p.click('#due-layout-switch [data-layout="board"]', { timeout: 5000 }); await settle(p, 500); }],
  ['full-due-course-dropdown', '?mode=full&view=calendar', FULL, 'light', async (p) => { await clickRail(p, 'due'); await p.click('#due-course-drop button', { timeout: 5000 }); await settle(p, 500); }],
  ['full-updates', '?mode=full&view=calendar', FULL, 'light', (p) => clickRail(p, 'updates')],
  ['full-updates-dark', '?mode=full&view=calendar', FULL, 'dark', (p) => clickRail(p, 'updates')],
  ['full-updates-glass', '?mode=full&view=calendar', FULL, 'glass', (p) => clickRail(p, 'updates')],
  ['full-updates-by-course', '?mode=full&view=calendar', FULL, 'light', async (p) => { await clickRail(p, 'updates'); await p.click('#updates-group-switch [data-grouping="course"]', { timeout: 5000 }); await settle(p, 500); }],
  ['full-updates-starred', '?mode=full&view=calendar', FULL, 'light', async (p) => { await clickRail(p, 'updates'); await p.click('#updates-detail [data-du-star]', { timeout: 5000 }); await settle(p, 500); }],
  ['full-hover-attendance-rate', '?mode=full&view=calendar', FULL, 'light', async (p) => { const b = p.locator('.att-rate-badge:visible, .course-att-rate-badge:visible').first(); await b.hover({ timeout: 5000 }); await p.waitForTimeout(600); }],
  ['full-timetable', '?mode=full&view=calendar', FULL, 'light', (p) => clickRail(p, 'timetable')],
  ['full-timetable-dark', '?mode=full&view=calendar', FULL, 'dark', (p) => clickRail(p, 'timetable')],
  ['full-timetable-glass', '?mode=full&view=calendar', FULL, 'glass', (p) => clickRail(p, 'timetable')],
  ['full-timetable-fit', '?mode=full&view=calendar', FULL, 'light', async (p) => { await clickRail(p, 'timetable'); await p.click('#btn-tt-one-page', { timeout: 5000 }); await settle(p, 500); }],
  ['full-timetable-export-menu', '?mode=full&view=calendar', FULL, 'light', async (p) => { await clickRail(p, 'timetable'); await p.click('#btn-tt-export', { timeout: 5000 }); await settle(p, 500); }],
  ['full-timetable-add-hover', '?mode=full&view=calendar', FULL, 'light', async (p) => { await clickRail(p, 'timetable'); await p.hover('#btn-add-tt-session', { timeout: 5000 }); await p.waitForTimeout(600); }],
  ['full-materials', '?mode=full&view=calendar', FULL, 'light', async (p) => { await p.click('#rail-btn-mat'); await settle(p); }],
  ['full-preferences', '?mode=full&view=calendar', FULL, 'light', async (p) => { await p.click('#rail-btn-pref'); await settle(p); }],
  ['full-diagnostic-log', '?mode=full&view=calendar', FULL, 'light', async (p) => { await p.click('#btn-fulltab-diag'); await settle(p, 500); }],
  // ---- Floating surface (iframe inside the on-page panel)
  // ---- Modals / overlays
  ['modal-about', '', POP, 'light', async (p) => { await p.click('#btn-about-app-popup'); await settle(p, 800); }],
  ['modal-announcement', '?mode=full&view=calendar', FULL, 'light', async (p) => {
    await clickRail(p, 'calendar');
    await p.evaluate(() => { openAnnouncementModal(announcementsData.find((a) => /^Lab 1/.test(a.title)) || announcementsData[0]); });
    await settle(p, 800);
  }],
  ['modal-attendance-pin', '', POP, 'light', (p) => forceShow(p, '#pin-modal')],
  ['modal-occ-setup', '', POP, 'light', async (p) => {
    await forceShow(p, '#occ-setup-modal');
  }],
  ['modal-auth-login-required', '', POP, 'light', (p) => forceShow(p, '#auth-prompt-modal')],
  ['modal-privacy-consent', '', POP, 'light', (p) => forceShow(p, '#privacy-consent-modal')],
  ['modal-unsaved-preferences', '', POP, 'light', async (p) => { await tab(p, 'tab-filters'); await forceShow(p, '#unsaved-pref-modal'); }],
  ['modal-timetable-add-class', '', POP, 'light', async (p) => { await tab(p, 'tab-timetable'); await p.click('#btn-add-tt-session'); await settle(p, 800); }],
  ['modal-timetable-edit-session', '?mode=full&view=calendar', FULL, 'light', async (p) => {
    await clickRail(p, 'timetable');
    const c = await p.$('.tt-session-card:visible');
    if (c) { await c.click(); await settle(p, 800); }
    const shown = await p.evaluate(() => getComputedStyle(document.getElementById('tt-location-modal')).display !== 'none');
    if (!shown) await forceShow(p, '#tt-location-modal');
  }],
  ['overlay-sync-progress', '', POP, 'light', (p) => forceShow(p, '#sync-cinematic-overlay')],
  ['panel-glass-tuner', '', POP, 'glass', async (p) => { await p.click('#btn-glass-tuner-popup', { timeout: 3000 }).catch(() => {}); await settle(p, 800); }],
  // ---- PPTX reader page
  ['pptx-reader', '', FULL, 'dark', null, PPTX + '?title=Lecture%201'],
];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PWEXE, args: ['--allow-file-access-from-files'] });
  const ctx = await browser.newContext({ deviceScaleFactor: 1 });
  const log = [];
  for (const [id, q, vp, theme, steps, urlOverride] of shots) {
    if (ONLY && !ONLY.test(id)) continue;
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message || e)));
    try {
      await page.setViewportSize(vp);
      await page.addInitScript((fx) => { window.__SMOKE_FIXTURE = fx; }, Object.assign({}, fixture, { appTheme: theme }));
      await page.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
      await page.addInitScript((t) => { try { localStorage.setItem('spectrum_theme', t); } catch (e) {} }, theme);
      await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.fulfill({ status: 200, contentType: 'text/plain', body: '' }));
      await page.clock.install({ time: FROZEN });
      await page.goto((urlOverride || POPUP) + q, { waitUntil: 'domcontentloaded' });
      await settle(page);
      if (steps) await steps(page);
      await page.screenshot({ path: path.join(OUT, id + '.png') });
      log.push(id + ' OK' + (errs.length ? ' pageErrors=' + errs.length + ' first=' + errs[0].slice(0, 120) : ''));
    } catch (e) {
      log.push(id + ' FAIL ' + String(e.message || e).split('\n')[0]);
    }
    await page.close();
  }

  // ---- Content script on a fake SPeCTRUM page. Extension files are served under the same origin
  // because the stub's getURL returns the relative path.
  const contentShots = [
    ['content-floating-capsule', 'https://spectrum.um.edu.my/my/', false],
    ['content-floating-panel', 'https://spectrum.um.edu.my/my/', true],
    ['content-attendance-banner-pin', 'https://spectrum.um.edu.my/mod/attendance/attendance.php?sessid=1', 'pin'],
    ['content-attendance-banner-autosave', 'https://spectrum.um.edu.my/mod/attendance/attendance.php?sessid=2', 'auto'],
  ];
  for (const [id, url, mode] of contentShots) {
    if (ONLY && !ONLY.test(id)) continue;
    const page = await ctx.newPage();
    try {
      await page.setViewportSize({ width: 1280, height: 760 });
      await page.addInitScript((fx) => { window.__SMOKE_FIXTURE = fx; }, Object.assign({}, fixture, { appTheme: 'light' }));
      await page.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
      await page.route('**/*', async (r) => {
        const u = new URL(r.request().url());
        if (u.hostname !== 'spectrum.um.edu.my') return r.fulfill({ status: 200, contentType: 'text/plain', body: '' });
        const p = decodeURIComponent(u.pathname);
        if (p === '/my/' || p.startsWith('/mod/attendance/attendance.php')) {
          const isAtt = p.startsWith('/mod/attendance');
          const pwd = mode === 'pin' ? '<label>Password <input type="password" name="studentpassword"></label>' : '';
          const body = `<!doctype html><html><head><meta charset="utf-8"><title>SPeCTRUM (mock host page)</title>
<link rel="stylesheet" href="/frontend/content/content.css"></head>
<body style="margin:0;font-family:sans-serif;background:#f3f4f6">
<div style="height:56px;background:#1f2937;color:#fff;display:flex;align-items:center;padding:0 20px;font-weight:700">SPeCTRUM (mock Moodle page used only for this screenshot)</div>
<div style="padding:30px;color:#374151">${isAtt ? `<h2>Attendance</h2><form class="mform" action="attendance.php" onsubmit="return false">
<div class="form-check"><input type="radio" name="status" id="s1" value="1"><label for="s1">Present</label></div>
<div class="form-check"><input type="radio" name="status" id="s2" value="2"><label for="s2">Absent</label></div>${pwd}
<input type="submit" name="submitbutton" value="Save changes"></form>` : '<h2>Dashboard</h2><p>Course overview</p>'}</div>
<script src="/frontend/content/content.js"></script></body></html>`;
          return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
        }
        // Map /popup/..., /frontend/..., /icons/... etc. to the extension folder (relative getURL resolves to /my/popup/...).
        let rel = p.replace(/^\/my\//, '/');
        const file = path.join(EXT, rel);
        if (fs.existsSync(file) && fs.statSync(file).isFile()) return r.fulfill({ status: 200, contentType: (file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : undefined) ? (file.endsWith('.js') ? 'application/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8') : undefined, body: fs.readFileSync(file) });
        return r.fulfill({ status: 404, body: '' });
      });
      await page.clock.install({ time: FROZEN });
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await settle(page, 1000);
      if (mode === true) {
        await page.click('#spectrum-pro-floating-btn', { timeout: 5000 });
        await page.waitForTimeout(500);
        for (const f of page.frames()) { if (f !== page.mainFrame()) { try { await f.waitForLoadState('load', { timeout: 8000 }); } catch (e) {} } }
        await settle(page, 5000);
      }
      await page.screenshot({ path: path.join(OUT, id + '.png') });
      log.push(id + ' OK');
    } catch (e) {
      log.push(id + ' FAIL ' + String(e.message || e).split('\n')[0]);
    }
    await page.close();
  }
  if (!ONLY || ONLY.test('pref-')) {
    const page = await ctx.newPage();
    await page.setViewportSize({ width: 1440, height: 4200 });
    await page.addInitScript((fx) => { window.__SMOKE_FIXTURE = fx; }, Object.assign({}, fixture, { appTheme: 'light' }));
    await page.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
    await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.fulfill({ status: 200, contentType: 'text/plain', body: '' }));
    await page.clock.install({ time: FROZEN });
    await page.goto(POPUP + '?mode=full&view=calendar', { waitUntil: 'domcontentloaded' });
    await settle(page);
    await page.click('#rail-btn-pref'); await settle(page);
    const ids = await page.$$eval('#tab-filters .pref-card[id]', (els) => els.map((e) => e.id));
    for (const id of ids) {
      try {
        const loc = page.locator('#' + id);
        await loc.scrollIntoViewIfNeeded();
        await loc.screenshot({ path: path.join(OUT, 'pref-' + id.replace(/^group-/, '') + '.png') });
        log.push('pref-' + id + ' OK');
      } catch (e) { log.push('pref-' + id + ' FAIL ' + String(e.message).split(String.fromCharCode(10))[0]); }
    }
    await page.close();
  }
  await browser.close();
  console.log(log.join('\n'));
})();
