"""The requests of the graph screens: drawing, suggestions, and every change to a graph."""
from collections.abc import Callable
from typing import TYPE_CHECKING, Any

from .graph_records import read_settings, symbol_size, with_changes, with_styles
from .sheet_requests import Request
from .source_rows import Cancelled

if TYPE_CHECKING:
    from .graph_records import GraphSettings
    from .worksheet import Worksheet
    from .workspace import Workspace

CHOOSE_CURVES = {"kind", "table", "x", "ys", "group"}  # A change of these can bring new curves.


class GraphRequests:
    def __init__(self, opened: Callable[[], "Workspace"], cancelled: Cancelled) -> None:
        self._opened, self._cancelled = opened, cancelled
        self.operations: dict[str, Callable[[Request], Any]] = {
            "draw_graph": self._draw_graph,
            "suggest_graph": self._suggest_graph,
            "graph_kinds": self._graph_kinds,
            "color_curves": self._color_curves,
            "add_graph": self._add_graph,
            "change_graph": self._change_graph,
            "remove_graph": self._remove_graph,
        }

    def _sheet(self, table: str) -> "Worksheet":
        """The table without its excluded values"""
        return self._opened().sheet(table).used()

    def _done(self, graph: str = "", note: str = "") -> dict[str, Any]:
        return {"project": self._opened().describe(), "note": note, "graph": graph}

    def _draw_graph(self, request: Request) -> dict[str, Any]:
        """Takes settings and not an ID, so a graph can be seen before it is added to the project."""
        from .graph_drawing import draw
        settings = read_settings(request["graph"])
        return draw(self._sheet(settings.table), settings, self._cancelled, self._opened().fits())

    def _suggest_graph(self, request: Request) -> dict[str, Any]:
        from .graph_choices import suggest
        return suggest(self._sheet(request["table"]), self._cancelled)

    def _graph_kinds(self, request: Request) -> list[dict[str, Any]]:
        from .graph_choices import all_kinds
        settings = read_settings(request["graph"])
        return all_kinds(self._sheet(settings.table), settings, self._cancelled)

    def _color_curves(self, request: Request) -> dict[str, dict[str, Any]]:
        """What to change in the style of each curve to get one of the sets of colors."""
        from .curve_colors import looks
        from .graph_groups import curve_keys
        settings = read_settings(request["graph"])
        return looks(curve_keys(self._sheet(settings.table), settings, self._cancelled), settings.kind, request["colors"])

    def _styled(self, settings: "GraphSettings") -> "GraphSettings":
        """New curves get a color now and keep it."""
        from .graph_groups import curve_keys
        sheet = self._sheet(settings.table)
        return with_styles(settings, curve_keys(sheet, settings, self._cancelled), symbol_size(sheet.rows))

    def _add_graph(self, request: Request) -> dict[str, Any]:
        settings = self._styled(read_settings(request["graph"]))
        return self._done(self._opened().add_graph(request["name"], settings))

    def _change_graph(self, request: Request) -> dict[str, Any]:
        workspace, changes = self._opened(), dict(request["changes"])
        before = workspace.graph(request["graph"])
        name = changes.pop("name", before.name)
        settings = with_changes(before.settings, changes)
        if CHOOSE_CURVES & set(changes):
            settings = self._styled(settings)
        note = workspace.change_graph(before.id, name, settings)
        return self._done(before.id, note)

    def _remove_graph(self, request: Request) -> dict[str, Any]:
        self._opened().remove_graph(request["graph"])
        return self._done()
