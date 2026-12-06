'use strict';
// Loads the four OCC scripts the way popup.html does: plain scripts, in order, sharing one global
// scope. They run in this process's own context (vm.Script#runInThisContext) rather than a separate
// vm context, so the Sets, Maps and arrays they return share prototypes with the test file's and
// assert.deepStrictEqual can compare them. Top-level const is not a property of the global object,
// so each name is read back with a second runInThisContext call.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '..', '..', 'spectrum_extension', 'backend', 'occ');
const FILES = ['occ-matcher.js', 'section-occ.js', 'occ-ranges.js', 'occ-split.js'];
const NAMES = ['OccMatcher', 'SectionOcc', 'OccRanges', 'OccSplit'];

let loaded = null;

function loadOcc() {
  if (loaded) return loaded;
  for (const file of FILES) {
    const full = path.join(DIR, file);
    new vm.Script(fs.readFileSync(full, 'utf8'), { filename: full }).runInThisContext();
  }
  loaded = {};
  for (const name of NAMES) loaded[name] = vm.runInThisContext(name);
  return loaded;
}

module.exports = { loadOcc };
