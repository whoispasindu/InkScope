"""The curve below the peaks: an automatic one, or straight lines between chosen points."""
from collections.abc import Sequence

import numpy as np

from .problems import Cancelled as Stopped
from .source_rows import Cancelled

MOST_ROUNDS = 60
SETTLED = 1e-3
SUGGESTED = 5


def automatic_baseline(y: np.ndarray, stiffness: int, cancelled: Cancelled) -> np.ndarray:
    """arPLS: a stiff curve that learns which points belong to peaks. S.-J. Baek, A. Park, Y.-J. Ahn and J. Choo, Analyst 140 (2015) 250."""
    from scipy.linalg import solveh_banded
    if y.size < 5:
        return y.copy()
    middle, size = float(np.median(y)), float(np.ptp(y)) or 1.0
    values = (y - middle) / size
    bands = _bending(y.size) * 10.0**stiffness
    weights, base = np.ones(y.size), values
    for _ in range(MOST_ROUNDS):
        if cancelled():
            raise Stopped
        full = bands.copy()
        full[0] += weights
        base = solveh_banded(full, weights * values, lower=True, check_finite=False)
        away = values - base
        under = away[away < 0]
        if not under.size:
            break
        mean, spread = float(under.mean()), float(under.std()) or 1e-12
        now = 1 / (1 + np.exp(np.clip(2 * (away - (2 * spread - mean)) / spread, -500, 500)))
        change = float(np.linalg.norm(weights - now) / np.linalg.norm(weights))
        weights = now
        if change < SETTLED:
            break
    return base * size + middle


def _bending(count: int) -> np.ndarray:
    """The three lower bands of D'D, where D takes the second differences"""
    main, next_one, next_two = np.full(count, 6.0), np.full(count, -4.0), np.ones(count)
    main[[0, -1]], main[[1, -2]] = 1.0, 5.0
    next_one[[0, -2]] = -2.0
    return np.array([main, next_one, next_two])


def straight_baseline(x: np.ndarray, knots: Sequence[tuple[float, float]]) -> np.ndarray:
    """Joins the points with straight lines. Outside of them it goes on level. Zero without points."""
    if not knots:
        return np.zeros_like(x)
    ordered = sorted(knots)
    return np.interp(x, [knot[0] for knot in ordered], [knot[1] for knot in ordered])


def suggested_knots(x: np.ndarray, base: np.ndarray) -> list[tuple[float, float]]:
    """A few points on a baseline, to begin with own points"""
    places = np.unique(np.linspace(0, x.size - 1, SUGGESTED).round().astype(int))
    return [(float(x[i]), float(base[i])) for i in places]
