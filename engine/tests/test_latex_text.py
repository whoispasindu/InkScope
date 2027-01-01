"""Finds the sentence, caption or table row around a linked number, and is never stopped by a strange file."""
import time

import pytest

from inkscope.latex_text import LatexText
from inkscope.paper_text import PaperText, main_files
from inkscope.problems import Problem

NAMES = {"meanA", "meanB", "sdA", "pAB"}


def passages(text):
    latex = LatexText(text)
    found = []
    for name, place in latex.commands():
        if name in NAMES:
            passage = latex.passage(place)
            found.append((latex.line(place), passage.kind, "".join(piece.get("text") or f"<{piece['name']}>" for piece in latex.readable(passage, NAMES))))
    return list(dict.fromkeys(found))


@pytest.mark.parametrize(("text", "seen"), [
    ("One. The mean was \\meanA{} MPa. Three.", [(1, "Sentence", "The mean was <meanA> MPa.")]),
    ("See Fig. 2 and e.g. \\meanA{} there. Next.", [(1, "Sentence", "See Fig. 2 and e.g. <meanA> there.")]),
    ("A value of 2.5 and \\meanA{}.\n\nNew part.", [(1, "Sentence", "A value of 2.5 and <meanA>.")]),
    ("$\\meanA \\pm \\sdA$\\,MPa ($p \\pAB$) \\cite{a}; 50\\% up", [(1, "Sentence", "<meanA> ± <sdA>\u2009MPa (p <pAB>) […]; 50% up")]),
    ("LaTeX takes the space: \\meanA MPa", [(1, "Sentence", "LaTeX takes the space: <meanA>MPa")]),
    ("% \\meanA\n50\\% % \\meanA\n\\\\% \\meanA\n\\verb|\\meanA| \\begin{verbatim}\n\\meanA\n\\end{verbatim}\n\\meanB", [(7, "Sentence", "<meanB>")]),
    ("The mean\n% a note. And more\nwas \\meanA{}. % End\nNext.", [(3, "Sentence", "The mean was <meanA>.")]),
    ("\\section{Mean \\meanA{}} Text \\meanB{}.", [(1, "Heading", "Mean <meanA>"), (1, "Sentence", "Text <meanB>.")]),
    ("\\caption[short]{\\textbf{Mean} \\meanA{}. Two parts.}", [(1, "Caption", "Mean <meanA>. Two parts.")]),
    ("\\begin{tabular}{l@{}r}\\toprule A & \\meanA \\\\[2pt]\n\\multicolumn{2}{c}{B} & \\meanB \\\\\\end{tabular}", [(1, "Table row", "A | <meanA>"), (2, "Table row", "B | <meanB>")]),
    ("\\begin{itemize}\\item First \\meanA{}\\item Second\\end{itemize}", [(1, "Sentence", "First <meanA>")]),
    ("\\\\meanA and \\meanAB and \\mean", []),
])
def test_passages(text, seen):
    assert passages(text) == seen


@pytest.mark.parametrize(("text", "count"), [
    ("A mean of 13.0 MPa.", 1), ("It was 113.0, 13.05, 13.0.1 or x13.0.", 0), ("\\includegraphics[width=13.0cm]{a} \\hspace{13.0pt}", 0), ("13.0\\textwidth", 0),
    ("13.0\n\\begin{document}\nText", 0), ("% 13.0", 0), ("13.0% is a comment", 1), ("$13.0$ and {13.0}", 2),
])
def test_typed_numbers(text, count):
    assert len(LatexText(text).typed({"13.0"})) == count


SIZE = 400_000


@pytest.mark.parametrize("text", [
    "{" * SIZE, "\\caption" + " " * SIZE, "\\caption{" * (SIZE // 9), "\\begin{comment}" * (SIZE // 15), "\\verb|" * (SIZE // 6), "\\meanA " * (SIZE // 7), "\\" * SIZE + "meanA", "\\def" + " " * SIZE, "$.! " * (SIZE // 4),
    "\\begin{tabular}" * (SIZE // 15) + "\\meanA", "\n" * SIZE, "\\begin{tabular}{l}" + "& \\meanA " * (SIZE // 9), "\\includegraphics[" * (SIZE // 17), "\\graphicspath" + " " * SIZE, "\\input" * (SIZE // 6), "\\cmidrule" + " " * SIZE,
], ids=lambda text: text[:20].strip() or "space")
def test_a_strange_file_takes_no_long_time(text):
    start = time.perf_counter()
    paper = PaperText({"main.tex": LatexText(text)}, "main.tex")
    try:
        paper.places(NAMES)
    except Problem as problem:
        assert "more than" in str(problem)
    for read in (lambda: paper.title, paper.defined, lambda: paper.pictures({"a"}), lambda: paper.typed({"13.0"})):
        read()
    assert time.perf_counter() - start < 6


def paper_of(start="main.tex", /, **files):
    return PaperText({name.replace("__", "/") + ".tex": LatexText(text) for name, text in files.items()}, start)


def test_only_files_of_the_paper_count():
    paper = paper_of(main="\\input{parts/one}\\include{two.tex} \\input Two % \\input{old}", parts__one="\\meanA", two="\\meanB", old="\\meanA")
    assert list(paper.files) == ["main.tex", "parts/one.tex", "two.tex"]


def test_all_files_count_if_a_name_is_built_by_a_command():
    assert list(paper_of(main="\\input{\\part/one}", one="\\meanA").files) == ["main.tex", "one.tex"]


@pytest.mark.parametrize("line", ["\\input{generated/results}", "\\input{./generated/results.tex}", "\\input generated/results", "\\include{ generated/results }"])
def test_the_line_that_loads_the_numbers(line):
    assert paper_of(main=f"\n{line}\n").loads == ("main.tex", 2)
    assert paper_of(main=f"% {line}").loads is None


def test_a_loop_of_files_ends():
    assert len(paper_of(main="\\input{a}", a="\\input{b}", b="\\input{a}\\input{main}").files) == 3


def test_a_paper_in_a_folder_below():
    paper = paper_of("text/main.tex", text__main="\\input{generated/results}\\input{a}", text__a="\\includegraphics{generated/figures/x}")
    assert paper.loads and paper.pictures({"x"}) == {"x": [("text/a.tex", 1)]}


def test_pictures_are_found_in_every_way_to_write_them():
    text = "\\graphicspath{{img/}{generated/figures/}}\n\\includegraphics{x}\n\\includegraphics[width=\\textwidth]{generated/figures/x.pdf}\n\\includegraphics{img/x}"
    assert paper_of(main=text).pictures({"x"}) == {"x": [("main.tex", 2), ("main.tex", 3)]}


def test_title_and_main_file():
    files = {"b.tex": LatexText("\\documentclass{a}"), "main.tex": LatexText("\\documentclass{a}\\title{The \\emph{best} paper}"), "c.tex": LatexText("% \\documentclass{a}")}
    assert main_files(files) == ["main.tex", "b.tex"] and PaperText(files, "main.tex").title == "The best paper"
