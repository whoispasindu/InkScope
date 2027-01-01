"""Calculates everything on a page: where each panel stands, how its graph looks here, and its curves and axes."""
import json
from collections import OrderedDict
from dataclasses import asdict, dataclass, replace
from typing import Any

from .analysis_records import AnalysisSettings
from .curve_colors import looks
from .figure_records import LAYOUTS, FigureRecord, FigureSettings, Panel, panel_settings
from .graph_drawing import draw
from .graph_records import MARK_KINDS, ErrorSettings, GraphRecord, GraphSettings, Page, Style, with_styles
from .problems import Problem
from .source_rows import Cancelled
from .workspace import Workspace
from .worksheet import Worksheet

MOST_KEPT = 24  # Drawings of the last panels, so a new color or font does not read the data again
HEIGHTS = (30.0, 250.0)


@dataclass(frozen=True)
class Place:
    """Where a panel stands on the page, in mm, and its column, row and width in columns"""

    x: float
    y: float
    width: float
    height: float
    column: int = 0
    row: int = 0
    span: int = 1


@dataclass
class DrawnPanel:
    place: Place
    letter: str
    graph: GraphRecord | None = None
    sheet: Worksheet | None = None
    settings: GraphSettings | None = None
    drawing: dict[str, Any] | None = None
    problem: str = ""
    changed: bool = False  # Looks different from its graph
    x_hidden: bool = False  # The panel below has the same X axis and shows its numbers
    x_above: bool = False  # The panel above uses the X axis of this one

    def to_json(self) -> dict[str, Any]:
        return asdict(self.place) | {
            "letter": self.letter, "graph": self.graph.id if self.graph else "", "name": self.graph.name if self.graph else "",
            "settings": self.settings and asdict(self.settings), "drawing": self.drawing, "problem": self.problem,
            "changed": self.changed, "x_hidden": self.x_hidden, "x_above": self.x_above,
        }


@dataclass
class DrawnFigure:
    id: str
    name: str
    width: float
    height: float
    font: str
    size: float
    align: bool
    can_share_x: bool
    panels: list[DrawnPanel]

    def to_json(self) -> dict[str, Any]:
        return {key: value for key, value in vars(self).items() if key != "panels"} | {"panels": [panel.to_json() for panel in self.panels]}


def places(settings: FigureSettings, width: float) -> tuple[float, list[Place]]:
    """The height of the page and the place of each panel."""
    layout, gap, height = LAYOUTS[settings.layout], settings.gap, settings.panel_height
    columns, rows = max(column + span for column, _, span in layout), max(row for _, row, _ in layout) + 1
    one = (width - gap * (columns - 1)) / columns
    if one < 10:
        raise Problem("The panels are too narrow. Choose a wider page or less space between.")
    found = [Place(column * (one + gap), row * (height + gap), one * span + gap * (span - 1), height, column, row, span) for column, row, span in layout]
    return rows * height + gap * (rows - 1), found


def panel_letter(letters: str, place: int) -> str:
    letter = "abcdef"[place]
    return {"a": letter, "A": letter.upper(), "(a)": f"({letter})", "none": ""}[letters]


class FigureDrawer:
    def __init__(self) -> None:
        self._kept: OrderedDict[str, dict[str, Any]] = OrderedDict()
        self._fits: dict[str, AnalysisSettings] = {}

    def draw(self, workspace: Workspace, item_id: str, width: float, cancelled: Cancelled) -> DrawnFigure:
        """A page, or a single graph as a page of its own. A width of 0 takes the one it was made with."""
        item, graphs, sheets, self._fits = workspace.to_draw(item_id)
        if isinstance(item, GraphRecord):
            return self._graph(item, sheets[item.settings.table], width, cancelled)
        return self._page(item, graphs, sheets, width or item.settings.width, cancelled)

    def _graph(self, graph: GraphRecord, sheet: Worksheet, width: float, cancelled: Cancelled) -> DrawnFigure:
        page = graph.settings.page
        if width and width != page.width:  # The same shape, but not so high that it does not fit on paper
            page = replace(page, width=width, height=round(min(max(page.height * width / page.width, HEIGHTS[0]), HEIGHTS[1]), 2))
        panel = DrawnPanel(Place(0.0, 0.0, page.width, page.height), "", graph, sheet)
        self._fill(panel, replace(graph.settings, page=page), {}, "own", cancelled)
        return DrawnFigure(graph.id, graph.name, page.width, page.height, page.font, page.size, True, False, [panel])

    def _page(self, figure: FigureRecord, graphs: dict[str, GraphRecord], sheets: dict[str, Worksheet], width: float, cancelled: Cancelled) -> DrawnFigure:
        settings = figure.settings
        height, found = places(settings, width)
        panels = [DrawnPanel(place, panel_letter(settings.letters, i)) for i, place in enumerate(found)]
        for panel, record in zip(panels, settings.shown, strict=True):
            if record.graph:
                panel.graph, panel.changed = graphs[record.graph], bool(record.changes)
                panel.sheet = sheets[panel.graph.settings.table]
                self._fill(panel, _on_page(panel, record, settings), record.changes, settings.colors, cancelled)
        rows = _same_x(panels)
        if settings.share_x:
            for group in rows:
                self._share_x(group, cancelled)
        return DrawnFigure(figure.id, figure.name, width, height, settings.font, settings.size, settings.align, bool(rows), panels)

    def _fill(self, panel: DrawnPanel, settings: GraphSettings, changes: dict[str, Any], colors: str, cancelled: Cancelled) -> None:
        try:
            panel.drawing = self._drawing(panel.sheet, settings, cancelled)
        except Problem as problem:
            panel.problem = str(problem)
        else:
            panel.settings = _with_looks(settings, [curve["key"] for curve in panel.drawing["curves"]], panel.sheet.rows, changes, colors)

    def _share_x(self, group: list[DrawnPanel], cancelled: Cancelled) -> None:
        """All panels get the range that shows the data of each. Only the last one shows the numbers."""
        low = min(panel.drawing["x_axis"]["low"] for panel in group)
        high = max(panel.drawing["x_axis"]["high"] for panel in group)
        for panel in group:
            x_axis = replace(panel.settings.x_axis, low=low, high=high)
            panel.drawing = self._drawing(panel.sheet, replace(panel.settings, x_axis=x_axis), cancelled)
            panel.x_hidden, panel.x_above = panel is not group[-1], panel is not group[0]

    def _drawing(self, sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled) -> dict[str, Any]:
        needed = _calculated_part(settings)
        fits = {fit: self._fits[fit] for fit in needed.fits}
        key = json.dumps([sheet.version, asdict(needed), [asdict(fit) for fit in fits.values()]])
        found = self._kept.pop(key, None) or draw(sheet, needed, cancelled, fits)
        self._kept[key] = found
        while len(self._kept) > MOST_KEPT:
            self._kept.popitem(last=False)
        return found


def _calculated_part(settings: GraphSettings) -> GraphSettings:
    """The settings without everything that only changes the look."""
    return GraphSettings(
        settings.kind, settings.table, settings.x, settings.ys, settings.right, settings.group, settings.second, settings.same_x, settings.offset, settings.bins, settings.bands,
        ErrorSettings(settings.errors.show), settings.boxes, settings.marks, settings.x_axis, settings.y_axis, settings.right_axis,
        page=Page(settings.page.width, settings.page.height, size=settings.page.size if settings.kind in MARK_KINDS else Page.size),  # Marks need room for their text.
        excluded=settings.excluded, fits=settings.fits,
        styles={key: Style("#111111", "circle", show=style.show, name=style.name) for key, style in settings.styles.items()},
    )


def _on_page(panel: DrawnPanel, record: Panel, settings: FigureSettings) -> GraphSettings:
    """The graph in the size and the text of the page. Its notes keep their place on the way from one edge to the other."""
    own, place = panel_settings(record, panel.graph), panel.place
    notes = tuple(replace(note, x=note.x * place.width / own.page.width, y=note.y * place.height / own.page.height) for note in own.notes)
    return replace(own, page=Page(place.width, place.height, settings.font, settings.size), notes=notes)


def _with_looks(settings: GraphSettings, keys: list[str], rows: int, changes: dict[str, Any], colors: str) -> GraphSettings:
    """Gives every curve a style. The colors of the page win, but a dash or a symbol that was chosen for this panel stays."""
    settings = with_styles(settings, keys, rows)
    if colors == "own":
        return settings
    styles = dict(settings.styles)
    for key, look in looks(keys, settings.kind, colors).items():
        chosen = {part: value for part, value in changes.get("styles", {}).get(key, {}).items() if part != "color"}
        styles[key] = replace(styles[key], **(look | chosen))
    return replace(settings, styles=styles)


def _same_x(panels: list[DrawnPanel]) -> list[list[DrawnPanel]]:
    """Panels one above the other that can use the same X axis: the same title, the same scale, and the same place."""
    groups: list[list[DrawnPanel]] = []
    for panel in panels:
        axis = panel.drawing and panel.drawing["x_axis"]
        if not axis or axis["kind"] == "names":
            continue
        above = next((group for group in groups if _continues(group[-1], panel)), None)
        if above:
            above.append(panel)
        else:
            groups.append([panel])
    return [group for group in groups if len(group) > 1]


def _continues(above: DrawnPanel, below: DrawnPanel) -> bool:
    a, b = above.place, below.place
    same = all(above.drawing["x_axis"][part] == below.drawing["x_axis"][part] for part in ("title", "kind", "log"))
    return same and (a.column, a.span, a.row + 1) == (b.column, b.span, b.row)
