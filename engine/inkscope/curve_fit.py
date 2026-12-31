"""Fits a function to the points of one dataset: a common one, or the equation of the user."""
from dataclasses import dataclass
from functools import partial
from typing import Any

import numpy as np

from .analysis_data import Dataset, all_points, factor_unit, units
from .curve_functions import CurveFunction, automatic_starts, curve_function
from .fit_settings import ParameterSettings
from .least_squares import Fit, Limits, fit_least_squares
from .problems import Problem, UnfinishedReport
from .student_t import t_quantile_95
from .thinning import Points
from .wording import many

BENDS = 400  # Enough points for a smooth line on the screen
MOST_PLACES = 1_000
PEAK_WIDTHS = 4  # On each side of a peak, the drawn curve gets more points.


@dataclass(frozen=True)
class CurveFit:
    function: CurveFunction
    points: Points
    limits: Limits
    automatic: list[float]
    chosen: list[ParameterSettings]
    fit: Fit | None  # None if there is no result
    problem: str = ""

    def line(self, values: np.ndarray, extra: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
        """The curve over the range of the points, with more places where it can bend quickly. `extra` adds some X."""
        x = self.points.x
        low, high = float(x.min()), float(x.max())
        places = [np.linspace(low, high, BENDS), x[:: max(1, -(-x.size // MOST_PLACES))]] + ([] if extra is None else [extra])
        function = self.function
        if function.width:
            center, width = (values[function.equation.parameters.index(name)] for name in (function.center, function.width))
            places.append(np.clip(np.linspace(center - PEAK_WIDTHS * width, center + PEAK_WIDTHS * width, BENDS), low, high))
        x = np.unique(np.concatenate(places))
        y = function.equation.at(x, values)[0]
        good = np.isfinite(y)
        return x[good], y[good]


def fit_curve(dataset: Dataset) -> CurveFit:
    """If the search fails, this still has everything that the report can show."""
    settings = dataset.settings.curve
    function = curve_function(settings)
    names = function.equation.parameters
    points = all_points(dataset, 2)
    automatic = automatic_starts(function, points.x, points.y)
    by_name = {one.name: one for one in settings.parameters}
    chosen = [by_name.get(name, ParameterSettings(name)) for name in names]
    limits = Limits(
        np.array([auto if one.start is None else one.start for one, auto in zip(chosen, automatic, strict=True)]),
        # Zero itself has no curve, so these parameters end just above it.
        np.array([max(-np.inf if one.low is None else one.low, 1e-9 * abs(auto) if one.name in function.above_zero else -np.inf) for one, auto in zip(chosen, automatic, strict=True)]),
        np.array([np.inf if one.high is None else one.high for one in chosen]),
        np.array([one.fixed for one in chosen]),
    )
    limits = Limits(np.where(limits.fixed, limits.start, np.clip(limits.start, limits.low, limits.high)), limits.low, limits.high, limits.fixed)
    unfinished = partial(CurveFit, function, points, limits, automatic, chosen)
    try:
        for name, low, high in zip(names, limits.low, limits.high, strict=True):
            if low >= high:
                raise Problem(f"{name} must be above 0, so its limits leave no value.")
        if (nowhere := np.flatnonzero(~np.isfinite(function.equation.at(points.x, limits.start)[0]))).size:
            row, x = int(points.row[nowhere[0]]), float(points.x[nowhere[0]])
            raise Problem(f"The equation has no value at row {row:,}, where X is {x:g}, with these starting values. Choose another range or other starts.")
        fit = fit_least_squares(partial(function.equation.at, points.x), points.y, _weights(settings.weights, points), limits, dataset.cancelled)
    except Problem as problem:
        fit, text = None, str(problem)
    else:
        text = ""
    open_starts = [one.name for one in chosen if one.start is None] if function.starts is None else []
    if open_starts and points.y.size > len(names) and (fit is None or fit.covariance is None or _is_worse_than_flat(fit)):
        # What came out of a search from 1 has no meaning here.
        return unfinished(None, f"InkScope cannot guess the starting values of your equation. Type a start for {', '.join(open_starts)} in the settings.")
    return unfinished(fit, text)


def _is_worse_than_flat(fit: Fit) -> bool:
    return fit.r2 is not None and fit.r2 < 0


def _weights(kind: str, points: Points) -> np.ndarray | None:
    if kind == "same":
        return None
    bad = np.flatnonzero(points.y <= 0 if kind == "counts" else points.y == 0)
    if bad.size:
        name, rule = ("1 / Y", "above 0") if kind == "counts" else ("1 / Y²", "that is not 0")
        raise Problem(f"The weight {name} needs a Y {rule}. Row {int(points.row[bad[0]]):,} has {float(points.y[bad[0]]):g}. Choose another range or other weights.")
    size = points.y / np.abs(points.y).max()
    return 1 / size if kind == "counts" else 1 / size**2


def curve_report(dataset: Dataset) -> tuple[dict[str, Any], dict[str, Any]]:
    """The numbers and the curves of the report"""
    try:
        curve_function(dataset.settings.curve)
    except Problem as problem:
        raise UnfinishedReport(str(problem), _more(equation_problem=str(problem))) from problem
    found = fit_curve(dataset)
    fit = found.fit
    start = _drawn(found.line(found.limits.start))
    if fit is None:
        raise UnfinishedReport(found.problem, _more(parameters=parameters_of(dataset, found), start=start))
    rest = dataset.fewer(Points(found.points.x, fit.residuals, found.points.row))
    return numbers_of(found, fit), _more(
        parameters=parameters_of(dataset, found), start=start, curve=_drawn(found.line(fit.values)), warnings=_warnings(dataset, found, fit),
        residuals={"x": rest.x.tolist(), "y": rest.y.tolist(), "row": rest.row.tolist()},
    )


def _more(**known: Any) -> dict[str, Any]:
    return {"parameters": [], "curve": None, "start": None, "residuals": None, "warnings": [], "equation_problem": ""} | known


def _drawn(line: tuple[np.ndarray, np.ndarray]) -> dict[str, list[float]]:
    return {"x": line[0].tolist(), "y": line[1].tolist()}


def numbers_of(found: CurveFit, fit: Fit) -> dict[str, Any]:
    return {
        "count": fit.count, "residual_sd": fit.residual_sd, "r2": fit.r2, "adjusted_r2": fit.adjusted_r2, "steps": fit.steps,
        "x_low": float(found.points.x.min()), "x_high": float(found.points.x.max()),
    }


def parameters_of(dataset: Dataset, found: CurveFit) -> list[dict[str, Any]]:
    fit, function = found.fit, found.function
    errors = fit.errors if fit else [None] * len(found.chosen)
    t = t_quantile_95(fit.freedom + 1) if fit else 0.0

    def one(name: str, unit: Any, value: float | None, error: float | None, state: str, start: float | None = None, automatic: float | None = None) -> dict[str, Any]:
        return {"name": name, "unit": _unit(dataset, unit), "value": value, "se": error, "ci95": None if error is None else error * t, "start": start, "automatic": automatic, "state": state}

    rows = []
    for i, chosen in enumerate(found.chosen):
        state = "none" if fit is None else "fixed" if chosen.fixed else "limit" if fit.at_limit[i] else "found"
        rows.append(one(chosen.name, function.units[i], None if fit is None else float(fit.values[i]), errors[i], state, float(found.limits.start[i]), found.automatic[i]))
    if fit and function.extra:
        value, slopes = function.extra.of(fit.values)
        rows.append(one(function.extra.name, function.extra.unit, float(value), fit.error_of(np.array(slopes)), "calculated"))
    return rows


def _unit(dataset: Dataset, unit: Any) -> str:
    known = units(dataset)
    if isinstance(unit, int):
        return factor_unit(known["y"], known["x"], unit)
    return {"": "", "y": known["y"], "x": known["x"], "area": known["area"], "per x": factor_unit("", known["x"], 1) if known["x"] else ""}[unit]


def _warnings(dataset: Dataset, found: CurveFit, fit: Fit) -> list[str]:
    names = found.function.equation.parameters
    warnings = []
    if _is_worse_than_flat(fit):
        warnings.append("This curve is farther from the points than a flat line (R² is below 0). Try other starting values, or choose another function.")
    if stopped := [name for name, at in zip(names, fit.at_limit, strict=True) if at]:
        warnings.append(f"{' and '.join(stopped)} stopped at {'its limit' if len(stopped) == 1 else 'their limits'}. The best value may lie outside. There is no error for it.")
    if fit.covariance is None:
        warnings.append("These points do not decide all parameters, so there are no errors. Fix one parameter, or use a simpler function.")
    elif dataset.settings.curve.function != "polynomial" and (tie := fit.strongest_tie()):
        i, j, size = tie
        warnings.append(f"{names[i]} and {names[j]} depend strongly on each other (correlation {f'{size:.4f}'.replace('-', '−')}). The curve can still be good, but each number alone is less certain. A wider range of X helps.")
    return warnings
