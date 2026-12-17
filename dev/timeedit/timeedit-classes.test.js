'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTimeEdit } = require('./load-timeedit');

const { TimeEditClasses } = loadTimeEdit();
const { parseReservations, weeklyClasses, typeLabelFor, rawReservationCount } = TimeEditClasses;

// ri-wia2003-2026-s1.json is a real reply and covers the live shape; the synthetic replies below cover edge cases.
const HEADERS = ['Module Offering', 'Activity', 'Room'];
let nextId = 1;
const res = (startdate, starttime, endtime, offering, activity, room, id) => ({
  id: id || String(nextId++),
  startdate,
  starttime,
  endtime,
  columns: [offering, activity, room],
});
const reply = (reservations, headers = HEADERS) => JSON.stringify({ columnheaders: headers, reservations });

// 2026-03-02, 09 and 16 are Mondays; 03, 10 and 17 are Tuesdays.
const MON = ['02/03/2026', '09/03/2026', '16/03/2026'];
const TUE = ['03/03/2026', '10/03/2026', '17/03/2026'];
const OFF1 = 'WIA2003/2025/S1/1, WIA2003/2025/S1/11';

describe('parseReservations', () => {
  test('parses a valid reply', () => {
    const rows = parseReservations(reply([res('02/03/2026', '08:00', '10:00', OFF1, 'Lecture', ' DK1 ', 'r1')]));
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0], {
      id: 'r1',
      year: 2026,
      month: 3,
      day: 2,
      dayIndex: 1,
      startHour: 8,
      startMin: 0,
      endHour: 10,
      endMin: 0,
      offerings: [
        { code: 'WIA2003', year: '2025', term: 'S1', occ: '1' },
        { code: 'WIA2003', year: '2025', term: 'S1', occ: '11' },
      ],
      activity: 'Lecture',
      room: 'DK1',
    });
  });

  test('accepts H:mm times and headers in any case', () => {
    const rows = parseReservations(
      reply([res('02/03/2026', '8:00', '9:30', OFF1, 'Lecture', 'DK1')], [' module offering ', 'ACTIVITY', 'room'])
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].startHour, 8);
    assert.equal(rows[0].endMin, 30);
  });

  test('bad JSON gives []', () => {
    assert.deepEqual(parseReservations('<html>nope</html>'), []);
    assert.deepEqual(parseReservations(''), []);
    assert.deepEqual(parseReservations('null'), []);
    assert.deepEqual(parseReservations('{"columnheaders": 1, "reservations": []}'), []);
  });

  test('a missing Activity column gives []', () => {
    const json = JSON.stringify({
      columnheaders: ['Module Offering', 'Room'],
      reservations: [{ id: '1', startdate: '02/03/2026', starttime: '08:00', endtime: '10:00', columns: [OFF1, 'DK1'] }],
    });
    assert.deepEqual(parseReservations(json), []);
  });

  test('a missing Room column leaves the room blank', () => {
    const json = JSON.stringify({
      columnheaders: ['Module Offering', 'Activity'],
      reservations: [{ id: '1', startdate: '02/03/2026', starttime: '08:00', endtime: '10:00', columns: [OFF1, 'Lecture'] }],
    });
    const rows = parseReservations(json);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].room, '');
  });

  test('skips 31/02/2026 and other bad rows', () => {
    const rows = parseReservations(
      reply([
        res('31/02/2026', '08:00', '10:00', OFF1, 'Lecture', 'A'),
        res('02/03/2026', '25:00', '26:00', OFF1, 'Lecture', 'A'),
        res('02/03/2026', '10:00', '10:00', OFF1, 'Lecture', 'A'),
        res('02/03/2026', '10:00', '09:00', OFF1, 'Lecture', 'A'),
        res('2026-03-02', '08:00', '10:00', OFF1, 'Lecture', 'A'),
        { id: '', startdate: '02/03/2026', starttime: '08:00', endtime: '10:00', columns: [OFF1, 'Lecture', 'A'] },
        null,
        res('02/03/2026', '08:00', '10:00', OFF1, 'Lecture', 'Good', 'ok'),
      ])
    );
    assert.deepEqual(rows.map((r) => r.id), ['ok']);
  });

  test('skips offering parts with under four pieces and non-numeric OCCs', () => {
    const rows = parseReservations(reply([res('02/03/2026', '08:00', '10:00', 'WIA2003/2025, WIA2003/2025/S1/A, WIA2003/2025/S1/3', 'Lecture', '')]));
    assert.deepEqual(rows[0].offerings, [
      { code: 'WIA2003', year: '2025', term: 'S1', occ: null },
      { code: 'WIA2003', year: '2025', term: 'S1', occ: '3' },
    ]);
  });
});

describe('weeklyClasses', () => {
  const rowsFor = (dates, start, end, offering, activity, room) =>
    dates.map((d) => res(d, start, end, offering, activity, room));
  const parse = (list) => parseReservations(reply(list));

  test('OCC 1 and OCC 11 both match "/1, /11", but OCC 1 does not match a row with only /11', () => {
    const rows = parse([
      ...rowsFor(MON, '08:00', '10:00', OFF1, 'Lecture', 'DK1'),
      ...rowsFor(TUE, '08:00', '10:00', 'WIA2003/2025/S1/11', 'Tutorial', 'T1'),
    ]);
    const occ1 = weeklyClasses(rows, 'WIA2003', '1');
    const occ11 = weeklyClasses(rows, 'wia2003 ', '11');
    assert.equal(occ1.matchedRows, 3);
    assert.equal(occ1.classes.length, 1);
    assert.equal(occ1.totalRows, 6);
    assert.equal(occ11.matchedRows, 6);
    assert.equal(occ11.classes.length, 2);
  });

  test('another course code does not match', () => {
    const rows = parse(rowsFor(MON, '08:00', '10:00', OFF1, 'Lecture', 'DK1'));
    assert.equal(weeklyClasses(rows, 'WIA2004', '1').matchedRows, 0);
  });

  test('a one-off is dropped when another slot repeats', () => {
    const rows = parse([
      ...rowsFor(MON, '08:00', '10:00', OFF1, 'Lecture', 'DK1'),
      res('04/03/2026', '14:00', '16:00', OFF1, 'Lecture', 'DK2'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.equal(out.classes.length, 1);
    assert.equal(out.classes[0].dayIndex, 1);
    assert.equal(out.oneOffs, 1);
    assert.equal(out.matchedRows, 4);
  });

  test('when nothing repeats every group is kept', () => {
    const rows = parse([
      res('02/03/2026', '08:00', '10:00', OFF1, 'Lecture', 'DK1'),
      res('04/03/2026', '14:00', '16:00', OFF1, 'Tutorial', 'T1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.equal(out.classes.length, 2);
    assert.equal(out.oneOffs, 0);
  });

  test('the most common room wins and blank rooms do not count', () => {
    const rows = parse([
      res('02/03/2026', '08:00', '10:00', OFF1, 'Lecture', ''),
      res('09/03/2026', '08:00', '10:00', OFF1, 'Lecture', 'DK2'),
      res('16/03/2026', '08:00', '10:00', OFF1, 'Lecture', 'DK1'),
      res('23/03/2026', '08:00', '10:00', OFF1, 'Lecture', ''),
      res('30/03/2026', '08:00', '10:00', OFF1, 'Lecture', 'DK1'),
    ]);
    assert.equal(weeklyClasses(rows, 'WIA2003', '1').classes[0].room, 'DK1');
  });

  test('all-blank rooms give an empty room', () => {
    const rows = parse(rowsFor(MON, '08:00', '10:00', OFF1, 'Lecture', ''));
    assert.equal(weeklyClasses(rows, 'WIA2003', '1').classes[0].room, '');
  });

  test('same day + start + type keeps the larger group', () => {
    const rows = parse([
      ...rowsFor(MON, '08:00', '10:00', OFF1, 'Lecture', 'DK1'),
      ...rowsFor(MON.slice(0, 2), '08:00', '09:00', OFF1, 'Lecture Online', 'DK2'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.equal(out.classes.length, 1);
    assert.equal(out.classes[0].endHour, 10);
    assert.equal(out.classes[0].room, 'DK1');
    assert.equal(out.oneOffs, 1);
  });

  test('classes come back sorted by day then start time, with the earliest row activity', () => {
    const rows = parse([
      ...rowsFor(TUE, '08:00', '09:00', OFF1, 'Tutorial', 'T1'),
      ...rowsFor(MON, '14:00', '16:00', OFF1, 'Lecture', 'DK1'),
      ...rowsFor(MON, '08:00', '10:00', OFF1, 'Practical', 'L1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.deepEqual(
      out.classes.map((c) => [c.dayIndex, c.startHour, c.typeLabel]),
      [
        [1, 8, 'LAB'],
        [1, 14, 'LEC'],
        [2, 8, 'TUT'],
      ]
    );
  });

  test('an empty or non-array input is safe', () => {
    assert.deepEqual(weeklyClasses([], 'WIA2003', '1'), { classes: [], oneOffs: 0, matchedRows: 0, totalRows: 0 });
    assert.equal(weeklyClasses(null, 'WIA2003', '1').totalRows, 0);
  });
});

describe('weeklyClasses term filter', () => {
  const parse = (list) => parseReservations(reply(list));
  const OLD = 'WIA2003/2025/S1/1';
  const NEW = 'WIA2003/2026/S1/1';

  test('rows from the old and new term in one range give only the newer term', () => {
    const rows = parse([
      res('05/01/2026', '08:00', '10:00', OLD, 'Lecture', 'OLD1'),
      res('12/01/2026', '08:00', '10:00', OLD, 'Lecture', 'OLD1'),
      res('19/01/2026', '08:00', '10:00', OLD, 'Lecture', 'OLD1'),
      res('23/11/2026', '14:00', '16:00', NEW, 'Lecture', 'NEW1'),
      res('30/11/2026', '14:00', '16:00', NEW, 'Lecture', 'NEW1'),
      res('07/12/2026', '14:00', '16:00', NEW, 'Lecture', 'NEW1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.equal(out.matchedRows, 3);
    assert.equal(out.classes.length, 1);
    assert.equal(out.classes[0].startHour, 14);
    assert.equal(out.classes[0].room, 'NEW1');
  });

  test('old-term Tuesday classes are dropped when new-term Monday classes exist', () => {
    const rows = parse([
      res('06/01/2026', '09:00', '11:00', OLD, 'Lecture', 'OLD1'),
      res('13/01/2026', '09:00', '11:00', OLD, 'Lecture', 'OLD1'),
      res('23/11/2026', '14:00', '16:00', NEW, 'Lecture', 'NEW1'),
      res('30/11/2026', '14:00', '16:00', NEW, 'Lecture', 'NEW1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.deepEqual(out.classes.map((c) => c.dayIndex), [1]);
    assert.equal(out.matchedRows, 2);
  });

  test('a reply with only the old term still returns its classes', () => {
    const rows = parse([
      res('06/01/2026', '09:00', '11:00', OLD, 'Lecture', 'OLD1'),
      res('13/01/2026', '09:00', '11:00', OLD, 'Lecture', 'OLD1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.equal(out.matchedRows, 2);
    assert.equal(out.classes.length, 1);
    assert.equal(out.classes[0].dayIndex, 2);
  });
});

describe('weeklyClasses with todayKey', () => {
  const parse = (list) => parseReservations(reply(list));
  const S1 = 'WIA2003/2026/S1/1';
  const S2 = 'WIA2003/2026/S2/1';
  const TODAY = 20261217;
  const lecture = (date) => res(date, '14:00', '16:00', S1, 'Lecture', 'DK1');
  // 2026-11-23, 30, 12-07, 14, 21, 28 are Mondays; 2026-12-01, 08, 15, 22, 29 are Tuesdays.
  const MONDAYS_ALL = ['23/11/2026', '30/11/2026', '07/12/2026', '14/12/2026', '21/12/2026', '28/12/2026'];

  test('a class moved to a new slot in week 2 shows only the new slot', () => {
    const rows = parse([
      res('23/11/2026', '14:00', '16:00', S1, 'Lecture', 'DK1'),
      res('30/11/2026', '14:00', '16:00', S1, 'Lecture', 'DK1'),
      res('08/12/2026', '14:00', '16:00', S1, 'Lecture', 'DK2'),
      res('15/12/2026', '14:00', '16:00', S1, 'Lecture', 'DK2'),
      res('22/12/2026', '14:00', '16:00', S1, 'Lecture', 'DK2'),
      res('29/12/2026', '14:00', '16:00', S1, 'Lecture', 'DK2'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1', TODAY);
    assert.deepEqual(out.classes.map((c) => c.dayIndex), [2]);
    assert.equal(out.oneOffs, 1);
    // Without todayKey the old rule keeps both slots.
    assert.deepEqual(weeklyClasses(rows, 'WIA2003', '1').classes.map((c) => c.dayIndex), [1, 2]);
    // An invalid todayKey behaves like none.
    assert.deepEqual(weeklyClasses(rows, 'WIA2003', '1', '20261217').classes.map((c) => c.dayIndex), [1, 2]);
    assert.deepEqual(weeklyClasses(rows, 'WIA2003', '1', NaN).classes.map((c) => c.dayIndex), [1, 2]);
  });

  test('a lab series that ended mid-term is dropped while the lecture continues', () => {
    const rows = parse([
      ...MONDAYS_ALL.map(lecture),
      res('17/11/2026', '09:00', '11:00', S1, 'Lab', 'MK1'),
      res('24/11/2026', '09:00', '11:00', S1, 'Lab', 'MK1'),
      res('01/12/2026', '09:00', '11:00', S1, 'Lab', 'MK1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1', TODAY);
    assert.deepEqual(out.classes.map((c) => c.typeLabel), ['LEC']);
    assert.equal(weeklyClasses(rows, 'WIA2003', '1').classes.length, 2);
  });

  test('past weekly lectures with only future one-off exams are kept', () => {
    const rows = parse([
      res('26/11/2026', '14:00', '16:00', S1, 'Lecture', 'DK1'),
      res('03/12/2026', '14:00', '16:00', S1, 'Lecture', 'DK1'),
      res('10/12/2026', '14:00', '16:00', S1, 'Lecture', 'DK1'),
      res('21/12/2026', '09:00', '11:00', S1, 'Final Exam', 'DEWAN'),
      res('28/12/2026', '14:00', '16:00', S1, 'Resit Exam', 'DEWAN'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1', TODAY);
    assert.equal(out.classes.length, 1);
    assert.equal(out.classes[0].typeLabel, 'LEC');
    assert.equal(out.classes[0].dayIndex, 4);
  });

  test('the current term is kept until its last class has passed, even with the next term published', () => {
    const rows = parse([
      ...MONDAYS_ALL.map(lecture),
      res('03/02/2027', '09:00', '11:00', S2, 'Lecture', 'NEW1'),
      res('10/02/2027', '09:00', '11:00', S2, 'Lecture', 'NEW1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1', TODAY);
    assert.equal(out.matchedRows, 6);
    assert.deepEqual(out.classes.map((c) => c.dayIndex), [1]);
    // The old rule jumps to the latest-dated term.
    assert.equal(weeklyClasses(rows, 'WIA2003', '1').matchedRows, 2);
  });

  test('after the term has ended its classes are still returned', () => {
    const rows = parse(['23/11/2026', '30/11/2026', '07/12/2026'].map(lecture));
    const out = weeklyClasses(rows, 'WIA2003', '1', TODAY);
    assert.equal(out.matchedRows, 3);
    assert.equal(out.classes.length, 1);
  });

  test('the next term is used once every current-term row is past', () => {
    const rows = parse([
      ...['23/11/2026', '30/11/2026', '07/12/2026'].map(lecture),
      res('03/02/2027', '09:00', '11:00', S2, 'Lecture', 'NEW1'),
      res('10/02/2027', '09:00', '11:00', S2, 'Lecture', 'NEW1'),
    ]);
    const out = weeklyClasses(rows, 'WIA2003', '1', TODAY);
    assert.equal(out.matchedRows, 2);
    assert.deepEqual(out.classes.map((c) => c.dayIndex), [3]);
  });
});

describe('real TimeEdit reply (WIA2003 2026/S1)', () => {
  const text = fs.readFileSync(path.join(__dirname, 'ri-wia2003-2026-s1.json'), 'utf8');
  const rows = parseReservations(text);
  const MONDAY = 1;
  const WEDNESDAY = 3;

  test('parses all 15 rows and gives the Monday and Wednesday dayIndex', () => {
    assert.equal(rows.length, 15);
    const first = rows.find((r) => r.year === 2026 && r.month === 11 && r.day === 23);
    const wed = rows.find((r) => r.year === 2026 && r.month === 11 && r.day === 25);
    assert.equal(first.dayIndex, MONDAY);
    assert.equal(wed.dayIndex, WEDNESDAY);
  });

  test('OCC 1 gets the Monday lecture and the Wednesday tutorial', () => {
    const out = weeklyClasses(rows, 'WIA2003', '1');
    assert.equal(out.classes.length, 2);
    const [lec, tut] = out.classes;
    assert.deepEqual([lec.dayIndex, lec.startHour, lec.startMin, lec.endHour, lec.endMin, lec.typeLabel, lec.room], [MONDAY, 14, 0, 16, 0, 'LEC', 'MAKMAL MIKRO 7 FSKTM']);
    assert.deepEqual([tut.dayIndex, tut.startHour, tut.startMin, tut.endHour, tut.endMin, tut.typeLabel, tut.room], [WEDNESDAY, 15, 0, 16, 0, 'TUT', 'MAKMAL STROUSTRUP FSKTM']);
  });

  test('OCC 1 with todayKey 2026-12-17 gets the same two classes', () => {
    const plain = weeklyClasses(rows, 'WIA2003', '1');
    const dated = weeklyClasses(rows, 'WIA2003', '1', 20261217);
    assert.equal(dated.classes.length, 2);
    assert.deepEqual(dated.classes, plain.classes);
  });

  test('OCC 2 gets only the Monday lecture and OCC 1M never matches OCC 1 by itself', () => {
    const out = weeklyClasses(rows, 'WIA2003', '2');
    assert.equal(out.classes.length, 1);
    assert.equal(out.classes[0].typeLabel, 'LEC');
    assert.equal(out.classes[0].dayIndex, MONDAY);
  });

  test('OCC 3 gets its one lecture in DEWAN KULIAH 2', () => {
    const out = weeklyClasses(rows, 'WIA2003', '3');
    assert.equal(out.classes.length, 1);
    const c = out.classes[0];
    assert.deepEqual([c.dayIndex, c.startHour, c.endHour, c.typeLabel, c.room], [MONDAY, 14, 16, 'LEC', 'DEWAN KULIAH 2 FSKTM']);
  });
});

describe('typeLabelFor', () => {
  test('maps activity names to labels', () => {
    assert.equal(typeLabelFor('Lecture'), 'LEC');
    assert.equal(typeLabelFor('Tutorial'), 'TUT');
    assert.equal(typeLabelFor('Lab'), 'LAB');
    assert.equal(typeLabelFor('Practical'), 'LAB');
    assert.equal(typeLabelFor('Amali'), 'LAB');
    assert.equal(typeLabelFor('Seminar'), 'SEM');
    assert.equal(typeLabelFor('Workshop'), 'WRK');
    assert.equal(typeLabelFor('Bengkel'), 'WRK');
    assert.equal(typeLabelFor('Other'), 'LEC');
    assert.equal(typeLabelFor(undefined), 'LEC');
  });
});

describe('replyShapeOk and typeLabelFor word matching', () => {
  const { replyShapeOk } = TimeEditClasses;

  test('replyShapeOk accepts a full reply, including one with no reservations', () => {
    assert.equal(replyShapeOk(reply([])), true);
    assert.equal(replyShapeOk(reply([res('02/03/2026', '08:00', '10:00', OFF1, 'Lecture', 'DK1')])), true);
  });

  test('replyShapeOk rejects bad JSON, wrong shapes and missing headers', () => {
    assert.equal(replyShapeOk('not json'), false);
    assert.equal(replyShapeOk('null'), false);
    assert.equal(replyShapeOk(JSON.stringify({ columnheaders: 'x', reservations: [] })), false);
    assert.equal(replyShapeOk(JSON.stringify({ columnheaders: HEADERS })), false);
    assert.equal(replyShapeOk(reply([], ['Module Offering', 'Room'])), false);
    assert.equal(replyShapeOk(reply([], ['Activity', 'Room'])), false);
  });

  test('typeLabelFor matches lab as a word, not inside other words', () => {
    assert.equal(typeLabelFor('Collaborative Session'), 'LEC');
    assert.equal(typeLabelFor('Syllabus Review'), 'LEC');
    assert.equal(typeLabelFor('Laboratory'), 'LAB');
    assert.equal(typeLabelFor('Lab 1'), 'LAB');
    assert.equal(typeLabelFor('Makmal'), 'LAB');
  });
});

describe('zero-padded OCC, Labs wording and rawReservationCount', () => {
  test('offering OCC 01 matches user OCC 1', () => {
    const rows = MON.map((d) => res(d, '08:00', '10:00', 'WIA2003/2025/S1/01', 'Lecture', 'DK1'));
    const out = weeklyClasses(parseReservations(reply(rows)), 'WIA2003', '1');
    assert.equal(out.matchedRows, 3);
    assert.equal(out.classes.length, 1);
    assert.equal(weeklyClasses(parseReservations(reply(rows)), 'WIA2003', 'x').matchedRows, 0);
  });

  test('typeLabelFor treats Labs and Lab1 as LAB', () => {
    assert.equal(typeLabelFor('Labs'), 'LAB');
    assert.equal(typeLabelFor('Lab1'), 'LAB');
    assert.equal(typeLabelFor('Collaborative'), 'LEC');
    assert.equal(typeLabelFor('Syllabus'), 'LEC');
  });

  test('rawReservationCount counts listed reservations, else 0', () => {
    assert.equal(rawReservationCount(reply([res('02/03/2026', '08:00', '10:00', OFF1, 'Lecture', 'DK1')])), 1);
    assert.equal(rawReservationCount(reply([])), 0);
    assert.equal(rawReservationCount('not json'), 0);
    assert.equal(rawReservationCount('null'), 0);
    assert.equal(rawReservationCount(JSON.stringify({ reservations: 'x' })), 0);
  });
});
