'use strict';
// Port of the Android app's OccRangesTest.kt (47 tests), plus the web extensions.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { loadOcc } = require('./load-occ');

const { OccMatcher, SectionOcc, OccRanges } = loadOcc();
const { Verdict } = OccMatcher;

const Marker = (text) => ({ kind: 'marker', text });
const Item = (id) => ({ kind: 'item', id });
const End = { kind: 'end' };
const set = (...n) => new Set(n);
const SEP = ' › ';

// mod(cmid, name, modname = "assign", section = "Topic 1", sectionId = 10, instance = 0, itemId = 0)
// builds Module(cmid, courseId = 1, name, modname, section, userVisible = true, sectionId, instance, sectionItemId = itemId).
// Kotlin's named arguments become an options object, which may also stand in for modname.
function mod(cmid, name, modnameOrOpts, maybeOpts) {
  let modname = 'assign';
  let o = {};
  if (typeof modnameOrOpts === 'object' && modnameOrOpts !== null) o = modnameOrOpts;
  else {
    if (modnameOrOpts !== undefined) modname = modnameOrOpts;
    if (maybeOpts) o = maybeOpts;
  }
  return {
    cmid,
    courseId: 1,
    name,
    modname,
    section: o.section ?? 'Topic 1',
    userVisible: true,
    sectionId: o.sectionId ?? 10,
    instance: o.instance ?? 0,
    sectionItemId: o.itemId ?? 0,
  };
}

// MoodleClient.Module(-id, 1, "", SECTION_MARK, title, false, sectionId = id)
function empty(id, title) {
  return {
    cmid: -id, courseId: 1, name: '', modname: OccRanges.SECTION_MARK, section: title, userVisible: false,
    sectionId: id, instance: 0, sectionItemId: 0,
  };
}

const three = [Item(1), Marker('OCC 1'), Item(2), Marker('OCC 2'), Item(3), Marker('OCC 3'), Item(4)];

test('ownersFollowMarkersAndLeaveCommonPartsOut', () => {
  assert.deepStrictEqual(
    OccRanges.owners(three),
    new Map([[2, 'OCC 1'], [3, 'OCC 2'], [4, 'OCC 3']]),
  );
});

test('hiddenWhenMyMarkerIsFirstMiddleAndLast', () => {
  assert.deepStrictEqual(OccRanges.hidden(three, 1), set(3, 4));
  assert.deepStrictEqual(OccRanges.hidden(three, 2), set(2, 4));
  assert.deepStrictEqual(OccRanges.hidden(three, 3), set(2, 3));
});

test('itemsAfterTheLastMarkerBelongToIt', () => {
  const e = [Item(1), Marker('OCC 1'), Item(2), Marker('OCC 2'), Item(3)];
  assert.deepStrictEqual(OccRanges.hidden(e, 1), set(3));
  assert.deepStrictEqual(OccRanges.hidden(e, 2), set(2));
  assert.deepStrictEqual(OccRanges.hidden(e, 9), set(2, 3));
});

test('unknownOccHidesNothing', () => {
  assert.deepStrictEqual(OccRanges.hidden(three, null), set());
});

test('noMarkersHidesNothing', () => {
  assert.deepStrictEqual(OccRanges.hidden([Item(1), Item(2)], 5), set());
});

test('markerNamingTwoOccsCountsForBoth', () => {
  const e = [Marker('OCC 1 & 2'), Item(1), Marker('OCC 3'), Item(2)];
  assert.deepStrictEqual(OccRanges.hidden(e, 1), set(2));
  assert.deepStrictEqual(OccRanges.hidden(e, 2), set(2));
  assert.deepStrictEqual(OccRanges.hidden(e, 3), set(1));
});

test('leadingOnlyMarkerCounts', () => {
  const e = [Marker('Group 4'), Item(1), Marker('Group 5'), Item(2)];
  assert.deepStrictEqual(OccRanges.hidden(e, 4), set(2));
});

test('pageOrderExpandsSubsectionInPlaceAndAppendsUnreached', () => {
  const a = mod(1, 'A');
  const sub = mod(2, 'Sub', 'subsection', { instance: 500 });
  const c = mod(3, 'C', { sectionId: 11 });
  const child1 = mod(4, 'Child 1', { sectionId: 99, itemId: 500 });
  const child2 = mod(5, 'Child 2', { sectionId: 99, itemId: 500 });
  const orphan = mod(6, 'Orphan', { sectionId: 98, itemId: 777 });
  const order = OccRanges.pageOrder([a, sub, c, child1, child2, orphan]).map((m) => m.cmid);
  assert.deepStrictEqual(order, [1, 2, 4, 5, 3, 6]);
});

test('newTopLevelSectionDoesNotEndARange', () => {
  const e = OccRanges.entries([
    mod(1, 'OCC 12', 'label'),
    mod(2, 'Lab A'),
    mod(3, 'Lab B', { sectionId: 11 }),
  ]);
  assert.deepStrictEqual(e, [Marker('OCC 12'), Item(2), Item(3)]);
  assert.equal(OccRanges.owners(e).get(3), 'OCC 12');
  assert.deepStrictEqual(OccRanges.hidden(e, 13), set(2, 3));
});

test('shortHeadingLabelDoesNotEndARangeAndBlankOnesAreDropped', () => {
  const e = OccRanges.entries([
    mod(1, 'OCC 1', 'label'),
    mod(2, 'Lab A'),
    mod(3, 'Week 2', 'label'),
    mod(4, '  ', 'label'),
    mod(5, 'Lab B'),
  ]);
  assert.deepStrictEqual(e, [Marker('OCC 1'), Item(2), Item(5)]);
  assert.deepStrictEqual(OccRanges.hidden(e, 2), set(2, 5));
});

test('labelsHideOtherOccsAssignmentsEndToEnd', () => {
  const e = OccRanges.entries([
    mod(1, 'Intro quiz'),
    mod(2, 'OCC 12 - Dr X', 'label'),
    mod(3, 'Lab A'),
    mod(4, 'OCC 13', 'label'),
    mod(5, 'Lab B'),
  ]);
  assert.deepStrictEqual(OccRanges.hidden(e, 12), set(5));
  assert.deepStrictEqual(OccRanges.hidden(e, 13), set(3));
  assert.deepStrictEqual(OccRanges.hidden(e, 14), set(3, 5));
  assert.deepStrictEqual(OccRanges.hidden(e, null), set());
});

test('subsectionEndDoesNotEndARange', () => {
  const e = OccRanges.entries([
    mod(1, 'OCC 1', 'label'),
    mod(2, 'Lab A'),
    mod(3, 'Extra', 'subsection', { instance: 500 }),
    mod(4, 'OCC 2', 'label', { section: 'Extra', sectionId: 99, itemId: 500 }),
    mod(5, 'Lab B', { section: 'Extra', sectionId: 99, itemId: 500 }),
    mod(6, 'Common report'),
  ]);
  assert.deepStrictEqual(
    e,
    [Marker('OCC 1'), Item(2), Item(3), Marker('OCC 2'), Item(5), Item(6)],
  );
  assert.equal(OccRanges.owners(e).get(6), 'OCC 2');
  assert.deepStrictEqual(OccRanges.hidden(e, 1), set(5, 6));
  assert.deepStrictEqual(OccRanges.hidden(e, 2), set(2, 3));
});

test('subsectionModulesNamingOccsAreMarkers', () => {
  const lecture = 'Lecture & Class Activities';
  const e = OccRanges.entries([
    mod(1, 'Intro', { section: lecture, sectionId: 10 }),
    mod(2, 'OCC/Group 13 | Dr. A', 'subsection', { section: lecture, sectionId: 10, instance: 500 }),
    mod(3, 'Task 13', { section: 'OCC/Group 13 | Dr. A', sectionId: 10, itemId: 500 }),
    mod(4, 'OCC/Group 69 | Dr. B', 'subsection', { section: lecture, sectionId: 10, instance: 501 }),
    mod(5, 'Task 69', { section: 'OCC/Group 69 | Dr. B', sectionId: 10, itemId: 501 }),
    mod(6, 'Final essay', { section: 'Assessment', sectionId: 11 }),
  ]);
  // Web: a subsection's range ends with the subsection (Android lets it run on into the next section).
  assert.deepStrictEqual(
    e,
    [
      Item(1), Marker('OCC/Group 13 | Dr. A'), Item(3), End,
      Marker('OCC/Group 69 | Dr. B'), Item(5), End, Item(6),
    ],
  );
  assert.deepStrictEqual(OccRanges.hidden(e, 13), set(5));
  assert.deepStrictEqual(OccRanges.hidden(e, 69), set(3));
  assert.deepStrictEqual(OccRanges.hidden(e, 5), set(3, 5));
});

test('topLevelSectionTitlesAreMarkers', () => {
  const e = OccRanges.entries([
    mod(1, 'Intro', { section: 'Overview', sectionId: 9 }),
    mod(2, 'Lab A', { section: 'OCC 1', sectionId: 10 }),
    mod(3, 'Lab B', { section: 'OCC 2', sectionId: 11 }),
  ]);
  assert.deepStrictEqual(e, [Item(1), Marker('OCC 1'), Item(2), Marker('OCC 2'), Item(3)]);
  assert.deepStrictEqual(OccRanges.hidden(e, 1), set(3));
  assert.deepStrictEqual(OccRanges.hidden(e, 2), set(2));
});

test('sectionTitleNamingAnOccIsAMarkerHoweverLong', () => {
  const title = 'Recording of the combined lecture for OCC 1 & 2 is now available here';
  const e = OccRanges.entries([mod(1, 'Lab', { section: title }), mod(2, 'Lab B', { section: title })]);
  assert.deepStrictEqual(e, [Marker(title), Item(1), Item(2)]);
});

test('occTitleWithoutANumberIsNotAMarker', () => {
  const e = OccRanges.entries([
    mod(1, 'Lab', { section: 'OCC Lecturer Info' }),
    mod(2, 'Lab B', { section: 'Group 2 Project', sectionId: 11 }),
  ]);
  assert.deepStrictEqual(e, [Item(1), Item(2)]);
});

test('sentenceMentioningOccsIsNotAMarker', () => {
  const e = OccRanges.entries([
    mod(1, 'OCC 1', 'label'),
    mod(2, 'Lab A'),
    mod(3, 'Recording of the combined lecture for OCC 1 & 2 is now available here', 'label'),
    mod(4, 'Lab B'),
  ]);
  assert.deepStrictEqual(e, [Marker('OCC 1'), Item(2), Item(4)]);
  assert.deepStrictEqual(OccRanges.hidden(e, 2), set(2, 4));
});

test('bareGroupLabelsNeedAnOccKeywordLabelOnThePage', () => {
  const bare = OccRanges.entries([
    mod(1, 'Group 1', 'label'), mod(2, 'Lab A'), mod(3, 'Group 2', 'label'), mod(4, 'Lab B'),
  ]);
  assert.deepStrictEqual(bare, [Item(2), Item(4)]);
  assert.deepStrictEqual(OccRanges.hidden(bare, 2), set());
  const mixed = OccRanges.entries([
    mod(1, 'OCC 1', 'label'), mod(2, 'Lab A'), mod(3, 'Group 2', 'label'), mod(4, 'Lab B'),
  ]);
  assert.deepStrictEqual(mixed, [Marker('OCC 1'), Item(2), Marker('Group 2'), Item(4)]);
});

test('bareGroupLabelCountsWhenASectionTitleUsesTheOccKeyword', () => {
  const e = OccRanges.entries([
    mod(1, 'Lab A', { section: 'OCC 1', sectionId: 10 }),
    mod(2, 'Group 2', 'label', { section: 'OCC 1', sectionId: 10 }),
    mod(3, 'Lab B', { section: 'OCC 1', sectionId: 10 }),
  ]);
  assert.deepStrictEqual(e, [Marker('OCC 1'), Item(1), Marker('Group 2'), Item(3)]);
});

test('pathLabelKeepsOccTextAndRewritesLeadingOnlyMarkers', () => {
  assert.equal(OccRanges.pathLabel('OCC 12 - Dr X'), 'OCC 12 - Dr X');
  assert.equal(OccRanges.pathLabel('Group 1 & 2: Dr Y'), 'OCC 1, 2');
  assert.deepStrictEqual(OccMatcher.mentions(OccRanges.pathLabel('Group 1 & 2: Dr Y')), set(1, 2));
});

test('sectionPathDropsOccNamesElsewhereInThePathAndAppendsTheMarker', () => {
  assert.equal(OccRanges.sectionPath(`Week 1${SEP}OCC 1`, 'OCC 2'), `Week 1${SEP}OCC 2`);
  assert.equal(OccRanges.sectionPath(null, 'Group 1 & 2: Dr Y'), 'OCC 1, 2');
});

test('rangeMarkerDecidesTheVerdictOverOccNamesInThePath', () => {
  assert.equal(SectionOcc.verdict('Lab', OccRanges.sectionPath('OCC 1', 'OCC 2'), 1), Verdict.OTHER);
  assert.equal(SectionOcc.verdict('Lab', OccRanges.sectionPath('OCC 1', 'OCC 2'), 2), Verdict.MINE);
});

test('aNameThatNamesAnOccStillWins', () => {
  assert.equal(SectionOcc.verdict('OCC 13 Lab', OccRanges.sectionPath('Week 1', 'OCC 69'), 13), Verdict.MINE);
});

test('sectionPathWithoutAMarkerOnlyDropsOccNames', () => {
  assert.equal(OccRanges.sectionPath(`Week 1${SEP}OCC 5`, null), 'Week 1');
  assert.equal(OccRanges.sectionPath('OCC 5', null), '');
  assert.equal(OccRanges.sectionPath(null, null), '');
});

test('pathLabelKeepsEveryOccOfAMarkerPastTheCut', () => {
  const marker = 'OCC 1 - ' + 'a'.repeat(80) + ' & OCC 2';
  assert.deepStrictEqual(OccMatcher.mentions(marker), set(1, 2));
  assert.deepStrictEqual(OccMatcher.mentions(OccRanges.pathLabel(marker)), set(1, 2));
});

// The production chain: page sections, then the verdict the Due tab reads.
function verdict(mods, cmid, occ) {
  const path = OccRanges.sections(mods, SectionOcc.paths(mods)).get(cmid) ?? '';
  return SectionOcc.verdict(mods.find((m) => m.cmid === cmid).name, path, occ);
}

// WIX1002 uses T for the tutorial's OCC in section titles.
function wix1002T4() {
  return [
    mod(1, 'Toturial 4 / LAB Assignment', { section: 'Dr Atif Mahmood - T4', sectionId: 10 }),
    mod(2, 'Week 1 Slides', 'resource', { section: 'Week 1 (05-10-2026)', sectionId: 11 }),
  ];
}

test('tutorialCodeTitleStartsARangeAndAWeekEndsIt', () => {
  const mods = wix1002T4();
  assert.equal(verdict(mods, 1, 12), Verdict.OTHER);
  assert.equal(verdict(mods, 1, 4), Verdict.MINE);
  assert.equal(verdict(mods, 2, 12), Verdict.COURSE_WIDE);
  assert.equal(verdict(mods, 2, 4), Verdict.COURSE_WIDE);
  assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 12), set(1));
  assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 4), set());
  assert.equal(OccRanges.pathLabel('Dr Atif Mahmood - T4'), 'OCC 4');
});

test('tutorialCodeListTitleKeepsEachOfItsOccs', () => {
  const mods = [mod(1, 'Lab 1', { section: '[NRJ] T6, T10, T13 Section - Tutorial & Lab', sectionId: 10 })];
  assert.equal(verdict(mods, 1, 10), Verdict.MINE);
  assert.equal(verdict(mods, 1, 12), Verdict.OTHER);
  assert.equal(OccRanges.pathLabel('[NRJ] T6, T10, T13 Section - Tutorial & Lab'), 'OCC 6, 10, 13');
});

test('occNumbersBeatATutorialCodeInATitle', () => {
  const mods = [mod(1, 'Task', { section: 'DR. ZULFIRDAUS ZAKARIA (OCC 7 & 15/T1)', sectionId: 10 })];
  assert.equal(verdict(mods, 1, 1), Verdict.OTHER);
  assert.equal(verdict(mods, 1, 7), Verdict.MINE);
});

test('subsectionNamedWithATutorialCodeStartsARange', () => {
  const mods = [
    mod(1, 'Intro', { section: 'Overview', sectionId: 9 }),
    mod(2, 'T4', 'subsection', { section: 'Topic', sectionId: 10, instance: 500 }),
    mod(3, 'Lab', { section: 'Topic', sectionId: 90, itemId: 500 }),
  ];
  assert.deepStrictEqual(OccRanges.entries(mods), [Item(1), Marker('T4'), Item(3)]);
  assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 12), set(3));
});

test('labelNamedWithATutorialCodeIsNotAMarker', () => {
  const mods = [
    mod(1, 'Intro', { section: 'Overview', sectionId: 9 }),
    mod(2, 'T4', 'label', { section: 'Overview', sectionId: 9 }),
    mod(3, 'Lab', { section: 'Overview', sectionId: 9 }),
  ];
  assert.deepStrictEqual(OccRanges.entries(mods), [Item(1), Item(3)]);
});

test('weekTitleEndsARangeEvenWithATutorialCode', () => {
  const t = OccRanges.entries([mod(1, 'A', { section: 'Week 4 (T3)', sectionId: 10 })]);
  assert.deepStrictEqual(t, [End, Item(1)]);
  const occ = OccRanges.entries([mod(1, 'A', { section: 'Week 4 (OCC 3)', sectionId: 10 })]);
  assert.deepStrictEqual(occ, [Marker('Week 4 (OCC 3)'), Item(1)]);
});

test('itemNamedWithATutorialCodeStaysCommon', () => {
  const mods = [mod(1, 'T3/L3 Submission', { section: 'Week 2', sectionId: 10 })];
  assert.deepStrictEqual(OccRanges.entries(mods), [End, Item(1)]);
  assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 12), set());
  assert.equal(verdict(mods, 1, 12) === Verdict.OTHER, false);
});

test('longOccTitleBeforeTheFirstMarkerStartsItsRange', () => {
  const title = 'Lecture & Class Activities (OCC 5)';
  const mods = [mod(1, 'Intro', { section: 'Overview', sectionId: 9 }), mod(2, 'Lab', { section: title })];
  assert.deepStrictEqual(OccRanges.entries(mods), [Item(1), Marker(title), Item(2)]);
  for (const occ of [1, 5, 9]) assert.equal(verdict(mods, 1, occ), Verdict.COURSE_WIDE);
  assert.equal(verdict(mods, 2, 5), Verdict.MINE);
  assert.equal(verdict(mods, 2, 1), Verdict.OTHER);
});

test('longOccTitleInsideARangeTakesOverTheRange', () => {
  const title = 'Lecture & Class Activities (OCC 5)';
  const mods = [mod(1, 'OCC 1', 'label'), mod(2, 'Lab', { section: title, sectionId: 11 })];
  assert.equal(verdict(mods, 2, 1), Verdict.OTHER);
  assert.equal(verdict(mods, 2, 5), Verdict.MINE);
});

test('wix1003Layout', () => {
  const mods = [
    empty(1, 'General'),
    mod(20, 'Dr. Atif Mahmood (AM) (OCC13, 15)', 'subsection', { section: 'OCC Lecturer Info', sectionId: 2, instance: 500 }),
    mod(21, 'OCC 4 - Dr. Tey Kok Soon (BT1)', 'label', { section: 'Dr. Atif Mahmood (AM) (OCC13, 15)', sectionId: 90, itemId: 500 }),
    empty(3, 'Prof Dr. Por Lip Yee (Occ 10, 11, 12 ONLY)'),
    empty(4, 'Lab'),
    mod(30, 'Tutorial 1 Submission', { section: 'Week 1', sectionId: 5 }),
    mod(31, 'Tutorial 2 Submission', { section: 'Week 2', sectionId: 6 }),
  ];
  for (const occ of [17, 13, 10]) {
    assert.equal(verdict(mods, 30, occ), Verdict.COURSE_WIDE);
    assert.equal(verdict(mods, 31, occ), Verdict.COURSE_WIDE);
  }
});

test('gul1001Layout', () => {
  const mods = [
    empty(1, 'OCC/Group 12 | Dr. X'),
    mod(11, 'Assessment 1', { section: 'Laureate Activity and Assessment 1 Submission', sectionId: 2 }),
    mod(12, 'Hackathon', { section: 'OCC/Group 13 | Dr. Y', sectionId: 3 }),
    mod(13, 'Manifesto A', { section: 'LAUREATE ACTIVITIES', sectionId: 4 }),
    empty(5, 'OCC/Group 14 | Dr. Z'),
    mod(14, 'Manifesto B', { section: 'LAUREATE ACTIVITIES', sectionId: 6 }),
  ];
  assert.equal(verdict(mods, 11, 13), Verdict.OTHER);
  assert.equal(verdict(mods, 12, 13), Verdict.MINE);
  assert.equal(verdict(mods, 13, 13), Verdict.MINE);
  assert.equal(verdict(mods, 14, 13), Verdict.OTHER);
  assert.equal(verdict(mods, 11, 12), Verdict.MINE);
  for (const cmid of [12, 13, 14]) assert.equal(verdict(mods, cmid, 12), Verdict.OTHER);
});

test('gig1003Layout', () => {
  const mods = [
    mod(1, 'Task A', { section: '4. Dr. Umadewi OCC 4 (Please click here to enter)', sectionId: 1 }),
    {
      cmid: -2, courseId: 1, name: '', modname: OccRanges.SECTION_MARK,
      section: '11. Dr. Musfirah OCC 11 (Please click here to enter)', userVisible: false,
      sectionId: 2, instance: 0, sectionItemId: 0,
    },
    mod(3, 'Quiz 1', { section: 'Quizzes', sectionId: 3 }),
  ];
  assert.equal(verdict(mods, 1, 11), Verdict.OTHER);
  assert.equal(verdict(mods, 3, 11), Verdict.MINE);
  assert.equal(verdict(mods, 1, 4), Verdict.MINE);
  assert.equal(verdict(mods, 3, 4), Verdict.OTHER);
});

test('onlyAPlainTopLevelWeekTitleEndsARange', () => {
  const e = OccRanges.entries([
    mod(1, 'A', { section: 'OCC 1', sectionId: 1 }),
    mod(2, 'B', { section: 'Week 2 (12 October 2026)', sectionId: 2 }),
    mod(3, 'C', { section: 'OCC 2', sectionId: 3 }),
    mod(4, 'D', { section: 'Week 3 Lecture - Ideation', sectionId: 4 }),
    mod(5, 'E', { section: 'Week 1 (9/10/2026)- Introduction', sectionId: 5 }),
    mod(6, 'Week 1', 'subsection', { section: 'Topic', sectionId: 6, instance: 500 }),
    mod(7, 'F', { section: 'Week 1', sectionId: 90, itemId: 500 }),
    mod(8, 'G', { section: 'OCC 3', sectionId: 7 }),
    mod(9, 'H', { section: 'Week 4', sectionId: 8 }),
    mod(10, 'I', { section: 'OCC 4', sectionId: 9 }),
  ]);
  assert.deepStrictEqual(
    e,
    [
      Marker('OCC 1'), Item(1), End, Item(2),
      Marker('OCC 2'), Item(3), Item(4), Item(5), Item(6), Item(7),
      Marker('OCC 3'), Item(8), End, Item(9), Marker('OCC 4'), Item(10),
    ],
  );
  assert.deepStrictEqual(OccRanges.hidden(e, 9), set(1, 3, 4, 5, 6, 7, 8, 10));
});

test('anEmptyWeekSectionEndsARange', () => {
  const e = OccRanges.entries([
    mod(1, 'A', { section: 'OCC 1', sectionId: 1 }),
    empty(2, 'Week 2'),
    mod(3, 'B', { section: 'Topic', sectionId: 3 }),
  ]);
  assert.deepStrictEqual(e, [Marker('OCC 1'), Item(1), End, Item(3)]);
});

test('emptyMarkerSectionStillStartsItsRange', () => {
  const mods = [
    mod(1, 'Lab', { section: 'OCC 1', sectionId: 10 }),
    empty(11, 'OCC 2'),
    mod(3, 'Essay', { section: 'Assessment', sectionId: 12 }),
  ];
  assert.deepStrictEqual(OccRanges.entries(mods), [Marker('OCC 1'), Item(1), Marker('OCC 2'), Item(3)]);
  assert.equal(verdict(mods, 3, 2), Verdict.MINE);
  assert.equal(verdict(mods, 3, 1), Verdict.OTHER);
});

test('modulesWithNoPagePositionAreCommon', () => {
  const mods = [
    mod(1, 'OCC 1', 'label'),
    mod(2, 'Lab'),
    mod(3, 'Blank', { section: '', sectionId: 0 }),
    mod(4, 'Orphan', { sectionId: 98, itemId: 777 }),
  ];
  assert.deepStrictEqual(OccRanges.entries(mods), [Item(3), Item(4), Marker('OCC 1'), Item(2)]);
  for (const occ of [1, 2]) {
    assert.equal(verdict(mods, 3, occ), Verdict.COURSE_WIDE);
    assert.equal(verdict(mods, 4, occ), Verdict.COURSE_WIDE);
  }
  assert.equal(verdict(mods, 2, 2), Verdict.OTHER);
});

test('markerShapesFollowTheLeadingRestRule', () => {
  const labels = [
    'OCC 12 - Dr X', 'OCC/Group 13 | Dr. A', 'Group 1 & 2: Dr Y', 'OCC 1 Dr X',
    'Group 2 Project', 'OCC 1 students who missed the test must submit here',
  ];
  const e = OccRanges.entries(labels.map((l, i) => mod(i + 1, l, 'label')));
  assert.deepStrictEqual(e, labels.slice(0, 4).map((l) => Marker(l)));
});

test('groupProjectSectionTitleIsNotAMarker', () => {
  const mods = [mod(1, 'OCC 1', 'label'), mod(2, 'Lab', { section: 'Group 2 Project', sectionId: 11 })];
  assert.deepStrictEqual(OccRanges.entries(mods), [Marker('OCC 1'), Item(2)]);
});

test('markerPastTheCutKeepsBothOccs', () => {
  const marker = 'OCC 1 - ' + 'a'.repeat(80) + ' & OCC 2';
  const mods = [mod(1, marker, 'label'), mod(2, 'Lab')];
  assert.equal(verdict(mods, 2, 1), Verdict.MINE);
  assert.equal(verdict(mods, 2, 2), Verdict.MINE);
  assert.equal(verdict(mods, 2, 3), Verdict.OTHER);
});

test('rangesDecideForEveryPlaceOnThePage', () => {
  const mods = [
    mod(1, 'Pre'),
    mod(2, 'OCC 1', 'label'), mod(3, 'Mid'),
    mod(4, 'OCC 2', 'label'), mod(5, 'Post'),
  ];
  for (const occ of [1, 2]) assert.equal(verdict(mods, 1, occ), Verdict.COURSE_WIDE);
  assert.equal(verdict(mods, 3, 1), Verdict.MINE);
  assert.equal(verdict(mods, 3, 2), Verdict.OTHER);
  assert.equal(verdict(mods, 5, 2), Verdict.MINE);
  assert.equal(verdict(mods, 5, 1), Verdict.OTHER);
});

test('theNameDecidesInBothDirections', () => {
  const mods = [mod(1, 'OCC 13', 'label'), mod(2, 'OCC 13 Lab'), mod(3, 'OCC 69 Lab')];
  assert.equal(verdict(mods, 2, 13), Verdict.MINE);
  assert.equal(verdict(mods, 2, 69), Verdict.OTHER);
  assert.equal(verdict(mods, 3, 69), Verdict.MINE);
  assert.equal(verdict(mods, 3, 13), Verdict.OTHER);
});

test('unknownOccNeverHidesAnything', () => {
  const mods = [mod(1, 'Pre'), mod(2, 'OCC 1', 'label'), mod(3, 'Mid')];
  assert.equal(verdict(mods, 1, null), Verdict.COURSE_WIDE);
  assert.equal(verdict(mods, 3, null), Verdict.UNCLEAR);
});

describe('web extensions', () => {
  test('a kumpulan label starts a range once the page uses the OCC keyword', () => {
    const mods = [
      mod(1, 'OCC 1', 'label'), mod(2, 'Lab A'),
      mod(3, 'Kumpulan 2: Dr Y', 'label'), mod(4, 'Lab B'),
    ];
    assert.deepStrictEqual(
      OccRanges.entries(mods),
      [Marker('OCC 1'), Item(2), Marker('Kumpulan 2: Dr Y'), Item(4)],
    );
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 2), set(2));
    assert.equal(OccRanges.pathLabel('Kumpulan 1 & 2: Dr Y'), 'OCC 1, 2');
  });

  test('a range word marker reads every OCC in its range', () => {
    const e = [Marker('OCC 1 until 3'), Item(1), Marker('OCC 4 hingga 5'), Item(2)];
    assert.deepStrictEqual(OccRanges.hidden(e, 2), set(2));
    assert.deepStrictEqual(OccRanges.hidden(e, 5), set(1));
  });

  test('an excluding title is not a marker', () => {
    const e = OccRanges.entries([
      mod(1, 'OCC 1', 'label'), mod(2, 'Lab A'),
      mod(3, 'All OCCs except OCC 3', 'label'), mod(4, 'Lab B'),
    ]);
    assert.deepStrictEqual(e, [Marker('OCC 1'), Item(2), Item(4)]);
  });

  test('an excluding section ends the range and is read by the verdict', () => {
    const mods = [
      mod(1, 'Lab A', { section: 'OCC 7 | Dr X', sectionId: 10 }),
      mod(2, 'Lab B', { section: 'All OCC except OCC 7', sectionId: 11 }),
    ];
    const e = OccRanges.entries(mods);
    assert.equal(OccRanges.hidden(e, 7).has(2), false);
    assert.deepStrictEqual(OccRanges.hidden(e, 3), set(1));
    const pathB = OccRanges.sections(mods, SectionOcc.paths(mods)).get(2);
    assert.equal(pathB.includes('OCC 7 | Dr X'), false);
    assert.equal(SectionOcc.verdict('Lab B', pathB, 7), Verdict.OTHER);
    assert.equal(SectionOcc.verdict('Lab B', pathB, 3), Verdict.COURSE_WIDE);
  });

  test('a marker with an exclusion drops the excluded OCC', () => {
    const e = OccRanges.entries([mod(1, 'OCC 1-5 except OCC 3', 'label'), mod(2, 'Lab')]);
    assert.deepStrictEqual(e, [Marker('OCC 1-5 except OCC 3'), Item(2)]);
    assert.deepStrictEqual(OccRanges.hidden(e, 3), set(2));
    assert.deepStrictEqual(OccRanges.hidden(e, 4), set());
  });

  test('own OCC as a numeric string', () => {
    assert.deepStrictEqual(OccRanges.hidden(three, '2'), OccRanges.hidden(three, 2));
    assert.deepStrictEqual(OccRanges.hidden(three, ''), set());
  });

  test('string ids nest a subsection child like numbers', () => {
    const numeric = [
      mod(1, 'A'),
      mod(2, 'Sub', 'subsection', { instance: 5 }),
      mod(3, 'C', { sectionId: 11 }),
      mod(4, 'Child', { sectionId: 99, itemId: 5 }),
    ];
    const strings = numeric.map((m) => Object.fromEntries(
      Object.entries(m).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v]),
    ));
    const order = (mods) => OccRanges.pageOrder(mods).map((m) => Number(m.cmid));
    assert.deepStrictEqual(order(strings), order(numeric));
    assert.deepStrictEqual(order(numeric), [1, 2, 4, 3]);
    assert.deepStrictEqual(OccRanges.entries(strings), OccRanges.entries(numeric));
  });

  test('a subsection marker ends where its subsection ends', () => {
    const mods = [
      mod(1, 'Dr A (OCC 2,3)', 'subsection', { section: 'Lecturers', sectionId: 10, instance: 1 }),
      mod(11, 'A notes', { section: 'Dr A (OCC 2,3)', sectionId: 20, itemId: 1 }),
      mod(2, 'Dr B', 'subsection', { section: 'Lecturers', sectionId: 10, instance: 2 }),
      mod(12, 'B notes', { section: 'Dr B', sectionId: 21, itemId: 2 }),
      mod(13, 'After', { section: 'Lecturers', sectionId: 10 }),
    ];
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 1), set(11));
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 2), set());
  });

  test('a plain subsection nested inside a subsection marker stays in its range', () => {
    const mods = [
      mod(1, 'OCC 4', 'subsection', { section: 'Topic 1', sectionId: 10, instance: 1 }),
      mod(7, 'Tutorials', 'subsection', { section: 'OCC 4', sectionId: 20, instance: 7, itemId: 1 }),
      mod(9, 'Tut 1', { section: 'Tutorials', sectionId: 30, itemId: 7 }),
      mod(14, 'Next', { section: 'Topic 1', sectionId: 10 }),
    ];
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 1), set(7, 9));
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 4), set());
  });

  test('a section title marker still covers its plain subsections', () => {
    const mods = [
      mod(1, 'Lab', 'subsection', { section: 'OCC 5', sectionId: 10, instance: 1 }),
      mod(11, 'Lab 1', { section: 'Lab', sectionId: 20, itemId: 1 }),
      mod(12, 'Quiz', { section: 'OCC 5', sectionId: 10 }),
    ];
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 1), set(1, 11, 12));
  });


  test('items after a section title marker in a later plain section are spilled', () => {
    const mods = [
      mod(1, 'Lab A', { section: 'Dr P (Occ 10, 11, 12 ONLY)', sectionId: 10 }),
      mod(2, 'Lab notes', { section: 'Lab Material', sectionId: 11 }),
    ];
    assert.deepStrictEqual(OccRanges.entries(mods), [Marker('Dr P (Occ 10, 11, 12 ONLY)'), Item(1), Item(2)]);
    assert.deepStrictEqual(OccRanges.spilled(mods), set(2));
  });

  test('an empty header section spills into the section after it', () => {
    const mods = [empty(2, 'Dr M OCC 11'), mod(3, 'Quiz 1', { section: 'Quizzes', sectionId: 3 })];
    assert.deepStrictEqual(OccRanges.spilled(mods), set(3));
  });

  test('betweenTwoOccSectionsBelongsToTheEarlier', () => {
    const mods = [
      empty(1, 'OCC/Group 12 | Dr A'),
      mod(11, 'Role Play', { section: 'Laureate Activity and Assessment 1 Submission', sectionId: 2 }),
      empty(3, 'OCC/Group 13 | Dr B'),
      mod(12, 'Manifesto', { section: 'LAUREATE ACTIVITIES', sectionId: 4 }),
      empty(5, 'OCC/Group 64| Dr C'),
      mod(13, 'Manifesto', { section: 'Laureate Activity and Assessment 1 Submission', sectionId: 6 }),
      empty(7, 'OCC/Group 69 | Dr D'),
      mod(14, 'Viva', { section: 'OCC/Group 69 | Dr D', sectionId: 7 }),
    ];
    const e = OccRanges.entries(mods);
    assert.deepStrictEqual(OccRanges.spilled(mods), set());
    assert.deepStrictEqual(OccRanges.hidden(e, 13), set(11, 13, 14));
    assert.deepStrictEqual(OccRanges.hidden(e, 12), set(12, 13, 14));
    const paths = OccRanges.sections(mods, new Map());
    assert.ok(paths.get(11).endsWith('OCC/Group 12 | Dr A'));
    assert.ok(paths.get(12).endsWith('OCC/Group 13 | Dr B'));
  });

  test('afterTheLastOccIsStillSpilled', () => {
    const mods = [
      empty(1, 'OCC 1 | Dr A'),
      mod(11, 'Lab', { section: 'Lab work', sectionId: 2 }),
      empty(3, 'OCC 2 | Dr B'),
      mod(12, 'Lab 2', { section: 'OCC 2 | Dr B', sectionId: 3 }),
      mod(13, 'Final exam info', { section: 'Final Exam', sectionId: 4 }),
    ];
    assert.deepStrictEqual(OccRanges.spilled(mods), set(13));
  });

  test('beforeTheFirstOccIsCommon', () => {
    const mods = [
      mod(10, 'Course outline', { section: 'General', sectionId: 9 }),
      empty(1, 'OCC 1'),
      mod(11, 'Lab', { section: 'Lab', sectionId: 2 }),
      empty(3, 'OCC 2'),
    ];
    const e = OccRanges.entries(mods);
    assert.deepStrictEqual(OccRanges.hidden(e, 2), set(11));
    assert.deepStrictEqual(OccRanges.hidden(e, 1), set());
  });

  test('aWeekSectionStillEndsARange', () => {
    const mods = [
      empty(1, 'OCC 1'),
      mod(11, 'Lab', { section: 'Lab', sectionId: 2 }),
      mod(12, 'Lecture', { section: 'Week 3', sectionId: 3 }),
      empty(4, 'OCC 2'),
    ];
    const e = OccRanges.entries(mods);
    assert.deepStrictEqual(OccRanges.hidden(e, 2), set(11));
    assert.ok(!OccRanges.hidden(e, 1).has(12));
    assert.ok(!OccRanges.hidden(e, 2).has(12));
  });

  test('subsection descendants and same-section items are not spilled', () => {
    const mods = [
      mod(1, 'Dr A (OCC 2,3)', 'subsection', { section: 'Lecturers', sectionId: 10, instance: 1 }),
      mod(11, 'A notes', { section: 'Dr A (OCC 2,3)', sectionId: 20, itemId: 1 }),
      mod(5, 'OCC 1', 'label', { section: 'Topic 1', sectionId: 30 }),
      mod(6, 'Lab', { section: 'Topic 1', sectionId: 30 }),
      mod(7, 'Lab 2', { section: 'Topic 2', sectionId: 31 }),
    ];
    assert.deepStrictEqual(OccRanges.spilled(mods), set(7));
  });

  test('a label marker inside a subsection does not cancel the subsection END', () => {
    const mods = [
      mod(1, 'Dr A (OCC 2,3)', 'subsection', { section: 'Lecturers', sectionId: 10, instance: 1 }),
      mod(11, 'OCC 2 & 3 only', 'label', { section: 'Dr A (OCC 2,3)', sectionId: 20, itemId: 1 }),
      mod(12, 'A task', { section: 'Dr A (OCC 2,3)', sectionId: 20, itemId: 1 }),
      mod(2, 'Dr B', 'subsection', { section: 'Lecturers', sectionId: 10, instance: 2 }),
      mod(13, 'B task', { section: 'Dr B', sectionId: 21, itemId: 2 }),
    ];
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 1), set(12));
  });

  test('a subsection range end restores the range that enclosed it', () => {
    const mods = [
      mod(1, 'Quiz A', { section: 'OCC 5', sectionId: 10 }),
      mod(2, 'OCC 6 Lab', 'subsection', { section: 'OCC 5', sectionId: 10, instance: 2 }),
      mod(21, 'Lab 6 task', { section: 'OCC 6 Lab', sectionId: 20, itemId: 2 }),
      mod(3, 'Quiz B', { section: 'OCC 5', sectionId: 10 }),
    ];
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 6), set(1, 3));
    assert.deepStrictEqual(OccRanges.hidden(OccRanges.entries(mods), 5), set(21));
  });
});
