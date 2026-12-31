"""The lines of saved linear fits, as a graph draws them over its curves.

A graph keeps only the ID of the analysis. So the line in the graph and the numbers in the report are always the same.
"""
from collections.abc import Mapping
from dataclasses import asdict
from typing import Any

import numpy as np

from .analysis_data import Dataset, check, datasets
from .analysis_records import AnalysisRecord, AnalysisSettings
from .graph_curves import XyPlan
from .graph_groups import curve_keys
from .graph_records import XY_KINDS, GraphSettings, symbol_size, with_styles
from .line_fit import fit_line
from .problems import Problem
from .quick_look import x_of as nearest_x
from .source_rows import Cancelled
from .worksheet import Worksheet

BENDS = 200  # A straight line looks bent on a logarithmic axis, so it needs more points there.


def fitted_lines(sheet: Worksheet, settings: GraphSettings, plan: XyPlan, fits: Mapping[str, AnalysisSettings], x_axis: dict[str, Any], cancelled: Cancelled) -> list[dict[str, Any]]:
    """One line for each curve that the analysis has too. What cannot be fitted has no line, and its report says why."""
    found = []
    for fit_id in settings.fits:
        fit = fits.get(fit_id)
        if fit is None or not _same_groups(settings, fit) or not fit.columns() <= set(sheet.columns):
            continue
        for dataset in datasets(sheet.whole(), fit, cancelled):
            place = next((i for i, spec in enumerate(plan.specs) if (spec.key, spec.column, spec.x_column) == (dataset.key, dataset.y, dataset.x)), None)
            line = None if place is None else _line(dataset)
            if line is None:
                continue
            low, high = line["x_low"], line["x_high"]
            x = np.geomspace(low, high, BENDS) if x_axis["log"] and low > 0 else np.linspace(low, high, BENDS)
            if not x_axis["log"] and not (settings.right_axis if plan.specs[place].right else settings.y_axis).log:
                x = np.array([low, high])
            y = line["intercept"] + line["slope"] * x + plan.stats[place].lifted
            found.append({"analysis": fit_id, "curve": dataset.key, "x": x.tolist(), "y": y.tolist(), "numbers": line})
    return found


def _line(dataset: Dataset) -> dict[str, Any] | None:
    try:
        check(dataset)
        return asdict(fit_line(dataset.good_points)[0])
    except Problem:
        return None


def can_show(sheet: Worksheet, settings: GraphSettings, fit: AnalysisSettings) -> bool:
    """True if at least one curve of this graph is a dataset of the fit."""
    def curves(ys: tuple[str, ...], x: str) -> set[tuple[str, str]]:
        return {(y, x or nearest_x(sheet, y) or "") for y in ys if y in sheet.columns}

    return settings.kind in XY_KINDS and _same_groups(settings, fit) and bool(curves(settings.ys, settings.x) & curves(fit.ys, fit.x))


def graph_of_fit(sheet: Worksheet, fit: AnalysisRecord, cancelled: Cancelled) -> GraphSettings:
    """A new graph with the points and the line"""
    chosen = fit.settings
    settings = GraphSettings("scatter", chosen.table, chosen.x, chosen.ys, group=chosen.group, fits=(fit.id,))
    return with_styles(settings, curve_keys(sheet, settings, cancelled), symbol_size(sheet.rows))


def _same_groups(settings: GraphSettings, fit: AnalysisSettings) -> bool:
    return fit.kind == "line" and settings.table == fit.table and fit.group == (settings.group if len(settings.ys) == 1 else "")
