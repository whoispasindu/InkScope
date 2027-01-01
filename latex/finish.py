"""Puts the program, the LaTeX files and the licences together in `latex/dist/`.

Run: python finish.py <path of the tectonic program> <folder with the LaTeX files> <folder with the licences>
"""
import hashlib
import shutil
import sys
from pathlib import Path

import old_fonts
from tectonic import BUNDLE, DIST, FILES, PROGRAM

NOTE = """The LaTeX files in this app

They come from TeX Live 2022, in the set that the Tectonic project gives out: https://github.com/tectonic-typesetting/tectonic-texlive-bundles
InkScope did not change them. It added small files that give old font names the TeX Gyre fonts, such as tuptm.fd for Times. They are free software. Most of them use the LaTeX Project Public License: https://www.latex-project.org/lppl/
Others use the GNU General Public License, the SIL Open Font License, the GUST Font License, the MIT License, or are in the public domain.
The licence of a file is written at its top, and in the page of its package at https://ctan.org
"""


def main(program, files, licences):
    shutil.rmtree(DIST, ignore_errors=True)
    shutil.copytree(files, FILES, ignore=shutil.ignore_patterns("*.prefetch", "*-tmp-pid*"))
    old_fonts.add_to(FILES)
    shutil.copy2(program, PROGRAM)
    shutil.copytree(licences, DIST / "licences")
    (DIST / "bundle.txt").write_text(BUNDLE + "\n", encoding="utf-8")
    (DIST / "licences/LaTeX files.txt").write_text(NOTE, encoding="utf-8")
    # The app copies the files when the user downloads a missing package. This text tells it when they are newer than the copy.
    names = sorted(path.relative_to(FILES).as_posix() for path in FILES.rglob("*") if path.is_file())
    (DIST / "version.txt").write_text(hashlib.sha256("\n".join(names).encode()).hexdigest()[:16] + "\n", encoding="utf-8")
    print(f"{len(names)} LaTeX files, {sum((FILES / name).stat().st_size for name in names) / 1e6:.1f} MB; the program has {PROGRAM.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main(*(Path(name).resolve() for name in sys.argv[1:4]))
