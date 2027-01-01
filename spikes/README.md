# Phase 0 test results

Small tests, not app code. Measured on 31 December 2026 on the development PC: Windows 11, Intel i5-13420H, 24 GB RAM.

| Test | Result | Status |
| --- | --- | --- |
| Figure | 85 mm gives 2,008 px at 600 dpi and an 85.000 mm PDF | Pass |
| Python worker | Answers correctly, and stops when its parent is killed during a job | Pass |
| Window on Windows | The installed app reaches Python. Nothing keeps running after it closes or is killed. | Pass |
| Window on Mac | Same result. First launch 1.6 s, then 0.4 s, on a GitHub machine. | Pass |
| Window on Linux | Same result, with the unpacked app on Ubuntu. First launch 1.1 s, then 0.5 s, on a GitHub machine. | Pass |
| Start-up | 8.3 s for the first launch after installing, then 0.4 s | **First launch misses the 4 s goal** |
| 117 MB CSV, first 1,000 rows | 0.6 s | Pass |
| 50 million rows, 4 columns (1.86 GB CSV) | Imports in 9 s with 1.65 GB of memory. Using it takes 0.69 GB. | Pass for 4 columns |
| Graph of 50 million rows | 4 ms to prepare the whole graph, 19 ms for a close view | Pass, drawing not included |
| 100,000-point line on screen | 6 ms at the 95th percentile, in the Claude browser pane | Pass |
| 100,000 separate points on screen | 28 ms with our own drawing; 153 ms with uPlot's | Pass with our own drawing |
| 100,000-point paper figure | 79 ms PNG, 56 ms PDF | Good |
| Offline LaTeX, 1 January 2027 | Works offline on all three systems when the LaTeX files come with the app. See below. | Pass, with conditions |

Memory for the large file is Python only. The window needs its own memory on top.

## What we learned

- **Figure size:** asking Matplotlib for 85 mm at 600 dpi gives 2,007 px, because it rounds down. Work out the pixel width first, then the size in inches.
- **First figure:** Matplotlib takes about 0.8 s to load. Load it in the background after the window opens.
- **Stopping Python:** read the worker's input on its own thread. When the app disappears, the input closes and the worker stops, even during a long job.
- **Large graphs:** save the lowest and highest value of every 1,024 rows when a file is imported. Drawing from all rows instead takes 0.9 s and 2.5 GB. A single high value in 50 million rows stayed visible in every view.
- **Large imports:** the import is close to the 2 GB goal with only 4 columns. Test a file with many columns in Phase 2.
- **Scatter graphs:** write all the dots into one image in memory, then draw it once. The working code is in `app/spikes/scatter.html`.
- **First launch:** the cause of the slow first launch is not known. A virus scan of the new files is one possibility. On a GitHub Windows machine the first launch took only 0.9 s. Test it again on a second PC before Release 0.1.
- **App size:** the Windows installer is 189 MB, and the installed app is 602 MB. Polars is 156 MB of the 246 MB Python part. Reduce this before release.

## Run them again

From the project folder:

```powershell
engine/.venv/Scripts/python.exe spikes/figure.py tmp/figure
engine/.venv/Scripts/python.exe spikes/speed_data.py
engine/.venv/Scripts/python.exe spikes/large_file.py
```

`large_file.py` needs about 4 GB of free disk space for a minute and deletes its files afterwards.

The Python worker is now part of the real engine. Its tests are in `engine/tests/test_worker.py`.

From `app/`:

| Command | What it does |
| --- | --- |
| `pnpm start` | Opens the app |
| `pnpm run package` | Builds the installer in `app/release/` |
| `pnpm exec electron spikes/scatter.cjs` | Measures the scatter graph |

`spikes/check_app.py` tests an installed app. GitHub runs it on Windows, Mac and Linux through `.github/workflows/window-test.yml`. For the line graph, run `pnpm dev` in `app/` and open `/spikes/uplot.html`.

## Offline LaTeX (Phase 10)

Tectonic 0.17.0, tested on GitHub machines with Windows, Mac and Linux. The tests are `tectonic_offline.py`, `tectonic_packages.py` and `tectonic_lock.py`.

| Question | Answer |
| --- | --- |
| Offline with an empty cache | Fails. InkScope must bring the LaTeX files with it. |
| Offline with those files | Works for article, elsarticle, IEEEtran and REVTeX, in about 1 to 1.5 s. A folder name with a space and an é is fine. |
| Size | 226 common classes, packages and bibliography styles need 82 MB, or 43.5 MB zipped. About 35 MB of this is Chinese fonts. On the Mac, which did not collect them, the set is 47 MB, or 16.8 MB zipped. |
| biblatex | Works with `backend=bibtex`, in about 3 s. It does not work with biber, which is a separate program. |
| A mistake | Gives LaTeX's message and the line, for example `l.7 \badcommand` |
| A missing package | Gives the name of the file at once |

Two things to solve when building:

- **Fonts:** a paper that mixes many packages asked for a font size that was not in the collected files. The set must hold whole font families, not only the sizes that the test papers used.
- **A stranger's paper:** Tectonic's `--untrusted` stops shell commands, but it does not keep a paper in its folder. A paper could read and write files next to it. So InkScope needs its own build of Tectonic with a small change that refuses every file outside the paper's folder and never starts another program.
