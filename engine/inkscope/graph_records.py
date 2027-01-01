"""The settings of a graph: which data it shows and how it looks.

A graph keeps no data. It is drawn from the table each time, so it can never be out of date. Styles belong to a curve
by its key, so they stay when the data changes. The key is the ID of the Y column, or `=` and the name of a group.
"""
import re
from collections.abc import Iterable
from dataclasses import asdict, dataclass, field, replace
from typing import Any

from .checked_values import column_or_none, list_of, number, one_of, parts, refuse, text, word, yes_no
from .ids import COLUMN_ID, ID
from .problems import Problem

MANY_POINTS = 150
XY_KINDS = ("line", "scatter", "both", "stacked")
GROUP_KINDS = ("box", "violin", "values")  # They show how the values of each group are spread.
MARK_KINDS = ("column", *GROUP_KINDS)  # They can show the marks of a test.
KINDS = (*XY_KINDS, "column", "histogram", *GROUP_KINDS)
ERRORS = ("none", "sd", "se", "ci95")
REACHES = ("near", "all", "most")
POINTS = ("all", "outside", "none")
INSIDE = ("box", "lines", "none")
MARKS = ("auto", "all", "clear", "chosen")
MARK_TEXTS = ("stars", "p")
SHAPES = ("circle", "square", "triangle", "diamond", "down")
DASHES = ("solid", "dashed", "dotted")
# Every two of these stay apart for people who do not see red, green or blue well, and all are dark enough for white paper.
COLORS = ("#2166d8", "#dd7711", "#4a1272", "#5599cc", "#883300", "#111111")
FONTS = ("Arial", "Times New Roman")
MOST_CURVES = 50
MOST_BANDS = 10
MOST_NOTES = 100
MOST_FITS = 20
MOST_MARKS = 200
MOST_STYLES = 1000  # Also of curves that are not in the graph now, so they come back as they were.
MOST_NAME = 200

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
class BoxSettings:
    """For box and violin plots, and for graphs of every value"""

    reach: str = "near"  # How far the thin lines of a box go: 1.5 times its height, to all values, or from 5 to 95 %
    width: float = 60.0  # In percent of the place that a group has
    mean: bool = False  # Shows a plus sign
    points: str = "all"  # "outside" shows only the values that the thin lines do not reach.
    inside: str = "box"  # What a violin shows inside


@dataclass(frozen=True)
class MarkSettings:
    """Which pairs of a test have a mark above the groups. The test itself is a report, whose ID is in `fits`."""

    show: str = "auto"  # All pairs if there are few, otherwise only the clear ones
    chosen: tuple[tuple[str, str], ...] = ()  # For "chosen": the keys of both groups
    text: str = "stars"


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
    second: str = ""  # A second column with groups. Its groups stand side by side and have the colors.
    same_x: str = "each"  # "mean" joins the rows with the same X
    offset: float = 60.0  # Of stacked curves, in percent of the largest curve
    bins: int = 0  # 0 chooses a good number
    bands: tuple[tuple[str, str], ...] = ()  # Shaded between two curves
    errors: ErrorSettings = field(default_factory=ErrorSettings)
    boxes: BoxSettings = field(default_factory=BoxSettings)
    marks: MarkSettings = field(default_factory=MarkSettings)
    x_axis: AxisSettings = field(default_factory=AxisSettings)
    y_axis: AxisSettings = field(default_factory=AxisSettings)
    right_axis: AxisSettings = field(default_factory=AxisSettings)
    connect: str = "straight"
    grid: bool = False
    legend: bool = True
    excluded: bool = True  # Shows excluded points as open gray symbols with a cross
    fits: tuple[str, ...] = ()  # The IDs of reports whose lines, curves or marks the graph shows
    legend_at: tuple[float, float] | None = None  # From 0 to 1 inside the axes. None chooses the emptiest corner.
    frame: bool = True
    small_ticks: bool = True
    ticks: str = "inside"
    page: Page = field(default_factory=Page)
    notes: tuple[Note, ...] = ()
    styles: dict[str, Style] = field(default_factory=dict)

    def columns(self) -> set[str]:
        """Every column that this graph names."""
        return {self.x, self.group, self.second, *self.ys, *self.right} - {""}


@dataclass(frozen=True)
class GraphRecord:
    id: str
    name: str
    settings: GraphSettings


def new_style(taken: Iterable[Style], size: float = 4.0, width: float = 1.5) -> Style:
    """The first color that is free. After the last color, the colors start again with other shapes and dashes."""
    used = {(style.color, style.shape) for style in taken}
    for turn in range(len(SHAPES)):
        for i, color in enumerate(COLORS):
            shape = SHAPES[(i + turn) % len(SHAPES)]
            if (color, shape) not in used and not (turn == 0 and any(color == other for other, _ in used)):
                return Style(color, shape, size, width, dash=DASHES[turn % len(DASHES)])
    return Style(COLORS[len(used) % len(COLORS)], SHAPES[0], size, width)


def first_sizes(kind: str, rows: int) -> tuple[float, float]:
    """Of symbols and lines. Many points get smaller symbols, and points beside a box are small too."""
    return (2.0, 1.0) if kind in GROUP_KINDS else (3.0 if rows > MANY_POINTS else 4.0, 1.5)


def with_styles(settings: GraphSettings, keys: Iterable[str], rows: int = 0) -> GraphSettings:
    """Gives each curve without a style its own one, which it keeps from now on."""
    styles = dict(settings.styles)
    sizes = first_sizes(settings.kind, rows)
    for key in keys:
        if key not in styles:
            styles[key] = new_style(styles.values(), *sizes)
    return replace(settings, styles=styles)


def with_changes(settings: GraphSettings, changes: dict[str, Any]) -> GraphSettings:
    """`changes` holds only the changed parts. A part with parts of its own can be given partly too."""
    return read_settings(merged(asdict(settings), changes))


def merged(old: dict[str, Any], new: dict[str, Any]) -> dict[str, Any]:
    return old | {key: merged(old[key], value) if isinstance(value, dict) and isinstance(old.get(key), dict) else value for key, value in new.items()}


def read_graph(value: Any) -> GraphRecord:
    """Refuses anything that InkScope could not have written itself."""
    data = parts(value, GraphRecord)
    return GraphRecord(word(data["id"], ID), read_graph_name(data["name"]), read_settings(data["settings"]))


def read_graph_name(value: Any) -> str:
    name = " ".join(text(value, 10_000).split())
    if not name or len(name) > MOST_NAME:
        raise Problem(f"Type a name with at most {MOST_NAME} letters.")
    return name


def read_settings(value: Any) -> GraphSettings:
    data = parts(value, GraphSettings)
    ys = _columns(data["ys"])
    settings = GraphSettings(
        kind=one_of(data["kind"], KINDS), table=word(data["table"], ID),
        x=column_or_none(data["x"]), ys=ys, right=_columns(data["right"]), group=column_or_none(data["group"]), second=column_or_none(data["second"]),
        same_x=one_of(data["same_x"], ("each", "mean")), offset=number(data["offset"], 0, 1000), bins=_bins(data["bins"]),
        bands=tuple(_band(item) for item in list_of(data["bands"], MOST_BANDS)),
        errors=_errors(data["errors"]), boxes=_boxes(data["boxes"]), marks=_marks(data["marks"]), x_axis=_axis(data["x_axis"]), y_axis=_axis(data["y_axis"]), right_axis=_axis(data["right_axis"]),
        connect=one_of(data["connect"], ("straight", "smooth", "step")), grid=yes_no(data["grid"]), legend=yes_no(data["legend"]),
        excluded=yes_no(data["excluded"]), fits=_fits(data["fits"]),
        legend_at=None if data["legend_at"] is None else _pair(data["legend_at"]), frame=yes_no(data["frame"]),
        small_ticks=yes_no(data["small_ticks"]), ticks=one_of(data["ticks"], ("inside", "outside")), page=_page(data["page"]),
        notes=tuple(_note(item) for item in list_of(data["notes"], MOST_NOTES)), styles=_styles(data["styles"]),
    )
    if settings.kind in ("column", "histogram"):
        if settings.y_axis.log or settings.y_axis.low not in (None, 0):
            raise Problem("Columns must start at zero. Otherwise their heights would mislead the reader.")
    if settings.second and settings.second in (settings.group, *settings.ys):
        raise Problem("Choose three different columns: the values, the groups, and the second groups.")
    return settings


def _bins(value: Any) -> int:
    if type(value) is not int or (value != 0 and not 2 <= value <= 200):
        raise Problem("The number of bars must be a whole number from 2 to 200.")
    return value


def _columns(value: Any) -> tuple[str, ...]:
    if isinstance(value, (list, tuple)) and len(value) > MOST_CURVES:
        raise Problem(f"A graph can have at most {MOST_CURVES} curves.")
    names = tuple(word(item, COLUMN_ID) for item in list_of(value, MOST_CURVES))
    if len(set(names)) != len(names):
        refuse()
    return names


def _fits(value: Any) -> tuple[str, ...]:
    fits = tuple(word(item, ID) for item in list_of(value, MOST_FITS))
    if len(set(fits)) != len(fits):
        refuse()
    return fits


def _pair(value: Any) -> tuple[float, float]:
    first, second = list_of(value, 2) if isinstance(value, (list, tuple)) and len(value) == 2 else refuse()
    return number(first, 0, 1), number(second, 0, 1)


def _band(value: Any) -> tuple[str, str]:
    first, second = _two_keys(value)
    if first == second:
        raise Problem("Choose two different curves for the shaded band.")
    return first, second


def _two_keys(value: Any) -> tuple[str, str]:
    first, second = list_of(value, 2) if isinstance(value, (list, tuple)) and len(value) == 2 else refuse()
    return word(first, KEY), word(second, KEY)


def _errors(value: Any) -> ErrorSettings:
    data = parts(value, ErrorSettings)
    if data["show"] not in ERRORS:
        raise Problem("Say what the error bars show: standard deviation, standard error or 95% confidence interval.")
    return ErrorSettings(data["show"], yes_no(data["band"]), number(data["cap"], 0, 10), number(data["width"], 0.1, 10))


def _boxes(value: Any) -> BoxSettings:
    data = parts(value, BoxSettings)
    return BoxSettings(one_of(data["reach"], REACHES), number(data["width"], 10, 100), yes_no(data["mean"]), one_of(data["points"], POINTS), one_of(data["inside"], INSIDE))


def _marks(value: Any) -> MarkSettings:
    data = parts(value, MarkSettings)
    return MarkSettings(one_of(data["show"], MARKS), tuple(_two_keys(item) for item in list_of(data["chosen"], MOST_MARKS)), one_of(data["text"], MARK_TEXTS))


def _axis(value: Any) -> AxisSettings:
    data = parts(value, AxisSettings)
    low, high, step = (None if data[key] is None else number(data[key]) for key in ("low", "high", "step"))
    axis = AxisSettings(None if data["title"] is None else text(data["title"], 500), low, high, step, yes_no(data["log"]))
    if axis.log and any(end is not None and end <= 0 for end in (low, high)):
        raise Problem("A logarithmic axis needs numbers above zero.")
    if low is not None and high is not None and low >= high:
        raise Problem("“From” must be smaller than “to”, so nothing was changed.")
    if step is not None and step <= 0:
        raise Problem("The step must be above zero.")
    return axis


def _page(value: Any) -> Page:
    data = parts(value, Page)
    for key, name, least, most in (("width", "width", 40, 300), ("height", "height", 30, 250)):
        if not least <= number(data[key]) <= most:
            raise Problem(f"Type a {name} between {least} and {most} mm.")
    return Page(float(data["width"]), float(data["height"]), one_of(data["font"], FONTS), number(data["size"], 4, 36))


def _note(value: Any) -> Note:
    data = parts(value, Note)
    return Note(number(data["x"], -1000, 1000), number(data["y"], -1000, 1000), text(data["text"], 1000))


def _styles(value: Any) -> dict[str, Style]:
    if not isinstance(value, dict) or len(value) > MOST_STYLES:
        refuse()
    return {word(key, KEY): _style(item) for key, item in value.items()}


def _style(value: Any) -> Style:
    data = parts(value, Style)
    return Style(
        word(data["color"], COLOR), one_of(data["shape"], SHAPES), number(data["size"], 0.5, 40), number(data["width"], 0.1, 20),
        one_of(data["dash"], DASHES), yes_no(data["hollow"]), yes_no(data["show"]), text(data["name"], MOST_NAME),
    )
