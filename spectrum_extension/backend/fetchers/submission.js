// SubmissionClient: reads and drives SPeCTRUM's own assignment submission form with the browser's session.
// It fails closed: a page or reply it does not recognise throws a SubmissionError, never reads as success.
// Fetched pages are parsed into an inert document and are never inserted into the live one.
// Callers branch on err.code: login, unsupported, closed, network, timeout, unknown-result, server.
const SubmissionClient = (() => {
  const PAGE_MS = 20000;
  const UPLOAD_MS = 180000;
  const VIEW_PATH = '/mod/assign/view.php';
  const UPLOAD_PATH = '/repository/repository_ajax.php?action=upload';
  const DELETE_PATH = '/repository/draftfiles_ajax.php?action=delete';
  const SUBMIT_FORM = '_qf__mod_assign_submission_form';
  const CONFIRM_FORM = '_qf__mod_assign_confirm_submission_form';
  const TEXT = 'onlinetext_editor[text]';
  const FORMAT = 'onlinetext_editor[format]';
  const SUBMIT_NAMES = new Set([
    'lastmodified', 'id', 'userid', 'action', 'sesskey', SUBMIT_FORM, 'mform_isexpanded_id_submissionheader',
    TEXT, FORMAT, 'onlinetext_editor[itemid]', 'files_filemanager', 'submitbutton', 'cancel', 'submissionstatement'
  ]);
  const CONFIRM_NAMES = new Set([
    'lastmodified', 'id', 'userid', 'action', 'sesskey', CONFIRM_FORM, 'submitbutton', 'cancel', 'submissionstatement'
  ]);
  const EDIT_BUTTON_NAMES = new Set(['id', 'action', 'userid', 'sesskey']);
  // Status page row labels that mean a group submission. Other languages get no warning.
  const GROUP_LABELS = new Set(['group', 'kumpulan']);
  const STATES = {
    submissionstatus: 'new',
    submissionstatusnew: 'new',
    submissionstatusdraft: 'draft',
    submissionstatussubmitted: 'submitted',
    submissionstatusreopened: 'reopened'
  };

  class SubmissionError extends Error {
    constructor(code, message) {
      super(message || code);
      this.name = 'SubmissionError';
      this.code = code;
    }
  }

  const unsupported = why => new SubmissionError('unsupported', why);

  // ---- Pure helpers ----

  function uniqueNames(names, taken) {
    const used = new Set((taken || []).map(n => String(n).toLowerCase()));
    return (names || []).map(raw => {
      const name = String(raw);
      const dot = name.lastIndexOf('.');
      const base = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let out = name;
      for (let n = 2; used.has(out.toLowerCase()); n++) out = `${base} (${n})${ext}`;
      used.add(out.toLowerCase());
      return out;
    });
  }

  function escapeText(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function textToHtml(text) {
    return String(text || '').split(/\r\n|\r|\n/)
      .filter(line => line.trim())
      .map(line => `<p>${escapeText(line.trimEnd())}</p>`)
      .join('');
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!(n > 0)) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }

  // False only when every accepted type is an extension and none matches; other forms are left to SPeCTRUM.
  function typeAllowed(name, types) {
    const list = (types || []).map(t => String(t).trim().toLowerCase()).filter(Boolean);
    if (!list.length || list.some(t => !t.startsWith('.'))) return true;
    const lower = String(name).toLowerCase();
    return list.some(t => lower.endsWith(t));
  }

  // The object literal starting at src[start], counting braces outside strings; null when it never closes.
  function extractObject(src, start) {
    let depth = 0;
    let quote = '';
    for (let i = start; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = '';
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if (c === '{') {
        depth++;
      } else if (c === '}') {
        depth--;
        if (depth === 0) return src.slice(start, i + 1);
      }
    }
    return null;
  }

  // ---- URLs ----

  function cmidOf(item) {
    const raw = String((item && (item.viewUrl || item.url)) || '').trim();
    try {
      const url = new URL(raw);
      const id = url.searchParams.get('id') || '';
      return url.origin === SPECTRUM_ORIGIN && url.pathname === VIEW_PATH && /^\d+$/.test(id) ? id : '';
    } catch (e) {
      return '';
    }
  }

  function pageUrl(cmid) {
    return `${SPECTRUM_ORIGIN}${VIEW_PATH}?id=${cmid}`;
  }

  // A link from a fetched page, or '' when it does not stay on SPeCTRUM.
  function ownUrl(href) {
    if (!href) return '';
    try {
      const url = new URL(href, SPECTRUM_ORIGIN);
      return url.origin === SPECTRUM_ORIGIN ? url.href : '';
    } catch (e) {
      return '';
    }
  }

  // ---- Requests ----

  // ambiguous: a POST that may already have been applied, so a lost reply is 'unknown-result'. Never re-sent.
  async function request(path, { body, redirect = 'follow', timeoutMs = PAGE_MS, ambiguous = false } = {}) {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const res = await fetch(SPECTRUM_ORIGIN + path, {
        method: body ? 'POST' : 'GET',
        body,
        redirect,
        credentials: 'include',
        signal: controller.signal
      });
      if (res.type === 'opaqueredirect') throw new SubmissionError('login');
      if (res.url) {
        const url = new URL(res.url);
        if (url.origin !== SPECTRUM_ORIGIN || url.pathname.startsWith('/login/')) throw new SubmissionError('login');
      }
      return { ok: res.ok, status: res.status, text: await res.text() };
    } catch (e) {
      if (e instanceof SubmissionError) throw e;
      if (ambiguous) throw new SubmissionError('unknown-result');
      throw new SubmissionError(timedOut ? 'timeout' : 'network');
    } finally {
      clearTimeout(timer);
    }
  }

  // Not DOMParser: popup/modules/utils.js and csp-diagnostics.js wrap it to strip <script> blocks and on*= text,
  // which removes the file options and edits field values. This document is inert too: nothing in it runs or loads.
  const parseHtml = html => {
    const doc = document.implementation.createHTMLDocument('');
    doc.documentElement.innerHTML = html;
    return doc;
  };

  // The message alone: Moodle's notices also carry a close button, and its error pages a help link.
  function errorText(doc) {
    for (const selector of ['.errormessage', '.invalid-feedback, .alert-danger']) {
      for (const el of doc.querySelectorAll(selector)) {
        const copy = el.cloneNode(true);
        copy.querySelectorAll('button, .sr-only, .errorcode').forEach(n => n.remove());
        const text = copy.textContent.replace(/\s+/g, ' ').trim();
        if (text) return text;
      }
    }
    return '';
  }

  async function getPage(cmid, action) {
    if (!/^\d+$/.test(String(cmid))) throw unsupported('bad assignment id');
    const query = action ? `&action=${action}` : '';
    const res = await request(`${VIEW_PATH}?id=${cmid}${query}`, { redirect: 'manual' });
    const doc = parseHtml(res.text);
    if (!res.ok) {
      console.warn(`[SPeCTRUM Pro] assignment page answered HTTP ${res.status}`);
      throw new SubmissionError('server', errorText(doc));
    }
    return doc;
  }

  // ---- Status page ----

  function stateOf(table) {
    const found = new Set();
    for (const el of table.querySelectorAll('[class*="submissionstatus"]')) {
      for (const cls of el.classList) {
        if (!cls.startsWith('submissionstatus') || cls === 'submissionstatustable') continue;
        if (!Object.prototype.hasOwnProperty.call(STATES, cls)) throw unsupported(`unknown status ${cls}`);
        found.add(STATES[cls]);
      }
    }
    found.delete('new');
    if (found.size > 1) throw unsupported('conflicting status');
    return found.size ? [...found][0] : 'new';
  }

  function isEditButton(form, cmid) {
    if ((form.getAttribute('method') || '').toLowerCase() !== 'get') return false;
    const values = {};
    for (const el of form.elements) {
      const name = el.getAttribute('name');
      if (!name) continue;
      if (!EDIT_BUTTON_NAMES.has(name)) return false;
      values[name] = el.value;
    }
    return values.action === 'editsubmission' && values.id === String(cmid);
  }

  // A way into editing that isn't the plain button (a timed assignment's "Begin assignment" link, or a form
  // with a field we don't know). It is only recognised, never requested: `begin` starts the student's timer.
  function editsElsewhere(doc, cmid) {
    const beginLink = [...doc.querySelectorAll('a[href]')].some(a => {
      let url;
      try { url = new URL(a.getAttribute('href'), SPECTRUM_ORIGIN); } catch (e) { return false; }
      const q = url.searchParams;
      return url.origin === SPECTRUM_ORIGIN && url.pathname === VIEW_PATH && q.get('id') === String(cmid) &&
        q.get('action') === 'editsubmission' && q.has('begin');
    });
    return beginLink || [...doc.querySelectorAll('form')].some(f =>
      (f.getAttribute('method') || '').toLowerCase() === 'get' &&
      [...f.elements].some(el => el.getAttribute('name') === 'action' && el.value === 'editsubmission') &&
      [...f.elements].some(el => el.getAttribute('name') && !EDIT_BUTTON_NAMES.has(el.getAttribute('name'))));
  }

  function statusFiles(table) {
    const files = [];
    for (const box of table.querySelectorAll('.fileuploadsubmission')) {
      const link = box.querySelector('a[href*="pluginfile.php"]') || box.querySelector('a');
      if (!link) continue;
      const next = box.nextElementSibling;
      const time = box.querySelector('.fileuploadsubmissiontime') ||
        (next && next.classList.contains('fileuploadsubmissiontime') ? next : null);
      files.push({
        name: link.textContent.trim(),
        url: ownUrl(link.getAttribute('href')),
        timeText: time ? time.textContent.trim() : ''
      });
    }
    return files;
  }

  async function readStatus(cmid) {
    const doc = await getPage(cmid);
    const table = doc.querySelector('.submissionstatustable');
    if (!table) {
      const message = errorText(doc);
      throw message ? new SubmissionError('server', message) : unsupported('no status table');
    }
    // Display only: '' when the online text block is not found.
    const text = table.querySelector('[class*="assignsubmission_onlinetext"] .no-overflow');
    const canEdit = [...doc.querySelectorAll('form')].some(f => isEditButton(f, cmid));
    return {
      state: stateOf(table),
      canEdit,
      elsewhere: !canEdit && editsElsewhere(doc, cmid),
      isGroup: [...table.querySelectorAll('tr')].some(tr => tr.cells.length &&
        GROUP_LABELS.has(tr.cells[0].textContent.trim().replace(/\s*:$/, '').toLowerCase())),
      files: statusFiles(table),
      // Where every group member must submit, Moodle lists those who still have to.
      needs: [...table.querySelectorAll('.submissionstatusdraft a[href*="/user/view.php"]')]
        .map(a => new URL(a.getAttribute('href'), SPECTRUM_ORIGIN).searchParams.get('id'))
        .filter(Boolean),
      textHtml: text ? text.innerHTML.trim() : ''
    };
  }

  // ---- Forms ----

  const formWith = (doc, marker) => [...doc.querySelectorAll('form')].find(f => f.querySelector(`[name="${marker}"]`)) || null;

  function statementOf(form) {
    const box = form.querySelector('input[type="checkbox"][name="submissionstatement"]');
    if (!box) {
      if (form.querySelector('[name="submissionstatement"]')) throw unsupported('statement is not a checkbox');
      return null;
    }
    const id = box.getAttribute('id');
    const label = [...form.querySelectorAll('label')].find(l => id && l.getAttribute('for') === id) ||
      box.closest('label') || box.closest('.fitem');
    const text = label ? label.textContent.replace(/\s+/g, ' ').trim() : '';
    if (!text) throw unsupported('statement has no text');
    return text;
  }

  // The fields a browser would post for this form, without cancel and the statement checkbox.
  function readFields(form, known, action, cmid) {
    const fields = [];
    for (const el of form.elements) {
      const name = el.getAttribute('name');
      if (!name) continue;
      if (!known.has(name)) throw unsupported(`unknown field ${name}`);
      if (name === 'cancel' || name === 'submissionstatement') continue;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) continue;
      fields.push([name, el.value]);
    }
    const values = new Map(fields);
    if (values.get('action') !== action || values.get('id') !== String(cmid) ||
        !values.get('sesskey') || !values.has('submitbutton')) {
      throw unsupported('unexpected form');
    }
    return fields;
  }

  function limitOf(value) {
    if (value === undefined || value === null || value === '') return 0;
    const n = Number(value);
    if (!Number.isFinite(n)) throw unsupported('bad file limit');
    return n > 0 ? n : 0;
  }

  function fileOptions(doc, hiddenItemid) {
    const found = [];
    for (const script of doc.querySelectorAll('script')) {
      const src = script.textContent;
      const call = /M\.form_filemanager\.init\s*\(\s*Y\s*,\s*(?=\{)/g;
      while (call.exec(src)) found.push({ src, start: call.lastIndex });
    }
    if (hiddenItemid === undefined && !found.length) return null;
    if (hiddenItemid === undefined || found.length !== 1) throw unsupported('unexpected file areas');
    let o;
    try {
      o = JSON.parse(extractObject(found[0].src, found[0].start));
    } catch (e) {
      throw unsupported('unreadable file options');
    }
    if (!o || o.target !== 'id_files_filemanager' || String(o.itemid) !== String(hiddenItemid) ||
        !o.client_id || !o.context || !o.context.id) {
      throw unsupported('unexpected file options');
    }
    const repos = Object.values((o.filepicker && o.filepicker.repositories) || {});
    const repo = repos.find(r => r && r.type === 'upload');
    if (!repo || !repo.id) throw unsupported('no upload repository');
    const list = (o.list || []).map(entry => {
      // Moodle lists archives as 'zip'; they are ordinary files. A subfolder ('folder') is not handled.
      if (!entry || (entry.type !== 'file' && entry.type !== 'zip') || !entry.filename) throw unsupported('unexpected file entry');
      return {
        filename: String(entry.filename),
        filepath: String(entry.filepath || '/'),
        size: Number(entry.size) || 0,
        url: ownUrl(entry.url)
      };
    });
    const served = value => (value === undefined || value === null ? '-1' : String(value));
    return {
      itemid: String(o.itemid),
      clientId: String(o.client_id),
      ctxId: String(o.context.id),
      repoId: String(repo.id),
      author: String(o.author || ''),
      license: String(o.defaultlicense || ''),
      maxFiles: limitOf(o.maxfiles),
      maxBytes: limitOf(o.maxbytes),
      areaMaxBytes: limitOf(o.areamaxbytes),
      types: [].concat(o.accepted_types || []).map(String),
      list,
      // The upload posts these back unchanged.
      served: { maxbytes: served(o.maxbytes), areamaxbytes: served(o.areamaxbytes) }
    };
  }

  function textInfo(html) {
    let editable = true;
    let plain = '';
    const walk = node => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          plain += child.nodeValue.replace(/[ \t\r\n]+/g, ' ');
          continue;
        }
        if (child.nodeType !== 1 || !/^(P|BR|DIV)$/.test(child.nodeName)) editable = false;
        const block = child.nodeName === 'P' || child.nodeName === 'DIV';
        if (child.nodeName === 'BR' || block) plain += '\n';
        walk(child);
        if (block) plain += '\n';
      }
    };
    // A leading comment or head element is moved out of body by the parser, so look there too.
    const doc = parseHtml(`<body>${html}`);
    if (doc.head.childNodes.length || [...doc.childNodes].some(n => n.nodeType === 8) ||
        [...doc.documentElement.childNodes].some(n => n.nodeType === 8)) editable = false;
    walk(doc.body);
    plain = plain.split('\n').map(line => line.replace(/^ +| +$/g, '')).filter(Boolean).join('\n');
    return { html, plain, editable };
  }

  async function openForm(cmid) {
    const doc = await getPage(cmid, 'editsubmission');
    const form = formWith(doc, SUBMIT_FORM);
    if (!form) {
      const message = errorText(doc);
      throw new SubmissionError('closed', message);
    }
    const fields = readFields(form, SUBMIT_NAMES, 'savesubmission', cmid);
    const values = new Map(fields);
    const files = fileOptions(doc, values.get('files_filemanager'));
    let text = null;
    if (values.has(TEXT)) {
      if (values.get(FORMAT) !== '1') throw unsupported('text format');
      text = textInfo(values.get(TEXT));
    }
    if (!files && !text) throw unsupported('nothing to submit');
    return { fields, files, text, statement: statementOf(form) };
  }

  // ---- Draft files ----

  const sesskeyOf = fields => new Map(fields).get('sesskey');

  // What Moodle's AJAX scripts send for a dead session; they never redirect to the login page.
  const SESSION_ERRORS = new Set(['requireloginerror', 'sessionerroruser', 'invalidsesskey', 'noguest']);

  function parseReply(res) {
    let reply;
    try {
      reply = JSON.parse(res.text);
    } catch (e) {
      throw new SubmissionError('unknown-result');
    }
    if (reply && SESSION_ERRORS.has(reply.errorcode)) throw new SubmissionError('login');
    if (reply && reply.error) throw new SubmissionError('server', String(reply.error));
    if (!res.ok || !reply || typeof reply !== 'object') throw new SubmissionError('server');
    return reply;
  }

  async function removeDraftFile(form, entry) {
    if (!form || !form.files) throw unsupported('no file area');
    const body = new URLSearchParams({
      sesskey: sesskeyOf(form.fields),
      client_id: form.files.clientId,
      itemid: form.files.itemid,
      filepath: entry.filepath,
      filename: entry.filename
    });
    const reply = parseReply(await request(DELETE_PATH, { body }));
    if (typeof reply.filepath !== 'string') throw new SubmissionError('server');
  }

  async function uploadFile(form, file, name) {
    if (!form || !form.files) throw unsupported('no file area');
    const f = form.files;
    const body = new FormData();
    body.append('repo_upload_file', file, name);
    const parts = {
      title: name, author: f.author, license: f.license, itemid: f.itemid, repo_id: f.repoId, ctx_id: f.ctxId,
      client_id: f.clientId, savepath: '/', env: 'filemanager', maxbytes: f.served.maxbytes,
      areamaxbytes: f.served.areamaxbytes, sesskey: sesskeyOf(form.fields)
    };
    for (const key of Object.keys(parts)) body.append(key, parts[key]);
    for (const type of f.types) body.append('accepted_types[]', type);
    const reply = parseReply(await request(UPLOAD_PATH, { body, timeoutMs: UPLOAD_MS }));
    if (reply.event === 'fileexists' || !reply.file) throw new SubmissionError('server');
    return String(reply.file);
  }

  // ---- Save and confirm ----

  // Resolves only when SPeCTRUM answers with the status page; the caller still verifies with readStatus.
  async function post(pairs, marker) {
    const res = await request(VIEW_PATH, { body: new URLSearchParams(pairs), ambiguous: true });
    const doc = parseHtml(res.text);
    const message = errorText(doc);
    // The form coming back means SPeCTRUM turned something down, not that nothing was stored: Moodle saves
    // the files before it rejects the text. The caller has to read what is there.
    if (formWith(doc, marker)) throw new SubmissionError('server', message);
    if (res.ok && doc.querySelector('.submissionstatustable')) return;
    throw new SubmissionError('unknown-result', message);
  }

  async function save(cmid, form, { textHtml, accepted } = {}) {
    if (new Map(form.fields).get('id') !== String(cmid)) throw unsupported('form is for another assignment');
    const replace = typeof textHtml === 'string' && form.text && form.text.editable;
    const pairs = form.fields.map(([name, value]) => [name, replace && name === TEXT ? textHtml : value]);
    if (accepted && form.statement !== null) pairs.push(['submissionstatement', '1']);
    await post(pairs, SUBMIT_FORM);
  }

  async function openConfirm(cmid) {
    const doc = await getPage(cmid, 'submit');
    const form = formWith(doc, CONFIRM_FORM);
    if (!form) throw new SubmissionError('closed', errorText(doc));
    return { fields: readFields(form, CONFIRM_NAMES, 'confirmsubmit', cmid), statement: statementOf(form) };
  }

  async function confirmSubmission(cmid, conf, accepted) {
    if (new Map(conf.fields).get('id') !== String(cmid)) throw unsupported('form is for another assignment');
    const pairs = conf.fields.slice();
    if (accepted && conf.statement !== null) pairs.push(['submissionstatement', '1']);
    await post(pairs, CONFIRM_FORM);
  }

  return {
    SubmissionError, cmidOf, pageUrl, readStatus, openForm, removeDraftFile, uploadFile, save, openConfirm,
    confirm: confirmSubmission, uniqueNames, textToHtml, formatBytes, typeAllowed
  };
})();
