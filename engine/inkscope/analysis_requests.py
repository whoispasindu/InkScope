"""The requests of the Analysis screen: calculating, and every change to an analysis."""
from collections.abc import Callable
from dataclasses import asdict
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .analysis_records import read_analysis_settings, with_analysis_changes
from .sheet_requests import Request
from .source_rows import Cancelled

if TYPE_CHECKING:
    from .result_table import ResultTable
    from .workspace import Workspace


class AnalysisRequests:
    def __init__(self, opened: Callable[[], "Workspace"], cancelled: Cancelled) -> None:
        self._opened, self._cancelled = opened, cancelled
        self.operations: dict[str, Callable[[Request], Any]] = {
            "run_analysis": self._run_analysis,
            "move_analysis": self._move_analysis,
            "add_analysis": self._add_analysis,
            "change_analysis": self._change_analysis,
            "remove_analysis": self._remove_analysis,
            "exclude_points": self._exclude_points,
            "graphs_for_line": self._graphs_for_line,
            "copy_results": self._copy_results,
            "save_results": self._save_results,
            "sheet_from_results": self._sheet_from_results,
        }

    def _done(self, analysis: str = "") -> dict[str, Any]:
        return {"project": self._opened().describe(), "note": "", "analysis": analysis}

    def _run_analysis(self, request: Request) -> dict[str, Any]:
        """Takes settings and not an ID, so a result can be seen before anything changes. `without` leaves out more cells, for the same reason."""
        from .analysis_run import run_analysis
        from .exclusions import exclude
        settings = read_analysis_settings(request["analysis"])
        sheet = self._opened().sheet(settings.table)
        if request.get("without"):
            sheet = exclude(sheet, request["without"], "Only a try")
        return run_analysis(sheet, settings, self._cancelled)

    def _move_analysis(self, request: Request) -> dict[str, Any]:
        """The settings for another table. Nothing changes yet."""
        from .sheet_matching import on_other_sheet
        settings, workspace = read_analysis_settings(request["analysis"]), self._opened()
        moved, notes = on_other_sheet(settings, workspace.sheet(settings.table), workspace.sheet(request["table"]))
        return {"analysis": asdict(moved), "notes": notes}

    def _add_analysis(self, request: Request) -> dict[str, Any]:
        return self._done(self._opened().add_analysis(request["name"], read_analysis_settings(request["analysis"])))

    def _change_analysis(self, request: Request) -> dict[str, Any]:
        workspace, changes = self._opened(), dict(request["changes"])
        before = workspace.analysis(request["analysis"])
        name = changes.pop("name", before.name)
        workspace.change_analysis(before.id, name, with_analysis_changes(before.settings, changes))
        return self._done(before.id)

    def _remove_analysis(self, request: Request) -> dict[str, Any]:
        self._opened().remove_analysis(request["analysis"])
        return self._done()

    def _exclude_points(self, request: Request) -> dict[str, Any]:
        """All points of one dataset inside the range of the settings, for example a part that was selected in a graph"""
        from .analysis_data import rows_of
        from .exclusions import exclude
        settings, workspace = read_analysis_settings(request["analysis"]), self._opened()
        sheet = workspace.sheet(settings.table)
        column, rows = rows_of(sheet, settings, request["key"], self._cancelled)
        workspace.change(exclude(sheet, [{"row": row, "column": column} for row in rows], request["reason"]))
        return self._done()

    def _graphs_for_line(self, request: Request) -> dict[str, Any]:
        """The graphs that have a curve of this fit, and the settings for a new one"""
        from .fitted_lines import can_show, graph_of_fit
        workspace = self._opened()
        fit = workspace.analysis(request["analysis"])
        sheet = workspace.sheet(fit.settings.table).used()
        graphs = [
            {"id": graph.id, "name": graph.name, "shown": fit.id in graph.settings.fits}
            for graph in workspace.graphs_by_id().values() if can_show(sheet, graph.settings, fit.settings)
        ]
        return {"graphs": graphs, "new": asdict(graph_of_fit(sheet, fit, self._cancelled))}

    def _results(self, analysis: str) -> "ResultTable":
        from .analysis_run import run_analysis
        from .result_table import ResultColumn, result_table
        workspace = self._opened()
        settings = workspace.analysis(analysis).settings
        sheet = workspace.sheet(settings.table)
        group = sheet.columns.get(settings.group)
        heading = group and ResultColumn(group.name, group.unit, "X" if group.kind == "number" else "Label", group.kind)
        return result_table(run_analysis(sheet, settings, self._cancelled), heading)

    def _copy_results(self, request: Request) -> dict[str, Any]:
        table = self._results(request["analysis"])
        return {"text": table.text("\t"), "rows": len(table.rows) + 1, "columns": len(table.columns)}

    def _save_results(self, request: Request) -> dict[str, Any]:
        from .csv_files import save_table
        return {"rows": save_table(Path(request["path"]), self._results(request["analysis"]).write)}

    def _sheet_from_results(self, request: Request) -> dict[str, Any]:
        """The numbers as they are now. The CSV file with them becomes the original file of the new sheet."""
        from .result_table import import_results
        workspace = self._opened()
        table = self._results(request["analysis"])
        if workspace.unsaved:
            workspace.save()
        added = import_results(workspace.project, table, workspace.analysis(request["analysis"]).name, self._cancelled)
        workspace.take_from_project()
        return {"table": added, "project": workspace.describe()}
