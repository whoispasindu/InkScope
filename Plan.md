# InkScope plan (one developer)

Written 31 December 2026. InkScope is the new name for the app the older documents call "Lattice".

This plan decides **what to build and in what order**. The [PRD](reference/Research_Workspace_PRD.md) stays the reference for **how each feature should behave**. Codes such as `WS03` or `G1` point to it. Where the two disagree on scope or order, follow this plan.

## 1. The goal

> Correct one measurement, see everything it affects, approve once, and the figure and numbers in your real LaTeX paper update. Your own wording is never touched.

If a task does not help that sentence, it waits.

### Why the old plan had to shrink

The PRD schedules five full-time engineers for 32 weeks. That is 160 engineer-weeks, or about three years for one person. This plan keeps the core idea and moves the rest to [Later](#7-later-not-in-version-1).

There are no dates here, because there is nothing yet to base them on. Write down the days spent on Phases 0 to 2, then estimate the rest from that.

## 2. Phases at a glance

| Phase | What you can do at the end | Size | Status |
| --- | --- | --- | --- |
| 0. Get ready | Know that every risky tool works on this PC | S | In progress |
| 1. UI design | Click through the main screens, adjusted for Windows, before coding them | M | Not started |
| 2. Correct numbers | Turn a CSV into a checked mean and a figure | S | Not started |
| 3. Linked paper | See that number and figure inside a real LaTeX paper | S | Not started |
| 4. Safe approval | Preview, approve, reject and restore a correction | M | Not started |
| **Milestone A** | **The core idea is proven, without a user interface** | | |
| 5. Desktop app | Do the same correction in a window | L | Not started |
| 6. Graph | Style the figure and click a point to find its row | M | Not started |
| 7. Manuscript | Edit and compile the paper inside the app, offline | L | Not started |
| **Milestone B** | **Version 0.1: use it on your own paper** | | |
| 8. Exclusions and errors | Exclude a point with a reason; label error bars correctly | M | Not started |
| 9. Analysis reports | Run statistics, linear fit, area and maximum | M | Not started |
| 10. References | Import BibTeX and cite from the app | M | Not started |
| 11. Release | Give someone an installer and a checked paper ZIP | L | Not started |
| **Milestone C** | **Version 1.0 for Windows** | | |
| 12. Mac and Linux | Install and use the same app on all three systems | L | Not started |

S, M and L compare the phases with each other. They are not time estimates.

## 3. Decisions

### The name

**InkScope**, chosen by the project owner and matching the project folder. New code and documents use this spelling.

It is one letter away from **Inkscape**, the well-known open-source drawing program, so expect some confusion and search results that lead there. An earlier version of this plan called InkScope the safer choice; that was wrong. Before publishing, search for existing apps, trademarks and domains with this name. Keep the name in **one** settings file so it stays easy to change.

### Technology

| Part | Choice | Why |
| --- | --- | --- |
| Desktop window | Tauri 2 (Rust) | Rust and Tauri run on all three systems. One codebase for Windows, Mac and Linux. Uses the system's web view, so the app stays small. |
| Screens inside the window | React, TypeScript, Vite | The prototype redraws the whole page from global variables and assumes 11 rows and 3 series. Reuse its look, not its code. |
| Worksheet | TanStack Table and Virtual | Draws only the rows on screen, so long tables stay smooth. |
| Graph on screen | uPlot | Small and fast. Uses normal canvas drawing, not WebGL, which can be slow on Linux. |
| Graph in the paper | Matplotlib | Publication-quality PDF, SVG and PNG. |
| Logic and maths | Python 3.13, NumPy, Polars; SciPy when needed | The heavy work runs in compiled code. One language for calculations, project files and approval. |
| Paper editor | CodeMirror 6 | Already works in the prototype. |
| PDF | Tectonic, PDF.js | Can compile offline. Must pass its test in Phase 0. |
| Storage | Plain folders, CSV and JSON | Same format on every system. Easy to inspect and back up. |
| Tests and builds | pytest, Vitest, Playwright, GitHub Actions | Can test on all three systems without owning each computer. |

**Changes from the PRD:**

- Python owns project files and approval. Rust only opens the window, shows file dialogs, and starts and stops Python. The PRD gave that work to Rust, which would mean maintaining core logic in two languages.
- Two chart engines instead of one. The PRD avoided this because the two can look slightly different. Speed now matters more, so uPlot handles zooming and clicking while Matplotlib draws the real figure. Both read the same settings, and the review screen and the paper always show the Matplotlib version.
- No SQLite, Arrow or Parquet yet. Add them only if a speed target below is missed.

### Speed

These are goals taken from the PRD. The first measurements are in [spikes/README.md](spikes/README.md).

| Action | Goal |
| --- | --- |
| Open the app to a usable screen | Within 4 seconds |
| Show the first 1,000 rows of a 100 MB CSV | Within 3 seconds |
| Zoom or move a 100,000-point line | Within 150 ms |
| Recompile a 10-page paper | Within 5 seconds |
| Open 1 million rows and 10 columns | No freezing, under 2 GB of memory |

How we get there:

1. Show the window first and start Python in the background.
2. Keep Python running instead of starting it for each action.
3. Send the interface only the rows and points it needs. For large graphs draw fewer points, but calculate and select using all of them.
4. Run slow work in the background, with a cancel button.
5. Load Matplotlib and SciPy only when first used. Reuse a result when its inputs have not changed.
6. Rerun the speed tests at every milestone and record the results.

### Windows, Mac and Linux

Windows comes first. Mac and Linux are official releases after version 1.0, in Phase 12. These cheap rules keep that possible from day one:

- Run the Python tests on all three systems from Phase 2, and build the app on all three from Phase 5.
- Use no Windows-only features in shared code. Keep any that are unavoidable in one small folder.
- Store relative paths with `/`. Treat `Data.csv` and `data.csv` as a naming conflict.
- Use Ctrl on Windows and Linux, and Cmd on Mac.
- Ship the same fonts everywhere, so figures match.

Things to know:

- Tauri uses a different web engine on each system: [Chromium on Windows, WebKit on Mac and Linux](https://v2.tauri.app/reference/webview-versions/). Each one needs its own testing.
- **Linux is the main risk.** Tauri's own guide describes [graphics problems there](https://v2.tauri.app/develop/debug/linux-graphics/). If it cannot be made reliable, move the window to Electron. The interface and Python code can stay, but the app becomes larger.
- The same Rust code is used everywhere, but each system needs its own build tools: Microsoft C++ on Windows, Xcode tools on Mac, and WebKitGTK packages on Linux.
- Installers must be built on each system. [GitHub Actions can do this](https://v2.tauri.app/distribute/pipelines/github). Private repositories have limited free minutes, so run the full set weekly instead of on every change.
- Mac users see security warnings unless the app is signed, which needs a paid Apple Developer account.

### Changing the Mac design for Windows

The five screens in `reference/Lattice_UI/` are already designed, but in a Mac style. **Keep** the layout, tabs, side panels, colors and icons. **Change** only what feels wrong on Windows:

| Mac-style design now | InkScope on Windows |
| --- | --- |
| Red, yellow and green buttons at top left | The normal Windows title bar, with minimize, maximize and close at top right |
| Menu bar across the top of the screen | Menu inside the app window, under the title bar |
| Window floating on a painted wallpaper | A normal window that fills its frame |
| Apple fonts first | Segoe UI Variable for the interface, Cascadia Mono or Roboto Mono for code |
| Mac symbols such as ⌘ K | Ctrl+K, Ctrl+Z, Ctrl+Y and F1 |
| Large rounded corners and strong blur | Smaller corners, mostly solid panels, little or no blur; also faster to draw |
| Thin 8 px scrollbars | Scrollbars that are easy to see and grab with a mouse |

Use each system's **own title bar** instead of drawing one. Windows then keeps Snap Layouts, which [custom title bars can break](https://dev.to/zbrooklyn/windows-11-snap-layouts-in-a-frameless-tauri-app-the-part-every-guide-gets-wrong-2fjh), and Mac gets its own buttons without extra work.

There is one design, not three. Only the title bar, menu position, interface font and shortcut labels change with the system. Fonts inside figures stay the same everywhere.

This replaces PRD items UX01 and UX02 where they ask for Mac styling on Windows.

### How links work

The prototype finds linked values by searching for matching text. I tested this: after rewording a sentence and approving a correction, the sentence kept the old number while the app said "manuscript updated". InkScope must not work that way.

Instead, the app writes a small file of named values:

```latex
% generated/results.tex, written by InkScope
\newcommand{\meanStrength}{13.0}
```

You write `The mean strength was \meanStrength{} MPa.` The app only changes `generated/`. Rewording the sentence can never break the link.

### Project folder

```text
MyProject/
  project.json     points to the current approved version
  data/            original files, never edited
  history/         corrections, results and figures for each approved version
  draft/           the pending correction, if any
  paper/
    main.tex       yours
    generated/     written by the app: results.tex and figures
```

Approving writes a complete new folder in `history/`, then switches `project.json` in one step. If `generated/` does not match the current version when a project opens, the app rebuilds it. A crash therefore cannot leave a mixed result.

## 4. This PC today

| Need | Status |
| --- | --- |
| Node 24, pnpm, Git, GitHub CLI, uv, WebView2 | Installed |
| Python 3.13 | Installed through uv. All planned packages have Windows builds. |
| Rust | Installed with the GNU toolchain. Tauri on Windows needs Microsoft's. |
| Microsoft C++ Build Tools | **Missing.** [Required by Tauri](https://v2.tauri.app/guides/prerequisites/). |
| Tectonic | **Missing.** Windows builds are published. |
| Git repository for this project | Created on this PC. **No online backup yet.** |

## 5. The phases

Finish one phase before starting the next. A phase is done only when its **Done when** test passes.

### Phase 0. Get ready

- [x] Create a Git repository. Commit the existing files unchanged, in `reference/`.
- [ ] Add a private online copy on GitHub.
- [ ] Install the C++ Build Tools. Pin the Microsoft Rust toolchain inside this project only, so your other Rust projects are unaffected.
- [x] Add `engine/` (Python), `app/` (React) and `fixtures/`. Leave `reference/Lattice_UI/` as the design reference.
- [ ] Write down one correction you have really made to a paper: steps, time and mistakes. This is your comparison later.
- [ ] Add Tauri to `app/`.
- [ ] Run five small throwaway tests. Results are in [spikes/README.md](spikes/README.md). **Figure passed. Python worker and speed passed so far. Window and offline LaTeX have not run.**

| Test | Passes when | If it fails |
| --- | --- | --- |
| Window | A Tauri window opens from an installed build | Run the interface in a browser with a local Python server |
| Python worker | The packaged worker answers one request, and no process remains after the window closes | Fix this first; every later phase needs it |
| Figure | Matplotlib gives a PDF and an 85 mm, 600 dpi PNG that is 2,008 pixels wide | Adjust the size rounding |
| Speed | Start-up, a 100 MB CSV and a 100,000-point graph are measured against the goals in section 3 | Find the slow part and fix or replace only that |
| Offline LaTeX | Tectonic builds a small paper with a figure and bibliography, with the network off and an empty cache | Use an installed TeX Live, or export to Overleaf |

Package Python as a folder, not a single file. The single-file form starts a second process that can stay running after the app closes.

**Done when:** all five tests have a written pass or a chosen fallback.

### Phase 1. UI design

No app code in this phase. The designs are clickable HTML pages in a new `design/` folder, based on the prototype, so their styles can be reused later. `reference/Lattice_UI/` stays unchanged.

- [ ] Go through the five existing screens and list what to keep, change or remove for Windows.
- [ ] Set the shared style: fonts, colors, spacing, corners, buttons, tables, focus outline and status labels.
- [ ] Redesign one screen first, the Worksheet. Approve its look before doing the others.
- [ ] Adjust Graph, Manuscript and the review window to match.
- [ ] Design the screens the prototype does not have:
  - Start screen: new, open and recent projects
  - CSV import with a preview and rejected rows
  - Empty, loading, error and missing-file states
  - History and restore
  - LaTeX error with the last good PDF marked as old
- [ ] Show **Approved** and **Pending** clearly, with words as well as color.
- [ ] Check at 1440, 1024, 900 and 680 px wide, and at 125%, 150% and 200% Windows scaling.
- [ ] Click through the whole correction: import, edit, review, approve and see the paper.

Analysis, References, exclusions and export are designed in detail at the start of their own phases. Designing them now would mean redoing work after Milestone A.

**Done when:** you have approved every main screen, and someone who has not seen InkScope can click through a correction without help.

### Phase 2. Correct numbers

Python only, run from the command line.

- [ ] Import a CSV. Keep the original bytes and give every row a permanent ID.
- [ ] Reject bad cells with a row number and reason. Treat blanks as missing, never zero.
- [ ] Calculate count, mean, sample SD, minimum and maximum.
- [ ] Draw the figure from a saved settings file.
- [ ] Add both PRD examples as automatic tests, with answers worked out separately from the code.
- [ ] Run the tests on Windows, Mac and Linux through GitHub Actions.

**Done when:** strengths of 10, 12, 14 and 16 MPa give a mean of 13, and the result lists its four row IDs.

### Phase 3. Linked paper

- [ ] Write `generated/results.tex` and the figure files.
- [ ] Use the mean in a sentence, a table and a caption of a small paper.
- [ ] List every use of a value, by file and line, across all `.tex` files.
- [ ] Try it on a copy of one of your own papers.

**Done when:** all three uses show 13.0, and you can reword the sentence without breaking its link.

### Phase 4. Safe approval

- [ ] Stage a correction as a draft. The approved paper does not change.
- [ ] Show before and after values, and every use affected.
- [ ] Approve, reject, view history and restore an older version.
- [ ] Stop and explain if someone edited a generated file by hand.
- [ ] Stop the program at different points during approval and check the result.

**Done when:** changing 16 to 20 previews 14.0 while the paper still shows 13.0. Approving updates all three uses and keeps your wording. Restoring brings back 13.0. Forced stops always leave one complete version.

### Milestone A: stop and decide

Use it for one real correction and compare with your Phase 0 notes. **If it is not clearly better than your current way, change the idea before coding any interface.** Record the days used so far and estimate the remaining phases.

### Phase 5. Desktop app

- [ ] Build the window from the approved Phase 1 designs: system title bar, menu, five-tab layout, side panels and footer. Hide tabs that do not work yet.
- [ ] Create, open and reopen projects.
- [ ] Worksheet: view, edit, paste, undo, keyboard movement, column names and units.
- [ ] Show statistics for the selection, labelled **Approved** or **Pending**. The prototype mixes the two without saying so.
- [ ] Mark changed cells, and add the review screen with approve and reject.
- [ ] Never show sample data in an empty or broken project.
- [ ] Build the app on all three systems and fix build errors early. Only Windows must be polished.

**Done when:** you complete the Phase 4 correction by mouse and again by keyboard, in an installed build. Selecting B1–B3 of the tensile example shows a mean of 32.

### Phase 6. Graph

- [ ] Line, scatter and column charts, with several graph pages.
- [ ] Colors, symbols, axis titles, legend, grid and page width (85, 180 or custom mm).
- [ ] Click a point to find its row, and select a row to find its point.
- [ ] Keep all manual styling when the data changes.
- [ ] Add a final view that shows the Matplotlib figure exactly as it will appear in the paper.
- [ ] Export PDF, SVG and PNG at true size.

**Done when:** selecting Gel B at 50% goes to cell D6 and back. A renamed legend survives a correction. A 100,000-point line meets its speed goal. Hiding a series in one graph does not change another.

### Phase 7. Manuscript

- [ ] File list, outline, LaTeX editor and search.
- [ ] Compile offline and show the PDF beside the source.
- [ ] Insert a linked value or figure at the cursor.
- [ ] On an error, jump to the line and keep the last good PDF, marked as old.
- [ ] Detect edits made outside the app and never overwrite them.
- [ ] Compile with Tectonic's `--untrusted` option.

**Done when:** with the network off, you edit, compile, break, fix and recompile the example paper.

### Milestone B: version 0.1

Use InkScope for a real paper. Install it on a second PC and ask one to three researchers to make a correction without your help. Fix what stops them before adding features. Any wrong number or lost edit comes before everything else.

### Phase 8. Exclusions and error bars

- [ ] Design and approve the screens for this phase.
- [ ] Exclude a point with a required reason, preview the effect and undo it.
- [ ] Add "Used in" for any row or result, and show excluded points differently on the graph.
- [ ] Link an error column to its data and confirm the type: SD, SE or confidence interval.
- [ ] Block mismatched units until you confirm a conversion.

**Done when:** excluding 16 MPa previews a mean of 12.0 with n = 3, and undo restores all four rows. Reordering columns keeps the error link. An unlabelled error type is refused.

### Phase 9. Analysis reports

- [ ] Design and approve the screens for this phase.
- [ ] Descriptive statistics, linear fit, area under the curve and highest value.
- [ ] Choose the columns and row range. Save each report with the data version it used.
- [ ] Open a report from a graph selection, and export it as CSV.
- [ ] Rerun a saved report on another dataset.
- [ ] Compare results with an independent tool or NIST reference data.

**Done when:** the Gel A results match these PRD values:

| Gel A | Before | After changing B11 to 204 |
| --- | --- | --- |
| Mean (kPa) | 97 | 98.363636 |
| Slope (kPa per percentage point) | 1.616364 | 1.684545 |
| Area (kJ/m³) | 97.25 | 98.00 |
| Highest stress (kPa) | 189 | 204 |

Rows 1–8 alone must give a highest stress of 120. Gels B and C must not change.

### Phase 10. References

- [ ] Design and approve the screens for this phase.
- [ ] Import a BibTeX file. Zotero can export one, so no direct connection is needed yet.
- [ ] Search, sort, edit and tag entries, and keep private notes.
- [ ] Cite at the cursor, and list what is cited and where.
- [ ] Never change or delete a citation key already used in the paper.

**Done when:** you cite Sun2012 twice, remove one use and keep the other. Importing the file again changes no cited key. The full tensile example in PRD 3.1 passes from start to finish.

### Phase 11. Release

- [ ] Design and approve the screens for this phase.
- [ ] Export a paper ZIP that opens in Overleaf, without private notes or raw data.
- [ ] Check the ZIP for missing files, old values, broken citations and private files. List all problems together.
- [ ] Compile that exact ZIP in an empty folder, offline.
- [ ] Move a project to another PC and reopen it.
- [ ] Build the installer. Test install, upgrade and removal on a clean Windows user account.
- [ ] Test 100 interrupted saves, a full disk, non-English file paths and a 1-million-row file. Publish the limits you find.
- [ ] Choose the licence and check those of all bundled parts. Decide whether to pay for a signing certificate; without one, Windows may warn users.
- [ ] Ask a qualified person to review the calculations.
- [ ] Write a short guide, the known limits and recovery steps.

**Done when:** someone else installs InkScope, corrects a paper and compiles your ZIP without help.

### Milestone C: version 1.0 for Windows

Release only with no known wrong value, lost edit or private file leak.

### Phase 12. Mac and Linux

- [ ] Test every screen on a real Mac and a real Linux PC, not only in GitHub Actions.
- [ ] Fix fonts, shortcuts, file dialogs, window buttons and graph drawing on each.
- [ ] Rerun the speed, interrupted-save and offline LaTeX tests on each.
- [ ] Build a Mac installer for Apple and Intel chips. Decide on the paid Apple account.
- [ ] Choose which Linux versions to support, starting with one.

**Done when:** a project made on Windows opens on Mac and Linux with the same numbers, figures and history, and a correction can be approved on each.

## 6. Working rules

1. One phase at a time, and one small task at a time within it.
2. Commit working code often and push it, so there is always a backup.
3. Every calculation and approval rule gets an automatic test. Fix failing tests before adding features.
4. If a phase grows too large, move a feature to Later. Never cut correctness, recovery or privacy checks.
5. New ideas go to Later, not into the current phase.
6. No screen is coded before its design is approved. If coding shows a design problem, fix the design first.
7. Update the status table in section 2 when a phase ends.

### Main risks

| Risk | What we do |
| --- | --- |
| The project is too large for one person | Small phases, with a real stop at Milestone A |
| Offline LaTeX does not work well | Tested in Phase 0; TeX Live and Overleaf are fallbacks |
| A wrong number reaches a paper | Independent answers, automatic tests and outside review |
| Design work never ends | Only the main screens in Phase 1; adjust the existing design, do not start again |
| The app is slow | Clear speed goals, first measured in Phase 0 and again at each milestone |
| The screen graph and the paper figure differ | Same settings for both, plus a final view before approval |
| Mac or Linux breaks late | Tested and built from the early phases; Electron is the fallback |
| The name must change | Kept in one settings file and checked before publishing |

## 7. Later, not in version 1

Choose from this list only after real people use version 1.

- **Likely next:** Excel import, column formulas and filters, multi-panel figures, live Zotero connection, DOI lookup and PDF attachments.
- **Data and analysis:** batch runs over many files (G3), curve fitting, t-tests, ANOVA, smoothing and peak fitting.
- **Figures:** box, violin, heatmap, contour and 3D plots, second axes and TIFF.
- **Writing:** jumping between PDF and source (G4), visual editor, Word and Typst, and a marked PDF comparing versions.
- **Reading:** PDF reader, highlights, citing a passage (G6) and retraction checks (G7).
- **Sharing:** live collaboration, hosting and Git connection.
- **Other formats:** importing Origin or LabPlot projects.
- **Research:** the 12-person comparison study.

## 8. Where the original plan went

Nothing was silently dropped. "Reduced" means only the part described in that phase.

### Roadmap tasks

| Phase | Tasks from the roadmap workbook |
| --- | --- |
| 0 | 01A (reduced), 01B, 01D |
| 1 | New work, not in the original roadmap |
| 2 | 01C, 02A, 04A (CSV only), 05A (basic statistics) |
| 3 | 02B |
| 4 | 03A, 05D, 07B |
| 5 | 03B, 03C, 04B (reduced) |
| 6 | 05C, 06A (reduced), 10A (true-size export only) |
| 7 | 07A, 08A |
| Milestone B | 02C, 08C (reduced) |
| 8 | 04C, 06C, 07C |
| 9 | 05A (linear fit and quantiles), 05B, 06B, 08B |
| 10 | 10B (reduced), 11A (BibTeX only), 11B, 12C (reduced) |
| 11 | 12B, 14B (reduced), 14C, 15A (reduced), 15B, 15C, 16A, 16C (reduced) |
| Later | 09A, 09B, 09C, 10C, 11C, 12A, 13A, 13B, 14A, 16B |
| Later, library | 17A, 17B, 18A, 18B, 19A, 19B, 20A, 20B, 21A, 21B |

### PRD requirements

| Phase | Features | Screen checks |
| --- | --- | --- |
| 1 | | Designs for the screens in Phases 5 to 7 |
| 2 | D01 (CSV), N01 | |
| 3 | R01 | |
| 4 | P01, D03, R02, R03, R04, R05, R06 | UI03 |
| 5 | D02 (reduced) | WS01, WS02, WS03, WS04, WS05, WS06, UX01, UX02, UX03, UX04, UX05, UI02 |
| 6 | F01, F02, F03, F07 (no TIFF) | GR01, GR02, GR03, GR04, GR05, UI01 |
| 7 | W01, W03, S01, S02, S03 | MS01, MS02, MS03, MS04, UI04 |
| 8 | G1, G2 | |
| 9 | N02, N07, N08 | AN01, AN02, AN03, AN04, AN05, AN06, GR06 |
| 10 | W02 (citations), B01 (BibTeX), B02 | LB01, LB02, LB03, LB05, LB06, UI05 |
| 11 | W04, W05 (reduced), H01, H02 (reduced), H04, S04, G5 | |
| 12 | M02 | |
| Later | D04, N03, N04, N05, N06, F04, F05, F06, W06, B03, B04, B05, H03, H05, H06, H07, S05, G3, G4, G6, G7, M01 | MS05, MS06, LB04 |

Screen checks are met only as far as their phase describes.

## 9. Existing files and the new name

- The PRD, roadmap and prototype still say "Lattice". Keep them unchanged as references; `reference/SHA256SUMS.txt` depends on their exact contents.
- All new code and documents use InkScope.
- The PRD mentions `Research_Workspace_2026.xlsx` for its user evidence. That file is not here. Add it if you have it.

## 10. Next step

Finish Phase 0: install the C++ Build Tools and Tectonic, run the last two tests, and add the private GitHub copy. After that, start Phase 1 with the Worksheet design.
