# InkScope design

The clickable designs are Claude artifacts. This file records what we decided and why.

| Screen | Design | Status |
| --- | --- | --- |
| Worksheet | [InkScope Worksheet design](https://claude.ai/artifact/RrvuUbbkFwxybdAEE5XT4w) | Waiting for approval |

The link is private to the owner until they share it.

## Worksheet: compared with the old design

| Decision | What |
| --- | --- |
| **Keep** | Project list on the left, table in the middle, column details on the right, sheet tabs at the bottom |
| **Keep** | Column letters with their role (X or Y), and rows for name, units and comments |
| **Keep** | A colored line above each group of columns, and quick statistics |
| **Change** | Windows title bar and menu, solid panels, Segoe UI, wide scrollbars, Ctrl shortcuts |
| **Change** | Edits apply at once, with undo. An orange mark shows an edited cell, and pointing at it shows the old value. |
| **Change** | Sorting and filtering change only the view. Row numbers stay with their data, and one click shows everything again. |
| **Change** | The formula row appears as a comment on calculated columns, so it takes no space when unused |
| **Remove** | Wallpaper, blur, Mac window buttons, and the "Review changes" button (approval is only for the paper, in Phase 9) |
| **Remove** | Analysis, Manuscript and Library tabs, until those phases are ready |
| **Add** | Quick look: a small live curve of the selected column |
| **Add** | Import data and Make graph buttons |

## Shared style

| Part | Choice |
| --- | --- |
| Interface font | Segoe UI Variable, 13 px; 12 px is the smallest |
| Formula font | Cascadia Mono |
| Main blue | `#0A5FC4`, hover `#084B9B`, selection `#D4E4F8` and `#E3EEFB` |
| Text | `#1B1F27`, quiet text `#535C6C` |
| Surfaces | White, panels `#F3F5F9`, title bar `#E9EDF4`, lines `#D5DBE5` |
| Data colors | Blue `#0A5FC4`, orange `#B3470A`, teal `#0B7566`; calculated columns purple `#6B3FB8` |
| Sizes | Controls 30 px high, rows 26 px (22 px when compact), corners 5 to 8 px |
| Keyboard focus | 2 px blue outline |

## Rules the design follows

- Never average columns that have different units. The status bar says why instead.
- Never change a cell to something that is not a number. Say what was refused.
- Formulas allow only a fixed list of functions, and only columns to the left. This also prevents circular formulas.
- Below 1,180 px the details panel closes; below 900 px the project list closes. Both can be opened again.

## Not in this design yet

Import, Export, Make graph and the Graph tab show a message. They are the next screens to design. The sample uses the first three samples of each material from `fixtures/real/materials/`.
