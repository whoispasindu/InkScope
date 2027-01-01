"""The first files of a new paper. They are normal LaTeX files that also work in Overleaf and in every other LaTeX editor."""
from .problems import Problem

LAYOUTS = {
    "two": r"\documentclass[5p,twocolumn,times]{elsarticle}",
    "one": r"\documentclass[preprint,12pt]{elsarticle}",
}
RESULTS_COMMENT = "% The numbers and graphs from InkScope"
SPECIAL = str.maketrans({
    "\\": r"\textbackslash{}", "{": r"\{", "}": r"\}", "%": r"\%", "&": r"\&", "#": r"\#", "_": r"\_", "$": r"\$", "~": r"\textasciitilde{}", "^": r"\textasciicircum{}",
})
ARTICLE = r"""<class>
\usepackage{graphicx}
\usepackage{amsmath}
\usepackage{booktabs}
\usepackage{hyperref}

<comment>
\input{generated/results}
\begin{document}
\begin{frontmatter}
\title{<title>}
\author{Your name}
\affiliation{organization={Your institute}}
\begin{abstract}
Write a short summary here.
\end{abstract}
\begin{keyword}
First keyword \sep Second keyword
\end{keyword}
\end{frontmatter}

\section{Introduction}
\label{sec:introduction}
Write here what you ask, and why.

\section{Methods}
\label{sec:methods}
Write here what you did.

\section{Results}
\label{sec:results}
Write here what you found.

\section{Discussion}
\label{sec:discussion}
Write here what it means.

\bibliographystyle{elsarticle-num}
\bibliography{refs}
\end{document}
"""
EMPTY = r"""\documentclass{article}
\usepackage{graphicx}
\usepackage{amsmath}

<comment>
\input{generated/results}
\title{<title>}
\begin{document}
\maketitle

Start writing here.

\end{document}
"""
SOURCES = """% The sources that you cite. Most journals and search pages can give you an entry like this one:
%
% @article{Name2026,
%   author  = {Name, First and Other, Second},
%   title   = {The title of the article},
%   journal = {The journal},
%   year    = {2026}
% }
"""


def first_files(title: str, layout: str) -> dict[str, str]:
    """`layout` is `two`, `one` or `empty`."""
    words = " ".join(title.split())
    if not words:
        raise Problem("Give your paper a title. You can change it at any time.")
    main = EMPTY if layout == "empty" else ARTICLE.replace("<class>", LAYOUTS[layout])
    return {"main.tex": main.replace("<comment>", RESULTS_COMMENT).replace("<title>", words.translate(SPECIAL)), "refs.bib": SOURCES}
