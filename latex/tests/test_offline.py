"""The finished program works without the internet, and it leaves its own files alone."""
import socket

import pytest

from tectonic import DIST, FILES, compile_paper, write_paper

BODY = r"""\title{Strength of two batches}\author{A. Author}
\begin{document}\maketitle
\section{Results}\label{sec:r} Batch B was stronger (\meanB{} MPa), see Section~\ref{sec:r} and \cite{Sun2012}.
\begin{equation} \sigma = E\varepsilon + \int_0^1 x\,dx \end{equation}
\begin{table}\caption{Means}\begin{tabular}{lr}\toprule Batch & MPa\\ \midrule B & \meanB\\ \bottomrule\end{tabular}\end{table}
"""
START = r"\usepackage{amsmath,amssymb,graphicx,booktabs,siunitx,xcolor}\usepackage{hyperref}\newcommand{\meanB}{17.5}" + "\n"


def paper(document, style, start=START):
    return f"\\documentclass{document}{start}{BODY}\\bibliographystyle{{{style}}}\\bibliography{{refs}}\n\\end{{document}}\n"


def title_inside(text):
    """REVTeX wants the title after the start of the document."""
    title, start = BODY.split("\n")[0], "\\begin{document}"
    return text.replace(title + "\n", "").replace(start, start + title)


PAPERS = {
    "article": paper("{article}", "plain"),
    "elsarticle": paper("[5p,times]{elsarticle}", "elsarticle-num"),
    "ieee": paper("[journal]{IEEEtran}", "IEEEtran"),
    "revtex": title_inside(paper("[aps,prl,reprint]{revtex4-2}", "apsrev4-2")),
    "old-fonts": paper("[12pt]{article}", "unsrt", r"\usepackage[T1]{fontenc}\usepackage[ngerman]{babel}" + START),
    "biblatex": "\\documentclass{article}\\usepackage[backend=bibtex]{biblatex}\\addbibresource{refs.bib}\n" + START + BODY + "\\printbibliography\n\\end{document}\n",
}


def files_now():
    return {path.relative_to(DIST).as_posix(): (path.stat().st_size, path.stat().st_mtime_ns) for path in DIST.rglob("*")}


@pytest.mark.parametrize("name", PAPERS)
def test_a_paper_compiles_and_the_latex_files_stay_as_they_are(tmp_path, name):
    before = files_now()
    pdf, words = compile_paper(write_paper(tmp_path / "Mein Papier é", PAPERS[name]), "--only-cached")
    assert pdf, words
    assert pdf.read_bytes().startswith(b"%PDF")
    assert "undefined" not in words.lower()
    assert files_now() == before


def test_it_never_asks_the_internet(tmp_path):
    with socket.create_server(("127.0.0.1", 0)) as internet:
        internet.settimeout(0.2)
        old = next(FILES.rglob("hashes/*.lock"))
        time = old.read_text()
        old.write_text("0")  # The last look at the internet was very long ago.
        try:
            pdf, words = compile_paper(write_paper(tmp_path / "paper", PAPERS["article"]), "--only-cached", proxy=f"http://127.0.0.1:{internet.getsockname()[1]}")
        finally:
            old.write_text(time)
        assert pdf, words
        with pytest.raises(TimeoutError):
            internet.accept()


def test_a_missing_package_and_a_mistake_say_what_and_where(tmp_path):
    missing = PAPERS["article"].replace("\\title", "\\usepackage{musixtex}\n\\title", 1)
    pdf, words = compile_paper(write_paper(tmp_path / "missing", missing), "--only-cached")
    assert pdf is None and "File `musixtex.sty' not found" in words
    mistake = PAPERS["article"].replace("\\section", "\n\\badcommand\n\\section", 1)
    pdf, words = compile_paper(write_paper(tmp_path / "mistake", mistake), "--only-cached")
    assert pdf is None and "Undefined control sequence" in words
    line = mistake.split("\n").index("\\badcommand") + 1
    assert f"main.tex:{line}:" in words or f"l.{line} \\badcommand" in words


def test_the_folder_is_complete_and_small():
    size = sum(path.stat().st_size for path in DIST.rglob("*") if path.is_file())
    assert size < 150e6
    for name in ("Tectonic.txt", "LaTeX files.txt", "rust/all.txt", "libraries/icu.txt"):
        assert (DIST / "licences" / name).stat().st_size > 100
    assert (DIST / "version.txt").read_text().strip()
