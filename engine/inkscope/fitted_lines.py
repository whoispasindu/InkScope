"""What saved analyses add to a graph: lines, fitted curves, new curves and the names of peaks.

A graph keeps only the ID of the analysis. So the line in the graph and the numbers in the report are always the same.
"""
from collections.abc import Mapping
from dataclasses import asdict, replace
from typing import Any

import numpy as np

from .analysis_data import Dataset, check, datasets
from .analysis_records import AnalysisRecord, AnalysisSettings
from .curve_fit import fit_curve, numbers_of, parameters_of
from .graph_curves import XyPlan
from .graph_groups import curve_keys
from .graph_records import XY_KINDS, GraphSettings, symbol_size, with_styles
from .line_fit import fit_line
from .problems import Problem
from .quick_look import x_of as nearest_x
from .signal_report import drawn, peaks_report, signal_of
from .source_rows import Cancelled
from .worksheet import Worksheet

BENDS = 200  # A straight line looks bent on a logarithmic axis, so it needs more points there.
KINDS = ("line", "curve", "peaks", "smooth")
COLORS = ("#111111", "#dd7711")  # A calculated curve has the first one that its data does not have. A line has the color of its data.
PALE = "#8a93a3"  # Of the measured curve below a calculated one, in a new graph


def fitted_lines(sheet: Worksheet, settings: GraphSettings, plan: XyPlan, fits: Mapping[str, AnalysisSettings], x_axis: dict[str, Any], cancelled: Cancelled) -> list[dict[str, Any]]:
    """One line for each curve that the analysis has too. What cannot be calculated has no line, and its report says why."""
    found = []
    for fit_id in settings.fits:
        fit = fits.get(fit_id)
        if fit is None or not _same_groups(settings, fit) or not fit.columns() <= set(sheet.columns):
            continue
        for dataset in datasets(sheet.whole(), fit, cancelled):
            place = next((i for i, spec in enumerate(plan.specs) if (spec.key, spec.column, spec.x_column) == (dataset.key, dataset.y, dataset.x)), None)
            if place is None:
                continue
            straight = not x_axis["log"] and not (settings.right_axis if plan.specs[place].right else settings.y_axis).log
            try:
                check(dataset)
                line = LINES[fit.kind](dataset, x_axis["log"], straight)
            except Problem:
                continue
            lifted = plan.stats[place].lifted
            line["y"] = [y + lifted for y in line["y"]]
            for label in line["labels"]:
                label["y"] += lifted
            dash = "solid" if settings.kind == "scatter" or fit.kind == "smooth" else "dashed"  # Dashed over a line, so nobody takes it for data
            found.append({"analysis": fit_id, "curve": dataset.key, "kind": fit.kind, "colors": [] if fit.kind == "line" else list(COLORS), "dash": dash, "settings": asdict(fit), **line})
    return found


def _line(dataset: Dataset, log_x: bool, straight: bool) -> dict[str, Any]:
    line = fit_line(dataset.good_points)[0]
    x = np.array([line.x_low, line.x_high]) if straight else _spread(line.x_low, line.x_high, log_x)
    return _overlay(x, line.intercept + line.slope * x, asdict(line))


def _curve(dataset: Dataset, log_x: bool, straight: bool) -> dict[str, Any]:
    found = fit_curve(dataset)
    if found.fit is None:
        raise Problem(found.problem)
    numbers = numbers_of(found, found.fit)
    x, y = found.line(found.fit.values, _spread(numbers["x_low"], numbers["x_high"], log_x))
    return _overlay(x, y, numbers, parameters=parameters_of(dataset, found))


def _peaks(dataset: Dataset, log_x: bool, straight: bool) -> dict[str, Any]:
    """The position of each peak, and the sum of all peaks if they are fitted"""
    numbers, more = peaks_report(dataset)
    down = dataset.settings.signal.direction == "down"
    x, y = np.empty(0), np.empty(0)
    if more["fit"]:
        x, y = np.array(more["fit"]["sum"]["x"]), np.array(more["fit"]["sum"]["y"]) * (-1 if down else 1)
        if more["baseline"]:
            y = y + np.interp(x, more["baseline"]["x"], more["baseline"]["y"])
    return _overlay(x, y, numbers, labels=[{"x": peak["at"], "y": peak["top"], "value": peak["x"], "below": down} for peak in more["peaks"]])


def _smooth(dataset: Dataset, log_x: bool, straight: bool) -> dict[str, Any]:
    signal = signal_of(dataset)
    curve = drawn(dataset, signal.points.x, signal.new)
    return _overlay(np.array(curve["x"]), np.array(curve["y"]), {"count": len(signal.points)})


LINES = {"line": _line, "curve": _curve, "peaks": _peaks, "smooth": _smooth}


def _spread(low: float, high: float, log_x: bool) -> np.ndarray:
    return np.geomspace(low, high, BENDS) if log_x and low > 0 else np.linspace(low, high, BENDS)


def _overlay(x: np.ndarray, y: np.ndarray, numbers: dict[str, Any], **more: Any) -> dict[str, Any]:
    return {"x": x.tolist(), "y": y.tolist(), "numbers": numbers, "parameters": [], "labels": []} | more


def can_show(sheet: Worksheet, settings: GraphSettings, fit: AnalysisSettings) -> bool:
    """True if at least one curve of this graph is a dataset of the fit."""
    def curves(ys: tuple[str, ...], x: str) -> set[tuple[str, str]]:
        return {(y, x or nearest_x(sheet, y) or "") for y in ys if y in sheet.columns}

    return settings.kind in XY_KINDS and _same_groups(settings, fit) and bool(curves(settings.ys, settings.x) & curves(fit.ys, fit.x))


def graph_of_fit(sheet: Worksheet, fit: AnalysisRecord, cancelled: Cancelled) -> GraphSettings:
    """A new graph with the measured data and what the analysis adds"""
    chosen = fit.settings
    of_points = chosen.kind in ("line", "curve")
    settings = GraphSettings("scatter" if of_points else "line", chosen.table, chosen.x, chosen.ys, group=chosen.group, fits=(fit.id,))
    settings = with_styles(settings, curve_keys(sheet, settings, cancelled), symbol_size(sheet.rows))
    if chosen.kind != "smooth" or len(settings.styles) > 1:
        return settings
    return replace(settings, styles={key: replace(style, color=PALE) for key, style in settings.styles.items()})


def _same_groups(settings: GraphSettings, fit: AnalysisSettings) -> bool:
    return fit.kind in KINDS and settings.table == fit.table and fit.group == (settings.group if len(settings.ys) == 1 else "")
