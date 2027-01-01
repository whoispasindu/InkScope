"""Box plots, violin plots and graphs of every value, for the groups of a column or for several columns."""
from collections.abc import Mapping
from dataclasses import asdict
from typing import Any

import numpy as np

from .analysis_data import Dataset, all_points, datasets, groups_of
from .analysis_records import AnalysisSettings
from .compare_report import incomplete_rows
from .compare_settings import CompareSettings
from .drawn_graph import drawing, drawn_curve
from .graph_axes import AxisRange, build_axis
from .graph_groups import group_keys
from .graph_marks import can_show, marks_of, report_of
from .graph_records import GraphSettings, Style, with_styles
from .graph_titles import column_title, y_title
from .group_marks import PART, group_places
from .group_shapes import SMALLEST_BOX, Box, box_of, spread_out, violin_of
from .problems import Problem
from .source_rows import Cancelled
from .thinning import Points, join
from .worksheet import Worksheet

MOST_POINTS = 3000  # Of one group. More symbols are only a dark area.
CLOSER = 1.15  # Boxes with the same name can stand closer together than other ones.


def draw_groups(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled, fits: Mapping[str, AnalysisSettings]) -> dict[str, Any]:
    data = _data(sheet, settings, fits)
    cells = datasets(sheet.whole(), data, cancelled)
    firsts = groups_of(sheet, settings.group, cancelled) if settings.second else []
    seconds = groups_of(sheet, settings.second, cancelled) if settings.second else []
    curves = group_keys(seconds) if seconds else [cell.key for cell in cells]
    styles = with_styles(settings, curves, sheet.rows).styles
    points = {cell.key: all_points(cell, 0) for i, cell in enumerate(cells) if styles[curves[i % len(curves)]].show}
    if settings.second:
        names = [name for _, name in firsts]
        shown = [cell for cell in cells if cell.key in points]
        places = group_places(len(firsts), len(shown) // len(firsts)) if shown else []
    else:
        shown = [cell for cell in cells if cell.key in points and len(points[cell.key])]
        names = [styles[cell.key].name or cell.name for cell in shown]
        places = group_places(len(shown), 0)
    at = {cell.key: place for cell, place in zip(shown, places, strict=True) if len(points[cell.key])}
    share = CLOSER * PART / max(1, len(shown) // len(firsts)) if firsts else 1.0
    half = share * settings.boxes.width / 200

    found, y_range = [], AxisRange()
    for i, key in enumerate(curves):
        own = cells[i::len(curves)]
        drawn = [_group(settings, cell, points[cell.key], at[cell.key], half, y_range) for cell in own if cell.key in at]
        found.append(_curve(settings, key, seconds[i][1] if seconds else own[0].name, own, styles[key], drawn, half, at))
    marks = marks_of(sheet, settings, fits, at, y_range, cancelled)
    columns = [sheet.columns[y] for y in data.ys]
    units = list(dict.fromkeys(column.unit.strip() or "no unit" for column in columns))
    x_axis = build_axis(settings.x_axis, AxisRange(), kind="names", auto_title=column_title(sheet.columns[settings.group]) if settings.group else "", names=names)
    y_axis = build_axis(settings.y_axis, y_range, auto_title=y_title(columns))
    return drawing(found, x_axis, y_axis, incomplete_rows(sheet, data, shown, cancelled) if shown else 0, mixed_units=units if len(units) > 1 else [], marks=marks)


def _data(sheet: Worksheet, settings: GraphSettings, fits: Mapping[str, AnalysisSettings]) -> AnalysisSettings:
    """The groups as a report would see them. With the marks of a test of pairs, only complete rows count here too."""
    linked = report_of(settings, fits)
    question = "factors" if settings.second else linked[1].compare.question if linked and linked[1].same_rows and can_show(sheet, settings, linked[1]) else "many"
    return AnalysisSettings("compare", settings.table, settings.ys[:1] if settings.group else settings.ys, group=settings.group, compare=CompareSettings(question, second=settings.second))


def _group(settings: GraphSettings, cell: Dataset, points: Points, at: float, half: float, y_range: AxisRange) -> tuple[dict[str, Any], Points]:
    """What is drawn for one group: its numbers, its violin, and its points. A few values are always drawn one by one."""
    few = points.y.size < SMALLEST_BOX or settings.kind == "values"
    box = box_of(points.y, settings.boxes.reach)
    violin = violin_of(points.y) if settings.kind == "violin" and not few else None
    seen = points if few else _seen(settings, points, box)
    ends = [box.median] + ([box.low, box.high] if settings.kind == "box" and not few else []) + (violin[0] if violin else []) + ([box.mean] if settings.boxes.mean else [])
    y_range.add_all(np.concatenate([seen.y, ends]))
    numbers = {"key": cell.key, "name": cell.name, "at": at, "half": half, "count": int(points.y.size), "single": few,  # Every value and the median, without a box
         "box": asdict(box), "violin": violin and {"x": violin[1], "y": violin[0]}}
    return numbers, Points(at + half * spread_out(seen.row), seen.y, seen.row)


def _seen(settings: GraphSettings, points: Points, box: Box) -> Points:
    show = settings.boxes.points
    if show == "none":
        return points.at(np.zeros(points.y.size, dtype=bool))
    if show == "outside":
        points = points.at((points.y < box.low) | (points.y > box.high))
    return points if points.y.size <= MOST_POINTS else points.at(np.linspace(0, points.y.size - 1, MOST_POINTS).round().astype(np.int64))


def _curve(settings: GraphSettings, key: str, name: str, cells: list[Dataset], style: Style, drawn: list[tuple[dict[str, Any], Points]], half: float, at: dict[str, float]) -> dict[str, Any]:
    more: dict[str, Any] = {"groups": [numbers for numbers, _ in drawn]}
    if drawn:
        joined = join([points for _, points in drawn])
        more |= {"x": joined.x.tolist(), "y": joined.y.tolist(), "row_id": joined.row.tolist()}
    if settings.excluded:
        more["excluded"] = [one | {"x": at[cell.key] + half * float(spread_out(np.array(one["row"])))} for cell in cells if cell.key in at for one in cell.excluded]
    return drawn_curve(key, name, cells[0].y, style, sum(numbers["count"] for numbers, _ in drawn), **more)
