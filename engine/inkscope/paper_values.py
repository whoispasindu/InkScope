"""What the reports and graphs of a project give now. Each one is calculated again only after its data or settings changed."""
import json
from collections import OrderedDict
from dataclasses import asdict, dataclass
from threading import Lock
from typing import Any

from .analysis_records import AnalysisSettings
from .figure_drawing import DrawnFigure, FigureDrawer
from .figure_records import FigureRecord
from .paper_changes import used_columns
from .paper_results import Result, paper_results
from .paper_store import fingerprint
from .problems import Problem
from .source_rows import Cancelled
from .workspace import Workspace

MOST_KEPT = 200


@dataclass(frozen=True)
class Found:
    """The results of a report, or why there are none"""

    results: dict[str, Result]
    problem: str = ""


@dataclass(frozen=True)
class FigureNow:
    drawn: DrawnFigure
    look: str
    settings: str
    columns: dict[str, set[str]]  # For each sheet what the figure uses of it


class PaperValues:
    def __init__(self) -> None:
        self._kept: OrderedDict[tuple[int, AnalysisSettings], Found] = OrderedDict()
        self._drawer, self._one_at_a_time = FigureDrawer(), Lock()

    def results(self, workspace: Workspace, report: str, cancelled: Cancelled) -> Found:
        settings = workspace.analysis(report).settings
        sheet = workspace.sheet(settings.table)
        key = (sheet.version, settings)
        with self._one_at_a_time:
            if key not in self._kept:
                try:
                    self._kept[key] = Found({result.key: result for result in paper_results(sheet, settings, cancelled)})
                except Problem as problem:
                    self._kept[key] = Found({}, str(problem))
                while len(self._kept) > MOST_KEPT:
                    self._kept.popitem(last=False)
            return self._kept[key]

    def figure(self, workspace: Workspace, figure: str, cancelled: Cancelled) -> FigureNow:
        with self._one_at_a_time:
            drawn = self._drawer.draw(workspace, figure, 0, cancelled)
        problem = next((panel.problem for panel in drawn.panels if panel.problem), "")
        if problem:
            raise Problem(problem)
        record, graphs, _, fits = workspace.to_draw(figure)
        used = [graphs[panel.graph] for panel in record.settings.shown if panel.graph] if isinstance(record, FigureRecord) else [record]
        if not used:
            raise Problem("This page has no graph yet.")
        lines = {fit: asdict(fits[fit]) for graph in used for fit in graph.settings.fits if fit in fits}
        columns: dict[str, set[str]] = {}
        for graph in used:
            sheet = workspace.sheet(graph.settings.table)
            for settings in (graph.settings, *(fits[fit] for fit in graph.settings.fits if fit in fits)):
                columns.setdefault(sheet.record.id, set()).update(used_columns(sheet, settings))
        own = fingerprint(json.loads(json.dumps([asdict(record.settings), [asdict(graph.settings) for graph in used], lines])))
        return FigureNow(drawn, fingerprint(_look(drawn)), own, columns)


def _look(drawn: DrawnFigure) -> Any:
    """Everything a reader can see. The names of the page and its graphs are not in the picture."""
    page = drawn.to_json() | {"name": ""}
    return _steady(page | {"panels": [panel | {"name": ""} for panel in page["panels"]]})


def _steady(value: Any) -> Any:
    """Without IDs, and without the last digits, which can differ between computers"""
    if isinstance(value, dict):
        return {key: _steady(item) for key, item in value.items() if key not in ("id", "graph", "row_id", "table")}
    if isinstance(value, (list, tuple)):
        return [_steady(item) for item in value]
    return float(f"{value:.9g}") if isinstance(value, float) else value
