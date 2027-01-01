"""A figure: one page with several graphs, as it stands in a paper.

A figure keeps no copy of its graphs. Each panel knows its graph and only the settings that are different on this page.
"""
from dataclasses import asdict, dataclass, field, replace
from typing import Any

from .checked_values import list_of, number, one_of, parts, refuse, text, word, yes_no
from .graph_records import FONTS, GROUP_KINDS, XY_KINDS, GraphRecord, GraphSettings, merged, read_graph_name, with_changes
from .ids import ID
from .problems import Problem

# For each layout the place of every panel: column, row, and how many columns it is wide.
LAYOUTS = {
    "two": ((0, 0, 1), (1, 0, 1)),
    "stack": ((0, 0, 1), (0, 1, 1)),
    "top": ((0, 0, 2), (0, 1, 1), (1, 1, 1)),
    "three": ((0, 0, 1), (1, 0, 1), (2, 0, 1)),
    "four": ((0, 0, 1), (1, 0, 1), (0, 1, 1), (1, 1, 1)),
    "six": ((0, 0, 1), (1, 0, 1), (0, 1, 1), (1, 1, 1), (0, 2, 1), (1, 2, 1)),
}
MOST_PANELS = 6
LETTERS = ("a", "A", "(a)", "none")
COLORS = ("own", "safe", "bw")
# What a panel can change. The data always comes from the graph, and size and text from the page.
OWN_IN_PANEL = {
    "kind", "bins", "errors", "boxes", "marks", "x_axis", "y_axis", "right_axis", "connect", "grid", "legend", "legend_at", "frame", "small_ticks", "ticks", "styles",
}


@dataclass(frozen=True)
class Panel:
    graph: str = ""  # Empty for an empty panel
    changes: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class FigureSettings:
    """Sizes in mm, the text size in points."""

    layout: str = "two"
    width: float = 180.0
    panel_height: float = 64.0
    gap: float = 4.0
    font: str = "Arial"
    size: float = 8.0
    letters: str = "a"
    colors: str = "own"
    align: bool = True
    share_x: bool = False
    caption: str | None = None  # None lets InkScope write it
    # Always six. The ones that do not fit the layout wait for a larger one.
    panels: tuple[Panel, ...] = (Panel(),) * MOST_PANELS

    @property
    def shown(self) -> tuple[Panel, ...]:
        return self.panels[: len(LAYOUTS[self.layout])]


@dataclass(frozen=True)
class FigureRecord:
    id: str
    name: str
    settings: FigureSettings


def read_figure(value: Any, graphs: dict[str, GraphRecord]) -> FigureRecord:
    """Refuses anything that InkScope could not have written itself."""
    data = parts(value, FigureRecord)
    return FigureRecord(word(data["id"], ID), read_graph_name(data["name"]), read_figure_settings(data["settings"], graphs))


def read_figure_settings(value: Any, graphs: dict[str, GraphRecord]) -> FigureSettings:
    data = parts(value, FigureSettings)
    for key, name, least, most in (("width", "width", 40, 300), ("panel_height", "panel height", 20, 200), ("gap", "space", 0, 30)):
        if not least <= number(data[key]) <= most:
            raise Problem(f"Type a {name} between {least} and {most} mm.")
    panels = tuple(_panel(item, graphs) for item in list_of(data["panels"], MOST_PANELS))
    if len(panels) != MOST_PANELS:
        refuse()
    return FigureSettings(
        one_of(data["layout"], tuple(LAYOUTS)), float(data["width"]), float(data["panel_height"]), float(data["gap"]),
        one_of(data["font"], FONTS), number(data["size"], 4, 36), one_of(data["letters"], LETTERS), one_of(data["colors"], COLORS),
        yes_no(data["align"]), yes_no(data["share_x"]), None if data["caption"] is None else text(data["caption"], 10_000), panels,
    )


def with_figure_changes(settings: FigureSettings, changes: dict[str, Any], graphs: dict[str, GraphRecord]) -> FigureSettings:
    return read_figure_settings(asdict(settings) | changes, graphs)


def with_panel_changes(settings: FigureSettings, place: int, changes: dict[str, Any] | None, graphs: dict[str, GraphRecord]) -> FigureSettings:
    """Adds changes to one panel. None forgets all of them, so the panel looks like its graph again."""
    if not 0 <= place < MOST_PANELS or not settings.panels[place].graph:
        raise Problem("This panel is empty. Add a graph to it first.")
    before = settings.panels[place]
    after = _panel({"graph": before.graph, "changes": {} if changes is None else merged(before.changes, changes)}, graphs)
    return replace(settings, panels=(*settings.panels[:place], after, *settings.panels[place + 1 :]))


def fits(panel: Panel, graph: GraphRecord) -> bool:
    """False if the graph changed so much that the changes of this panel make no sense any more."""
    try:
        panel_settings(panel, graph)
        return True
    except Problem:
        return False


def panel_settings(panel: Panel, graph: GraphRecord) -> GraphSettings:
    """The graph as it looks in this panel. Refuses every value that a graph would refuse too."""
    if "kind" in panel.changes and not any(panel.changes["kind"] in kinds and graph.settings.kind in kinds for kinds in (XY_KINDS, GROUP_KINDS)):
        refuse()  # Another kind needs other data.
    return with_changes(graph.settings, panel.changes)


def _panel(value: Any, graphs: dict[str, GraphRecord]) -> Panel:
    data = parts(value, Panel)
    changes = data["changes"]
    if not isinstance(changes, dict) or not set(changes) <= OWN_IN_PANEL:
        refuse()
    if data["graph"] == "":
        if changes:
            refuse()
        return Panel()
    graph = graphs.get(word(data["graph"], ID))
    if graph is None:
        raise Problem("This graph is not in the project any more.")
    panel = Panel(graph.id, changes)
    panel_settings(panel, graph)
    return panel
