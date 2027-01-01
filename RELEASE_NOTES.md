InkScope 0.2.0 adds analysis: statistics, fits, peaks, and tests between groups. It is still an early preview. Everything stays on your computer.

## Install

| System | File | How |
| --- | --- | --- |
| Windows 10 or 11 | `InkScope-0.2.0-win-x64.exe` | Open it. Windows says "Windows protected your PC". Click **More info**, then **Run anyway**. |
| Mac with an Apple chip | `InkScope-0.2.0-mac-arm64.dmg` | Drag InkScope to Applications and open it. Your Mac stops it the first time. Open **System Settings, Privacy & Security**, and click **Open Anyway**. |
| Ubuntu and Debian | `InkScope-0.2.0-linux-amd64.deb` | `sudo apt install ./InkScope-0.2.0-linux-amd64.deb` |
| Other Linux | `InkScope-0.2.0-linux-x86_64.AppImage` | Make the file executable, then open it. |

- **Why the warning?** The installers are not signed yet. Download them only from this page. `SHA256SUMS.txt` has the check number of each file.
- **The first start on Windows can take about 10 seconds**, because Windows Defender checks the new files. After that it takes about half a second.
- On new Ubuntu versions, choose the `.deb`. The AppImage has to turn off a safety layer there, the sandbox of the window.

## If you have version 0.1.0

Install the new version over it. Your projects open with all their sheets, graphs and pages. After you change one here, **version 0.1.0 cannot open it any more**, so copy the project folder first if you want to go back.

## What is new

- **Statistics, line fits, areas and the highest value**, in a report that follows its data.
- **Curve fits:** peaks, exponential, power law, polynomial, or your own equation, with errors and residuals.
- **Peaks, smoothing and baselines.** The measured curve is always kept.
- **Tests between groups:** t-tests, one-way and two-way ANOVA, and rank tests, with corrections for many comparisons. InkScope checks your data and always shows an effect size, but you choose the test.
- **Box plots, violin plots and every value.** Stars and p values come from a test and change with it. Nobody can draw them by hand.
- **Leave out a bad value** with a reason. It stays in the sheet, and no graph or result uses it.
- **Captions** with the number of values, the error bars, the fit or the test.

The fits agree with the reference data of NIST, and the tests with R 4.6.2. **A person qualified in statistics has not reviewed the tests yet.**

## What you can do since 0.1

- Import CSV, text and Excel files, also with millions of rows. Your original files are never changed.
- Edit, sort, filter and calculate new columns. Everything can be undone.
- Make line, scatter, column and stacked graphs and histograms, with error bars, logarithmic axes and a second Y axis.
- Put up to six graphs on one page, with aligned axes and panel letters.
- Export PDF, SVG, PNG and TIFF, and save data as CSV.

## What it cannot do yet

- No paper editor, no references and no heatmaps.
- No repeated-measures ANOVA and no mixed models. For three or more measurements of the same subjects there is the Friedman test.
- A graph uses the columns of one sheet. Put curves from two files in one sheet first.
- It does not open OriginPro files. Save them as CSV or Excel first.
- No version for Macs with an Intel chip.
- The app is in English only.
- It is new. Keep your original files, and check important figures and results before you publish them.

InkScope is not connected to Inkscape, the drawing program.
