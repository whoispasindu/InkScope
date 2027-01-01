"""Smoothing with a small polynomial through the neighbors of each point, the method of Savitzky and Golay.

It uses the real distances in X, so it is also right for points that are not evenly spaced. A moving average is the
same with order 0.
"""
import itertools

import numpy as np

from .problems import Cancelled as Stopped
from .source_rows import Cancelled

AT_ONCE = 5_000  # Points


def smooth(x: np.ndarray, y: np.ndarray, width: int, order: int, cancelled: Cancelled) -> np.ndarray:
    """At the ends of the curve, a point has fewer neighbors on one side."""
    side = min(width // 2, y.size // 2)
    if side < 1:
        return y.copy()
    result = np.empty_like(y)
    near = np.arange(-side, side + 1)
    # The ends come apart, because their points can need more care.
    cuts = [0, side, *range(side + AT_ONCE, y.size - side, AT_ONCE), y.size - side, y.size]
    for start, end in itertools.pairwise(cuts):
        if cancelled():
            raise Stopped
        here = np.arange(start, end)
        if here.size:
            result[here] = _middle(x, y, here, here[:, None] + near, order)
    return result


def _middle(x: np.ndarray, y: np.ndarray, here: np.ndarray, places: np.ndarray, order: int) -> np.ndarray:
    """The value of each small polynomial at its own point"""
    there = (places >= 0) & (places < y.size)
    places = np.clip(places, 0, y.size - 1)
    away = np.where(there, x[places] - x[here, None], 0.0)
    away /= np.abs(away).max(axis=1, keepdims=True)
    # Around the value itself, so a small change on a large number keeps its digits.
    values = np.where(there, y[places] - y[here, None], 0.0)
    powers = np.where(there[:, :, None], away[:, :, None] ** np.arange(order + 1), 0.0)
    left, right = powers.transpose(0, 2, 1) @ powers, powers.transpose(0, 2, 1) @ values[:, :, None]
    if there.sum(axis=1).min() > order:
        return y[here] + np.linalg.solve(left, right)[:, 0, 0]
    # Near the ends there can be fewer points than the order needs. Then the simplest polynomial through them counts.
    return y[here] + (np.linalg.pinv(left, rcond=1e-12, hermitian=True) @ right)[:, 0, 0]
