'use strict';
// Behaviour tests for submitting from the Due page: the real popup.html in Chromium through the smoke
// chrome stub, with every SPeCTRUM request answered by fake-moodle.js. Nothing reaches the network.
// Needs NODE_PATH (a folder with playwright) and PWEXE (a Chrome executable); see dev/smoke/README.md.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { FakeMoodle, ORIGIN } = require('./fake-moodle');

if (!process.env.PWEXE || !fs.existsSync(process.env.PWEXE)) {
  throw new Error('test:submission needs PWEXE set to a chrome executable (see dev/smoke/README.md)');
}
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  throw new Error('test:submission needs NODE_PATH set to a folder containing playwright (see dev/smoke/README.md)');
}

const ROOT = path.join(__dirname, '..', '..');
const SMOKE = path.join(ROOT, 'dev', 'smoke');
const POPUP = pathToFileURL(path.join(ROOT, 'spectrum_extension', 'popup', 'popup.html')).href;
const NOW = '2026-10-14T09:30:00+08:00';
const A = 'assign_2002_4002';
const A_PAGE = `${ORIGIN}/mod/assign/view.php?id=4002`;
const DONE = '✓ Submitted for grading';
const NOTHING = 'Nothing submitted yet';
const CHECKING = 'Checking SPeCTRUM…';
const UNCONFIRMED = /SPeCTRUM hasn't confirmed this/;
const UNSUPPORTED = /This one has to be submitted on SPeCTRUM\./;

const CARD = '#due-section .du-detail .du-submit';
const SUBMIT = `${CARD} .du-submit-body > .du-submit-foot > button:first-child`;
const YES = `${CARD} .du-submit-ask button.du-btn-primary:visible`;
const INPUT = `${CARD} input[type=file]`;
const TEXTBOX = `${CARD} textarea`;
const OPEN = '#due-section .du-detail .du-actions a.du-submit-open';

// The smoke fixture is synthetic. "Not submitted" is blanked: that text reads as submitted on cards
// and calendar rows (a known bug, deferred by the user).
function fixture() {
  const data = JSON.parse(fs.readFileSync(path.join(SMOKE, 'fixture.json'), 'utf8'));
  for (const a of data.cachedAssignments) if (/not submitted/i.test(a.statusText || '')) a.statusText = '';
  return data;
}

let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PWEXE,
    // The second flag makes sure no request can leave the machine, routed or not.
    args: ['--allow-file-access-from-files', '--host-resolver-rules=MAP * ~NOTFOUND']
  });
});
after(async () => { if (browser) await browser.close(); });

async function until(check, what, ms = 8000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await check();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`timed out waiting for ${what} (last: ${JSON.stringify(last)})`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(t, options = {}) {
  const { moodle: cfg, query = '?mode=full&view=due', data = fixture(), size = { width: 1440, height: 900 } } = options;
  const context = await browser.newContext({ viewport: size, timezoneId: 'Asia/Kuala_Lumpur' });
  const errors = [];
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, [], 'page errors');
    assert.equal(moodle.failure, undefined, 'the fake failed');
  });
  const moodle = new FakeMoodle(cfg);
  await context.route('**/*', (r) => (r.request().url().startsWith('file://')
    ? r.continue()
    : r.fulfill({ status: 200, contentType: 'text/plain', body: '' })));
  await moodle.attach(context); // registered later, so it wins for SPeCTRUM
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((f) => { window.__SMOKE_FIXTURE = f; }, data);
  await page.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
  await page.addInitScript(() => {
    const real = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const res = await real(...args);
      const final = res.headers && res.headers.get('x-fake-final-url');
      if (final) Object.defineProperty(res, 'url', { value: final });
      return res;
    };
    window.__tabs = [];
    chrome.tabs.create = (o) => { window.__tabs.push(o.url); return Promise.resolve({ id: 1 }); };
  });
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(POPUP + query, { waitUntil: 'domcontentloaded' });
  return { context, page, moodle };
}

// The draft area of the last form served before this request.
const formBefore = (moodle, request) => moodle.log.slice(0, moodle.log.indexOf(request))
  .filter((r) => r.step === 'form' && r.cmid === '4002').pop().itemid;

function card(page) {
  return page.evaluate((sel) => {
    const c = document.querySelector(sel);
    if (!c) return null;
    const visible = (el) => Boolean(el) && el.getClientRects().length > 0;
    const button = c.querySelector('.du-submit-body > .du-submit-foot > button:first-child');
    return {
      state: c.querySelector('.du-submit-state').textContent,
      submit: visible(button) ? (button.disabled ? 'grey' : 'normal') : 'missing',
      label: button.textContent,
      rows: [...c.querySelectorAll('.du-submit-row b')].map((x) => x.textContent),
      notes: c.querySelector('.du-submit-notes').textContent,
      signIn: visible(c.querySelector('.du-submit-signin'))
    };
  }, CARD);
}

const waitCard = (page, predicate, what) => until(async () => {
  const c = await card(page);
  return c && predicate(c) ? c : null;
}, what);

// Opens the assignment's card and waits until SPeCTRUM's state and form are on it.
async function select(page, moodle, id = A, state = NOTHING) {
  await page.click(`#due-section .du-row[data-du-id="${id}"]`);
  const cmid = id.split('_')[2];
  await until(() => page.evaluate(([c, i]) => duDueSelectedId === i &&
    Boolean(document.querySelector(c)), [CARD, id]), `card of ${cmid}`);
  return waitCard(page, (c) => c.state === state && loaded(moodle), `card state "${state}"`);
}

const loaded = (moodle) => !moodle.editable || moodle.begin || moodle.steps().includes('form');

async function ready(t, options = {}, state = NOTHING) {
  const ctx = await open(t, options);
  await select(ctx.page, ctx.moodle, A, state);
  await sleep(150);
  return ctx;
}

const pick = (page, files) => page.setInputFiles(INPUT,
  files.map(([name, n]) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.alloc(n, 'a') })));

async function submit(page) {
  await page.click(SUBMIT);
  await page.click(YES);
}

const row = (page, name) => page.locator(`${CARD} .du-submit-row`,
  { has: page.locator('b', { hasText: new RegExp(`^${name.replace(/\./g, '\\.')}$`) }) });
const remove = (page, name) => row(page, name).locator('button.x').click();
const names = (moodle) => moodle.files.map((f) => f.filename).sort();
const itemState = (page, id = A) => page.evaluate((i) => {
  const a = assignmentsData.find((x) => x.id === i);
  return { isSubmitted: Boolean(a.isSubmitted), statusText: a.statusText || '' };
}, id);

async function assertNotClaimed(page) {
  const c = await card(page);
  assert.notEqual(c.state, DONE);
  const item = await itemState(page);
  assert.equal(item.isSubmitted, false);
  assert.doesNotMatch(item.statusText, /submitted/i);
}

async function assertOpenLink(page, what) {
  const link = page.locator(OPEN);
  assert.equal(await link.isVisible(), true, `${what}: "Open on SPeCTRUM" visible`);
  assert.equal(await link.getAttribute('href'), A_PAGE, what);
  assert.equal(await link.getAttribute('target'), '_blank', what);
  assert.match(await link.textContent(), /Open on SPeCTRUM/, what);
}

describe('submitting from the Due page', { concurrency: 4 }, () => {
  test('C1 two files, Submit, Yes: two uploads, one save with the served fields', async (t) => {
    const { page, moodle } = await ready(t);
    await pick(page, [['report.pdf', 3000], ['code.zip', 1200]]);
    await submit(page);
    const c = await waitCard(page, (x) => x.state === DONE && x.rows.length === 2, 'submitted');
    assert.deepEqual(c.rows.sort(), ['code.zip', 'report.pdf']);
    assert.deepEqual(moodle.posts().map((r) => r.step), ['upload', 'upload', 'save']);
    const [first, second] = moodle.posts('upload');
    assert.deepEqual([first.fields.title, second.fields.title], ['report.pdf', 'code.zip']);
    assert.deepEqual([first.file.field, first.file.size, second.file.size], ['repo_upload_file', 3000, 1200]);
    // Submit reads a fresh form (the second one served) and sends everything against it.
    const forms = moodle.log.slice(0, moodle.log.indexOf(first)).filter((r) => r.step === 'form' && r.cmid === '4002');
    assert.equal(forms.length, 2);
    const item = forms[1].itemid;
    assert.deepEqual(first.fields, {
      title: 'report.pdf', author: 'Test Student', license: 'unknown', itemid: item, repo_id: '4', ctx_id: '42',
      client_id: `client${item}`, savepath: '/', env: 'filemanager', maxbytes: '20971520', areamaxbytes: '-1',
      sesskey: 'key1'
    });
    assert.deepEqual(moodle.posts('save')[0].pairs, [
      ['lastmodified', '1791937000'], ['id', '4002'], ['userid', '9001'], ['action', 'savesubmission'],
      ['sesskey', 'key1'], ['_qf__mod_assign_submission_form', '1'], ['mform_isexpanded_id_submissionheader', '1'],
      ['files_filemanager', item], ['submitbutton', 'Save changes']
    ]);
    assert.deepEqual(names(moodle), ['code.zip', 'report.pdf']);
    assert.equal((await itemState(page)).statusText, 'Submitted for grading');
  });

  test('C2 "Open on SPeCTRUM" is on the card page in every working state', async (t) => {
    const { page, moodle } = await ready(t);
    await assertOpenLink(page, 'empty');
    await pick(page, [['report.pdf', 10]]);
    await assertOpenLink(page, 'picked');
    await page.click(SUBMIT);
    await assertOpenLink(page, 'confirming');
    moodle.hang = 'upload';
    await page.click(YES);
    await until(() => moodle.posts('upload').length === 1, 'the upload');
    await assertOpenLink(page, 'uploading');
    await page.reload({ waitUntil: 'domcontentloaded' });
    moodle.hang = '';
    await select(page, moodle);
    await pick(page, [['report.pdf', 10]]);
    await submit(page);
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    await assertOpenLink(page, 'submitted');
  });

  for (const [label, cfg, state, note] of [
    ['closed', { editable: false }, NOTHING, /isn't accepting changes/],
    ['unsupported', { extraField: 'surprise' }, NOTHING, UNSUPPORTED],
    ['signed out', { expireAt: 'status' }, '', /signed out/]
  ]) {
    test(`C2 "Open on SPeCTRUM" when ${label}`, async (t) => {
      const { page } = await open(t, { moodle: cfg });
      await page.click(`#due-section .du-row[data-du-id="${A}"]`);
      await waitCard(page, (c) => c.state === state && note.test(c.notes), label);
      await assertOpenLink(page, label);
    });
  }

  test('C3 popup card: the main button opens the Due card, the arrow goes to SPeCTRUM', async (t) => {
    const { page, context, moodle } = await open(t, { query: '?sub=sub-assignments', size: { width: 800, height: 600 } });
    const entry = page.locator(`.spectrum-card[data-assign-id="${A}"]:visible`).first();
    const ext = entry.locator('a.btn-assign-ext');
    assert.equal(await ext.getAttribute('href'), A_PAGE);
    assert.equal(await ext.getAttribute('target'), '_blank');
    await entry.locator('button[data-open-due-item]').click();
    const tabs = await until(() => page.evaluate(() => (window.__tabs.length ? window.__tabs : null)), 'a new tab');
    assert.deepEqual(tabs, [`popup/popup.html?mode=full&view=due&item=${A}`]);

    const tab = await context.newPage();
    await tab.addInitScript((f) => { window.__SMOKE_FIXTURE = f; }, fixture());
    await tab.addInitScript({ path: path.join(SMOKE, 'chrome-stub.js') });
    await tab.clock.install({ time: new Date(NOW) });
    await tab.goto(`${POPUP}?mode=full&view=due&item=${A}`, { waitUntil: 'domcontentloaded' });
    await waitCard(tab, (c) => c.state === NOTHING && loaded(moodle), 'the card in the new tab');
    assert.equal(await tab.evaluate(() => duDueSelectedId), A);
  });

  for (const [density, rowSel, extSel] of [
    ['cards', '.spectrum-card', 'a.btn-assign-ext'],
    ['compact', '.cm-row', 'a.cm-ext']
  ]) {
    test(`C3 calendar ${density}: Submit opens the Due card, the arrow goes to SPeCTRUM`, async (t) => {
      const { page, moodle } = await open(t, { query: '?mode=full&view=calendar' });
      // Today's panel is open on load; clicking the selected day would close it.
      if (density === 'compact') await page.click('#cm-panel-density-toggle [data-cm-density="compact"]');
      const line = page.locator(`#cal-detail-sidebar ${rowSel}[data-assign-id="${A}"]`);
      const ext = line.locator(extSel);
      assert.equal(await ext.getAttribute('href'), A_PAGE);
      assert.equal(await ext.getAttribute('target'), '_blank');
      await line.locator('button[data-open-due-item]').click();
      await waitCard(page, (c) => c.state === NOTHING && loaded(moodle), 'the card');
      assert.deepEqual(await page.evaluate(() => [currentFullTabMode, duDueSelectedId]), ['due', A]);
    });
  }

  test('C3 board card: opens List + detail on the item; the arrow goes to SPeCTRUM', async (t) => {
    const data = fixture();
    data.dueLayout = 'board';
    const { page, moodle } = await open(t, { data });
    const main = `#due-board [data-open-due-item="${A}"]`;
    const ext = page.locator(`#due-board .du-card-open:has([data-open-due-item="${A}"]) a.du-card-ext`);
    assert.equal(await ext.getAttribute('href'), A_PAGE);
    assert.equal(await ext.getAttribute('target'), '_blank');
    assert.equal(await page.locator('button a').count(), 0);
    await page.click(main);
    await waitCard(page, (c) => c.state === NOTHING && loaded(moodle), 'the card');
    assert.deepEqual(await page.evaluate(() => [duDueSelectedId, duState.layout]), [A, 'split']);
    assert.equal(await page.evaluate(() => chrome.storage.local.get(['dueLayout']).then((s) => s.dueLayout)), 'board');
  });

  async function assertRefused(page, moodle) {
    await sleep(200);
    await pick(page, [['report.pdf', 10]]).catch(() => {});
    assert.equal((await card(page)).submit, 'grey');
    await page.click(SUBMIT, { force: true });
    assert.equal(await page.locator(YES).count(), 0);
    assert.equal(moodle.posts().length, 0);
  }

  for (const [label, cfg] of [
    ['an unknown field', { extraField: 'surprise' }],
    ['a foreign filemanager target', { target: 'id_other_filemanager' }]
  ]) {
    test(`C4 a form with ${label} is left to SPeCTRUM`, async (t) => {
      const { page, moodle } = await open(t, { moodle: cfg });
      await page.click(`#due-section .du-row[data-du-id="${A}"]`);
      await waitCard(page, (c) => UNSUPPORTED.test(c.notes), 'the unsupported message');
      await assertRefused(page, moodle);
    });
  }

  for (const [label, begin] of [['link', true], ['form', 'form']]) {
    test(`C4 a timed (begin ${label}) assignment says it has to be submitted on SPeCTRUM`, async (t) => {
      const { page, moodle } = await open(t, { moodle: { begin } });
      await page.click(`#due-section .du-row[data-du-id="${A}"]`);
      const c = await waitCard(page, (x) => x.state === NOTHING && x.notes !== '', 'a message');
      await assertRefused(page, moodle);
      assert.equal(moodle.steps().includes('form'), false);
      assert.match(c.notes, UNSUPPORTED);
    });
  }

  test('C5 save times out: one save POST, "not confirmed", never "Submitted"; a retry sends it once more', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'hang' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await page.clock.fastForward(21000);
    await waitCard(page, (c) => UNCONFIRMED.test(c.notes) && c.submit === 'grey', 'not confirmed');
    await sleep(300);
    assert.equal(moodle.posts('save').length, 1);
    await assertNotClaimed(page);
    await unlock(page);
    moodle.save = 'ok';
    await submit(page);
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    assert.equal(moodle.posts('save').length, 2);
    assert.equal(moodle.posts('upload').length, 2);
    assert.notEqual(moodle.posts('upload')[0].fields.itemid, moodle.posts('upload')[1].fields.itemid);
    assert.deepEqual(names(moodle), ['report.pdf']);
  });

  test('C5b a save that landed with its reply lost is verified and not sent again', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'applied-lost' } });
    await pick(page, [['report.pdf', 100], ['code.zip', 50]]);
    await submit(page);
    const c = await waitCard(page, (x) => x.state === DONE && x.rows.length >= 2, 'verified');
    assert.doesNotMatch(c.notes, UNCONFIRMED);
    assert.equal((await itemState(page)).statusText, 'Submitted for grading');
    assert.deepEqual(c.rows.sort(), ['code.zip', 'report.pdf']);
    assert.equal(c.submit, 'grey');
    await page.click(SUBMIT, { force: true });
    await sleep(300);
    assert.equal(await page.locator(YES).count(), 0);
    assert.equal(moodle.posts('upload').length, 2);
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C6 a save that succeeds with a file missing from the status page is not confirmed', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'drop-file' } });
    await pick(page, [['report.pdf', 100], ['code.zip', 50]]);
    await submit(page);
    const c = await waitCard(page, (x) => DIFFERS.test(x.notes) && x.submit === 'normal', 'to be checked');
    assert.equal(moodle.posts('save').length, 1);
    assert.equal(c.state, NEEDS_CHECK);
    assert.deepEqual(c.rows.sort(), ['code.zip', 'report.pdf']);
    assert.match(await row(page, 'code.zip').textContent(), /On SPeCTRUM/);
    assert.match(await row(page, 'report.pdf').textContent(), /New/);
    assert.equal((await itemState(page)).isSubmitted, false);
    assert.doesNotMatch((await itemState(page)).statusText, /submitted/i);
  });

  const retryButton = `${CARD} .du-submit-retry`;
  const settled = (moodle) => sleep(400).then(() => moodle);

  test('C5c a landed save is not sent twice when the check after it fails too', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'applied-offline' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await page.locator(retryButton).waitFor();
    moodle.offline = false;
    moodle.save = 'ok';
    await page.click(retryButton);
    const c = await waitCard(page, (x) => x.state === DONE, 'the reload');
    await settled(moodle);
    assert.deepEqual([c.rows, (await card(page)).submit], [['report.pdf'], 'grey']);
    assert.equal(moodle.posts('upload').length, 1);
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C5d a save that lands after the card was read again is not sent twice', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'hang' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await page.clock.fastForward(21000);
    await waitCard(page, (c) => UNCONFIRMED.test(c.notes) && c.submit === 'grey', 'not confirmed');
    await unlock(page);
    Object.assign(moodle, { save: 'ok', state: 'submitted', files: [{ filename: 'report.pdf', size: 100 }] });
    await submit(page);
    const c = await waitCard(page, (x) => x.state === DONE && x.submit === 'grey', 'the landed file');
    assert.deepEqual(c.rows, ['report.pdf']);
    assert.equal(moodle.posts('upload').length, 1);
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C5e an error page after a save that landed is verified, not "nothing was submitted"', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'applied-error' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    const c = await waitCard(page, (x) => x.state === DONE && x.submit === 'grey', 'the outcome');
    assert.doesNotMatch(c.notes, UNCONFIRMED);
    assert.doesNotMatch(c.notes, /Nothing was submitted/);
    assert.deepEqual([c.rows, c.submit], [['report.pdf'], 'grey']);
    assert.equal((await itemState(page)).statusText, 'Submitted for grading');
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C5f a same-size replacement that never arrived stays picked', async (t) => {
    const files = [{ filename: 'report.pdf', size: 100 }];
    const { page, moodle } = await ready(t, { moodle: { state: 'submitted', files, save: 'lost' } }, DONE);
    await remove(page, 'report.pdf');
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await waitCard(page, (x) => UNCONFIRMED.test(x.notes) && x.submit === 'grey', 'locked');
    await page.clock.fastForward(121000);
    await page.locator(RETRY).click({ timeout: 1000 }).catch(() => {});
    const c = await waitCard(page, (x) => DIFFERS.test(x.notes) && x.submit === 'normal', 'the pick kept');
    assert.deepEqual(c.rows, ['report.pdf', 'report.pdf']);
    assert.notEqual(c.state, DONE);
    moodle.save = 'ok';
    await submit(page);
    // Submit is grey while the run is still going, so wait for the run itself first.
    await until(() => moodle.posts('save').length === 2, 'the second save');
    await waitCard(page, (x) => x.state === DONE && x.submit === 'grey' && x.rows.length === 1, 'submitted');
    assert.equal(moodle.posts('upload').length, 2);
    assert.deepEqual(names(moodle), ['report.pdf']);
  });

  test('C13b a submission removed on SPeCTRUM is not written back as submitted', async (t) => {
    const { page, moodle } = await ready(t);
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    Object.assign(moodle, { state: 'new', files: [] });
    // Coming back to the card after a minute reads SPeCTRUM again.
    await page.clock.fastForward(61000);
    await page.evaluate(() => {
      document.getElementById('due-detail').textContent = ''; // rebuilt, as on coming back to it
      renderDueView();
    });
    await waitCard(page, (c) => c.state === NOTHING, 'the removal');
    await until(async () => !(await itemState(page)).isSubmitted, 'the item to follow');
    await page.evaluate(() => renderDueView());
    await sleep(300);
    assert.deepEqual(await itemState(page), { isSubmitted: false, statusText: '' });
  });

  test('C12b signing back in clears the signed-out message', async (t) => {
    const { page, moodle } = await ready(t);
    moodle.expireAt = 'upload';
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await waitCard(page, (c) => c.signIn, 'the sign-in button');
    Object.assign(moodle, { expireAt: '', signedOut: false });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const c = await waitCard(page, (x) => !x.signIn && x.submit === 'normal', 'signed in again');
    assert.equal(c.notes, '');
  });

  test('C7 ticker, sync, new description and language change keep picked files and typed text', async (t) => {
    const { page } = await ready(t, { moodle: { text: '' } });
    await pick(page, [['report.pdf', 100]]);
    await page.fill(TEXTBOX, 'my notes');
    const kept = async (what) => {
      await sleep(400);
      // A card older than a minute reads SPeCTRUM again when it is rebuilt; Submit is grey meanwhile.
      const c = await waitCard(page, (x) => x.submit === 'normal', `Submit after ${what}`);
      assert.deepEqual(c.rows, ['report.pdf'], what);
      assert.equal(await page.inputValue(TEXTBOX), 'my notes', what);
    };
    await page.focus(TEXTBOX);
    await page.clock.fastForward(61000);
    await kept('ticker');
    assert.equal(await page.evaluate((s) => document.activeElement === document.querySelector(s), TEXTBOX), true, 'focus');
    await page.evaluate(() => { assignmentsData = JSON.parse(JSON.stringify(assignmentsData)); renderDueView(); });
    await kept('sync');
    await page.focus(TEXTBOX);
    await page.evaluate((id) => {
      const a = assignmentsData.find((x) => x.id === id);
      a.contentHtml = '<p>A new description arrived.</p>';
      delete document.getElementById('due-detail').dataset.duHasBody;
      renderDueView();
    }, A);
    await until(() => page.evaluate(() => document.querySelector('#due-section .du-body-text').textContent.includes('new description')), 'the description');
    await kept('new description');
    assert.equal(await page.evaluate((s) => document.activeElement === document.querySelector(s), TEXTBOX), true, 'focus after rebuild');
    await page.evaluate(() => { currentLang = 'bm'; applyLanguageUiRefresh(); });
    await until(async () => (await card(page)).label !== 'Submit', 'bm');
    await kept('language');
  });

  test('C8 replacing a submitted file: delete before upload, other file kept, name unchanged', async (t) => {
    const files = [{ filename: 'report.pdf', size: 100 }, { filename: 'code.zip', size: 50 }];
    const { page, moodle } = await ready(t, { moodle: { state: 'submitted', files } }, DONE);
    assert.equal((await card(page)).submit, 'grey');
    await remove(page, 'report.pdf');
    await pick(page, [['report.pdf', 222]]);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await waitCard(page, (c) => c.state === DONE && c.submit === 'grey' && c.rows.length === 2, 'submitted');
    assert.deepEqual(moodle.posts().map((r) => r.step), ['remove', 'upload', 'save']);
    const removed = moodle.posts('remove')[0].fields;
    assert.deepEqual([removed.filename, removed.filepath, removed.itemid],
      ['report.pdf', '/', formBefore(moodle, moodle.posts('remove')[0])]);
    assert.equal(moodle.posts('upload')[0].fields.itemid, removed.itemid);
    assert.equal(moodle.posts('save')[0].fields.files_filemanager, removed.itemid);
    assert.equal(moodle.posts('upload')[0].fields.title, 'report.pdf');
    assert.deepEqual(moodle.files.map((f) => `${f.filename}:${f.size}`).sort(), ['code.zip:50', 'report.pdf:222']);
  });

  test('C9 drafts with a statement: stops there, confirms only after the tick', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { drafts: true, statement: true } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    const finish = page.locator(`${CARD} .du-submit-ask:visible`);
    await finish.locator('input[type=checkbox]').waitFor();
    await sleep(300);
    assert.match(await finish.textContent(), /This submission is my own work\./);
    assert.equal(await finish.locator('button').isDisabled(), true);
    await finish.locator('button').click({ force: true });
    await sleep(200);
    assert.equal(moodle.posts('confirm').length, 0);
    await assertNotClaimed(page);
    await finish.locator('input[type=checkbox]').check();
    await finish.locator('button').click();
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    assert.equal(moodle.posts('confirm').length, 1);
    assert.deepEqual(moodle.posts('confirm')[0].pairs, [
      ['id', '4002'], ['action', 'confirmsubmit'], ['sesskey', 'key1'],
      ['_qf__mod_assign_confirm_submission_form', '1'], ['submitbutton', 'Continue'], ['submissionstatement', '1']
    ]);
    assert.equal(moodle.posts('save').length, 1);
    assert.equal('submissionstatement' in moodle.posts('save')[0].fields, false);
  });

  test('C10 formatted existing text is posted back unchanged when only files change', async (t) => {
    const text = '<p><strong>Notes</strong> &amp; more</p>\n<p>set onclick=run() and onload="x" in &lt;script&gt;</p>';
    const { page, moodle } = await ready(t, { moodle: { text } });
    assert.match((await card(page)).notes, /formatting, so it stays/);
    assert.equal(await page.locator(TEXTBOX).isVisible(), false);
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    const fields = moodle.posts('save')[0].fields;
    // A form posts textarea line breaks as CRLF.
    assert.equal(fields['onlinetext_editor[text]'].replace(/\r\n/g, '\n'), text);
    assert.equal(fields['onlinetext_editor[format]'], '1');
    assert.equal(fields['onlinetext_editor[itemid]'], '555');
  });

  test('C11 too big, wrong type and too many are refused by name; a duplicate name is renamed', async (t) => {
    const moodleCfg = { files: [{ filename: 'report.pdf', size: 10 }], maxfiles: '2', maxbytes: '1000', types: ['.pdf', '.zip'] };
    const { page, moodle } = await ready(t, { moodle: moodleCfg });
    await pick(page, [['huge.pdf', 2000], ['tool.exe', 10], ['report.pdf', 20], ['extra.zip', 30]]);
    const c = await card(page);
    assert.deepEqual(c.rows, ['report.pdf', 'report (2).pdf']);
    assert.match(c.notes, /huge\.pdf: larger than 1000 B\./);
    assert.match(c.notes, /tool\.exe: this file type is not accepted \(\.pdf, \.zip\)\./);
    assert.match(c.notes, /extra\.zip: only 2 files are allowed\./);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    assert.deepEqual(moodle.posts('upload').map((r) => r.fields.title), ['report (2).pdf']);
    assert.deepEqual(names(moodle), ['report (2).pdf', 'report.pdf']);
  });

  test('C11b files can be dropped on the card', async (t) => {
    const { page, moodle } = await ready(t);
    const transfer = await page.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File(['dropped'], 'dropped.pdf'));
      return d;
    });
    await page.dispatchEvent(`${CARD} .du-submit-drop`, 'dragover', { dataTransfer: transfer });
    await page.dispatchEvent(`${CARD} .du-submit-drop`, 'drop', { dataTransfer: transfer });
    const c = await waitCard(page, (x) => x.rows.length === 1, 'the dropped file');
    assert.deepEqual([c.rows, c.submit], [['dropped.pdf'], 'normal']);
    await submit(page);
    await waitCard(page, (x) => x.state === DONE, 'submitted');
    assert.equal(moodle.posts('upload')[0].fields.title, 'dropped.pdf');
    assert.equal(moodle.posts('upload')[0].file.size, 7);
  });

  test('C11c a dropped folder is refused with a message; a file beside it is taken', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'du-drop-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, 'folder'));
    fs.writeFileSync(path.join(dir, 'folder', 'inside.pdf'), 'x');
    fs.writeFileSync(path.join(dir, 'beside.pdf'), 'x');
    const { page, context, moodle } = await ready(t);
    const zone = page.locator(`${CARD} .du-submit-drop`);
    await zone.scrollIntoViewIfNeeded();
    const box = await zone.boundingBox();
    const cdp = await context.newCDPSession(page);
    const data = { items: [], files: [path.join(dir, 'folder'), path.join(dir, 'beside.pdf')], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop']) {
      await cdp.send('Input.dispatchDragEvent', { type, x: box.x + box.width / 2, y: box.y + box.height / 2, data });
    }
    const c = await waitCard(page, (x) => /Folders can't be added/.test(x.notes), 'the folder message');
    assert.deepEqual(c.rows, ['beside.pdf']);
    assert.equal(moodle.posts().length, 0);
  });

  const submitted = { state: 'submitted', files: [{ filename: 'old.pdf', size: 10 }] };
  for (const [step, cfg, how] of [
    ['reading the status', {}, 'load'],
    ['reading the form', {}, 'load'],
    ['reading the form again on Submit', {}, 'form'],
    ['removing a file', submitted, 'remove'],
    ['uploading', {}, 'upload'],
    ['saving', {}, 'save'],
    ['reading the confirm page', { drafts: true }, 'confirmPage'],
    ['confirming', { drafts: true }, 'confirm']
  ]) {
    test(`C12 session expired when ${step}: sign-in button, nothing claimed`, async (t) => {
      let ctx;
      if (how === 'load') {
        ctx = await open(t, { moodle: { expireAt: step === 'reading the status' ? 'status' : 'form' } });
        await ctx.page.click(`#due-section .du-row[data-du-id="${A}"]`);
      } else {
        ctx = await ready(t, { moodle: cfg }, cfg.state === 'submitted' ? DONE : NOTHING);
        ctx.moodle.expireAt = how;
        if (how === 'remove') await remove(ctx.page, 'old.pdf');
        await pick(ctx.page, [['report.pdf', 100]]);
        await submit(ctx.page);
      }
      const { page, moodle } = ctx;
      const c = await waitCard(page, (x) => x.signIn, 'the sign-in button');
      assert.equal(moodle.signedOut, true);
      assert.equal(c.submit, 'grey');
      if (cfg.state !== 'submitted') await assertNotClaimed(page);
      else assert.doesNotMatch((await itemState(page)).statusText, /submitted/i);
      // Nothing is sent after the step that found the session gone.
      const sent = moodle.posts().map((r) => r.step);
      const expected = {
        load: [], form: [], remove: ['remove'], upload: ['upload'], save: ['upload', 'save'],
        confirmPage: ['upload', 'save'], confirm: ['upload', 'save', 'confirm']
      }[how];
      assert.deepEqual(sent, expected);
    });
  }

  test('C13 confirmation stays with Done collapsed, and a stale sync does not undo it for 10 minutes', async (t) => {
    // Past its deadline, so submitting moves it into Done.
    const data = fixture();
    const overdue = data.cachedAssignments.find((x) => x.id === A);
    overdue.dueDate = '2026-10-10T23:59:00+08:00';
    overdue.dueDateStr = 'Saturday, 10 October 2026, 11:59 PM';
    const { page } = await ready(t, { data });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    await until(() => page.evaluate(() => Boolean(document.querySelector('.du-sec[data-sec="due:done"].closed'))), 'Done');
    assert.equal(await page.evaluate(() => duDueSelectedId), A);
    assert.equal((await card(page)).state, DONE);
    const stale = () => page.evaluate((id) => {
      const a = assignmentsData.find((x) => x.id === id);
      a.isSubmitted = false;
      a.statusText = '';
      renderDueView();
    }, A);
    await stale();
    await until(async () => (await itemState(page)).isSubmitted, 'the status to come back');
    assert.equal((await itemState(page)).statusText, 'Submitted for grading');
    assert.equal((await card(page)).state, DONE);
    await page.clock.fastForward(11 * 60000);
    await stale();
    await sleep(300);
    assert.equal((await itemState(page)).isSubmitted, false);
  });

  test('C16 a draft says draft, and the list row does not say submitted', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { drafts: true, statement: true } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await waitCard(page, (c) => c.state === 'Draft, not submitted', 'draft');
    await page.evaluate(() => renderDueView());
    await sleep(300);
    await assertNotClaimed(page);
    const line = await page.locator(`#due-section .du-row[data-du-id="${A}"] .du-sub`).textContent();
    assert.match(line, /Not submitted/);
    assert.equal(moodle.posts('confirm').length, 0);
  });

  test('C17 cancelling the unsaved Preferences prompt forgets the item to open', async (t) => {
    const { page } = await open(t, { query: '?mode=full&view=preferences' });
    await until(() => page.evaluate(() => currentFullTabMode === 'preferences' && assignmentsData.length > 0), 'preferences');
    await page.evaluate(() => { prefSetUnsaved(true); openDueItem('assign_2003_4003'); });
    await page.click('#btn-close-unsaved-pref-modal');
    assert.deepEqual(await page.evaluate(() => [currentFullTabMode, duPendingItemId]), ['preferences', '']);
    await page.evaluate(() => { prefSetUnsaved(false); setFullTabMode('due'); });
    await until(() => page.evaluate(() => Boolean(document.querySelector('#due-section .du-row.sel'))), 'a selection');
    assert.notEqual(await page.evaluate(() => duDueSelectedId), 'assign_2003_4003');
  });

  test('gap: with every course filtered out, the item to open is dropped with a message', async (t) => {
    const { page } = await ready(t);
    await page.evaluate((id) => {
      for (const c of duCourseList()) duState.hiddenCourses.add(c.code);
      openDueItem(id);
    }, A);
    await until(() => page.evaluate(() => {
      const toast = document.querySelector('.du-toast.show');
      return toast && toast.textContent.includes("isn't in your Due list");
    }), 'the message');
    assert.equal(await page.evaluate(() => duPendingItemId), '');
  });

  const grey = async (page, what, state) => {
    const c = await waitCard(page, (x) => state === undefined || x.state === state, what);
    assert.deepEqual([c.submit, c.label], ['grey', 'Submit'], what);
  };

  test('C18 grey while loading and empty, normal only while a file is attached', async (t) => {
    const { page, moodle } = await open(t, { moodle: { hang: 'status', text: '' } });
    await page.click(`#due-section .du-row[data-du-id="${A}"]`);
    await grey(page, 'loading', CHECKING);
    await until(() => moodle.steps().includes('status'), 'the status request');
    moodle.hang = '';
    await page.reload({ waitUntil: 'domcontentloaded' });
    await select(page, moodle);
    await grey(page, 'empty');
    await page.fill(TEXTBOX, 'only text');
    await grey(page, 'text only, with a file area');
    await pick(page, [['report.pdf', 10]]);
    assert.equal((await card(page)).submit, 'normal', 'file picked');
    await remove(page, 'report.pdf');
    await grey(page, 'file removed again');
    await pick(page, [['report.pdf', 10]]);
    await page.click(SUBMIT);
    await grey(page, 'confirming');
    moodle.hang = 'upload';
    await page.click(YES);
    await until(() => moodle.posts('upload').length === 1, 'the upload');
    await grey(page, 'uploading');
  });

  test('C18 grey after success', async (t) => {
    const { page } = await ready(t);
    await pick(page, [['report.pdf', 10]]);
    await submit(page);
    await waitCard(page, (c) => c.state === DONE && c.rows.length === 1, 'submitted');
    await sleep(300);
    await grey(page, 'submitted', DONE);
  });

  for (const [label, cfg, note] of [
    ['closed', { editable: false }, /isn't accepting changes/],
    ['unsupported', { extraField: 'surprise' }, UNSUPPORTED],
    ['signed out', { expireAt: 'status' }, /signed out/]
  ]) {
    test(`C18 grey when ${label}`, async (t) => {
      const { page } = await open(t, { moodle: cfg });
      await page.click(`#due-section .du-row[data-du-id="${A}"]`);
      await waitCard(page, (c) => note.test(c.notes), label);
      await grey(page, label);
    });
  }

  test('C18 a text-only assignment turns normal on typed text', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { fileArea: false, text: '' } });
    await grey(page, 'empty text-only');
    await page.fill(TEXTBOX, '   ');
    await grey(page, 'blank text');
    await page.fill(TEXTBOX, 'My answer <b>');
    assert.equal((await card(page)).submit, 'normal');
    await submit(page);
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    assert.equal(moodle.posts('save')[0].fields['onlinetext_editor[text]'], '<p>My answer &lt;b&gt;</p>');
    assert.equal(moodle.posts('upload').length, 0);
  });

  // ---- What may be claimed after a write (C19-C28) ----

  // Two minutes on, a read ends the lock: by the card itself, or by "Check again".
  async function unlock(page) {
    await page.clock.fastForward(121000);
    await page.locator(RETRY).click({ timeout: 1000 }).catch(() => {});
    await waitCard(page, (c) => NOT_THERE.test(c.notes) && c.submit === 'normal', 'unlocked');
    await sleep(600); // a read the ticker scheduled may still be on its way
  }

  const OUTCOME = /hasn't confirmed|may not be what you sent|draft is saved|Draft saved|Nothing was submitted/;
  const RETRY = `${CARD} .du-submit-retry`;
  const FINISH = `${CARD} .du-submit-ask:visible`;
  const DRAFT = 'Draft, not submitted';
  const UNSURE = 'Not confirmed';
  const MARKED = { isSubmitted: true, statusText: 'Submitted for grading' };

  // The card once the run that sent `step` has said something.
  async function outcome(page, moodle, step) {
    await until(() => moodle.posts(step).length === 1, `the ${step}`);
    await waitCard(page, (c) => OUTCOME.test(c.notes) || c.state === DONE, 'an outcome');
    await sleep(400);
    return card(page);
  }

  const submitButton = (c, expected, what) => assert.deepEqual([c.submit, c.label], [expected, 'Submit'], what);

  // Read again once the failing page works: the same attempt is judged, with nothing sent.
  async function retried(page, moodle) {
    assert.equal(await page.locator(RETRY).isVisible(), true, 'Try again');
    const before = await card(page);
    assert.doesNotMatch(before.notes, /HTTP \d/);
    assert.match(before.notes, /SPeCTRUM returned an error\./);
    assert.equal(await page.locator(`${CARD} .du-submit-notes a`).count(), 1, 'one link to SPeCTRUM');
    moodle.failStatus = '';
    await page.click(RETRY);
    await waitCard(page, (c) => c.state === DONE, 'the reload');
    await sleep(300);
    submitButton(await card(page), 'grey', 'after Try again');
    assert.deepEqual(await itemState(page), MARKED);
  }

  for (const [key, label, cfg] of [
    ['a', 'lost, nothing applied', { save: 'lost' }],
    ['b', 'lost, applied', { save: 'applied-lost' }],
    ['c', 'an error page, nothing applied', { save: 'error' }],
    ['d', 'fine but the status page fails', { failStatus: 'after-save' }],
    ['e', 'answered, status still "new"', { save: 'ignored' }],
    ['f', 'the form coming back', { save: 'refused' }],
    ['g', 'lost, applied, and the status page fails', { save: 'applied-lost', failStatus: 'after-save' }]
  ]) {
    test(`C19 ${key} save ${label}`, async (t) => {
      const { page, moodle } = await ready(t, { moodle: cfg });
      await pick(page, [['report.pdf', 100]]);
      await submit(page);
      const c = await outcome(page, moodle, 'save');
      if (key === 'b') {
        assert.equal(c.state, DONE);
        assert.doesNotMatch(c.notes, UNCONFIRMED);
        submitButton(c, 'grey', key);
        assert.deepEqual(await itemState(page), MARKED);
      } else if (key === 'd' || key === 'g') {
        assert.equal(c.state, UNSURE);
        assert.match(c.notes, UNCONFIRMED);
        submitButton(c, 'grey', key);
        await assertNotClaimed(page);
        await retried(page, moodle);
      } else if (key === 'f') {
        assert.equal(c.state, NOTHING);
        assert.match(c.notes, /Nothing was submitted\. Submissions are locked by the lecturer/);
        assert.doesNotMatch(c.notes, UNCONFIRMED);
        assert.deepEqual(c.rows, ['report.pdf']);
        submitButton(c, 'normal', key);
        await assertNotClaimed(page);
      } else {
        assert.equal(c.state, UNSURE);
        assert.match(c.notes, UNCONFIRMED);
        assert.deepEqual(c.rows, ['report.pdf']);
        submitButton(c, 'grey', key);
        await assertNotClaimed(page);
      }
      assert.equal(moodle.posts('save').length, 1);
    });
  }

  for (const [key, label, cfg] of [
    ['a', 'lost, nothing applied', { confirm: 'lost' }],
    ['b', 'lost, applied', { confirm: 'applied-lost' }],
    ['c', 'an error page, nothing applied', { confirm: 'error' }],
    ['d', 'fine but the status page fails', { failStatus: 'after-confirm' }],
    ['e', 'answered, status still "draft"', { confirm: 'ignored' }],
    ['f', 'the form coming back', { confirm: 'refused' }],
    ['g', 'lost, applied, and the status page fails', { confirm: 'applied-lost', failStatus: 'after-confirm' }]
  ]) {
    test(`C20 ${key} confirm ${label}`, async (t) => {
      const { page, moodle } = await ready(t, { moodle: { drafts: true, ...cfg } });
      await pick(page, [['report.pdf', 100]]);
      await submit(page);
      const c = await outcome(page, moodle, 'confirm');
      submitButton(c, 'grey', key);
      if (key === 'b') {
        assert.equal(c.state, DONE);
        assert.doesNotMatch(c.notes, UNCONFIRMED);
        assert.deepEqual(await itemState(page), MARKED);
      } else if (key === 'd' || key === 'g') {
        const shown = await page.locator(CARD).innerText();
        if (process.env.DU_SHOT_DIR && key === 'd') {
          await page.locator(CARD).screenshot({ path: path.join(process.env.DU_SHOT_DIR, 'c20d.png') });
        }
        assert.equal(c.state, UNSURE);
        assert.doesNotMatch(shown, /draft/i);
        assert.match(c.notes, UNCONFIRMED);
        await assertNotClaimed(page);
        await retried(page, moodle);
      } else if (key === 'f') {
        assert.equal(c.state, DRAFT);
        assert.match(c.notes, /Your draft is saved but not submitted\. Submissions are locked by the lecturer/);
        assert.doesNotMatch(c.notes, UNCONFIRMED);
        await assertNotClaimed(page);
      } else {
        assert.equal(c.state, UNSURE);
        assert.match(c.notes, UNCONFIRMED);
        assert.doesNotMatch(c.notes, /draft is saved|Draft saved/);
        await assertNotClaimed(page);
      }
      assert.deepEqual([moodle.posts('save').length, moodle.posts('confirm').length], [1, 1]);
    });
  }

  for (const applied of [false, true]) {
    test(`C21 new text on a submitted text-only assignment, save lost, ${applied ? 'applied' : 'nothing applied'}`, async (t) => {
      const moodleCfg = { state: 'submitted', fileArea: false, text: '<p>old</p>', save: applied ? 'applied-lost' : 'lost' };
      const { page, moodle } = await ready(t, { moodle: moodleCfg }, DONE);
      await page.fill(TEXTBOX, 'new answer');
      await submit(page);
      await until(() => moodle.posts('save').length === 1, 'the save');
      await waitCard(page, (c) => (applied ? c.state === DONE : UNCONFIRMED.test(c.notes) && c.submit === 'grey'), 'the outcome');
      await sleep(400);
      const c = await card(page);
      if (applied) {
        assert.equal(c.state, DONE);
        assert.doesNotMatch(c.notes, UNCONFIRMED);
        submitButton(c, 'grey', 'applied');
      } else {
        assert.equal(c.state, UNSURE);
        assert.equal(await page.inputValue(TEXTBOX), 'new answer');
        assert.equal(await page.locator(TEXTBOX).getAttribute('readonly'), '', 'read-only');
        submitButton(c, 'grey', 'nothing applied');
      }
      assert.equal(moodle.posts('save').length, 1);
    });
  }

  test('C21 the "submitted" read before a save is not proof of it when the status page then fails', async (t) => {
    const moodleCfg = { state: 'submitted', fileArea: false, text: '<p>old</p>', failStatus: 'after-save' };
    const { page, moodle } = await ready(t, { moodle: moodleCfg }, DONE);
    await page.fill(TEXTBOX, 'new answer');
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await page.locator(RETRY).waitFor();
    await sleep(300);
    const c = await card(page);
    assert.equal(c.state, UNSURE);
    assert.match(c.notes, UNCONFIRMED);
    submitButton(c, 'grey', 'status page failing');
    await retried(page, moodle);
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C22 an upload failing on a retry does not say nothing was submitted', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'lost' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await outcome(page, moodle, 'save');
    await unlock(page);
    Object.assign(moodle, { save: 'ok', upload: 'error' });
    await submit(page);
    const c = await waitCard(page, (x) => /turned down/.test(x.notes) && x.submit === 'normal', 'the reason');
    assert.doesNotMatch(c.notes, /Nothing was submitted/);
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C23 a confirm that landed late is read, not sent again', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { drafts: true, confirm: 'lost' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await outcome(page, moodle, 'confirm');
    Object.assign(moodle, { confirm: 'ok' });
    assert.equal(moodle.land(), true);
    await page.click(RETRY);
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    assert.deepEqual(await itemState(page), MARKED);
    assert.equal(moodle.posts('confirm').length, 1);
  });

  test('C23 a lost confirm with a statement asks for the tick again, then sends once more', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { drafts: true, statement: true, confirm: 'lost' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    const finish = page.locator(FINISH);
    await finish.locator('input[type=checkbox]').check();
    await finish.locator('button').click();
    await outcome(page, moodle, 'confirm');
    moodle.confirm = 'ok';
    assert.equal((await card(page)).state, UNSURE);
    assert.equal(await finish.count(), 0, 'locked: no finish box');
    await page.clock.fastForward(121000);
    await page.locator(RETRY).click({ timeout: 1000 }).catch(() => {});
    await waitCard(page, (c) => NOT_THERE.test(c.notes), 'unlocked');
    await finish.locator('button').click();
    await finish.locator('input[type=checkbox]').waitFor();
    await sleep(300);
    assert.equal(moodle.posts('confirm').length, 1);
    await finish.locator('input[type=checkbox]').check();
    await finish.locator('button').click();
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    assert.equal(moodle.posts('confirm').length, 2);
  });

  test('C24 a removed submission is taken back even when the form cannot be read', async (t) => {
    const { page, moodle } = await ready(t);
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await waitCard(page, (c) => c.state === DONE, 'submitted');
    Object.assign(moodle, { state: 'new', files: [], failForm: 'now' });
    await page.clock.fastForward(61000);
    await page.evaluate(() => {
      document.getElementById('due-detail').textContent = '';
      renderDueView();
    });
    await page.locator(RETRY).waitFor();
    await sleep(300);
    assert.deepEqual(await itemState(page), { isSubmitted: false, statusText: '' });
  });

  for (const [groupLabel, warns] of [['Group', true], ['Kumpulan', true], ['Attempt number', false]]) {
    test(`C25 whole-group warning for the row "${groupLabel}": ${warns}`, async (t) => {
      const { page } = await ready(t, { moodle: { group: true, groupLabel } });
      await pick(page, [['report.pdf', 100]]);
      await page.click(SUBMIT);
      const ask = await page.locator(`${CARD} .du-submit-ask:visible p`).textContent();
      assert.equal(/whole group/.test(ask), warns, ask);
    });
  }

  test('C26 a lost save that lands late is shown before anything else is sent', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { save: 'lost' } });
    await pick(page, [['one.pdf', 100]]);
    await submit(page);
    await outcome(page, moodle, 'save');
    await unlock(page);
    moodle.save = 'ok';
    assert.equal(moodle.land(), true);
    await pick(page, [['two.pdf', 50]]);
    await submit(page);
    const c = await waitCard(page, (x) => x.state === DONE && x.submit === 'normal', 'the landed file');
    assert.deepEqual(c.rows, ['one.pdf', 'two.pdf']);
    assert.match(await row(page, 'one.pdf').textContent(), /On SPeCTRUM/);
    assert.deepEqual([moodle.posts('upload').length, moodle.posts('save').length], [1, 1]);
  });

  test('C27 drafts on, save lost but applied: a saved draft, not confirmed by itself', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { drafts: true, save: 'applied-lost' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    const c = await outcome(page, moodle, 'save');
    assert.equal(c.state, DRAFT);
    assert.match(c.notes, /Draft saved\. It is not submitted yet\./);
    assert.equal(await page.locator(FINISH).locator('button').textContent(), 'Submit for grading');
    assert.equal(moodle.posts('confirm').length, 0);
    await assertNotClaimed(page);
  });

  const CHANGED = /This changed on SPeCTRUM since you opened it/;
  const handedIn = (extra) => ({ state: 'submitted', files: [{ filename: 'report.pdf', size: 100 }], ...extra });

  test('C28 the form coming back after the files were written is not "Nothing was submitted"', async (t) => {
    const cfg = handedIn({ text: '<p>old</p>', save: 'refused-partial' });
    const { page, moodle } = await ready(t, { moodle: cfg }, DONE);
    await remove(page, 'report.pdf');
    await pick(page, [['final.pdf', 50]]);
    await page.fill(TEXTBOX, 'far too long');
    await submit(page);
    const c = await outcome(page, moodle, 'save');
    assert.deepEqual(names(moodle), ['final.pdf']);
    assert.doesNotMatch(c.notes, /Nothing was submitted/);
    assert.equal(c.state, NEEDS_CHECK);
    assert.match(c.notes, DIFFERS);
    assert.match(c.notes, /Submissions are locked by the lecturer/);
    assert.equal(await page.inputValue(TEXTBOX), 'far too long');
  });

  test('C28 a refused same-size replacement cannot be proven untouched', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn({ save: 'refused' }) }, DONE);
    await remove(page, 'report.pdf');
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    const c = await outcome(page, moodle, 'save');
    assert.doesNotMatch(c.notes, /Nothing was submitted/);
    assert.equal(c.state, NEEDS_CHECK);
    assert.match(c.notes, DIFFERS);
  });

  test('C29 an answered save that kept the old file is not confirmed', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn({ save: 'ignored' }) }, DONE);
    await remove(page, 'report.pdf');
    await pick(page, [['report.pdf', 222]]);
    await submit(page);
    const c = await outcome(page, moodle, 'save');
    assert.equal(c.state, UNSURE);
    assert.match(c.notes, UNCONFIRMED);
  });

  test('C29 an answered save that kept the old text is not confirmed, and the typed text stays', async (t) => {
    const cfg = { state: 'submitted', fileArea: false, text: '<p>old</p>', save: 'ignored' };
    const { page, moodle } = await ready(t, { moodle: cfg }, DONE);
    await page.fill(TEXTBOX, 'new answer');
    await submit(page);
    const c = await outcome(page, moodle, 'save');
    assert.equal(c.state, UNSURE);
    assert.equal(await page.inputValue(TEXTBOX), 'new answer');
  });

  test('C29 an answered same-size replacement is still submitted', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn() }, DONE);
    await remove(page, 'report.pdf');
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    const c = await outcome(page, moodle, 'save');
    assert.equal(c.state, DONE);
    assert.doesNotMatch(c.notes, UNCONFIRMED);
  });

  test('C30 text changed on SPeCTRUM since the card was read is not overwritten on the first press', async (t) => {
    const cfg = { state: 'submitted', fileArea: false, text: '<p>old</p>' };
    const { page, moodle } = await ready(t, { moodle: cfg }, DONE);
    await page.fill(TEXTBOX, 'my edit');
    moodle.text = '<p>old</p><p>a teammate added this</p>';
    await submit(page);
    const c = await waitCard(page, (x) => CHANGED.test(x.notes), 'the change');
    assert.equal(moodle.posts().length, 0);
    assert.equal(await page.inputValue(TEXTBOX), 'my edit');
    assert.equal(await page.locator(`${CARD} .du-submit-notes a`).count(), 1);
    assert.equal(c.submit, 'normal');
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await waitCard(page, (x) => x.state === DONE && !x.rows.length && x.submit === 'grey' && x.notes === '', 'submitted');
  });

  test('C30 a file replaced on SPeCTRUM since it was marked Remove is not deleted', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn() }, DONE);
    await remove(page, 'report.pdf');
    await pick(page, [['final.pdf', 50]]);
    moodle.files = [{ filename: 'report.pdf', size: 300 }];
    await submit(page);
    const c = await waitCard(page, (x) => CHANGED.test(x.notes), 'the change');
    assert.equal(moodle.posts().length, 0);
    assert.deepEqual(c.rows, ['report.pdf', 'final.pdf']);
    assert.match(await row(page, 'report.pdf').textContent(), /On SPeCTRUM/);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await until(() => names(moodle).join() === 'final.pdf,report.pdf', 'both files on SPeCTRUM');
    assert.equal(moodle.posts('remove').length, 0);
  });

  test('C30 text that already matches what was typed is not a conflict', async (t) => {
    const cfg = { state: 'submitted', fileArea: false, text: '<p>old</p>' };
    const { page, moodle } = await ready(t, { moodle: cfg }, DONE);
    await page.fill(TEXTBOX, 'my edit');
    moodle.text = '<p>my edit</p>';
    await submit(page);
    await waitCard(page, (x) => x.state === DONE && x.submit === 'grey' && x.notes === '', 'submitted');
    await sleep(300);
    assert.equal(moodle.posts().length, 0);
  });

  test('C31 a draft that changed on SPeCTRUM is shown before it can be submitted', async (t) => {
    const cfg = { state: 'draft', drafts: true, files: [{ filename: 'a.pdf', size: 10 }] };
    const { page, moodle } = await ready(t, { moodle: cfg }, DRAFT);
    moodle.files = [{ filename: 'b.pdf', size: 20 }];
    await page.locator(FINISH).locator('button').click();
    const c = await waitCard(page, (x) => CHANGED.test(x.notes), 'the change');
    assert.deepEqual(c.rows, ['b.pdf']);
    assert.equal(moodle.posts().length, 0);
    await page.locator(FINISH).locator('button').click();
    await waitCard(page, (x) => x.state === DONE, 'submitted');
    assert.equal(moodle.posts('confirm').length, 1);
  });

  test('C32 "Submit for grading" warns about the deadline and the whole group', async (t) => {
    const cfg = { state: 'draft', drafts: true, group: true, files: [{ filename: 'a.pdf', size: 10 }] };
    const data = fixture();
    for (const a of data.cachedAssignments) a.dueDate = a.dueDateStr = 'Monday, 5 October 2026, 11:59 PM';
    const { page } = await ready(t, { moodle: cfg, data }, DRAFT);
    const box = await page.locator(FINISH).textContent();
    assert.match(box, /whole group/);
    assert.match(box, /after the deadline/);
  });

  test('C33 an "already exists" upload reply reads as a translated message', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { upload: 'exists' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    const c = await waitCard(page, (x) => /Nothing was submitted/.test(x.notes), 'the reason');
    assert.match(c.notes, /SPeCTRUM returned an error\./);
    assert.equal(moodle.posts('save').length, 0);
  });

  // ---- Edits keep their baseline; an unresolved write locks the card (C34-C46) ----

  const NEEDS_CHECK = 'Check on SPeCTRUM';
  const WAITING = 'Waiting for your group';
  const NOT_THERE = /This didn't reach SPeCTRUM/;
  const DIFFERS = /may not be what you sent/;
  const ask = (page) => page.locator(`${CARD} .du-submit-ask:visible p`).first().textContent();
  const held = (moodle) => moodle.files.map((f) => `${f.filename}:${f.size}`).sort();
  const sent = (moodle) => [moodle.posts('upload').length, moodle.posts('save').length];

  // Screenshots for the person reviewing; only when DU_SHOT_DIR is set.
  async function shot(page, name) {
    if (process.env.DU_SHOT_DIR) await page.locator(CARD).screenshot({ path: path.join(process.env.DU_SHOT_DIR, `${name}.png`) });
  }

  // Another row, more than a minute, and back: the card reads SPeCTRUM again.
  async function comeBack(page, moodle) {
    await page.clock.fastForward(61000);
    await page.click(`#due-section .du-row[data-du-id]:not([data-du-id="${A}"])`);
    await sleep(600);
    const reads = () => moodle.log.filter((r) => r.step === 'status').length;
    const before = reads();
    await page.click(`#due-section .du-row[data-du-id="${A}"]`);
    await until(() => reads() > before, 'the card to be read again');
    await sleep(500);
  }

  // A save that was sent and got no reply, on a new assignment with one file.
  async function lostSave(t, cfg = {}) {
    const ctx = await ready(t, { moodle: { save: 'lost', ...cfg } });
    await pick(ctx.page, [['report.pdf', 100]]);
    await submit(ctx.page);
    await outcome(ctx.page, ctx.moodle, 'save');
    ctx.moodle.save = 'ok';
    return ctx;
  }

  test('C34 a teammate\'s text is shown, not overwritten, after coming back', async (t) => {
    const cfg = { state: 'submitted', fileArea: false, text: '<p>old</p>' };
    const { page, moodle } = await ready(t, { moodle: cfg }, DONE);
    await page.fill(TEXTBOX, 'my edit');
    moodle.edit({ text: '<p>teammate words</p>' });
    await comeBack(page, moodle);
    const c = await waitCard(page, (x) => CHANGED.test(x.notes), 'the change');
    assert.match(c.notes, /The text there now: teammate words/);
    assert.equal(await page.inputValue(TEXTBOX), 'my edit');
    assert.equal(moodle.posts().length, 0);
    await page.click(SUBMIT);
    assert.match(await ask(page), /This replaces the text that is on SPeCTRUM now\./);
  });

  test('C34 changed text with a file attached: told, nothing sent, the second press sends', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn({ text: '<p>old</p>' }) }, DONE);
    await page.fill(TEXTBOX, 'my edit');
    await pick(page, [['final.pdf', 50]]);
    moodle.edit({ text: '<p>teammate words</p>' });
    await comeBack(page, moodle);
    const c = await waitCard(page, (x) => CHANGED.test(x.notes) && x.submit === 'normal', 'the change');
    assert.deepEqual(c.rows, ['report.pdf', 'final.pdf']);
    assert.equal(moodle.posts().length, 0);
    await shot(page, 'changed-text');
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await waitCard(page, (x) => x.state === DONE && x.submit === 'grey', 'submitted');
    assert.deepEqual(sent(moodle), [1, 1]);
  });

  for (const failing of [false, true]) {
    test(`C35 a file replaced while marked Remove is kept${failing ? ', also after a failed read' : ''}`, async (t) => {
      const { page, moodle } = await ready(t, { moodle: handedIn() }, DONE);
      await remove(page, 'report.pdf');
      await pick(page, [['final.pdf', 50]]);
      moodle.edit({ files: [{ filename: 'report.pdf', size: 300 }] });
      if (failing) moodle.failStatus = 'now';
      await comeBack(page, moodle);
      if (failing) {
        await page.locator(RETRY).waitFor();
        moodle.failStatus = '';
        await page.click(RETRY);
      }
      const c = await waitCard(page, (x) => CHANGED.test(x.notes) && x.submit === 'normal', 'the change');
      assert.match(c.notes, /Files that changed there: report\.pdf\./);
      assert.deepEqual(c.rows, ['report.pdf', 'final.pdf']);
      assert.match(await row(page, 'report.pdf').textContent(), /On SPeCTRUM/);
      await submit(page);
      await until(() => moodle.posts('save').length === 1, 'the save');
      await waitCard(page, (x) => x.state === DONE && x.submit === 'grey', 'submitted');
      assert.equal(moodle.posts('remove').length, 0);
      assert.deepEqual(held(moodle), ['final.pdf:50', 'report.pdf:300']);
    });
  }

  test('C36 a lost save locks the card until a read settles it', async (t) => {
    const { page, moodle } = await lostSave(t);
    const c = await card(page);
    assert.equal(c.state, UNSURE);
    submitButton(c, 'grey', 'locked');
    assert.deepEqual(c.rows, ['report.pdf']);
    assert.equal(await page.locator(`${CARD} .du-submit-row button`).count(), 0, 'no Remove');
    assert.equal(await page.locator(`${CARD} .du-submit-drop`).isVisible(), false, 'no drop area');
    assert.equal(await page.locator(RETRY).textContent(), 'Check again');
    await pick(page, [['other.pdf', 5]]);
    const transfer = await page.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File(['dropped'], 'dropped.pdf'));
      return d;
    });
    await page.dispatchEvent(CARD, 'drop', { dataTransfer: transfer });
    assert.deepEqual((await card(page)).rows, ['report.pdf']);
    await shot(page, 'locked');
    assert.equal(moodle.land(), true);
    await page.click(RETRY);
    await waitCard(page, (x) => x.state === DONE, 'submitted');
    assert.deepEqual(await itemState(page), MARKED);
    assert.deepEqual(held(moodle), ['report.pdf:100']);
    assert.deepEqual(sent(moodle), [1, 1]);
  });

  test('C37 a swapped pick is not sent when the first save lands late', async (t) => {
    const { page, moodle } = await lostSave(t);
    await page.clock.fastForward(121000);
    await page.locator(RETRY).click({ timeout: 1000 }).catch(() => {});
    await waitCard(page, (c) => c.submit === 'normal', 'unlocked');
    await sleep(500);
    await remove(page, 'report.pdf');
    await pick(page, [['report.pdf', 222]]);
    assert.equal(moodle.land(), true);
    await submit(page);
    await sleep(1500);
    assert.deepEqual(sent(moodle), [1, 1]);
    assert.deepEqual(held(moodle), ['report.pdf:100']);
    const c = await waitCard(page, (x) => CHANGED.test(x.notes), 'the change');
    assert.deepEqual(c.rows, ['report.pdf', 'report (2).pdf']);
    assert.match(await page.locator(`${CARD} .du-submit-row`).nth(1).textContent(), /New/);
  });

  test('C38 a same-size replacement by a teammate is noticed on Submit', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn() }, DONE);
    await remove(page, 'report.pdf');
    await pick(page, [['final.pdf', 50]]);
    moodle.edit({ files: [{ filename: 'report.pdf', size: 100 }] });
    await submit(page);
    await waitCard(page, (x) => CHANGED.test(x.notes), 'the change');
    assert.equal(moodle.posts().length, 0);
  });

  test('C39 a teammate saving during the uploads gets the save refused', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn() }, DONE);
    await pick(page, [['final.pdf', 50]]);
    moodle.during = { step: 'upload', edit: { files: [{ filename: 'teammate.pdf', size: 70 }] } };
    await submit(page);
    const c = await waitCard(page, (x) => x.state === NEEDS_CHECK && /Someone else changed/.test(x.notes), 'refused');
    assert.match(c.notes, DIFFERS);
    assert.deepEqual(held(moodle), ['teammate.pdf:70']);
    assert.deepEqual(c.rows, ['teammate.pdf', 'final.pdf']);
    submitButton(c, 'normal', 'after the refusal');
    assert.equal(moodle.posts('save').length, 1);
    await shot(page, 'check-on-spectrum');
  });

  test('C40 locked at 30 s; unlocks by itself after 2 minutes; the late save is refused', async (t) => {
    const { page, moodle } = await lostSave(t);
    await page.clock.fastForward(30000);
    const reads = moodle.log.filter((r) => r.step === 'form').length;
    await page.click(RETRY);
    await until(() => moodle.log.filter((r) => r.step === 'form').length > reads, 'the check');
    await sleep(400);
    let c = await card(page);
    assert.equal(c.state, UNSURE);
    submitButton(c, 'grey', 'at 30 s');
    await page.clock.fastForward(95000);
    c = await waitCard(page, (x) => NOT_THERE.test(x.notes), 'the card to settle by itself');
    assert.deepEqual(c.rows, ['report.pdf']);
    submitButton(c, 'normal', 'after 2 minutes');
    await shot(page, 'did-not-reach');
    await submit(page);
    await waitCard(page, (x) => x.state === DONE && x.submit === 'grey', 'submitted');
    assert.equal(moodle.land(), false);
    assert.deepEqual(held(moodle), ['report.pdf:100']);
  });

  for (const lost of [false, true]) {
    test(`C41 SPeCTRUM stores another size, reply ${lost ? 'lost' : 'received'}`, async (t) => {
      const { page, moodle } = await ready(t, { moodle: { resize: 90, save: lost ? 'applied-lost' : 'ok' } });
      await pick(page, [['photo.jpg', 100]]);
      await submit(page);
      await until(() => moodle.posts('save').length === 1, 'the save');
      const c = await waitCard(page, (x) => x.state === (lost ? NEEDS_CHECK : DONE), 'the outcome');
      await sleep(400);
      if (lost) {
        assert.match(c.notes, DIFFERS);
        assert.deepEqual(c.rows, ['photo.jpg', 'photo (2).jpg']);
        await assertNotClaimed(page);
      } else {
        assert.deepEqual(c.rows, ['photo.jpg']);
        submitButton(await card(page), 'grey', 'submitted');
      }
      assert.equal(moodle.posts('save').length, 1);
    });
  }

  test('C42 the old state is gone before the save leaves', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn({ save: 'hang' }) }, DONE);
    await pick(page, [['b.pdf', 50]]);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    await sleep(400);
    assert.equal((await card(page)).state, CHECKING);
  });

  for (const [label, cfg] of [
    ['a refused form after the files were written', handedIn({ text: '<p>old</p>', save: 'refused-partial' })],
    ['a lost save and a failing status page', handedIn({ save: 'lost', failStatus: 'after-save' })]
  ]) {
    test(`C43 exactly one link to SPeCTRUM after ${label}`, async (t) => {
      const { page, moodle } = await ready(t, { moodle: cfg }, DONE);
      await pick(page, [['final.pdf', 50]]);
      if (cfg.text) await page.fill(TEXTBOX, 'far too long');
      await submit(page);
      await outcome(page, moodle, 'save');
      assert.equal(await page.locator(`${CARD} .du-submit-notes a`).count(), 1);
    });
  }

  for (const drafts of [true, false]) {
    test(`C44 every member must submit, drafts ${drafts ? 'on' : 'off'}: waiting for the group`, async (t) => {
      const { page, moodle } = await ready(t, { moodle: { drafts, mustAll: true } });
      await pick(page, [['report.pdf', 100]]);
      await submit(page);
      const check = async () => {
        const c = await waitCard(page, (x) => x.state === WAITING, 'waiting');
        await sleep(300);
        assert.match(c.notes, /waiting for the rest of your group/);
        assert.equal(await page.locator(FINISH).count(), 0, 'no Submit for grading');
        await assertNotClaimed(page);
        assert.equal(moodle.posts('confirm').length, drafts ? 1 : 0);
      };
      await check();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await select(page, moodle, A, WAITING);
      await check();
    });
  }

  test('C47 an edit form that stays unreadable after a good save does not lock the card', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { brokenForm: 'after-save' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await until(() => moodle.posts('save').length === 1, 'the save');
    const c = await waitCard(page, (x) => x.state === DONE, 'submitted');
    assert.deepEqual(await itemState(page), MARKED);
    assert.doesNotMatch(c.notes, UNSUPPORTED);
  });

  for (const save of ['lost', 'refused-partial']) {
    test(`C48 a teammate's text is shown before it can be replaced, save ${save}`, async (t) => {
      const { page, moodle } = await ready(t, { moodle: handedIn({ fileArea: false, files: [], text: '<p>old</p>', save }) }, DONE);
      await page.fill(TEXTBOX, 'my edit');
      moodle.during = { step: 'save', edit: { text: '<p>teammate words</p>' } };
      if (save === 'refused-partial') moodle.during.edit.files = [];
      await submit(page);
      await outcome(page, moodle, 'save'); // the 2 minutes count from when the POST has ended
      if (save === 'refused-partial') moodle.text = '<p>teammate words</p>';
      await page.clock.fastForward(121000);
      await page.locator(RETRY).click({ timeout: 1000 }).catch(() => {});
      const c = await waitCard(page, (x) => x.state === NEEDS_CHECK && x.submit === 'normal', 'the difference');
      assert.match(c.notes, /The text there now: teammate words/);
      await page.click(SUBMIT);
      assert.match(await page.locator(`${CARD} .du-submit-ask:visible`).textContent(), /replaces the text that is on SPeCTRUM/);
    });
  }

  test('C49 a retry that stops before the save still says to check SPeCTRUM', async (t) => {
    const { page, moodle } = await ready(t, { moodle: handedIn({ save: 'drop-file' }) }, DONE);
    await pick(page, [['a.pdf', 10], ['b.pdf', 20]]);
    await submit(page);
    await waitCard(page, (x) => x.state === NEEDS_CHECK, 'the difference');
    await pick(page, [['c.pdf', 30]]);
    moodle.upload = 'error';
    await submit(page);
    const c = await waitCard(page, (x) => /The upload was turned down/.test(x.notes), 'the stopped run');
    assert.equal(c.state, NEEDS_CHECK);
    assert.match(c.notes, DIFFERS);
    assert.doesNotMatch(c.notes, /Nothing was submitted/);
  });

  test("C50 SPeCTRUM's error text comes without the notice's buttons and links", async (t) => {
    const { page } = await ready(t);
    const texts = await page.evaluate(async () => {
      const real = window.fetch;
      const out = [];
      for (const body of [
        '<div class="alert alert-danger">Locked by the lecturer<button type="button" class="close"><span aria-hidden="true">x</span><span class="sr-only">Dismiss this notification</span></button></div>',
        '<div class="alert alert-danger"><p class="errormessage">Database  trouble</p><p class="errorcode">More information about this error</p></div>'
      ]) {
        window.fetch = async () => new Response(body, { status: 500 });
        await SubmissionClient.readStatus('4002').catch((e) => out.push(e.message));
      }
      window.fetch = real;
      return out;
    });
    assert.deepEqual(texts, ['Locked by the lecturer', 'Database trouble']);
  });

  test('C51 a status page that cannot be read does not end the lock', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { drafts: true, confirm: 'lost' } });
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    await outcome(page, moodle, 'confirm');
    assert.equal(moodle.land(), true);
    moodle.noTable = true;
    await page.clock.fastForward(121000);
    const reads = () => moodle.log.filter((r) => r.step === 'status').length;
    const before = reads();
    await page.locator(RETRY).click({ timeout: 1000 }).catch(() => {});
    await until(() => reads() > before, 'the check');
    await sleep(400);
    const c = await card(page);
    assert.equal(c.state, UNSURE);
    assert.doesNotMatch(c.notes, NOT_THERE);
    moodle.noTable = false;
    await page.click(RETRY);
    await waitCard(page, (x) => x.state === DONE, 'submitted');
    assert.equal(moodle.posts('confirm').length, 1);
  });

  test('C52 a draft submitted elsewhere is shown when the edit page refuses', async (t) => {
    const cfg = { state: 'draft', drafts: true, files: [{ filename: 'a.pdf', size: 10 }] };
    const { page, moodle } = await ready(t, { moodle: cfg }, DRAFT);
    await pick(page, [['b.pdf', 20]]);
    moodle.edit({ state: 'submitted', editable: false });
    moodle.denyForm = true;
    await submit(page);
    const c = await waitCard(page, (x) => /You can no longer edit/.test(x.notes), 'the refusal');
    assert.equal(c.state, DONE);
    assert.doesNotMatch(c.notes, /Nothing was submitted/);
    submitButton(c, 'grey', 'closed');
    assert.equal(moodle.posts().length, 0);
  });

  test('C53 a landed file is recognised once a temporarily unreadable form reads again', async (t) => {
    const { page, moodle } = await ready(t, { moodle: { text: '<p>old</p>', save: 'applied-lost', brokenForm: 'after-save' } });
    await pick(page, [['report.pdf', 100]]);
    await page.fill(TEXTBOX, 'my words');
    await submit(page);
    await outcome(page, moodle, 'save');
    await page.clock.fastForward(121000);
    await page.locator(RETRY).click({ timeout: 1000 }).catch(() => {});
    await waitCard(page, (x) => x.state === NEEDS_CHECK, 'the unreadable form');
    moodle.brokenForm = '';
    await comeBack(page, moodle);
    const c = await waitCard(page, (x) => x.state === DONE, 'submitted');
    assert.deepEqual(c.rows, ['report.pdf']);
    submitButton(c, 'grey', 'nothing left to send');
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C45 links that change on every read are not a change', async (t) => {
    const text = `<p><img src="${ORIGIN}/draftfile.php/5/user/draft/{ITEMID}/a.png" alt="pic">words</p>`;
    const { page, moodle } = await ready(t, { moodle: { text } });
    await pick(page, [['report.pdf', 100]]);
    await comeBack(page, moodle);
    const c = await waitCard(page, (x) => x.submit === 'normal', 'ready');
    assert.doesNotMatch(c.notes, CHANGED);
    await submit(page);
    await waitCard(page, (x) => x.state === DONE, 'submitted');
    assert.equal(moodle.posts('save').length, 1);
  });

  test('C46 a save answered by the login page unlocks at once after signing in', async (t) => {
    const { page, moodle } = await ready(t);
    moodle.expireAt = 'save';
    await pick(page, [['report.pdf', 100]]);
    await submit(page);
    let c = await waitCard(page, (x) => x.signIn, 'the sign-in button');
    submitButton(c, 'grey', 'signed out');
    Object.assign(moodle, { expireAt: '', signedOut: false });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    c = await waitCard(page, (x) => NOT_THERE.test(x.notes), 'unlocked');
    assert.deepEqual(c.rows, ['report.pdf']);
    submitButton(c, 'normal', 'signed in');
  });
});
