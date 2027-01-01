"""CSV files: a whole sheet, and the numbers behind a figure."""
import csv
import io
from collections.abc import Callable, Iterable
from datetime import UTC, datetime, timedelta
from itertools import zip_longest
from pathlib import Path
from typing import Any

import numpy as np

from .figure_drawing import DrawnFigure, DrawnPanel
from .graph_curves import all_points, prepare_xy
from .graph_records import GROUP_KINDS
from .ids import new_id
from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .safe_files import replace, sync_file
from .shown_cells import cell_texts, shown_rows
from .source_rows import Cancelled
from .view import View
from .worksheet import Worksheet

ROWS_AT_ONCE = 50_000
BOM = "\ufeff"  # Without it, Excel reads µ and ° wrongly.
SEPARATORS = {".csv": ",", ".tsv": "\t"}
ERROR_NAMES = {"sd": "SD", "se": "SE", "ci95": "95% CI"}
BOX_NAMES = {"low": "lower end of the line", "q1": "first quartile", "median": "median", "q3": "third quartile", "high": "upper end of the line", "mean": "mean"}
START = datetime(1970, 1, 1, tzinfo=UTC)

Column = tuple[str, Iterable[Any]]


def save_table(path: Path, write: Callable[[Path, str], int]) -> int:
    """`write` gets a draft and the separator for this name. The window for choosing a name has already asked before it replaces a file."""
    separator = SEPARATORS.get(path.suffix.lower())
    if separator is None:
        raise Problem("Choose a name that ends with .csv or .tsv.")
    draft = path.with_name(f".inkscope-{new_id()}.part")
    try:
        rows = write(draft, separator)
        sync_file(draft)
        replace(draft, path)
    finally:
        draft.unlink(missing_ok=True)
    return rows


def write_sheet(path: Path, sheet: Worksheet, view: View | None, separator: str, progress: Callable[[float], None], cancelled: Cancelled) -> int:
    """Writes the rows as they are shown now, with the names and units in the first line. Returns the number of rows."""
    columns = [column.id for column in sheet.record.columns]
    count = len(view.rows) if view else sheet.rows
    with open(path, "x", encoding="utf-8", newline="") as file:
        out = csv.writer(file, delimiter=separator, lineterminator="\r\n")
        file.write(BOM)
        out.writerow([heading(column.name, column.unit) for column in sheet.record.columns])
        for start in range(0, count, ROWS_AT_ONCE):
            if cancelled():
                raise StoppedByUser
            out.writerows(cell_texts(sheet, shown_rows(sheet, view, start, ROWS_AT_ONCE), columns).rows())
            progress(min(1.0, (start + ROWS_AT_ONCE) / count))
    return count


def figure_numbers(drawn: DrawnFigure, cancelled: Cancelled) -> bytes:
    """Every point of the shown curves, side by side. Points outside the axes are in it too."""
    columns: list[Column] = []
    for panel in drawn.panels:
        if panel.settings:
            before = f"{panel.letter.strip('()')}: " if panel.letter else ""
            columns += [(before + name, values) for name, values in _panel_columns(panel, cancelled)]
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\r\n")
    writer.writerow([name for name, _ in columns])
    writer.writerows(zip_longest(*(values for _, values in columns), fillvalue=""))
    return (BOM + out.getvalue()).encode()


def _panel_columns(panel: DrawnPanel, cancelled: Cancelled) -> list[Column]:
    settings, drawing = panel.settings, panel.drawing
    x_title, y_title = drawing["x_axis"]["title"], drawing["y_axis"]["title"]
    shown = [curve for curve in drawing["curves"] if settings.styles[curve["key"]].show]
    names = [settings.styles[curve["key"]].name or curve["name"] for curve in shown]
    error = f"Error ({ERROR_NAMES[settings.errors.show]})" if settings.errors.show != "none" else ""
    if settings.kind == "histogram":
        bars = drawing["bars"]
        edges = (bars["start"] + np.arange(len(bars["counts"]) + 1) * bars["width"]).tolist()
        return [(f"{x_title}, from", _numbers(edges[:-1])), (f"{x_title}, to", _numbers(edges[1:])), (y_title, bars["counts"])]
    if settings.kind == "column":
        full = [(name, curve) for name, curve in zip(names, shown, strict=True) if curve["y"]]
        columns: list[Column] = [(x_title or "Group", [name for name, _ in full]), (y_title, _numbers(curve["y"][0] for _, curve in full))]
        if error:
            columns.append((error, _numbers(curve["error"][0] for _, curve in full)))
        return [*columns, ("n", [curve["n"][0] for _, curve in full])]
    if settings.kind in GROUP_KINDS:
        return _group_columns(panel, shown)
    return _curve_columns(panel, {curve["key"]: name for name, curve in zip(names, shown, strict=True)}, error, cancelled)


def _group_columns(panel: DrawnPanel, shown: list[dict[str, Any]]) -> list[Column]:
    """The numbers of each box, the drawn points of each group, and the test behind the marks"""
    drawing = panel.drawing
    full = sorted(((group, curve) for curve in shown for group in curve["groups"]), key=lambda one: one[0]["at"])
    groups = [group for group, _ in full]
    columns: list[Column] = [(drawing["x_axis"]["title"] or "Group", [group["name"] for group in groups]), ("n", [group["count"] for group in groups])]
    columns += [(f"{drawing['y_axis']['title']}, {text}", _numbers(group["box"][name] for group in groups)) for name, text in BOX_NAMES.items()]
    for group, curve in full:
        points = [y for x, y in zip(curve["x"], curve["y"], strict=True) if abs(x - group["at"]) <= group["half"]]
        if points:
            columns.append((f"{group['name']}: {drawing['y_axis']['title']}", _numbers(points)))
    pairs = [pair for pair in (drawing["marks"] or {"pairs": []})["pairs"] if pair["level"] is not None]
    return [*columns, ("Pair", [pair["name"] for pair in pairs]), ("p", _numbers(pair["p"] for pair in pairs))] if pairs else columns


def _curve_columns(panel: DrawnPanel, names: dict[str, str], error: str, cancelled: Cancelled) -> list[Column]:
    """X, Y, error and n of each curve. A stacked curve is written as it is in the data, not moved up."""
    settings, drawing = panel.settings, panel.drawing
    plan = prepare_xy(panel.sheet, settings, cancelled)
    for stats in plan.stats:
        stats.lifted = 0.0
    is_date = drawing["x_axis"]["kind"] == "date"
    columns: list[Column] = []
    for spec, points in zip(plan.specs, all_points(panel.sheet, settings, plan, cancelled), strict=True):
        if spec.key not in names:
            continue
        name, axis = names[spec.key], drawing["right_axis"] if spec.right and drawing["right_axis"] else drawing["y_axis"]
        columns.append((f"{name}: {drawing['x_axis']['title']}", _dates(points.x) if is_date else _numbers(points.x.tolist())))
        columns.append((f"{name}: {axis['title']}", _numbers(points.y.tolist())))
        if points.error is not None and error:
            columns.append((f"{name}: {error}", _numbers(points.error.tolist())))
        if points.n is not None:
            columns.append((f"{name}: n", points.n.tolist()))
    return columns


def _numbers(values: Iterable[float | None]) -> list[str]:
    return [cell_text(value) for value in values]


def cell_text(value: float | None) -> str:
    """All digits of a number. Nothing for a missing one."""
    return "" if value is None or value != value else repr(float(value)).removesuffix(".0")


def _dates(values: np.ndarray) -> list[str]:
    return [date_text(value) for value in values]


def date_text(value: float) -> str:
    """From microseconds since 1970"""
    return (START + timedelta(microseconds=int(value))).replace(tzinfo=None).isoformat(" ").removesuffix(" 00:00:00")


def heading(name: str, unit: str) -> str:
    return f"{name} ({unit})" if unit else name
