"""Leaves out points of very long curves that nobody could see on the page. Every peak stays."""
import math
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np

LONG_LINE = 6_000
STRETCHES = 1_500
MANY_SYMBOLS = 20_000
MOST_SYMBOLS = 40_000
SMALLEST_PLACE = 0.2  # mm


@dataclass(frozen=True)
class Points:
    """Points of a curve in the order of the table."""

    x: np.ndarray
    y: np.ndarray
    row: np.ndarray | None = None  # Row IDs. A mean of several rows has none.
    error: np.ndarray | None = None  # NaN where there is none
    n: np.ndarray | None = None  # The number of rows behind a mean

    def __len__(self) -> int:
        return self.x.size

    def at(self, choice: np.ndarray) -> "Points":
        """The points that are true in this mask, or at these places."""
        return Points(*(None if part is None else part[choice] for part in (self.x, self.y, self.row, self.error, self.n)))


def join(parts: Sequence[Points]) -> Points:
    def one(name: str) -> np.ndarray | None:
        values = [getattr(part, name) for part in parts]
        return None if any(value is None for value in values) else np.concatenate(values)
    return Points(*(one(name) for name in ("x", "y", "row", "error", "n"))) if parts else Points(np.empty(0), np.empty(0))


def near_the_axes(points: Points, x_axis: dict[str, Any], y_axis: dict[str, Any], line: bool) -> Points:
    """Without the points outside the axes. A line keeps the ones it needs to reach the edge."""
    if x_axis["log"]:
        points = points.at(points.x > 0)
    if y_axis["log"]:
        points = points.at(points.y > 0)
    beyond = [points.x < x_axis["low"], points.x > x_axis["high"], points.y < y_axis["low"], points.y > y_axis["high"]]
    if not any(side.any() for side in beyond):
        return points
    outside = np.zeros(len(points), dtype=bool)
    for side in beyond:
        if line:
            # Both neighbours on the same side: this part of the line cannot be seen.
            outside[1:-1] |= side[1:-1] & side[:-2] & side[2:]
        else:
            outside |= side
    return points.at(~outside)


def keep_peaks(points: Points, stretch: int, ordered: bool) -> Points:
    """From each stretch of rows only the first, last, lowest and highest point."""
    chosen: set[int] = set()
    for start in range(0, len(points), stretch):
        end = min(start + stretch, len(points))
        chosen |= {start, end - 1}
        for values in (points.y,) if ordered else (points.y, points.x):
            chosen |= {start + int(np.argmin(values[start:end])), start + int(np.argmax(values[start:end]))}
    return points.at(np.array(sorted(chosen), dtype=np.int64))


def one_per_place(points: Points, x_axis: dict[str, Any], y_axis: dict[str, Any], page: tuple[float, float]) -> Points:
    """One symbol in each small square of the page. Symbols on top of each other look like one."""
    place = SMALLEST_PLACE
    while True:
        across = _places(points.x, x_axis, math.ceil(page[0] / place))
        up = _places(points.y, y_axis, math.ceil(page[1] / place))
        first = np.unique(up * (math.ceil(page[0] / place) + 1) + across, return_index=True)[1]
        if first.size <= MOST_SYMBOLS:
            return points.at(np.sort(first))
        place *= 2


def _places(values: np.ndarray, axis: dict[str, Any], count: int) -> np.ndarray:
    low, high = axis["low"], axis["high"]
    if axis["log"]:
        values, low, high = np.log(values), math.log(low), math.log(high)
    return np.clip((values - low) / (high - low) * count, 0, count).astype(np.int64)
