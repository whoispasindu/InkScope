"""Column graphs: the mean of each group with its error."""
from collections.abc import Mapping
from typing import Any

import polars as pl

from .analysis_records import AnalysisSettings
from .drawn_graph import drawing, drawn_curve
from .error_bars import error_of_mean
from .graph_axes import AxisRange, build_axis
from .graph_groups import group_keys, group_values
from .graph_marks import marks_of
from .graph_records import GraphSettings, with_styles
from .graph_titles import column_title, mean_title
from .source_rows import Cancelled
from .statistics import describe_by, is_there
from .worksheet import Worksheet


def draw_columns(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled, fits: Mapping[str, AnalysisSettings]) -> dict[str, Any]:
    value, by = settings.ys[0], settings.group
    groups = group_values(sheet, by, cancelled)
    keys = group_keys(groups)
    styles = with_styles(settings, keys, sheet.rows).styles
    found = {row[by]: row for row in describe_by(sheet, value, [by], cancelled).iter_rows(named=True)}
    has_errors = settings.errors.show != "none"

    curves, names, y_range = [], [], AxisRange()
    for (raw, name), key in zip(groups, keys, strict=True):
        row = found.get(raw, {"count": 0, "mean": None, "sd": None})
        more: dict[str, Any] = {"error": [] if has_errors else None, "n": []}
        if styles[key].show and row["mean"] is not None:
            error = error_of_mean(row["count"], row["sd"], settings.errors.show)
            more = {"x": [float(len(names))], "y": [row["mean"]], "error": [error] if has_errors else None, "n": [row["count"]]}
            names.append(styles[key].name or name)
            y_range.add(row["mean"] - (error or 0.0), row["mean"] + (error or 0.0))
        curves.append(drawn_curve(key, name, value, styles[key], row["count"], **more))

    places = {curve["key"]: curve["x"][0] for curve in curves if curve["x"]}
    marks = marks_of(sheet, settings, fits, places, y_range, cancelled)
    shown = [raw for (raw, _), key in zip(groups, keys, strict=True) if styles[key].show]
    x_axis = build_axis(settings.x_axis, AxisRange(), kind="names", auto_title=column_title(sheet.columns[by]), names=names)
    y_axis = build_axis(settings.y_axis, y_range, auto_title=mean_title(sheet.columns[value]), start_at_zero=True)
    return drawing(curves, x_axis, y_axis, _count_left_out(sheet, value, by, shown, cancelled), errors_from="rows", marks=marks)


def _count_left_out(sheet: Worksheet, value: str, by: str, shown: list[Any], cancelled: Cancelled) -> int:
    """Rows without a group, and rows of the shown groups without a value"""
    missing = ~is_there(sheet, by) | (pl.col(by).is_in(shown).fill_null(False) & ~is_there(sheet, value))
    return sum(frame.item() for frame in sheet.run(lambda part: part.select(missing.sum()), [by, value], cancelled=cancelled)) if sheet.rows else 0
