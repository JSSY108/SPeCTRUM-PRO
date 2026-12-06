'use strict';
// Port of the Android app's OccSplitTest.kt (30 tests), plus the web extensions.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { loadOcc } = require('./load-occ');

const { OccMatcher, OccSplit } = loadOcc();

const set = (...n) => new Set(n);

const intro = '<p>Dear OCC7, OCC8, and OCC9 Students,</p><p></p>' +
  '<p>Following the haze, all sessions for OCC7, OCC8, and OCC9 will be online.</p>' +
  '<p>Please join through Microsoft Teams:</p><ul>';
const li7 = '<li><p><strong>OCC7 (AD – Dr. Adeleh):</strong> <code>kuv67qe</code></p></li>';
const li8 = '<li><p><strong>OCC8 (AD – Dr. Adeleh):</strong> <code>qjzyn00</code></p></li>';
const li9 = '<li><p><strong>OCC9 (AD – Dr. Adeleh):</strong> 6t1i8q9</p></li>';
const outro = '</ul><p>Please check your Teams channels regularly.</p><p>Best regards,<br /><br />Dr. Adeleh</p>';
const wix = intro + li7 + li8 + li9 + outro;

// What is left of outro when its text blocks are cut: the list close and the tags around the br-separated lines.
const emptyTail = '</ul><p></p>';

test('leadingReadsMarkersAtTheStart', () => {
  assert.deepStrictEqual(OccMatcher.leading('OCC 1'), set(1));
  assert.deepStrictEqual(OccMatcher.leading('OCC1:'), set(1));
  assert.deepStrictEqual(OccMatcher.leading('Occ. 1'), set(1));
  assert.deepStrictEqual(OccMatcher.leading('OCC 1 & 2'), set(1, 2));
  assert.deepStrictEqual(OccMatcher.leading('OCC 1-3'), set(1, 2, 3));
  assert.deepStrictEqual(OccMatcher.leading('Group 1'), set(1));
  assert.deepStrictEqual(OccMatcher.leading('• OCC 4'), set(4));
  assert.deepStrictEqual(OccMatcher.leading('OCC/Group 13'), set(13));
});

test('leadingIgnoresMarkersInsideTheText', () => {
  assert.deepStrictEqual(OccMatcher.leading('Dear OCC 7 students'), set());
  assert.deepStrictEqual(OccMatcher.leading('Tutorial: OCC1'), set());
});

test('middleOccKeepsTheIntroAndItsOwnItemOnly', () => {
  const r = OccSplit.post(wix, 8);
  assert.equal(r.html, intro + li8 + emptyTail);
  assert.deepStrictEqual(r.hidden, set(7, 9));
});

test('firstOccKeepsTheIntroAndItsOwnItemOnly', () => {
  const r = OccSplit.post(wix, 7);
  assert.equal(r.html, intro + li7 + emptyTail);
  assert.deepStrictEqual(r.hidden, set(8, 9));
});

test('lastOccKeepsItsOwnItemAndTheClosingParagraphsThatRunOnFromIt', () => {
  const r = OccSplit.post(wix, 9);
  assert.equal(r.html, intro + li9 + outro);
  assert.deepStrictEqual(r.hidden, set(7, 8));
});

test('unknownOccLeavesThePostAlone', () => {
  const r = OccSplit.post(wix, null);
  assert.equal(r.html, wix);
  assert.deepStrictEqual(r.hidden, set());
});

test('postWithoutMarkersIsUnchanged', () => {
  const html = '<p>Dear students,</p><p>Class is online.</p>';
  const r = OccSplit.post(html, 3);
  assert.equal(r.html, html);
  assert.deepStrictEqual(r.hidden, set());
});

test('occWithNoMarkerKeepsOnlyWhatComesBeforeTheFirstMarker', () => {
  const r = OccSplit.post(wix, 5);
  assert.equal(r.html, intro + emptyTail);
  assert.deepStrictEqual(r.hidden, set(7, 8, 9));
});

test('plainTextLinesBelongToTheMarkerAboveThem', () => {
  const html = 'Intro\nOCC 1: a\nmore for one\nOCC 2: b\nThanks';
  const two = OccSplit.post(html, 2);
  assert.equal(two.html, 'Intro\nOCC 2: b\nThanks');
  assert.deepStrictEqual(two.hidden, set(1));
  const one = OccSplit.post(html, 1);
  assert.equal(one.html, 'Intro\nOCC 1: a\nmore for one\n');
  assert.deepStrictEqual(one.hidden, set(2));
});

test('headingMarkersRunOnAcrossBlankParagraphsUntilTheNextMarker', () => {
  const html = '<p>OCC 1</p><p>room A</p><p></p><p>OCC 2</p><p>room B</p><p></p><p>Regards</p>';
  const two = OccSplit.post(html, 2);
  assert.equal(two.html, '<p>OCC 2</p><p>room B</p><p></p><p>Regards</p>');
  assert.deepStrictEqual(two.hidden, set(1));
  const one = OccSplit.post(html, 1);
  assert.equal(one.html, '<p>OCC 1</p><p>room A</p><p></p>');
  assert.deepStrictEqual(one.hidden, set(2));
});

test('headingMarkersRunOnAcrossHeadingsAndPastTheEndOfTheirList', () => {
  const html = '<p>OCC 1</p><ul><li>a</li></ul><h3>Notes</h3><p>x</p><p>OCC 2</p><p>y</p>';
  const one = OccSplit.post(html, 1);
  assert.equal(one.html, '<p>OCC 1</p><ul><li>a</li></ul><h3>Notes</h3><p>x</p>');
  assert.deepStrictEqual(one.hidden, set(2));
  const two = OccSplit.post(html, 2);
  assert.equal(two.html, '<ul></ul><p>OCC 2</p><p>y</p>');
  assert.deepStrictEqual(two.hidden, set(1));
});

test('lastMarkerRunsToTheEndOfThePost', () => {
  const html = '<p>OCC 1</p><p>Room A</p><p>OCC 2</p><p>Room B</p><p>Quiz on Friday is for everyone.</p><p>Regards</p>';
  const one = OccSplit.post(html, 1);
  assert.equal(one.html, '<p>OCC 1</p><p>Room A</p>');
  assert.deepStrictEqual(one.hidden, set(2));
  const two = OccSplit.post(html, 2);
  assert.equal(two.html, '<p>OCC 2</p><p>Room B</p><p>Quiz on Friday is for everyone.</p><p>Regards</p>');
  assert.deepStrictEqual(two.hidden, set(1));
  const three = OccSplit.post(html, 3);
  assert.equal(three.html, '');
  assert.deepStrictEqual(three.hidden, set(1, 2));
});

test('lastMarkerBeforeAListCoversTheListAndWhatFollows', () => {
  const html = '<p>OCC 1:</p><ul><li>a</li><li>b</li></ul><p>Please check Teams.</p>';
  const other = OccSplit.post(html, 2);
  assert.equal(other.html, '<ul></ul>');
  assert.deepStrictEqual(other.hidden, set(1));
});

test('lastInlineMarkerOwnsTheTrailingParagraph', () => {
  const html = '<p>OCC 2: moved to room A</p><p>Bring your laptop</p>';
  const one = OccSplit.post(html, 1);
  assert.equal(one.html, '');
  assert.deepStrictEqual(one.hidden, set(2));
});

test('blankParagraphsOfAnyKindDoNotEndAPart', () => {
  for (const blank of ['&#160;', '&#xa0;', ' ']) {
    const html = `<p>OCC 1</p><p>Room A</p><p>${blank}</p><p>Everyone: lunch at 1</p>`;
    assert.equal(OccSplit.post(html, 2).html, '');
    const withNext = `<p>OCC 1</p><p>Room A</p><p>${blank}</p><p>OCC 2</p><p>Everyone</p>`;
    assert.equal(OccSplit.post(withNext, 1).html, `<p>OCC 1</p><p>Room A</p><p>${blank}</p>`);
  }
});

test('textOutsideTagsInsideAnotherOccsPartIsDropped', () => {
  const html = 'Intro text <p>OCC 1: a</p>loose text<p>OCC 2: b</p>';
  const two = OccSplit.post(html, 2);
  assert.equal(two.html, 'Intro text <p>OCC 2: b</p>');
  assert.deepStrictEqual(two.hidden, set(1));
  const one = OccSplit.post(html, 1);
  assert.equal(one.html, 'Intro text <p>OCC 1: a</p>loose text');
  assert.deepStrictEqual(one.hidden, set(2));
});

test('brSeparatedLinesAreBlocks', () => {
  const html = '<p>OCC 1: Room A<br>OCC 2: Room B<br>Everyone: bring laptops</p>';
  const two = OccSplit.post(html, 2);
  assert.equal(two.html, '<p>OCC 2: Room B<br>Everyone: bring laptops</p>');
  assert.deepStrictEqual(two.hidden, set(1));
  const one = OccSplit.post(html, 1);
  assert.equal(one.html, '<p>OCC 1: Room A<br></p>');
  assert.deepStrictEqual(one.hidden, set(2));
});

test('listItemWithNestedListIsOneBlock', () => {
  const r = OccSplit.post('<ul><li>OCC 1: a<br>x<ul><li>n</li></ul></li><li>OCC 2: b</li></ul>', 2);
  assert.equal(r.html, '<ul><li>OCC 2: b</li></ul>');
  assert.deepStrictEqual(r.hidden, set(1));
});

test('unclosedParagraphsAreLeftAlone', () => {
  const html = '<p>OCC 1: room A<p>OCC 2: room B<p>Regards</p>';
  const r = OccSplit.post(html, 2);
  assert.equal(r.html, html);
});

test('unclosedParagraphMixedWithClosedOnesKeepsTheOccsOwnText', () => {
  const html = '<p>OCC 1: a<p>OCC 2: b</p><p>OCC 3: c</p>';
  const three = OccSplit.post(html, 3);
  assert.equal(three.html, '<p>OCC 1: a<p>OCC 3: c</p>');
  assert.deepStrictEqual(three.hidden, set(2));
});

test('bareGroupScheduleWithoutOccWordingIsUnchanged', () => {
  const schedule = '<ul><li>Group 1: 9.00am</li><li>Group 2: 9.30am</li><li>Group 3: 10.00am</li></ul>';
  assert.equal(OccSplit.post(schedule, 3).html, schedule);
  const ranges = '<p>Group 1-5 present Monday, group 6-10 present Tuesday.</p>';
  assert.equal(OccSplit.post(ranges, 7).html, ranges);
});

test('bareGroupBlocksSplitWhenThePostNamesOccs', () => {
  const post = '<p>Dear all, class is for OCC 1 and OCC 2.</p><ul><li>Group 1: 9.00am</li><li>Group 2: 9.30am</li></ul><p>Thanks</p>';
  const r = OccSplit.post(post, 2);
  assert.equal(r.html, '<p>Dear all, class is for OCC 1 and OCC 2.</p><ul><li>Group 2: 9.30am</li></ul><p>Thanks</p>');
  assert.deepStrictEqual(r.hidden, set(1));
  const one = OccSplit.post(post, 1);
  assert.equal(one.html, '<p>Dear all, class is for OCC 1 and OCC 2.</p><ul><li>Group 1: 9.00am</li></ul>');
  assert.deepStrictEqual(one.hidden, set(2));
});

test('groupSentencesAreNotMarkersEvenWhenThePostNamesOccs', () => {
  const a = '<p>Dear OCC 5 students,</p><p>Group 3 must resubmit their slides.</p><p>The final exam is on 12 Jan.</p>';
  assert.equal(OccSplit.post(a, 5).html, a);
  const b = '<p>Dear OCC 5,</p><p>Group 2 Project marks are out.</p><p>Exam is on Friday.</p>';
  assert.equal(OccSplit.post(b, 5).html, b);
  const c = '<p>Dear OCC 12 students,</p><ol><li>Group 1: 9.00am</li><li>Group 2: 9.30am</li></ol><p>Slides are due on Friday.</p>';
  assert.equal(OccSplit.post(c, 12).html, c);
});

test('markerThatNamesOtherOccsStartsAPartForAllOfThem', () => {
  const a = '<p>OCC 1: a</p><p>OCC 2 (Group 2)</p><p>Room B</p>';
  assert.equal(OccSplit.post(a, 2).html, '<p>OCC 2 (Group 2)</p><p>Room B</p>');
  const b = '<p>OCC 1: a</p><p>OCC 8 (merged with OCC 9)</p><p>Room B</p><p>OCC 3: c</p>';
  assert.equal(OccSplit.post(b, 8).html, '<p>OCC 8 (merged with OCC 9)</p><p>Room B</p>');
  assert.equal(OccSplit.post(b, 9).html, '<p>OCC 8 (merged with OCC 9)</p><p>Room B</p>');
  const one = OccSplit.post(b, 1);
  assert.equal(one.html, '<p>OCC 1: a</p>');
  assert.deepStrictEqual(one.hidden, set(3, 8, 9));
});

test('looseTextAndMarkupNamingMyOccSurvivesInsideAnotherPart', () => {
  assert.equal(OccSplit.post('<p>OCC 1: a</p><div>OCC 2: b</div><p>Regards</p>', 2).html, '<div>OCC 2: b</div>');
  const table = '<table><tr><td>OCC 2</td><td>Room B</td></tr></table>';
  assert.equal(OccSplit.post(`<p>OCC 1: a</p>${table}`, 2).html, table);
  assert.equal(OccSplit.post('<p>OCC 1: a</p>Also open to OCC 2<p>OCC 3: c</p>', 2).html, 'Also open to OCC 2');
});

test('imagesInsideAnotherOccsPartAreDropped', () => {
  const r = OccSplit.post('<p>OCC 1</p><img src="a.png"><p>OCC 2</p>', 2);
  assert.equal(r.html, '<p>OCC 2</p>');
  assert.deepStrictEqual(r.hidden, set(1));
});

test('brWithAttributesStillSeparatesLines', () => {
  const r = OccSplit.post('<p>OCC 1: a<br class="x">OCC 2: b</p>', 2);
  assert.equal(r.html, '<p>OCC 2: b</p>');
  assert.deepStrictEqual(r.hidden, set(1));
});

test('plainTextWithALessThanSignStillSplitsByLines', () => {
  const html = 'OCC 1: a\nOCC 2: b\nmarks < 50 fail';
  assert.equal(OccSplit.post(html, 2).html, 'OCC 2: b\nmarks < 50 fail');
  assert.equal(OccSplit.post(html, 1).html, 'OCC 1: a\n');
});

test('blockMentioningMyOccIsNeverDropped', () => {
  const r = OccSplit.post('<p>OCC 1</p><p>Room A, also open to OCC 2</p><p>OCC 3</p><p>x</p>', 2);
  assert.equal(r.html, '<p>Room A, also open to OCC 2</p>');
  assert.deepStrictEqual(r.hidden, set(1, 3));
});

test('separatorHeavyTextDoesNotBacktrackForever', () => {
  assert.deepStrictEqual(OccMatcher.mentions('OCC 1' + ' ,   '.repeat(20) + 'x'), set(1));
});

describe('web extensions', () => {
  test('kumpulan markers split a post like group markers', () => {
    const html = '<p>Dear OCC 1 and OCC 2 students,</p><p>Kumpulan 1: 9.00am</p><p>Kumpulan 2: 9.30am</p>';
    const two = OccSplit.post(html, 2);
    assert.equal(two.html, '<p>Dear OCC 1 and OCC 2 students,</p><p>Kumpulan 2: 9.30am</p>');
    assert.deepStrictEqual(two.hidden, set(1));
  });

  test('a marker that mentions kumpulan in brackets still keeps its own part', () => {
    const html = '<p>OCC 1: a</p><p>OCC 2 (Kumpulan 2)</p><p>Room B</p>';
    assert.equal(OccSplit.post(html, 2).html, '<p>OCC 2 (Kumpulan 2)</p><p>Room B</p>');
  });

  test('range words in a marker', () => {
    const html = '<p>OCC 1 until 3</p><p>Room A</p><p>OCC 4: b</p>';
    assert.equal(OccSplit.post(html, 2).html, '<p>OCC 1 until 3</p><p>Room A</p>');
    assert.equal(OccSplit.post(html, 4).html, '<p>OCC 4: b</p>');
  });

  test('an exclusion line is not a marker', () => {
    const html = '<p>OCC 1: a</p><p>Not for OCC 3</p><p>Bring ID</p>';
    const r = OccSplit.post(html, 3);
    assert.equal(r.html, '');
    assert.deepStrictEqual(r.hidden, set(1));
  });

  test('own OCC as a numeric string', () => {
    const a = OccSplit.post(wix, '8');
    const b = OccSplit.post(wix, 8);
    assert.equal(a.html, b.html);
    assert.deepStrictEqual(a.hidden, b.hidden);
    assert.equal(OccSplit.post(wix, '').html, wix);
  });
});
