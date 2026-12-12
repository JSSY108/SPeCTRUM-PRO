# UI v2, part one: Due and Updates

Full-tab workstation only. **Due** replaces Timeline and **Updates** replaces List.

- Before: `b878ec0`. After: `c5f8505` on `Joseph-Frontend-Changes`.
- Both sides use the same fixture data, window size (1440 × 900) and frozen clock (14 Oct 2026, 09:30).
- Plan and mockup: [due-updates-plan.md](../../../dev/plans/due-updates-plan.md).

## Timeline → Due

| Before: Timeline | After: Due |
|---|---|
| ![](../baseline/full-timeline.png) | ![](full-due.png) |

**What changed**

- Day columns that scrolled sideways are now one list grouped by urgency: Overdue, This week, Later, No
  deadline, and a Done section that starts closed. Empty groups don't appear.
- Only assignments and quizzes are listed. Timeline also showed classes to check in to and
  announcements. Attendance is still in Calendar; announcements moved to Updates.
- Clicking a row opens a detail pane with the due time, time left, status, description and attachments,
  plus "Submit on SPeCTRUM" (or "Open quiz") and "Hide from Due".
- Countdown tags are grey, except red when overdue and yellow when due within 24 hours.
- Each group folds away and stays that way on the next visit.
- A summary line counts open, overdue and due-in-24-hours items.
- The month arrows, Today button and week pill are hidden here.

**New: Board layout and course filter**

| Board | Course dropdown |
|---|---|
| ![](full-due-board.png) | ![](full-due-course-dropdown.png) |

Board shows the four open groups as columns. The course filter is shared with Updates and is remembered.

**Dark and glass**

| | Before | After |
|---|---|---|
| Dark | ![](../baseline/full-timeline-dark.png) | ![](full-due-dark.png) |
| Glass | ![](../baseline/full-timeline-glass.png) | ![](full-due-glass.png) |

## List → Updates

| Before: List | After: Updates |
|---|---|
| ![](../baseline/full-list.png) | ![](full-updates.png) |

**What changed**

- List mixed assignments, attendance and announcements for one course at a time. Updates shows
  announcements only, from all courses together.
- Groups are Starred, New since last visit, then one per month. "By course" groups by course instead.
- The announcement opens in a pane beside the list, with sender, date, OCC, full text and attachments.
  Before, "Open Full" opened a modal over the page.
- Announcements can be starred, which keeps them at the top.
- "Mark all read" clears the New group. Opening a row marks that one as seen.
- The Newest / Oldest sort is gone; newest is always first.

| By course | Starred |
|---|---|
| ![](full-updates-by-course.png) | ![](full-updates-starred.png) |

**Dark and glass**

| | Before | After |
|---|---|---|
| Dark | ![](../baseline/full-list-dark.png) | ![](full-updates-dark.png) |
| Glass | ![](../baseline/full-list-glass.png) | ![](full-updates-glass.png) |

## Left rail

| Before | After |
|---|---|
| ![](../baseline/full-calendar.png) | ![](full-calendar.png) |

- The view buttons at the bottom left were Timeline, Calendar, List, Timetable. They are now Due,
  Updates, Calendar, Timetable.
- Due has a red badge with the overdue count. Updates has a badge with the new count. Both hide at zero.
- A saved Timeline or List view opens Due or Updates.

## What stayed the same

Every catalogued surface was rendered from both commits and compared pixel by pixel.

- Calendar, Timetable, Materials, Preferences, the attendance-rate popover and the edit-class modal
  differ only in the left rail. The Logs drawer differs only in the rail and a few characters of log text.
- The popup, the other modals, the preferences cards, the content-script banners and the PPTX reader are
  the same. Two shots (popup timetable, floating panel) differ by 30 pixels or fewer, about what two
  runs of the old version differ by.
- The announcement modal itself is identical when opened over Calendar in both versions.

## Seen in these screenshots

- **The same assignment says "Submitted" before and "Not submitted" after.** The fixture says "Not
  submitted", so Due is right here. The older cards look for the word "submitted" anywhere in the status,
  and "Not submitted" contains it (`computeAssignmentCardViewModel` in
  `frontend/activities/card-views.js`). Calendar and the popup still use those cards. Part one didn't
  cause this or fix it. `calculateAssignmentTiming` in `backend/fetchers/date-parsing.js` has the same
  match, so an item synced with that status can be marked submitted in Due too.
- "No description on SPeCTRUM" and "This announcement has no text." appear because the screenshots run
  offline. The fixture has no bodies or attachments.

## Not captured

The New since last visit group, the Updates badge, the Done and No deadline sections in the list, loaded
descriptions and attachments, the BM and 中 versions, and anything from a real SPeCTRUM account.
