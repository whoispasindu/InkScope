# Lattice Research Workspace

**Product requirements and development roadmap**

Draft 1.2, 31 December 2026. Windows desktop edition for a five-engineer team.

## 1. Lattice Research Workspace

Build an open-source Windows application that helps an experimental researcher turn measurements into a paper and revise it safely. The first release should earn a place beside OriginPro, LabPlot, Overleaf and Zotero even if a lab keeps all four.

**The defining task.** Select a measurement to see every linked result, chart, table cell, caption and sentence it affects. Preview a correction, approve it once and retain the adviser’s wording and figure layout. A coauthor can trace a result back to its observations.

### Release targets to validate

| Stage | Target | What a user can finish |
| --- | --- | --- |
| Proof | Week 4 | Correct a CSV and refresh a figure and a number in an existing LaTeX paper. |
| Lab pilot | Week 16 | Confirm uncertainty types (G2), exclude a point with a reason and inspect all affected uses (G1) offline. |
| Beta | Week 26 | Compare a batch (G3), cite from Zotero and hand off a paper. Enable PDF jumps (G4) only for tested builds. |
| Version 1 | Week 32 | Restore a submission and verify the exported ZIP by compiling it on a clean offline system (G5). |
| Expansion | After v1 | Cite a highlighted passage (G6), check for retractions (G7), then expand analysis, writing and collaboration. |

### How to use this document

Sections 2–3 explain the pilot. Sections 4–10 define the product. Sections 11–14 specify engineering constraints. Sections 15–19 assign the work and release decisions. Section 20 lists the tests for G1–G7. Sections 21–24 record all 48 audit decisions.

**Planning assumption.** The dates are estimates from kickoff for experienced, full-time contributors. Keep the offline application free. Optional managed hosting may fund collaboration later. No account, subscription or AI service is needed to complete the core workflow.

**Revision 1.2.** The five workspace designs now define the interaction requirements. Start with the two examples in sections 3 and 3.1. Use section 15.1 to assign the workbook tasks. Re-estimate after weeks 4, 16 and 26.

## 1.1. The five workspaces

The design reference is the [Lattice prototype](https://lattice-studio-4p92k.courageouspancake33.chatgpt.site/#graph), revision 7695d83. The same project stays open across all five workspaces. Follow the links below to inspect each screen. These examples use simulated data and local browser state.

| Workspace | What the design demonstrates | What must work on the desktop |
| --- | --- | --- |
| [Worksheet](https://lattice-studio-4p92k.courageouspancake33.chatgpt.site/#worksheet) | Scientific column roles, label rows, selection summaries and a pending correction. | Import real files, preserve row identity and confirm error columns. Pilot in sprints 3–5. See 4.1. |
| [Graph](https://lattice-studio-4p92k.courageouspancake33.chatgpt.site/#graph) | Multiple pages, Object Manager, Plot Details, data reader and a linked worksheet dock. | Connect points to raw observations and export at actual size. Pilot in sprints 5–6, output in 10. See 6.1. |
| [Analysis](https://lattice-studio-4p92k.courageouspancake33.chatgpt.site/#analysis) | Four reports share a series picker, input range, report outline and plots. | Reproduce each result with a reviewed method and a saved recipe. Sprints 5–6. See 5.1. |
| [Manuscript](https://lattice-studio-4p92k.courageouspancake33.chatgpt.site/#manuscript) | Source and visual editing, preview, sync arrows, figure and citation insertion. | Compile real LaTeX offline. Gate PDF jumps by build support and visual editing by round-trip tests. Sprints 7–12 and 14–15. See 8.1. |
| [Library](https://lattice-studio-4p92k.courageouspancake33.chatgpt.site/#library) | Collections, sortable items, private attachments, metadata and citation actions. | Support local records and a selected Zotero collection. Keep cited keys stable through refresh. Sprints 10–11 and 14. See 9.1. |

### What changed since draft 1.1

The pilot adds area under a curve and observed maxima. It now tests one correction across all four reports. The library supports local records without a Zotero account. The desktop shell, review actions and keyboard behavior have explicit owners. All 48 earlier feature decisions remain in sections 21–24.

**Scope rule.** A screen is a design target. A working control requires persistent state, a failure path and the indicated test on the installed application. Browser previews, sample downloads and simulated compilation do not satisfy release tests. Hide unfinished commands in release builds or explain their availability.

## 2. Users and evidence

The first users are graduate researchers in materials science, physics and engineering who repeatedly analyze similar measurements. Recruit an adviser and a lab colleague with each pilot group. They decide whether a submission can be edited, checked and reproduced.

### What changes the design

The evidence comes from a targeted review of 27 discussions in 2026. The links below lead to examples. IDs match Research_Workspace_2026.xlsx. These reports identify tasks to test. They do not measure market size or willingness to switch.

| Observed task | Evidence and product response |
| --- | --- |
| Repeat an analysis without writing code | [O2, free plotting](https://www.reddit.com/r/AskAcademia/comments/1ucp4g2/any_substitution_for_origin_software/), [O3, paired columns](https://my.originlab.com/forum/topic.asp?TOPIC_ID=48903) and [O4, repeated ANOVA](https://my.originlab.com/forum/topic.asp?TOPIC_ID=48940). Origin has [batch plotting](https://docs.originlab.com/origin-help/graphing-batch-plotting/). Show data pairings and results in a preview before running a batch. |
| Explore a noisy measurement | [L1, assigning axes](https://discuss.kde.org/t/how-to-add-a-second-and-third-y-axis-and-reassign-plots-to-that-axis/46282) and [L2, statistics for a selection](https://discuss.kde.org/t/interactive-data-range-selection-localized-statistics-and-formatting/50979). Make axis mapping visible and let the researcher inspect the rows behind a selected region. |
| Finish figures once | [O5, lost legend text](https://my.originlab.com/forum/topic.asp?TOPIC_ID=48942), [X5, panel assembly](https://www.reddit.com/r/labrats/comments/1r9vbop) and [X6, repeated edits](https://www.reddit.com/r/PhD/comments/1xhrebl/my_advice_on_making_good_figures_ready_for/). Preserve manual labels, alignment and dimensions when the data changes. |
| Work with an adviser | [A2, thesis timeout](https://www.reddit.com/r/LaTeX/comments/1wohvqy/compiling_and_collaborating_with_dropbox/), [A3, local editing](https://www.reddit.com/r/LaTeX/comments/1sm037e/overleaf_alternative_for_collaboration/) and [X1, repeated values](https://www.reddit.com/r/LaTeX/comments/1wn9wyi). Keep ordinary LaTeX editable. Update generated assets independently of prose. |
| Cite evidence in context | [X2, notes while writing](https://www.reddit.com/r/PhdProductivity/comments/1tkhqkr), [X3, changed keys](https://forums.zotero.org/discussion/132009/all-my-citation-keys-recently-changed-when-imported-to-overleaf) and [X7, extra bibliography](https://forums.zotero.org/discussion/130735/overleaf-zotero-citation). Keep a stable project bibliography and expose source passages beside the text. |

### What would make this valuable

[Quarto](https://quarto.org/docs/computations/inline-code.html) already supports computed values in prose. [Curvenote](https://curvenote.com/products/figure) already connects figures to data. The hypothesis is that researchers who avoid scripting will adopt visual analysis if they can revise an existing paper without asking collaborators to change editors. Measure that task against the lab’s current tools.

**Who should join the pilot?** Recruit at least one researcher who uses a graphical analysis tool daily, one who already scripts their figures and one adviser who edits directly in Overleaf. Ask each to bring a recent revision. Record the work they still do by hand and what would prevent them from switching.

## 3. The end-to-end acceptance test

Run the available steps of this synthetic experiment at each sprint review. It gives engineering and scientific reviewers the same expected result. All numbers below are test fixtures.

### A revision that must survive

| Step | Researcher action | Required result |
| --- | --- | --- |
| 1. Import | Load four samples with strengths of 10, 12, 14 and 16 MPa. Assign a stable sample ID to each row. | Preserve the original file. Show four valid observations and the unit MPa. |
| 2. Analyze | Calculate the arithmetic mean. Plot strength against sample ID and add a mean line. | The stored mean is 13 MPa. Clicking the line reveals all four rows and the calculation. |
| 3. Write | Insert the mean twice, once in a table and once in a sentence. Link the mean and count in a caption. Rename the legend and cite a source. | All three uses show 13.0 MPa. A coauthor can change the surrounding sentence in a normal text editor. |
| 4. Revise | Replace 16 with 20 in a new source revision. Open the change review. | The candidate mean is 14.0 MPa. List the graph, table cell, caption and sentence. The approved paper still shows 13.0 MPa. |
| 5. Approve | Review the affected passage, accept the revision, compile and reopen. | All linked uses show 14.0 MPa. The manual legend, coauthor’s words and citation key survive. |
| 6. Restore | Open the first submission as a separate revision. | The first PDF still shows 13.0 MPa. The current project retains the accepted correction. |

### Additional checks

**Exclusion branch.** From the original snapshot, exclude 16 MPa with a reason. The preview shows a mean of 12.0 MPa and n = 3. Inspect every linked use, including a caption. Undo restores all four sample IDs. This test runs independently of the 16-to-20 correction.

**Wrong units.** Change the incoming header to kPa. Block automatic replacement until the user confirms the mapping and conversion. Show the source unit and conversion in the calculation record.

**Concurrent edits.** Edit the paragraph again while approval is open. Recheck the current file before publishing. Preserve both versions and show a comparison if the linked insertion moved or disappeared. Never replace a coauthor’s document wholesale.

## 3.1. The tensile test across five screens

Use this deterministic example alongside the four-sample test. It checks that a correction reaches the right curve, report and manuscript use. All values are synthetic. A displayed percentage is a number from 0 to 100 in this worksheet.

### Prepare Book1, Sheet1, Tensile test

A(X) contains strain in percent, from 0 to 100 inclusive in steps of 10. Use rows 1–11 in the order below. B, D and F are stress in kPa. C, E and G hold sample standard deviations in kPa. For this fixture alone, set each SD to 0.045 times its stress and n to 3. Confirm all three pairings. With formulas enabled C11 changes from 8.505 to 9.180 only on approval. A separately imported SD stays fixed unless edited.

| Y column | Gel and concentration | Original stress values in row order |
| --- | --- | --- |
| B | Gel A, 15% | 0, 36, 60, 76, 86, 96, 108, 120, 137, 159, 189 |
| D | Gel B, 10% | 0, 22, 38, 49, 57, 65, 74, 85, 99, 115, 135 |
| F | Gel C, 5% | 0, 11, 20, 26, 32, 39, 44, 51, 60, 70, 84 |

### Run this sequence on the installed build

1. Select D6. The reader highlights Gel B at 50% and 65 kPa. Return from the point to the same row. Create a second graph, hide Gel C there and confirm the first page still shows all three series.
2. Run all four reports for B. The approved mean is 97 kPa, slope 1.616364 kPa per percentage point, area 97.25 kJ/m³ and highest stress 189 kPa. Rows 1–8 alone give a maximum of 120 kPa. Reset the range.
3. Insert the maximum, chart, table, caption and a citation with key Sun2012. Edit the surrounding prose and legend. Stage B11 from 189 to 204. Review shows one pending edit. The approved reports, chart and paper retain the original result.
4. In the candidate expect mean 98.363636 kPa, slope 1.684545, area 98.00 kJ/m³ and maximum 204 kPa at 100%. Gel B and C stay unchanged. Compare full precision internally. These numbers are rounded for display.
5. Reject once and verify the original values. Repeat and approve. Reopen offline, confirm the manual edits and key, then restore a separate original snapshot. Save both exports and the revision history with the test.

## 4. Projects, data and spreadsheets

A project opens to the last active view. The workspace switcher lists Worksheet, Graph, Analysis, Manuscript and Library. The left pane follows the current object. A central work area shows the current object. An inspector shows its source, dependents and settings. Selecting a cell or mark highlights its counterpart in the other view.

### Required behavior

| ID and stage | Requirement | Acceptance test |
| --- | --- | --- |
| P01 Pilot | Create, open, duplicate and archive local projects. Autosave changes and keep named snapshots separately. | Close during an edit, recover the latest recorded change and open an older snapshot without overwriting the current project. |
| D01 Pilot | Preview CSV, TSV and XLSX. Choose sheet, header, encoding, decimal separator, missing markers, units and column types. | Import decimal commas, blank cells, dates and leading zeros. Show rejected rows with reasons. Flag uncached formulas. Never run macros. |
| G2 Pilot | Suggest a measurement and error column pair using type, header and unit. Require confirmation of standard deviation, standard error, confidence interval or instrument uncertainty. | Swap columns and reopen. The mapping follows stable IDs. An unknown type or incompatible unit stops automatic reuse. Confirm a conversion or remap before plotting. |
| D02 Pilot | Provide keyboard editing, paste, fill, undo, redo, sorting, filtering, column formulas and calculated columns. | Keep fit inputs stable when filtering. The user selects all rows or visible rows. A sort preserves each sample’s identity. |
| D03 Pilot | Keep original bytes, cleaning steps, conversions and reasoned exclusions (G1). Detect a changed or missing source. | Reorder columns, move a file and remove one input. Relink by confirmed identity. Flag the missing column before recomputing. |
| D04 Beta | Save an import mapping and replay it on a folder. Preview names, units and types for each file. | A batch with 19 valid files and one incompatible file yields 19 candidate outputs and one actionable error. No files disappear. |

### Uncertainty records

Store the confirmed meaning, unit, source IDs and upper and lower bounds or symmetric magnitude. Record the confidence level for intervals. Offer a preview before reusing a mapping. Keep missing errors distinct from zero. Reject negative magnitudes and flag bounds that exclude the estimate.

### Boundaries

The spreadsheet supports defined scientific expressions, explicit joins, grouping and aggregation. Parse formulas into an allowlisted expression tree with dependency checks. Reject cycles and unknown functions. Preserve cached values and warn about unsupported Excel formulas. Full Excel compatibility and VBA execution are outside scope.

## 4.1. Worksheet and column properties

E5 owns the grid and inspector. E2 owns data types, expressions and units. E3 consumes the confirmed mappings. Build the interaction in sprint 4 and verify cross-selection in sprints 5–6. Keep data preparation usable without opening a graph.

| ID | Required interaction | Acceptance test |
| --- | --- | --- |
| WS01 | In Project Explorer expand Book1 and select Sheet1. Put a Columns list below the tree. Show Sheet1, Statistics1, FitLinear1, Integrate1 and Peaks1 as tabs once created. | Change tabs and return. Restore the selected range, scroll and active book. A report tab opens its saved recipe. Renaming a sheet preserves its reports. |
| WS02 | Show row numbers, letter and role headers, and collapsible Long Name, Units, Comments and F(x)= rows with a soft warm tint. Assign X, Y or yEr± from a column menu. | Pair A(X), B(Y) and C(yEr±). Hide labels, reorder and reopen. Long names and G2 mappings persist. Flag invalid pairs before a plot is made. |
| WS03 | Provide an address field, value or expression bar, in-cell editing, range selection, arrow navigation, Tab, Enter, Escape and clipboard operations. | Jump to D6, edit, cancel, paste a block and undo once. Validate the entire block before commit. Identify the first bad cell and preserve the draft. |
| WS04 | Column Properties edits long name, role, unit, comment, display decimals and formula. Show source range, linked graphs and dependent analyses. | Changing precision only changes display. A unit conversion previews affected recipes. Reject a circular formula and keep the prior values. |
| WS05 | Show N, mean, sample SD, min and max for selected numeric cells. Provide filter scope, plot shortcuts and CSV export with a range preview. | Select B1–B3. N is 3, mean 32 and range 0–60 kPa. Blank values are missing. A single value shows SD unavailable. Keep full precision on export. |
| WS06 | Mark changed cells with a visible indicator and a pending count. Open review from the cell, toolbar or keyboard. Show the last approved value beside the proposed value. | Stage B11, change views and reopen. Preserve the pending value. Reject to return to 189. Approval updates all registered uses together under R05. |

**Empty state.** Offer Import data and New sheet. For an inaccessible source, show the last approved revision and a Relink action. Never substitute sample data in an empty or broken user project.

## 5. Analysis and scientific controls

A saved analysis is a recipe. It records the input versions, included observations, method, parameters, units, software versions, exclusions and warnings. Every result has a persistent ID independent of its display name.

| ID and stage | Method and controls | Evidence required to ship |
| --- | --- | --- |
| N01 Pilot | Count, missing count, mean, median, min, max, quantiles, variance, standard deviation and standard error. | Show sample or population convention. Undefined statistics display the reason. A single value has no sample standard deviation. |
| N02 Pilot | Ordinary least squares with intercept, residuals, slope, intercept uncertainty and goodness of fit. | Fit y = 2x + 1 for x = 0, 1, 2, 3. Recover slope 2 and intercept 1. Reject a constant predictor. Report exclusions. |
| N07 Pilot | Integrate ordered curves by the trapezoidal rule over the selected range. Save interval and cumulative results. | Check nonuniform spacing, unit conversion and missing rows. See 5.1. |
| N08 Pilot | Find the highest observed Y and its original X, row ID and supplied uncertainty. | Test equal maxima and endpoints. Keep the first tie and disclose the rest. |
| N03 Beta | Bounded nonlinear least squares for an exponential decay and a Gaussian peak. Allow starting values and weights. | Show equation, convergence, fitted parameters, residual plot and uncertainty warnings. A failed fit cannot replace an approved result. |
| N04 Beta | Save a recipe, preview column assignments and replay it across sheets or files. Support progress, cancellation and retry. | Match results to individual runs. Cancellation preserves successful candidates and lists skipped inputs. Never pool groups silently. |
| G3 Beta | Give every input file or curve a read-only row with its result, unit, uncertainty, sample count, status and links to its source and recipe revision. | Run 20 inputs with one invalid file. Show 19 successes and one failure. Repair and retry one row. Only approved values may enter a manuscript. |
| N05 Later | Add t-tests, ANOVA, nonparametric tests, correlation, multiple regression, confidence intervals and multiple-comparison controls. | Document assumptions, tails, effect sizes and corrections. Independently check balanced, unbalanced, missing and degenerate cases. |
| N06 Later | Add baseline correction, smoothing, peak detection, peak fitting, FFT and frequency filtering. | Keep raw and processed traces. Record sampling interval, window, padding and filter settings. Check against known signals. |

### Scientific review

Keep full numerical precision through downstream calculations. Round only for display. No silent outlier deletion or automatic choice of hypothesis test. A qualified reviewer signs off each method and dataset. Treat fitting weights separately from G2 error bars. Require an explicit weighting rule and save it with the fit.

## 5.1. Analysis reports and settings

E2 delivers verified methods in sprint 5. E5 and E2 wire them into persistent report sheets in sprint 6. A report is a view of one recipe run. It should answer which samples went in, which assumptions were made and where a result is used.

| ID | Required interaction | Acceptance test |
| --- | --- | --- |
| AN01 | Use a method picker, Report Outline, collapsible sections and an Analysis Settings inspector. Choose one X, one or more Y columns, first and last rows inclusive, reset and display decimals. | Jump to a section, collapse it and reopen the report. Changing display precision never reruns a method. Show invalid bounds, empty selection and excluded counts before Run. |
| AN02 | Statistics1 shows N, missing, mean, sample SD, SE, variance, min, quartiles, median and max. Use a box plot with min/max whiskers and disclose the quantile rule. | Interpolate at index (n − 1)p in sorted values. For 0, 10, 20, 30, Q1 is 7.5 and Q3 is 22.5. Show SE as sample SD divided by the square root of N. |
| AN03 | FitLinear1 fits y = a + bx. Report intercept and slope, their standard errors, residual SD, R² and adjusted R². Plot observations, fitted line and residuals. | Require at least three finite pairs with varying X. Check N02. For constant Y mark undefined goodness of fit explicitly. Keep residuals linked to their source rows. |
| AN04 | Integrate1 shows adjacent X bounds, interval area, cumulative total and a cumulative curve. Sum each actual X interval times the mean of its endpoint values. | For X of 0, 10, 30% and Y of 0, 10, 10 kPa, divide strain by 100 to obtain 2.5 kJ/m³. Stop on a gap or non-increasing X. Never silently sort or bridge a gap. |
| AN05 | Peaks1 compares maxima in a bar chart. Show peak Y, X, linked SD when present, adjacent observations and a row link. Label the result as an observed maximum. | For Y of 1, 4, 4, 2 select the first 4 and show two ties. An endpoint has only one neighbor. Advanced peak detection and fitting remain N06. |
| AN06 | Show a lock with input revision, automatic or manual recalculation, Run, CSV and Used in. Retain prior results during failure. | Auto follows approved inputs. A pending correction runs in preview only. A locked report retains its snapshot and shows a stale warning. Export records units, range and revision. |

## 6. Graphs and figure composition

The figure editor has two scales. Researchers inspect points and curves in the plot view, then arrange plots and illustrations on a page at their intended publication size.

| ID and stage | Interaction | Acceptance test |
| --- | --- | --- |
| F01 Pilot | Drag columns onto X, Y, series, group and error channels. Support scatter, line, bar, histogram and error bars. | Show the data source for every series. Use G2 to label uncertainty type, units and confidence level. Reordering columns preserves the confirmed pairing. |
| F02 Pilot | Zoom, pan, inspect points and select a region. Display count, mean, spread and range. Highlight, export or fit the subset. Preview exclusions in G1. | Selection matches the underlying rows even in a simplified preview. Show whether it follows axis bounds or a frozen list of IDs. |
| F03 Pilot | Edit axes, log scales, ticks, scientific notation, units, colors, symbols, widths and legends. Save reusable themes. | Adding a series preserves manual labels. Warn about nonpositive points on log axes. Provide marker shapes and colorblind-friendly palettes. |
| F04 Pilot | Arrange panels by grid or free placement. Align edges, distribute gaps, share axes and label panels automatically. | Reorder four panels, replace one dataset and reopen the file. Preserve widths, letters, axis titles, legend offsets and manual edits. |
| F05 Beta | Add grouped box plots, violin plots, heatmaps, secondary axes and stacked traces. | Each series shows its axis assignment. Expose grouping and density settings. Export a heatmap with a scale and unit. |
| F06 Later | Add contour, 3D surface, image overlays, custom model annotations and compound layouts. | Describe which layers export as vectors. Flag rasterized layers and show effective resolution at the chosen size. |

### Publication output

**F07 Beta.** Set width and height in millimeters. Offer editable journal presets, font checks and a final-size preview. Export PDF, SVG, PNG and TIFF. An 85 mm panel at 600 dpi must be 2,008 pixels wide after rounding. Check font substitution and cut-off labels before export.

## 6.1. Graph pages and Plot Details

E3 owns the canvas, series model and export. E5 owns selection handoff and inspector navigation. Deliver basic plotting in sprint 5, interactive pages in sprint 6 and publication checks in sprint 10.

| ID | Required interaction | Acceptance test |
| --- | --- | --- |
| GR01 | Open Graph1 from the explorer. Offer multiple page tabs, add, rename, maximize and restore. Place a white page on a gray canvas with millimeter rulers, layer indicator, fit and zoom. | Open three pages with different scales. Rename the second and restore the window. Page size and active layer persist. Zoom never changes output dimensions. |
| GR02 | Object Manager lists layers, series, errors, legend and annotations. Select from the tree, curve or legend to open Plot Details. Toggle individual series visibility. | Hide Gel C in Graph2. Graph1, its source columns and all calculations stay unchanged. Restore the series without losing the assigned style. |
| GR03 | Offer pointer, pan, data reader, crosshair, region select, text, grid and legend controls. Start with the sheet dock closed. Open it on a point lookup. | Read 50% on Gel B and highlight D6. Select the row to return to that point. Resolve overlap with a series chooser. Closing the dock restores the full page. |
| GR04 | Supply line, scatter, line + symbol, column, step and spline shortcuts. Plot Details controls color, width, solid, dash or dot, marker size, hollow fill and circle, square, triangle or diamond. | Switch connection style while preserving marker edits. A spline changes only the drawing. The peak, area and point reader use the underlying observations. |
| GR05 | Axes and Error tabs control titles, units, font, ticks, grid, legend, bar width and band visibility. Offer SD, SE, CI or none only with valid inputs. | SD needs a confirmed source. Derive SE only with known replicate counts. Require a level and valid bounds or an explicit interval method for CI. Hiding errors keeps the pairing. |
| GR06 | From a selection open Fit, Integrate or Peaks with the highlighted range. Show inclusion rules. Provide 85 mm, 180 mm and custom page widths, including 120 mm. | Verify the selection in Analysis. An exclusion requires a reason. Export all F07 formats and check physical size, legend position, embedded fonts and clipping after refresh. |

**Interaction rule.** The renderer may simplify a trace while dragging. Resolve hits against original row IDs and visibly distinguish a selected point from an excluded observation.

## 7. Linked results and revision approval

**G1 Pilot. Impact viewer.** Open “Used in” on a row, column, exclusion mask, fit or result. Group uses by figure, table cell, caption and sentence. Select a use to inspect the exact input revision and included rows. Record who excluded an observation and why. Ordinary typed numbers remain unlinked.

### How a change moves through the project

| State | Required behavior |
| --- | --- |
| R01 Current | A value, plot and table refer to an approved calculation revision. Select any linked value to open its inputs, units, precision and history. |
| R02 Out of date | A source, formula, exclusion or fit setting changes. Mark dependent objects. Leave unrelated results alone. Keep the last approved paper available. |
| R03 Computing | Run only affected operations. Tag each job with its input revision. Ignore a late result if newer inputs exist. Make cancellation visible. |
| R04 Review | Show before and after values, changed units, affected captions and a visual figure comparison. List removed, failed or missing references. |
| R05 Approved | Accept a consistent set of related outputs together. Write a new snapshot. Preserve edits outside generated files and remember who approved the change. |
| R06 Blocked | If a dependency is missing, a fit fails or a generated file was edited externally, show the exact conflict. Offer repair, compare, retry or restore. |

### Publication rules

The pilot covers registered links in the starter project. Beta scans all supported chapters and reports ambiguous or detached links. Allow an explicitly marked draft during review. Block final export when a referenced result is stale, a citation is unresolved or an asset is missing. Allow export of a named, previously approved snapshot.

**Interpretation stays with the author.** If an estimated effect changes sign, flag every paragraph containing the linked value. Show a review task for each claim. Never silently change “increases” to “decreases.”

**Rollback test.** Terminate the process between writing a new figure and publishing its table. On restart, exactly one complete approved revision must be visible. Keep unapproved data available for retry. Undo an exclusion without changing unrelated plots.

## 8. Writing and submission

LaTeX source remains the editable manuscript in version 1. A researcher can start with an article or thesis template or open an existing project and choose its main file. The editor distinguishes author-owned files from generated results.

| ID and stage | Requirement | Acceptance test |
| --- | --- | --- |
| W01 Pilot | Edit LaTeX with line numbers, completion, outline, search, keyboard shortcuts, syntax highlighting and a PDF pane. | Open a multi-file paper, change a section and jump from a compilation error to its source line. Retain the last good PDF on failure. |
| W02 Beta | Preview equations and insert named results, figures, tables and citations. Insert approved G3 cells. Keep labels, numbering, cross-references and bibliography stable. | Renaming a graph leaves its links intact. A removed label produces a diagnostic with every place it is used. |
| G4 Optional beta | Use SyncTeX to navigate between the PDF and source for supported builds. Resolve generated figures and values to their underlying analysis through result IDs. | Jump to the right chapter and recipe. Offer multiple matching uses for ambiguous links. Disable direct jumps for stale or missing maps and show source search instead. |
| W03 Beta | Compile locally with a bundled offline starter set. Support a user’s installed TeX Live toolchain as a separate compatibility mode. | With networking disabled, build the bundled paper and its bibliography. List missing packages, required engine and recovery options for unsupported templates. |
| W04 Beta | Import and export Overleaf-compatible ZIPs. Preserve relative paths, external style files, included chapters and unfamiliar commands. | Edit prose outside the app, refresh the generated folder and compile again. Report unsupported commands or missing files. No silent source rewrites. |
| W05 V1 | Run G5 before marking a package verified. Export a clean PDF, source ZIP, individual figure files and a revision PDF comparing two snapshots. | Check a revision containing prose and numeric edits. Include a separate changed-figure list. If the comparison fails, show the reason and both originals. |

### Visual editing and alternative formats

**W06 Later.** Add a visual editor for a documented subset of sections, prose, equations, tables, citations and figures. Preserve unsupported LaTeX as locked source blocks. Enable switching only when a round-trip test succeeds. Offer Typst as a separate authoring mode. Add DOCX review export with a list of unsupported features. Never promise lossless conversion among all formats.

## 8.1. Manuscript editor and preview

E4 owns files, build state and preview. E5 owns layout, keyboard behavior and insert actions. Match the familiar Overleaf workflow within the Lattice window. The prototype’s formatted preview exercises the layout. Only a successful compiler run can produce an approved PDF.

| ID | Required interaction | Acceptance test |
| --- | --- | --- |
| MS01 | Show project files and document outline at left. Open main.tex, chapters, references and generated assets. Keep the code editor and PDF side by side with a draggable divider. | Select a section in another file. Toggle source only, preview only and split view. Restore cursor, scroll, zoom and divider. Explain read-only generated files and open their source object. |
| MS02 | Code Editor supports line numbers, highlighting, search, completion, undo and toolbar commands for bold, italic, section and equation. Keep ordinary LaTeX editable. | Format selected words in an included chapter. Undo once. Save, reopen and compare the surrounding text, comments and unknown commands byte for byte. |
| MS03 | Recompile with a button or Ctrl+Enter. Offer optional automatic builds after an idle interval. Show progress, errors, warnings and source links. PDF controls include page, zoom, fit, print and save. | Start two builds, finish the older one last and reject its result. On syntax error keep the last good PDF with a stale label. Jump to the error and recompile offline. |
| MS04 | Insert an approved graph, table, result or citation at the saved caret. Show the source, revision, label and generated path before insertion. Offer source and main.tex downloads. | Insert twice, rename the figure and revise the data. Both uses resolve correctly. Warn if a standalone file needs other assets and offer the complete W04 ZIP. |
| MS05 | Place two directional sync controls at the split. Source to PDF and PDF to source use the current SyncTeX map. Offer Used in for linked outputs. | Verify both directions in a multi-file paper. A stale preview disables direct navigation. Offer source search and a rebuild. Enable only supported combinations under G4. |
| MS06 | The Visual Editor switch is a later W06 feature. Start with ordinary prose, headings and inline formatting. Preserve unsupported structures as locked blocks. | Switch twice on a corpus with macros, equations and citations. Compare source and compiled output. If preservation fails, retain the original and open Code Editor with a reason. |

**Delivery.** Sprint 7 delivers MS01–02 and manual starter builds. Sprint 8 proves offline output. Sprints 11–12 add insertion, automatic builds and eligible navigation. Sprints 14–15 verify submission. MS06 depends on the separate writing expansion.

## 9. Reference library and reading

Support a local library without an account. Keep Zotero as the library of record for users who already rely on it. Store an explicit snapshot of the entries cited by each project. Keep cited records usable without the original account.

| ID and stage | Requirement | Acceptance test |
| --- | --- | --- |
| B01 Beta | Read a selected Zotero collection through its [local API](https://www.zotero.org/support/dev/web_api/v3/local_api) when enabled. Import and export BibTeX, BibLaTeX and RIS. | Disconnect Zotero and reopen the paper. Keep citations usable. Preserve the original import and report unsupported fields. |
| B02 Beta | Keep one designated bibliography and a stable mapping from each source ID to its citation key. Preview additions and merges. | Import two entries sharing a key. Detect the collision, preserve cited keys and resolve the second entry explicitly. Refresh twice. A changed key or removal upstream keeps the cited entry until explicitly resolved. |
| B03 V1 | Drag in a PDF, enter a DOI or edit a record manually. Offer [Crossref metadata](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) on request. Flag duplicate DOI or similar title, author and year. | Show field differences and provenance before merging. Keep attachment and note links. Permit undo. A network failure leaves an editable record. |
| B04 V1 | Search titles, authors, abstracts, tags and collection names. Insert citations from the editor. Preview IEEE, APA, Harvard and Vancouver styles. | Test books, articles, conference papers and non-Latin names. Distinguish a style preview from the journal template’s final bibliography. |
| B05 Later | Add PDF reading, highlights, comments, linked notes, annotation filters and full-text passage search. | Search across documents, jump to the exact page and cite the item. Show when a scanned page lacks indexed text. Keep user notes distinct from quotations. |
| G6 Later | Cite a highlight from the reader in LaTeX. Preview the quotation, key and editable printed page label. Keep a private link to the annotation. | PDF page 12 is printed as page 7. Cite page 7, reopen the highlight on page 12 and exclude notes and internal links from the ZIP. |
| G7 Later | Offer a dated retraction check by DOI. Show a warning at citation and submission. Record an acknowledgement when a retracted work is cited deliberately. | Distinguish retracted, no recorded match and unchecked. A timeout or missing identifier stays unchecked. Retain the last dated result separately. |

### Privacy and synchronization

[Zotero notes](https://www.zotero.org/support/pdf_reader) already link back to source pages. Preserve supported links when importing. Do not access its private database directly. Keep attachments local. Show every shared file. Submission packages exclude private notes and library PDFs.

## 9.1. Library, item details and citations

E5 builds the three-pane layout in sprint 10. E4 connects citation data in sprint 11. Sprint 14 completes local editing and privacy checks. Keep the Zotero-style navigation and compact macOS styling. The sample library of 22 records is a test fixture.

| ID | Required interaction | Acceptance test |
| --- | --- | --- |
| LB01 | At left show My Library, nested collections with counts, Cited in paper, Uncited, Unfiled Items, Trash and colored tag filters. Create folders, rename them and assign a record to several collections. | Remove an item from one collection. Retain it in the others. Trash and restore an uncited record with its tags and attachments. Recalculate counts after every action. |
| LB02 | Center a sortable list with configurable Title, Creator, Year, Publication and Key columns. Expand a record to show PDFs and notes. Support arrow navigation, quick search and clear filters. | Find a record by author, title, year, abstract, DOI, citation key, tag or note. Combine collection and tag filters. Clear search and preserve selection where possible. |
| LB03 | At right provide a shortcut rail and collapsible Info, Authors, DOI, Abstract, Attachments, Notes, Tags, Collections and Related sections. Edit metadata, add notes and link related items. | Select a new record after an edit. Save the change or explain the conflict. Reopen offline. Keep private notes searchable locally and absent from shared files. |
| LB04 | Offer New item, identifier lookup, PDF attachment, import, duplicate review and Copy citation. Let users confirm a match before applying external metadata. | Handle a missing PDF, failed lookup and duplicate DOI without dropping typed fields. Relink by confirmation. Only send an identifier on explicit request. |
| LB05 | Cite in main.tex returns to the saved insertion point. Show a preview and cited state. Remove citation identifies a specific use and previews the change. | Insert Sun2012 twice. Remove one use and retain the other. If no caret is available choose file and position. Cited status follows actual parsed uses after source edits. |
| LB06 | Protect stable keys on merge, refresh or trash. Offer a repair list when a citation cannot be resolved. Keep project bibliography entries separate from private library data. | Disconnect Zotero. Rebuild with the pinned entry. A missing attachment never breaks the bibliography. Block final export for an unresolved key and show its locations. |

**Reading boundary.** Version 1 can attach or open a local PDF. The integrated reader, full-text indexing, highlights and page-linked citations arrive in sprints 17–19. Retraction checks are optional and require the G7 safeguards.

## 10. Projects across people and devices

Keep a coauthor ZIP, a journal submission and a reproducibility archive distinct. Only the latter can include explicitly selected raw data.

### What each recipient receives

| ID and stage | Recipient | Delivery contract |
| --- | --- | --- |
| H01 Beta | Adviser editing in Overleaf | Source ZIP with the main file at the root, chapters, permitted style files, one bibliography, generated macros, tables and figures. No machine-specific paths. |
| H02 V1 | Journal editor | Clean PDF, marked revision when requested, publication figures, source package and a report of unresolved or changed items. |
| H03 V1 | Lab colleague | Optional reproducibility archive with selected raw inputs, exclusions, recipe versions, environment manifest and approved outputs. Review the file list first. |
| H04 V1 | Researcher on another PC | Portable project with checksums, relative paths and a relink dialog for excluded assets. Open a later schema read-only until a supported migration is available. |
| G5 V1 | Author preparing a submission | Freeze an approved snapshot and inspect the exact source ZIP. Unpack it in an empty restricted directory. Run an offline build without project or cache access. Tie the report to that ZIP and snapshot. |

**Verification status.** Reject broken paths, missing assets, private files, draft placeholders, unresolved references and stale results. List every detected issue with a repair action. Record compiler, package set and bibliography backend. Recheck after any change. A successful local build cannot guarantee publisher acceptance.

### Later collaboration requirements

**H05 Shared editing.** Give owners, editors, commenters and viewers separate rights. Add invitations, presence, threaded comments, mentions, suggestions, track changes, named history and restore. Reconnect two offline writers and merge text edits. Fork conflicting scientific settings for explicit review.

**H06 Hosting.** Provide self-hosting without per-seat product limits. Offer optional managed synchronization, encrypted transport, per-project access controls, audit history, quotas, backups and account export or deletion. Test revocation during an active session and recovery from a backup.

**H07 External tools.** Start with ZIP handoff. Later provide Git import, commit, comparison and conflict handling with an optional Overleaf Git connection where supported by the user’s plan. [Overleaf plan limits](https://docs.overleaf.com/getting-started/free-and-premium-plans/plan-limits) apply to its services. Test conflicting changes before enabling two-way editing.

## 11. Recommended technology stack

Use Tauri for local files and a reusable web interface. A bundled Python process keeps numerical work off the interface thread. This adds installer complexity but lets the team validate one implementation of each method.

| Layer | Recommended choice | Engineering reason and boundary |
| --- | --- | --- |
| Windows desktop | Tauri 2, Rust, React, TypeScript and Vite | Rust owns file access, job control, updates and project commits. React owns interaction. Package the worker as a [Tauri sidecar](https://v2.tauri.app/develop/sidecar/). Verify [WebView2](https://v2.tauri.app/reference/config/) availability offline. |
| Grid and storage | TanStack Table and TanStack Virtual, SQLite, Arrow and Parquet | Render a limited window of cells. Keep catalog and history in SQLite. Store source revisions and typed data separately. Transfer pages through Arrow. |
| Computation | Bundled CPython, [Polars](https://docs.pola.rs/user-guide/lazy/using/), NumPy, SciPy and statsmodels | Use lazy scans for large tables. Run [curve fitting](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.curve_fit.html?highlight=optimize+curve_fit) and statistical routines in one pinned worker. Avoid separate Rust and Python implementations of the same method. |
| Graph rendering | [Matplotlib](https://matplotlib.org/stable/users/explain/figure/backends.html) with Agg previews and PDF or SVG output | Reuse a declarative figure definition for all outputs. Overlay selection handles in the web view. Preview fewer points during a drag, then render at full fidelity. |
| Writing | [CodeMirror 6](https://codemirror.net/), Tectonic, optional TeX Live and [PDF.js](https://github.com/mozilla/pdf.js) | Keep plain source files. Run compilers in restricted processes. Index SyncTeX by build ID for G4. Add [ProseMirror](https://github.com/ProseMirror/prosemirror-model/blob/master/src/README.md) only for the tested visual subset. |
| References | Zotero API, [Citation.js](https://github.com/citation-js/citation-js), CSL styles and SQLite FTS5 | Normalize metadata for search while retaining original entries. Use the manuscript’s engine for final output. Keep G6 notes private and G7 lookups opt-in. |
| Shared service, later | [Yjs](https://docs.yjs.dev/), TypeScript, WebSockets, PostgreSQL and S3-compatible storage | Synchronize collaborative text independently from immutable scientific files. Make server-side authorization mandatory for each project. |

**Week 4 decision.** Measure worker startup, package size, canvas interaction and font fidelity on a clean PC. If preview redraw is slow, optimize the overlay and caching first. A second plotting engine adds a second output to validate.

## 12. Project format and execution

Use a documented folder format with stable identifiers. The project can be moved, inspected and backed up without a database service. An open project has one local writer in version 1.

| Location | Contents and ownership |
| --- | --- |
| project.json | Format version, project ID, active snapshot ID, file roles and supported engine versions. Pin compiler and package versions for G5. Store relative paths. Keep credentials outside the project. |
| data/ and recipes/ | Immutable source copies or explicit external references, typed Parquet revisions, row IDs, G2 mappings, units, exclusion reasons and versioned analysis definitions. |
| figures/ and results/ | Figure specifications, axis mappings, manual overrides, fit diagnostics, precision, warning flags and input revisions and G3 rows keyed by run and input ID. |
| paper/ | Author-owned main.tex and chapters. The app maintains a separate generated/ folder and a designated bibliography after user approval. |
| history/ and cache/ | Named manifests identify immutable objects. A local SQLite index and render cache are rebuildable. Exclude transient locks, logs and caches from portable archives. |

### Worker contract

**Request.** Send a versioned operation name, job ID, input revision IDs, validated parameters and an output staging directory over a private channel. Workers receive scoped file handles or checked paths. Keep large arrays out of JSON messages.

**Response.** Return progress, output references, method version, input fingerprint, diagnostics and a terminal status. Keep cancellations separate from failures. A late or duplicated job cannot advance the current revision.

**Commit.** Validate staged objects, write a complete immutable snapshot, then atomically replace the small current manifest. The manifest is authoritative. Rebuild an interrupted index from it. Derive exports from one selected snapshot. Use a consistent [SQLite checkpoint or backup](https://www.sqlite.org/wal.html) before copying any live database.

**Example.** A result named meanStrength defines \meanStrength in generated/results.tex. Insert the command in two locations with the author’s consent. Updating the generated definition changes both uses without searching the text for a matching number.

### Indexes and private records

Rebuild the G1 reverse index from recipe inputs and registered source links. Track the file, source span, object ID and revision for each use. Invalidate a G4 map when its PDF or source changes. Keep G6 annotations and G7 lookup history outside the submission tree. A project migration must preserve approved IDs and rebuild derived indexes.

## 12.1. Window, navigation and commands

E5 builds shared controls with the designer. E1 integrates native window behavior. Use the prototype’s macOS visual language on Windows 11. The first release remains a Windows application. Capture reference screens in sprint 1, build the shell in sprint 3 and test each milestone.

| ID | Required interaction | Acceptance test |
| --- | --- | --- |
| UX01 | Use a compact title bar, rounded controls, cool translucent side panes, soft separators and a blue selection accent. Prefer locally installed SF Pro Text, SF Pro Display and SF Mono. Bundle licensed Inter and Roboto Mono fallbacks. | On a clean Windows PC verify legibility without Apple fonts or network access. Use tabular digits, a distinct code face and a serif paper preview. Keep figure and document fonts independent. |
| UX02 | Provide minimize, close and zoom with the familiar three window controls and native Windows equivalents. Keep the project title, undo, redo, pending review count, export and inspector visible or in overflow. | Test snap, maximize, restore, keyboard close and reopen with a pending edit. Prompt on unsaved work if recovery is unavailable. Expose accessible names for every icon. |
| UX03 | Keep File, Edit, View, Worksheet, Plot, Analysis, Graph, Tools, Window and Help. Add action search with Ctrl+K, recent actions, history and a guide. Use platform modifier labels. | Run a command from menu, search and toolbar. Each reaches the same action, undo history and enabled state. Preserve manuscript editing shortcuts when the editor has focus. |
| UX04 | Use draggable splitters, collapsible inspectors and context panes. Keep revision, local save state, job status and zoom in the footer. Persist layout by project and workspace. | Test at 1440, 1024, 900 and 680 CSS pixels. Below 940 use drawers where needed. Below 690 stack panes. At 200% scaling retain primary actions and keyboard escape from drawers. |
| UX05 | Project Explorer opens books, graphs, reports, main.tex and references. Below it switch among Columns, Object Manager and Report Outline. Preserve separate Manuscript and Library sidebars. | Visit every workspace and return with focus, selection and local zoom intact. A deleted object opens a recovery choice. Menus explain disabled commands. |

**Design handoff.** Use shared tokens for font, spacing, color, focus, row height and panel width. Approve against light, high-contrast and reduced-transparency captures. Do not distribute proprietary fonts without redistribution rights.

## 12.2. Shared selection and review

The five screens need one model of the active project. E1 owns revision integrity. E5 owns visible state. The prototype’s browser storage, JavaScript calculations and formatted manuscript preview must be replaced by the production services in sections 11–12.

| Contract | Minimum data and behavior | Check at integration |
| --- | --- | --- |
| UI01 Selection | Carry project, snapshot, book, sheet, column, series and row IDs, originating view and selection token. A range states whether it follows a filter or a fixed ID list. | A graph click reveals the original row after a sort. The grid acknowledges the same token without emitting another selection loop. A filtered row offers Reveal. |
| UI02 Review | A draft records base revision, changed cells, formulas, masks, affected recipes, outputs and uses. Preview returns a candidate ID and diagnostics for each affected object. | Open Review from the toolbar or history. Compare values, units, graph, caption and prose. A second edit invalidates the previous preview. Rejection leaves an audit event. |
| UI03 Commit | Submit the candidate ID, expected base, author and decision. Check file fingerprints, lock dependencies and publish one complete approved snapshot. Keep author text outside generated ownership. | A changed chapter forces comparison. Double-clicking Apply creates one revision. On failure show the blocking object, retain the draft and offer retry. A restore creates a separate branch. |
| UI04 Build | Bind the main file, source digest, bibliography, assets, engine, diagnostics, PDF and optional sync map to a build ID and snapshot. | A result arriving after a newer build never replaces its preview. Print and export identify the source snapshot. A missing map offers text search. |
| UI05 Citation | Map record ID to source identity, project key, bibliography revision and all known file spans. Keep collection membership, attachment paths and personal notes local. | An item shared by two papers may use different pinned keys. Refresh one project without rewriting the other. Rebuild citation state after external source changes. |

### Order of implementation

Define versioned request and response examples in sprint 1. Use a small real project in sprint 2. In sprint 3 replace temporary selection and history state with the shared model. Hook up the four reports before review. Connect the manuscript and library only through stable IDs. Keep layout changes outside scientific history.

## 13. Safety, portability and open source

### Treat project files as untrusted

**S01.** On first open, show a file inventory. Disable automatic compilation, scripts and external requests. Reject unsafe archive paths, links outside the workspace, oversized expansion and untargeted filesystem access. Restrict web views with [Tauri capabilities](https://v2.tauri.app/security/capabilities/). Keep arbitrary shell commands out of browser code.

**S02.** Render imported LaTeX in a restricted temporary workspace with no network, limited resources and user cancellation. Disable shell escape. Use [Tectonic’s untrusted mode](https://tectonic-typesetting.github.io/book/latest/v2cli/compile.html) as an additional precaution. If isolation is unavailable, allow source inspection and refuse to run untrusted content.

**S03.** Package a [local TeX bundle](https://docs.rs/tectonic_bundles/latest/tectonic_bundles/) for supported templates. [Tectonic normally downloads files](https://tectonic-typesetting.github.io/en-US/). Test from a clean user profile with an empty cache and networking disabled. Surface missing assets before starting a build. Do not send a manuscript to a remote compiler as a fallback.

**S04.** Keep datasets, PDFs and project paths out of default logs. No analytics by default. Ask before contacting a provider. For G7, show the DOI and destination before lookup. Never send annotations, manuscript text or the entire library. Store credentials in the operating system vault. Sign release artifacts, verify updates and keep the last compatible installer.

### Distribution decisions

Propose Apache-2.0 for original application code, subject to maintainer approval. Publish the file schema, contribution guide, dependency inventory, reproducible build instructions and security reporting process. Keep data analysis, plotting, editing and export free.

Review the exact pinned versions of libraries, native binaries, fonts, styles, installers, example papers and templates. Check the [Tectonic license](https://github.com/tectonic-typesetting/tectonic/blob/master/LICENSE) and [LaTeX distribution terms](https://www.latex-project.org/get/) separately. Record notices, source obligations and redistribution rights before bundling each component.

**S05 Later.** Allow opt-in user scripts in a separate environment with an explicit trust prompt. Offer optional local AI assistance only after validation. Never transmit unpublished material by default, invent citations, change an approved result or publish a conclusion automatically.

### Release checks for restricted environments

Install the complete offline package on a clean machine. Exercise import, analysis, citations and PDF export under a standard user account. Verify that no step makes an external request. Repeat with a malformed archive, a full disk, an interrupted update and a G5 package containing a private file. Each failure must leave the last approved project readable.

If a font, journal template or package cannot be redistributed, offer a compatible starter template and explain how to select a local copy. Record substitutions in the export report so the author can approve them.

## 14. Quality and release thresholds

These are proposed engineering targets. Benchmark the first proof on a Windows 11 x64 laptop with four CPU cores, 16 GB RAM, integrated graphics and an SSD. Record the processor, OS, versions and fixture IDs. Revisit the targets once real lab files are available.

| Test | Target and measurement |
| --- | --- |
| Startup and grid | Over 30 runs, 95th-percentile cold start to a usable project picker within four seconds. First 1,000 rows of a local 100 MB CSV visible within three seconds. |
| Plot interaction | For a 100,000-point trace, 95th-percentile input-to-preview within 150 ms over 100 interactions. Show a full-resolution render after the gesture. |
| Large import | Open a numeric file with 1 million rows and 10 columns without freezing controls. Peak app and worker memory below 2 GB. Acknowledge cancellation within one second. |
| Writing | Recompile a 10-page starter paper with five figures and 50 citations in five seconds or less at the 95th percentile over 30 warm builds. |
| Numerical accuracy | Compare supported fits with [NIST reference data](https://www.nist.gov/itl/sed/products-services/statistical-reference-data-sets-strd) and independent fixtures. For well-conditioned reference cases, start with absolute error at most 1e-10 plus 1e-8 times the absolute reference value. Record method-specific exceptions. |
| Recovery | Interrupt 100 staged saves at varied write points. No mixed approved revisions. Recover the last durable version and at most five seconds of unsaved interactive edits under normal disk conditions. |
| Accessibility | Complete the core workflow by keyboard. Verify focus order, labels, non-color status cues, high contrast, screen reader announcements and 200% scaling. |

### Regression discipline

Use Rust unit tests, pytest numerical fixtures, Vitest for UI logic and Playwright for browser components. Exercise the installed Windows build separately. Compare figure dimensions and text positions as well as pixels. Run the applicable section 20 tests on each installed milestone. Test malformed imports, singular fits, non-English paths, missing fonts and locked files on every release candidate.

## 15. Team and first month

Plan for five full-time engineers and part-time support from a product designer, scientific reviewer and pilot coordinator. Confirm owners before kickoff.

| Lead | Owns | First deliverable |
| --- | --- | --- |
| E1 Platform | Tauri, Rust, local storage, history and installers | Open a project offline and recover its last committed state. |
| E2 Science | Data engine, computation, test fixtures and method documentation | Compute and verify the mean and linear regression in a packaged worker. |
| E3 Figures | Plot renderer, selection, layout and export | Produce a PDF plot and preserve a custom legend after data refresh. |
| E4 Authoring | LaTeX, PDF preview, citations and packaging | Compile a local starter manuscript with a generated number and figure. |
| E5 Experience | Grid, inspector, revision review, accessibility and end-to-end tests | Demonstrate import, before-and-after review and a coauthor edit. |

### Sprint 1, weeks 1–2

1. E5 and the pilot coordinator recruit two labs and six researchers. Observe a recent correction to a submitted or draft figure. Record time, manual edits and errors. Capture all five views and keyboard paths. Obtain permission for sanitized fixtures.
2. E1 creates the repository, contribution rules, issue templates, continuous integration and dependency locks. Define UI01–05 contracts, row, column, result and use IDs, supported systems and release criteria.
3. E2, E3 and E4 build a clean Windows test image. Test a bundled Python worker, Matplotlib output, Tectonic offline package set and portable ZIP separately.

### Sprint 2, weeks 3–4

4. E1 and E5 connect a single import, calculation, figure and manuscript field. Demonstrate the section 3 correction. Check section 3.1 reference values independently. Keep a second author’s edits and trace one generated value back to its rows.
5. All leads demonstrate it on a second PC. Measure rendering and startup. Record failures, installation footprint and scientific reviewer feedback. Approve the stack only if the files remain editable and the results are correct.
6. E1 coordinates estimates for G1–G5 using proof results. Review section 20. If needed, defer optional PDF navigation and extra chart types before moving a release date. Keep G6–G7 estimates separate.

## 15.1. Running the team backlog

Use Lattice_Development_Roadmap.xlsx alongside this document. The Milestones tab counts work by stage. Backlog contains 49 tasks through version 1 and 10 optional library tasks. UI checks links 40 interaction requirements to tasks or to the later visual editing workstream.

| Stage | Task IDs and weeks | Decision at the handoff |
| --- | --- | --- |
| Proof | 01A–02C, weeks 1–4 | E1 demonstrates offline regeneration on another PC. Approve the stack, capture limits and update estimates. |
| Lab pilot | 03A–08C, weeks 5–16 | E5 demonstrates safe edits, graph navigation, four reports and starter compilation. Apply section 16 before committing to batch work. |
| Private beta | 09A–13B, weeks 17–26 | E5 verifies a full correction, batch replay, citations and coauthor handoff. E1 records the support matrix and revised scope. |
| Version 1 | 14A–16C, weeks 27–32 | E4 proves a clean offline rebuild. E1 collects sign-offs. The product owner applies section 19 and records the launch decision. |
| Optional reader | 17A–21B, weeks 33–42 | Approve separately. E4 demonstrates printed-page citations and notice handling. E5 verifies privacy and regression evidence. |

### From an assigned task to a tested release

1. Filter Backlog by sprint. Assign each task to a named person under its technical lead. “After tasks” lists prerequisites for completing the work. Independent preparation can run in parallel.
2. At kickoff, run 01A–01D together. Use one consented lab example alongside the synthetic fixtures. Do not commit participants’ private files to the public repository.
3. For each change, link the code review, build ID and repeatable test in Evidence. Include a screenshot or short recording for visible changes. For a numerical change attach the expected and observed values and reviewer decision.
4. In UI checks, record the installed build and test outcome. Leave unimplemented features untested. For a blocked task record the reason, next action and owner. Reopen the task if a later build breaks its acceptance test.
5. Review the installed build at every sprint boundary. Completed task counts measure implementation progress. A failed scientific, recovery, privacy or submission check still blocks the corresponding release.

## 16. Roadmap to the lab pilot

Each two-week sprint ends with an installed build, a recorded demonstration and a repeatable test. The first engineer listed owns the handoff. Other leads work in parallel on the stated dependencies.

| Sprint and lead | Steps in order | Exit demonstration |
| --- | --- | --- |
| 3. Weeks 5–6 E1, E5 | Build P01, schema migrations, stable IDs, file roles, snapshots and UX01–05. Wire UI01 selection. Add a reverse index from results to registered uses. | Move a project between drives. Interrupt a save, reopen it and rebuild the same set of links from the manifest. |
| 4. Weeks 7–8 E2, E5, E3 | Implement D01–D03 and WS01–06. Add unit checks, filters, formulas, undo and the G2 mapping preview. Save confirmed pairs by column ID. | Import matching CSV and XLSX fixtures. Reorder columns. Preserve the confirmed pair and flag missing columns or incompatible units. |
| 5. Weeks 9–10 E2, E3, E1 | Build N01–02, N07–08, AN02–05 and F01. Render G2 error bars. Record each result’s inputs, exclusions and figure dependencies for G1. | Check all four reports against 3.1. Show interval levels and reject ambiguous uncertainty. Trace a mean line to the included samples. |
| 6. Weeks 11–12 E3, E5, E1, E2 | Connect GR01–06, F02–04, themes, panels and AN01–06. Connect G1 to the grid and figure inspector. Add exclusion reasons, preview and undo. | Exclude 16 MPa and preview 12.0 MPa. Restore the point. Verify all four panels retain their labels, alignment and shared scales. |
| 7. Weeks 13–14 E1, E4, E5 | Connect W01, MS01–03, UI02–04 and R01–06. Index generated macros, tables and captions for G1. Protect external edits. E4 tests SyncTeX support for G4 separately. | Run sections 3 and 3.1 with a preset citation. Crash during approval. Record tested compiler pairs. Defer unproven PDF jumps. |
| 8. Weeks 15–16 E5, all leads | Add basic replay of one linear recipe, local PDF output and S01–S03 checks. Test G1, G2 and keyboard navigation in two labs. | Each researcher reviews a correction, explains the error bars and hands off the approved result. Preserve failed cases for regression tests. |

### Pilot decision

Proceed when at least four of six researchers can update a figure and two linked manuscript values unaided. Require zero undetected wrong values and zero lost edits. Repair failures before extending batch support. If linked prose sees little use, retain LaTeX export and prioritize figure reuse.

## 17. Roadmap to private beta

Freeze the beta schema after pilot review. Route later changes through migrations. E2 compares results before and after each numerical dependency update. E4 finishes packaging the starter toolchain while the science team finishes batch replay.

| Sprint and lead | Steps in order | Exit demonstration |
| --- | --- | --- |
| 9. Weeks 17–18 E2, E5 | Extend pilot replay to D04 and N04. Assign one run ID per job and one row per file or series. Build G3 with status, units, uncertainty and retry. Add N03 models behind scientific review. | Run 20 inputs with one invalid file. Retain 19 successes, retry only the failure and compare each row with an independent run. Test cancellation and nonconvergence. |
| 10. Weeks 19–20 E3, E1, E5, E2 | Complete F07 and F05. E5 builds LB01–03. Test secondary axes and 2D charts. Pin export dimensions, font rules and overrides. E2 finishes reference comparisons for N03. | Compare vector and TIFF output on two clean PCs. Check 85 mm at 600 dpi gives 2,008 pixels. Log font substitutions and verify labels survive a refresh. |
| 11. Weeks 21–22 E4, E5 | Connect B01–02, LB05–06, UI05 and MS04. Import a chosen Zotero collection, resolve duplicate keys, insert citations and retain cited items during refresh. Connect approved G3 cells to W02. | Refresh a group collection twice, remove a cited item upstream and change a key. Compile offline with the original citation. A failed batch row cannot be inserted. |
| 12. Weeks 23–24 E4, E1 | Complete W02–04, MS03–05 and H01. Validate all chapters with G1. Create the G5 file manifest and isolated build harness. Connect G4 only for proven compiler combinations. | Repeat 3.1 with a live citation. Exchange a ZIP with an Overleaf user. Keep edited chapters intact. Test direct, ambiguous and stale PDF jumps. Record the package environment. |
| 13. Weeks 25–26 E5, all leads | Install the private beta in three labs. Start the 12-person comparison in section 19. Collect timing, failed steps and scientific defects. Publish the support matrix. | Run G1–G3 and any enabled G4 cases with user files. Record who can complete both revisions. Assign owners to every open defect and repeat-use follow-up. |

### Beta decision

Block expansion of the trial on any unresolved wrong value, data loss or private-file leak. Disable G4 for unproven combinations. Provide “Used in” and source search for everyone. If N03 validation slips, keep the affected model disabled and document the revised scope.

## 17.1. Submission and release

Start with the exact ZIP a recipient will receive. A successful compile in the author’s working folder cannot qualify that ZIP for a verified export.

| Sprint and lead | Steps in order | Exit demonstration |
| --- | --- | --- |
| 14. Weeks 27–28 E4, E5, E1 | Complete LB01–06, W05 and B03–04. Implement G5 checks for required files, private assets, unsupported paths, outdated links and unresolved citations. Generate a repair list. | Remove the bibliography and break a figure path in one ZIP. Report both faults together. Catch an injected private note. Produce a clean PDF and a marked revision after repair. |
| 15. Weeks 29–30 E1, E2, E3, E4 | Complete H02–H04. Run G5 from an empty restricted directory. Check the compiler, package versions and bibliography backend. Restore an archive and benchmark the installed build. | Disconnect the network, original project and Zotero. Rebuild the repaired ZIP. Change a single file and invalidate verification. Restore a prior submission independently. |
| 16. Weeks 31–32 E1, all leads | Resolve release blockers. Verify S01–S04 and section 20. Collect 30-day beta outcomes. Sign the installer, test the offline bundle and publish onboarding, limitations and recovery instructions. | Apply section 19. The science reviewer signs numerical fixtures. E4 signs export evidence. E1 signs recovery and isolation. Defer launch if any required check fails. |

### Submission states

**Blocked.** Stop on an unsafe path, private content, unresolved citation, missing asset or stale linked result. Report the affected file or linked use and provide an action. Never distribute leaked content, even as a draft.

**Unverified.** If the required compiler or isolation is unavailable, allow inspection and a clearly labeled safe source handoff. Do not claim a verified submission. Keep drafts and approved snapshots distinct.

**Verified locally.** Save the snapshot ID, ZIP digest, toolchain and sanitized diagnostics outside the package. A changed ZIP requires another check. The result describes one local build.

### Capacity rule

Re-estimate after weeks 4, 16 and 26. Defer unproven G4 paths, optional chart types and live file watching first. If required work still exceeds capacity, move the date and communicate the revised plan. Never waive the G1, G2, G3 or G5 tests to meet week 32.

## 18. Library expansion after version 1

Plan five additional two-week sprints for B05, G6 and G7 if the team proceeds immediately after v1. These are estimates for a separate release. Start only after the core workflow is stable and pilot users confirm the need.

| Sprint and lead | Steps in order | Exit demonstration |
| --- | --- | --- |
| 17. Weeks 33–34 E4, E1 | Extend B05 with private attachments, PDF reading, an annotation store and full-text indexing. Separate quoted passages from notes. | Move an attachment and relink it. Search for a passage and identify scans that lack indexed text. Confirm no private file enters H01 or H02. |
| 18. Weeks 35–36 E4, E5 | Add highlight comments, annotation tags and filters. Save an anchor, document fingerprint, printed page label and physical PDF index. Build G6 preview. | Select a highlight on PDF page 12 labeled 7. Show page 7 in the citation. Allow manual correction for missing or nonnumeric labels. |
| 19. Weeks 37–38 E5, E4 | Insert a G6 citation and optional quotation through W02. Preserve the B02 key, add a private return link and handle changed source editions. | Reopen the exact highlight. Replace the document and require confirmation before relinking. Compile the paper without access to the private library. |
| 20. Weeks 39–40 E1, E4 | Review notice data terms, access and freshness. Build G7 against dated local fixtures first. Add an opt-in DOI lookup or an approved local dataset. | Match a retraction and an unrelated DOI. Simulate an outage and a missing identifier. A failed check stays unchecked. Verify zero external calls when disabled. |
| 21. Weeks 41–42 E4, E5, E1 | Add G7 alerts at citation and submission. Save notice links, check dates and deliberate acknowledgements. Repeat all G5–G7 privacy and export tests. | Acknowledge an intentional citation of retracted work. Keep the warning visible. A changed notice prompts review again. Verify that notes and lookup history stay local. |

### Release decision

Require a correct locator and a usable return link for every supported G6 fixture. Never guess a page after a document replacement. For G7, show the source and date of the last successful check. “No recorded match” describes that source only. Keep the offline workflow usable if checks are disabled.

## 18.1. Further expansion and compatibility

Use section 18 for the first library release. Choose the next workstream from observed pilot needs. Estimates below assume one major expansion at a time and exclude scientific review delays. Each new workstream needs its own scope estimate and a named reviewer.

| Workstream | Proposed sequence | Conditions for release |
| --- | --- | --- |
| A. Advanced analysis, 8–12 weeks | Implement N05 and N06 in small method families. Add F06 only for requested plot types. Introduce optional scripting with S05 controls. | Reference comparisons pass for each method. Include known failures, tested domains, assumptions and worked examples. |
| B. Library, 10 weeks | Follow sprints 17–21 for B05, G6 and G7. This row refers to the same ten weeks. | Users can find and cite a passage without uploading their library. A failed retraction lookup never implies clearance. |
| C. Writing, 10–16 weeks | Implement W06 and H07. Start with structured rich text and a LaTeX subset. Test Typst and Word export independently. | A round trip preserves unsupported commands, equations and citations or stops before any destructive conversion. |
| D. Collaboration, 12–20 weeks | Implement H05 and H06. Introduce shared editing, comments and review before managed storage or a browser edition. | Conflict, role, revocation, restore, offline reconnect and operating-cost tests pass. |

### Compatibility work that needs its own proof

**M01.** Begin with CSV, XLSX, BibTeX and LaTeX interchange. Investigate the [liborigin reader](https://github.com/gerlachs/liborigin) using authorized legacy OPJ files. Assess OPJU and LabPlot project import separately. Check worksheet values, styles, units, fits and formulas individually. Emit a conversion report for every unsupported object.

**M02.** Test macOS and Linux packaging after the Windows edition stabilizes. Recheck fonts, drag selection, file paths, render output, workers and offline installation on each platform. Maintain an explicit compatibility matrix by version. Avoid promising full project conversion or a browser replica until the relevant tests pass.

## 19. Launch decision and operating plan

### Measure adoption with real revisions

Recruit 12 researchers from at least three labs for beta. Give each person two similar correction tasks, one in their existing workflow and one in the app. Alternate the order. Use a fixed answer key and record dropped edits, wrong values, unresolved citations and completion time.

| Decision | Proposed target | If the team misses it |
| --- | --- | --- |
| Ease of use | At least 9 of 12 finish the full correction and export unaided within 15 minutes. | Observe failed steps. Simplify selection, mapping or handoff before adding features. |
| Time saved | Median paired time saving of at least 30% among participants who finish both tasks, using (old time − new time) / old time. Report the paired sample and failures. | Time each stage. Fix the slowest repeated step. Avoid broad adoption claims. |
| Repeat use | At least 6 of 12 use the app on a second dataset within 30 days of beta entry. | Interview nonreturning users. Separate occasional need from a workflow that failed. |
| Trust | No missed stale values, silent citation changes, mixed revisions, leaked private files, lost edits or false verification reports. | Block release, preserve the failing fixture and rerun the affected test family after repair. |

### Release checklist

1. E5 attaches the section 20 results. The science lead and reviewer sign off the results, methods, numerical tolerances and known exclusions. The platform lead verifies migration, backup, isolation, signed packages and uninstall behavior.
2. The product owner publishes benchmark conditions, supported templates and file formats, notices, sample project, recovery guide and support channel. Confirm an offline install with no existing developer tools.
3. Release to a small group first. Pause distribution on any reproducible corruption or incorrect-result report. Preserve project snapshots, publish recovery guidance and make the previous compatible build available.

**Decision owner.** The product owner records the decision and any postponed items. Treat missing 30-day observations as pending. Complete the full observation window before declaring the repeat-use target met. Any trust failure blocks release regardless of speed.

**Next investment.** If users repeatedly adopt figure updates but keep their preferred editors, continue improving that integration. Fund live collaboration only when lab trials show that file handoff is the main remaining obstacle.

## 20. Acceptance tests for the seven changes

E5 runs the regression suite at each milestone. Leads record the build, fixture, expected and observed behavior, outcome and issue link. Keep the last passing snapshot.

| Gate and lead | Fixture and procedure | Required evidence |
| --- | --- | --- |
| G1 Impact Pilot E1 | D03, F02, R01–R06. Exclude 16 MPa with a reason. Inspect the chart, table, caption and sentence in both directions. Edit the sentence externally. | Mean falls from 13 to 12 MPa. Count falls from 4 to 3. No change to the approved paper until acceptance. Undo restores IDs and coauthor edits. An unrelated figure stays unchanged. |
| G2 Errors Pilot E2 | D01, N01, F01. Use a standard error series and a separate 95% interval. Swap column order. Introduce an incompatible unit and an unlabeled error type. | Keep the correct pairing and level. Require review of both invalid cases. Save the confirmed meaning and unit in the reopened project. |
| G3 Batch Beta E2 | D04, N04, W02. Mix 19 valid and one invalid input. Repair and retry the invalid one. Compare each result with a standalone run. | Exactly 20 rows before and after retry. Preserve prior successes. Keep each unit, sample count and recipe link. Only approved results can enter the paper. |
| G4 PDF Optional E4 | W01–W02, R01. Test two chapters, a repeated macro and a generated figure. Remove the map and edit the source after compiling. | Correct bidirectional jumps on supported inputs. Offer choices or search on ambiguity. No guessed jump. Disable unsupported combinations. |
| G5 ZIP V1 E1 | W03–W05, H01–H03, S02. Remove two assets and add a private note. Repair the export, then compile offline on a clean PC. | Detect all faults. Record the exact archive and environment. Only the repaired ZIP earns local verification. Replacing a file invalidates it. |
| G6 Passage Later E4 | B04–B05, W02. Cite printed page 7 from PDF page 12. Reopen the source, inspect the ZIP and replace the PDF with another edition. | Preserve the key and locator. Keep the annotation private. A changed edition prompts review before relinking. |
| G7 Alerts Later E1 | B03, H02, S04. Test a known retraction, unmatched DOI, offline lookup and missing DOI. Acknowledge an intentional citation. | Show notice source, date and status. Distinguish unchecked from no recorded match. Keep acknowledgement local and review any updated notice. |

### Reading the decision tables

Sections 21–24 map 48 selected capabilities from the December 2026 review. G1–G7 refer to the requirements above. Keep retains the existing schedule. Integrate uses an existing tool. Explore requires user validation. Defer leaves the item outside v1. The links document product behavior. The actions are team recommendations.

## 21. OriginPro feature decisions

[OriginPro 2027](https://www.originlab.com/index.aspx?go=COMPANY%2FNEWSANDEVENTS%2FPRESSROOM&pid=5497)   /   E2 and E3. Preserve manual styling and the approved state first. Validate advanced models with specialist users and known answers before expanding the numerical library.

| Capability and source | Decision | Action for the team |
| --- | --- | --- |
| [Refresh inputs](https://docs.originlab.com/origin-help/data-connector/) | Explore | Watch folders after manual refresh works. Stage new data for approval. (D03, D04) |
| [Point masks](https://docs.originlab.com/origin-help/mask-data/) | G1 | Show excluded points and reasons. Link the sample count to the paper. (D03, F02) |
| [Region statistics](https://docs.originlab.com/origin-help/gadget-statistics/) | Keep | Check that statistics use original rows even when the preview draws fewer points. (F02) |
| [Recalculation](https://docs.originlab.com/origin-help/analydialog-recalculate/) | G1 | List every use of a result before approving the change. (R01–R06) |
| [Batch summaries](https://docs.originlab.com/origin-help/analysis-templates/) | G3 | Create one row per input with values, units, uncertainty and failure status. (D04, N04) |
| [Global fits](https://docs.originlab.com/origin-help/globalfitting-param-sharing/) | Explore | Distinguish shared and individual parameters. Validate against known curves. (N03, N04) |
| [Fit diagnostics](https://www.originlab.com/productcomparison) | Explore | Separate measurement error from weights and document ranking criteria. (N02, N03) |
| [Peak analysis](https://www.originlab.com/productcomparison) | Keep | Show observed maxima first (N08). Validate baseline correction and advanced fitting separately with a spectroscopy lab. (N06) |
| [Test annotations](https://www.originlab.com/index.aspx?go=COMPANY%2FNEWSANDEVENTS%2FPRESSROOM&pid=5497) | Explore | Bind significance brackets to the group pair, method and correction. Mark stale results. (N05, F01) |
| [Project notes](https://www.originlab.com/index.aspx?go=COMPANY%2FNEWSANDEVENTS%2FPRESSROOM&pid=5497) | Explore | Attach a note to an analysis or figure. Exclude private notes from submission files. (P01, R04) |
| [Office integration](https://docs.originlab.com/tutorials/paste-embed-graph-otherapp/) | Defer | Offer vector exports first. Measure demand for editable Office objects. (H01, W06) |
| [Advanced statistics](https://www.originlab.com/productcomparison) | Defer | Require a specialist reviewer and real validation datasets before selecting a field. (N05) |

## 22. LabPlot feature decisions

[LabPlot 3.0.0](https://download.kde.org/stable/labplot/)   /   E2 and E3. Keep the first release focused on reproducible file snapshots. A new instrument format needs a real fixture, a documented mapping and a repeatable import test.

| Capability and source | Decision | Action for the team |
| --- | --- | --- |
| [Error columns](https://github.com/KDE/labplot/blob/master/ChangeLog) | G2 | Suggest compatible uncertainty columns and confirm their scientific meaning. (D01, F01) |
| [Where a column is used](https://github.com/KDE/labplot/blob/master/ChangeLog) | G1 | Extend that list to individual figures, sentences, captions and table cells. (R01–R06) |
| [Multi-curve analysis](https://github.com/KDE/labplot/blob/master/ChangeLog) | G3 | Run one recipe on several curves. Keep a separate result for each. (N04, R03) |
| [Scientific file formats](https://github.com/KDE/labplot/blob/master/ChangeLog) | Explore | Expose Parquet and Arrow imports. Internal Parquet storage alone does not provide an import screen. (D01, D04) |
| [Live data](https://docs.labplot.org/en/import_export/import_live_data.html) | Defer | Support snapshots first. Validate capture against a real instrument before adding streams. (D03) |
| [Graph digitization](https://docs.labplot.org/en/data_extractor.html) | Explore | Preserve calibration and the original image. Clearly label extracted values as estimates. (D01, F02) |
| [Custom functions](https://github.com/KDE/labplot/blob/master/ChangeLog) | Explore | Use a restricted expression editor. Add uncertainty controls and reference cases. (N03, S05) |
| [Statistical tests](https://github.com/KDE/labplot/blob/master/ChangeLog) | Keep | Validate unequal variance, pairing and missing values before expanding the menu. (N05) |
| [Time series](https://github.com/KDE/labplot/blob/master/ChangeLog) | Defer | Retain smoothing in the roadmap. Ask whether labs need seasonal decomposition. (N06) |
| [Insets and navigation](https://github.com/KDE/labplot/blob/master/ChangeLog) | Explore | Bind the inset to a selection. Preserve layout and keep view history independent of edits. (F02, F04) |
| [Command line](https://github.com/KDE/labplot/blob/master/ChangeLog) | Explore | Offer one command to rebuild an approved snapshot and compare numerical outputs. (N04, H03) |
| [Notebook integration](https://labplot.org/pages/features/) | Defer | Accept a versioned snapshot before supporting live code execution. (S05) |

## 23. Overleaf feature decisions

[Overleaf hosted](https://www.overleaf.com/user/subscription/plans)   /   E4 and E1. Test handoff with an adviser using an ordinary project ZIP. Use the source file as the shared document and treat each hosted integration as an optional capability.

| Capability and source | Decision | Action for the team |
| --- | --- | --- |
| [PDF navigation](https://docs.overleaf.com/navigating-in-the-editor/working-with-the-pdf-viewer/moving-between-the-editor-and-pdf) | G4 | Extend jumps from generated figures to their recipes. Offer choices for ambiguous locations. (W01, W02) |
| [Compile modes](https://docs.overleaf.com/getting-started/recompiling-your-project) | Explore | Support manual and automatic builds. Explore quick drafts. Block submission of a draft missing figures. (W01, W03) |
| [Build environment](https://docs.overleaf.com/getting-started/recompiling-your-project/selecting-a-tex-live-version-and-latex-compiler) | G5 | Record toolchain and package versions in the snapshot. Warn before switching engines. (W03, H03) |
| [arXiv packages](https://docs.overleaf.com/troubleshooting-and-support/checklist-for-arxiv-submissions) | G5 | Test the submission ZIP in a clean directory and report missing or unexpected files. (H02, W05) |
| [Shared files](https://docs.overleaf.com/managing-projects-and-files/adding-files-to-a-project/sharing-files-across-projects) | Explore | Allow shared templates with pinned versions and a comparison before updates. (H01, H04) |
| [Zotero integration](https://docs.overleaf.com/integrations-and-add-ons/reference-manager-integrations/zotero) | Keep | Retain cited entries if the source collection changes. Ask before removing a key from a paper. (B01, B02) |
| [Collaborative review](https://docs.overleaf.com/collaborating/collaborating-in-overleaf) | Keep | Prioritize comments and suggestions over chat. Keep approval of numerical changes separate. (H05) |
| [History and restore](https://www.overleaf.com/blog/turn-back-time-with-restore-version-with-comments-and-tracked-changes) | Explore | Preserve review discussions with submissions. Restore into a separate branch. (P01, H05) |
| [Word count](https://docs.overleaf.com/writing-and-editing/using-word-count) | Explore | Display section totals and counting rules for each journal profile. (W05, H02) |
| [Accessible documents](https://docs.overleaf.com/writing-and-editing/creating-accessible-pdfs) | Explore | Store alt text with figures. Flag stale descriptions. Report unsupported document classes. (F07, W02) |
| [Team ownership](https://www.overleaf.com/blog/protect-your-groups-projects-with-a-shared-workspace) | Defer | Allow lab ownership and transfer of responsibility before institutional hosting. (H05, H06) |
| [External agents](https://www.overleaf.com/blog/connect-your-ai-agent-to-overleaf) | Defer | Keep external access off by default. Consider scoped read-only checks first. (S05) |

## 24. Zotero feature decisions

[Zotero 11](https://www.zotero.org/support/changelog)   /   E4 and E5. Respect existing Zotero libraries and support local records. Pin cited keys in each project and avoid requiring collaborators to access private attachments. For G7, evaluate [Crossref retraction data](https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/) before selecting a provider.

| Capability and source | Decision | Action for the team |
| --- | --- | --- |
| [Browser capture](https://www.zotero.org/support/quick_start_guide) | Integrate | Reuse Zotero capture and refresh a chosen collection. Avoid a separate extension. (B01, B03) |
| [Identifier lookup](https://www.zotero.org/support/adding_items_to_zotero) | Explore | Support arXiv and ISBN after DOI. Show conflicts before merging preprints with journal articles. (B03) |
| [Page locators](https://www.zotero.org/support/changelog) | G6 | Use the printed page label with author confirmation. Retain the page index separately. (B04, B05) |
| [Citing highlights](https://www.zotero.org/blog/zotero-9/) | G6 | Bring selected highlights into the LaTeX workflow and keep a private source link. (B05) |
| [Retraction alerts](https://www.zotero.org/blog/retracted-item-notifications/) | G7 | Show the source, notice and last check date. Permit a citation that discusses the retraction. (B03, H02) |
| [Saved searches](https://www.zotero.org/support/searching) | Explore | Save filters for uncited records. Distinguish unindexed scans from zero matches. (B04, B05) |
| [Search language](https://www.zotero.org/support/changelog) | Explore | Start with editable author, year and tag filters that require no query syntax. (B04) |
| [Batch editing](https://www.zotero.org/blog/zotero-10/) | Explore | Preview affected records and undo a batch as one operation. Restrict edits to project-owned data. (B03) |
| [Separate library views](https://www.zotero.org/blog/zotero-11/) | Defer | Test one evidence pane beside the manuscript before a multi-window interface. (B05) |
| [Group libraries](https://www.zotero.org/support/groups) | Integrate | Respect permissions at refresh. A handoff must compile without private attachments. (B01, H05) |
| [Duplicate review](https://www.zotero.org/support/duplicate_detection) | Keep | Preserve source identifiers and protect every key already referenced in the paper. (B02, B03) |
| [Publication feeds](https://www.zotero.org/support/feeds) | Integrate | Delegate discovery to Zotero and import only the entries selected for the project. (B01) |
