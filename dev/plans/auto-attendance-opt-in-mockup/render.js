// Renders the real popup.html (smoke stub + fixture) with the proposed attendance switch text and
// consent dialog text. Usage: node render.js <repoRoot> <outDir>
// Needs NODE_PATH and PWEXE as described in dev/smoke/README.md.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = process.argv[2];
const OUT = process.argv[3];
const SMOKE = path.join(ROOT, 'dev', 'smoke');
const POPUP_URL = 'file:///' + path.join(ROOT, 'spectrum_extension', 'popup', 'popup.html').replace(/\\/g, '/');
const FROZEN = new Date('2026-10-14T09:30:00+08:00');

const SWITCH_SUB = 'Marks you Present by itself when a class needs no PIN. Only use it for classes you are in.';
const DIRECT = '<strong>Direct &amp; Encrypted:</strong> The extension’s own requests go only to Universiti Malaya’s SPeCTRUM (<code>https://spectrum.um.edu.my</code>) over HTTPS.';
const BACKGROUND = `<div class="privacy-disclosure-item">
  <div class="privacy-disclosure-icon">🔄</div>
  <div class="privacy-disclosure-content"><strong>Background activity:</strong> While Chrome is open, it keeps your SPeCTRUM session active and checks for new work. You can turn both off in Preferences. Auto-attendance starts off on new installs.</div>
</div>`;

async function shot(browser, fixture, { screen, theme, proposed }) {
  const page = await browser.newPage({ viewport: { width: 780, height: Number(process.env.H) || 600 } });
  const store = Object.assign({}, fixture, { appTheme: theme, privacyConsentAccepted: screen !== 'consent' });
  if (proposed) store.autoAttendanceEnabled = false;
  await page.addInitScript((fx) => { window.__SMOKE_FIXTURE = fx; }, store);
  await page.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
  await page.addInitScript((t) => { try { localStorage.setItem('spectrum_theme', t); } catch (e) {} }, theme);
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.fulfill({ status: 200, body: '' }));
  await page.clock.install({ time: FROZEN });
  await page.goto(POPUP_URL, { waitUntil: 'load' });
  await page.clock.fastForward(5000);
  await page.waitForTimeout(400);
  if (screen === 'switch') {
    await page.click('.tab-btn[data-tab="tab-filters"]', { timeout: 5000 });
    await page.waitForTimeout(400);
  }
  await page.evaluate(({ screen, proposed, SWITCH_SUB, DIRECT, BACKGROUND }) => {
    if (screen === 'switch') {
      if (proposed) document.getElementById('pref-auto-att-sub').textContent = SWITCH_SUB;
      document.getElementById('group-attendance-automation').scrollIntoView({ block: 'center' });
    } else if (proposed) {
      const items = document.querySelectorAll('#privacy-consent-modal .privacy-disclosure-item');
      items[2].querySelector('.privacy-disclosure-content').innerHTML = DIRECT;
      items[2].insertAdjacentHTML('afterend', BACKGROUND);
    }
  }, { screen, proposed, SWITCH_SUB, DIRECT, BACKGROUND });
  await page.waitForTimeout(300);
  await page.mouse.move(779, 599);
  const name = `${screen}-${proposed ? 'after' : 'before'}-${theme}.png`;
  await page.screenshot({ path: path.join(OUT, name), animations: 'disabled', caret: 'hide' });
  const state = await page.evaluate(() => ({
    checked: document.getElementById('chk-auto-attendance').checked,
    consentShown: document.getElementById('privacy-consent-modal').style.display,
    consentClipped: (() => { const b = document.querySelector('.privacy-consent-body'); return b.scrollHeight > b.clientHeight + 1; })()
  }));
  await page.close();
  return name + ' ' + JSON.stringify(state);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const fixture = JSON.parse(fs.readFileSync(path.join(SMOKE, 'fixture.json'), 'utf8'));
  const browser = await chromium.launch({ executablePath: process.env.PWEXE, args: ['--allow-file-access-from-files'] });
  try {
    const jobs = [];
    for (const screen of ['switch', 'consent']) {
      jobs.push({ screen, theme: 'light', proposed: false });
      jobs.push({ screen, theme: 'light', proposed: true });
      jobs.push({ screen, theme: 'dark', proposed: true });
    }
    (await Promise.all(jobs.map((j) => shot(browser, fixture, j)))).forEach((l) => console.log(l));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
