'use strict';
// Loads um-academic-calendar.js the way popup.html does: a plain script run in this process's own context
// (vm.Script#runInThisContext). Top-level const is not a property of the global object, so the name is read
// back with a second runInThisContext call.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'spectrum_extension', 'backend', 'timetable', 'um-academic-calendar.js');

let loaded = null;

function loadCalendar() {
  if (loaded) return loaded;
  new vm.Script(fs.readFileSync(FILE, 'utf8'), { filename: FILE }).runInThisContext();
  loaded = vm.runInThisContext('UmAcademicCalendar');
  return loaded;
}

module.exports = { loadCalendar };
