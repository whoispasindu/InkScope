"""Calculates an analysis: one result for each curve or group. A problem in one of them does not stop the others."""
from dataclasses import asdict
from typing import Any

import numpy as np

from .analysis_data import Dataset, check, datasets, units
from .analysis_records import AnalysisSettings
from .compare_report import compare_report, compared_groups, group_shapes
from .curve_area import curve_area
from .curve_fit import curve_report
from .error_bars import error_of_mean
from .highest_value import highest
from .line_fit import fit_line
from .problems import Problem, UnfinishedReport
from .signal_report import peaks_report, smooth_report
from .source_rows import Cancelled
from .statistics import describe, quartiles
from .thinning import Points, join
from .worksheet import Worksheet

MOST_SORTED = 50_000_000  # Quartiles need all values in memory at once.


def run_analysis(sheet: Worksheet, settings: AnalysisSettings, cancelled: Cancelled) -> dict[str, Any]:
    """`sheet` still has its excluded values, so the result can name them."""
    if settings.kind == "compare":
        everything, used = compared_groups(sheet, settings, cancelled)
        return {"kind": "compare", "datasets": [_one(dataset) for dataset in used], "compare": compare_report(sheet, settings, everything, used, cancelled)}
    return {"kind": settings.kind, "datasets": [_one(dataset) for dataset in datasets(sheet, settings, cancelled)]}


def _one(dataset: Dataset) -> dict[str, Any]:
    sheet = dataset.sheet
    result = {
        "key": dataset.key, "name": dataset.name, "letter": dataset.letter, "y": dataset.y, "x": dataset.x, "units": units(dataset),
        "x_name": sheet.columns[dataset.x].name if dataset.x else "", "x_kind": sheet.columns[dataset.x].kind if dataset.x else "number", "y_name": sheet.columns[dataset.y].name,
        "problem": "", "numbers": None, "missing": 0, "excluded": [], "points": _listed(join([])), "outside": _listed(join([])), "more": None,
    }
    try:
        check(dataset)
        result["excluded"] = dataset.excluded
        rows, good, kept = 0, 0, []
        for part in dataset.points():
            there = np.isfinite(part.x) & np.isfinite(part.y)
            rows, good = rows + len(part), good + int(np.count_nonzero(there))
            if there.any():
                kept.append(dataset.fewer(part.at(there)))
        result["missing"] = rows - good - len(dataset.excluded)
        result["points"], result["outside"] = _listed(join(kept)), _listed(dataset.outside())
        result["numbers"], result["more"] = CALCULATIONS[dataset.settings.kind](dataset)
    except Problem as problem:
        result["problem"] = str(problem)
        result["more"] = problem.more if isinstance(problem, UnfinishedReport) else None
    return result


def _statistics(dataset: Dataset) -> tuple[dict[str, Any], None]:
    found = describe(dataset.sheet.used(), [dataset.y], dataset.rows, dataset.cancelled, dataset.inside, dataset.columns)
    if not found.count:
        raise Problem("There are no values in this range.")
    low = middle = high = None
    if found.count <= MOST_SORTED:
        low, middle, high = quartiles(np.concatenate([part.y for part in dataset.good_points()]))
    return {
        "count": found.count, "mean": found.mean, "sd": found.sd, "variance": None if found.sd is None else found.sd**2,
        "se": error_of_mean(found.count, found.sd, "se"), "ci95": error_of_mean(found.count, found.sd, "ci95"),
        "min": found.min, "q1": low, "median": middle, "q3": high, "max": found.max,
    }, None


def _group(dataset: Dataset) -> tuple[dict[str, Any], dict[str, Any]]:
    return _statistics(dataset)[0], group_shapes(dataset)


def _line(dataset: Dataset) -> tuple[dict[str, Any], dict[str, Any]]:
    line, residuals = fit_line(dataset.good_points)
    return asdict(line), {"residuals": _listed(join([dataset.fewer(residuals(part)) for part in dataset.good_points()]))}


def _area(dataset: Dataset) -> tuple[dict[str, Any], dict[str, Any]]:
    settings = dataset.settings
    area, grown = curve_area(dataset.points(), settings.gap == "join", settings.percent, {one["row"] for one in dataset.excluded}, dataset.fewer)
    numbers = asdict(area)
    return numbers, {"steps": numbers.pop("steps"), "total": _listed(grown)}


def _highest(dataset: Dataset) -> tuple[dict[str, Any], None]:
    return asdict(highest(dataset.good_points())), None


CALCULATIONS = {"statistics": _statistics, "line": _line, "area": _area, "highest": _highest, "curve": curve_report, "peaks": peaks_report, "smooth": smooth_report, "compare": _group}


def _listed(points: Points) -> dict[str, list[Any]]:
    return {"x": points.x.tolist(), "y": points.y.tolist(), "row": [] if points.row is None else points.row.tolist()}
