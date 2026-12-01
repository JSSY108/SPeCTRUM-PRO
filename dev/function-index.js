// dev/function-index.js - static function index generator for spectrum_extension/.
//
// Generates dev/function-index.md listing every .js file under spectrum_extension/
// (excluding spectrum_extension/libs/) with:
//   - top-level function declarations, and top-level const/let/var x = function/arrow;
//   - functions declared directly in the body of a top-level IIFE, or in the body of a
//     top-level document.addEventListener(DOMContentLoaded, fn) handler - marked
//     (in IIFE) / (in DOMContentLoaded);
//   - window.<name> = ... assignments at any depth, listed as exports.
//
// Re-run after changing source files:
//     node dev/function-index.js        (or: npm run index)
//
// Check mode (writes nothing):
//     node dev/function-index.js --check
// Rebuilds the index in memory and compares it with dev/function-index.md (line endings ignored).
// Exits 1 if the file is out of date or missing, or if any file fails to parse; otherwise exits 0.
// `npm run check` runs this after dev/check-structure.js.
//
// acorn resolution: this script first tries require('acorn') (works when acorn
// is installed in the repo or reachable via NODE_PATH). If that fails, it reads the path to
// an acorn module directory from the environment variable ACORN_PATH and requires it:
//     ACORN_PATH=C:/path/to/node_modules/acorn node dev/function-index.js
//
// Output is deterministic (sorted, no timestamps). Read-only with respect to
// spectrum_extension/: it writes only dev/function-index.md.

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function loadAcorn() {
  try { return require('acorn'); } catch (e) { /* fall through to ACORN_PATH */ }
  const p = process.env.ACORN_PATH;
  if (!p) {
    throw new Error(
      'acorn not found: require("acorn") failed and ACORN_PATH is not set. ' +
      'Install acorn 8 (npm i acorn), or set ACORN_PATH to an acorn module directory.');
  }
  return require(p);
}

const acorn = loadAcorn();

const ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(ROOT, 'spectrum_extension');
const OUT_FILE = path.join(__dirname, 'function-index.md');

const PARSE_OPTS = {
  ecmaVersion: 'latest',
  sourceType: 'script',
  locations: true,
  allowReturnOutsideFunction: true,
  allowAwaitOutsideFunction: true,
  allowHashBang: true
};

// CHECK_STAGED=1 (the pre-commit hook): the file list and every file read come from the git
// index, not the working tree. Without it, the working tree plus untracked files is used.
const STAGED = process.env.CHECK_STAGED === '1';
const EXT_NAME = 'spectrum_extension';

function git(args) {
  return execFileSync('git', args, {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024
  });
}

let stagedPathsCache = null;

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

// Reads a repo-relative file as utf8; staged mode reads the index (missing = ENOENT).
function readRepoFile(repoRel) {
  if (!STAGED) return fs.readFileSync(path.join(ROOT, repoRel), 'utf8');
  if (!stagedPaths().has(repoRel)) {
    const err = new Error('not in the git index: ' + repoRel);
    err.code = 'ENOENT';
    throw err;
  }
  return git(['show', ':' + repoRel]);
}

function walkJs(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (entry.isFile()) out.push(path.relative(EXT_DIR, full).split(path.sep).join('/'));
  }
}

// .js files under spectrum_extension/ (paths relative to it), skipping the top-level libs/ dir.
// Same file set as dev/check-structure.js: git's view (tracked + untracked, minus ignored), or
// the index only in staged mode. Falls back to a filesystem walk if git fails (not in staged mode).
function listJsFiles() {
  const prefix = EXT_NAME + '/';
  let rels = null;
  if (STAGED) {
    rels = [...stagedPaths()].filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length));
  } else {
    try {
      const raw = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', EXT_NAME]);
      rels = raw.split('\0').filter(Boolean)
        .map((p) => p.replace(/\\/g, '/'))
        .filter((p) => p.startsWith(prefix))
        .map((p) => p.slice(prefix.length));
    } catch (e) {
      rels = null;
    }
    if (rels === null) {
      rels = [];
      if (fs.existsSync(EXT_DIR)) walkJs(EXT_DIR, rels);
    }
    rels = [...new Set(rels)].filter((rel) => {
      try { return fs.statSync(path.join(EXT_DIR, rel)).isFile(); } catch (e) { return false; }
    });
  }
  return rels
    .filter((rel) => rel.endsWith('.js') && !rel.startsWith('libs/'))
    .sort((a, b) => a.localeCompare(b));
}

function endsWithNewline(src) { var nl = '\n', cr = '\r'; return src.length > 0 && (src.endsWith(nl) || src.endsWith(cr)); }

function lineOf(node) { return node.loc.start.line; }

function memberPath(node) {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'ThisExpression') return 'this';
  if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') {
    const base = memberPath(node.object);
    return base ? base + '.' + node.property.name : null;
  }
  return null;
}

function declName(id) {
  return id && id.type === 'Identifier' ? id.name : null;
}

function isFnNode(x) {
  return !!x && (x.type === 'FunctionExpression' || x.type === 'ArrowFunctionExpression');
}

function unwrapSeq(e) {
  while (e && e.type === 'SequenceExpression') e = e.expressions[e.expressions.length - 1];
  return e;
}

// Matches (function(){...})(), (() => {...})(), (function (window) {...})(window)
// and paren-free IIFEs like function(){}(). Returns the callee function node, or null.
function topLevelIIFE(stmt) {
  if (stmt.type !== 'ExpressionStatement') return null;
  const e = unwrapSeq(stmt.expression);
  if (!e || e.type !== 'CallExpression') return null;
  let callee = e.callee;
  if (callee && callee.type === 'SequenceExpression') callee = unwrapSeq(callee);
  return isFnNode(callee) ? callee : null;
}

// Matches document.addEventListener(DOMContentLoaded, fn). Returns the handler fn node, or null.
function topLevelDOMContentLoaded(stmt) {
  if (stmt.type !== 'ExpressionStatement') return null;
  const e = unwrapSeq(stmt.expression);
  if (!e || e.type !== 'CallExpression') return null;
  const c = e.callee;
  if (!c || c.type !== 'MemberExpression' || c.computed || !c.property || c.property.name !== 'addEventListener') return null;
  if (memberPath(c.object) !== 'document') return null;
  const arg = e.arguments[0];
  if (!arg || arg.type !== 'Literal' || typeof arg.value !== 'string' || arg.value !== 'DOMContentLoaded') return null;
  const handler = e.arguments[1];
  return isFnNode(handler) ? handler : null;
}

// Walk every AST node (depth-first), skipping loc/start/end/range metadata.
function forEachNode(root, fn) {
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const c of n) walk(c); return; }
    if (typeof n.type === 'string') fn(n);
    for (const k of Object.keys(n)) {
      if (k === 'loc' || k === 'start' || k === 'end' || k === 'range') continue;
      walk(n[k]);
    }
  }
  walk(root);
}

// Collect named functions declared in a statement list:
// function name(...) and const/let/var name = function/arrow.
function collectNamedFunctions(stmts, where, out) {
  for (const s of stmts) {
    if (s.type === 'FunctionDeclaration') {
      const n = declName(s.id);
      if (n) out.push({ name: n, line: lineOf(s), where: where });
    } else if (s.type === 'VariableDeclaration') {
      for (const d of s.declarations) {
        const n = declName(d.id);
        if (!n) continue;
        if (isFnNode(d.init)) out.push({ name: n, line: lineOf(d), where: where });
      }
    }
  }
}

// Collect window.<name> = ... assignments at any depth (deduped by name+line).
function collectWindowExports(ast, out) {
  const seen = Object.create(null);
  forEachNode(ast, (n) => {
    if (n.type === 'AssignmentExpression' && n.operator === '=' &&
        n.left.type === 'MemberExpression' && !n.left.computed &&
        n.left.object.type === 'Identifier' && n.left.object.name === 'window' &&
        n.left.property.type === 'Identifier') {
      const name = n.left.property.name;
      const line = n.left.loc.start.line;
      const key = name + ':' + line;
      if (seen[key]) return;
      seen[key] = true;
      out.push({ name: name, line: line, where: 'export' });
    }
  });
}

function indexFile(relPath) {
  const src = readRepoFile(EXT_NAME + '/' + relPath);
  const entries = { functions: [], exports: [] };
  const lineCount = src.length === 0 ? 0 : src.split(/\r?\n/).length - (endsWithNewline(src) ? 1 : 0);
  let ast;
  try {
    ast = acorn.parse(src, PARSE_OPTS);
  } catch (e) {
    return { relPath: relPath, lineCount: lineCount, parseError: e.message, entries: entries };
  }
  for (const stmt of ast.body) {
    const iife = topLevelIIFE(stmt);
    if (iife) {
      if (iife.body && Array.isArray(iife.body.body)) {
        collectNamedFunctions(iife.body.body, '(in IIFE)', entries.functions);
      }
      continue;
    }
    const dcl = topLevelDOMContentLoaded(stmt);
    if (dcl) {
      if (dcl.body && Array.isArray(dcl.body.body)) {
        collectNamedFunctions(dcl.body.body, '(in DOMContentLoaded)', entries.functions);
      }
      continue;
    }
    collectNamedFunctions([stmt], 'top-level', entries.functions);
  }
  collectWindowExports(ast, entries.exports);
  return { relPath: relPath, lineCount: lineCount, parseError: null, entries: entries };
}

function escapeCell(s) {
  return String(s).split('|').join(' + ');
}

function render(files) {
  const NL = String.fromCharCode(10);
  const L = [];
  L.push('# Function index');
  L.push('');
  L.push('Generated by dev/function-index.js. Re-run: node dev/function-index.js.');
  L.push('');
  L.push('Scope: every .js file under spectrum_extension/ except spectrum_extension/libs/.');
  L.push('Listed per file:');
  L.push('');
  L.push('- top-level function declarations, and top-level const/let/var x = function/arrow;');
  L.push('- functions declared directly in the body of a top-level IIFE ((function(){...})(),');
  L.push('  (() => {...})(), (function (window) {...})(window)), and in the body of a top-level');
  L.push('  document.addEventListener(DOMContentLoaded, fn) handler - marked (in IIFE) / (in DOMContentLoaded);');
  L.push('- window.<name> = ... assignments at any depth, listed as window.* export.');
  L.push('');
  L.push('Output is deterministic (sorted, no timestamps).');
  L.push('');

  let totalFunctions = 0;
  let totalExports = 0;
  let parseErrors = 0;
  for (const f of files) {
    totalFunctions += f.entries.functions.length;
    totalExports += f.entries.exports.length;
    if (f.parseError) parseErrors++;
  }

  L.push('## Totals');
  L.push('');
  L.push('| metric | count |');
  L.push('|---|---|');
  L.push('| files indexed | ' + files.length + ' |');
  L.push('| functions listed | ' + totalFunctions + ' |');
  L.push('| window.* exports listed | ' + totalExports + ' |');
  L.push('| parse errors | ' + parseErrors + ' |');
  L.push('');

  L.push('## By file');
  L.push('');
  for (const f of files) {
    L.push('### ' + f.relPath);
    L.push('');
    L.push('Lines: ' + f.lineCount + (f.parseError ? ' - PARSE ERROR: ' + f.parseError : ''));
    L.push('');
    L.push('| name | line | where |');
    L.push('|---|---|---|');
    const rows = [];
    for (const e of f.entries.functions) rows.push('| ' + escapeCell(e.name) + ' | ' + e.line + ' | ' + e.where + ' |');
    for (const e of f.entries.exports) rows.push('| ' + escapeCell(e.name) + ' | ' + e.line + ' | window.* export |');
    rows.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    if (rows.length) L.push(...rows);
    else L.push('| (none found) | - | - |');
    L.push('');
  }

  L.push('## By name');
  L.push('');
  L.push('Alphabetical. Duplicate names across files are listed on separate rows with a dup');
  L.push('marker, because duplicate names across files matter here.');
  L.push('');
  L.push('| name | file:line | dup |');
  L.push('|---|---|---|');
  const all = [];
  for (const f of files) {
    for (const e of f.entries.functions) all.push({ name: e.name, loc: f.relPath + ':' + e.line });
    for (const e of f.entries.exports) all.push({ name: e.name, loc: f.relPath + ':' + e.line });
  }
  const byName = new Map();
  for (const a of all) {
    if (!byName.has(a.name)) byName.set(a.name, []);
    byName.get(a.name).push(a);
  }
  const dupNames = new Set();
  for (const [name, arr] of byName) {
    const fileSet = new Set(arr.map((a) => a.loc.split(':')[0]));
    if (fileSet.size > 1) dupNames.add(name);
  }
  const names = [...byName.keys()].sort((a, b) => a.localeCompare(b));
  if (names.length) {
    for (const name of names) {
      const arr = byName.get(name).sort((a, b) => a.loc.localeCompare(b, 'en', { numeric: true }));
      for (const a of arr) {
        L.push('| ' + escapeCell(name) + ' | ' + a.loc + ' | ' + (dupNames.has(name) ? 'dup' : '') + ' |');
      }
    }
  } else {
    L.push('| (none found) | - | |');
  }
  L.push('');
  const dupList = [...dupNames].sort((a, b) => a.localeCompare(b));
  L.push('Names appearing in more than one file: ' + (dupList.length ? dupList.join(', ') : '(none)'));
  L.push('');
  return L.join(NL);
}

function main() {
  const checkMode = process.argv.slice(2).includes('--check');
  const files = listJsFiles().map((rel) => indexFile(rel));
  files.sort((a, b) => a.relPath.localeCompare(b));
  const md = render(files);
  const parseFailures = files.filter((f) => f.parseError);
  let failed = false;
  if (checkMode) {
    let onDisk = null;
    try { onDisk = readRepoFile(path.relative(ROOT, OUT_FILE).split(path.sep).join('/')); } catch (e) { onDisk = null; }
    const norm = (t) => t.replace(/\r\n/g, '\n');
    if (onDisk === null || norm(onDisk) !== norm(md)) {
      console.log('FAIL [function-index] dev/function-index.md is out of date. Run: npm run index, then commit dev/function-index.md');
      failed = true;
    } else {
      console.log('OK function-index up to date');
    }
  } else {
    fs.writeFileSync(OUT_FILE, md, 'utf8');
    const totalFunctions = files.reduce((s, f) => s + f.entries.functions.length, 0);
    const totalExports = files.reduce((s, f) => s + f.entries.exports.length, 0);
    console.log('Wrote ' + path.relative(ROOT, OUT_FILE) + ': ' + files.length + ' files, ' +
      totalFunctions + ' functions, ' + totalExports + ' window.* exports.');
  }
  for (const f of parseFailures) {
    console.log((checkMode ? 'FAIL [function-index] ' : '') + 'PARSE ERROR in ' + f.relPath + ': ' + f.parseError);
  }
  if (parseFailures.length) failed = true;
  if (failed) process.exit(1);
}

main();
