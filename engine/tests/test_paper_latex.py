"""The files of InkScope in a real LaTeX program. Runs only where one is installed, such as the Linux computer of GitHub."""
import shutil
import subprocess
from itertools import product
from string import ascii_letters

import pytest

from inkscope.latex_names import TAKEN
from paper_help import DATA, Author

pytestmark = pytest.mark.skipif(not shutil.which("pdflatex") or not shutil.which("pdftotext"), reason="No LaTeX program on this computer")


def run_latex(folder, name="main"):
    command = ["pdflatex", "-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", f"{name}.tex"]
    done = subprocess.run(command, cwd=folder, capture_output=True, timeout=100)
    answer = done.stdout.decode("utf-8", "replace")
    assert done.returncode == 0, answer[-3000:]
    return answer


def pdf_text(folder):
    run_latex(folder)
    text = subprocess.run(["pdftotext", "-layout", "main.pdf", "-"], cwd=folder, capture_output=True, timeout=60, check=True).stdout.decode("utf-8")
    return " ".join(text.split())


def test_the_pdf_follows_an_approval_and_goes_back(workspace_of, tmp_path):
    folder = tmp_path / "paper"
    folder.mkdir()
    paper = Author(workspace_of(DATA), folder)
    paper.everything()
    first = pdf_text(folder)
    assert "(17.5 and 13.0 MPa)" in first and "batch A was 13.0 MPa" in first and "(mean 13.0 MPa)" in first and "(p = 0.031)" in first

    paper.set(4, "20")
    assert "14.0" not in pdf_text(folder)
    paper.approve()
    second = pdf_text(folder)
    assert "(17.5 and 14.0 MPa)" in second and "batch A was 14.0 MPa" in second and "(mean 14.0 MPa)" in second and "(p = 0.205)" in second and "13.0" not in second

    paper.ask("go_back_in_paper", version=1)
    assert pdf_text(folder) == first


def test_a_minus_and_a_small_p_are_right_in_text_and_in_a_formula(workspace_of, tmp_path):
    folder = tmp_path / "paper"
    folder.mkdir()
    paper = Author(workspace_of("batch,strength\nA,-10\nA,-11\nA,-12\nA,-13\nB,16\nB,17\nB,18\nB,19\n"), folder)
    paper.write({"main.tex": "\\documentclass{article}\n\\input{generated/results}\n\\begin{document}\nA was \\meanA{} (p \\pAB{}). $x = \\meanA{}$ and $p \\pAB{}$.\n\\end{document}\n"})
    paper.link()
    paper.reports()
    paper.number("meanA", paper.means, "numbers:mean:=A")
    paper.number("pAB", paper.test, "test:p:test", 3)
    assert pdf_text(folder).startswith("A was −11.5 (p < 0.001). x = −11.5 and p < 0.001.")


WORDS = """
absorbance acid activity age amount amplitude angle area average band base baseline batch best between bias block bulk cell center change charge chi clear coefficient color column concentration
conductivity contrast control correlation cost count current curve cycle data days decay delta density depth deviation diameter difference dose drift duration effect elongation energy error estimate
factor field final first fit flow flux force fraction frequency gain gel gradient group growth half heat height high hour humidity index initial intensity intercept interval kappa kind label last
lead length level lifetime light limit line load long loss low lower major male mass max maximum mean median mass middle min minimum minor mode model modulus molar noise normal number offset optimum order
origin outer oxygen pairs part peak percent period phase point polymer position power pressure probability product protein quality quantity radius range rank rate ratio reaction reference region relative residual
resistance response rest result rise run salt sample scale score series shape shift short side signal size slope small smooth solid solution speed spread stable standard state steps strain strength stress sum
surface temperature tension test thickness threshold time top total toughness transition treatment trend unit upper value variance velocity voltage volume water wave weight width yield young zero
""".split()


def test_no_short_or_common_name_that_inkscope_allows_belongs_to_latex(tmp_path):
    """LaTeX stops with an error if `\\newcommand` gets a name that exists."""
    names = [*WORDS, *(word.capitalize() for word in WORDS), *("".join(letters) for size in (1, 2, 3) for letters in product(ascii_letters, repeat=size))]
    checks = "\n".join(f"\\ifcsname {name}\\endcsname\\typeout{{TAKEN {name}.}}\\fi" for name in names if name not in TAKEN)
    (tmp_path / "main.tex").write_text(f"\\documentclass{{article}}\n\\usepackage{{amsmath,amssymb,graphicx}}\n\\begin{{document}}\n{checks}\nx\n\\end{{document}}\n", "utf-8")
    assert [line for line in run_latex(tmp_path).splitlines() if line.startswith("TAKEN")] == []
