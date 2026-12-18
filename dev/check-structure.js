// dev/check-structure.js - structure checker for the SPeCTRUM Pro extension.
//
// Run: npm run check   (this script, then node dev/function-index.js --check)
// Enforces the rules in AGENTS.md: file placement, naming, size, "every file is loaded",
// parseable plain scripts, no duplicate globals, memory-graph.json and the MEMORY_GRAPH.md
// folder map. Every violation prints one line:
//     FAIL [rule-id] <repo-relative path>: <what is wrong>. Fix: <what to do>
// Exit 0 = all rules pass, 1 = at least one violation, 2 = the checker itself crashed.
//
// acorn resolution: require('acorn') first, then the ACORN_PATH environment variable
// (path to an acorn module directory), same as dev/function-index.js.

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// ---------------------------------------------------------------------------------------------
// Constants. Changing anything in this block needs the repo owner's approval (AGENTS.md).
// ---------------------------------------------------------------------------------------------

const MAX_LINES = 2000;

// Files allowed in the closed popup/ folders (paths relative to spectrum_extension/).
const POPUP_ALLOWED = new Set([
  'popup/popup.html',
  'popup/popup.js',
  'popup/pptx_viewer.html',
  'popup/pptx_viewer.js',
  'popup/theme-init.js',
  'popup/modules/utils.js',
  'popup/modules/timetable.js',
  'popup/modules/materials.js',
  'popup/modules/liquid-glass.js'
]);

// HTML pages allowed under backend/ (paths relative to spectrum_extension/). Approved by the repo
// owner 2026-12-17: the Chrome offscreen document that parses pages for the background work check.
const OFFSCREEN_PAGES = new Set(['backend/work-check/work-check.html']);

const AREA_ROOTS = ['frontend', 'backend'];
const ALLOWED_EXTS = new Set(['.js', '.css', '.woff2', '.png', '.svg']);
const SCRATCH_TOKENS = new Set(['copy', 'backup', 'temp', 'tmp', 'draft', 'scratch']);
const SCRATCH_EXT = /\.(bak|old|orig|tmp|swp)$/i;
const SCRATCH_WHOLE_STEM = /^(new|old|test|fix|untitled)[-_]?\d*$/;
const SCRATCH_SUFFIX_STEM = /^.+[-_](old|new|copy|bak)\d*$/;
const SIZE_EXEMPT = new Set(['popup/popup.html']);
const EDGE_TYPES = new Set(['includes', 'calls', 'message', 'storage']);

// Pre-existing on 2026-12-01; do not add to this list.
// Each entry: { name, files: [paths relative to spectrum_extension/] }. It only suppresses a
// duplicate when the set of files involved matches exactly.
const KNOWN_DUPLICATES = [
  {
    name: 'coursesData',
    files: ['frontend/core/state.js', 'frontend/materials/materials-tree.js']
  },
  {
    name: 'isScanningMaterials',
    files: ['frontend/core/state.js', 'frontend/materials/materials-tree.js']
  },
  {
    name: 'isSyncOverlayDismissed',
    files: [
      'frontend/core/state.js',
      'frontend/materials/materials-tree.js',
      'frontend/core/diagnostics-and-rescan.js',
      'backend/sync/refresh.js',
      'frontend/boot/popup-boot-1.js',
      'frontend/boot/popup-boot-6.js'
    ]
  },
  {
    name: 'normalizeMidnightDeadline',
    files: ['backend/fetchers/date-parsing.js', 'frontend/boot/popup-boot-6.js']
  }
];

// ---------------------------------------------------------------------------------------------

const ROOT = path.resolve(__dirname, '..');
const EXT_NAME = 'spectrum_extension';
const EXT = path.join(ROOT, EXT_NAME);

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const STYLE_CSS = /^\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.css$/;

const failures = [];
const seenFailures = new Set();

function fail(rule, relPath, what, fix) {
  const line = 'FAIL [' + rule + '] ' + relPath + ': ' + what + '. Fix: ' + fix;
  if (seenFailures.has(line)) return;
  seenFailures.add(line);
  failures.push(line);
}

// Repo-relative display path for a path relative to spectrum_extension/.
function extPath(rel) { return EXT_NAME + '/' + rel; }

function loadAcorn() {
  try { return require('acorn'); } catch (e) { /* fall through to ACORN_PATH */ }
  const p = process.env.ACORN_PATH;
  if (!p) {
    throw new Error('acorn not found: require("acorn") failed and ACORN_PATH is not set. Run: npm install');
  }
  return require(p);
}

// ---------------------------------------------------------------------------------------------
// Repo access. With CHECK_STAGED=1 (the pre-commit hook) every file list, existence test and
// file read comes from the git index, so the checker sees what is being committed, not the
// working tree. Without it, the working tree plus untracked files is used.
// ---------------------------------------------------------------------------------------------

const STAGED = process.env.CHECK_STAGED === '1';

function git(args) {
  return execFileSync('git', args, {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024
  });
}

let stagedPathsCache = null;

// Set of every path in the git index (repo-relative, forward slashes).
function stagedPaths() {
  if (!stagedPathsCache) {
    let raw;
    try {
      raw = git(['ls-files', '-z', '--cached']);
    } catch (e) {
      throw new Error('CHECK_STAGED=1 needs git to read the index, but git failed (' +
        String(e && e.message ? e.message : e).split('\n')[0] + ')');
    }
    stagedPathsCache = new Set(raw.split('\0').filter(Boolean).map((p) => p.replace(/\\/g, '/')));
  }
  return stagedPathsCache;
}

// Reads a repo-relative file as utf8. Staged mode reads the index; a path not in the index
// throws an error with code ENOENT, like a missing file would.
function readRepoFile(repoRel) {
  if (!STAGED) return fs.readFileSync(path.join(ROOT, repoRel), 'utf8');
  if (!stagedPaths().has(repoRel)) {
    const err = new Error('not in the git index: ' + repoRel);
    err.code = 'ENOENT';
    throw err;
  }
  return git(['show', ':' + repoRel]);
}

function repoFileExists(repoRel) {
  if (STAGED) return stagedPaths().has(repoRel);
  try { return fs.statSync(path.join(ROOT, repoRel)).isFile(); } catch (e) { return false; }
}

function repoDirExists(repoRel) {
  const dir = repoRel.replace(/\/+$/, '');
  if (STAGED) {
    const prefix = dir + '/';
    for (const p of stagedPaths()) if (p.startsWith(prefix)) return true;
    return false;
  }
  try { return fs.statSync(path.join(ROOT, dir)).isDirectory(); } catch (e) { return false; }
}

// File or folder (a folder is anything some path lives under).
function repoPathExists(repoRel) {
  return repoFileExists(repoRel.replace(/\/+$/, '')) || repoDirExists(repoRel);
}

// ---------------------------------------------------------------------------------------------
// File list
// ---------------------------------------------------------------------------------------------

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(path.relative(EXT, full).split(path.sep).join('/'));
  }
}

// Returns paths relative to spectrum_extension/, forward slashes, sorted, existing files only.
function listFiles() {
  if (STAGED) {
    const prefix = EXT_NAME + '/';
    return [...stagedPaths()].filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length)).sort();
  }
  let rels = null;
  try {
    const raw = execFileSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', EXT_NAME],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
    rels = raw.split('\0').filter(Boolean)
      .map((p) => p.replace(/\\/g, '/'))
      .filter((p) => p.startsWith(EXT_NAME + '/'))
      .map((p) => p.slice(EXT_NAME.length + 1));
  } catch (e) {
    rels = null;
  }
  if (rels === null) {
    rels = [];
    if (fs.existsSync(EXT)) walk(EXT, rels);
  }
  const out = [];
  for (const rel of new Set(rels)) {
    try {
      if (fs.statSync(path.join(EXT, rel)).isFile()) out.push(rel);
    } catch (e) { /* deleted on disk: skip */ }
  }
  return out.sort();
}

function readText(rel) {
  return readRepoFile(EXT_NAME + '/' + rel);
}

function inLibs(rel) { return rel.startsWith('libs/'); }

// ---------------------------------------------------------------------------------------------
// Rules a, b, c, d: placement, naming, scratch, size
// ---------------------------------------------------------------------------------------------

function checkPlacementAndNaming(files) {
  const badFolders = new Set();
  for (const rel of files) {
    const parts = rel.split('/');
    const base = parts[parts.length - 1];
    const top = parts[0];

    // a. placement
    let placed = false;
    if (rel === 'manifest.json') placed = true;
    else if (top === 'icons' || top === 'libs') placed = parts.length > 1;
    else if (top === 'popup') {
      placed = POPUP_ALLOWED.has(rel);
      if (!placed) {
        fail('placement', extPath(rel), 'file is not allowed in popup/ or popup/modules/',
          'popup/ and popup/modules/ are closed; put new code under frontend/<area>/ or backend/<area>/ (AGENTS.md)');
      }
      continue;
    } else if (AREA_ROOTS.includes(top)) {
      placed = parts.length >= 3;
    }
    if (!placed) {
      fail('placement', extPath(rel), 'file is outside the allowed folders',
        'move it under frontend/<area>/ or backend/<area>/ (AGENTS.md "Where new code goes")');
    }

    // b. naming (frontend/ and backend/ only)
    if (AREA_ROOTS.includes(top) && parts.length >= 2) {
      const ext = path.posix.extname(base);
      const stem = ext ? base.slice(0, -ext.length) : base;
      if (!ALLOWED_EXTS.has(ext) && !OFFSCREEN_PAGES.has(rel)) {
        fail('naming', extPath(rel), 'extension "' + ext + '" is not allowed under ' + top + '/ (allowed: ' +
          [...ALLOWED_EXTS].join(' ') + ')', 'rename it or delete it (AGENTS.md rule 4)');
      } else if (parts[0] === 'frontend' && parts[1] === 'styles' && ext === '.css') {
        if (!STYLE_CSS.test(base)) {
          fail('naming', extPath(rel), 'stylesheet name must look like NN-name.css (two digits, then lowercase words joined by -)',
            'rename it, e.g. 36-my-feature.css; NN is the load order (AGENTS.md rule 4)');
        }
      } else if (!KEBAB.test(stem)) {
        fail('naming', extPath(rel), 'file name must be lowercase words joined by - (no capitals, _, spaces or dots)',
          'rename it, e.g. course-filters.js (AGENTS.md rule 4)');
      }
      for (let i = 1; i < parts.length - 1; i++) {
        const folder = parts.slice(0, i + 1).join('/');
        if (!KEBAB.test(parts[i]) && !badFolders.has(folder)) {
          badFolders.add(folder);
          fail('naming', extPath(folder + '/'), 'folder name must be lowercase words joined by -',
            'rename the folder, e.g. my-feature (AGENTS.md rule 4)');
        }
      }
    }

    // c. scratch (outside libs/ and icons/)
    if (top !== 'libs' && top !== 'icons') {
      const ext = path.posix.extname(base);
      const stem = ext ? base.slice(0, -ext.length) : base;
      const lowerStem = stem.toLowerCase();
      const badToken = lowerStem.split(/[-_.]+/).filter(Boolean).find((t) => SCRATCH_TOKENS.has(t));
      const scratchStem = SCRATCH_WHOLE_STEM.test(lowerStem) || SCRATCH_SUFFIX_STEM.test(lowerStem);
      if (SCRATCH_EXT.test(base) || badToken || scratchStem) {
        fail('scratch', extPath(rel), 'looks like a backup or scratch file' +
          (badToken ? ' (name contains "' + badToken + '")' : (scratchStem ? ' (name "' + stem + '" is a scratch-style name)' : '')),
          'delete it (git history keeps old versions) or give it a name that says what it holds (AGENTS.md rule 9)');
      }
    }
  }
}

function countLines(text) {
  if (text.length === 0) return 0;
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines.length;
}

function checkSize(files) {
  for (const rel of files) {
    if (inLibs(rel) || SIZE_EXEMPT.has(rel)) continue;
    if (!/\.(js|css|html)$/.test(rel)) continue;
    const n = countLines(readText(rel));
    if (n > MAX_LINES) {
      fail('size', extPath(rel), n + ' lines (limit ' + MAX_LINES + ')',
        'split it: start a new file next to it named for what it holds');
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Rule e: loaded / missing-ref
// ---------------------------------------------------------------------------------------------

function stripComments(html) { return html.replace(/<!--[\s\S]*?-->/g, ''); }

function attr(tag, name) {
  const re = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
  const m = re.exec(tag);
  if (!m) return null;
  return m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3]);
}

function isExternal(ref) {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref);
}

// Returns [{ kind: 'script'|'link', ref, resolved }] in tag order. resolved is relative to
// spectrum_extension/ (may start with ".." when it escapes).
function htmlRefs(htmlRel) {
  const html = stripComments(readText(htmlRel));
  const dir = path.posix.dirname(htmlRel);
  const out = [];
  const tagRe = /<(script|link)\b[^>]*>/gi;
  let m;
  while ((m = tagRe.exec(html))) {
    const tag = m[0];
    const kind = m[1].toLowerCase();
    let ref;
    if (kind === 'script') {
      ref = attr(tag, 'src');
    } else {
      const rel = attr(tag, 'rel');
      if (!rel || !/(?:^|\s)stylesheet(?:\s|$)/i.test(rel)) continue;
      ref = attr(tag, 'href');
    }
    if (!ref || isExternal(ref)) continue;
    ref = ref.replace(/[?#].*$/, '');
    if (!ref) continue;
    const resolved = ref.startsWith('/')
      ? path.posix.normalize(ref.slice(1))
      : path.posix.normalize(path.posix.join(dir, ref));
    out.push({ kind: kind, ref: ref, resolved: resolved });
  }
  return out;
}

function existsInExt(rel) {
  if (rel.startsWith('..')) return false;
  return repoFileExists(EXT_NAME + '/' + rel);
}

// Returns { pages: { 'popup/popup.html': [script resolved paths in order], ... }, loaded: Set }
function checkLoaded(files) {
  const loaded = new Set();
  const pages = {};

  for (const htmlRel of ['popup/popup.html', 'popup/pptx_viewer.html', ...OFFSCREEN_PAGES]) {
    if (!files.includes(htmlRel)) {
      fail('missing-ref', extPath(htmlRel), 'page not found', 'restore it; it loads the extension scripts and stylesheets');
      continue;
    }
    pages[htmlRel] = [];
    for (const r of htmlRefs(htmlRel)) {
      const tagText = r.kind === 'script' ? '<script src="' + r.ref + '">' : '<link href="' + r.ref + '">';
      if (!existsInExt(r.resolved)) {
        fail('missing-ref', extPath(htmlRel), tagText + ' points at a missing file (' + extPath(r.resolved) + ')',
          'create the file or remove the tag');
        continue;
      }
      loaded.add(r.resolved);
      if (r.kind === 'script') pages[htmlRel].push(r.resolved);
    }
  }

  // manifest.json
  const manifestRel = 'manifest.json';
  let manifest = null;
  try {
    manifest = JSON.parse(readText(manifestRel));
  } catch (e) {
    fail('parse', extPath(manifestRel), 'cannot read or parse manifest.json (' + e.message + ')', 'restore valid JSON');
  }
  if (manifest) {
    const refs = [];
    if (manifest.background && typeof manifest.background.service_worker === 'string') {
      refs.push({ label: 'background.service_worker', ref: manifest.background.service_worker });
    }
    for (const cs of Array.isArray(manifest.content_scripts) ? manifest.content_scripts : []) {
      for (const j of Array.isArray(cs.js) ? cs.js : []) refs.push({ label: 'content_scripts js', ref: j });
      for (const c of Array.isArray(cs.css) ? cs.css : []) refs.push({ label: 'content_scripts css', ref: c });
    }
    for (const r of refs) {
      const resolved = path.posix.normalize(String(r.ref).replace(/^\/+/, ''));
      if (!existsInExt(resolved)) {
        fail('missing-ref', extPath(manifestRel), r.label + ' "' + r.ref + '" points at a missing file',
          'create the file or fix the path in manifest.json');
      } else {
        loaded.add(resolved);
      }
    }

    // Scripts the service worker pulls in with importScripts('x.js'). Approved by the repo owner 2026-12-18:
    // they count as loaded, and share one global scope with the worker, so duplicate names are checked.
    const sw = manifest.background && typeof manifest.background.service_worker === 'string'
      ? path.posix.normalize(manifest.background.service_worker.replace(/^\/+/, ''))
      : '';
    if (sw && existsInExt(sw)) {
      const swDir = path.posix.dirname(sw);
      const swPage = [sw];
      let swAst = null;
      try {
        swAst = loadAcorn().parse(readText(sw), { ecmaVersion: 'latest', sourceType: 'script' });
      } catch (e) {
        swAst = null; // unparseable files are reported by the parse check
      }
      // Real importScripts('x.js') calls only: comments and strings never count.
      const swImports = [];
      (function walk(node) {
        if (!node || typeof node.type !== 'string') return;
        if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'importScripts') {
          for (const a of node.arguments) {
            if (a.type === 'Literal' && typeof a.value === 'string') swImports.push(a.value);
          }
        }
        for (const k of Object.keys(node)) {
          const v = node[k];
          if (Array.isArray(v)) v.forEach(walk);
          else if (v && typeof v.type === 'string') walk(v);
        }
      })(swAst);
      for (const spec of swImports) {
        const resolved = path.posix.normalize(path.posix.join(swDir, spec));
        if (!existsInExt(resolved)) {
          fail('missing-ref', extPath(sw), 'importScripts("' + spec + '") points at a missing file (' + extPath(resolved) + ')',
            'create the file or fix the path');
          continue;
        }
        loaded.add(resolved);
        swPage.push(resolved);
      }
      pages['manifest.json (service worker)'] = swPage;
    }
  }

  for (const rel of files) {
    if (inLibs(rel) || !/\.(js|css)$/.test(rel)) continue;
    if (!loaded.has(rel)) {
      fail('loaded', extPath(rel), 'nothing loads this file (not in popup.html, pptx_viewer.html, an offscreen page or manifest.json)',
        'add a <script>/<link> tag for it in popup/popup.html after the other files of its folder, or delete it');
    }
  }
  return { pages: pages, loaded: loaded };
}

// ---------------------------------------------------------------------------------------------
// Rule f: parse
// ---------------------------------------------------------------------------------------------

function checkParse(acorn, files) {
  const asts = new Map();
  for (const rel of files) {
    if (inLibs(rel) || !rel.endsWith('.js')) continue;
    try {
      asts.set(rel, acorn.parse(readText(rel), { ecmaVersion: 'latest', sourceType: 'script', locations: true }));
    } catch (e) {
      const line = e.loc ? e.loc.line : '?';
      fail('parse', extPath(rel), 'does not parse as a plain script at line ' + line + ': ' + e.message,
        'no import/export (there is no bundler) and no syntax errors');
    }
  }
  return asts;
}

// ---------------------------------------------------------------------------------------------
// Rule g: duplicate-global
// ---------------------------------------------------------------------------------------------

function patternNames(p, out) {
  if (!p) return;
  switch (p.type) {
    case 'Identifier': out.push(p); break;
    case 'ObjectPattern':
      for (const prop of p.properties) patternNames(prop.type === 'RestElement' ? prop.argument : prop.value, out);
      break;
    case 'ArrayPattern': for (const el of p.elements) patternNames(el, out); break;
    case 'AssignmentPattern': patternNames(p.left, out); break;
    case 'RestElement': patternNames(p.argument, out); break;
    default: break;
  }
}

// Top-level declared names: [{ name, line }]
function topLevelNames(ast) {
  const out = [];
  for (const s of ast.body) {
    if ((s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id) {
      out.push({ name: s.id.name, line: s.loc.start.line });
    } else if (s.type === 'VariableDeclaration') {
      for (const d of s.declarations) {
        const ids = [];
        patternNames(d.id, ids);
        for (const id of ids) out.push({ name: id.name, line: id.loc.start.line });
      }
    }
  }
  return out;
}

// window.NAME = <expr> at any depth: [{ name, line, bare }] (bare = RHS is the identifier NAME)
function windowAssignments(ast) {
  const out = [];
  (function visit(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const c of n) visit(c); return; }
    if (n.type === 'AssignmentExpression' && n.operator === '=' &&
        n.left && n.left.type === 'MemberExpression' && !n.left.computed &&
        n.left.object.type === 'Identifier' && n.left.object.name === 'window' &&
        n.left.property.type === 'Identifier') {
      const name = n.left.property.name;
      out.push({ name: name, line: n.left.loc.start.line,
        bare: n.right.type === 'Identifier' && n.right.name === name });
    }
    for (const k of Object.keys(n)) {
      if (k === 'loc' || k === 'start' || k === 'end') continue;
      const v = n[k];
      if (v && typeof v === 'object') visit(v);
    }
  })(ast);
  return out;
}

function sameSet(a, b) {
  const x = [...new Set(a)].sort();
  const y = [...new Set(b)].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

function checkDuplicateGlobals(pages, asts) {
  for (const htmlRel of Object.keys(pages)) {
    const tops = new Map();   // name -> [{ file, line }]
    const wins = new Map();   // name -> [{ file, line }] (non-bare window.NAME assignments)
    const seenFiles = new Set();
    for (const rel of pages[htmlRel]) {
      if (inLibs(rel) || seenFiles.has(rel) || !asts.has(rel)) continue;
      seenFiles.add(rel);
      const ast = asts.get(rel);
      for (const t of topLevelNames(ast)) {
        if (!tops.has(t.name)) tops.set(t.name, []);
        tops.get(t.name).push({ file: rel, line: t.line });
      }
      for (const w of windowAssignments(ast)) {
        if (w.bare) continue;
        if (!wins.has(w.name)) wins.set(w.name, []);
        wins.get(w.name).push({ file: rel, line: w.line });
      }
    }
    const fmt = (arr) => arr.map((x) => extPath(x.file) + ':' + x.line).join(', ');
    const names = new Set([...tops.keys(), ...wins.keys()]);
    for (const name of [...names].sort()) {
      const t = tops.get(name) || [];
      const w = wins.get(name) || [];
      const topFiles = [...new Set(t.map((x) => x.file))];
      const topDup = topFiles.length >= 2;
      const winClash = w.filter((x) => topFiles.some((f) => f !== x.file));
      if (!topDup && winClash.length === 0) continue;
      const involved = [...new Set([...t.map((x) => x.file), ...(winClash.length ? w.map((x) => x.file) : [])])];
      if (KNOWN_DUPLICATES.some((k) => k.name === name && sameSet(k.files, involved))) continue;
      const parts = [];
      if (topDup) parts.push('declared at top level in ' + fmt(t));
      if (winClash.length) parts.push((topDup ? 'and ' : 'top-level in ' + fmt(t) + ' but ') + 'assigned as window.' + name + ' in ' + fmt(winClash));
      fail('duplicate-global', extPath(htmlRel),
        '"' + name + '" is ' + parts.join(' ') + '; scripts on one page share one global scope, so the later one silently replaces the earlier',
        'rename one of them; search dev/function-index.md before adding a top-level name');
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Rule h: graph, rule i: folder-map
// ---------------------------------------------------------------------------------------------

function areaFolders(files) {
  const out = new Set();
  for (const rel of files) {
    const p = rel.split('/');
    if (AREA_ROOTS.includes(p[0]) && p.length >= 3) out.add(p[0] + '/' + p[1]);
  }
  return [...out].sort();
}

const LINE_NUMBER_PATTERNS = [
  /\blines?\s*\d/i,
  /\(\d+([/,-]\d+)*\)/,
  /\b\d[\d,]*-line\b/i,
  /\b\d[\d,]*\s+lines\b/i,
  /\b(at|line|L)\s*\d{3,}\b/i
];

function checkGraph(files) {
  const GRAPH = 'memory-graph.json';
  let graph;
  try {
    graph = JSON.parse(readRepoFile(GRAPH));
  } catch (e) {
    fail('graph', GRAPH, e.code === 'ENOENT' ? 'file is missing' : 'cannot parse as JSON (' + e.message + ')',
      'restore it from git; it must be valid JSON with "nodes" and "edges" arrays (AGENTS.md)');
    return;
  }
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    fail('graph', GRAPH, '"nodes" and "edges" must both be arrays', 'restore the structure (AGENTS.md)');
    return;
  }
  const ids = new Set();
  graph.nodes.forEach((n, i) => {
    const where = 'node #' + (i + 1);
    if (!n || typeof n.id !== 'string' || !n.id) {
      fail('graph', GRAPH, where + ' has no string "id"', 'give every node an id that is a real repo path');
      return;
    }
    if (ids.has(n.id)) fail('graph', GRAPH, 'node id "' + n.id + '" appears twice', 'remove the duplicate node');
    ids.add(n.id);
    const isDir = n.id.endsWith('/');
    const ok = isDir ? repoDirExists(n.id) : repoFileExists(n.id);
    if (!ok) {
      fail('graph', GRAPH, 'node id "' + n.id + '" is not an existing ' + (isDir ? 'folder' : 'file'),
        'fix the id to a real repo path (folder ids end with /), or remove the node');
    }
    if (typeof n.summary !== 'string' || !n.summary.trim()) {
      fail('graph', GRAPH, 'node "' + n.id + '" has no non-empty string "summary"', 'add a one or two sentence summary');
    } else if (LINE_NUMBER_PATTERNS.some((re) => re.test(n.summary))) {
      fail('graph', GRAPH, 'summary of "' + n.id + '" contains a line number or count', 'remove line numbers, AGENTS.md');
    }
  });
  graph.edges.forEach((e, i) => {
    const where = 'edge #' + (i + 1);
    if (!e || typeof e !== 'object') { fail('graph', GRAPH, where + ' is not an object', 'fix the edge'); return; }
    const label = where + ' (' + e.from + ' -> ' + e.to + ')';
    for (const side of ['from', 'to']) {
      if (typeof e[side] !== 'string' || !ids.has(e[side])) {
        fail('graph', GRAPH, label + ': "' + side + '" is not a node id', 'point it at an existing node id, or add the node');
      }
    }
    if (!EDGE_TYPES.has(e.type)) {
      fail('graph', GRAPH, label + ': type "' + e.type + '" is not one of ' + [...EDGE_TYPES].join(', '), 'use a valid edge type');
    }
    if (typeof e.detail !== 'string') {
      fail('graph', GRAPH, label + ': "detail" must be a string', 'add a detail string');
    } else if (LINE_NUMBER_PATTERNS.some((re) => re.test(e.detail))) {
      fail('graph', GRAPH, label + ': detail contains a line number or count', 'remove line numbers, AGENTS.md');
    }
  });
  for (const area of areaFolders(files)) {
    const id = EXT_NAME + '/' + area + '/';
    if (!ids.has(id)) {
      fail('graph', GRAPH, 'folder ' + id + ' has no node', 'add a node with id "' + id + '" and a summary (AGENTS.md workflow step 3)');
    }
  }
}

function checkFolderMap(files) {
  const DOC = 'MEMORY_GRAPH.md';
  let text;
  try {
    text = readRepoFile(DOC);
  } catch (e) {
    fail('folder-map', DOC, 'file is missing', 'restore it from git');
    return;
  }
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l === '## Folder map (current)');
  if (start < 0) {
    fail('folder-map', DOC, 'the line "## Folder map (current)" is missing', 'restore that heading (AGENTS.md)');
    return;
  }
  let end = -1;
  for (let i = start + 1; i < lines.length; i++) { if (lines[i] === '---') { end = i; break; } }
  if (end < 0) {
    fail('folder-map', DOC, 'no line containing only "---" after the folder map', 'restore the --- line that ends the folder map');
    return;
  }
  const section = lines.slice(start + 1, end).join('\n');
  for (const area of areaFolders(files)) {
    const needle = '`' + EXT_NAME + '/' + area + '/`';
    if (!section.includes(needle)) {
      fail('folder-map', DOC, 'folder map has no row for ' + needle, 'add a table row for it in the "Folder map (current)" section');
    }
  }
  const re = /`(spectrum_extension\/[^`]*)`/g;
  let m;
  while ((m = re.exec(section))) {
    if (!repoPathExists(m[1])) {
      fail('folder-map', DOC, 'folder map mentions `' + m[1] + '`, which does not exist', 'remove or correct that row');
    }
  }
}

// ---------------------------------------------------------------------------------------------

function main() {
  const acorn = loadAcorn();
  const files = listFiles();
  checkPlacementAndNaming(files);
  checkSize(files);
  const { pages } = checkLoaded(files);
  const asts = checkParse(acorn, files);
  checkDuplicateGlobals(pages, asts);
  checkGraph(files);
  checkFolderMap(files);

  if (failures.length) {
    for (const f of failures) console.log(f);
    console.log(failures.length + ' structure violation' + (failures.length === 1 ? '' : 's') +
      '. Fix each FAIL line above; rules are in AGENTS.md.');
    process.exit(1);
  }
  console.log('OK structure');
}

try {
  main();
} catch (e) {
  console.log('FAIL [checker] ' + (e && e.message ? e.message : e));
  process.exit(2);
}
