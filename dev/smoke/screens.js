#!/usr/bin/env node
/**
 * dev/smoke/screens.js
 *
 * Lay out the screenshots of two run.js recordings side by side in a
 * self-contained HTML report and flag the ones that changed.
 *
 * Usage:
 *   node dev/smoke/screens.js <dirA> <dirB> [--report <file.html>] [--tolerance <n>]
 *
 * Identical sha256 -> SAME. On a hash mismatch both PNGs are decoded (zlib, no
 * deps) and compared pixel by pixel: a pixel differs if any channel differs by
 * more than the tolerance (default 3, set with --tolerance <n>). No differing
 * pixel -> SAME (shown as SAME~ with the max delta); otherwise CHANGED.
 * Exit code: 0 if no image is CHANGED / ONLY-A / ONLY-B, 1 otherwise,
 * 2 on bad arguments. Node built-ins only.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const USAGE = 'Usage: node dev/smoke/screens.js <dirA> <dirB> [--report <file.html>] [--tolerance <n>]';
const DEFAULT_TOLERANCE = 3;

function listPngs(dir) {
  const shots = path.join(dir, 'screenshots');
  try {
    return fs.readdirSync(shots).filter((n) => /\.png$/i.test(n));
  } catch (e) {
    return [];
  }
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** Decode an 8-bit RGB / RGBA non-interlaced PNG. Throws 'unsupported PNG: ...' otherwise. */
function decodePng(file) {
  const buf = fs.readFileSync(file);
  const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) throw new Error('unsupported PNG: bad signature');
  let pos = 8, w = 0, h = 0, depth = 0, ctype = -1, interlace = 0;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      depth = body[8];
      ctype = body[9];
      interlace = body[12];
    } else if (type === 'IDAT') {
      idat.push(body);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }
  if (depth !== 8 || (ctype !== 2 && ctype !== 6) || interlace !== 0) {
    throw new Error('unsupported PNG: bit depth ' + depth + ', colour type ' + ctype + ', interlace ' + interlace);
  }
  const bpp = ctype === 6 ? 4 : 3;
  const stride = w * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  if (raw.length < h * (stride + 1)) throw new Error('unsupported PNG: truncated pixel data');
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0;
      const b = y > 0 ? out[dst - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? out[dst - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (ft === 1) v += a;
      else if (ft === 2) v += b;
      else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      } else if (ft !== 0) {
        throw new Error('unsupported PNG: filter type ' + ft);
      }
      out[dst + x] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}

/** Differing-pixel count (channel delta > tol) and max delta over all pixels. */
function diffImages(A, B, tol) {
  if (A.w !== B.w || A.h !== B.h) {
    return { sizeMismatch: true, note: 'size ' + A.w + 'x' + A.h + ' vs ' + B.w + 'x' + B.h };
  }
  const ch = Math.min(A.bpp, B.bpp); // RGB vs RGBA: compare the shared colour channels
  let count = 0;
  let maxDelta = 0;
  for (let i = 0; i < A.w * A.h; i++) {
    let m = 0;
    for (let k = 0; k < ch; k++) {
      const d = Math.abs(A.data[i * A.bpp + k] - B.data[i * B.bpp + k]);
      if (d > m) m = d;
    }
    if (m > maxDelta) maxDelta = m;
    if (m > tol) count++;
  }
  return { count, maxDelta };
}

function fileUrl(absPath) {
  return require('url').pathToFileURL(absPath).href;
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseArgs(argv) {
  const out = { dirs: [], report: null, tolerance: DEFAULT_TOLERANCE };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--report') {
      out.report = argv[++i];
      if (!out.report) return null;
    } else if (argv[i] === '--tolerance') {
      const raw = argv[++i];
      if (typeof raw !== 'string' || !/^\d+(\.\d+)?$/.test(raw)) return null;
      out.tolerance = Number(raw);
    } else {
      out.dirs.push(argv[i]);
    }
  }
  return out.dirs.length === 2 ? out : null;
}

function classify(dirA, dirB, tol) {
  const namesA = new Set(listPngs(dirA));
  const namesB = new Set(listPngs(dirB));
  const all = Array.from(new Set([...namesA, ...namesB])).sort();
  return all.map((name) => {
    const id = name.replace(/\.png$/i, '');
    const fa = namesA.has(name) ? path.join(dirA, 'screenshots', name) : null;
    const fb = namesB.has(name) ? path.join(dirB, 'screenshots', name) : null;
    let status;
    let approx = false;
    let detail = '';
    try {
      if (fa && fb) {
        if (sha256(fa) === sha256(fb)) {
          status = 'SAME';
        } else {
          const d = diffImages(decodePng(fa), decodePng(fb), tol);
          if (d.sizeMismatch) {
            status = 'CHANGED';
            detail = d.note;
          } else if (d.count === 0) {
            status = 'SAME';
            approx = true;
            detail = 'max delta ' + d.maxDelta;
          } else {
            status = 'CHANGED';
            detail = d.count + ' px differ, max delta ' + d.maxDelta;
          }
        }
      } else if (fa) {
        status = 'ONLY-A';
      } else {
        status = 'ONLY-B';
      }
    } catch (e) {
      // unreadable / unsupported file: treat as a difference, never throw
      status = 'CHANGED';
      detail = String(e && e.message ? e.message : e);
    }
    return { id, status, approx, detail, fa, fb };
  });
}

function label(r) {
  return r.status === 'SAME' && r.approx ? 'SAME~' : r.status;
}

function imgCell(name, file) {
  if (!file) return '<div class="cell"><div class="lbl">' + name + '</div><div class="none">missing</div></div>';
  const url = esc(fileUrl(file));
  return '<div class="cell"><div class="lbl">' + name + '</div>' +
    '<a href="' + url + '" target="_blank"><img src="' + url + '" alt="' + esc(name) + '" loading="lazy"></a></div>';
}

function rowHtml(r) {
  return '<div class="row ' + r.status.toLowerCase() + '">' +
    '<h3>' + esc(r.id) + ' <span class="badge ' + r.status.toLowerCase() + '">' + label(r) + '</span>' +
    (r.detail ? ' <span class="detail">' + esc(r.detail) + '</span>' : '') + '</h3>' +
    '<div class="pair">' + imgCell('A', r.fa) + imgCell('B', r.fb) + '</div></div>';
}

function buildHtml(dirA, dirB, rows, counts, tol) {
  // CHANGED / ONLY-* and SAME~ (approximate) rows stay visible; only exact SAME is collapsed.
  const flagged = rows.filter((r) => r.status !== 'SAME' || r.approx);
  const same = rows.filter((r) => r.status === 'SAME' && !r.approx);
  const rank = (r) => (r.status === 'SAME' ? 3 : { 'CHANGED': 0, 'ONLY-A': 1, 'ONLY-B': 2 }[r.status]);
  flagged.sort((a, b) => (rank(a) - rank(b)) || a.id.localeCompare(b.id));
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">' +
    '<title>Screenshot report</title><style>' +
    'body{font:14px system-ui,sans-serif;margin:16px;background:#f4f4f6;color:#111}' +
    'code{background:#e6e6ea;padding:1px 4px;border-radius:3px}' +
    '.row{background:#fff;border:1px solid #ccc;border-radius:6px;margin:12px 0;padding:8px 12px}' +
    '.row.changed{border-color:#d33;border-width:2px}.row.only-a,.row.only-b{border-color:#d90;border-width:2px}' +
    '.row h3{margin:4px 0 8px;font-size:15px}' +
    '.badge{font-size:12px;padding:2px 6px;border-radius:4px;color:#fff;background:#888;margin-left:6px}' +
    '.badge.changed{background:#d33}.badge.only-a,.badge.only-b{background:#d90}.badge.same{background:#2a8}' +
    '.detail{font-size:12px;color:#555;font-weight:400;margin-left:8px}' +
    '.pair{display:flex;gap:12px;align-items:flex-start}' +
    '.cell{flex:1 1 0;min-width:0}.cell img{max-width:100%;height:auto;border:1px solid #bbb;display:block}' +
    '.lbl{font-weight:600;margin-bottom:4px}.none{color:#999;font-style:italic}' +
    'summary{cursor:pointer;font-weight:600;margin:12px 0}' +
    '</style></head><body>\n' +
    '<h1>Screenshot report</h1>\n' +
    '<p>A: <code>' + esc(dirA) + '</code><br>B: <code>' + esc(dirB) + '</code></p>\n' +
    '<p>CHANGED ' + counts['CHANGED'] + ' &middot; ONLY-A ' + counts['ONLY-A'] + ' &middot; ONLY-B ' +
    counts['ONLY-B'] + ' &middot; SAME ' + counts['SAME'] + ' (of which SAME~ ' + rows.filter((r) => r.approx).length +
    '). Identical sha256, else per-pixel compare, tolerance ' + esc(tol) + ' per channel.</p>\n' +
    flagged.map(rowHtml).join('\n') + '\n' +
    '<details><summary>SAME (' + same.length + ')</summary>\n' + same.map(rowHtml).join('\n') + '\n</details>\n' +
    '</body></html>\n';
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed) {
    console.error(USAGE);
    process.exit(2);
  }
  const dirA = path.resolve(parsed.dirs[0]);
  const dirB = path.resolve(parsed.dirs[1]);
  const reportPath = path.resolve(parsed.report || path.join(dirB, 'screens-report.html'));

  const rows = classify(dirA, dirB, parsed.tolerance);
  if (rows.length === 0) {
    console.error('no screenshots found in ' + dirA + ' or ' + dirB);
    process.exit(2);
  }
  const counts = { 'SAME': 0, 'CHANGED': 0, 'ONLY-A': 0, 'ONLY-B': 0 };
  for (const r of rows) {
    counts[r.status]++;
    console.log(label(r).padEnd(8) + r.id + (r.detail ? ' (' + r.detail + ')' : ''));
  }
  console.log('\nSAME ' + counts['SAME'] + ' (SAME~ ' + rows.filter((r) => r.approx).length + ')  CHANGED ' +
    counts['CHANGED'] + '  ONLY-A ' + counts['ONLY-A'] + '  ONLY-B ' + counts['ONLY-B'] +
    '  (tolerance ' + parsed.tolerance + ')');

  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, buildHtml(dirA, dirB, rows, counts, parsed.tolerance), 'utf8');
  console.log('Report: ' + reportPath);

  process.exitCode = (counts['CHANGED'] || counts['ONLY-A'] || counts['ONLY-B']) ? 1 : 0;
}

main();
