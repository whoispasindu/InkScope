"""Finds the numbers that bring a curve as near as possible to the points, and the errors of these numbers.

SciPy does the search. This file prepares it and says in plain words what happened.
"""
import math
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

from .problems import Cancelled as Stopped
from .problems import Problem
from .source_rows import Cancelled
from .wording import many

MOST_STEPS = 1_000
SMALLEST_CHANGE = 1e-13  # The search ends when a step changes less than this part of the numbers.
SMALLEST_SPREAD = 1e-6  # Below this, the points do not decide all numbers.
STRONG_TIE = 0.995
SETTLED = 1e-3  # At the lowest point, a small step can explain no more than this part of the residuals.
EXACT = 1e-9  # Residuals below this part of Y are only rounding.
MOST_TRIES = 5
UNSETTLED = "The fit did not settle. Try other starting values, or fix one parameter."

type Model = Callable[[np.ndarray], tuple[np.ndarray, np.ndarray]]  # Y at each point, and one row of slopes for each number


@dataclass(frozen=True)
class Limits:
    start: np.ndarray
    low: np.ndarray
    high: np.ndarray
    fixed: np.ndarray


@dataclass(frozen=True)
class Fit:
    values: np.ndarray
    count: int
    steps: int
    residuals: np.ndarray
    residual_sd: float  # The typical distance of a point from the curve, also if some points count more
    r2: float | None  # None if all Y are the same, because then it is not defined
    adjusted_r2: float | None
    freedom: int  # Points minus the numbers that were found
    at_limit: np.ndarray
    covariance: np.ndarray | None  # None if the points do not decide all numbers. Zero for a number that is fixed or at a limit.

    @property
    def errors(self) -> list[float | None]:
        if self.covariance is None:
            return [None] * self.values.size
        return [math.sqrt(square) if square > 0 else None for square in np.diag(self.covariance).tolist()]

    def error_of(self, slopes: np.ndarray) -> float | None:
        """The error of something calculated from the numbers. `slopes` says how fast it changes with each of them."""
        return None if self.covariance is None else math.sqrt(max(0.0, float(slopes @ self.covariance @ slopes))) or None

    def strongest_tie(self) -> tuple[int, int, float] | None:
        """The two numbers that depend most on each other, if that is a problem"""
        if self.covariance is None:
            return None
        errors = np.sqrt(np.diag(self.covariance))
        size = np.outer(errors, errors)
        ties = np.triu(np.divide(self.covariance, size, out=np.zeros_like(size), where=size > 0), 1)
        i, j = np.unravel_index(int(np.argmax(np.abs(ties))), ties.shape)
        return (int(i), int(j), float(ties[i, j])) if abs(ties[i, j]) > STRONG_TIE else None


def fit_least_squares(model: Model, y: np.ndarray, weights: np.ndarray | None, limits: Limits, cancelled: Cancelled) -> Fit:
    """`weights` say how much each point counts. None counts all the same."""
    values, free = np.where(limits.fixed, limits.start, np.clip(limits.start, limits.low, limits.high)), ~limits.fixed
    count = y.size
    if not free.any():
        raise Problem("Every parameter is fixed, so there is nothing to fit.")
    if count <= np.count_nonzero(free):
        raise Problem(f"Only {many(count, 'point')} for {many(np.count_nonzero(free), 'parameter')}. Choose a larger range, or fix some parameters.")
    root = np.ones(count) if weights is None else np.sqrt(weights)
    # The size of the numbers must not matter: nanoamperes and gigapascals take the same way.
    size = float(np.sqrt(np.mean((root * y) ** 2))) or 1.0
    root = root / size
    steps, tries, at_limit = 0, 0, np.zeros(values.size, dtype=bool)
    while True:
        values, more, stopped = _search(model, y, root, values, limits, free, MOST_STEPS - steps, cancelled)
        steps, tries = steps + more, tries + 1
        if not stopped.any():
            if _is_settled(model, y, root, values, free):
                break
            # SciPy sometimes stops too early when one number hardly changes the curve. A new search goes on from there.
            if tries >= MOST_TRIES or steps >= MOST_STEPS:
                raise Problem(UNSETTLED)
            continue
        tries = 0
        # A number at its limit stays exactly there while the others settle.
        at_limit |= stopped
        free &= ~stopped
        if not free.any():
            break
    return _result(model, y, root, values, free, at_limit, steps)


def _search(model: Model, y: np.ndarray, root: np.ndarray, start: np.ndarray, limits: Limits, free: np.ndarray, most: int, cancelled: Cancelled) -> tuple[np.ndarray, int, np.ndarray]:
    from scipy.optimize import least_squares

    def whole(some: np.ndarray) -> np.ndarray:
        values = start.copy()
        values[free] = some
        return values

    def away(some: np.ndarray) -> np.ndarray:
        if cancelled():
            raise Stopped
        return root * (model(whole(some))[0] - y)

    def slopes(some: np.ndarray) -> np.ndarray:
        return (model(whole(some))[1][free] * root).T

    unsettled = Problem(UNSETTLED)
    try:
        with np.errstate(all="ignore"):
            found = least_squares(away, start[free], slopes, (limits.low[free], limits.high[free]), "trf", SMALLEST_CHANGE, SMALLEST_CHANGE, None, "jac", max_nfev=max(most, 1))
    except (ValueError, np.linalg.LinAlgError) as problem:
        raise unsettled from problem
    if found.status <= 0 or not np.isfinite(found.x).all():
        raise unsettled
    values, stopped = whole(found.x), np.zeros(start.size, dtype=bool)
    stopped[free] = found.active_mask != 0
    values = np.where(stopped, np.where(np.abs(values - limits.low) < np.abs(limits.high - values), limits.low, limits.high), values)
    return values, found.nfev, stopped


def _is_settled(model: Model, y: np.ndarray, root: np.ndarray, values: np.ndarray, free: np.ndarray) -> bool:
    """At the lowest point, the residuals are at right angles to every slope (Bates and Watts, 1981)."""
    with np.errstate(all="ignore"):
        fitted, slopes = model(values)
    away, some = root * (y - fitted), (slopes[free] * root).T
    length = float(np.linalg.norm(away))
    size = np.sqrt(np.sum(some**2, axis=0))
    if length <= EXACT * math.sqrt(y.size) or not np.isfinite(size).all():
        return True
    some = some[:, size > 0] / size[size > 0]
    if not some.size:
        return True
    directions, spread, _ = np.linalg.svd(some, full_matrices=False)
    return float(np.linalg.norm(directions[:, spread > SMALLEST_SPREAD * spread[0]].T @ away)) <= SETTLED * length


def _result(model: Model, y: np.ndarray, root: np.ndarray, values: np.ndarray, free: np.ndarray, at_limit: np.ndarray, steps: int) -> Fit:
    with np.errstate(all="ignore"):
        fitted, slopes = model(values)
    count, used = y.size, np.count_nonzero(free)
    rest = y - fitted
    left = float(np.sum((root * rest) ** 2))
    middle = float(np.sum(root**2 * y) / np.sum(root**2))
    whole = float(np.sum((root * (y - middle)) ** 2))
    r2 = None if y.min() == y.max() else 1 - left / whole
    return Fit(
        values, count, steps, rest, math.sqrt(float(rest @ rest) / (count - used)), r2, None if r2 is None else 1 - (1 - r2) * (count - 1) / (count - used),
        count - used, at_limit, _covariance((slopes * root).T, free, left / (count - used)),
    )


def _covariance(slopes: np.ndarray, free: np.ndarray, variance: float) -> np.ndarray | None:
    full = np.zeros((free.size, free.size))
    if not free.any():
        return full
    some = slopes[:, free]
    size = np.sqrt(np.sum(some**2, axis=0))
    if not np.isfinite(size).all() or not size.all():
        return None
    _, spread, turn = np.linalg.svd(some / size, full_matrices=False)
    if spread[-1] < SMALLEST_SPREAD * spread[0]:
        return None
    turned = turn.T / spread
    full[np.ix_(free, free)] = turned @ turned.T * variance / np.outer(size, size)
    return full
