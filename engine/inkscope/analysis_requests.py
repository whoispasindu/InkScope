"""The requests of the Analysis screen: calculating, and every change to an analysis."""
from collections.abc import Callable
from dataclasses import asdict
from typing import TYPE_CHECKING, Any

from .analysis_records import read_analysis_settings, with_analysis_changes
from .sheet_requests import Request
from .source_rows import Cancelled

if TYPE_CHECKING:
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
