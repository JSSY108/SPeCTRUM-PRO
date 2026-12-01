// Compare two dev/smoke output dirs after normalising known noise. Usage: node cmp.js <dirA> <dirB>
const fs = require('fs'), path = require('path');
const [A, B] = process.argv.slice(2);

function norm(s) {
  // stack frames: keep only the error message (frames carry file paths and line numbers that a move changes)
  s = s.split('\\n    at ').map((p, i) => (i === 0 ? p : p.replace(/^[^"]*/, ''))).join('');
  // <script> tags in the snapshot (the split changes the list on purpose)
  s = s.replace(/<script src=[^>]*><\\?\/script>/g, '');
  // timeline toggles scroll-behavior on a real-time timer
  s = s.replace(/scroll-behavior: (auto|smooth);/g, 'scroll-behavior: X;');
  // diagnostics-log timestamps drift by milliseconds between runs
  s = s.replace(/\[\d\d:\d\d:\d\d\.\d{3}\]/g, '[TS]');
  // whitespace (removed script tags leave blank lines)
  s = s.split('\\n').join(' ').replace(/\s+/g, ' ');
  return s;
}

let diffs = 0;
for (const f of fs.readdirSync(A).filter(f => f.endsWith('.json') && f !== 'summary.json')) {
  const a = JSON.parse(fs.readFileSync(path.join(A, f)));
  const b = JSON.parse(fs.readFileSync(path.join(B, f)));
  const bad = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 'screenshot' || k === 'screenshotError') continue; // screens.js owns image comparison
    const x = norm(JSON.stringify(a[k] ?? null)), y = norm(JSON.stringify(b[k] ?? null));
    if (x !== y) {
      let i = 0; while (x[i] === y[i]) i++;
      bad.push(`${k} @${i}\n   A: ${x.slice(Math.max(0, i - 80), i + 120)}\n   B: ${y.slice(Math.max(0, i - 80), i + 120)}`);
    }
  }
  if (bad.length) { diffs++; console.log('DIFF ', f, '\n  ' + bad.join('\n  ')); } else console.log('MATCH', f);
}
console.log('diff scenarios:', diffs);
process.exit(diffs ? 1 : 0);
