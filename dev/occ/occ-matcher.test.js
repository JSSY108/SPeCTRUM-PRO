'use strict';
// Port of the Android app's OccMatcherTest.kt (11 tests), plus the web extensions.
// Titles below are real Spectrum announcements and activity names seen on 2026-10-16.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { loadOcc } = require('./load-occ');

const { OccMatcher } = loadOcc();
const { Verdict } = OccMatcher;

const mentions = (s) => OccMatcher.mentions(s);
const verdict = (subject, occ, body = '') => OccMatcher.classify(subject, body, occ);
const set = (...n) => new Set(n);

test('tutorialCodesReadTOnSectionTitles', () => {
  assert.deepStrictEqual(OccMatcher.tutorialCodes('[NRJ] T6, T10, T13 Section - Tutorial & Lab'), set(6, 10, 13));
  assert.deepStrictEqual(OccMatcher.tutorialCodes('Dr Atif Mahmood - T4'), set(4));
  assert.deepStrictEqual(OccMatcher.tutorialCodes('Prof Badrul (NBA): K2 Lecture and T2 Tutorial & Lab'), set(2));
  assert.deepStrictEqual(OccMatcher.tutorialCodes('T-1002-01'), set());
  assert.deepStrictEqual(OccMatcher.tutorialCodes('Tutorial 4'), set());
  assert.deepStrictEqual(OccMatcher.tutorialCodes('t4'), set());
});

test('tutorialCodesFollowTheOccListGrammar', () => {
  assert.deepStrictEqual(OccMatcher.tutorialCodes('Dr X - T1-3'), set(1, 2, 3));
  assert.deepStrictEqual(OccMatcher.tutorialCodes('T6, 10 & 13'), set(6, 10, 13));
  const both = OccMatcher.tutorialCodes('T1-T3');
  assert.equal(both.has(1) && both.has(3), true);
});

test('singleOcc', () => {
  assert.deepStrictEqual(mentions('ATTENTION OCC 15'), set(15));
  assert.deepStrictEqual(mentions('OCC11 2026/2027 S1 Attendance'), set(11));
});

test('repeatedKeywordList', () => {
  assert.deepStrictEqual(
    mentions('Online Tutorials and Lab Sessions for OCC7, OCC8, and OCC9 Until Further Notice'),
    set(7, 8, 9),
  );
});

test('numberListAfterOneKeyword', () => {
  assert.deepStrictEqual(mentions('Prof Dr. Por Lip Yee (Occ 10, 11, 12 ONLY)'), set(10, 11, 12));
  assert.deepStrictEqual(mentions('Assignment Lab 1 and Tutorial 1 Submission OCC5 , 10 AND 14'), set(5, 10, 14));
  assert.deepStrictEqual(mentions('MS Teams OCC 1 & 2'), set(1, 2));
  assert.deepStrictEqual(mentions('DK1 (OCC 2,3,7,8,16); MM4 (OCC1)'), set(1, 2, 3, 7, 8, 16));
});

test('occSlashGroup', () => {
  assert.deepStrictEqual(mentions('OCC/Group 13 | Dr. Mohamed Nashrudin Naharudin'), set(13));
});

test('moodleGroupName', () => {
  assert.deepStrictEqual(mentions('Attendance OCC 12 (Tue 2pm -5pm) (Group GROUP 12 2026/2027_1)'), set(12));
  assert.deepStrictEqual(mentions('Attendance Group 13 (Group GROUP 13 2026/2027_1)'), set(13));
  assert.equal(OccMatcher.occFromGroupName('GROUP 13 2026/2027_1'), 13);
  assert.equal(OccMatcher.occFromGroupName('Lecturers'), null);
});

test('ranges', () => {
  assert.deepStrictEqual(mentions('OCC 1-5'), set(1, 2, 3, 4, 5));
  assert.deepStrictEqual(mentions('Occurrence 3 to 5'), set(3, 4, 5));
});

test('yearsAndTimesAreNotOccs', () => {
  assert.deepStrictEqual(mentions('Update: Wednesday (14 Oct 2026) Lecture Shifted Online Due to Haze'), set());
  assert.deepStrictEqual(mentions('Week 2 (Mon 12 Oct): no physical class'), set());
  assert.deepStrictEqual(mentions('Telegram Group for EMT Lecture'), set());
});

test('verdicts', () => {
  assert.equal(verdict('ATTENTION OCC 15', 1), Verdict.OTHER);
  assert.equal(verdict('ATTENTION OCC 15', 15), Verdict.MINE);
  assert.equal(
    verdict('Online Tutorials and Lab Sessions for OCC7, OCC8, and OCC9 Until Further Notice', 12),
    Verdict.OTHER,
  );
  assert.equal(verdict('Update: Wednesday (14 Oct 2026) Lecture Shifted Online Due to Haze', 17), Verdict.COURSE_WIDE);
  assert.equal(verdict('K1 lecture and T1 tutorial/lab arrangement', 12), Verdict.UNCLEAR);
});

test('bodyOpeningDecidesWhenSubjectIsSilent', () => {
  assert.equal(verdict('Class tomorrow', 3, '<p>Dear OCC 3 students,</p><p>class is moved</p>'), Verdict.MINE);
  assert.equal(verdict('Class tomorrow', 4, '<p>Dear OCC 3 students,</p>'), Verdict.OTHER);
  assert.equal(verdict('Class tomorrow', 4, '<p>Dear all,</p>' + 'x '.repeat(300) + 'OCC 3'), Verdict.COURSE_WIDE);
});

describe('web extensions', () => {
  test('range words', () => {
    assert.deepStrictEqual(mentions('OCC 1 until 4'), set(1, 2, 3, 4));
    assert.deepStrictEqual(mentions('OCC 2 hingga 5'), set(2, 3, 4, 5));
    assert.deepStrictEqual(mentions('OCC 4 sampai 6'), set(4, 5, 6));
    assert.deepStrictEqual(mentions('OCC 1 – 3'), set(1, 2, 3));
    assert.deepStrictEqual(mentions('OCC 1—3'), set(1, 2, 3));
  });

  test('backwards range keeps only the first number', () => {
    assert.deepStrictEqual(mentions('OCC 3 till 1'), set(3));
  });

  test('range word without a number after it is not a range', () => {
    assert.deepStrictEqual(mentions('OCC 3 until further notice'), set(3));
  });

  test('kumpulan group names', () => {
    assert.equal(OccMatcher.occFromGroupName('KUMPULAN 7 2026/2027_1'), 7);
    assert.deepStrictEqual(mentions('KUMPULAN 12 2026/2027_1'), set(12));
    assert.deepStrictEqual(mentions('Kump. 4 2026/2027_1'), set(4));
  });

  test('bare kumpulan is not a mention but is a leading marker', () => {
    assert.deepStrictEqual(mentions('Kumpulan 2 project'), set());
    assert.deepStrictEqual(OccMatcher.leading('Kumpulan 3: bring laptops'), set(3));
    assert.deepStrictEqual(OccMatcher.leading('Kumpulan 1 & Kumpulan 2'), set(1, 2));
  });

  test('all OCCs except', () => {
    assert.equal(verdict('All OCCs except OCC 3', 3), Verdict.OTHER);
    assert.equal(verdict('All OCCs except OCC 3', 5), Verdict.COURSE_WIDE);
    assert.equal(verdict('All OCCs except OCC 3', -1), Verdict.UNCLEAR);
    assert.deepStrictEqual(OccMatcher.excluded('All OCCs except OCC 3'), set(3));
    assert.deepStrictEqual(mentions('All OCCs except OCC 3'), set());
  });

  test('not for', () => {
    assert.equal(verdict('Replacement class, not for OCC 4', 4), Verdict.OTHER);
    assert.equal(verdict('Replacement class, not for OCC 4', 2), Verdict.COURSE_WIDE);
  });

  test('list with an exclusion inside it', () => {
    assert.equal(verdict('OCC 1, 2, 3 kecuali OCC 2', 2), Verdict.OTHER);
    assert.equal(verdict('OCC 1, 2, 3 kecuali OCC 2', 1), Verdict.MINE);
  });

  test('body opening is read for exclusions', () => {
    assert.equal(verdict('Lab moved', 5, 'Dear students, semua kumpulan kecuali 5 ...'), Verdict.OTHER);
    assert.equal(verdict('Lab moved', 6, 'Dear students, semua kumpulan kecuali 5 ...'), Verdict.COURSE_WIDE);
  });

  test('except without an OCC keyword is not an exclusion', () => {
    assert.deepStrictEqual(OccMatcher.excluded('Submit by Friday except 3 students'), set());
    assert.equal(verdict('Submit by Friday except 3 students', 3), Verdict.COURSE_WIDE);
  });

  test('exclusion phrase variants', () => {
    assert.deepStrictEqual(OccMatcher.excluded('Everyone excluding OCC 1-3'), set(1, 2, 3));
    assert.deepStrictEqual(OccMatcher.excluded('Semua OCC selain daripada OCC 9'), set(9));
    assert.deepStrictEqual(OccMatcher.excluded('Every OCC but 2 & 3'), set(2, 3));
  });

  test('a word range is not read when a time or date follows', () => {
    assert.deepStrictEqual(mentions('Quiz for OCC 1 until 11:59pm'), set(1));
    assert.deepStrictEqual(mentions('OCC 2 till 12 noon'), set(2));
    assert.deepStrictEqual(mentions('OCC 3 hingga 10 Disember'), set(3));
    assert.deepStrictEqual(mentions('Class for OCC 3 until 5pm'), set(3));
    assert.deepStrictEqual(mentions('OCC 1 until 4'), set(1, 2, 3, 4));
    assert.deepStrictEqual(mentions('OCC 2 hingga 5'), set(2, 3, 4, 5));
  });

  test('an until-date after an exclusion does not spoil it', () => {
    assert.deepStrictEqual(
      OccMatcher.excluded('Classes for all OCCs except OCC 3 until 10 December are online'),
      set(3),
    );
  });

  test('besides and selain are not exclusions on their own', () => {
    assert.equal(verdict('Besides OCC 3, OCC 5 also has a lab today', 3), Verdict.MINE);
    assert.equal(verdict('Besides OCC 3, OCC 5 also has a lab today', 7), Verdict.OTHER);
    assert.equal(verdict('Selain OCC 3, OCC 4 juga perlu hadir', 3), Verdict.MINE);
    assert.deepStrictEqual(OccMatcher.excluded('Semua kumpulan selain 5'), set(5));
    assert.deepStrictEqual(OccMatcher.excluded('Everyone other than OCC 4'), set());
  });

  test('more exclusion verbs and group words', () => {
    assert.deepStrictEqual(OccMatcher.excluded('This excludes OCC 3'), set(3));
    assert.deepStrictEqual(OccMatcher.excluded('Semua pelajar kecuali kump 3'), set(3));
    assert.deepStrictEqual(OccMatcher.excluded('All students except groups 3 and 4'), set(3, 4));
  });

  test('unknown own OCC in any form', () => {
    for (const unknown of [undefined, null, '', 'abc']) {
      assert.equal(verdict('All OCCs except OCC 3', unknown), Verdict.UNCLEAR);
    }
    assert.equal(verdict('All OCCs except OCC 3', '3'), Verdict.OTHER);
    assert.equal(verdict('All OCCs except OCC 3', '5'), Verdict.COURSE_WIDE);
    assert.equal(OccMatcher.toOcc('7'), 7);
    assert.equal(OccMatcher.toOcc(7), 7);
    assert.equal(OccMatcher.toOcc(undefined), null);
  });
});
