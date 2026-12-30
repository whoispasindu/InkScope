# InkScope design

The clickable designs are Claude artifacts. This file records what we decided and why.

| Screen | Design | Status |
| --- | --- | --- |
| Worksheet | [InkScope Worksheet design](https://claude.ai/artifact/RrvuUbbkFwxybdAEE5XT4w) | Approved, 31 December 2026 |
| Graph | Same artifact, the frame called Graph | Approved, 31 December 2026 |
| Start | Same artifact, the frame called Start | Approved, 31 December 2026 |
| Import | Same artifact, the frame called Import | Approved, 31 December 2026 |
| New graph | Same artifact, the frame called New graph | Waiting for approval |
| Page with several graphs | Same artifact, the frame called Page | Waiting for approval |
| Export | Same artifact, the frame called Export | Waiting for approval |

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

## New graph, Page and Export: new screens

The first version was too plain. The second has the detail of the original graph page.

| Screen | Decision |
| --- | --- |
| **All three** | Tools on the left, millimetre rulers, Object Manager, and settings in tabs, as in the original |
| **New graph, Page** | A data table below the graph. Clicking a point selects its row, and clicking a row marks its point. Pointing at a point, column or bar shows its values. |
| **New graph, Page** | Eye buttons hide a curve. Color, symbol, size, axis range, step and logarithmic scale can be changed. A bad number is refused with a reason. |
| **New graph** | Clicking a column letter uses that column. The panel shows how many points are drawn, and the mean, SD, smallest and largest value. |
| **New graph** | Six types, the ones planned for Phase 4: line, scatter, line and symbol, column, histogram, stacked curves. Each small picture is drawn from the chosen table. |
| **New graph** | One type is suggested for each table. A type that cannot work is dimmed and says why. |
| **New graph** | It warns about lines through unordered X values, too many symbols, and columns with different units on one axis. Each warning has a one-click fix. |
| **New graph** | It always says how many rows are left out because of missing values |
| **New graph** | Stacked curves say how far each curve is moved up, and the axis title says so too |
| **Page** | Six layouts, up to six panels. Click an empty panel to add a graph, or drag one panel onto another to swap them. |
| **Page** | Changes to a panel stay on the page and never change the graph itself |
| **Page** | Axes line up by default. Two panels, one above the other, can share an X axis if their X titles are the same. |
| **Page** | Font, text size, panel letters and colors can be saved as a style and used again |
| **Page** | It checks for names that touch, legends over data, small text, little space, empty panels and pages that are too high |
| **Page** | InkScope writes a figure caption, with the meaning of the error bars. The user can change it, copy it, or have it written again. |
| **Export** | A table lists every file before it is made: name, size on paper, pixels, and whether it is already in the folder |
| **Export** | Ready choices for a journal, a thesis, Word or slides, and later editing. The numbers behind a figure can be saved as CSV. |
| **Export** | PDF, SVG, PNG and TIFF, several figures and types at once. An 85 mm figure at 600 dpi is exactly 2,008 pixels wide. |
| **Export** | A new width gives the data more or less space. Text keeps its size in points. |
| **Export** | The figure can be seen in real size, in gray, and as a person who does not see green well sees it |
| **Export** | An old file is never replaced without asking. "Keep both" is the main choice. If the folder is missing, nothing is saved and the app says so. |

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

Nothing is really saved by the Export page, and its preview is drawn by the design, not by Matplotlib. "Create graph" opens the Graph page with its own sample graphs, not the new one. Pages do not share data, so changes on the Page screen do not appear on the Export screen. Exporting a table from the Worksheet is not drawn. Box and violin plots come in Phase 8. The normal file and folder windows of the computer are not drawn. On the Import page, changing the encoding has no effect yet, because every sample is plain text, and Excel previews hold only the first 25 rows. The Worksheet always shows the same rubber data, whatever is imported. In the Worksheet, every graph button opens the same Graph page, and links back to the Worksheet always open NR60, because the two pages do not share data. The sample uses the first three samples of each material from `fixtures/real/materials/`.
