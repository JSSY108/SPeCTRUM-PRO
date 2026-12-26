// Renders the real popup.html Preferences page (smoke stub + fixture) and injects the
// proposed "Check for new work" rows. Usage: node render-bg-check-mockup.js <repoRoot> <outDir>
'use strict';
const fs = require('fs');
const path = require('path');
const playwright = require('playwright');

const ROOT = process.argv[2];
const OUT = process.argv[3];
const SMOKE = path.join(ROOT, 'dev', 'smoke');
const POPUP_URL = 'file:///' + path.join(ROOT, 'spectrum_extension', 'popup', 'popup.html').replace(/\\/g, '/');
const FROZEN = new Date('2026-10-14T09:30:00+08:00');

const ICON_BELL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
const ICON_CLOCK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>';

const ROW_A = `
<div class="pref-row" id="pref-bg-check-row">
  <span class="pref-row-icon" aria-hidden="true">${ICON_BELL}</span>
  <div class="pref-row-text">
    <div class="pref-row-title">Check for new work</div>
    <div class="pref-row-subtitle">Every 3 hours, 7:45 AM to 11 PM. Notifies you about new assignments and quizzes.</div>
    <div class="pref-row-subtitle">Last checked: 8:15 AM · Next: 11:15 AM</div>
  </div>
  <label class="pref-switch"><input type="checkbox" checked><span class="pref-switch-slider"></span></label>
</div>`;

const SECTION_B = `
<div class="pref-section" id="pref-sec-bg-wrap">
  <h3 class="pref-section-title">Background check</h3>
  <div class="pref-card">
    <div class="pref-row">
      <span class="pref-row-icon" aria-hidden="true">${ICON_BELL}</span>
      <div class="pref-row-text">
        <div class="pref-row-title">Check for new work</div>
        <div class="pref-row-subtitle">Looks for new assignments and quizzes while the popup is closed, and notifies you.</div>
      </div>
      <label class="pref-switch"><input type="checkbox" checked><span class="pref-switch-slider"></span></label>
    </div>
    <div class="pref-row">
      <span class="pref-row-icon" aria-hidden="true">${ICON_CLOCK}</span>
      <div class="pref-row-text">
        <div class="pref-row-title">How often</div>
        <div class="pref-row-subtitle">Paused from 11 PM to 7:45 AM.</div>
        <div class="pref-row-subtitle">Last checked: 8:15 AM · Next: 11:15 AM</div>
      </div>
      <div class="pref-row-control">
        <select class="pref-select">
          <option>Every 1 hour</option>
          <option>Every 2 hours</option>
          <option selected>Every 3 hours (Recommended)</option>
          <option>Every 6 hours</option>
        </select>
      </div>
    </div>
  </div>
</div>`;

async function render(browser, fixture, variant, opts) {
  const page = await browser.newPage({ viewport: opts.viewport });
  await page.addInitScript((fx) => { window.__SMOKE_FIXTURE = fx; }, Object.assign({}, fixture, { appTheme: opts.theme }));
  await page.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
  await page.addInitScript((t) => { try { localStorage.setItem('spectrum_theme', t); } catch (e) {} }, opts.theme);
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.fulfill({ status: 200, body: '' }));
  await page.clock.install({ time: FROZEN });
  await page.goto(POPUP_URL + (opts.query || ''), { waitUntil: 'domcontentloaded' });
  try { await page.waitForLoadState('networkidle', { timeout: 15000 }); } catch (e) {}
  await page.clock.fastForward(5000);
  await page.waitForTimeout(400);
  await page.click('.tab-btn[data-tab="tab-filters"]', { timeout: 5000 });
  await page.waitForTimeout(500);

  await page.evaluate(({ variant, ROW_A, SECTION_B }) => {
    const mark = (el) => { el.style.outline = '2px dashed #f59e0b'; el.style.outlineOffset = '2px'; };
    if (variant === 'a') {
      const card = document.getElementById('group-occ-settings');
      card.insertAdjacentHTML('beforeend', ROW_A);
      mark(document.getElementById('pref-bg-check-row'));
    } else if (variant === 'b') {
      const att = document.getElementById('pref-sec-attendance').closest('.pref-section');
      att.insertAdjacentHTML('beforebegin', SECTION_B);
      const sec = document.getElementById('pref-sec-bg-wrap');
      mark(sec.querySelector('.pref-card'));
      sec.scrollIntoView({ block: 'center' });
    }
  }, { variant, ROW_A, SECTION_B });
  await page.waitForTimeout(300);
  await page.mouse.move(opts.viewport.width - 1, opts.viewport.height - 1);
  const file = path.join(OUT, `${variant}-${opts.name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
  await page.close();
  return file;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const fixture = JSON.parse(fs.readFileSync(path.join(SMOKE, 'fixture.json'), 'utf8'));
  const browser = await playwright.chromium.launch({ executablePath: process.env.PWEXE, args: ['--allow-file-access-from-files'] });
  const surfaces = [
    { name: 'popup-light', viewport: { width: 780, height: 600 }, theme: 'light', query: '' },
    { name: 'popup-dark', viewport: { width: 780, height: 600 }, theme: 'dark', query: '' }
  ];
  for (const s of surfaces) {
    for (const v of ['before', 'a', 'b']) {
      console.log(await render(browser, fixture, v, s));
    }
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
