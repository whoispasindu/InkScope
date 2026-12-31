"""Calculates everything that a screen needs to draw a graph."""
from collections.abc import Mapping
from typing import Any

from .analysis_records import AnalysisSettings
from .column_graph import draw_columns
from .drawn_graph import drawing
from .fitted_lines import fitted_lines
from .graph_axes import build_axis
from .graph_curves import finish_xy, prepare_xy, x_of
from .graph_records import GraphSettings
from .graph_titles import x_title, y_title
from .histogram import draw_histogram
from .problems import Problem
from .source_rows import Cancelled
from .worksheet import Worksheet


def draw(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled, fits: Mapping[str, AnalysisSettings] | None = None) -> dict[str, Any]:
    """`fits` holds the linear fits of the project by their IDs."""
    _check(sheet, settings)
    if settings.kind == "histogram":
        return draw_histogram(sheet, settings, cancelled)
    if settings.kind == "column":
        return draw_columns(sheet, settings, cancelled)
    return _draw_xy(sheet, settings, cancelled, fits or {})


def _check(sheet: Worksheet, settings: GraphSettings) -> None:
    """Refuses what would give no graph, or a wrong one."""
    if not settings.columns() <= set(sheet.columns):
        raise Problem("This graph uses a column that is not in the table any more.")
    if settings.kind == "column" and not settings.group:
        raise Problem("Choose a column that holds group names.")
    if not settings.ys:
        raise Problem({"column": "Choose the values to compare.", "histogram": "Choose the values to count."}.get(settings.kind, "Choose at least one Y column."))
    for y in settings.ys[:1] if settings.kind in ("column", "histogram") else settings.ys:
        if sheet.columns[y].kind != "number":
            raise Problem(f"“{sheet.columns[y].name}” has no numbers. Choose a column with numbers.")
    if settings.kind in ("column", "histogram"):
        if settings.y_axis.log or settings.y_axis.low not in (None, 0):
            raise Problem("Columns must start at zero. Otherwise their heights would mislead the reader.")
        if settings.kind == "histogram" and settings.x_axis.log:
            raise Problem("The bars of a histogram have the same width, so its axis cannot be logarithmic.")
    elif settings.kind == "stacked" and settings.y_axis.log:
        raise Problem("Stacked curves are moved up by adding, so their Y axis cannot be logarithmic.")


def _draw_xy(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled, fits: Mapping[str, AnalysisSettings]) -> dict[str, Any]:
    plan = prepare_xy(sheet, settings, cancelled)
    active = [spec for spec in plan.specs if spec.active] or plan.specs
    x_columns = dict.fromkeys(spec.x_column for spec in active) or [x_of(sheet, settings, settings.ys[0])]

    def y_axis(axis, name: str) -> dict[str, Any]:
        columns = [sheet.columns[spec.column] for spec in active if spec.right == (name == "right")] or [sheet.columns[settings.ys[0]]]
        return build_axis(axis, plan.range_of(name), auto_title=y_title(columns, ", moved up" if settings.kind == "stacked" else ""))

    x_axis = build_axis(settings.x_axis, plan.range_of("x"), kind=plan.x_kind, auto_title=x_title([sheet.columns[column] for column in x_columns]), tight_x=settings.kind != "scatter")
    left = y_axis(settings.y_axis, "y")
    right = y_axis(settings.right_axis, "right") if any(spec.right and spec.active for spec in plan.specs) else None
    curves = finish_xy(sheet, settings, plan, x_axis, left, right, cancelled)
    return drawing(curves, x_axis, left, plan.left_out, right_axis=right, mixed_units=plan.mixed_units, errors_from=plan.errors_from, fits=fitted_lines(sheet, settings, plan, fits, x_axis, cancelled))
