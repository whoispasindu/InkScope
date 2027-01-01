# The LaTeX program of InkScope

InkScope compiles papers with its own build of [Tectonic](https://tectonic-typesetting.github.io) 0.17.0. The app uses what these files make: `latex/dist/` with the program, the LaTeX files and their licences.

| File | What it does |
| --- | --- |
| `change_tectonic.py` | Changes the source of Tectonic, so a paper stays in its folder, starts no other program, and never uses the internet by itself |
| `build.sh` | Builds the changed program |
| `collect_files.py` | Collects the LaTeX files that come with the app, and whole font families |
| `finish.py` | Puts everything into `latex/dist/` and makes the first compile fast |
| `tests/` | Tests the finished folder, also with papers that try to reach other files |

GitHub builds it on Windows, Mac and Linux (`.github/workflows/latex.yml`). It takes about 30 minutes, so GitHub keeps the result until one of these files changes. To use it on your own computer, download `latex-Windows`, `latex-macOS` or `latex-Linux` from the newest run and unpack it as `latex/dist`.
