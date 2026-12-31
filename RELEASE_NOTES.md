InkScope 0.1.0 is an early preview. You can open your data, make a graph, and export a figure at the exact size that a journal asks for. Everything stays on your computer.

## Install

| System | File | How |
| --- | --- | --- |
| Windows 10 or 11 | `InkScope-0.1.0-win-x64.exe` | Open it. Windows says "Windows protected your PC". Click **More info**, then **Run anyway**. |
| Mac with an Apple chip | `InkScope-0.1.0-mac-arm64.dmg` | Drag InkScope to Applications and open it. Your Mac stops it the first time. Open **System Settings, Privacy & Security**, and click **Open Anyway**. |
| Ubuntu and Debian | `InkScope-0.1.0-linux-amd64.deb` | `sudo apt install ./InkScope-0.1.0-linux-amd64.deb` |
| Other Linux | `InkScope-0.1.0-linux-x86_64.AppImage` | Make the file executable, then open it. |

- **Why the warning?** The installers are not signed yet. Download them only from this page. `SHA256SUMS.txt` has the check number of each file.
- **The first start on Windows can take about 10 seconds**, because Windows Defender checks the new files. After that it takes about half a second.
- On new Ubuntu versions, choose the `.deb`. The AppImage has to turn off a safety layer there, the sandbox of the window.

## What you can do

- Import CSV, text and Excel files, also with millions of rows. Your original files are never changed.
- Edit, sort, filter and calculate new columns. Everything can be undone.
- Make six types of graphs: line, scatter, line and symbol, column, histogram and stacked curves, with error bars, logarithmic axes and a second Y axis.
- Put up to six graphs on one page, with aligned axes and panel letters.
- Export PDF, SVG, PNG and TIFF, and save data as CSV.

## What it cannot do yet

- No statistical tests, curve fitting, peaks, box plots, violin plots or heatmaps.
- No paper editor and no references.
- A graph uses the columns of one sheet. Put curves from two files in one sheet first.
- It does not open OriginPro files. Save them as CSV or Excel first.
- No version for Macs with an Intel chip.
- The app is in English only.
- It is new. Keep your original files, and check important figures before you publish them.

InkScope is not connected to Inkscape, the drawing program.
