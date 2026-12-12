# UI v2, part two: Weekly timetable

The timetable in the popup and the full-tab workstation. The calendar comes in part three.

- Before: `7c99119`. After: `1da9869` on `Joseph-Frontend-Changes-Part-2`.
- Both sides use the same fixture data, window sizes (popup 780 × 600, full tab 1440 × 900) and frozen
  clock (Wednesday 14 Oct 2026, 09:30).
- `before-*.png` here were rendered from `7c99119`, because `baseline/` has no dark or glass timetable.

## Full tab

| Before | After |
|---|---|
| ![](../baseline/full-timetable.png) | ![](full-timetable.png) |

**What changed**

- The toolbar moved from the bottom to the top. The "Spectrum Pro Academic Timetable" title and icon
  are gone, since the header already says Spectrum Pro.
- The term card shows only the year (`TERM: 2026/2027`). The semester has its own card (`SEM: I`). The
  count reads "x classes" instead of "x contact sessions".
- Export is one button with a menu holding CSV, PNG and PDF.
- "1 Page" is now Fit/Expand, left of Export. The label says what a click will do: Fit with inward
  corners, Expand with outward corners.
- Add Class is a round + button at the bottom right. Hovering or focusing it shows "Add event".
- Import .ics is gone. Someone who imported a file before still sees a small pill with its name and an
  × to remove it, since the import replaces their timetable.
- Only the vertical layout is left. A saved horizontal choice is cleared.
- An hour is 72px tall instead of 115px, and empty hours are no longer squashed, so every hour is the
  same height.
- Monday to Saturday are equal widths. Sunday appears, at the same width, only when it has a class.
- The day names sit in one rounded card above the grid. Hour labels sit on their hour lines.
- Each course has its own pastel fill with a matching outline, the same in light, dark and glass, with
  dark text. The text is centred: code, acronym, type, name, time, venue, OCC. Classes under 1.5 hours
  put time, venue and OCC on one line, and classes under 40 minutes show only the header.
- Only classes that actually overlap are drawn side by side. Before, one overlap narrowed every class
  that day.
- The course code is never cut. When a card is narrow the acronym goes first, then the type tag and the
  live label move to their own line or hide.

**Dark and glass**

| | Before | After |
|---|---|---|
| Dark | ![](before-full-timetable-dark.png) | ![](full-timetable-dark.png) |
| Glass | ![](before-full-timetable-glass.png) | ![](full-timetable-glass.png) |

**Fit, Export menu and the + button**

| Fit | Export menu | + button hover |
|---|---|---|
| ![](full-timetable-fit.png) | ![](full-timetable-export-menu.png) | ![](full-timetable-add-hover.png) |

The capture script takes the Fit shot first and Fit is remembered, so the Export menu and hover shots
are also in Fit view. In Fit view the grid stops above the + button, so it never covers a class.

## Popup

| Before | After |
|---|---|
| ![](../baseline/popup-timetable.png) | ![](popup-timetable.png) |

Same changes. The toolbar's left side (term, sem, count) was hidden in the popup before and is shown
now, on one row with Fit and Export.

## Exports

PNG and PDF use the equal day widths too. Their look is otherwise unchanged, including the course
colours and the shorter empty hours.

## Not captured

The old-import pill, overlapping classes, the BM and 中 labels, the floating panel (which scrolls
sideways at 440px), and the exported files themselves. Escape closing only the Export menu in Chrome's
real extension popup has not been tried by hand.
