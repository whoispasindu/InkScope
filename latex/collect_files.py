"""Collects the LaTeX files that come with the app. It compiles small papers with the usual classes, packages, styles and fonts,
and Tectonic downloads what they need. Then it compiles all of them again without the internet.

Run: python collect_files.py <path of the tectonic program> <new folder for the files> <new folder for the papers>
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import old_fonts
from tectonic import compile_paper, write_paper

CLASSES = """article report book letter amsart amsbook elsarticle IEEEtran revtex4-2 revtex4-1 acmart llncs svjour3 scrartcl scrreprt scrbook memoir beamer standalone extarticle
achemso mnras aastex631 aa moderncv article[twocolumn] article[a4paper,12pt] elsarticle[5p,times] elsarticle[3p,times] IEEEtran[journal] revtex4-2[aps,prl,reprint] acmart[sigconf]""".split()
PACKAGES = """abstract adjustbox afterpage algorithm algorithm2e algorithmicx algpseudocode amsfonts amsmath amssymb amsthm appendix array authblk balance bbm biblatex[backend=bibtex] biblatex[backend=bibtex,style=authoryear] bm bookmark booktabs
braket breakurl calc cancel caption ccaption changepage chemfig chngcntr circuitikz cite cleveref color colortbl comment csquotes datetime dcolumn diagbox doi dsfont eqnarray endfloat endnotes enumerate enumitem environ epsfig epstopdf esint
etoolbox eucal eurosym fancyhdr fancyvrb float floatrow flushend footmisc footnote fontspec framed fullpage geometry glossaries graphicx grffile hhline hyperref hyphenat ifthen indentfirst inputenc[utf8] isodate isotope lastpage latexsym lineno
lipsum listings longtable lscape mathrsfs mathtools mdframed mfirstuc mhchem[version=4] microtype minitoc multicol multirow natbib ncctools nicefrac nicematrix nomencl ntheorem numprint orcidlink overpic paralist parskip pdflscape pdfpages
pgfplots physics pifont placeins psfrag ragged2e relsize rotating savesym scalerel sectsty setspace sidecap siunitx soul stfloats stmaryrd subcaption subfig subfigure suffix tabu tabularx tabulary tcolorbox textcomp textgreek threeparttable tikz
tikz-cd titlesec titling tocbibind tocloft todonotes totcount trimclip ulem unicode-math units upgreek url varwidth verbatim vmargin wasysym wrapfig xcolor xfrac xltabular xparse xr xspace xurl zref""".split()
PACKAGES += [f"babel[{name}]" for name in "english british ngerman french spanish italian portuguese brazilian dutch swedish danish norsk finnish polish czech turkish".split()]
STYLES = """plain unsrt alpha abbrv ieeetr acm apalike plainnat unsrtnat abbrvnat elsarticle-num elsarticle-harv elsarticle-num-names IEEEtran IEEEtranN apsrev4-2 aipnum4-2 achemso naturemag spmpsci spbasic splncs04
ACM-Reference-Format mnras aasjournal amsplain chicago vancouver""".split()
FONTS = "lmodern mathptmx newtxtext times palatino helvet courier mathpazo kpfonts txfonts libertine charter tgtermes tgheros tgpagella".split()
SIZES = "5 6 7 8 9 10 10.95 12 14.4 17.28 20.74 24.88".split()
USUAL_SHAPES = [r"\upshape", r"\itshape", r"\scshape", r"\bfseries\upshape", r"\bfseries\itshape"]
OTHER_SHAPES = [family + shape for family in (r"\sffamily", r"\ttfamily") for shape in (r"\upshape", r"\itshape", r"\bfseries\upshape")] + [r"\slshape", r"\bfseries\slshape", r"\ttfamily\slshape", r"\sffamily\slshape"]
TEXT = r"Text \textbf{bold} \textit{italic \textbf{both}} \texttt{code} \textsc{caps} \textsf{sans} {\tiny a}{\small a}{\large a}{\Large a}{\Huge a} \textmu{} $a+\alpha\int_0^1\sum\mathbf{x}\mathcal{L}\mathrm{d}x\leq\infty$" + "\n"


def split(name):
    """`article[12pt]` gives `article` and `[12pt]`."""
    start = name.find("[")
    return (name, "") if start < 0 else (name[:start], name[start:])


def paper(kind="article", packages=(), style="", body=TEXT):
    name, options = split(kind)
    use = "".join("\\usepackage%s{%s}" % split(item)[::-1] for item in packages)
    cite = "\\cite{Sun2012}\\bibliographystyle{%s}\\bibliography{refs}" % style if style else ""
    return f"\\documentclass{options}{{{name}}}{use}\n\\begin{{document}}{body}{cite}\n\\end{{document}}\n"


def all_fonts():
    """Every shape in every size that LaTeX uses, so a paper never asks for a size that is missing. The rare shapes only in the sizes of normal text."""
    text = ""
    for size in SIZES:
        shapes = USUAL_SHAPES + (OTHER_SHAPES if 8 <= float(size) <= 12 else [])
        text += "\\fontsize{%s}{30}\\selectfont " % size + "".join("{%s Abc 1\u00e4\u00e9}" % shape for shape in shapes)
        text += r"$a\alpha\Gamma+\int_0^1\sum_{i}^{n}\mathbf{x}\boldsymbol{\beta}\mathcal{L}\mathrm{d}x\mathbb{R}\mathfrak{g}\leq\infty\left(\frac{a}{b}\right)$" + "\n\n"
    return text


def papers():
    jobs = {f"class {item}": paper(item) for item in CLASSES}
    jobs |= {f"package {item}": paper(packages=[item]) for item in PACKAGES}
    jobs |= {f"style {item}": paper(packages=["natbib"], style=item) for item in STYLES}
    for first in ([], ["fontenc[T1]"]):
        for font in ["", *FONTS]:
            jobs[f"fonts {font or 'of LaTeX'} {'T1' if first else ''}".strip()] = paper(packages=[*first, *([font] if font else []), "amsmath", "amssymb", "bm"], body=all_fonts())
    return jobs | {"fonts with old names": old_fonts.sample()}


def main(program, files, work):
    def run(item, proxy):
        number, (name, text) = item
        pdf, words = compile_paper(write_paper(work / f"paper {number}", text), *(["--only-cached"] if proxy else []), files=files, program=program, **({} if proxy else {"proxy": None}))
        wrong = [line for line in words.splitlines() if line.startswith(("! ", "error"))]
        return name, "" if pdf else (wrong or ["no PDF"])[0][:140]

    jobs = list(enumerate(papers().items()))
    files.mkdir(parents=True)
    print("First paper:", run(jobs[0], proxy=False)[1] or "good")  # It makes the format, which all others use.
    with ThreadPoolExecutor(os.cpu_count() or 2) as pool:
        online = dict(pool.map(lambda item: run(item, proxy=False), jobs))
        offline = dict(pool.map(lambda item: run(item, proxy=True), jobs))
    for name, wrong in online.items():
        if wrong:
            print(f"Does not work with Tectonic: {name}: {wrong}")
    lost = {name: wrong for name, wrong in offline.items() if wrong and not online[name]}
    if lost:
        raise SystemExit(f"These papers work only with the internet: {lost}")
    print(f"{sum(not wrong for wrong in offline.values())} of {len(jobs)} papers work without the internet")


if __name__ == "__main__":
    main(*(Path(name).resolve() for name in sys.argv[1:4]))
