"""The settings of a graph: which data it shows and how it looks.

A graph keeps no data. It is drawn from the table each time, so it can never be out of date. Styles belong to a curve
by its key, so they stay when the data changes. The key is the ID of the Y column, or `=` and the name of a group.
"""
import math
import re
from collections.abc import Iterable
from dataclasses import asdict, dataclass, field, fields, replace
from typing import Any

from .ids import COLUMN_ID, ID
from .problems import Problem

MANY_POINTS = 150
XY_KINDS = ("line", "scatter", "both", "stacked")
KINDS = (*XY_KINDS, "column", "histogram")
ERRORS = ("none", "sd", "se", "ci95")
SHAPES = ("circle", "square", "triangle", "diamond", "down")
DASHES = ("solid", "dashed", "dotted")
COLORS = ("#087aff", "#f0523a", "#0b957c", "#7551cb", "#c77700", "#c2378f", "#6b7280", "#111111")
FONTS = ("Arial", "Times New Roman")
MOST_CURVES = 50
MOST_BANDS = 10
MOST_NOTES = 100
MOST_STYLES = 1000  # Also of curves that are not in the graph now, so they come back as they were.
MOST_NAME = 200
LARGEST = 1e300

COLOR = re.compile(r"#[0-9a-f]{6}")
KEY = re.compile(r"c[1-9]\d{0,5}|=.{0,300}", re.DOTALL)


@dataclass(frozen=True)
class Style:
    """How one curve looks. Sizes and widths are in points."""

    color: str
    shape: str
    size: float = 4.0
    width: float = 1.5
    dash: str = "solid"
    hollow: bool = False
    show: bool = True
    name: str = ""  # Empty takes the name from the data


@dataclass(frozen=True)
class AxisSettings:
    """What is None or empty is chosen by InkScope. Dates are microseconds since 1970."""

    title: str | None = None
    low: float | None = None
    high: float | None = None
    step: float | None = None
    log: bool = False


@dataclass(frozen=True)
class ErrorSettings:
    show: str = "none"  # For an error column in the table, this says what its numbers are.
    band: bool = False
    cap: float = 1.5  # mm
    width: float = 0.75  # Points


@dataclass(frozen=True)
class Page:
    width: float = 120.0  # mm
    height: float = 84.0
    font: str = "Arial"
    size: float = 9.0  # Points


@dataclass(frozen=True)
class Note:
    x: float  # mm from the left and top of the page
    y: float
    text: str


@dataclass(frozen=True)
class GraphSettings:
    kind: str
    table: str
    x: str = ""  # Empty takes the nearest X column on the left of each Y column.
    ys: tuple[str, ...] = ()
    right: tuple[str, ...] = ()  # The Y columns that use the axis on the right
    group: str = ""
    same_x: str = "each"  # "mean" joins the rows with the same X
    offset: float = 60.0  # Of stacked curves, in percent of the largest curve
    bins: int = 0  # 0 chooses a good number
    bands: tuple[tuple[str, str], ...] = ()  # Shaded between two curves
    errors: ErrorSettings = field(default_factory=ErrorSettings)
    x_axis: AxisSettings = field(default_factory=AxisSettings)
    y_axis: AxisSettings = field(default_factory=AxisSettings)
    right_axis: AxisSettings = field(default_factory=AxisSettings)
    connect: str = "straight"
    grid: bool = False
    legend: bool = True
    legend_at: tuple[float, float] | None = None  # From 0 to 1 inside the axes. None chooses the emptiest corner.
    frame: bool = True
    small_ticks: bool = True
    ticks: str = "inside"
    page: Page = field(default_factory=Page)
    notes: tuple[Note, ...] = ()
    styles: dict[str, Style] = field(default_factory=dict)

    def columns(self) -> set[str]:
        """Every column that this graph names."""
        return {self.x, self.group, *self.ys, *self.right} - {""}


@dataclass(frozen=True)
class GraphRecord:
    id: str
    name: str
    settings: GraphSettings


def new_style(taken: Iterable[Style], size: float = 4.0) -> Style:
    """The first color that is free. After the last color, the colors start again with other shapes and dashes."""
    used = {(style.color, style.shape) for style in taken}
    for turn in range(len(SHAPES)):
        for i, color in enumerate(COLORS):
            shape = SHAPES[(i + turn) % len(SHAPES)]
            if (color, shape) not in used and not (turn == 0 and any(color == other for other, _ in used)):
                return Style(color, shape, size, dash=DASHES[turn % len(DASHES)])
    return Style(COLORS[len(used) % len(COLORS)], SHAPES[0], size)


def symbol_size(rows: int) -> float:
    """Many points get smaller symbols."""
    return 3.0 if rows > MANY_POINTS else 4.0


def with_styles(settings: GraphSettings, keys: Iterable[str], size: float = 4.0) -> GraphSettings:
    """Gives each curve without a style its own one, which it keeps from now on."""
    styles = dict(settings.styles)
    for key in keys:
        if key not in styles:
            styles[key] = new_style(styles.values(), size)
    return replace(settings, styles=styles)


def with_changes(settings: GraphSettings, changes: dict[str, Any]) -> GraphSettings:
    """`changes` holds only the changed parts. A part with parts of its own can be given partly too."""
    return read_settings(_merged(asdict(settings), changes))


def _merged(old: dict[str, Any], new: dict[str, Any]) -> dict[str, Any]:
    return old | {key: _merged(old[key], value) if isinstance(value, dict) and isinstance(old.get(key), dict) else value for key, value in new.items()}


def read_graph(value: Any) -> GraphRecord:
    """Refuses anything that InkScope could not have written itself."""
    data = _parts(value, GraphRecord)
    return GraphRecord(_word(data["id"], ID), read_graph_name(data["name"]), read_settings(data["settings"]))


def read_graph_name(value: Any) -> str:
    name = " ".join(_text(value, 10_000).split())
    if not name or len(name) > MOST_NAME:
        raise Problem(f"Type a name with at most {MOST_NAME} letters.")
    return name


def read_settings(value: Any) -> GraphSettings:
    data = _parts(value, GraphSettings)
    ys = _columns(data["ys"])
    settings = GraphSettings(
        kind=_one_of(data["kind"], KINDS), table=_word(data["table"], ID),
        x=_column_or_none(data["x"]), ys=ys, right=_columns(data["right"]), group=_column_or_none(data["group"]),
        same_x=_one_of(data["same_x"], ("each", "mean")), offset=_number(data["offset"], 0, 1000), bins=_bins(data["bins"]),
        bands=tuple(_band(item) for item in _list(data["bands"], MOST_BANDS)),
        errors=_errors(data["errors"]), x_axis=_axis(data["x_axis"]), y_axis=_axis(data["y_axis"]), right_axis=_axis(data["right_axis"]),
        connect=_one_of(data["connect"], ("straight", "smooth", "step")), grid=_yes_no(data["grid"]), legend=_yes_no(data["legend"]),
        legend_at=None if data["legend_at"] is None else _pair(data["legend_at"]), frame=_yes_no(data["frame"]),
        small_ticks=_yes_no(data["small_ticks"]), ticks=_one_of(data["ticks"], ("inside", "outside")), page=_page(data["page"]),
        notes=tuple(_note(item) for item in _list(data["notes"], MOST_NOTES)), styles=_styles(data["styles"]),
    )
    if settings.kind in ("column", "histogram"):
        if settings.y_axis.log or settings.y_axis.low not in (None, 0):
            raise Problem("Columns must start at zero. Otherwise their heights would mislead the reader.")
    return settings


def _refuse() -> None:
    raise Problem("The settings of this graph cannot be read.")


def _parts(value: Any, cls: type) -> dict[str, Any]:
    if not isinstance(value, dict) or set(value) != {item.name for item in fields(cls)}:
        _refuse()
    return value


def _text(value: Any, most: int) -> str:
    if not isinstance(value, str) or len(value) > most:
        _refuse()
    return value


def _word(value: Any, pattern: re.Pattern) -> str:
    if not isinstance(value, str) or not pattern.fullmatch(value):
        _refuse()
    return value


def _one_of(value: Any, allowed: tuple[str, ...]) -> str:
    if value not in allowed:
        _refuse()
    return value


def _yes_no(value: Any) -> bool:
    if type(value) is not bool:
        _refuse()
    return value


def _number(value: Any, least: float = -LARGEST, most: float = LARGEST) -> float:
    if type(value) not in (int, float) or not math.isfinite(value) or not least <= value <= most:
        _refuse()
    return float(value)


def _bins(value: Any) -> int:
    if type(value) is not int or (value != 0 and not 2 <= value <= 200):
        raise Problem("The number of bars must be a whole number from 2 to 200.")
    return value


def _list(value: Any, most: int) -> list[Any]:
    if not isinstance(value, (list, tuple)) or len(value) > most:
        _refuse()
    return list(value)


def _columns(value: Any) -> tuple[str, ...]:
    if isinstance(value, (list, tuple)) and len(value) > MOST_CURVES:
        raise Problem(f"A graph can have at most {MOST_CURVES} curves.")
    names = tuple(_word(item, COLUMN_ID) for item in _list(value, MOST_CURVES))
    if len(set(names)) != len(names):
        _refuse()
    return names


def _column_or_none(value: Any) -> str:
    return "" if value == "" else _word(value, COLUMN_ID)


def _pair(value: Any) -> tuple[float, float]:
    first, second = _list(value, 2) if isinstance(value, (list, tuple)) and len(value) == 2 else _refuse()
    return _number(first, 0, 1), _number(second, 0, 1)


def _band(value: Any) -> tuple[str, str]:
    first, second = _list(value, 2) if isinstance(value, (list, tuple)) and len(value) == 2 else _refuse()
    if first == second:
        raise Problem("Choose two different curves for the shaded band.")
    return _word(first, KEY), _word(second, KEY)


def _errors(value: Any) -> ErrorSettings:
    data = _parts(value, ErrorSettings)
    if data["show"] not in ERRORS:
        raise Problem("Say what the error bars show: standard deviation, standard error or 95% confidence interval.")
    return ErrorSettings(data["show"], _yes_no(data["band"]), _number(data["cap"], 0, 10), _number(data["width"], 0.1, 10))


def _axis(value: Any) -> AxisSettings:
    data = _parts(value, AxisSettings)
    low, high, step = (None if data[key] is None else _number(data[key]) for key in ("low", "high", "step"))
    axis = AxisSettings(None if data["title"] is None else _text(data["title"], 500), low, high, step, _yes_no(data["log"]))
    if axis.log and any(end is not None and end <= 0 for end in (low, high)):
        raise Problem("A logarithmic axis needs numbers above zero.")
    if low is not None and high is not None and low >= high:
        raise Problem("“From” must be smaller than “to”, so nothing was changed.")
    if step is not None and step <= 0:
        raise Problem("The step must be above zero.")
    return axis


def _page(value: Any) -> Page:
    data = _parts(value, Page)
    for key, name, least, most in (("width", "width", 40, 300), ("height", "height", 30, 250)):
        if not least <= _number(data[key]) <= most:
            raise Problem(f"Type a {name} between {least} and {most} mm.")
    return Page(float(data["width"]), float(data["height"]), _one_of(data["font"], FONTS), _number(data["size"], 4, 36))


def _note(value: Any) -> Note:
    data = _parts(value, Note)
    return Note(_number(data["x"], -1000, 1000), _number(data["y"], -1000, 1000), _text(data["text"], 1000))


def _styles(value: Any) -> dict[str, Style]:
    if not isinstance(value, dict) or len(value) > MOST_STYLES:
        _refuse()
    return {_word(key, KEY): _style(item) for key, item in value.items()}


def _style(value: Any) -> Style:
    data = _parts(value, Style)
    return Style(
        _word(data["color"], COLOR), _one_of(data["shape"], SHAPES), _number(data["size"], 0.5, 40), _number(data["width"], 0.1, 20),
        _one_of(data["dash"], DASHES), _yes_no(data["hollow"]), _yes_no(data["show"]), _text(data["name"], MOST_NAME),
    )
