"""Finds the peaks of a curve and measures them, without any shape in mind."""
from bisect import bisect
from dataclasses import dataclass

import numpy as np

NEARLY_ZERO = 0.01  # Of the height. A peak ends where the curve comes down to this.


@dataclass(frozen=True)
class Peak:
    place: int  # The place of the highest point
    x: float
    height: float
    first: int  # The first and last point of its area
    last: int
    width: float | None  # At half of the height. None if a neighbor covers one side.
    area: float


def find_peaks(x: np.ndarray, y: np.ndarray, least: float, apart: float) -> list[int]:
    """The places of all tops that stand out from the curve beside them by `least` percent of the strongest one."""
    tops = _tops(y)
    if not tops.size:
        return []
    out = _standing_out(y, tops)
    tops = tops[(out >= out.max() * least / 100) & (out > 0)]
    kept: list[int] = []  # Always in order, so only the two neighbors of a new one matter
    for top in tops[np.argsort(-y[tops], kind="stable")].tolist():  # The higher one of two near ones stays.
        at = bisect(kept, top)
        if all(abs(x[top] - x[other]) >= apart for other in kept[max(at - 1, 0) : at + 1]):
            kept.insert(at, top)
    return kept


def _tops(y: np.ndarray) -> np.ndarray:
    """Points that are higher than both sides. The middle of a flat top counts."""
    steps = np.flatnonzero(np.diff(y))  # The last point of each level part
    firsts, lasts = np.concatenate(([0], steps + 1)), np.concatenate((steps, [y.size - 1]))
    levels = y[firsts]
    if levels.size < 3:
        return np.empty(0, dtype=int)
    inner = np.flatnonzero((levels[1:-1] > levels[:-2]) & (levels[1:-1] > levels[2:])) + 1
    return (firsts[inner] + lasts[inner]) // 2


def _standing_out(y: np.ndarray, tops: np.ndarray) -> np.ndarray:
    """How far one must go down from each top before it goes up to a higher one: its prominence"""
    valleys = np.minimum.reduceat(y, np.concatenate(([0], tops)))  # Before each top, and after the last one
    heights = y[tops]

    def lowest(heights: list[float], before: list[float]) -> list[float]:
        found, higher = [], []  # `higher` holds the tops that can still stop a later one, with the lowest point since then.
        for height, low in zip(heights, before, strict=True):
            while higher and higher[-1][0] <= height:
                low = min(low, higher.pop()[1])
            higher.append((height, low))
            found.append(low)
        return found

    left = lowest(heights.tolist(), valleys[:-1].tolist())
    right = lowest(heights[::-1].tolist(), valleys[:0:-1].tolist())[::-1]
    return heights - np.maximum(left, right)


def measure_peaks(x: np.ndarray, y: np.ndarray, places: list[int]) -> list[Peak]:
    """`y` counts from the baseline. The area between two peaks is cut at the lowest point."""
    ends = [0, *places, y.size - 1]
    return [_measured(x, y, top, ends[i], ends[i + 2]) for i, top in enumerate(places)]


def _measured(x: np.ndarray, y: np.ndarray, top: int, before: int, after: int) -> Peak:
    height = float(y[top])
    first = top - _end(y[before : top + 1][::-1], height)
    last = top + _end(y[top : after + 1], height)
    left, right = _half(x, y, top, first, height), _half(x, y, top, last, height)
    return Peak(top, float(x[top]), height, first, last, None if left is None or right is None else abs(right - left), float(np.trapezoid(y[first : last + 1], x[first : last + 1])))


def _end(side: np.ndarray, height: float) -> int:
    """How many points a peak has on one side: until the curve is nearly at zero, or until the lowest point before the next peak"""
    down = np.flatnonzero(side <= height * NEARLY_ZERO)
    return int(down[0]) if down.size else int(np.argmin(side))


def _half(x: np.ndarray, y: np.ndarray, top: int, end: int, height: float) -> float | None:
    """Where the curve crosses half of the height, between two points"""
    way = 1 if end > top else -1
    side = np.arange(top, end + way, way)
    below = np.flatnonzero(y[side] <= height / 2)
    if not below.size or height <= 0:
        return None
    after = side[below[0]]
    if after == top:
        return None
    before = after - way
    return float(x[before] + (x[after] - x[before]) * (y[before] - height / 2) / (y[before] - y[after]))
