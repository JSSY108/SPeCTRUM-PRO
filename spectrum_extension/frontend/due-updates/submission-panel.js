// SubmissionPanel: the "Your submission" card on the Due page. One card node per assignment (keyed by cmid,
// which stays stable), so a re-render re-attaches it and nothing picked or typed is lost.
// What may be claimed after a write is decided in one place: send() drops the old status, load() reads the
// status page again, judge() compares the two and claim() words it. While that is unresolved the card is locked
// and says "Not confirmed"; only a read ends the lock.
// e.base is what the student's edits were made against. Nothing is sent when SPeCTRUM differs from it.
const SubmissionPanel = (() => {
  const REUSE_MS = 60000;
  const SELECT_MS = 250;
  const REAPPLY_MS = 10 * 60000;
  const SETTLE_MS = 120000; // longer than a save can still be on its way
  const DONE_TEXT = 'Submitted for grading';
  const entries = new Map();
  const verified = new Map(); // cmid -> time of the verified submission
  let pinnedId = null;
  let loadTimer = 0;
  let timerFor = null;
  let savedFocus = null;

  const tx = (key, params) => t('dueUpdates', key, params);
  const keyOf = f => `${f.filepath}|${f.filename}`;
  const size = bytes => SubmissionClient.formatBytes(bytes).replace('.0 ', ' ');
  // A message is kept as a function so it follows a language change. link adds "Open on SPeCTRUM".
  const msg = (key, params, link) => ({ text: () => tx(key, params), link: Boolean(link) });

  class Stop extends Error {
    constructor(note) {
      super('stop');
      this.note = note;
    }
  }

  function reasonOf(err) {
    if (err instanceof Stop) return err.note.text();
    const code = err && err.code;
    if (code === 'login') return tx('subSignedOut');
    if (code === 'unsupported') return tx('subUnsupported');
    if (code === 'network') return tx('subNet');
    if (code === 'timeout') return tx('subSlow');
    const own = err && err.message && err.message !== code ? err.message : '';
    if (code === 'closed') return own || tx('subClosed');
    return own || tx('subError');
  }

  // ---- DOM ----

  function el(tag, cls, parent) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (tag === 'button') node.type = 'button';
    if (parent) parent.appendChild(node);
    return node;
  }

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const setHidden = (node, hidden) => { if (node.hidden !== hidden) node.hidden = hidden; };

  function build(e) {
    const ui = e.ui = {};
    const node = e.node = el('section', 'du-submit');
    const head = el('div', 'du-submit-head', node);
    ui.title = el('h3', '', head);
    ui.state = el('span', 'du-submit-state', head);
    ui.state.setAttribute('aria-live', 'polite');
    const body = el('div', 'du-submit-body', node);
    ui.files = el('div', 'du-submit-files', body);
    ui.drop = el('div', 'du-submit-drop', body);
    ui.dropText = el('span', '', ui.drop);
    ui.drop.appendChild(document.createTextNode(' '));
    ui.choose = el('button', 'du-submit-choose', ui.drop);
    ui.input = el('input', '', ui.drop);
    ui.input.type = 'file';
    ui.input.multiple = true;
    ui.input.hidden = true;
    ui.hint = el('div', 'du-submit-hint', body);
    ui.textWrap = el('label', 'du-submit-text', body);
    ui.textLabel = el('span', '', ui.textWrap);
    ui.text = el('textarea', '', ui.textWrap);
    ui.text.rows = 6;
    ui.statement = el('label', 'du-submit-check', body);
    ui.accept = el('input', '', ui.statement);
    ui.accept.type = 'checkbox';
    ui.statementText = el('span', '', ui.statement);
    ui.notes = el('div', 'du-submit-notes', body);
    ui.notes.setAttribute('aria-live', 'polite');
    ui.signIn = el('button', 'du-btn du-submit-signin', body);
    ui.retry = el('button', 'du-btn du-submit-retry', body);

    ui.ask = el('div', 'du-submit-ask', body);
    ui.askTitle = el('b', '', ui.ask);
    ui.askNote = el('p', 'du-submit-note', ui.ask);
    const askFoot = el('div', 'du-submit-foot', ui.ask);
    ui.yes = el('button', 'du-btn du-btn-primary', askFoot);
    ui.back = el('button', 'du-btn', askFoot);

    ui.finish = el('div', 'du-submit-ask', body);
    ui.finishNote = el('p', 'du-submit-note', ui.finish);
    ui.finishCheck = el('label', 'du-submit-check', ui.finish);
    ui.finishAccept = el('input', '', ui.finishCheck);
    ui.finishAccept.type = 'checkbox';
    ui.finishText = el('span', '', ui.finishCheck);
    ui.finishBtn = el('button', '', el('div', 'du-submit-foot', ui.finish));

    const foot = el('div', 'du-submit-foot', body);
    ui.submit = el('button', 'du-btn du-submit-off', foot);
    ui.draft = el('button', 'du-btn', foot);

    bind(e);
  }

  function bind(e) {
    const ui = e.ui;
    ui.choose.addEventListener('click', () => ui.input.click());
    ui.input.addEventListener('change', () => {
      const files = Array.from(ui.input.files || []);
      ui.input.value = '';
      addFiles(e, files);
    });
    e.node.addEventListener('dragover', (ev) => {
      if (!ev.dataTransfer || !Array.from(ev.dataTransfer.types).includes('Files')) return;
      ev.preventDefault();
    });
    e.node.addEventListener('drop', (ev) => {
      if (!ev.dataTransfer || !Array.from(ev.dataTransfer.types).includes('Files')) return;
      ev.preventDefault();
      if (ui.drop.hidden || locked(e)) return;
      const files = [];
      let folder = false;
      for (const item of Array.from(ev.dataTransfer.items || [])) {
        if (item.kind !== 'file') continue;
        const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
        if (entry && entry.isDirectory) folder = true;
        else {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      addFiles(e, files);
      if (folder) {
        e.refusals.push(msg('subFolder'));
        paint(e);
      }
    });
    ui.files.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button.x');
      if (!btn || e.phase === 'busy' || locked(e)) return;
      const index = Array.from(ui.files.children).indexOf(btn.closest('.du-submit-row'));
      const row = e.rows[index];
      if (!row) return;
      edited(e);
      if (row.pick) e.picked = e.picked.filter(p => p !== row.pick);
      else if (e.removed.has(row.key)) undoRemove(e, row.key);
      else e.removed.add(row.key);
      paint(e);
      const buttons = ui.files.querySelectorAll('button.x');
      const next = buttons[Math.min(index, buttons.length - 1)] || ui.choose;
      next.focus({ preventScroll: true });
    });
    ui.text.addEventListener('input', () => {
      e.text = ui.text.value;
      edited(e);
      paint(e);
    });
    ui.accept.addEventListener('change', () => {
      e.accepted = ui.accept.checked;
      edited(e);
      paint(e);
    });
    ui.finishAccept.addEventListener('change', () => {
      e.finishAccepted = ui.finishAccept.checked;
      paint(e);
    });
    ui.submit.addEventListener('click', () => {
      if (!ready(e)) return;
      e.phase = 'confirm';
      paint(e);
      ui.yes.focus({ preventScroll: true });
    });
    ui.back.addEventListener('click', () => {
      if (e.phase !== 'confirm') return;
      e.phase = 'idle';
      paint(e);
    });
    ui.yes.addEventListener('click', () => {
      if (e.phase === 'confirm') run(e, false);
    });
    ui.draft.addEventListener('click', () => {
      if (ready(e)) run(e, true);
    });
    ui.finishBtn.addEventListener('click', () => {
      if (canFinish(e)) finishDraft(e);
    });
    ui.signIn.addEventListener('click', () => popupOpenSpectrumLogin());
    ui.retry.addEventListener('click', () => {
      if (e.phase !== 'busy') load(e);
    });
  }

  // Any change closes the confirm box and drops the message of the last run.
  function edited(e) {
    if (!e.base && e.form) e.base = snapshot(e.form, e.status ? e.status.state : '');
    e.phase = 'idle';
    e.runNote = null;
    e.refusals = [];
  }

  // ---- What is on the card ----

  const serverList = e => (e.form && e.form.files ? e.form.files.list : []);
  const keptOf = e => serverList(e).filter(f => !e.removed.has(keyOf(f)));
  const editable = e => Boolean(!e.loading && !e.loadError && e.status && e.status.canEdit && e.form);

  // SPeCTRUM serves "a  b" back as "a b", so runs of whitespace don't count.
  const canonical = s => SubmissionClient.textToHtml(
    String(s).split(/\r\n|\r|\n/).map(line => line.replace(/\s+/g, ' ').trim()).join('\n'));
  const sameText = (a, b) => canonical(a) === canonical(b);

  const stampOf = form => new Map(form.fields).get('lastmodified') || '';
  // Plain text only: formatted text carries draft-area links whose number changes every time the form is opened.
  const contentOf = form => JSON.stringify([
    form.files ? form.files.list.map(f => JSON.stringify([f.filepath, f.filename, f.size])).sort() : null,
    form.text ? [form.text.editable, canonical(form.text.plain)] : null
  ]);
  const snapshot = (form, state) => ({
    state, stamp: stampOf(form), content: contentOf(form),
    files: new Map(form.files ? form.files.list.map(f => [keyOf(f), f.size]) : []), text: form.text ? form.text.plain : ''
  });
  // Before a first submission Moodle ignores its own stamp, so it proves nothing there.
  const moved = (base, form) => contentOf(form) !== base.content || (base.state !== 'new' && stampOf(form) !== base.stamp);

  const settled = a => { const age = Date.now() - a.at; return !(age >= 0 && age < SETTLE_MS); }; // a clock set back doesn't lock forever
  const locked = e => Boolean(e.attempt && !e.attempt.free);
  // A group where every member must submit: this student's part is in, others' are not.
  const waiting = e => Boolean(e.status && e.status.state === 'draft' && e.status.needs.length > 0 &&
    e.user && !e.status.needs.includes(e.user));

  function textChanged(e) {
    const text = e.form && e.form.text;
    return Boolean(text && text.editable && e.text !== null && !sameText(e.text, text.plain));
  }

  const dirty = e => Boolean(e.picked.length || e.removed.size || textChanged(e));

  function hasContent(e) {
    if (e.form.files) return keptOf(e).length + e.picked.length > 0;
    const text = e.text !== null ? e.text : (e.form.text ? e.form.text.plain : '');
    return Boolean(text.trim());
  }

  function ready(e) {
    return e.phase === 'idle' && !locked(e) && editable(e) && hasContent(e) && dirty(e) &&
      (e.form.statement === null || e.accepted);
  }

  // A draft already on SPeCTRUM with nothing changed: it is finished from its own box.
  const draftWaiting = e => Boolean(e.phase === 'idle' && !locked(e) && editable(e) && e.status.state === 'draft' &&
    !waiting(e) && !dirty(e) && hasContent(e));
  const canFinish = e => draftWaiting(e) && (!e.finish || e.finish.statement === null || e.finishAccepted);

  function check(area, kept, picked) {
    const ok = [];
    const refused = [];
    let count = kept.length;
    let total = kept.reduce((sum, f) => sum + f.size, 0);
    for (const p of picked) {
      const name = p.file.name;
      if (!SubmissionClient.typeAllowed(name, area.types)) {
        refused.push(msg('subRefType', { name, list: area.types.join(', ') }));
      } else if (area.maxBytes && p.file.size > area.maxBytes) {
        refused.push(msg('subRefSize', { name, s: size(area.maxBytes) }));
      } else if (area.maxFiles && count + 1 > area.maxFiles) {
        refused.push(msg('subRefCount', { name, n: area.maxFiles }));
      } else if (area.areaMaxBytes && total + p.file.size > area.areaMaxBytes) {
        refused.push(msg('subRefTotal', { name, s: size(area.areaMaxBytes) }));
      } else {
        ok.push(p);
        count++;
        total += p.file.size;
      }
    }
    return { ok, refused };
  }

  function addFiles(e, files) {
    if (e.phase === 'busy' || locked(e) || !files.length) return;
    edited(e);
    const picked = e.picked.concat(files.map(file => ({ file })));
    if (e.form && e.form.files) {
      const result = check(e.form.files, keptOf(e), picked);
      e.picked = result.ok;
      e.refusals = result.refused;
    } else {
      e.picked = picked;
    }
    paint(e);
  }

  function undoRemove(e, key) {
    e.removed.delete(key);
    const result = check(e.form.files, keptOf(e), e.picked);
    if (result.refused.length) {
      e.removed.add(key);
      e.refusals = result.refused;
    }
  }

  // Picks and remove marks are checked against the form SPeCTRUM has just served.
  function revalidate(e) {
    if (!e.form) return;
    const present = new Set(serverList(e).map(keyOf));
    e.removed = new Set([...e.removed].filter(k => present.has(k)));
    if (e.form.files) {
      const result = check(e.form.files, keptOf(e), e.picked);
      e.picked = result.ok;
      if (result.refused.length) e.refusals = result.refused;
    } else if (e.picked.length) {
      e.picked = [];
      e.refusals = [msg('subNoFiles')];
    }
  }

  function rowsOf(e) {
    const status = e.status;
    const onPage = new Map(((status && status.files) || []).map(f => [f.name, f]));
    const canChange = e.phase !== 'busy' && !locked(e);
    const rows = [];
    if (e.form && e.form.files) {
      for (const f of e.form.files.list) {
        const key = keyOf(f);
        const gone = e.removed.has(key);
        const page = onPage.get(f.filename);
        const extra = (page && page.timeText) || size(f.size);
        rows.push({
          key,
          gone,
          name: f.filename,
          url: f.url || (page && page.url) || '',
          sub: gone ? tx('subGoing') : [tx('subOn'), extra].filter(Boolean).join(' · '),
          action: canChange && editable(e) ? tx(gone ? 'subUndo' : 'subRemove') : ''
        });
      }
    } else {
      for (const f of onPage.values()) {
        rows.push({ name: f.name, url: f.url, sub: [tx('subOn'), f.timeText].filter(Boolean).join(' · '), action: '' });
      }
    }
    const names = SubmissionClient.uniqueNames(e.picked.map(p => p.file.name), keptOf(e).map(f => f.filename));
    e.picked.forEach((pick, i) => rows.push({
      pick,
      name: names[i],
      url: '',
      sub: [tx('subNew'), size(pick.file.size)].filter(Boolean).join(' · '),
      action: canChange ? tx('subRemove') : ''
    }));
    return rows;
  }

  function paintRows(e) {
    e.rows = rowsOf(e);
    const signature = JSON.stringify(e.rows.map(r => [r.name, r.sub, r.url, r.action, r.gone]));
    setHidden(e.ui.files, !e.rows.length);
    if (signature === e.signature) return;
    e.signature = signature;
    e.ui.files.textContent = '';
    for (const r of e.rows) {
      const row = el('div', r.gone ? 'du-submit-row gone' : 'du-submit-row', e.ui.files);
      el('span', '', row).textContent = '📄';
      const info = el('span', '', row);
      const name = el('b', '', info);
      if (r.url) {
        const link = el('a', '', name);
        link.href = r.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = r.name;
      } else {
        name.textContent = r.name;
      }
      el('small', '', info).textContent = r.sub;
      if (r.action) {
        const btn = el('button', 'x', row);
        btn.textContent = r.action;
        btn.setAttribute('aria-label', `${r.action} ${r.name}`);
      }
    }
  }

  function hintOf(area) {
    if (!area) return '';
    const parts = [];
    if (area.maxFiles) parts.push(tx('subMaxFiles', { n: area.maxFiles }));
    if (area.maxBytes) parts.push(tx('subPerFile', { s: size(area.maxBytes) }));
    if (area.areaMaxBytes) parts.push(tx('subTotal', { s: size(area.areaMaxBytes) }));
    if (area.types.length && area.types.every(x => x.startsWith('.'))) {
      parts.push(tx('subTypes', { list: area.types.join(', ') }));
    }
    return parts.join(' · ');
  }

  function notesOf(e) {
    const notes = e.refusals.slice();
    const err = e.loadError;
    const idle = e.phase !== 'busy' && !e.loading;
    const handedIn = err && (err.code === 'unsupported' || err.code === 'closed') &&
      e.statusRead && e.status.state === 'submitted';
    if (handedIn) notes.push(msg('subClosed'));
    else if (err) notes.push({ text: () => reasonOf(err), link: err.code !== 'login' });
    else if (e.status && !e.status.canEdit && !e.loading) {
      notes.push(e.status.elsewhere ? msg('subUnsupported', {}, true) : msg('subClosed'));
    }
    if (locked(e) && idle) notes.push(msg('subUnconfirmed', {}, true));
    if (e.differs) notes.push(msg('subDiffers', {}, true));
    if (e.changed) notes.push(...e.changed.notes);
    if (waiting(e)) notes.push(msg('subWaitingNote'));
    if (e.runNote) notes.push(e.runNote);
    if (e.phase === 'busy' && e.progress) notes.push(e.progress);
    if (e.form && e.form.text && !e.form.text.editable) notes.push(msg('subTextKept'));
    if (editable(e) && e.form.files && textChanged(e) && !keptOf(e).length && !e.picked.length) {
      notes.push(msg('subNeedFile'));
    }
    return notes;
  }

  function paintNotes(e) {
    let linked = false; // one "Open on SPeCTRUM" among the notes is enough
    const notes = notesOf(e).map((n) => {
      const link = Boolean(n.link) && !linked;
      linked = linked || link;
      return { text: n.text(), link };
    });
    const signature = JSON.stringify([notes, currentLang]);
    if (signature === e.noteSignature) return;
    e.noteSignature = signature;
    e.ui.notes.textContent = '';
    for (const n of notes) {
      const p = el('p', 'du-submit-note', e.ui.notes);
      p.textContent = n.text;
      if (n.link) {
        p.appendChild(document.createTextNode(' '));
        const link = el('a', '', p);
        link.href = SubmissionClient.pageUrl(e.cmid);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `${tx('openOnSpectrum')} ↗`;
      }
    }
  }

  function paintState(e) {
    const state = e.status ? e.status.state : '';
    let key = '';
    let cls = '';
    if (locked(e)) {
      const reading = e.phase === 'busy' || e.loading;
      key = reading ? 'subChecking' : 'subUnsure';
      cls = reading ? '' : 'draft';
    }
    else if (e.differs) { key = 'subNeedsCheck'; cls = 'draft'; }
    else if (waiting(e)) { key = 'subWaiting'; cls = 'draft'; }
    else if (state === 'submitted') { key = 'subDone'; cls = 'done'; }
    else if (state === 'draft') { key = 'subDraft'; cls = 'draft'; }
    else if (state === 'reopened') { key = 'subReopened'; cls = 'draft'; }
    else if (state === 'new') key = 'subNothing';
    else if (!e.loadError) key = 'subChecking';
    setText(e.ui.state, key ? tx(key) : '');
    e.ui.state.className = `du-submit-state ${cls}`.trim();
  }

  // What the student should know before handing in.
  function warnings(e) {
    const lines = [];
    if (e.item.dueMs !== null && e.item.dueMs < Date.now()) lines.push(tx('subLate'));
    if (e.status.isGroup) lines.push(tx('subGroup'));
    if (e.changed && e.changed.text && textChanged(e)) lines.push(tx('subAskReplace'));
    return lines;
  }

  function paint(e) {
    const ui = e.ui;
    const busy = e.phase === 'busy';
    const form = e.form;
    const open = editable(e);
    const lock = locked(e);
    setText(ui.title, tx('subTitle'));
    paintState(e);
    paintRows(e);

    const showDrop = e.phase === 'idle' && !lock && !e.loadError && (!e.status || e.status.canEdit) &&
      (!form || Boolean(form.files));
    setHidden(ui.drop, !showDrop);
    setText(ui.dropText, tx('subDrop'));
    setText(ui.choose, tx('subChoose'));
    const hint = showDrop && form ? hintOf(form.files) : '';
    setText(ui.hint, hint);
    setHidden(ui.hint, !hint);

    // While a write is out there is no status, and the typed text stays on screen.
    const showText = Boolean(form && form.text && form.text.editable &&
      (e.status ? e.status.canEdit : e.attempt));
    setHidden(ui.textWrap, !showText);
    setText(ui.textLabel, tx('subText'));
    if (showText) {
      const value = e.text !== null ? e.text : form.text.plain;
      if (ui.text.value !== value) ui.text.value = value;
      ui.text.readOnly = busy || e.loading || lock;
    }

    const statement = open && form.statement !== null && !draftWaiting(e) ? form.statement : '';
    setHidden(ui.statement, !statement);
    setText(ui.statementText, statement);
    ui.accept.checked = e.accepted;
    ui.accept.disabled = busy || lock;

    paintNotes(e);
    const code = e.loadError && e.loadError.code;
    setHidden(ui.signIn, code !== 'login');
    setText(ui.signIn, tx('subSignIn'));
    const again = lock && !busy && !e.loading;
    setHidden(ui.retry, !again && (!code || code === 'unsupported' || code === 'closed'));
    setText(ui.retry, tx(lock ? 'subCheckAgain' : 'subRetry'));

    const asking = e.phase === 'confirm' && open;
    setHidden(ui.ask, !asking);
    if (asking) {
      const n = form.files ? keptOf(e).length + e.picked.length : 0;
      const title = e.item.title;
      setText(ui.askTitle, n === 0 ? tx('subAskText', { title }) : tx(n === 1 ? 'subAskFile' : 'subAskFiles', { n, title }));
      const lines = [tx(n === 0 ? 'subAskNoteText' : 'subAskNote'), ...warnings(e)];
      setText(ui.askNote, lines.join(' '));
      setText(ui.yes, tx('subYes'));
      setText(ui.back, tx('subBack'));
    }

    const finishing = draftWaiting(e);
    setHidden(ui.finish, !finishing);
    if (finishing) {
      const note = warnings(e).join(' ');
      setText(ui.finishNote, note);
      setHidden(ui.finishNote, !note);
      const text = (e.finish && e.finish.statement) || '';
      setHidden(ui.finishCheck, !text);
      setText(ui.finishText, text);
      ui.finishAccept.checked = e.finishAccepted;
      const on = canFinish(e);
      ui.finishBtn.disabled = !on;
      ui.finishBtn.className = on ? 'du-btn du-btn-primary' : 'du-btn du-submit-off';
      setText(ui.finishBtn, tx('subFinish'));
    }

    const on = ready(e);
    ui.submit.disabled = !on;
    ui.submit.className = on ? 'du-btn du-btn-primary' : 'du-btn du-submit-off';
    setText(ui.submit, tx('subSubmit'));
    setHidden(ui.draft, !(open && e.status.state === 'draft'));
    ui.draft.disabled = !on;
    ui.draft.className = on ? 'du-btn' : 'du-btn du-submit-off';
    setText(ui.draft, tx('subSaveDraft'));
  }

  // ---- Loading ----

  // Returns the verdict on the open attempt, '' when there is none.
  async function load(e) {
    const seq = ++e.loadSeq;
    e.loading = true;
    e.loadError = null;
    e.statusRead = false; // e.status may be left from an earlier read
    if (e.phase === 'confirm') e.phase = 'idle';
    paint(e);
    try {
      const status = await SubmissionClient.readStatus(e.cmid);
      if (seq !== e.loadSeq) return '';
      e.status = status;
      e.statusRead = true;
      if (status.state !== 'submitted') unverify(e);
      paint(e);
      const form = status.canEdit ? await SubmissionClient.openForm(e.cmid) : null;
      if (seq !== e.loadSeq) return '';
      e.form = form;
      if (form) e.user = new Map(form.fields).get('userid') || '';
      if (e.runNote && e.runNote.login) e.runNote = null;
    } catch (err) {
      if (seq !== e.loadSeq) return '';
      console.warn('[SPeCTRUM Pro] submission status failed:', err);
      e.loadError = err;
      e.form = null;
    }
    e.loadedAt = Date.now();
    e.loading = false;
    const v = judge(e);
    rebase(e, v);
    revalidate(e);
    paint(e);
    return v;
  }

  // What is different on SPeCTRUM from what the edits were made against.
  function describe(base, form, stuck) {
    const now = new Map(form.files ? form.files.list.map(f => [keyOf(f), f.size]) : []);
    const names = [...new Set([...base.files.keys(), ...now.keys()])]
      .filter(k => base.files.get(k) !== now.get(k))
      .map(k => k.slice(k.indexOf('|') + 1));
    const text = Boolean(form.text && !sameText(base.text, form.text.plain));
    const notes = [msg('subChanged', {}, true)];
    if (names.length) notes.push(msg('subChangedFiles', { names: names.join(', ') }));
    if (text) {
      const chars = Array.from(form.text.plain);
      const shown = chars.length > 300 ? `${chars.slice(0, 300).join('')}…` : form.text.plain;
      notes.push(msg('subChangedText', { text: shown }));
    }
    if (stuck) notes.push(msg('subTextFixed'));
    return { text, notes };
  }

  // Moves the baseline only in the same paint that tells the student what changed.
  function rebase(e, v) {
    if (e.loadError) return;
    const { form, base } = e;
    const change = Boolean(base && form && moved(base, form));
    let dropped = false;
    if (change) {
      const now = new Map(serverList(e).map(f => [keyOf(f), f.size]));
      for (const key of [...e.removed]) {
        if (now.get(key) === base.files.get(key)) continue;
        e.removed.delete(key); // that is no longer the file the student marked
        if (now.has(key)) dropped = true;
      }
      if (e.text !== null && form.text && form.text.editable && sameText(e.text, form.text.plain)) e.text = null;
    }
    const stuck = Boolean(change && e.text !== null && !(form.text && form.text.editable));
    const edits = dirty(e);
    // The baseline moves below, so what changed is told here even when the verdict is 'differs'.
    if (change && (edits || dropped || stuck)) {
      e.changed = describe(base, form, stuck);
      if (v !== 'differs') e.differs = false;
    } else if (v !== 'differs' && !edits) {
      e.changed = null;
      e.differs = false;
    }
    if (form) e.base = edits ? (change || !base ? snapshot(form, e.status.state) : base) : null;
  }

  const visible = e => e.node.isConnected && e.node.getClientRects().length > 0;

  // Waits a moment so that clicking quickly through rows asks SPeCTRUM once.
  function scheduleLoad(e) {
    if (timerFor === e) return;
    clearTimeout(loadTimer);
    timerFor = e;
    loadTimer = setTimeout(() => {
      timerFor = null;
      if (e.phase !== 'busy' && !e.loading && visible(e)) load(e);
    }, SELECT_MS);
  }

  // ---- Submitting ----

  function progress(e, key, params) {
    e.progress = msg(key, params);
    paint(e);
  }

  // True when the status page lists every expected file and none that was removed.
  function listed(status, expected, gone) {
    const names = new Set(status.files.map(f => f.name));
    return expected.every(n => names.has(n)) && !gone.some(n => names.has(n));
  }

  const atSize = (form, p) => Boolean(form && form.files &&
    form.files.list.some(f => f.filename === p.sent && f.size === p.file.size));

  // 'open': not known yet. 'absent': it did not arrive. 'differs': SPeCTRUM holds something else.
  function verdict(e) {
    const { attempt: a, status, form } = e;
    // A form this card can't use stays that way, so it must not hold the lock: the status page decides.
    const noForm = e.loadError && (e.loadError.code === 'unsupported' || e.loadError.code === 'closed');
    if (!e.statusRead || !status || (e.loadError && !noForm)) return 'open';
    const over = a.reply === 'login' || settled(a);
    const names = listed(status, a.expected, a.gone);
    if (a.kind === 'confirm') {
      if (status.state === 'submitted') return names ? 'submitted' : 'differs';
      if (waiting(e)) return 'waiting';
      if (status.state !== 'draft') return 'differs';
      if (a.reply === 'refused') return 'refused';
      return over ? 'absent' : 'open';
    }
    const done = waiting(e) ? 'waiting' : (['submitted', 'draft'].includes(status.state) ? status.state : '');
    if (!form) { // no longer editable: only the status page can tell
      const proven = a.reply === 'ok' || (a.text === null && a.picks.every(p => !a.had.includes(p.sent)));
      return done && names && proven ? done : (over ? 'differs' : 'open');
    }
    if (status.state === a.base.state && !moved(a.base, form)) { // SPeCTRUM still holds what it held
      const twin = a.picks.some(p => p.twin); // same name and size as the file it replaces: can't be told apart
      if (a.reply === 'refused') return twin ? 'differs' : 'refused';
      return over ? (twin ? 'differs' : 'absent') : 'open';
    }
    const text = a.text === null || Boolean(form.text && sameText(form.text.plain, a.text));
    // An answered save is taken by name, because SPeCTRUM may store another size. A lost one needs the size too.
    const files = a.reply === 'ok' || a.picks.every(p => !p.twin && atSize(form, p));
    return done && names && text && files ? done : 'differs';
  }

  function judge(e) {
    const a = e.attempt;
    if (!a) return '';
    const v = verdict(e);
    if (v === 'open') return v;
    if (v === 'absent') {
      // Unlocked, but still remembered, so a late landing is recognised.
      if (!a.free) {
        a.free = true;
        claim(e, a.kind === 'save' ? 'notThere' : 'draftNotThere');
      }
      return v;
    }
    if (v === 'differs' && e.loadError) {
      if (a.free) return '';
      a.free = true;
      e.differs = true;
      return v;
    }
    e.attempt = null;
    if (a.free) e.runNote = null; // "didn't reach" is no longer true
    if (v === 'refused') {
      a.picks.forEach(p => { delete p.sent; delete p.twin; });
      claim(e, a.kind === 'save' ? 'nothing' : 'draftOnly', a.err);
      return v;
    }
    if (v === 'differs') {
      e.picked = e.picked.filter(p => !(a.picks.includes(p) && !p.twin && atSize(e.form, p)));
      if (a.free) return ''; // by now an ordinary change
      e.differs = true;
      return v;
    }
    // Only what this attempt sent is done with; anything added since stays.
    e.picked = e.picked.filter(p => !a.picks.includes(p));
    a.removed.forEach(key => e.removed.delete(key));
    if (a.text !== null && e.text === a.text) e.text = null;
    e.accepted = false;
    claim(e, v, a.err);
    return v;
  }

  // The only place that words the outcome of a run.
  function claim(e, what, err) {
    if (what === 'submitted') {
      e.runNote = null;
      succeed(e);
      return;
    }
    if (what === 'draft') {
      e.runNote = msg('subDraftSaved');
      return;
    }
    if (what === 'waiting') {
      e.runNote = null;
      e.finish = null;
      e.finishAccepted = false;
      return;
    }
    if (what === 'notThere') {
      e.runNote = msg('subNotThere', {}, true);
      return;
    }
    const absent = what === 'draftNotThere';
    const why = () => {
      if (absent) return tx('subNotThere');
      return err.code === 'unknown-result' ? tx('subError') : reasonOf(err);
    };
    let text = why;
    if (what === 'nothing') text = () => tx('subNotSent', { reason: why() });
    if (what === 'draftOnly' || absent) text = () => tx('subDraftOnly', { reason: why() });
    e.runNote = {
      text,
      link: absent || (err instanceof Stop ? err.note.link : true),
      login: !absent && err.code === 'login'
    };
  }

  function begin(e) {
    e.phase = 'busy';
    e.loadSeq++;
    e.loading = false;
    e.runNote = null;
    e.refusals = [];
    e.progress = null;
    pinnedId = e.item.id;
  }

  function mark(a, statusText = DONE_TEXT) {
    const timing = calculateAssignmentTiming(a.dueDateStr, statusText, new Date(), a.courseName);
    delete timing.dueDate;
    Object.assign(a, timing, { statusText });
  }

  // SPeCTRUM no longer says submitted (removed there): stop re-applying it and take back what was re-applied.
  function unverify(e) {
    if (!verified.delete(e.cmid)) return;
    let changed = false;
    for (const a of assignmentsData) {
      if (SubmissionClient.cmidOf(a) !== e.cmid || a.statusText !== DONE_TEXT) continue;
      mark(a, '');
      changed = true;
    }
    if (!changed) return;
    popupDebounceSaveCache();
    renderViews();
  }

  function renderViews() {
    renderDueView();
    if (typeof renderAllActivities === 'function') {
      try { renderAllActivities(); } catch (err) { console.warn('[SPeCTRUM Pro] activities render failed:', err); }
    }
  }

  function succeed(e) {
    e.phase = 'idle';
    e.finish = null;
    e.finishAccepted = false;
    verified.set(e.cmid, Date.now());
    pinnedId = e.item.id;
    // Sync may have replaced the array, so the item is looked up again.
    for (const a of assignmentsData) {
      if (SubmissionClient.cmidOf(a) === e.cmid) mark(a);
    }
    popupDebounceSaveCache();
    renderViews();
  }

  // The only sender of a save or a confirm. It never sends twice, and a failed POST doesn't throw: what
  // happened is read from SPeCTRUM.
  // attempt: { kind:'save'|'confirm', base: snapshot posted against (save only), expected:[names], gone:[names],
  //            had:[names on SPeCTRUM before], picks:[pick], removed:[keys], text: typed text or null }
  async function send(e, attempt, post) {
    const a = e.attempt = { ...attempt, reply: 'lost', err: null, free: false, at: Date.now() };
    e.status = null; // what SPeCTRUM said before this write proves nothing any more
    e.changed = null; // nor do the notes about it; a run that stops before here keeps them
    e.differs = false;
    paint(e); // so the old label is gone before the POST leaves
    try {
      await post();
      a.reply = 'ok';
    } catch (err) {
      a.err = err;
      if (err && err.code === 'server') a.reply = 'refused'; // the form itself came back
      else if (err && err.code === 'login') a.reply = 'login'; // the login page answered: the write never ran
      console.warn('[SPeCTRUM Pro] submission write not acknowledged:', err);
    }
    a.at = Date.now();
    const v = await load(e);
    if (a.reply === 'refused' && (v === 'open' || v === 'differs')) claim(e, 'reason', a.err);
    return v;
  }

  // A run that ended before its POST.
  async function stopped(e, kind, err, was) {
    console.warn('[SPeCTRUM Pro] submission stopped:', err);
    if (kind === 'confirm') await load(e);
    else if (err.code === 'login') e.loadError = err;
    e.phase = 'idle';
    const state = e.status ? e.status.state : '';
    // With an earlier save unresolved or found different, "Nothing was submitted" would mislead.
    const meanwhile = state === 'submitted' && was !== 'submitted'; // handed in from somewhere else
    if (kind === 'save') claim(e, e.attempt || e.differs || meanwhile ? 'reason' : 'nothing', err);
    else if (state !== 'submitted') claim(e, !e.attempt && state === 'draft' ? 'draftOnly' : 'reason', err);
    paint(e);
  }

  async function run(e, draftOnly) {
    const snap = {
      picked: e.picked.slice(),
      removed: new Set(e.removed),
      text: e.text,
      accepted: e.accepted,
      changed: textChanged(e)
    };
    const cmid = e.cmid;
    const base = e.base = e.base || snapshot(e.form, e.status.state);
    let fresh, list, drop, kept, stored;
    begin(e);
    e.finish = null;
    e.finishAccepted = false;
    paint(e);
    try {
      try {
        fresh = await SubmissionClient.openForm(cmid);
      } catch (err) {
        if (err.code === 'server' || err.code === 'closed') await load(e);
        throw err;
      }
      // Someone else (a teammate, or SPeCTRUM in another tab, or a late save of ours) got there first:
      // show it and send nothing.
      if (moved(base, fresh)) {
        await load(e);
        e.phase = 'idle';
        paint(e);
        return;
      }
      e.form = fresh;
      list = fresh.files ? fresh.files.list : [];
      if (fresh.statement !== null && !snap.accepted) throw new Stop(msg('subStatement'));
      if (!fresh.files && snap.picked.length) throw new Stop(msg('subNoFiles'));
      drop = list.filter(f => snap.removed.has(keyOf(f)));
      kept = list.filter(f => !snap.removed.has(keyOf(f)));
      if (fresh.files) {
        const refused = check(fresh.files, kept, snap.picked).refused;
        if (refused.length) throw new Stop(refused[0]);
        if (!kept.length && !snap.picked.length) throw new Stop(msg('subNeedFile'));
      }

      for (const f of drop) {
        progress(e, 'subRemoving');
        await SubmissionClient.removeDraftFile(fresh, f);
      }
      const names = SubmissionClient.uniqueNames(snap.picked.map(p => p.file.name), kept.map(f => f.filename));
      stored = [];
      for (let i = 0; i < snap.picked.length; i++) {
        progress(e, 'subUploading', { i: i + 1, n: snap.picked.length });
        stored.push(await SubmissionClient.uploadFile(fresh, snap.picked[i].file, names[i]));
      }
    } catch (err) {
      await stopped(e, 'save', err, base.state);
      return;
    }

    progress(e, 'subSaving');
    snap.picked.forEach((p, i) => {
      p.sent = stored[i];
      p.twin = drop.some(f => f.filename === stored[i] && f.size === p.file.size);
    });
    const expected = kept.map(f => f.filename).concat(stored);
    const gone = drop.map(f => f.filename).filter(n => !expected.includes(n));
    let answered = false;
    const v = await send(e, {
      kind: 'save', base, expected, gone, had: list.map(f => f.filename),
      picks: snap.picked, removed: drop.map(keyOf), text: snap.changed ? snap.text : null
    }, async () => {
      await SubmissionClient.save(cmid, fresh, {
        textHtml: snap.changed ? SubmissionClient.textToHtml(snap.text) : undefined,
        accepted: snap.accepted
      });
      answered = true;
    });
    // A draft found after a lost reply is left for the student to submit.
    if (v === 'draft' && answered && !draftOnly) {
      e.runNote = null;
      await confirmDraft(e, expected, gone);
    } else {
      e.phase = 'idle';
      paint(e);
    }
  }

  // The second step when drafts are on. Stops at a statement until it has been ticked.
  async function confirmDraft(e, expected, gone) {
    const cmid = e.cmid;
    let conf;
    try {
      progress(e, 'subConfirming');
      conf = await SubmissionClient.openConfirm(cmid);
    } catch (err) {
      await stopped(e, 'confirm', err);
      return;
    }
    if (conf.statement !== null && !e.finishAccepted) {
      e.finish = conf;
    } else {
      const attempt = { kind: 'confirm', base: null, expected, gone, had: expected, picks: [], removed: [], text: null };
      const v = await send(e, attempt, () => SubmissionClient.confirm(cmid, conf, e.finishAccepted));
      if (v === 'open' || v === 'absent') {
        e.finish = null;
        e.finishAccepted = false;
      }
    }
    e.phase = 'idle';
    paint(e);
  }

  async function finishDraft(e) {
    const shown = snapshot(e.form, e.status.state);
    begin(e);
    paint(e);
    // Look before confirming: the draft may have changed, or an earlier confirm may have landed.
    const v = await load(e);
    if (v === 'submitted' || v === 'waiting' || waiting(e) || e.loadError || !e.status || e.status.state !== 'draft') {
      e.phase = 'idle';
      paint(e);
      return;
    }
    e.runNote = null;
    if (!e.form || moved(shown, e.form)) {
      // What would be submitted isn't what was on the card: show it first.
      e.finish = null;
      e.finishAccepted = false;
      e.runNote = msg('subChanged', {}, true);
      e.phase = 'idle';
      paint(e);
      return;
    }
    await confirmDraft(e, serverList(e).map(f => f.filename), []);
  }

  // ---- Used by due-view.js ----

  function entryFor(cmid) {
    let e = entries.get(cmid);
    if (e) return e;
    e = {
      cmid, item: null, rows: [], signature: '', noteSignature: '',
      status: null, form: null, loading: false, loadError: null, loadedAt: 0, loadSeq: 0,
      phase: 'idle', progress: null, attempt: null, runNote: null, refusals: [], finish: null, finishAccepted: false,
      picked: [], removed: new Set(), text: null, accepted: false,
      base: null, changed: null, differs: false, statusRead: false, user: ''
    };
    build(e);
    entries.set(cmid, e);
    return e;
  }

  function mount(slot, item) {
    const cmid = SubmissionClient.cmidOf(item.src);
    if (!cmid) return;
    if (pinnedId !== null && pinnedId !== item.id) pinnedId = null;
    const e = entryFor(cmid);
    e.item = item;
    const attached = e.node.parentNode !== slot;
    if (attached) {
      slot.textContent = '';
      slot.appendChild(e.node);
    }
    paint(e);
    const focus = savedFocus;
    savedFocus = null;
    if (attached && focus && focus.entry === e && e.node.contains(focus.el)) {
      focus.el.focus({ preventScroll: true });
      if (focus.el === e.ui.text) e.ui.text.setSelectionRange(focus.start, focus.end);
    }
    if (e.phase !== 'idle' || e.loading) return;
    const stale = attached && (e.loadError || Date.now() - e.loadedAt > REUSE_MS);
    // A locked card that was last read too early is read once more, so it settles by itself.
    const due = locked(e) && settled(e.attempt) && e.loadedAt - e.attempt.at < SETTLE_MS;
    if (!e.loadedAt || stale || due) scheduleLoad(e);
  }

  // Called before the detail pane is rebuilt, which would drop focus inside the card.
  function captureFocus() {
    const active = document.activeElement;
    savedFocus = null;
    for (const e of entries.values()) {
      if (!e.node.contains(active)) continue;
      savedFocus = { entry: e, el: active, start: active.selectionStart, end: active.selectionEnd };
    }
  }

  // The selected item stays open after its submission, even if it moved to a collapsed section.
  const holds = id => pinnedId === id;

  // A sync that started before the submission can write "not submitted" back for a while.
  function reapply() {
    if (!verified.size) return;
    let changed = false;
    for (const a of assignmentsData) {
      if (!a || a.isSubmitted) continue;
      const at = verified.get(SubmissionClient.cmidOf(a));
      if (!at || Date.now() - at > REAPPLY_MS) continue;
      mark(a);
      changed = true;
    }
    if (changed) popupDebounceSaveCache();
  }

  window.addEventListener('beforeunload', (ev) => {
    if (![...entries.values()].some(e => e.phase === 'busy')) return;
    ev.preventDefault();
    ev.returnValue = '';
  });

  // Coming back from signing in on SPeCTRUM.
  window.addEventListener('focus', () => {
    for (const e of entries.values()) {
      if (e.loadError && e.loadError.code === 'login' && e.phase !== 'busy' && visible(e)) load(e);
    }
  });

  return { mount, captureFocus, holds, reapply };
})();
