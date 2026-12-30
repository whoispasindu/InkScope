# Phase 0 test results

Small throwaway tests, not app code. Measured on 31 December 2026 on the development PC: Windows 11, Intel i5-13420H, 24 GB RAM.

| Test | Result | Status |
| --- | --- | --- |
| Figure | 85 mm gives 2,008 px at 600 dpi and an 85.000 mm PDF | Pass |
| Python worker | Answers correctly, and stops when its parent is killed during a job | Pass, except closing with a real Electron window |
| Speed: Python start | 0.93 s the first time, then 0.08 s | Pass so far |
| Speed: 117 MB CSV, first 1,000 rows | 0.6 s | Pass |
| Speed: 1 million rows, 10 columns | 0.7 s, 361 MB peak in Python only | Pass so far |
| Speed: 100,000-point line on screen | 6 ms at the 95th percentile, in the Claude browser pane | Pass so far |
| Speed: 100,000-point paper figure | 79 ms PNG, 56 ms PDF | Good |
| Window | Electron is not added yet | Not run |
| Large file: 50 million rows | | Not run |
| Scatter: 100,000 separate points | | Not run |
| Offline LaTeX | Moved to Phase 10 | Not run |

"So far" means the same check must be repeated in the installed app, where the window and interface add time and memory. The first Python start was not measured after a restart of the PC, so a true cold start may be slower.

## What we learned

- Asking Matplotlib for 85 mm at 600 dpi gives 2,007 px, because it rounds down. Work out the pixel width first, then the size in inches.
- The first figure takes about 0.8 s because Matplotlib has to load. Load it in the background after the window opens.
- Read the worker's input on its own thread. When the app disappears, the input closes and the worker stops, even during a long job. This does not rely on Windows-only features.
- The packaged worker is 246 MB before compression. Reduce it before release.

## Run them again

From the project folder:

```powershell
engine/.venv/Scripts/python.exe spikes/figure.py tmp/figure
engine/.venv/Scripts/python.exe spikes/speed_data.py
engine/.venv/Scripts/python.exe spikes/check_worker.py
```

`check_worker.py` needs the packaged worker first:

```powershell
engine/.venv/Scripts/python.exe -m PyInstaller --noconfirm --onedir --console --name inkscope-worker --distpath engine/dist --workpath engine/build --specpath engine/build --hidden-import matplotlib.backends.backend_pdf --hidden-import matplotlib.backends.backend_svg --exclude-module tkinter spikes/worker.py
```

For the graph, run `pnpm dev` in `app/` and open `/spikes/uplot.html`.
