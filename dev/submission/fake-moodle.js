'use strict';
// A fake SPeCTRUM: answers every https://spectrum.um.edu.my request of one browser context from the state below
// and records what it received. Markup is in fixtures/. All data is synthetic.
const fs = require('node:fs');
const path = require('node:path');

const ORIGIN = 'https://spectrum.um.edu.my';
const LOGIN = `${ORIGIN}/login/index.php`;
const page = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', `${name}.html`), 'utf8');
const PAGES = { status: page('status'), edit: page('edit'), confirm: page('confirm'), login: page('login') };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (name, values) => PAGES[name].replace(/\{\{(\w+)\}\}/g, (_, k) => (values[k] === undefined ? '' : values[k]));

// The page runs from file://, so Chromium sends the origin "null", or "file://" with
// --allow-file-access-from-files. Credentialed requests need that exact value back.
let CORS = {
  'access-control-allow-origin': 'null',
  'access-control-allow-credentials': 'true',
  'access-control-expose-headers': 'x-fake-final-url'
};

function parseMultipart(buffer, contentType) {
  const boundary = `--${/boundary=(.+)$/.exec(contentType)[1]}`;
  const fields = [];
  let file = null;
  for (const part of buffer.toString('latin1').split(boundary).slice(1, -1)) {
    const split = part.indexOf('\r\n\r\n');
    const head = Buffer.from(part.slice(0, split), 'latin1').toString('utf8');
    const data = part.slice(split + 4, -2);
    const name = /name="([^"]*)"/.exec(head)[1];
    const filename = /filename="([^"]*)"/.exec(head);
    if (filename) file = { field: name, filename: filename[1], size: data.length };
    else fields.push([name, Buffer.from(data, 'latin1').toString('utf8')]);
  }
  return { fields, file };
}

class FakeMoodle {
  constructor(options = {}) {
    Object.assign(this, {
      state: 'new',          // new | draft | submitted
      files: [],             // [{filename, size}] that SPeCTRUM holds
      text: null,            // online text HTML; null = no online text
      fileArea: true,
      maxfiles: '3', maxbytes: '20971520', areamaxbytes: -1, types: [],
      statement: false, drafts: false, group: false, editable: true,
      begin: false,          // timed assignment: the edit button carries `begin`
      extraField: '',
      target: 'id_files_filemanager',
      save: 'ok',            // ok | hang | lost | applied-lost | applied-offline | applied-error | drop-file
                             // | error (error page) | refused (form back) | ignored (status page back): nothing applied
                             // | refused-partial (files written, then the form back, as when the text is turned down)
      confirm: 'ok',         // ok | hang | lost | applied-lost | error | applied-error | refused | ignored
      failStatus: '',        // '' | now | after-save | after-confirm: that GET answers 503 until cleared
      failForm: '',          // the same, for the edit form
      brokenForm: '',        // the same, but the edit form carries a field the card doesn't know
      groupLabel: 'Group',
      noTable: false,        // the status page answers 200 without its table
      denyForm: false,       // the edit page is Moodle's error page instead of the form
      offline: false,        // every request fails until cleared
      upload: 'ok',          // ok | hang | error | exists
      hang: '',              // a step name that is never answered
      expireAt: '',          // the session ends when this step is first requested
      modified: 1791937000,  // the submission's timemodified, served as `lastmodified`
      during: null,          // { step, edit }: a teammate's save lands as that step arrives, once
      resize: 0,             // SPeCTRUM stores uploaded files at this size
      mustAll: false         // every group member must submit: the state stays 'draft' until all have
    }, options);
    this.pending = [];       // writes that were lost or are hanging; land() applies them
    this.mine = false;       // this student's part is in (mustAll)
    this.signedOut = false;
    this.log = [];
    this.drafts_ = new Map();
    this.nextItem = 7000;
  }

  posts(step) { return this.log.filter((r) => r.method === 'POST' && (!step || r.step === step)); }
  steps() { return this.log.map((r) => r.step); }

  // A teammate's finished save.
  edit(values) {
    Object.assign(this, values);
    this.modified += 1;
  }

  // Moodle refuses a save made against an older submission, except before anything was ever saved.
  applySave(fields, draft) {
    if (this.state !== 'new' && Number(fields.lastmodified) < this.modified) return false;
    if (draft) {
      this.files = draft.slice(this.save === 'drop-file' ? 1 : 0).map((f) =>
        ({ filename: f.filename, size: f.uploaded && this.resize ? this.resize : f.size }));
    }
    if ('onlinetext_editor[text]' in fields) this.text = fields['onlinetext_editor[text]'];
    this.state = this.drafts || this.mustAll ? 'draft' : 'submitted';
    this.mine = !this.drafts;
    this.modified += 1;
    return true;
  }

  applyConfirm() {
    this.state = this.mustAll ? 'draft' : 'submitted';
    this.mine = true;
    this.modified += 1;
    return true;
  }

  // A lost or hanging write arrives after all. True when it was applied.
  land() {
    const write = this.pending.shift();
    return Boolean(write) && write();
  }

  failing(when) {
    return when === 'now' || (when.startsWith('after-') && this.posts(when.slice(6)).length > 0);
  }

  errorPage(route) {
    return route.fulfill({
      status: 404, headers: { ...CORS, 'content-type': 'text/html; charset=utf-8' },
      body: '<div class="alert alert-danger">Error writing to database</div>'
    });
  }

  confirmPage(cmid) {
    return fill('confirm', { CMID: cmid, SESSKEY: 'key1', STATEMENT: this.statementHtml(this.statement) });
  }

  async attach(context) {
    await context.route(`${ORIGIN}/**`, (route) => this.handle(route).catch((e) => {
      this.failure = this.failure || e;
      return route.abort().catch(() => {});
    }));
  }

  html(route, body, extra) {
    return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/html; charset=utf-8', ...extra }, body });
  }

  json(route, value) {
    return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(value) });
  }

  async handle(route) {
    const request = route.request();
    CORS = { ...CORS, 'access-control-allow-origin': request.headers().origin || 'null' };
    const url = new URL(request.url());
    const method = request.method();
    const action = url.searchParams.get('action') || '';
    const record = { method, path: url.pathname, action, fields: {}, pairs: [], file: null, step: 'other' };

    if (method === 'POST') {
      const type = request.headers()['content-type'] || '';
      if (type.startsWith('multipart/')) {
        const parsed = parseMultipart(request.postDataBuffer(), type);
        record.pairs = parsed.fields;
        record.file = parsed.file;
      } else {
        record.pairs = [...new URLSearchParams(request.postData() || '')];
      }
      record.fields = Object.fromEntries(record.pairs);
    }

    if (url.pathname === '/repository/repository_ajax.php') record.step = 'upload';
    else if (url.pathname === '/repository/draftfiles_ajax.php') record.step = 'remove';
    else if (url.pathname === '/mod/assign/view.php') {
      if (method === 'POST') record.step = record.fields.action === 'confirmsubmit' ? 'confirm' : 'save';
      else record.step = { '': 'status', editsubmission: 'form', submit: 'confirmPage' }[action] || 'other';
    }
    this.log.push(record);
    const step = record.step;

    if (step === 'other') return route.fulfill({ status: 200, headers: CORS, body: '' });
    if (this.offline) return route.abort('internetdisconnected');
    if (this.hang === step) return undefined;
    if (this.expireAt === step) this.signedOut = true;
    // The AJAX scripts never redirect to the login page; they answer a dead session in JSON.
    if (this.signedOut && step === 'upload') {
      return this.json(route, { error: 'Course or activity not accessible.', errorcode: 'requireloginerror' });
    }
    if (this.signedOut && step === 'remove') {
      return this.json(route, { error: 'Invalid session key', errorcode: 'invalidsesskey' });
    }
    if (this.signedOut) {
      // A real redirect for page GETs. A followed redirect can't be routed, so POSTs get the login page
      // and a header the test shim turns into the response URL the browser would have shown.
      if (method === 'GET') return route.fulfill({ status: 302, headers: { ...CORS, location: LOGIN }, body: '' });
      return this.html(route, fill('login', {}), { 'x-fake-final-url': LOGIN });
    }

    if (this.during && this.during.step === step) {
      const { edit } = this.during;
      this.during = null;
      this.edit(edit);
    }

    const cmid = method === 'GET' ? url.searchParams.get('id') : record.fields.id;
    if ((step === 'status' && this.failing(this.failStatus)) || (step === 'form' && this.failing(this.failForm))) {
      return route.fulfill({ status: 503, headers: CORS, body: '' });
    }
    if (step === 'status') return this.html(route, this.noTable ? '<p>Maintenance</p>' : this.statusPage(cmid));
    if (step === 'form' && this.denyForm) {
      return this.html(route, '<div class="errormessage">You can no longer edit this submission</div>');
    }
    if (step === 'form') {
      const body = this.editPage(cmid);
      Object.assign(record, { cmid, itemid: String(this.nextItem) });
      return this.html(route, body);
    }
    if (step === 'confirmPage') {
      return this.html(route, this.confirmPage(cmid));
    }
    if (step === 'remove') {
      const draft = this.drafts_.get(record.fields.itemid);
      const at = draft ? draft.findIndex((f) => f.filename === record.fields.filename) : -1;
      if (at < 0) return this.json(route, false);
      draft.splice(at, 1);
      return this.json(route, { filepath: record.fields.filepath });
    }
    if (step === 'upload') {
      const draft = this.drafts_.get(record.fields.itemid);
      if (!draft) return this.json(route, { error: 'Unknown draft area' });
      if (this.upload === 'error') return this.json(route, { error: 'The upload was turned down' });
      if (this.upload === 'exists') return this.json(route, { event: 'fileexists' });
      const name = record.fields.title;
      if (draft.some((f) => f.filename === name)) return this.json(route, { event: 'fileexists' });
      draft.push({ filename: name, size: record.file.size, uploaded: true });
      return this.json(route, { file: name, id: record.fields.itemid });
    }
    const refused = '<div class="alert alert-danger">Submissions are locked by the lecturer</div>';
    if (step === 'confirm') {
      if (this.confirm === 'hang' || this.confirm === 'lost') this.pending.push(() => this.applyConfirm());
      if (this.confirm === 'hang') return undefined;
      if (this.confirm === 'lost') return route.abort('connectionreset');
      if (this.confirm === 'error') return this.errorPage(route);
      if (this.confirm === 'refused') return this.html(route, refused + this.confirmPage(cmid));
      if (this.confirm === 'ignored') return this.html(route, this.statusPage(cmid));
      this.applyConfirm();
      if (this.confirm === 'applied-lost') return route.abort('connectionreset');
      if (this.confirm === 'applied-error') return this.errorPage(route);
      return this.html(route, this.statusPage(cmid));
    }
    // save
    const draft = this.drafts_.get(record.fields.files_filemanager);
    if (this.save === 'hang' || this.save === 'lost') {
      const sent = draft && draft.slice();
      this.pending.push(() => this.applySave(record.fields, sent));
      return this.save === 'hang' ? undefined : route.abort('connectionreset');
    }
    if (this.save === 'error') return this.errorPage(route);
    if (this.save === 'refused') return this.html(route, refused + this.editPage(cmid));
    if (this.save === 'ignored') return this.html(route, this.statusPage(cmid));
    if (this.save === 'refused-partial') {
      if (draft) this.files = draft.slice();
      return this.html(route, refused + this.editPage(cmid));
    }
    if (!this.applySave(record.fields, draft)) {
      return this.html(route, '<div class="alert alert-danger">Someone else changed this submission</div>' + this.editPage(cmid));
    }
    if (this.save === 'applied-offline') this.offline = true;
    if (this.save === 'applied-lost' || this.save === 'applied-offline') return route.abort('connectionreset');
    if (this.save === 'applied-error') return this.errorPage(route);
    return this.html(route, this.statusPage(cmid));
  }

  statusPage(cmid) {
    const cls = this.state === 'new' ? '' : `submissionstatus${this.state}`;
    const files = this.files.map((f) =>
      `<div class="fileuploadsubmission"><a href="${ORIGIN}/pluginfile.php/1/${encodeURIComponent(f.filename)}">${esc(f.filename)}</a></div>` +
      '<div class="fileuploadsubmissiontime">14 October 2026, 9:00 AM</div>').join('');
    // Moodle's "Begin assignment" is a link; `begin: 'form'` is a button form with a `begin` field.
    const begin = this.begin ? '<input type="hidden" name="begin" value="1">' : '';
    const link = `<a class="btn btn-primary" href="${ORIGIN}/mod/assign/view.php?id=${cmid}&amp;action=editsubmission&amp;begin=1">Begin assignment</a>`;
    const edit = this.editable && this.begin === true ? link : this.editable
      ? `<form method="get" action="${ORIGIN}/mod/assign/view.php"><input type="hidden" name="id" value="${cmid}">` +
        `<input type="hidden" name="action" value="editsubmission">${begin}<button type="submit" onclick="return true">Edit submission</button></form>`
      : '';
    const needs = this.mustAll && this.state === 'draft' ? (this.mine ? ['9002'] : ['9001', '9002'])
      .map((id) => ` <a href="${ORIGIN}/user/view.php?id=${id}&amp;course=1">Student ${id}</a>`).join('') : '';
    return fill('status', {
      NEEDS: needs,
      STATE_CLASS: cls, FILES: files, EDIT: edit, TEXT: this.text || '',
      GROUP: this.group ? `<tr><th>${esc(this.groupLabel)}</th><td>Group 1</td></tr>\n` : ''
    });
  }

  statementHtml(on) {
    return on
      ? '<div class="fitem"><input type="checkbox" id="id_submissionstatement" name="submissionstatement" value="1">' +
        '<label for="id_submissionstatement">This submission is my own work.</label></div>'
      : '';
  }

  editPage(cmid) {
    const itemid = String(++this.nextItem);
    this.drafts_.set(itemid, this.files.slice());
    let text = '';
    if (this.text !== null) {
      text = `<textarea name="onlinetext_editor[text]">${esc(this.text.split('{ITEMID}').join(itemid))}</textarea>` +
        '<input type="hidden" name="onlinetext_editor[format]" value="1">' +
        '<input type="hidden" name="onlinetext_editor[itemid]" value="555">';
    }
    let area = '';
    let script = '';
    if (this.fileArea) {
      area = `<input type="hidden" name="files_filemanager" value="${itemid}">`;
      const options = {
        itemid: Number(itemid), client_id: `client${itemid}`, maxbytes: this.maxbytes, maxfiles: this.maxfiles,
        areamaxbytes: this.areamaxbytes, accepted_types: this.types, context: { id: 42 }, author: 'Test Student',
        defaultlicense: 'unknown', target: this.target,
        filepicker: { repositories: { 4: { id: '4', type: 'upload', name: 'Upload {a} "file"' } } },
        list: this.files.map((f) => ({
          filename: f.filename, filepath: '/', size: String(f.size),
          type: /\.(zip|rar|7z|tar|gz)$/i.test(f.filename) ? 'zip' : 'file', // Moodle lists archives as 'zip'
          url: `${ORIGIN}/draftfile.php/5/user/draft/${itemid}/${encodeURIComponent(f.filename)}`
        }))
      };
      script = `<script>M.form_filemanager.init(Y, ${JSON.stringify(options).replace(/</g, '\\u003c')});</script>`;
    }
    return fill('edit', {
      CMID: cmid, MODIFIED: this.modified, SESSKEY: 'key1', TEXT: text, FILEAREA: area, SCRIPT: script,
      STATEMENT: this.statementHtml(this.statement && !this.drafts),
      EXTRA: this.extraField || this.failing(this.brokenForm)
        ? `<input type="hidden" name="${this.extraField || 'surprise'}" value="1">` : ''
    });
  }
}

module.exports = { FakeMoodle, ORIGIN };
