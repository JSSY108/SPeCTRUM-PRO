// Renders the semester-week mockup from the real extension: popup.html + smoke stub + fixture, Timetable tab,
// with the new WEEK pill / break banner injected. Usage: node render.js <repoRoot> <outDir>
const path = require('path'); const fs = require('fs');
const { chromium } = require('playwright');
const ROOT = process.argv[2]; const OUT = process.argv[3];
const POPUP = 'file:///' + path.join(ROOT, 'spectrum_extension', 'popup', 'popup.html').replace(/\\/g, '/');
const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'dev/smoke/fixture.json'), 'utf8'));

// [id, frozen date, sem pill, week value, banner title, banner text]  (null week = no change, base render)
const STATES = [
  ['base', '2026-12-17T09:30:00+08:00', null],
  ['1-teaching', '2026-12-17T09:30:00+08:00', 'I', '10 / 14', null, null],
  ['2-mid-break', '2026-12-02T09:30:00+08:00', 'I', 'BREAK', 'Mid-semester break', 'No classes this week. Classes resume Mon 7 Dec.'],
  ['3-revision', '2027-01-20T09:30:00+08:00', 'I', 'REVISION', 'Revision week', 'No classes this week. Final exams start Mon 25 Jan.'],
  ['4-exams', '2027-01-27T09:30:00+08:00', 'I', 'EXAMS', 'Final exams', 'Mon 25 Jan to Thu 4 Feb. No classes.'],
  ['5-sem-break', '2027-02-15T09:30:00+08:00', 'I', 'BREAK', 'Semester break', 'Semester II starts Mon 1 Mar.'],
  ['6-sem2', '2027-03-03T09:30:00+08:00', 'II', '1 / 14', null, null],
  ['6b-sem2-today', '2027-03-03T09:30:00+08:00', null],
  ['7-ifest', '2027-06-09T09:30:00+08:00', 'II', '14 / 14', 'UM iFest', 'No classes Tue 8 to Fri 11 Jun.'],
];

async function open(ctx, when, query, vp) {
  const page = await ctx.newPage(); await page.setViewportSize(vp);
  await page.addInitScript((fx) => { window.__SMOKE_FIXTURE = fx; }, Object.assign({}, fixture, { appTheme: 'light' }));
  await page.addInitScript({ path: path.join(ROOT, 'dev/smoke/chrome-stub.js') });
  await page.addInitScript(() => { try { localStorage.setItem('spectrum_theme', 'light'); } catch (e) {} });
  await page.route('**/*', (r) => r.request().url().startsWith('file://') ? r.continue() : r.fulfill({ status: 200, body: '' }));
  await page.clock.install({ time: new Date(when) });
  await page.goto(POPUP + query, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500); await page.clock.fastForward(5000); await page.waitForTimeout(300);
  return page;
}

async function inject(page, st) {
  const [, , sem, week, title, text] = st;
  await page.evaluate(({ sem, week, title, text }) => {
    const semEl = document.getElementById('tt-header-sem-type'); if (semEl) semEl.textContent = sem;
    const semBadge = semEl && semEl.closest('.timetable-term-badge');
    if (semBadge) {
      const wk = semBadge.cloneNode(true);
      wk.querySelector('.tt-term-label').textContent = 'WEEK:';
      wk.querySelector('.tt-term-label').removeAttribute('id');
      const v = wk.querySelector('.tt-term-sem'); v.removeAttribute('id'); v.textContent = week;
      semBadge.after(wk);
    }
    if (title) {
      const bar = document.querySelector('#tab-timetable .timetable-top-toolbar') || document.querySelector('.timetable-top-toolbar');
      const b = document.createElement('div');
      b.style.cssText = 'display:flex;align-items:center;gap:10px;margin:8px 24px 0;padding:9px 14px;border:1px solid #e5e7eb;border-radius:10px;background:#f8fafc;font-size:13px;color:#374151;';
      b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'
        + '<b style="color:#111827;font-weight:600">' + title + '</b><span>' + text + '</span>';
      bar.after(b);
      const st = document.createElement('style');
      st.textContent = '#timetable-grid .tt-session-card{opacity:.35}';
      document.head.appendChild(st);
    }
  }, { sem, week, title, text });
}

(async () => {
  fs.mkdirSync(path.join(OUT, 'screens'), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PWEXE });
  const ctx = await browser.newContext();
  const surfaces = [['popup', '', { width: 780, height: 600 }], ['full', '?mode=full&view=calendar', { width: 1440, height: 900 }]];
  const report = {};
  for (const st of STATES) for (const [sname, query, vp] of surfaces) {
    const page = await open(ctx, st[1], query, vp);
    if (sname === 'popup') await page.click('.tab-btn[data-tab="tab-timetable"]'); else await page.click('#rail-mode-timetable');
    await page.waitForTimeout(800); await page.clock.fastForward(2000); await page.waitForTimeout(300);
    report[st[0] + '-' + sname] = await page.evaluate(() => ({
      sem: document.getElementById('tt-header-sem-type')?.textContent,
      weekPill: document.getElementById('fulltab-week-pill')?.textContent,
      cards: document.querySelectorAll('#timetable-grid .tt-session-card').length,
    }));
    if (st[2]) await inject(page, st);
    await page.mouse.move(vp.width - 1, vp.height - 1); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, 'screens', sname + '-' + st[0] + '.png') });
    await page.close();
  }
  // Calendar header week pill, today's code vs the calendar's answer, 17 Dec 2026.
  for (const [id, fix] of [['cal-today', null], ['cal-new', 'SEM I · WK 10']]) {
    const page = await open(ctx, '2026-12-17T09:30:00+08:00', '?mode=full&view=calendar', { width: 1440, height: 900 });
    await page.click('#rail-mode-calendar'); await page.waitForTimeout(800); await page.clock.fastForward(2000); await page.waitForTimeout(300);
    report[id] = await page.evaluate(() => ({ weekPill: document.getElementById('fulltab-week-pill')?.textContent, cm: [...document.querySelectorAll('[id^=cm-],[id^=cal-hero-sub]')].map(e => e.id + '=' + e.textContent.trim().slice(0, 40)).slice(0, 8) }));
    if (fix) await page.evaluate((fix) => { document.querySelectorAll('*').forEach((e) => { if (e.children.length === 0 && /SEM I · WK 11/.test(e.textContent)) e.textContent = e.textContent.replace('SEM I · WK 11', fix); }); }, fix);
    await page.mouse.move(1439, 899); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, 'screens', 'full-' + id + '.png'), clip: { x: 0, y: 0, width: 1440, height: 160 } });
    await page.close();
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
