# InkScope design

The clickable designs are Claude artifacts. This file records what we decided and why.

| Screen | Design | Status |
| --- | --- | --- |
| Worksheet | [InkScope Worksheet design](https://claude.ai/artifact/RrvuUbbkFwxybdAEE5XT4w) | Approved, 31 December 2026 |

The link is private to the owner until they share it.

## Worksheet: compared with the original design

The second version follows the original closely. The first one was too plain.

| Decision | What |
| --- | --- |
| **Keep** | The five tabs: Worksheet, Graph, Analysis, Manuscript, Library. Tabs that are not ready say when they come. |
| **Keep** | Project Explorer, with the list of columns below it |
| **Keep** | Colored graph buttons, yellow label rows, the `F(x)=` row, and headings such as `B(Y)` |
| **Keep** | Column Properties panel with sections that fold, and the original icons and Inter font |
| **Change** | The menu sits in the title bar, with Windows buttons on the right and Ctrl shortcuts |
| **Change** | The window fills the screen, with solid colors instead of a wallpaper and blur. This is also faster. |
| **Change** | Edits apply at once, with undo. Edited cells are yellow, and pointing at one shows the old value. |
| **Change** | "Review changes" became "Import data". Approval is only for the paper, in Phase 9. |
| **Change** | Blue is slightly darker, so white text on it is easy to read |
| **Change** | The Project Explorer is neutral gray instead of blue and lavender, including its folders and selected rows |
| **Add** | Quick look: a small live curve of the selected column |
| **Add** | Sort, Filter and Formula. Sorting and filtering change only the view, and row numbers stay with their data. |

## Shared style

| Part | Choice |
| --- | --- |
| Font | Inter, included with the app so it looks the same on Windows, Mac and Linux. 13.5 px; 12 px is the smallest. |
| Icons | The line icons from the original design |
| Main blue | `#0A6FE6`; text and links `#0062D1`; selection `#D5E9FF` and `#E0EEFF` |
| Text | `#202228`, quiet text `#555E6D` |
| Project list | Gray `#F4F4F5`, selected row `#DEDEDF`, lines `#D9D9DC`. No blue. |
| Label rows | Yellow `#FFF9DD`; formulas `#F7F3FD` with purple text; edited cells `#FFF0C5` |
| Data colors | Blue `#087AFF`, red `#F0523A`, green `#0B957C`; calculated columns purple `#7551CB` |
| Sizes | Buttons 30 to 33 px high, rows 30 px (24 px when compact), corners 7 to 10 px |
| Keyboard focus | 2 px blue outline |

## Rules the design follows

- Never average columns that have different units. The status bar says why instead.
- Never change a cell to something that is not a number. Say what was refused.
- Formulas allow only a fixed list of functions, and only columns to the left. This also prevents circular formulas.
- Below 1,160 px the properties panel closes; below 940 px the project list closes. Both can be opened again.

## Not in this design yet

Import, Export, the graph buttons and the Graph tab show a message. They are the next screens to design. The sample uses the first three samples of each material from `fixtures/real/materials/`.
