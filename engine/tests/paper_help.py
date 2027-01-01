"""A small paper with linked numbers, for the tests of the Manuscript tab."""
from typing import Any

from conftest import go_on
from inkscope.analysis_records import AnalysisSettings
from inkscope.compare_settings import CompareSettings
from inkscope.graph_records import GraphSettings
from inkscope.paper_requests import PaperRequests
from inkscope.sheet_requests import SheetRequests

DATA = "batch,strength (MPa)\nA,10\nA,12\nA,14\nA,16\nB,16\nB,17\nB,18\nB,19\n"
MAIN = r"""\documentclass{article}
\usepackage{graphicx}
\input{generated/results}
\title{Strength of two batches}
\begin{document}
\maketitle
Batch B was stronger than batch A (\meanB{} and \meanA{} MPa).
\input{sections/results}
\end{document}
"""
RESULTS = r"""\section{Results}
% The old mean was \meanA{}.
The mean strength of batch A was \meanA{} MPa. We made four samples.

Batch B was significantly stronger (p \pAB{}).
\begin{figure}
  \includegraphics{generated/figures/strength.pdf}
  \caption{Strength of batch A (mean \meanA{} MPa).}
\end{figure}
\begin{tabular}{lr}
  Batch & Mean \\
  A & \meanA{} \\
  B & \meanB{} \\
\end{tabular}
"""
NO_LINES = {"ends": [], "color": "#111111", "width": 0.25}
PANEL = {"place": 0, "plot": {"left": 10.0, "top": 5.0, "width": 60.0, "height": 40.0}, "bar_width": 5.0, "grid": NO_LINES, "frame": NO_LINES, "marks": NO_LINES, "legend": None, "texts": []}
MARKS = {"panels": [PANEL], "texts": []}


class Author:
    """Does what a person does on the Manuscript tab, with a project and a folder for the paper."""

    def __init__(self, workspace: Any, folder: Any) -> None:
        self.workspace, self.folder = workspace, folder
        self.table = workspace.describe()["tables"][0]["id"]
        self._ask = PaperRequests(lambda: workspace, go_on).operations
        self._sheet = SheetRequests(lambda: workspace, go_on).operations

    def ask(self, operation: str, **values: Any) -> Any:
        return self._ask[operation]({"folder": str(self.folder), **values})

    def write(self, files: dict[str, str]) -> None:
        for name, text in files.items():
            (self.folder / name).parent.mkdir(parents=True, exist_ok=True)
            (self.folder / name).write_text(text, "utf-8", newline="\n")

    def link(self) -> None:
        self.ask("link_paper", source="folder", main="main.tex")

    def reports(self) -> None:
        """The means of both batches, and a test between them"""
        self.means = self.workspace.add_analysis("Descriptive statistics 1", AnalysisSettings("statistics", self.table, ("c2",), group="c1"))
        self.test = self.workspace.add_analysis("Compare groups 1", AnalysisSettings("compare", self.table, ("c2",), group="c1", compare=CompareSettings("two", "welch_t")))

    def number(self, name: str, report: str, result: str, decimals: int = 1) -> Any:
        return self.ask("link_number", name=name, report=report, result=result, decimals=decimals)

    def graph(self, name: str = "Strength") -> str:
        """Makes and links a graph, and returns the ID of the graph."""
        graph = self.workspace.add_graph(name, GraphSettings("box", self.table, group="c1", ys=("c2",)))
        self.ask("link_figure", figure=graph, file=self.draw(graph))
        return graph

    def draw(self, graph: str) -> str:
        return self.ask("draw_paper_figure", figure=graph, marks=MARKS)["file"]

    def everything(self) -> None:
        self.write({"main.tex": MAIN, "sections/results.tex": RESULTS})
        self.link()
        self.reports()
        self.number("meanA", self.means, "numbers:mean:=A")
        self.number("meanB", self.means, "numbers:mean:=B")
        self.number("pAB", self.test, "test:p:test", 3)
        self.graph()

    def set(self, row: int, text: str) -> None:
        self._sheet["set_cell"]({"table": self.table, "row": row - 1, "column": "c2", "text": text})

    @property
    def review(self) -> dict[str, Any]:
        return self.ask("paper")["review"]

    def shown(self, name: str) -> dict[str, Any]:
        return next(number for number in self.review["numbers"] if number["name"] == name)

    def approve(self, *causes: str, **other: Any) -> Any:
        """Reads everything, draws the changed graphs and approves."""
        review = self.review
        picked = list(causes) or [cause["id"] for cause in review["causes"]]
        figures = [{"link": figure["id"], "file": self.draw(figure["figure"])} for figure in review["figures"] if figure["causes"] and set(figure["causes"]) <= set(picked)]
        read = [place["key"] for place in review["places"] if place["read_again"]]
        return self.ask("approve_paper", **({"causes": picked, "note": "", "read": read, "figures": figures, "seen": review["seen"]} | other))

    @property
    def results(self) -> str:
        return (self.folder / "generated" / "results.tex").read_text("utf-8")

    def picture(self) -> bytes:
        return (self.folder / "generated" / "figures" / "strength.pdf").read_bytes()
