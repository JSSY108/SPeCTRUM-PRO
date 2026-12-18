'use strict';
// Loads timeedit-classes.js and the TimeEdit fetcher the way popup.html does: plain scripts in this
// process's own context (vm.Script#runInThisContext), so arrays and objects they return share prototypes
// with the test file's and assert.deepStrictEqual can compare them. Top-level const is not a property of
// the global object, so each name is read back with a second runInThisContext call. The fetcher reads
// chrome, fetch and OccTrust from the global scope at call time, so tests set those on globalThis.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const EXT = path.join(__dirname, '..', '..', 'spectrum_extension');
const CLASSES_FILE = path.join(EXT, 'backend', 'timetable', 'timeedit-classes.js');
const FETCHER_FILE = path.join(EXT, 'backend', 'fetchers', 'timeedit.js');

let loaded = null;

function loadTimeEdit() {
  if (loaded) return loaded;
  new vm.Script(fs.readFileSync(CLASSES_FILE, 'utf8'), { filename: CLASSES_FILE }).runInThisContext();
  const TimeEditClasses = vm.runInThisContext('TimeEditClasses');
  new vm.Script(fs.readFileSync(FETCHER_FILE, 'utf8'), { filename: FETCHER_FILE }).runInThisContext();
  const TimeEditFetcher = vm.runInThisContext('TimeEditFetcher');
  loaded = { TimeEditClasses, TimeEditFetcher };
  return loaded;
}

module.exports = { loadTimeEdit };
