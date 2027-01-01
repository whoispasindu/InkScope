# InkScope

A free, private research app for Windows, Mac and Linux. Open your data, make a paper-ready graph and write the paper, all in one place and all on your own computer.

> **Early preview.** You can import, edit, sort, filter and calculate, make nine types of graphs, put up to six graphs on one page, and export PDF, SVG, PNG, TIFF and CSV. Version 0.2 adds statistics, areas, line and curve fits, smoothing, baselines, peaks, tests between groups, and box and violin plots. Version 0.3 adds the LaTeX paper: you write it in the app without the internet, and its numbers and graphs follow your data after you approve. The newest code also has a library of references, a check before you send a paper to a journal, and copies that are locked with a password. They come with the next version. [Plan.md](Plan.md) shows what is finished and what comes next.

## Install

Download the file for Windows, Mac or Linux from the [releases page](https://github.com/whoispasindu/InkScope/releases). The [release notes](RELEASE_NOTES.md) explain each step, why your computer shows a warning, and **what InkScope cannot do yet**.

## What it will do

| Part | What you can do | Planned for |
| --- | --- | --- |
| Worksheet | Import CSV, text and Excel files, then edit, sort, filter and calculate | 0.1 |
| Graphs | Make common scientific graphs and export them at the exact size a journal asks for | 0.1 |
| Analysis | Statistics, curve fitting, peaks and statistical tests | 0.2 |
| Paper | Write LaTeX offline, with numbers and figures that update when the data changes | 0.3 |
| References | Import a `.bib` file from Zotero, Mendeley and others, and cite from the app | 1.0, already in this code |
| Submission | Check the ZIP that a journal gets for missing files, old numbers, broken citations and private notes, and compile exactly this ZIP | 1.0, already in this code |
| Locked copy | Put a whole project in one file with a password, to store it or to share it | 1.0, already in this code |

## What we promise

- **Your data stays on your computer.** No account and no tracking. The app asks before it uses the internet.
- **Your original files are never changed.** The app works on its own copy of the data.
- **Nothing is lost silently.** A cell that cannot be read is listed with its row and the reason. An empty cell is missing, never zero.
- **Opening a file is safe.** Macros and scripts in a file never run.

Hidden files (their name starts with a dot, such as `.git`) and links to other folders never go into a locked copy or into the ZIP for a journal.

## Run it from the source

You need [Node.js](https://nodejs.org) 24, [pnpm](https://pnpm.io) and [uv](https://docs.astral.sh/uv/). On Windows, run the first command in Git Bash.

```bash
bash engine/package.sh
cd app
pnpm install
pnpm start
```

Then open one of the four examples, or import your own CSV, text or Excel file. "First gravitational wave" opens with a finished page of six graphs. The short guide is in the Help menu.

The paper editor also needs our LaTeX program in `latex/dist`. [latex/README.md](latex/README.md) says where to get it. Everything else works without it.

## Make an installer

```bash
cd app && pnpm run package
```

This also needs `latex/dist`. The installer for your own system is then in `app/release/`. GitHub makes and tests all three for every pull request that changes the app: open the run "Window test" and look under Artifacts.

A tag such as `v0.3.0` starts the workflow "Release", which puts the tested installers in a draft on the releases page.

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
| `uv run pytest tests/test_paper_latex.py` in `engine/` | A linked paper in a real LaTeX program. Needs `pdflatex` and `pdftotext`; GitHub runs it after every push. |
| `uv run pytest ../latex/tests --rootdir ../latex` in `engine/` | Our LaTeX program: papers of well-known journals without the internet, and papers that try to reach other files. Needs `latex/dist`. |
| `INKSCOPE_WORKER=dist/inkscope-worker/inkscope-worker uv run pytest tests/test_worker.py` in `engine/` | The packed engine, after `package.sh` (Git Bash) |
| `uv run python checks/large_import.py 1000000 200` in `engine/` | Time and memory for 1 million rows and 200 columns (Windows, about 4 GB of free disk space) |

## Where things are

| Folder | What is in it |
| --- | --- |
| [app/](app) | The window and the screens: Electron, React and TypeScript |
| [engine/](engine) | Reading files, storing data and calculations: Python |
| [latex/](latex/README.md) | Our own build of the LaTeX program, and the LaTeX files that come with the app |
| [design/](design/README.md) | The approved screens and the shared style |
| [fixtures/](fixtures/real/README.md) | Test data, with real published datasets from four fields |
| [spikes/](spikes/README.md) | Early speed and size tests |
| [reference/](reference) | The original design and requirements, kept unchanged |

[CLAUDE.md](CLAUDE.md) has the rules for working on the code.

## Code signing policy

The installers are not signed yet. We plan to ask the SignPath Foundation, which signs open-source apps for free. Until then, download InkScope only from the releases page.

- Every installer is built and tested by GitHub from the code in this repository. Nobody uploads one by hand.
- Author, reviewer and approver of releases: [whoispasindu](https://github.com/whoispasindu).
- **Privacy:** this program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

## Found a problem?

Open an [issue](https://github.com/whoispasindu/InkScope/issues) and say what you did and what happened. Please do not add research data that is not public. For a security problem, use "Report a vulnerability" on the [Security page](https://github.com/whoispasindu/InkScope/security), so others cannot see it before it is fixed.

## Licence

Copyright © 2026 InkScope contributors. InkScope is free software under the [GNU General Public License, version 3](LICENSE). It comes without any warranty.

The app includes parts made by others, with their own free licences. The app shows them all under Help, About InkScope. The data in `fixtures/real/` is not ours: [its page](fixtures/real/README.md) names the authors and the licences.

InkScope is not connected to Inkscape, the drawing program, or to the Software Freedom Conservancy.
