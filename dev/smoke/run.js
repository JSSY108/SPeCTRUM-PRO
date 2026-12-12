#!/usr/bin/env node
/**
 * dev/smoke/run.js
 *
 * Playwright-based smoke harness for the SPeCTRUM Pro popup / pptx_viewer.
 * Purpose: prove that a refactor of the extension JS changed nothing observable.
 * Run it on the old code and on the new code and diff the two output dirs.
 *
 * Usage:
 *   node dev/smoke/run.js --out <dir>            record scenarios into <dir>
 *   node dev/smoke/run.js --compare <dirA> <dirB> diff two recordings
 *
 * Environment (see dev/smoke/README.md):
 *   NODE_PATH  <npm root -g>/@playwright/cli/node_modules
 *   PWEXE      path to chrome.exe to launch
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const EXT = path.join(ROOT, 'spectrum_extension');
const POPUP_URL = 'file:///' + path.join(EXT, 'popup', 'popup.html').replace(/\\/g, '/');
const PPTX_URL = 'file:///' + path.join(EXT, 'popup', 'pptx_viewer.html').replace(/\\/g, '/');

// Frozen clock: everything in the fixture is dated relative to this moment.
const FROZEN_TIME = new Date('2026-10-14T09:30:00+08:00');

// ---------------------------------------------------------------- scenarios
const THEMES = ['light', 'dark', 'glass'];

function surfaceScenarios() {
  const out = [];
  const modes = [
    { id: 'default', query: '' },
    { id: 'full', query: '?mode=full' },
    { id: 'floating', query: '?mode=floating' }
  ];
  for (const m of modes) {
    for (const theme of THEMES) {
      out.push({
        id: `popup-${m.id}-${theme}`,
        kind: 'popup',
        query: m.query,
        theme
      });
    }
  }
  return out;
}

// Tab / view interactions.
// POPUP_TABS: the real top-level tab buttons (.tab-btn in the popup nav).
// ACTIVITY_SUBTABS: the .sub-tab-btn pills live inside the permanently hidden
// "compatibility bridge" div in popup.html, so they are never visible on any
// surface. The app's real sub-tab navigation is the ?sub= URL parameter
// (requestedSub in frontend/boot/popup-boot-1.js -> switchActivitiesSubTab in
// frontend/activities/tabs-sort-and-date-range.js), so the harness drives that.
// FULLTAB_MODES: on the full surface the visible view-mode controls are the
// left-rail #rail-mode-* buttons (setFullTabMode in frontend/surfaces/modes-and-windows.js).
const POPUP_TABS = ['tab-activities', 'tab-timetable', 'tab-materials', 'tab-filters', 'tab-support'];
const ACTIVITY_SUBTABS = ['sub-announcements', 'sub-assignments', 'sub-tests', 'sub-attendance'];
const FULLTAB_MODES = ['calendar', 'due', 'updates', 'timetable'];

function interactionScenarios() {
  const out = [];
  for (const tab of POPUP_TABS) {
    out.push({ id: `interact-tab-${tab}`, kind: 'popup', query: '', theme: 'light', steps: [{ type: 'clickTab', tab }] });
  }
  for (const sub of ACTIVITY_SUBTABS) {
    out.push({ id: `interact-sub-${sub}`, kind: 'popup', query: '?sub=' + sub, theme: 'light', steps: [] });
  }
  for (const mode of FULLTAB_MODES) {
    out.push({ id: `interact-fullmode-${mode}`, kind: 'popup', query: '?mode=full&view=calendar', theme: 'light', steps: [{ type: 'clickRailMode', mode }] });
  }
  // Popup-surface sidebar view switch (Calendar <-> Courses): the only visible
  // view-mode control on the compact popup surface.
  out.push({ id: 'interact-sidebar-courses', kind: 'popup', query: '', theme: 'light', steps: [{ type: 'clickSelector', selector: '#btn-sidebar-mode-courses' }] });
  return out;
}

function allScenarios() {
  return [].concat(surfaceScenarios(), interactionScenarios(), [
    { id: 'pptx-viewer', kind: 'pptx', query: '', theme: 'light' }
  ]);
}

// ---------------------------------------------------------------- helpers
function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') args.out = argv[++i];
    else if (argv[i] === '--compare') args.compare = [argv[++i], argv[++i]];
    else args._.push(argv[i]);
  }
  return args;
}

function loadFixture() {
  const raw = fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8');
  return JSON.parse(raw);
}

/**
 * Normalisation: strip only true run-to-run noise from the HTML snapshot.
 * Every rule is listed in dev/smoke/README.md.
 */
function normaliseHtml(html) {
  return String(html)
    // blob: and data: URLs contain per-run UUIDs
    .replace(/(blob:)[^"'\s)]+/g, '$1<UUID>')
    .replace(/(data:[^;"]+;base64,)[A-Za-z0-9+/=]+/g, '$1<B64>')
    // chromium injects a per-runtime style attribute on the html element
    .replace(/(<html[^>]*\sstyle=")[^"]*(")/g, '$1$2');
}

async function settle(page) {
  try {
    await page.waitForLoadState('networkidle', { timeout: 15000 });
  } catch (e) { /* file:// pages with long-poll style code may never go idle */ }
  await page.clock.fastForward(5000);
  await page.waitForTimeout(300);
}

/**
 * Real size of the surface a scenario renders: toolbar popup / floating panel
 * page are 780x600, the full tab is a normal browser tab, the pptx viewer is a
 * wide document page.
 */
function viewportFor(scenario) {
  if (scenario.kind === 'pptx') return { width: 1280, height: 800 };
  if (String(scenario.query || '').indexOf('mode=full') !== -1) return { width: 1440, height: 900 };
  return { width: 780, height: 600 };
}

// ---------------------------------------------------------------- one scenario
async function runScenario(context, fixture, scenario, outDir) {
  const page = await context.newPage();
  await page.setViewportSize(viewportFor(scenario));
  const recorded = {
    scenario: scenario.id,
    scenarioError: null,
    pageErrors: [],
    consoleErrors: [],
    consoleWarnings: [],
    messages: [],
    blockedNetwork: []
  };

  page.on('pageerror', (err) => {
    recorded.pageErrors.push(String(err && err.message ? err.message : err));
  });
  page.on('console', (msg) => {
    const type = msg.type();
    if (type === 'error') recorded.consoleErrors.push(msg.text());
    else if (type === 'warning') recorded.consoleWarnings.push(msg.text());
  });

  // Fixture + stub must be installed before any page script runs.
  const themeFixture = Object.assign({}, fixture, { appTheme: scenario.theme });
  await page.addInitScript((fx) => {
    window.__SMOKE_FIXTURE = fx;
  }, themeFixture);
  await page.addInitScript({ path: path.join(__dirname, 'chrome-stub.js') });
  // theme-init.js runs before anything else and reads localStorage.
  await page.addInitScript((theme) => {
    try { localStorage.setItem('spectrum_theme', theme); } catch (e) {}
  }, scenario.theme);

  // Block all network except file:// (record the blocked URLs).
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file://')) {
      return route.continue();
    }
    recorded.blockedNetwork.push(url);
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });

  await page.clock.install({ time: FROZEN_TIME });

  const url = (scenario.kind === 'pptx' ? PPTX_URL : POPUP_URL) + scenario.query;
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  await settle(page);

  // Interactions through the real controls. Every click uses a short (5 s)
  // timeout; on failure the error is recorded in scenarioError and the runner
  // continues with the remaining steps / scenarios instead of aborting.
  if (scenario.steps && !recorded.scenarioError) {
    for (const step of scenario.steps) {
      try {
        if (step.type === 'clickTab') {
          await page.click(`.tab-btn[data-tab="${step.tab}"]`, { timeout: 5000 });
        } else if (step.type === 'clickRailMode') {
          await page.click(`#rail-mode-${step.mode}`, { timeout: 5000 });
        } else if (step.type === 'clickSelector') {
          await page.click(step.selector, { timeout: 5000 });
        }
      } catch (err) {
        recorded.scenarioError = String((err && err.message) ? err.message : err);
        break;
      }
      await settle(page);
    }
  }

  // Snapshot
  const snapshot = await page.evaluate(() => {
    const htmlAttrs = {};
    for (const a of Array.from(document.documentElement.attributes)) {
      htmlAttrs[a.name] = a.value;
    }
    return {
      bodyHtml: document.body ? document.body.outerHTML : null,
      htmlAttrs,
      counts: {
        announcementsCards: document.querySelectorAll('#announcements-list .spectrum-card').length,
        assignmentsCards: document.querySelectorAll('#assignments-list .spectrum-card').length,
        testsCards: document.querySelectorAll('#tests-list .spectrum-card').length,
        attendanceCards: document.querySelectorAll('#attendance-list .spectrum-card').length,
        timelineNodes: document.querySelectorAll('#timeline-track > *').length,
        dueRows: document.querySelectorAll('#due-section .du-row').length,
        updatesRows: document.querySelectorAll('#updates-section .du-row').length,
        calDayCells: document.querySelectorAll('#cal-grid .cal-grid-cell').length,
        dateFilteredCards: document.querySelectorAll('#date-filtered-activities-list .spectrum-card').length,
        timetableSessionCards: document.querySelectorAll('#timetable-grid .tt-session-card').length,
        courseTreeItems: document.querySelectorAll('#course-tree .course-tree-item').length,
        materialsFileRows: document.querySelectorAll('#course-tree [class*="file"]').length,
        kpiCards: document.querySelectorAll('[id^="kpi-"][id$="-count"]').length
      },
      smokeMessages: (window.__smoke && window.__smoke.messages) ? window.__smoke.messages.length : 0
    };
  });

  recorded.messages = await page.evaluate(() => {
    return (window.__smoke && window.__smoke.messages) ? window.__smoke.messages : [];
  });

  recorded.snapshot = {
    htmlAttrs: snapshot.htmlAttrs,
    bodyHtml: normaliseHtml(snapshot.bodyHtml)
  };
  recorded.counts = snapshot.counts;

  // Screenshot at the surface's real size. A failure is recorded but never
  // aborts the run and never overwrites scenarioError.
  recorded.screenshot = null;
  recorded.screenshotError = null;
  try {
    fs.mkdirSync(path.join(outDir, 'screenshots'), { recursive: true });
    // Park the pointer in the bottom-right corner so hover tooltips from the last click are gone.
    const vp = viewportFor(scenario);
    await page.mouse.move(vp.width - 1, vp.height - 1);
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(outDir, 'screenshots', scenario.id + '.png'),
      animations: 'disabled',
      caret: 'hide',
      fullPage: false,
      timeout: 10000
    });
    recorded.screenshot = 'screenshots/' + scenario.id + '.png';
  } catch (err) {
    recorded.screenshotError = String((err && err.message) ? err.message : err);
  }

  try { await page.close(); } catch (e) { /* page already closed */ }

  const file = path.join(outDir, scenario.id + '.json');
  fs.writeFileSync(file, JSON.stringify(recorded, null, 2));
  return recorded;
}

// ---------------------------------------------------------------- main record
async function recordAll(outDir) {
  const playwright = require('playwright');
  if (!process.env.PWEXE) {
    console.error('PWEXE env var must point to chrome.exe (see dev/smoke/README.md)');
    process.exit(2);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const fixture = loadFixture();
  const browser = await playwright.chromium.launch({
    executablePath: process.env.PWEXE,
    args: ['--allow-file-access-from-files']
  });
  const context = await browser.newContext();

  // Stale PNGs from an earlier run in the same dir must not pass as current.
  fs.rmSync(path.join(outDir, 'screenshots'), { recursive: true, force: true });

  const results = [];
  for (const scenario of allScenarios()) {
    process.stdout.write('running ' + scenario.id + ' ... ');
    let rec;
    try {
      rec = await runScenario(context, fixture, scenario, outDir);
    } catch (err) {
      // A scenario-level failure must never abort the run: record it and continue.
      rec = {
        scenario: scenario.id,
        scenarioError: String((err && err.message) ? err.message : err),
        pageErrors: [],
        consoleErrors: [],
        consoleWarnings: [],
        messages: [],
        blockedNetwork: [],
        snapshot: null,
        counts: null
      };
      fs.writeFileSync(path.join(outDir, scenario.id + '.json'), JSON.stringify(rec, null, 2));
    }
    console.log('done (errors: ' + rec.pageErrors.length + (rec.scenarioError ? ', scenarioError: ' + rec.scenarioError : '') + ')');
    results.push(rec);
  }

  const summary = {
    frozenTime: FROZEN_TIME.toISOString(),
    scenarioCount: results.length,
    scenarios: results.map((r) => ({
      id: r.scenario,
      scenarioError: r.scenarioError || null,
      screenshot: r.screenshot || null,
      screenshotError: r.screenshotError || null,
      pageErrors: r.pageErrors.length,
      consoleErrors: r.consoleErrors.length,
      consoleWarnings: r.consoleWarnings.length,
      counts: r.counts
    }))
  };
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));

  await browser.close();
  console.log('\nRecorded ' + results.length + ' scenarios to ' + outDir);
}

// ---------------------------------------------------------------- compare
function firstDiffLines(a, b, maxLines) {
  const la = String(a).split('\n');
  const lb = String(b).split('\n');
  const n = Math.min(Math.min(la.length, lb.length), maxLines || 5);
  const out = [];
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (la[i] !== lb[i]) {
      out.push('line ' + (i + 1) + ' A: ' + (la[i] ? la[i].slice(0, 200) : '<missing>'));
      out.push('line ' + (i + 1) + ' B: ' + (lb[i] ? lb[i].slice(0, 200) : '<missing>'));
      if (out.length >= (maxLines || 5) * 2) break;
    }
  }
  return out.join('\n');
}

function compareDirs(dirA, dirB) {
  const summaryA = JSON.parse(fs.readFileSync(path.join(dirA, 'summary.json'), 'utf8'));
  const scenarioIds = summaryA.scenarios.map((s) => s.id);

  let allMatch = true;
  for (const id of scenarioIds) {
    const fa = path.join(dirA, id + '.json');
    const fb = path.join(dirB, id + '.json');
    if (!fs.existsSync(fb)) {
      console.log('DIFF    ' + id + ' (missing in ' + dirB + ')');
      allMatch = false;
      continue;
    }
    const ra = JSON.parse(fs.readFileSync(fa, 'utf8'));
    const rb = JSON.parse(fs.readFileSync(fb, 'utf8'));

    const keys = ['pageErrors', 'consoleErrors', 'consoleWarnings', 'messages', 'blockedNetwork', 'snapshot', 'counts', 'scenarioError'];
    let diff = null;
    for (const k of keys) {
      const sa = JSON.stringify(ra[k]);
      const sb = JSON.stringify(rb[k]);
      if (sa !== sb) {
        diff = { key: k, a: sa, b: sb };
        break;
      }
    }

    if (!diff) {
      console.log('MATCH   ' + id);
    } else {
      allMatch = false;
      console.log('DIFF    ' + id + ' (field: ' + diff.key + ')');
      console.log(firstDiffLines(diff.a, diff.b, 5));
    }
  }

  if (!allMatch) process.exit(1);
  console.log('\nAll scenarios MATCH.');
}

// ---------------------------------------------------------------- entry
const args = parseArgs(process.argv.slice(2));

if (args.out) {
  recordAll(path.resolve(args.out)).catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (args.compare) {
  compareDirs(path.resolve(args.compare[0]), path.resolve(args.compare[1]));
} else {
  console.error('Usage: node dev/smoke/run.js --out <dir> | --compare <dirA> <dirB>');
  process.exit(2);
}
