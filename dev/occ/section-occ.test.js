'use strict';
// Port of the Android app's SectionOccTest.kt (13 tests), plus the web extensions.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { loadOcc } = require('./load-occ');

const { OccMatcher, SectionOcc } = loadOcc();
const { Verdict } = OccMatcher;

const g13 = 'OCC/Group 13 | Dr. Mohamed Nashrudin Naharudin';
const g69 = 'OCC/Group 69 |  Dr. Hong Wei Han';
const g48 = 'OCC/Group 48| Dr. Amirah Shazana Magli';
const SEP = ' › ';

// MoodleClient.Module(cmid, course, name, modname, section, true)
function mod(cmid, name, modname, section, course = 27337) {
  return {
    cmid, courseId: course, name, modname, section, userVisible: true, sectionId: 0, instance: 0, sectionItemId: 0,
  };
}

// MoodleClient.Module(cmid, 27337, name, modname, section, true, sectionId, instance, sectionItemId)
function withIds(cmid, name, modname, section, sectionId, instance = 0, itemId = 0) {
  return {
    cmid, courseId: 27337, name, modname, section, userVisible: true, sectionId, instance, sectionItemId: itemId,
  };
}

test('pathResolvesThroughSubsection', () => {
  const paths = SectionOcc.paths([
    mod(1, 'Lecture & Class Acitivites ', 'subsection', g48),
    mod(1136795, 'Submission Laureate Assignment (Week 2)', 'assign', 'Lecture & Class Acitivites '),
    mod(1141757, 'UM Laurette Innovation Hackathon Group Activity', 'assign', g13),
  ]);
  assert.equal(paths.get(1136795), `Lecture & Class Acitivites${SEP}${g48}`);
  assert.equal(paths.get(1141757), g13);
  assert.deepStrictEqual(OccMatcher.mentions(paths.get(1136795) ?? ''), new Set([48]));
});

test('sameSubsectionNameResolvesByIdToOwnGroup', () => {
  const paths = SectionOcc.paths([
    withIds(1, 'Lecture & Class Activities', 'subsection', g48, 10, 501),
    withIds(2, 'Lecture & Class Activities', 'subsection', g13, 11, 502),
    withIds(3, 'Task A', 'assign', 'Lecture & Class Activities', 20, 0, 501),
    withIds(4, 'Task B', 'assign', 'Lecture & Class Activities', 21, 0, 502),
  ]);
  assert.equal(paths.get(3), `Lecture & Class Activities${SEP}${g48}`);
  assert.equal(paths.get(4), `Lecture & Class Activities${SEP}${g13}`);
  assert.equal(SectionOcc.verdict('Task A', paths.get(3) ?? '', 13), Verdict.OTHER);
  assert.equal(SectionOcc.verdict('Task B', paths.get(4) ?? '', 13), Verdict.MINE);
});

test('idWalkStopsWhenSubsectionModuleIsMissing', () => {
  const paths = SectionOcc.paths([withIds(3, 'Task', 'assign', 'Activities', 20, 0, 999)]);
  assert.equal(paths.get(3), 'Activities');
});

test('ambiguousNameWithoutIdsStopsAtLeaf', () => {
  const paths = SectionOcc.paths([
    mod(1, 'Activities', 'subsection', g48),
    mod(2, 'Activities', 'subsection', g69),
    mod(3, 'Task', 'assign', 'Activities'),
  ]);
  assert.equal(paths.get(3), 'Activities');
});

test('occNumbersDoNotMergeAcrossSegments', () => {
  const path = `Group Project OCC 5${SEP}2. Assessments`;
  assert.equal(SectionOcc.verdict('Report', path, 5), Verdict.MINE);
  assert.equal(SectionOcc.verdict('Report', path, 2), Verdict.OTHER);
});

test('subsectionsAreScopedPerCourse', () => {
  const paths = SectionOcc.paths([
    mod(1, 'Activities', 'subsection', g48, 1),
    mod(2, 'Task', 'assign', 'Activities', 2),
  ]);
  assert.equal(paths.get(2), 'Activities');
});

test('cycleStops', () => {
  const paths = SectionOcc.paths([
    mod(1, 'A', 'subsection', 'B'),
    mod(2, 'B', 'subsection', 'A'),
    mod(3, 'Task', 'assign', 'A'),
  ]);
  assert.equal(paths.get(3), `A${SEP}B`);
});

test('deepChainStopsAtFiveLevels', () => {
  const subs = [];
  for (let i = 1; i <= 8; i++) subs.push(mod(i, `S${i}`, 'subsection', `S${i + 1}`));
  const paths = SectionOcc.paths([...subs, mod(99, 'Task', 'assign', 'S1')]);
  assert.equal(paths.get(99), ['S1', 'S2', 'S3', 'S4', 'S5'].join(SEP));
});

test('gul1001ForOcc13', () => {
  const v = (name, section) => SectionOcc.verdict(name, section, 13);
  assert.equal(v('Week 2 - The Pass It On Cultural & Knowledge Contribution Project', g69), Verdict.OTHER);
  assert.equal(v('Week 3: Laureate 2036 Manifesto', g69), Verdict.OTHER);
  assert.equal(v('UM Laurette Innovation Hackathon Group Activity', g13), Verdict.MINE);
  assert.equal(v('The Laureate 2036 Digital Manifesto & Time Capsule Letter', 'LAUREATE ACTIVITIES'), Verdict.COURSE_WIDE);
});

test('subsectionGroupMakesOtherForOcc13', () => {
  assert.equal(
    SectionOcc.verdict('Submission Laureate Assignment (Week 2)', `Lecture & Class Acitivites${SEP}${g48}`, 13),
    Verdict.OTHER,
  );
});

test('nameMentioningOccBeatsSection', () => {
  assert.equal(SectionOcc.verdict('OCC 13 Lab', 'OCC/Group 69', 13), Verdict.MINE);
});

test('unknownOccIsUnclearForOccSection', () => {
  assert.equal(SectionOcc.verdict('Week 3: Laureate 2036 Manifesto', g69, null), Verdict.UNCLEAR);
});

test('noSectionFallsBackToName', () => {
  assert.equal(SectionOcc.verdict('Lab 3', '', 13), Verdict.COURSE_WIDE);
  assert.equal(SectionOcc.verdict('Lab 3 - OCC12 Submission', '', 13), Verdict.OTHER);
});

describe('web extensions', () => {
  const path = `Week 3${SEP}All OCC except OCC 7`;

  test('section that excludes an OCC', () => {
    assert.equal(SectionOcc.verdict('Lab 1', path, 7), Verdict.OTHER);
    assert.equal(SectionOcc.verdict('Lab 1', path, 8), Verdict.COURSE_WIDE);
    assert.equal(SectionOcc.verdict('Lab 1', path, null), Verdict.UNCLEAR);
  });

  test('a name that names an OCC still beats an excluding section', () => {
    assert.equal(SectionOcc.verdict('OCC 8 Lab', path, 8), Verdict.MINE);
  });

  test('a name with its own exclusion beats the section', () => {
    assert.equal(SectionOcc.verdict('Lab not for OCC 4', `Week 1${SEP}OCC 4`, 4), Verdict.OTHER);
  });

  test('a named section that also excludes the same OCC is OTHER', () => {
    assert.equal(SectionOcc.verdict('Lab', 'OCC 1, 2, 3 kecuali OCC 2', 2), Verdict.OTHER);
    assert.equal(SectionOcc.verdict('Lab', 'OCC 1, 2, 3 kecuali OCC 2', 1), Verdict.MINE);
  });

  test('a name with an exclusion still reads the section', () => {
    assert.equal(SectionOcc.verdict('Lab 2 (not for OCC 2)', `Labs${SEP}OCC 5`, 3), Verdict.OTHER);
    assert.equal(SectionOcc.verdict('Lab 2 (not for OCC 2)', `Labs${SEP}OCC 5`, 5), Verdict.MINE);
    assert.equal(SectionOcc.verdict('Lab 2 (not for OCC 2)', `Labs${SEP}OCC 5`, 2), Verdict.OTHER);
  });

  test('a numeric string for the own OCC', () => {
    assert.equal(SectionOcc.verdict('Lab 1', 'OCC 3', '3'), Verdict.MINE);
  });

  test('paths accept string ids', () => {
    const str = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v]));
    const paths = SectionOcc.paths([
      str(withIds(1, 'Lecture & Class Activities', 'subsection', g48, 10, 501)),
      str(withIds(2, 'Lecture & Class Activities', 'subsection', g13, 11, 502)),
      str(withIds(4, 'Task B', 'assign', 'Lecture & Class Activities', 21, 0, 502)),
    ]);
    assert.equal(paths.get(4), `Lecture & Class Activities${SEP}${g13}`);
  });
});
