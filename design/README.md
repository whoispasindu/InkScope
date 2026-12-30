# InkScope design

The clickable designs are Claude artifacts. This file records what we decided and why.

| Screen | Design | Status |
| --- | --- | --- |
| Worksheet | [InkScope Worksheet design](https://claude.ai/artifact/RrvuUbbkFwxybdAEE5XT4w) | Approved, 31 December 2026 |
| Graph | Same artifact, the frame called Graph | Approved, 31 December 2026 |
| Start | Same artifact, the frame called Start | Waiting for approval |
| Import | Same artifact, the frame called Import | Waiting for approval |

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

## Graph: compared with the original design

| Decision | What |
| --- | --- |
| **Keep** | Graph tabs, tools on the left, millimetre rulers, Object Manager, plot buttons at the bottom, and Plot Details on the right |
| **Change** | Plot Details has four tabs: Plot, Axes, Error bars and Page. One long list was hard to search. |
| **Change** | The page has a real size in millimetres, with 85, 120 and 180 mm ready to choose. 100% zoom is the real size. |
| **Change** | Every change applies at once, with undo |
| **Add** | Click a point to see its values and where it comes from. "Show in data" opens the table below the graph, and clicking a cell there selects its point. |
| **Add** | Error bars name what they show (SD, SE or 95% confidence), with a sentence ready for the figure caption |
| **Add** | A line at the bottom checks the width and the smallest text, and warns when something will not fit |
| **Add** | Each curve has its own shape as well as its own color. A black and white choice is included. |
| **Add** | The legend chooses the emptiest corner until someone drags it |

The three sample graphs use the same rubber data: mean stress of five materials, largest stress of each, and every measured point of NR60. Means and SDs were checked against NumPy.

## Start and Import: new screens

The original design has no such screens, so these follow the approved style.

| Screen | Decision |
| --- | --- |
| **Start** | Import data, New project and Open project on the left. Recent projects and four example projects, one from each field, on the right. |
| **Start** | Removing a project from the list never deletes its folder, and can be undone. A project whose folder is gone stays in the list with "Find folder". |
| **Start** | An empty list invites the user to import data or try an example |
| **Start** | A bad project name is explained while typing, including names Windows does not allow |
| **Import** | Files on the left, the result in the middle, settings on the right. Several files can be imported at once. |
| **Import** | InkScope detects the separator, decimal mark, names, units and first data row. Every change shows its real result at once. |
| **Import** | The preview looks like the Worksheet. "Original text" shows the file itself, with the names, units and skipped rows marked. |
| **Import** | Cells that are not numbers are red. The user can treat them as missing or make the column text. Otherwise they stay empty and are listed after the import. |
| **Import** | Excel files show their sheets with checkboxes, and a cell range. Macros never run. |
| **Import** | For very large files, the app asks whether to copy the file or link to it |
| **Import** | Progress shows rows and time left. Cancel adds nothing to the project. |

The Import page really reads lines from the files in `fixtures/real/`. Only the progress is acted out. The 1.86 GB file is the one from our speed test.

## Shared style

| Part | Choice |
| --- | --- |
| Font | Inter, included with the app so it looks the same on Windows, Mac and Linux. 13.5 px; 12 px is the smallest. |
| Icons | The line icons from the original design |
| Main blue | `#0A6FE6`; text and links `#0062D1`; selection `#D5E9FF` and `#E0EEFF` |
| Text | `#202228`, quiet text `#555E6D` |
| Project list | Gray `#F4F4F5`, selected row `#DEDEDF`, lines `#D9D9DC`. No blue. |
| Label rows | Yellow `#FFF9DD`; formulas `#F7F3FD` with purple text; edited cells `#FFF0C5` |
| Data colors | Blue `#087AFF`, red `#F0523A`, green `#0B957C`, purple `#7551CB`, orange `#C77700`, in this order. They passed our color-blindness check. Calculated columns are purple. |
| Sizes | Buttons 30 to 33 px high, rows 30 px (24 px when compact), corners 7 to 10 px |
| Keyboard focus | 2 px blue outline |

## Rules the design follows

- Never average columns that have different units. The status bar says why instead.
- Never change a cell to something that is not a number. Say what was refused.
- Formulas allow only a fixed list of functions, and only columns to the left. This also prevents circular formulas.
- Columns always start at zero, because other starts make differences look larger than they are.
- A graph of single measurements has no error bars. The panel says why.
- A logarithmic axis says how many points it cannot show.
- Smooth lines pass through every point and never go above or below their neighbors.
- A bad number is refused with a reason, and the graph does not change.
- Below 1,160 px the properties panel closes; below 940 px the project list closes. Both can be opened again. On the Graph screen, opened settings sit beside the graph down to 780 px, so the change stays visible.

## Not in this design yet

Export and New graph show a message. They are the next screens to design. The normal file and folder windows of the computer are not drawn. On the Import page, changing the encoding has no effect yet, because every sample is plain text, and Excel previews hold only the first 25 rows. The Worksheet always shows the same rubber data, whatever is imported. Histogram and stacked curves are planned for Phase 4 but not drawn here. In the Worksheet, every graph button opens the same Graph page, and links back to the Worksheet always open NR60, because the two pages do not share data. The sample uses the first three samples of each material from `fixtures/real/materials/`.
