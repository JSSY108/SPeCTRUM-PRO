# UI v2, part three: Calendar

The full-tab calendar. The popup and the rail's mini calendar didn't change. Built as look B1 "Quiet
classes" from the [mockup](../../../dev/plans/calendar-mockup.html), following the
[plan](../../../dev/plans/calendar-plan.md).

- Before: `4ade0dd`. After: `ec2fbd2` on `Joseph-Frontend-Changes-Part-2` (commits `fb5eac2`, `8a01232`,
  `ec2fbd2`). Part three was added to the part two branch, not to `Joseph-Frontend-Changes-Part-3`.
- The calendar didn't change in parts one and two, so "before" is `baseline/`.
- The main shots use the catalog's fixture, window (1440 × 900) and frozen clock (Wednesday 14 Oct 2026,
  09:30). The `extra-*.png` shots were taken during the build at other sizes, some with a fixture copy
  that adds 13 items on 20 Oct to show overflow.

## Full tab

| Before | After |
|---|---|
| ![](../baseline/full-calendar.png) | ![](full-calendar.png) |

**What changed**

- A toolbar above the grid holds the month arrows, the month title, Today, the week pill, the month's
  event count and four filter pills (Tutorial, Test, Attendance, Notice). The pills and the left rail's
  toggles are the same switches. The app header now just says "CALENDAR".
- The grid takes its layout from Jarvis: rounded, separate cells with gaps, 4, 5 or 6 rows as the month
  needs, filling the height. Today's date sits in a blue square. Each cell shows its item count.
- Items in a cell follow the Schedule App: tests, tutorials and notices are tinted chips with an icon,
  and they lead with the title, so two items from one course no longer both read "WIA1002". Classes are
  quiet lines: a green dot, the start time, and the course with its class type. In cells narrower
  than 156px (which includes a 1440px window) the time and chip icons drop out so the label fits.
- A cell shows only whole lines. The rest becomes "+N more".
- The day panel is always open on the right (under the grid below 1000px wide). It shows "Selected
  day", Today / Tomorrow / Yesterday or the date, and item and class counts, then groups Classes,
  Tutorials, Tests and Notices. Each row has a colour bar, the time when there is one, the title, a
  short detail line and one action: Take Attendance or PIN for a live class (otherwise Present,
  Scheduled or Ended), Submit, Details or View, Open. The hide × shows on hover.

**Dark and glass**

| | Before | After |
|---|---|---|
| Dark | ![](../baseline/full-calendar-dark.png) | ![](full-calendar-dark.png) |
| Glass | ![](../baseline/full-calendar-glass.png) | ![](full-calendar-glass.png) |

Glass and custom wallpapers keep the same cell gaps and shapes. The old glass rules for the count pills
and the 1px grid are gone.

## Extra shots

| Busy day (13 items), dark | Day panel groups, scrolled |
|---|---|
| ![](extra-overflow-day-dark.png) | ![](extra-day-panel-groups.png) |

| 900px wide | Bahasa Melayu | Light theme with a wallpaper |
|---|---|---|
| ![](extra-narrow-900.png) | ![](extra-bm.png) | ![](extra-light-wallpaper.png) |

## Known limits

- In a cell about 110px wide, a chip's title shows only its first eight or so characters. Two items that
  start the same way, such as two "Assignment …", still look alike in the grid; the day panel shows
  them in full.
- Tutorials in the test data show "Submitted" when they aren't. That is the existing "Not submitted"
  bug, deferred until the UI work is finished.

## Not captured

The PIN modal from the panel, the Submit and View links (they open SPeCTRUM), zh at full size, and a
light wallpaper photo.
