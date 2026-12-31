# InkScope

A free, private research app for Windows, Mac and Linux. Open your data, make a paper-ready graph, and later write the paper, all in one place and all on your own computer.

> **Status: early development.** You can import, edit, sort, filter and calculate, make six types of graphs, put up to six graphs on one page, and export PDF, SVG, PNG, TIFF and CSV. Analysis comes next. There is no public version to download yet. [Plan.md](Plan.md) shows what is finished and what comes next.

## What it will do

| Part | What you can do | Planned for |
| --- | --- | --- |
| Worksheet | Import CSV, text and Excel files, then edit, sort, filter and calculate | 0.1 |
| Graphs | Make common scientific graphs and export them at the exact size a journal asks for | 0.1 |
| Analysis | Statistics, curve fitting, peaks and statistical tests | 0.2 |
| Paper | Write LaTeX offline, with numbers and figures that update when the data changes | 0.3 |
| References | Import a library and cite from the app | 1.0 |

## What we promise

- **Your data stays on your computer.** No account and no tracking. The app asks before it uses the internet.
- **Your original files are never changed.** The app works on its own copy of the data.
- **Nothing is lost silently.** A cell that cannot be read is listed with its row and the reason. An empty cell is missing, never zero.
- **Opening a file is safe.** Macros and scripts in a file never run.

## Run it from the source

You need [Node.js](https://nodejs.org) 24, [pnpm](https://pnpm.io) and [uv](https://docs.astral.sh/uv/). On Windows, run the first command in Git Bash.

```bash
bash engine/package.sh
cd app
pnpm install
pnpm start
```

Then open one of the four examples, or import your own CSV, text or Excel file. "First gravitational wave" opens with a finished page of six graphs. The short guide is in the Help menu.

## Make an installer

```bash
cd app && pnpm run package
```

The installer for your own system is then in `app/release/`. GitHub makes and tests all three for every pull request that changes the app: open the run "Window test" and look under Artifacts.

The installers are not signed yet, so Windows and Mac warn before they open one.

## Run the checks

```bash
cd app && pnpm lint && pnpm test && pnpm build
cd engine && uv run pytest
```

GitHub runs the engine tests on Windows, Mac and Linux after every push that changes code or test data. For a pull request, it also installs the app on all three systems and uses it with the mouse and the keyboard. These checks can be run by hand:

| Command | What it checks |
| --- | --- |
| `pnpm test:app` in `app/` | The real app: every step from importing a file to the exported figure. Add a folder at the end to get a picture of each screen. |
| `pnpm test:speed <project folder>` in `app/` | How fast the app answers, best with a project of millions of rows |
| `INKSCOPE_WORKER=dist/inkscope-worker/inkscope-worker uv run pytest tests/test_worker.py` in `engine/` | The packed engine, after `package.sh` (Git Bash) |
| `uv run python checks/large_import.py 1000000 200` in `engine/` | Time and memory for 1 million rows and 200 columns (Windows, about 4 GB of free disk space) |

## Where things are

| Folder | What is in it |
| --- | --- |
| [app/](app) | The window and the screens: Electron, React and TypeScript |
| [engine/](engine) | Reading files, storing data and calculations: Python |
| [design/](design/README.md) | The approved screens and the shared style |
| [fixtures/](fixtures/real/README.md) | Test data, with real published datasets from four fields |
| [spikes/](spikes/README.md) | Early speed and size tests |
| [reference/](reference) | The original design and requirements, kept unchanged |

[CLAUDE.md](CLAUDE.md) has the rules for working on the code.

## Licence

InkScope will be open source, but its licence is not chosen yet. The datasets in `fixtures/real/` have their own licences and credits, listed in [their README](fixtures/real/README.md).
