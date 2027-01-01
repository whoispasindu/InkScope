InkScope 0.3.0 adds the paper: write LaTeX in the app, with numbers and graphs that follow your data. It is still an early preview. Everything stays on your computer.

## Install

| System | File | How |
| --- | --- | --- |
| Windows 10 or 11 | `InkScope-0.3.0-win-x64.exe` | Open it. Windows says "Windows protected your PC". Click **More info**, then **Run anyway**. |
| Mac with an Apple chip | `InkScope-0.3.0-mac-arm64.dmg` | Drag InkScope to Applications and open it. Your Mac stops it the first time. Open **System Settings, Privacy & Security**, and click **Open Anyway**. |
| Ubuntu and Debian | `InkScope-0.3.0-linux-amd64.deb` | `sudo apt install ./InkScope-0.3.0-linux-amd64.deb` |
| Other Linux | `InkScope-0.3.0-linux-x86_64.AppImage` | Make the file executable, then open it. |

- **Why the warning?** The installers are not signed yet. Download them only from this page. `SHA256SUMS.txt` has the check number of each file.
- **The first start on Windows can take about 10 seconds**, because Windows Defender checks the new files. After that it takes about half a second.
- On new Ubuntu versions, choose the `.deb`. The AppImage has to turn off a safety layer there, the sandbox of the window.

## If you have an older version

Install the new version over it. Your projects open with all their sheets, graphs, pages and reports.

- **From 0.2.0:** you can go back. Version 0.2.0 still opens your projects, but it does not show the paper.
- **From 0.1.0:** after you change a project here, version 0.1.0 cannot open it any more. Copy the project folder first if you want to go back.

The download is about 50 MB larger than 0.2.0, because LaTeX is now inside.

## What is new

- **Write a whole LaTeX paper without the internet.** The PDF is beside the text, and is made again a moment after you stop typing.
- **Two editors for the same text.** The Code Editor shows the LaTeX. The Visual Editor shows headings, formulas, tables and graphs as they look, and changes only the part that you edit.
- **Linked numbers and graphs.** Put a result from a report into a sentence. When you correct a value in the sheet, InkScope shows the old and the new number, and every place that uses it. The paper changes only after you approve, and you can go back to an earlier version.
- **Mistakes in plain words.** InkScope goes to the line, and often corrects it with one click. The last good PDF stays until then.
- **Your own paper or a new one.** Open the folder of a paper, or a ZIP file from Overleaf. InkScope never replaces text that you wrote.
- **Safe to open.** A paper can read only its own folder, and it cannot start another program.
- **The Copy buttons** for captions and report sentences work now.

## What you can do since 0.1 and 0.2

- Import CSV, text and Excel files, also with millions of rows. Your original files are never changed.
- Edit, sort, filter and calculate new columns. Everything can be undone.
- Make line, scatter, column and stacked graphs, histograms, and box and violin plots, with error bars, logarithmic axes and a second Y axis. Put up to six on one page.
- Calculate statistics, areas, curve fits, peaks, and tests between groups. Stars and p values come from a test and change with it.
- Export PDF, SVG, PNG and TIFF, and save data as CSV.

The fits agree with the reference data of NIST, and the tests with R 4.6.2. **A person qualified in statistics has not reviewed the tests yet.**

## What it cannot do yet

- No library of references. You can cite from a `.bib` file, but not search or import from Zotero or Mendeley yet.
- No heatmaps.
- Papers are only in LaTeX, not in Word.
- It does not connect to Overleaf. You save a folder or open a ZIP file, and upload it yourself. Nobody has tried this with a real Overleaf account yet.
- Two people cannot write in the same paper at the same time.
- InkScope makes the PDF with Tectonic, so lines can break a little differently than in Overleaf or at the journal. Papers that need the program `biber` or the package `minted` do not work. If a package is missing, InkScope asks before it downloads it.
- The Visual Editor does not show your own pictures in PDF files. They are in the finished PDF.
- No repeated-measures ANOVA and no mixed models. For three or more measurements of the same subjects there is the Friedman test.
- A graph uses the columns of one sheet. Put curves from two files in one sheet first.
- It does not open OriginPro files. Save them as CSV or Excel first.
- No version for Macs with an Intel chip.
- The app is in English only.
- It is new. Keep your original files, and check important figures and results before you publish them.

InkScope is not connected to Inkscape, the drawing program.
