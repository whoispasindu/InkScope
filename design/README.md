# InkScope design

The clickable designs are Claude artifacts. This file records what we decided and why.

| Screen | Design | Status |
| --- | --- | --- |
| Worksheet | [InkScope Worksheet design](https://claude.ai/artifact/RrvuUbbkFwxybdAEE5XT4w) | Approved, 31 December 2026 |
| Graph | Same artifact, the frame called Graph | Approved, 31 December 2026 |
| Start | Same artifact, the frame called Start | Approved, 31 December 2026 |
| Import | Same artifact, the frame called Import | Approved, 31 December 2026 |
| New graph | Same artifact, the frame called New graph | Approved, 31 December 2026 |
| Page with several graphs | Same artifact, the frame called Page | Approved, 31 December 2026 |
| Export | Same artifact, the frame called Export | Approved, 31 December 2026 |
| Analysis | Same artifact, the frame called Analysis. The Graph frame has a new tool that selects a part of a curve. | Approved, 31 December 2026 |
| Fitting and peaks | Same artifact, the frame called Fitting and peaks. The Graph frame has two more choices for a part of a curve: Curve fit and Peaks. | Approved, 1 January 2027 |
| Tests | Same artifact, the frame called Tests | Approved, 1 January 2027 |
| Box and violin plots | Same artifact, the frame called Box and violin | Approved, 1 January 2027 |
| Linked numbers | Same artifact, the frames called Link a paper, Linked numbers, Review changes, File changed by hand, and Versions | Approved, 1 January 2027 |
| Paper editor | Same artifact, the frames called Write the paper, Visual Editor, A mistake in the paper, A package is missing, File changed outside, and Start a new paper | Approved, 1 January 2027 |
| References | Same artifact, the frames called Library, Cite in the paper, Import references, Import the same file again, Edit an item that is cited, and Repair citations | Approved, 2 January 2027 |
| Submission check | Same artifact, the frames called Submission check, The ZIP is ready, Changed after the check, and Not compiled yet | Approved, 2 January 2027 |
| Locked copy | Same artifact, the frames called Make a locked copy, Open a locked copy, and Damaged locked copy | Approved, 2 January 2027 |
| Whole path | Same artifact, the frame called Whole path | Newcomer test done, 31 December 2026 |
| Dark mode and motion | In every frame, half-circle button at the top right | Approved, 31 December 2026 |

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

## Small decisions made while building Phase 3

| Screen | Decision |
| --- | --- |
| **All** | Tabs, menus and buttons for Graph, Analysis, Manuscript, Library and Export stay hidden until they work. Manuscript and Library are still hidden. |
| **All** | Dark mode, light mode, or the same as the computer, with the button at the end of the title bar |
| **Import** | A new project takes the name of the first file. The user can change it before the import. |
| **Worksheet** | Decimals are automatic: at most 7 digits in a cell. The line above the table shows every digit. |
| **Worksheet** | A column holds numbers, text or dates. Text columns sort from A to Z and can be filtered with "contains". Empty columns can be added. |
| **Worksheet** | A filter that matches no row is not applied, and the app says so |
| **Worksheet** | Sorting and filtering change only what is shown. Row numbers stay with their rows. |
| **Worksheet** | A sheet is renamed on its tab, with a double-click or F2. Quick look does not mark the active cell. |
| **Worksheet** | Search finds sheets, columns and commands |

## Small decisions made while building Phase 4

These add to the approved Graph and New graph screens. Their look did not change.

| Screen | Decision |
| --- | --- |
| **Graph, New graph** | Both screens share the same frame, tools and settings. Plot Details has five tabs: Data, Plot, Axes, Errors and Page. |
| **Data tab** | The type, the columns and the group of a finished graph can be changed at any time. Colors and symbols stay. |
| **Data tab** | Rows with the same X can be drawn one by one, or as their mean with error bars |
| **Plot tab** | A curve can use a second Y axis on the right. The area between two curves can be shaded. |
| **Errors tab** | Errors come from repeated rows, or from a column marked "Y error". For a column, the user says what its numbers are. |
| **Axes** | In titles and notes, `^` makes a superscript, `_` a subscript, and `\alpha` a Greek letter. Dates have their own axis. |
| **Axes** | Column graphs and histograms always start at zero, because a cut column misleads the reader |
| **Page** | A very long curve is drawn with fewer points that keep every peak. Zooming into the data shows more of them. |
| **Not built** | Axis breaks. Our tester did not ask for them. |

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
| **Page** | Axes line up by default. Two panels, one above the other, can share an X axis if their X titles and scales are the same. |
| **Page** | Font, text size, panel letters and colors can be saved as a style and used again |
| **Page** | It checks for names that touch, legends over data, small text, little space, empty panels and pages that are too high |
| **Page** | InkScope writes a figure caption, with the meaning of the error bars. The user can change it, copy it, or have it written again. |
| **Export** | A table lists every file before it is made: name, size on paper, pixels, and whether it is already in the folder |
| **Export** | Ready choices for a journal, a thesis, Word or slides, and later editing. The numbers behind a figure can be saved as CSV. |
| **Export** | PDF, SVG, PNG and TIFF, several figures and types at once. An 85 mm figure at 600 dpi is exactly 2,008 pixels wide. |
| **Export** | A new width gives the data more or less space. Text keeps its size in points. |
| **Export** | The figure can be seen in real size, in gray, and as a person who does not see green well sees it |
| **Export** | An old file is never replaced without asking. "Keep both" is the main choice. If the folder is missing, nothing is saved and the app says so. |

## Small decisions made while building Phase 5

These add to the approved Page and Export screens.

| Screen | Decision |
| --- | --- |
| **Page** | The paper stays white in dark mode, because it shows the printed page |
| **Page** | Panel settings use the same Plot and Axes tabs as a graph. A button undoes all changes of one panel. |
| **Page** | A smaller layout keeps the graphs that do not fit. They come back with a larger layout. |
| **Page, Graph** | The two edges of a shaded band with the same name share one line in the legend |
| **Page, Graph** | A legend that the user moved shows its names in full |
| **Export** | The preview is the final Matplotlib figure, not a drawing of the screen |
| **Export** | It warns if a font or a letter is missing on this computer, and if text reaches over the edge |
| **Worksheet** | "Save this sheet as CSV" is in the File menu. It says how many rows were saved, and how many a filter hides. |

## Small decisions made while building Phase 6

These add to the approved Analysis screen and the new tool of the Graph screen.

| Screen | Decision |
| --- | --- |
| **Analysis** | A project without a report shows four cards, one for each kind of analysis |
| **Analysis** | Descriptive statistics have a range too, like the other three reports |
| **Analysis** | The small graphs keep white paper in dark mode. They draw at most 12 datasets, and always the chosen one. |
| **Analysis** | Five datasets have a color. All others are gray, because more colors cannot be told apart. |
| **Analysis** | Columns with different units get a warning, and their units stand beside their names |
| **Analysis** | A gap inside a curve stops the area and names the row. One button joins the points. |
| **Analysis** | A sheet made from results is a copy. It does not change when the report changes, and the app says so. |
| **Worksheet, Graph, Analysis** | An excluded value belongs to the sheet, so every graph and report leaves it out. It stays in the sheet, gray and struck through, with its reason. |
| **Graph** | A fitted line follows its report. Its equation goes into the figure caption. |
| **Worksheet** | The right mouse button opens the same list as the Edit menu |

## Fitting and peaks: three new kinds of report

They live on the approved Analysis screen, under "New analysis". Reports, range, excluded points and "Use results" work as before. The original design had no screens for this.

| Report | What it does |
| --- | --- |
| **Curve fit** | Gaussian, Lorentzian, exponential decay and rise, power law, polynomial (order 2 to 6), or your own equation |
| **Peaks** | Smooth, remove a baseline, find and measure peaks. If you want, fit all peaks together. |
| **Smooth and baseline** | Makes a new curve. "Use results" puts it in a graph or a new sheet. |

| Part | Decision |
| --- | --- |
| **Raw data** | The measured curve never changes and stays visible in gray. Settings of the new curve are part of the report. |
| **Parameters** | InkScope chooses the starting values and shows them in gray. You can type a start, a smallest and a largest value, or keep a parameter fixed. |
| **Own equation** | Only x, numbers, brackets, + − * / ^, pi and these functions: exp, ln, log, sqrt, abs, sin, cos, tan. `log` has base 10, as in the worksheet. Other names are parameters, at most 10. The user gives their starting values. |
| **Weights** | All the same, 1 / Y or 1 / Y² |
| **Results** | Value, standard error, 95 % interval, residuals, R² and a sentence to copy. An error shows two digits, and its value stops at the same place. |
| **A fit that fails** | A yellow message says what happened and what to do. The table shows dashes and there is no curve. |
| **A fit that is not certain** | A message says so when a parameter stops at its limit, when two parameters depend strongly on each other, or when the points cannot give errors |
| **Smoothing** | None, Savitzky–Golay with the real distances in X, or moving average. A message warns when the highest peak gets more than 12 % lower. |
| **Baseline** | None, automatic (arPLS: Baek, Park, Ahn and Choo, 2015), a line between the ends, or points chosen in the graph |
| **Peaks** | Position, height, width at half height, area and share. Click the curve to add a peak, or its number to remove it. "Overlaps" stands where the width cannot be measured. |
| **Fitted peaks** | Fitted to the measured values, not to the smooth curve. The errors do not include the choice of the baseline, and the report says so. |

The numbers in the frame are calculated there from real data. The Raman spectra are from Rodriguez, Aguado, Valiente and Gómez ([10.5281/zenodo.17044130](https://doi.org/10.5281/zenodo.17044130), CC BY 4.0). The adsorption example is NIST's Misra1a, and the frame gives NIST's certified values.

## Tests, box and violin plots

Tests live on the approved Analysis screen as one new kind of report, "Compare groups". Box and violin plots are new plot types on the approved Graph screen. The original design had no screens for this.

| Question | Tests |
| --- | --- |
| **One group and a number** | One-sample t-test, Wilcoxon signed-rank test |
| **Two groups** | Welch's t-test, Student's t-test, Mann–Whitney test |
| **Two groups, in pairs** | Paired t-test, Wilcoxon signed-rank test |
| **Three or more groups** | Welch's ANOVA, one-way ANOVA, Kruskal–Wallis test |
| **Three or more, same subjects** | Friedman test. The frame names it but has no example. |
| **Two factors** | Two-way ANOVA with Type I, II or III sums of squares. It starts with Type II, and the report always names the type. |

| Part | Decision |
| --- | --- |
| **Choosing a test** | The user says the question, then sees a card for each test with what it needs and what the checks found. InkScope never chooses, and shows no p before the user has chosen. |
| **Checks** | Normal distribution (Shapiro–Wilk and a Q–Q plot), equal spread (Brown–Forsythe), group size and missing values. Independent values cannot be checked, so the report says "You decide". |
| **Which groups differ** | Tukey, Games–Howell, Dunn, Holm, Bonferroni, Benjamini–Hochberg, or no correction with a warning |
| **Effect size** | Always beside p: Hedges g, ω², partial ω², ε² or rank-biserial r |
| **Interaction** | A message says so when one factor changes the effect of the other |
| **Small groups** | The picture shows every value and the median, not a box |
| **Box plot** | The thin lines reach 1.5 times the box, all values, or 5 to 95 %. The mean and the points are optional. |
| **Violin plot** | Ends at the smallest and the largest value. Inside: a small box, three lines or nothing. |
| **Marks** | Stars or p values always come from a report with the same values. They cannot be drawn by hand, and they change or disappear with the test. |
| **Caption** | Made by the app: what the box shows, n of each group, the test, the correction and the meaning of the stars |

The numbers in the frames are calculated before with NumPy and SciPy, from the Palmer penguins (Gorman, Williams and Fraser, [10.1371/journal.pone.0090081](https://doi.org/10.1371/journal.pone.0090081), CC0), the sleep data of Cushny and Peebles (1905) that Student used in 1908, and the rubber sample. The app's own numbers are compared with R 4.6.2.

## Other original screens: what to keep, change or remove

These screens are designed at the start of their own phase. This list is the starting point, made by using every screen of the original on 31 December 2026. The numbers in it come from the original's own sample data.

### Analysis (Phases 6 to 8)

| Decision | What |
| --- | --- |
| **Keep** | Reports with sections that fold, yellow table headings, and a graph beside the numbers |
| **Keep** | Report outline on the left, Analysis Settings on the right, and a tab for each report at the bottom |
| **Keep** | The source range at the top of each report. A click opens the data. |
| **Keep** | Results that update by themselves, decimals that change only the display, and "Export results" |
| **Change** | Every report keeps its own data, rows and settings. In the original, changing the rows in one report changed all four. |
| **Change** | Make as many reports as you like, and name them. The original has exactly four. |
| **Change** | "Peak stress" becomes "Highest value". Finding real peaks comes in Phase 7. |
| **Change** | Colors follow the approved style, with a gray sidebar |
| **Add** | Exclude a point with a reason, show it differently, and undo it |
| **Add** | Start from a selected part of a graph, and run a saved analysis on another dataset |
| **Remove** | The SD beside the highest value. It is always 4.5% of the value, so it is not a measurement. |
| **Remove** | "Approved data" and "1 pending edit". Approval is only for the paper. |

### Review changes and history (Phase 9)

| Decision | What |
| --- | --- |
| **Keep** | Old and new values side by side, the graph before and after, and Discard, Inspect and Approve |
| **Keep** | Going back makes a new version, so nothing is lost |
| **Change** | Review only what changes in the paper. Edits in the Worksheet apply at once. |
| **Change** | Review many changes together. The original allows one at a time. |
| **Change** | List every sentence, table, caption and figure that changes, with its file and line |
| **Change** | Numbers reach the paper through `generated/results.tex`. The original searches for the old sentence and replaces it. When we reworded that sentence, the table changed to 204 but the sentence kept 189, with no warning. |
| **Change** | The "Review changes" button appears only when a paper is linked |
| **Change** | "Measurement history" becomes "Versions", with date, time and what changed |

How the new screens work. The owner approved these points together with the screens:

| Part | What |
| --- | --- |
| **Place** | The Manuscript tab has three views: Linked numbers, Review changes and Versions. The paper editor of Phase 10 comes in the same tab. |
| **Link a paper** | Choose a folder with `.tex` files, or open a ZIP from Overleaf, which is copied into the project. |
| **The author's files** | InkScope writes only in the folder `generated`. The author adds the line `\input{generated/results}` to the main file. InkScope shows the line and checks that it is there. |
| **A linked number** | A result of a report with a name of letters only, and a number of decimals. The name is fixed once the paper uses it. The unit stays in the author's text. |
| **p values** | The sign is part of the number, `= 0.031` or `< 0.001`, so a very small p is never written as 0.000. |
| **Review** | All changes from one sheet go into the paper together, so a number and its graph always agree. Another sheet can wait. |
| **No Discard** | The old "Discard" becomes "Later". A change keeps waiting for as long as the data and the paper differ. To drop it, correct the data. |
| **Read again** | When p crosses 0.05, the sentences that use this test are shown first. The author ticks each one before approving. InkScope never changes the words. |
| **Typed by hand** | InkScope warns about a number in the text that looks like a linked number but is typed by hand. |
| **Changed by hand** | If someone edited `generated/results.tex`, InkScope shows both lines and writes nothing until the author decides. The edited file is kept as a copy. |
| **Versions** | Each approval makes a version with all linked numbers and figures. Going back makes a new version. The data and the text stay as they are, so the changes wait for review again. |
| **Overleaf** | Save the folder `generated` and upload it there. To bring newer text back, open a new ZIP. A folder that Overleaf syncs with Dropbox or Git needs no extra steps. |
| **Other screens** | "Review changes" stands in the top bar of every tab while something waits. Reports and graphs get "Link to the paper". |

### Manuscript (Phase 10)

| Decision | What |
| --- | --- |
| **Keep** | Files and outline on the left, LaTeX in the middle, PDF on the right, with a divider that moves |
| **Keep** | Bold, italic, section, equation, figure and Cite buttons, and find in the text |
| **Keep** | Recompile, automatic compile, page numbers, zoom, and "Editor only" or "Preview only" |
| **Keep** | After an error, the last good PDF stays |
| **Change** | A real PDF made by LaTeX. The original draws an imitation that understands only its own sample. |
| **Change** | After an error, mark the PDF as old and jump to the line. The original only shows a short message. |
| **Change** | Figures go into the paper as PDF, not PNG, so they stay sharp |
| **Change** | Recompile uses our main blue, and the area behind the PDF is light gray like the Graph page |
| **Add** | Insert a linked number at the cursor, and show where each number is used |
| **Add** | Notice when a file was changed outside the app, for example in Overleaf |
| **Keep** | The switch between Code Editor and Visual Editor, as in the original and in Overleaf |
| **Remove for now** | The two arrows that jump between text and PDF. They are in the "Later" list too. |

What the six frames decide. The second version follows two Overleaf videos from the owner: a two-column paper on the right, and a Code Editor and a Visual Editor on the left.

| Part | Decision |
| --- | --- |
| **Place** | "Write" becomes the first view of the Manuscript tab, before Linked numbers, Review changes and Versions. It has no settings panel, so the text and the PDF get the room. |
| **Two editors** | One switch above the text: Code Editor shows the LaTeX, Visual Editor shows the same file as a finished text. Both change the same file, and the place in the text stays. |
| **Visual Editor** | Headings, formulas, figures, tables, lists, citations and labels look finished. A click on a formula opens the LaTeX of that formula only. |
| **Safe LaTeX** | The Visual Editor changes only the part that was edited. All other text stays exactly the same, letter by letter. A part that it does not understand is shown as LaTeX and left alone. An automatic test must check this. |
| **Tools** | One row for both editors: kind of text, bold, italic, linked number, graph, table, formula, lists, symbols, cite and refer. |
| **The PDF** | Shown as the pages really are, with two columns when the paper has them. |
| **Saving** | The text saves by itself after a short pause. |
| **Compiling** | After a short pause, or with Recompile or Ctrl+Enter. InkScope does not compile while a command is half typed. Automatic compiling can be switched off. |
| **Linked numbers** | Purple in the text. With the cursor in one, a line under the text shows its value, its meaning and its places. Typing `\` suggests linked numbers first. |
| **Insert** | Number and Figure list what is already linked. Cite lists the entries of the paper's `.bib` file until the Library comes in Phase 11. |
| **Generated file** | `generated/results.tex` can be read but not typed in. |
| **Find** | Find and replace in the open file, and find in all files. |
| **A mistake** | Plain words first, then LaTeX's own words, a button that goes to the line, and a correction when a name is nearly right. The old PDF stays, with a yellow line that says so. |
| **Missing package** | InkScope asks before it downloads. It sends only the names of the package files, never the paper. |
| **Changed outside** | A file changed only outside is loaded without a question. If both sides changed, InkScope saves nothing, shows both texts and asks. The other text is kept as a copy in the project. |
| **New paper** | A third way to start, beside a folder and an Overleaf ZIP: a title, and two columns (the first choice), one column or almost empty. |

### Library (Phase 11)

| Decision | What |
| --- | --- |
| **Keep** | Collections, colored tags, "Cited in paper", "Uncited", "Unfiled" and Trash, with counts |
| **Keep** | The table with sorting, search and a choice of columns |
| **Keep** | Item details on the right: information, abstract, private notes, tags and collections |
| **Keep** | A cited item cannot go to the Trash. Every citation key is different. |
| **Change** | Cite at the cursor, as often as needed, and list every place. In the original, a citation is only on or off, always lands before the first figure, and a second click removes it. |
| **Change** | A key already used in a paper cannot change. The original allows it. |
| **Change** | Collections can be renamed and deleted. The original can only add them. |
| **Change** | Folders are gray, as in the Project Explorer |
| **Add** | Import BibTeX from Zotero, Mendeley and others. The original can only add items by hand. |
| **Remove** | "Related". It only shows other items from the same collection. |
| **Remove for now** | PDF attachments and DOI lookup. They are in the "Later" list. |

What the frames add to this:

| Part | Decision |
| --- | --- |
| **Where it is** | The library belongs to the project folder, works offline and moves with the project. |
| **The paper** | The entries that the paper uses are in its own `refs.bib`. When an item is cited, InkScope adds its entry. It changes only that one entry and leaves all other text as it is, letter by letter. |
| **Private** | Private notes, tags and collections never go into `refs.bib` or the paper. |
| **Places** | The details of an item show every sentence that cites it, with Show and Remove. Remove shows the sentence first and changes only that place. |
| **Cite** | From the Write view: a panel that searches the library and cites one or several items. A blue mark shows the place. Typing `\cite{` suggests items too. From the Library: a window shows the sentence first. A place that already has a citation gets one more key in the same brackets. |
| **In a citation** | With the cursor in a citation, a line under the text shows the work, its places and "Remove here". |
| **Import** | A review comes first: please check, new, already in the library, cannot be read. Nothing is imported before the button is pressed. An import never changes the paper, and a first import never changes `refs.bib`. |
| **The same work** | The same DOI means the same work. Without a DOI, InkScope asks when title and year are the same. |
| **The same key** | If two works have the same key, the new one gets another key, such as Student1908b. The item in the library keeps its key. |
| **Import again** | InkScope compares with the last import. If the user and the file both changed a field, InkScope asks and keeps the user's text until they choose. No key changes. An item that is no longer in the file stays. |
| **Edit** | The key of a cited item is locked. If a change also changes `refs.bib`, the form shows the lines first. |
| **Repair** | A citation without an item, a key that is nearly right, and a key that is twice in `refs.bib` are listed with their places. InkScope never guesses. |
| **Added while building** | The repair list has one more kind: the item is in the library, but `refs.bib` does not have its entry. One button adds it. |
| **Added while building** | Entries that are already in the `refs.bib` of a linked paper come into the library by themselves. A search with Ctrl+K also finds items of the library. |

### Submission check (Phase 12)

The original app has no screen for this. The PRD describes what it must do (G5, H02 and section 17.1).

| Part | Decision |
| --- | --- |
| **Where it is** | A fifth view on the Manuscript tab, called Submission. "Save for Overleaf" stays as it is, for coauthors. |
| **What is checked** | InkScope makes the ZIP first and then checks that ZIP, not the folder. Saving gives exactly the checked file. |
| **Six checks** | Files and names, numbers and graphs, citations, private things, comments and drafts, and "the ZIP makes a PDF by itself". All problems are shown together, each with its place and a repair button. |
| **Problem or question** | A problem must be repaired before the ZIP can be saved. A question, such as comments in the text, only needs an answer. |
| **Private things** | The private notes, tags and collections of the Library never go in. The check also looks in `refs.bib` for notes and folder names that other programs wrote there, and for folder names in the text. "Leave them out" changes only the ZIP, never the user's own file. |
| **Comments** | The words after `%` are left out, and the `%` stays, because it can change the space between words. |
| **Files** | The right panel lists every file in the ZIP. Files that the paper does not use are left out, and one click puts them in. |
| **Compile** | It starts when nothing must be repaired. InkScope unpacks the ZIP in a new empty folder and compiles it without internet, without the project and without the saved results of earlier compiles. |
| **Ready** | Shows the name, size, LaTeX program, paper version and fingerprint (SHA-256) of the ZIP. These facts stay in the project and are not put in the ZIP. It also says that this is one check on one computer. |
| **Changed later** | If the paper or a linked number changes after the check, the page says so. The old ZIP can still be saved, under its old time. A new ZIP needs a new check. |
| **Not compiled** | If a LaTeX package is missing on this computer, the result is "Not compiled yet", never "Ready". The ZIP can be saved, and its name says "not compiled". If LaTeX stops with a mistake, that is a problem to repair. |
| **Added while building** | The list gets shorter by itself after each repair, but only "Check again" compiles. An answer such as "Leave them out" has "Change this" beside it, to take it back. Question marks in the PDF for an unknown label or citation are a question, not a problem. If the paper uses BibTeX or biblatex, the finished reference list (`main.bbl`) goes into the ZIP, and then this new ZIP is compiled again. |
| **Not in version 1.0** | A PDF that marks the changes between two versions, and a large archive with the raw data for other researchers |

### Locked copy (Phase 12)

| Part | Decision |
| --- | --- |
| **Where it is** | "Make a locked copy" is in the File menu and in the menu of the project name. "Open a locked copy" is on the Start page. |
| **What goes in** | Everything, to store it. Or a copy to share, without private notes and without the history of old changes, because old changes can hold things that were deleted. If the paper is in a folder outside the project, it goes in too. |
| **The format** | [age](https://age-encryption.org), an open format with public rules. Other programs can open the file, so a copy does not depend on InkScope. The file name ends with `.locked.age`. |
| **The package** | `age-encryption` (BSD license), by the author of the format. It is new, so it needs the owner's approval. It works piece by piece, so a large project does not have to fit in memory. InkScope has no encryption of its own. |
| **Password** | 12 letters or more, typed twice, or made by InkScope. It is never saved and never written to a log. |
| **Lost password** | The window says that nobody can recover it. The copy is made only after "I have saved the password" is ticked. |
| **After making it** | InkScope opens the new file once with the password and compares every part. Only then it says "ready". If the user stops, or the disk is full, no half file stays. |
| **Wrong password** | The window stays open and says so. After a second try it adds that the file may be damaged, because a damaged start of the file looks the same as a wrong password. |
| **Damaged file** | Nothing is opened and no files stay behind, even if the first part of the file is fine. |
| **Opening** | The project becomes a normal folder that is not locked, and the window says so. It never replaces a folder that already exists. The locked copy stays as it is. |
| **Also refused, in plain words** | A file that is not a locked copy, a copy from a newer InkScope, and too little space on the disk |

### Small windows, menus and the window itself

| Original | Decision |
| --- | --- |
| Search project | **Keep**, with Ctrl+K, in Phase 3. Its names must match the tabs: it says "Data", "Analyze", "Figures" and "Write". |
| Workspace guide | **Change** to a Help menu with the short guide and Windows shortcuts, in Phase 3 |
| Menus | **Change.** Each page shows only the menus it needs. The original shows ten everywhere. |
| Tools and Window menus | **Remove.** The tabs and buttons already do this. |
| Create figure | **Replaced** by the New graph page |
| Export | **Replaced** by the Export page. Exporting the data moves to the Worksheet, and LaTeX to the Manuscript. |
| Series colors | **Replaced** by the colors in the settings panel |
| Project details | **Replaced** by the project menu and the Start page |
| Reset demo | **Remove.** Example projects on the Start page do this job. |
| Mac window buttons, wallpaper and "Reopen project" | **Remove.** The app uses the normal window of each system. |
| Only values from 0 to 10,000 kPa | **Remove.** Real data can have any number and unit. |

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

## Whole path: the frame for the newcomer test

The seven approved frames each show sample data and do not share it. The frame called **Whole path** joins the same seven screens around one project. What you import can be edited, graphed, put on a page and exported.

- It is built from the same sources as the seven frames, so the screens are the same.
- The file window is a stand-in with three files: `penguins.csv`, one absorption spectrum, and a PDF that is refused.
- The task for the tester is in [newcomer-test.md](newcomer-test.md). The notes for the person watching are in [newcomer-test-notes.md](newcomer-test-notes.md).

Building it showed four things that the real app must also do:

- File names and column names can be long. Lists cut them with "…" and show the full name when you point at them.
- Column names from files use `_` between words. In a graph title it becomes a space, so `body_mass_g` is not drawn with a subscript. `T_c` keeps its subscript.
- Two panels share an X axis only if both are linear or both are logarithmic. Before, sharing them stopped the page.
- Export warns when a page still has an empty panel.

The quick look in the Worksheet draws points, not a line, when the X values are not in order.

## Dark mode

The newcomer test showed that a dark mode is needed. Every screen now has one.

- The half-circle button next to the window buttons offers **Light**, **Dark** and **Same as this computer**. The last one is the normal choice. One choice counts for all screens.
- The light colors did not change. They are still the approved ones.
- **The page of a figure stays white in dark mode**, because that is how it is printed and exported. Only the app around it is dark.
- Data colors are the same in both modes, so a curve never changes color.
- The left sidebar is neutral gray in both modes, with no blue.
- In the app, every color gets a name, with one light and one dark value, in one shared file. A screen never writes a color code itself.

| Part | Light | Dark |
| --- | --- | --- |
| Area around the page | `#e6e7eb` | `#111316` |
| Window | `#f9f9fb` | `#16181c` |
| Left sidebar | `#f4f4f5` | `#1a1c20` |
| Table, inputs, cards | `#ffffff` | `#1e2126` |
| Name and unit rows | `#fff9dd` | `#2c291c` |
| Main text | `#202228` | `#e8eaee` |
| Links and chosen tabs | `#0062d1` | `#7db4ff` |
| Main button | `#0a6fe6` | `#0a6fe6` |

## Motion

- Buttons, inputs and switches change softly in 0.14 to 0.17 seconds.
- Menus, windows, side panels and messages fade or slide in within 0.2 seconds.
- Tables, graphs and dragging have no animation. They must follow the hand at once.
- If the computer is set to show less motion, all of this is off.
- After a click, the design does its work in about 10 milliseconds, with 344 rows. The real app has larger data, so Phase 3 and Phase 4 must measure this again.

## Not in this design yet

In the design, every password with 12 letters or more opens the locked copy, nothing is really encrypted, and the repair buttons of the submission check only change the picture. Nothing is really saved by the Export page, and its preview is not drawn by Matplotlib. The real app does both. Exporting a table from the Worksheet is not drawn. The normal file and folder windows of the computer are not drawn, and files cannot be dropped into the design. On the Import page, changing the encoding has no effect yet, because every sample is plain text, and Excel previews hold only the first 25 rows. In Whole path, each graph keeps a copy of its data, so a later edit in the Worksheet does not change it. The real app will update it. The rubber sample uses the first three samples of each material from `fixtures/real/materials/`.

## Small decisions made while building Phase 7

These add to the approved screens for fitting and peaks.

| Screen | Decision |
| --- | --- |
| **Curve fit** | A value and its error stop at the same digit: 238.9 ± 2.7. The full numbers are in the CSV file. |
| **Curve fit** | Fixing a parameter without a start keeps the value that was just found, so nothing jumps |
| **Curve fit** | If the starting curve is far from the points, the graph stays on the points |
| **Peaks** | Two peaks that overlap at half height have no width. The table says "Overlaps" and does not guess. |
| **Peaks** | Peaks that point down need a baseline, so choosing "Down" also turns on the automatic one |
| **Peaks** | "Chosen points" begins with a few points that InkScope suggests |
| **Smooth and baseline** | An even number of points becomes the next odd one, so each point has as many neighbors on both sides |
| **Graph** | A peak name moves to a free place when it would cover another one. A name with no room is left out. |
| **Graph** | The settings of fitted lines, curves and peaks are together under "From reports" |

## Small decisions made while building Phase 8

These add to the approved screens for tests, box plots and violin plots.

| Screen | Decision |
| --- | --- |
| **Compare groups** | InkScope suggests the question from the data, such as "Three or more groups", but never a test |
| **Graph** | The groups can be in one column, in two columns (side by side, with a legend), or every column can be a group |
| **Marks** | A graph shows the marks of one report. Another report starts again with its own pairs. |
| **Marks** | "Automatic" marks every pair while there are only a few. With many pairs it marks only the clear differences, and the caption says so. |
| **Marks** | If the report does not fit the graph any more, the marks disappear and the Marks tab says why |
| **Marks** | The Y axis grows to make room, and the automatic legend never covers a mark if another corner is free |
| **Marks** | Column graphs can have them too, below their error bars settings |
| **Box plot** | If values outside the thin lines are hidden, the caption says so |
| **Graph type** | A column with a different name in each row, such as a patient number, is not suggested as groups |

## Small decisions made while building Phase 9

These add to the approved screens for linked numbers.

| Screen | Decision |
| --- | --- |
| **Review** | The old and the new picture stand side by side, without a circle around the changed point. An automatic axis can change too, and a note says so. |
| **Review** | A graph that uses two changed sheets goes into the paper only when both are chosen |
| **Review** | A tick for "I read it" disappears if the words or the result of the test change again |
| **Linked numbers** | A number can have 0 to 10 decimals. Another number of decimals waits for the review like every change. |
| **Linked numbers** | If a report gives no value any more, the paper keeps the last number, and "Check the paper" says so |
| **Linked graphs** | A graph has "Remove this link", like a number |
| **Link a number** | "Link to the paper" in a report or graph also works before a paper is linked. The choice comes back after linking. |
| **Reports and graphs** | A report or graph that the paper uses cannot be deleted. The message names the link. |
| **Copy** | Every Copy button asks the app, because a page has no right to the clipboard. This also repairs the buttons for captions and report sentences, which did not work in 0.1 and 0.2. |
