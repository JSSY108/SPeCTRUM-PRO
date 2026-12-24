'use strict';
// Renders the real popup.html offline (smoke stub) and drops the proposed "Your submission" card into it.
// NODE_PATH and PWEXE as in dev/smoke/README.md. Usage: node dev/plans/submit-mockup/render.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SMOKE = path.join(ROOT, 'dev', 'smoke');
const URL_BASE = 'file:///' + path.join(ROOT, 'spectrum_extension', 'popup', 'popup.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, 'screens');
const fixture = JSON.parse(fs.readFileSync(path.join(SMOKE, 'fixture.json'), 'utf8'));

const CSS = `
.du-page .du-submit{max-width:760px;margin-top:26px;border:1px solid var(--border-medium);border-radius:12px;background:var(--bg-surface);overflow:hidden}
.du-page .du-submit-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--border-subtle)}
.du-page .du-submit-head h3{margin:0;font-size:15px;font-weight:800;color:var(--text-primary)}
.du-page .du-submit-state{font-size:13px;font-weight:700;color:var(--text-secondary)}
.du-page .du-submit-state.done{color:var(--signal-verified)} .du-page .du-submit-state.draft{color:var(--due-week)}
.du-page .du-submit-body{padding:16px 18px;display:grid;gap:14px}
.du-page .du-submit-row{display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:9px;background:var(--bg-canvas)}
.du-page .du-submit-row b{display:block;font-size:14px;color:var(--text-primary);font-weight:600} .du-page .du-submit-row small{color:var(--text-muted);font-size:12px}
.du-page .du-submit-row .x{margin-left:auto;font-size:13px;color:var(--text-secondary);text-decoration:underline}
.du-page .du-submit-drop{border:1.5px dashed var(--border-medium);border-radius:9px;padding:18px;text-align:center;font-size:14px;color:var(--text-secondary)}
.du-page .du-submit-drop u{color:var(--text-primary);font-weight:700}
.du-page .du-submit-hint{font-size:12.5px;color:var(--text-muted);margin-top:-6px}
.du-page .du-submit-foot{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.du-page .du-btn.du-submit-off,.du-page .du-btn.du-submit-off:hover{background:var(--bg-interactive);border-color:var(--border-medium);color:var(--text-muted);cursor:not-allowed}
.du-page .du-submit-note{font-size:13px;color:var(--text-secondary);line-height:1.55;margin:0}
.du-page .du-submit-ask{border:1px solid var(--border-medium);border-radius:9px;padding:14px 16px;background:var(--bg-canvas);display:grid;gap:12px}
.du-page .du-submit-ask b{font-size:14.5px;color:var(--text-primary)}
`;
const row = (n, s, x) => `<div class="du-submit-row"><span>📄</span><span><b>${n}</b><small>${s}</small></span>${x ? `<button type="button" class="x">${x}</button>` : ''}</div>`;
const card = (st, cls, body) => `<section class="du-submit"><div class="du-submit-head"><h3>Your submission</h3><span class="du-submit-state ${cls}">${st}</span></div><div class="du-submit-body">${body}</div></section>`;
const btn = (l, p) => `<button type="button" class="du-btn ${p ? 'du-btn-primary' : ''}">${l}</button>`;
// Submit never leaves the card: grey (disabled) until there is an attachment to send.
const submit = (on) => `<div class="du-submit-foot"><button type="button" class="du-btn ${on ? 'du-btn-primary' : 'du-submit-off'}" ${on ? '' : 'disabled'}>Submit</button></div>`;
const drop = `<div class="du-submit-drop">Drop files here or <u>choose files</u></div><div class="du-submit-hint">Up to 3 files · 20 MB per file</div>`;
const picked = row('WIA2003_A2_balanced-trees.pdf', 'New · 2.4 MB', 'Remove') + row('avl-tree.zip', 'New · 318 KB', 'Remove');
const START = card('Nothing submitted yet', '', drop + submit(false));
const ADDED = card('Nothing submitted yet', '', picked + drop + submit(true));
const SHOTS = [
  ['0-today', 'light', ''],
  ['1-start', 'light', START],
  ['2-add-files', 'light', ADDED],
  ['3-confirm', 'light', card('Nothing submitted yet', '', picked + `<div class="du-submit-ask"><b>Submit 2 files to Assignment 2: Balanced trees?</b><p class="du-submit-note">Your lecturer will see these files. SPeCTRUM decides whether you can change them afterwards.</p><div class="du-submit-foot">${btn('Yes, submit', 1)}${btn('Go back')}</div></div>` + submit(false))],
  ['4-submitted', 'light', card('✓ Submitted for grading', 'done', row('WIA2003_A2_balanced-trees.pdf', 'On SPeCTRUM · 14 Oct 2026, 9:30 AM', 'Remove') + row('avl-tree.zip', 'On SPeCTRUM · 14 Oct 2026, 9:30 AM', 'Remove') + drop + submit(false))],
  ['5-start-dark', 'dark', START],
  ['6-add-files-dark', 'dark', ADDED],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PWEXE, args: ['--allow-file-access-from-files'] });
  async function shot(name, theme, html) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Kuala_Lumpur' });
    const page = await ctx.newPage();
    await page.addInitScript((fx) => { window.__SMOKE_FIXTURE = fx; }, Object.assign({}, fixture, { appTheme: theme }));
    await page.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
    await page.addInitScript((t) => { try { localStorage.setItem('spectrum_theme', t); } catch (e) {} }, theme);
    await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.fulfill({ status: 200, contentType: 'text/plain', body: '' }));
    await page.clock.install({ time: new Date('2026-10-14T09:30:00+08:00') });
    await page.goto(URL_BASE + '?mode=full&view=due', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800); await page.clock.fastForward(5000); await page.waitForTimeout(400);
    await page.click('#due-section .du-row[data-du-id="assign_2002_4002"]', { timeout: 5000 });
    await page.waitForTimeout(500);
    await page.evaluate(({ html, css, done }) => {
      const d = document.querySelector('#due-section .du-detail');
      d.querySelector('.du-body-text').innerHTML = '<p>Implement an AVL tree with insert, delete and search. Submit your report as PDF and your source code as a zip.</p>';
      if (!html) return;
      const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
      d.querySelector('.du-actions').insertAdjacentHTML('beforebegin', html);
      const a = d.querySelector('.du-actions a.du-btn');
      a.classList.remove('du-btn-primary'); a.textContent = 'Open on SPeCTRUM ↗';
      if (done) { const v = d.querySelectorAll('.du-fact .du-v'); v[2].textContent = 'Submitted for grading'; v[2].classList.add('done'); }
    }, { html, css: CSS, done: name.includes('submitted') });
    await page.mouse.move(1439, 899); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, name + '.png'), animations: 'disabled' });
    await ctx.close();
  }
  await Promise.all(SHOTS.map((x) => shot(...x)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
