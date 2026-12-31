"""The common functions of a curve fit: their equations, and where the search for their parameters begins.

Each one is written like the equation of a user, so all of them get their exact slopes in the same way.
"""
import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Literal

import numpy as np

from .equations import Equation, read_equation
from .fit_settings import CurveSettings

AREA_OF_GAUSSIAN = math.sqrt(math.pi / math.log(2)) / 2  # For height 1 and width 1 at half of the height
AREA_OF_LORENTZIAN = math.pi / 2
MANY = 4_000  # Enough points to find a start

type Unit = Literal["", "y", "x", "per x", "area"] | int  # A number is the power of x that belongs to a factor of a polynomial.
type Starts = Callable[[np.ndarray, np.ndarray], Sequence[float]]


@dataclass(frozen=True)
class Extra:
    """Something calculated from the parameters: its value, and how fast it changes with each of them"""

    name: str
    unit: Unit
    of: Callable[[np.ndarray], tuple[float, list[float]]]


@dataclass(frozen=True)
class CurveFunction:
    equation: Equation
    units: tuple[Unit, ...]
    starts: Starts | None  # None if InkScope cannot guess them
    above_zero: frozenset[str] = field(default_factory=frozenset)  # Parameters that cannot be zero or below
    extra: Extra | None = None
    center: str = ""  # The parameter that says where a narrow peak is
    width: str = ""


def curve_function(settings: CurveSettings) -> CurveFunction:
    """Says what is wrong with the equation of a user, if it is not complete."""
    if settings.function == "polynomial":
        return _polynomial(settings.order)
    if settings.function == "own":
        equation = read_equation(settings.equation)
        return CurveFunction(equation, ("",) * len(equation.parameters), None)
    return COMMON[settings.function]


def _peak(equation: str, shape: Callable[[np.ndarray], np.ndarray], area: float) -> CurveFunction:
    def starts(x: np.ndarray, y: np.ndarray) -> Sequence[float]:
        top, low, middle = int(np.argmax(y)), int(np.argmin(y)), float(np.median(y))
        center = float(x[top if y[top] - middle >= middle - y[low] else low])
        span = float(np.ptp(x)) or 1.0
        level, height, width = _scan(x, y, np.geomspace(span / 100, span * 2, 40), lambda k: shape((x - center) / k))
        return level, height, center, width

    def under(p: np.ndarray) -> tuple[float, list[float]]:
        return p[1] * p[3] * area, [0.0, p[3] * area, 0.0, p[1] * area]

    return CurveFunction(read_equation(equation), ("y", "y", "x", "x"), starts, frozenset({"w"}), Extra("Area of the peak", "area", under), "xc", "w")


def _scan(x: np.ndarray, y: np.ndarray, tries: np.ndarray, shape: Callable[[float], np.ndarray], level: bool = True) -> tuple[float, float, float]:
    """The best of these numbers for a curve that is a level and a factor times a shape: level, factor and number"""
    best, found = math.inf, (float(y.min()), float(np.ptp(y)) or 1.0, float(tries[tries.size // 2]))
    for one in tries.tolist():
        with np.errstate(all="ignore"):
            row = shape(one)
        if not np.isfinite(row).all() or not np.ptp(row):
            continue
        base = np.column_stack([np.ones_like(row), row] if level else [row])
        factors = np.linalg.lstsq(base, y)[0]
        away = float(np.sum((base @ factors - y) ** 2))
        if away < best:
            best, found = away, (float(factors[0]) if level else 0.0, float(factors[-1]), one)
    return found


def _decay_starts(x: np.ndarray, y: np.ndarray) -> Sequence[float]:
    span = float(np.ptp(x)) or 1.0
    # Counts from the first X, because far from zero every number of the shape would be too small.
    first = float(x.min())
    level, height, time = _scan(x, y, np.geomspace(span / 50, span * 50, 60), lambda k: np.exp(-(x - first) / k))
    return level, height * math.exp(min(first / time, 600.0)), time


def _rise_starts(x: np.ndarray, y: np.ndarray) -> Sequence[float]:
    far = float(np.abs(x).max()) or 1.0
    _, top, rate = _scan(x, y, np.geomspace(0.02 / far, 50 / far, 60), lambda k: 1 - np.exp(-k * x), level=False)
    return top, rate


def _power_starts(x: np.ndarray, y: np.ndarray) -> Sequence[float]:
    sign = 1.0 if np.median(y) >= 0 else -1.0
    good = (x > 0) & (y * sign > 0)
    if np.count_nonzero(good) < 2 or not np.ptp(x[good]):
        return 1.0, 1.0
    power, first = np.polyfit(np.log(x[good]), np.log(y[good] * sign), 1)
    return sign * math.exp(min(float(first), 600.0)), float(power)


def _polynomial(order: int) -> CurveFunction:
    def starts(x: np.ndarray, y: np.ndarray) -> Sequence[float]:
        far = float(np.abs(x).max()) or 1.0
        powers = np.arange(order + 1)
        return (np.linalg.lstsq((x[:, None] / far) ** powers, y)[0] / far**powers).tolist()

    return CurveFunction(read_equation(" + ".join(["b0", "b1*x", *(f"b{i}*x^{i}" for i in range(2, order + 1))])), tuple(range(order + 1)), starts)


COMMON = {
    "gaussian": _peak("y0 + A*exp(-4*ln(2)*(x-xc)^2/w^2)", lambda d: np.exp(-4 * math.log(2) * d * d), AREA_OF_GAUSSIAN),
    "lorentzian": _peak("y0 + A/(1+4*(x-xc)^2/w^2)", lambda d: 1 / (1 + 4 * d * d), AREA_OF_LORENTZIAN),
    "decay": CurveFunction(
        read_equation("y0 + A*exp(-x/t)"), ("y", "y", "x"), _decay_starts, frozenset({"t"}),
        Extra("Half-life, t · ln2", "x", lambda p: (p[2] * math.log(2), [0.0, 0.0, math.log(2)])),
    ),
    "rise": CurveFunction(read_equation("A*(1-exp(-k*x))"), ("y", "per x"), _rise_starts, frozenset({"k"})),
    "power": CurveFunction(read_equation("a*x^b"), ("", ""), _power_starts),
}


def automatic_starts(function: CurveFunction, x: np.ndarray, y: np.ndarray) -> list[float]:
    """1 for each parameter of an equation that InkScope does not know"""
    if function.starts is None:
        return [1.0] * len(function.equation.parameters)
    if x.size > MANY and function.width:
        # A narrow peak must not fall between the points.
        ends = np.argmax(y), np.argmin(y)
        some = np.union1d(np.arange(0, x.size, -(-x.size // MANY)), ends)
    else:
        some = np.arange(0, x.size, max(1, -(-x.size // MANY)))
    return [float(value) if math.isfinite(value) else 1.0 for value in function.starts(x[some], y[some])]
