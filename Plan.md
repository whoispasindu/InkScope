# InkScope plan

Rewritten 31 December 2026 from the owner's answers. This file decides **what to build and in what order**. The [PRD](reference/Research_Workspace_PRD.md) describes **how each feature should behave**; codes such as `WS03` or `G1` point to it. Where they disagree, follow this plan. The PRD calls the app "Lattice", its old name.

## 1. The goal

> **InkScope is a free, open-source and private research app for Windows, Mac and Linux. A researcher can go from raw data to graphs, analysis and a finished paper in one place.**

We build it one part at a time. **Worksheet and graphs come first**, good enough to use instead of OriginPro for everyday figures. The special feature comes later: correct a number once, and the figures and paper follow.

### What we decided

| Question | Answer | What it means for the plan |
| --- | --- | --- |
| Who is it for? | Any researcher in the world | Public releases, clear help, tested on many computers |
| Business model | Free, with paid extras later | Everything on your own PC stays free. Only online services may cost money. |
| Main problem | One app for data, graphs, writing and references | All five parts are in version 1.0 |
| Best part first | Worksheet and graphs | They become the first public release |
| Fields | Materials, chemistry, biology, physics | Every release is tested with a real dataset from each |
| Files | CSV, text and Excel | Both are in the first release |
| Data size | Very large: many millions of rows | Large-file design from the start |
| Analysis | Basics, curve fitting, peaks and baseline, statistical tests | Three analysis phases before 1.0 |
| Paper | LaTeX first, Word next | Word users can insert exported figures until Word links arrive |
| Security | Offline, safe to open files, password-locked copies | See [Security](#security) |
| Window | Electron | See [Why Electron](#why-electron) |
| Team | One full-time person working with Claude, no deadline | Quality before speed, but every release stays small |

### Not the goal

InkScope will not copy every OriginPro feature. It will do the common tasks well. It also will not need an account, the internet or AI for any free feature.

## 2. Phases at a glance

| Phase | What you can do at the end | Size | Status |
| --- | --- | --- | --- |
| 0. Get ready | Know that the risky tools work | S | Done |
| 1. UI design | Click through the worksheet and graph screens before they are coded | M | Done |
| 2. Data core | Import CSV and Excel, even very large files, without losing anything | M | Done |
| 3. Worksheet | Open, edit, sort, filter and calculate in a real app | L | Done |
| 4. Graphs | Make and style the common scientific graphs | L | Done |
| 5. Paper-ready figures | Combine panels and export at the exact journal size | M | Done |
| **Release 0.1** | **Public preview: worksheet and graphs** | | Published, 31 December 2026 |
| 6. Basic analysis | Statistics, linear fit, area, maximum, excluded points | M | Done |
| 7. Fitting and peaks | Curve fitting, smoothing, baseline and peaks | L | Done |
| 8. Statistical tests | t-tests, ANOVA and matching plots | M | Built. A statistics review is still needed. |
| **Release 0.2** | **Analysis** | | Published, 1 January 2027 |
| 9. Linked numbers | Correct data, review the effect, approve, and the LaTeX paper updates | M | Done |
| 10. Paper editor | Write and compile LaTeX inside the app, offline | L | Done |
| **Release 0.3** | **Paper** | | Published, 1 January 2027 |
| 11. References | Import a library and cite from the app | M | Done |
| 12. Version 1.0 | Locked copies, submission check, security review, all three systems | L | Design waits for approval |
| **Release 1.0** | **All five parts on Windows, Mac and Linux** | | |

S, M and L compare the phases with each other. There are no dates yet. Record the days spent on Phases 1 to 3, then estimate the rest from that.

## 3. Technology

| Part | Choice | Why |
| --- | --- | --- |
| Desktop window | Electron, electron-builder | The same engine on all three systems |
| Screens inside the window | React, TypeScript, Vite | Builds the worksheet, panels and menus |
| Worksheet | TanStack Table and Virtual | Draws only the rows you can see |
| Graph on screen | Our own drawing on a canvas, with sharp text above it | A page in real millimetres, the same as on paper. The engine sends at most a few thousand points of a long curve, so it stays fast. |
| Final figure | Matplotlib | Publication-quality PDF, SVG, PNG and TIFF |
| Data and maths | Python 3.13, NumPy, Polars, SciPy, statsmodels | Trusted scientific methods running in compiled code |
| Data storage | Parquet for tables, JSON for settings | Fast for very large files; other programs can read both |
| Paper | CodeMirror 6, Tectonic, PDF.js | Edit and compile LaTeX offline |
| Tests | pytest, Vitest, Playwright, GitHub Actions | Runs on Windows, Mac and Linux |

We write in two languages only: **TypeScript** for screens and **Python** for data. Electron opens the window, shows file dialogs, and starts and stops Python. Python owns the data, calculations and project files.

**Two graph engines:** our own drawing handles fast zooming and clicking, and Matplotlib draws the final figure. Both read the same settings. A final view always shows the real Matplotlib figure, because the two can differ slightly.

### Why Electron

An earlier version of this plan used Tauri. We changed because graphs are now the most important part.

| | Electron | Tauri |
| --- | --- | --- |
| Speed on Windows | About the same | About the same; both use Chromium |
| Mac and Linux | Same Chromium engine everywhere | [A different engine](https://v2.tauri.app/reference/webview-versions/), with [known Linux graphics problems](https://v2.tauri.app/develop/debug/linux-graphics/) |
| Download size | Larger. [One comparison](https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4) measured 244 MB against 9 MB. | Smaller, but our Python part is already 246 MB before compression |
| Memory | More: 409 MB against 172 MB in the same comparison | Less |
| Languages | TypeScript | TypeScript and Rust |
| Security updates | We must ship new Electron versions quickly | The system updates the web engine on Windows |

The price of Electron is size, memory and regular updates. We accept that for graphs that behave the same everywhere.

### Speed and very large files

First measurements are in [spikes/README.md](spikes/README.md).

| Action | Goal |
| --- | --- |
| Open the app to a usable screen | Within 4 seconds |
| Show the first 1,000 rows of a 100 MB CSV | Within 3 seconds |
| Zoom or move a graph of any size | Within 150 ms |
| Work with 50 million rows | No freezing, under 2 GB of memory. Passed in Phase 2: see the table below |
| Recompile a 10-page paper | Within 5 seconds |

Import measured in Phase 2 on the development PC, with `engine/checks/large_import.py`:

| File | Import | Most memory | Open the project again |
| --- | --- | --- | --- |
| 50 million rows, 4 columns, 1.9 GB | 21 s | 0.8 GB | 0.2 s |
| 1 million rows, 200 columns, 1.7 GB | 18 s | 0.7 GB | 0.1 s |

How we get there:

1. Convert each imported file to Parquet once, in small pieces, with progress and a cancel button.
2. Load only the rows and columns in use, never the whole file.
3. For large graphs, send the lowest and highest value for each screen pixel, so narrow peaks never disappear.
4. Always calculate with all the data, not the reduced points.
5. Show the window first. Start Python and load Matplotlib in the background.
6. For files of several GB, ask whether to copy the original into the project or only link to it. A linked file is checked for changes.

### Security

No app can honestly promise to be "fully secured". Our promise is specific:

| Promise | How |
| --- | --- |
| **Your data stays on your PC** | No account and no usage tracking. The app asks before any internet request. |
| **Opening a stranger's project is safe** | No macros or scripts run. Formulas allow only a fixed list of functions. Unsafe file paths are refused. |
| **The screens cannot reach your files directly** | Electron's sandbox and context isolation stay on, Node.js stays off in the screens, and only a short list of checked commands is allowed. |
| **No open network door** | The window talks to Python through a private pipe, not a local web server. |
| **LaTeX cannot run programs or reach other files** | Our own build of Tectonic. It works without the network, refuses files outside the paper's folder, and starts no other program. |
| **Locked copies** | One encrypted file for storing or sharing, made with a well-known encryption library. We never invent our own. |

Limits we must tell users: the project you are working on is normal files, so use BitLocker, FileVault or Linux disk encryption to protect the computer itself. **If you lose the password of a locked copy, nobody can recover it.**

Trusted (signed) installers were not chosen as a priority. For a public app I still recommend them, because Windows and Mac warn people about unsigned downloads. Look for free signing programmes for open-source projects before Release 0.1. Mac signing needs a paid Apple Developer account.

### Windows, Mac and Linux

You can test on all three, so we do not leave Mac and Linux until the end.

- Automatic tests run on all three from Phase 2.
- Windows is polished first. Mac and Linux get test builds at each release and become official at 1.0.
- Shared code uses no Windows-only features. Paths are stored with `/`.
- Figure fonts ship with the app, so figures match everywhere.

### Changing the Mac design for Windows

The five screens in `reference/Lattice_UI/` are already designed, but in a Mac style. **Keep** the layout, tabs, side panels, colors and icons. **Change** only what feels wrong on Windows:

| Mac-style design now | InkScope on Windows |
| --- | --- |
| Red, yellow and green buttons at top left | Normal Windows title bar with buttons at top right |
| Menu bar across the top of the screen | Menu inside the window's title bar |
| Window floating on a painted wallpaper | A normal window that fills its frame |
| Apple fonts first | Inter, included with the app, with Roboto Mono for code |
| Mac symbols such as ⌘ K | Ctrl+K, Ctrl+Z, Ctrl+Y and F1 |
| Window with large rounded corners and strong blur | Normal window corners and solid colors, with a neutral gray project list |
| Thin 8 px scrollbars | Scrollbars that are easy to see and grab |

Use each system's own window buttons. There is one design; only the window buttons, menu position and shortcut labels change.

### Project folder

```text
MyProject/
  project.json     points to the current saved version
  data/            original files (or links to them) and Parquet tables
  graphs/          graph settings
  analysis/        saved analysis settings and results
  history/         named versions you can restore
  paper/
    main.tex       yours; the app never rewrites it without asking
    generated/     written by the app: results.tex and figures
```

Saving writes new files first and switches `project.json` last, in one step. A crash leaves either the old version or the new one, never a mixture.

### When edits need approval

The prototype asks for approval after every cell edit. That would be tiring in an everyday graph tool, so:

- **Worksheet, graphs and analysis:** edits apply at once, with undo.
- **The paper:** numbers and figures change only after you review and approve. This starts in Phase 9.

### How linked numbers work

The prototype finds linked values by searching for matching text. In my test, a reworded sentence kept the old number while the app said "manuscript updated". Instead, InkScope writes named values:

```latex
% generated/results.tex, written by InkScope
\newcommand{\meanStrength}{13.0}
```

You write `The mean strength was \meanStrength{} MPa.` Rewording the sentence cannot break the link, and it works in Overleaf, local LaTeX and our own editor.

## 4. The phases

Finish one phase before starting the next. A phase is done only when its **Done when** test passes.

### Phase 0. Get ready

- [x] Create a Git repository. Keep the original files unchanged in `reference/`.
- [x] Add `engine/` (Python), `app/` (React) and `fixtures/`.
- [x] Test figure size, Python packaging and first speed. Results are in [spikes/README.md](spikes/README.md).
- [x] Add a private online copy on GitHub.
- [x] Add Electron to `app/`.
- [x] Collect one real, shareable dataset from each of the four fields. They are in [fixtures/real](fixtures/real/README.md).
- [x] Choose one published figure to remake at Release 0.1: the upper six panels of the first gravitational-wave figure.
- [x] Run the remaining tests:

| Test | Passes when | If it fails |
| --- | --- | --- |
| Window | An installed Electron app starts Python, gets an answer, and leaves nothing running after it closes, on Windows, Mac and Linux | Fix this first; everything needs it |
| Large file | 50 million rows convert and open within the memory goal | Lower the promised size, or try DuckDB |
| Scatter graph | 100,000 separate points zoom within 150 ms. uPlot is fast with lines, but [one benchmark](https://apexcharts.com/blog/javascript-chart-library-benchmark/) found it slow with points. | **Used:** our own drawing takes 28 ms; uPlot's took 153 ms |

**Done when:** every test has a written pass or a chosen fallback.

### Phase 1. UI design

Clickable designs made as Claude artifacts, based on the prototype. No app code. Links and decisions are in [design/README.md](design/README.md).

- [x] List what to keep, change or remove on each existing screen.
- [x] Set the shared style: fonts, colors, spacing, buttons, tables and focus outline.
- [x] Design the **Worksheet** first.
- [x] Approve the look of the Worksheet and the shared style.
- [x] Design the **Graph** screen and its settings panel to match.
- [x] Approve the Graph screen (31 December 2026).
- [x] Design the start screen, CSV and Excel import, and large-file progress, with their empty and error states.
- [x] Approve the start and import screens (31 December 2026).
- [x] Design choosing a graph type, the multi-panel page and export, with their empty and error states.
- [x] Approve these three screens (31 December 2026).
- [x] Ask someone new to go from importing a file to exporting a figure without help (31 December 2026).
- [x] Add a dark mode and soft motion to every screen, as the tester asked.
- [x] Check at 1440, 1024, 900 and 680 px wide, and at 125%, 150% and 200% scaling.

Later screens are designed at the start of their own phase.

**Done when:** you have approved every screen for Phases 3 to 5, and someone new can click from importing a file to exporting a figure without help.

### Phase 2. Data core

- [x] Import CSV and text: separator, decimal comma, encoding, header and units, with a preview.
- [x] Import Excel: choose the sheet and range. Never run macros. Warn about formulas with no saved value.
- [x] Convert to Parquet in pieces. Give every row a permanent ID. Test a large file with many columns.
- [x] Save the lowest and highest value of every 1,024 rows for fast graphs.
- [x] List rejected cells with row and reason. Treat blanks as missing, never zero.
- [x] Create, save, reopen and restore projects.
- [x] Stop the program at different points while saving, and check the result.
- [x] Run tests on all three systems through GitHub Actions.

**Done when:** the PRD examples import with means of 13 and 97, all four real datasets import correctly, and forced stops never damage a project.

### Phase 3. Worksheet

- [x] App window: menu, tabs, side panels, footer and start screen. Hide parts that are not ready.
- [x] Light and dark mode, or the same as the computer. All colors have names in one shared file.
- [x] Soft motion as in the [design](design/README.md#motion), off when the computer asks for less motion.
- [x] Several sheets per project, with column names, units, comments and X, Y or error roles.
- [x] Edit, copy, paste to and from Excel, fill, undo, redo, and full keyboard use.
- [x] Sort, filter and column formulas. Refuse circular formulas.
- [x] Statistics for the selected cells. Never average columns with different units.
- [x] Smooth scrolling through millions of rows, and an answer to every click within 100 ms.
- [x] Search the project with Ctrl+K, and a Help menu with a short guide and the shortcuts.

**Done when:** you can do your normal data preparation without opening Excel. Selecting B1–B3 of the tensile example shows a mean of 32.

### Phase 4. Graphs

- [x] Line, scatter, line with symbols, column, histogram and stacked curves.
- [x] Error bars with a stated type: SD, SE or confidence interval. Refuse an unknown type.
- [x] Shaded bands between two curves.
- [x] Logarithmic axes, a second Y axis. Nobody asked for axis breaks yet, so they are not built.
- [x] Colors, symbols, lines, axis titles with Greek letters and superscripts, legend and notes.
- [x] Click a point to find its row, and select a row to find its point.
- [x] Zoom, pan, read values and select a region.
- [x] Keep all manual styling when the data changes.

**Done when:** each of the four datasets has a good graph made without code. Selecting Gel B at 50% goes to cell D6 and back.

### Phase 5. Paper-ready figures

- [x] Combine several graphs on one page, aligned, with panel letters.
- [x] Save a style as a theme and reuse it. Include color-blind-safe colors.
- [x] Set the width in millimetres, and check fonts and cut-off text.
- [x] Show the final Matplotlib figure, then export PDF, SVG, PNG and TIFF.
- [x] Save a sheet as a CSV file, as in the old Export window.
- [x] Build installers for all three systems, with a short guide and example projects.
- [x] Check that opening a damaged or hostile project is safe.

**Done when:** an 85 mm figure at 600 dpi is exactly 2,008 px wide, and the upper six panels of the gravitational-wave figure are remade well enough to put in a paper.

### Release 0.1: public preview

Before release:

- [x] Check the name. Searched apps, GitHub, packages, trademarks and domains on 31 December 2026. The owner decided to keep InkScope. The app and the README say that it is not connected to Inkscape, the drawing program.
- [x] Choose the licence, and check the licences of everything we include. InkScope uses GPL-3.0. Every part inside has a free licence, and the app contains all their texts.
- [x] Test on clean Windows, Mac and Linux computers. Find out why the first launch took 8 seconds, and reduce the app size. GitHub's computers install and use every version. No person has tried a real Mac or Linux computer yet. The slow first launch is Windows Defender checking new files, once; the app itself needs 0.3 seconds. The installed app is 60 MB smaller, now 548 MB on Windows.
- [x] Decide on signed installers. Version 0.1 is not signed. After the release, apply for free Windows signing at the [SignPath Foundation](https://signpath.org). A Mac signature costs about 99 US dollars a year, so it waits.
- [x] Say clearly what it cannot do yet, in the [release notes](RELEASE_NOTES.md) and in the app under Help.

The repository is public, and version 0.1.0 was published on 31 December 2026.

- [ ] Ask at least five researchers, from at least two fields, to make a figure without help. The task is in [researcher-test.md](design/researcher-test.md), and the notes for the owner are in [researcher-test-notes.md](design/researcher-test-notes.md).

The owner chose to start Phase 6 while this test runs. **What stops the researchers is still fixed first**, before new features. If they would not use the app again, find out why.

### Phase 6. Basic analysis

- [x] Design and approve the screens for this phase.
- [x] Descriptive statistics, linear fit, area under a curve and highest value.
- [x] Exclude a point with a reason, show it differently, and undo it.
- [x] Save each analysis with its settings, and rerun it when data changes.
- [x] Start an analysis from a selected part of a graph.
- [x] Rerun a saved analysis on another dataset.
- [x] Two extras that the owner chose: show a fitted line in a graph, and make a new sheet from the results.

**Done when:** excluding 16 MPa from the four-sample example gives a mean of 12.0 with n = 3, and Gel A matches the PRD:

| Gel A | Before | After changing B11 to 204 |
| --- | --- | --- |
| Mean (kPa) | 97 | 98.363636 |
| Slope (kPa per percentage point) | 1.616364 | 1.684545 |
| Area (kJ/m³) | 97.25 | 98.00 |
| Highest stress (kPa) | 189 | 204 |

The automatic tests check all these numbers, in the engine and in the real app. A project saved with this version cannot be opened by version 0.1.0.

### Phase 7. Fitting and peaks

- [x] Design and approve the screens for this phase.
- [x] Fit common curves: exponential, Gaussian, Lorentzian, polynomial and power law.
- [x] Fit your own equation, from a fixed list of allowed functions.
- [x] Set starting values and limits. Show errors, residuals and a clear message when a fit fails.
- [x] Smooth, remove a baseline, and find and measure peaks. Always keep the raw curve.

**Done when:** fits match [NIST reference data](https://www.itl.nist.gov/div898/strd/), and peaks from a real spectrum match a trusted program within an agreed limit.

The automatic tests check this. 11 nonlinear NIST sets, from both official starting points, agree to six digits. Two of the NIST polynomial sets agree too. Smoothing gives the same numbers as SciPy, and in the real Raman spectrum InkScope finds the same seven peaks as SciPy, with heights within 0.1 % and widths within 1 %. A project saved with this version cannot be opened by an older version.

### Phase 8. Statistical tests

- [x] Design and approve the screens for this phase.
- [x] t-tests, one-way and two-way ANOVA, common non-parametric tests, and corrections for multiple comparisons.
- [x] Show each test's assumptions and effect size. Never choose a test silently.
- [x] Box and violin plots, with significance marks linked to the test.

**Done when:** results match R for balanced, unbalanced and missing-data examples, and a person qualified in statistics has reviewed them.

- [x] The results match R 4.6.2. `fixtures/r/group_tests.R` makes R's numbers and the automatic tests compare every one, for balanced, unbalanced and missing-data examples.
- [ ] The review. [design/statistics-review.md](design/statistics-review.md) is a short page for that person, with the two places where InkScope and R differ on purpose. The owner decided on 1 January 2027 to publish 0.2.0 before this review. It is still needed.

A project saved with this version cannot be opened by an older version.

### Release 0.2: analysis

Repeat the release checks, with testers from all four fields.

- [x] A project that version 0.1.0 itself saved opens with the same numbers, graphs and pages. An automatic test checks it with `fixtures/projects/0.1.0`.
- [x] The app contains the licence texts of everything inside, now also of SciPy.
- [x] Check the security warnings of the parts we use. The ones for `tar`, `minimatch` and `semver` were only in the tools that build the installer, and `app/pnpm-workspace.yaml` now asks for repaired versions. The one for Pillow has no repaired version yet. It needs a calculation on a picture from a stranger, and InkScope never opens pictures.
- [x] Say what is new and what it cannot do yet, in the [release notes](RELEASE_NOTES.md) and in the app under Help.
- [x] Installers for all three systems, installed and used on GitHub's computers.
- [x] The owner decided on 1 January 2027 to publish 0.2.0 without the statistics review. The release notes say that nobody qualified has reviewed the tests yet.
- [ ] Ask at least five researchers, from all four fields, to make a figure and a result without help. The task is in [researcher-test.md](design/researcher-test.md).
- [x] A tag `v0.2.0` makes the draft, and the owner publishes it. Published on 1 January 2027.
- [ ] After the release: the statistics review from Phase 8. Then remove the sentence about it from the release notes.

### Phase 9. Linked numbers

- [x] Design and approve the screens for this phase.
- [x] Write `generated/results.tex` and figures for a LaTeX paper.
- [x] List every place a number or figure is used, across all `.tex` files.
- [x] Review before and after values, then approve or reject.
- [x] Never overwrite the author's text. Explain if a generated file was edited by hand.
- [x] Go back to an earlier approved version.

**Done when:** changing 16 to 20 shows 14.0 in review while the paper still shows 13.0. Approving updates the sentence, table and caption, even if they were reworded. Going back restores 13.0. It also works through Overleaf.

- [x] The whole story runs in the real app with mouse and keyboard (`app/tests/real-app/paper.js`), and GitHub compiles the paper with a real LaTeX program and reads the numbers in the PDF (`engine/tests/test_paper_latex.py`).
- [x] Overleaf: the folder to upload and a newer ZIP file work with files like those of Overleaf.
- [ ] Try it once with a real Overleaf account. Only the owner can do this.

### Phase 10. Paper editor

- [x] Test Tectonic offline with an empty cache first. It fails with an empty cache and works when the LaTeX files come with the app (`spikes/README.md`).
- [x] Build Tectonic ourselves, so a paper stays in its folder, and collect the LaTeX files that come with the app.
- [x] Design and approve the screens for this phase.
- [x] Code Editor with files, outline and search, beside the PDF.
- [x] Visual Editor for the same files. It changes only the part that was edited, and it leaves LaTeX that it does not understand alone.
- [x] Insert linked numbers and figures at the cursor.
- [x] On an error, jump to the line and keep the last good PDF, marked as old.
- [x] Notice edits made outside the app.

**Done when:** with the network off, you write, compile, break, fix and recompile a paper.

### Release 0.3: paper

Repeat the release checks. Ask testers to correct a real paper. If they do not find linked numbers useful, improve that before continuing.

- [x] A project that version 0.2.0 itself saved opens with the same numbers, graphs, pages and reports. An automatic test checks it with `fixtures/projects/0.2.0`. Version 0.2.0 also opens a project with a paper, and does not harm the paper.
- [x] The app contains the licence texts of everything inside, now also of LaTeX.
- [x] Check the security warnings of the parts we use. Only the one for Pillow is open, and it has no repaired version yet. It needs a calculation on a picture from a stranger. The paper editor shows pictures, but the engine never opens them.
- [x] Say what is new and what it cannot do yet, in the [release notes](RELEASE_NOTES.md) and in the app under Help.
- [x] Installers for all three systems, installed and used on GitHub's computers.
- [ ] Ask testers to make a figure and a result, and at least two of them to correct a real paper. The task is in [researcher-test.md](design/researcher-test.md). That page was empty in 0.2.0 by mistake.
- [ ] Try it once with a real Overleaf account. Only the owner can do this.
- [ ] Download a missing LaTeX package once for real. The tests check only the question and the refusal.
- [x] A tag `v0.3.0` makes the draft, and the owner publishes it. Published on 1 January 2027, before the tests with a real paper and with Overleaf. They are still needed.

### Phase 11. References

- [x] Design and approve the screens for this phase.
- [x] Import BibTeX from Zotero, Mendeley and others.
- [x] Search, sort, tag, edit and keep private notes.
- [x] Cite at the cursor, and list what is cited and where.
- [x] Never change a citation key already used in a paper.

**Done when:** you cite Sun2012 twice, remove one use and keep the other. Importing again changes no cited key.

### Phase 12. Version 1.0

- [ ] Design and approve the screens for this phase.
- [ ] Locked copy: create and open one encrypted project file. Test a wrong password and a damaged file.
- [ ] Export a paper ZIP, and check it for missing files, old numbers, broken citations and private notes.
- [ ] Compile that exact ZIP in an empty folder, offline.
- [ ] Polish Mac and Linux to the same level as Windows.
- [ ] Test 100 interrupted saves, a full disk, non-English paths, upgrades and removal.
- [ ] Test keyboard use, screen readers and high contrast.
- [ ] Get an outside security review and a review of the calculations.
- [ ] Finish the user guide.

**Done when:** the same project gives the same numbers and figures on all three systems, and testers finish a full path from raw data to checked paper without help.

### Release 1.0

Release only with no known wrong number, lost work or private data leak.

## 5. Later

Choose from this list after 1.0, using what real users ask for.

- **First: Word.** Linked numbers and figures in Word documents.
- **Likely next:** running one analysis on many files, live Zotero connection, DOI lookup, PDF attachments and more instrument file formats.
- **Paid online extras:** cloud sync and backup, live work together, and optional AI help. AI is always off until someone turns it on, and it never sends unpublished work without asking.
- **Graphs:** heatmap, contour and 3D.
- **Writing:** jumping between PDF and source, Typst, and a marked PDF comparing versions.
- **Reading:** PDF reader, highlights, citing a passage and retraction checks.
- **Other:** opening Origin and LabPlot projects, user scripts and a formal comparison study.

**The rule for paid extras:** a feature that works on your own PC stays free, and no free feature moves behind payment later. If the paid service closes, projects still open.

## 6. Working rules

1. One phase at a time, in small tasks. Each task ends with something you can run.
2. We code together. Claude plans, reviews and does the security work, Gemini Neon and Hydrogen write most of the other code, and the owner approves. Claude explains new parts in plain language. The details are in [CLAUDE.md](CLAUDE.md).
3. No screen is coded before its design is approved.
4. Every calculation and file rule gets an automatic test. Fix failing tests before adding features.
5. Every phase has its own branch and ends with one pull request, which the owner reviews and approves. Commit often and push, so there is always a backup.
6. If a phase grows too large, move a feature to Later. Never cut correctness, safety or privacy checks.
7. Update Electron and other packages every month, and at once for a serious security fix.
8. Update the status table when a phase ends.

### Main risks

| Risk | What we do |
| --- | --- |
| Too much for one person | Four small public releases; each is useful alone |
| Trying to please four fields at once | One real dataset per field decides what is needed; other requests go to Later |
| Very large files are slow | Tested in Phase 0, before the design depends on it |
| A wrong number is published | Reference data, automatic tests and outside review |
| Screen graph and final figure differ | Shared settings and a final view |
| People confuse the name with Inkscape | Checked before Release 0.1; the name is kept in one settings file |
| Security problem in a public app | Limited permissions, monthly updates and an outside review |

## 7. This PC

| Need | Status |
| --- | --- |
| Node, pnpm, Git, GitHub CLI, uv, Python 3.13 | Installed |
| Electron | Installed inside the project |
| Microsoft C++ Build Tools, Rust | No longer needed |
| Tectonic | Needed only in Phase 10 |
| Online backup | Private GitHub repository, [whoispasindu/InkScope](https://github.com/whoispasindu/InkScope) |

## 8. Where the original plan went

"Reduced" means only the part described in that phase.

### Roadmap tasks

| Phase | Tasks from the roadmap workbook |
| --- | --- |
| 0 | 01A (reduced), 01B, 01D |
| 1 | New work, not in the original roadmap |
| 2 | 01C, 02A, 03A, 04A |
| 3 | 03B, 03C, 04B |
| 4 | 04C, 05C, 06A |
| 5 | 02C, 10A |
| Release 0.1 | 08C (reduced) |
| 6 | 05A, 05B, 05D, 06B, 06C, 08B |
| 7 | 09C, 10C |
| 8 | New work, from PRD item N05 |
| 9 | 02B, 07B, 07C |
| 10 | 07A, 08A, 11C (reduced), 12A (reduced), 12C |
| 11 | 10B, 11A (BibTeX only), 11B |
| 12 | 12B, 13B, 14B (reduced), 14C, 15A (reduced), 15B, 15C, 16A, 16C |
| Later | 09A, 09B, 13A, 14A, 16B |
| Later, library | 17A, 17B, 18A, 18B, 19A, 19B, 20A, 20B, 21A, 21B |

### PRD requirements

| Phase | Features | Screen checks |
| --- | --- | --- |
| 1 | | Designs for the screens in Phases 3 to 5 |
| 2 | P01, D01, D03 | |
| 3 | D02 | WS01, WS02, WS03, WS04, WS05, UX01, UX02, UX03, UX04, UX05 |
| 4 | F01, F02, F03, G2 | GR01, GR02, GR03, GR04, GR05, UI01 |
| 5 | F04, F07, S01, S04 | |
| 6 | N01, N02, N07, N08 | AN01, AN02, AN03, AN04, AN05, AN06, GR06 |
| 7 | N03, N06 | |
| 8 | N05, F05 (box and violin) | |
| 9 | R01, R02, R03, R04, R05, R06, G1 | WS06, UI02, UI03 |
| 10 | W01, W02, W03, S02, S03 | MS01, MS02, MS03, MS04, UI04 |
| 11 | B01 (BibTeX), B02 | LB01, LB02, LB03, LB05, LB06, UI05 |
| 12 | W04, W05 (reduced), H01, H02 (reduced), H04, G5, M02 | |
| Later | D04, N04, F06, W06, B03, B04, B05, H03, H05, H06, H07, S05, G3, G4, G6, G7, M01 | MS05, MS06, LB04 |

Changes from the PRD: Electron replaces Tauri, Python owns project files, there are two graph engines, approval applies only to the paper, and UX01 and UX02 use Windows styling on Windows.

The PRD also mentions `Research_Workspace_2026.xlsx` for its user evidence. That file is not here. Add it if you have it.

## 9. Next step

Phases 0 to 7 are merged and Release 0.1 is public. Phase 8, statistical tests, is on the branch `phase-8-statistical-tests`. Its screens are approved. Before the end of the phase, a person qualified in statistics must review the results. The owner still has two steps for Release 0.1: apply to SignPath, and test with five researchers.
