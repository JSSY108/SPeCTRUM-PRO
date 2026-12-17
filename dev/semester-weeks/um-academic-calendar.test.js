'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadCalendar } = require('./load-calendar');

const Cal = loadCalendar();
const day = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

test('teaching week numbers', () => {
  const cases = [
    [[2026, 10, 5], 1], [[2026, 11, 29], 8], [[2026, 12, 7], 9], [[2026, 12, 17], 10],
    [[2027, 1, 17], 14], [[2027, 3, 1], 1], [[2027, 4, 18], 7], [[2027, 4, 26], 8],
    [[2027, 6, 9], 14], [[2027, 6, 13], 14]
  ];
  for (const [[y, m, d], week] of cases) {
    const r = Cal.on(day(y, m, d));
    assert.ok(r, `${y}-${m}-${d} should be in the table`);
    assert.strictEqual(r.week, week, `${y}-${m}-${d}`);
  }
});

test('null outside the table', () => {
  assert.strictEqual(Cal.on(day(2026, 9, 25)), null);
  assert.strictEqual(Cal.on(day(2027, 7, 26)), null);
  assert.strictEqual(Cal.on(new Date('nope')), null);
});

test('period kinds', () => {
  const kinds = [
    [[2026, 9, 26], 'orientation'], [[2026, 10, 4], 'orientation'],
    [[2026, 11, 30], 'mid-break'], [[2026, 12, 6], 'mid-break'],
    [[2027, 1, 18], 'revision'], [[2027, 2, 4], 'exams'],
    [[2027, 2, 5], 'semester-break'], [[2027, 2, 28], 'semester-break'],
    [[2027, 3, 1], 'teaching'], [[2027, 6, 7], 'teaching'],
    [[2027, 6, 8], 'no-classes'], [[2027, 6, 11], 'no-classes'],
    [[2027, 6, 12], 'teaching'], [[2027, 7, 25], 'semester-break']
  ];
  for (const [[y, m, d], kind] of kinds) {
    assert.strictEqual(Cal.on(day(y, m, d)).kind, kind, `${y}-${m}-${d}`);
  }
});

test('iFest sits inside week 14', () => {
  assert.strictEqual(Cal.on(day(2027, 6, 7)).week, 14);
  assert.strictEqual(Cal.on(day(2027, 6, 8)).week, 14);
  assert.strictEqual(Cal.on(day(2027, 6, 11)).week, 14);
  assert.strictEqual(key(Cal.on(day(2027, 6, 9)).periodStart), '2027-06-08');
  assert.strictEqual(key(Cal.on(day(2027, 6, 9)).periodEnd), '2027-06-11');
});

test('non-teaching periods have no week', () => {
  assert.strictEqual(Cal.on(day(2026, 12, 2)).week, null);
  assert.strictEqual(Cal.on(day(2027, 1, 20)).week, null);
  assert.strictEqual(Cal.on(day(2026, 10, 1)).week, null);
});

test('lastTeachingWeek carries through breaks', () => {
  assert.strictEqual(Cal.on(day(2026, 12, 2)).lastTeachingWeek, 8);
  assert.strictEqual(Cal.on(day(2027, 1, 20)).lastTeachingWeek, 14);
  assert.strictEqual(Cal.on(day(2026, 10, 1)).lastTeachingWeek, 1);
});

test('nextTeachingDay', () => {
  assert.strictEqual(key(Cal.nextTeachingDay(day(2026, 12, 2))), '2026-12-07');
  assert.strictEqual(key(Cal.nextTeachingDay(day(2026, 12, 12))), '2026-12-14');
  assert.strictEqual(key(Cal.nextTeachingDay(day(2026, 9, 30))), '2026-10-05');
  assert.strictEqual(Cal.nextTeachingDay(day(2027, 7, 10)), null);
});

test('nextSemesterStart', () => {
  assert.strictEqual(key(Cal.nextSemesterStart(day(2027, 2, 10))), '2027-03-01');
  assert.strictEqual(Cal.nextSemesterStart(day(2027, 7, 10)), null);
});

test('on() reports the session', () => {
  assert.strictEqual(Cal.on(day(2026, 12, 17)).session, '2026/2027');
});

test('nextSemesterInfo', () => {
  const info = Cal.nextSemesterInfo(day(2027, 2, 10));
  assert.strictEqual(info.semester, 'II');
  assert.strictEqual(info.session, '2026/2027');
  assert.strictEqual(key(info.start), '2027-03-01');
  assert.strictEqual(Cal.nextSemesterInfo(day(2027, 7, 10)), null);
});

test('examRange', () => {
  const r = Cal.examRange('I');
  assert.strictEqual(key(r.start), '2027-01-25');
  assert.strictEqual(key(r.end), '2027-02-04');
});

test('a late-evening local time stays on its own day', () => {
  const r = Cal.on(day(2026, 11, 29, 23, 30));
  assert.strictEqual(r.kind, 'teaching');
  assert.strictEqual(r.week, 8);
});
