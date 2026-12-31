"""The highest measured Y of a curve. This is a value of the table, not a fitted peak."""
from collections.abc import Iterator
from dataclasses import dataclass

import numpy as np

from .problems import Problem
from .thinning import Points


@dataclass(frozen=True)
class Highest:
    count: int
    y: float
    x: float
    row: int
    same: int  # How many points have this value. The first one is shown.
    before: float | None  # The points beside it. None at an end of the curve.
    after: float | None


def highest(points: Iterator[Points]) -> Highest:
    count, same, best, last = 0, 0, None, None
    before = after = None
    at_the_end = False  # The highest point is the last one so far, so the next point is still to come.
    for part in points:
        count += len(part)
        if at_the_end:
            after, at_the_end = float(part.y[0]), False
        place = int(np.argmax(part.y))
        y = float(part.y[place])
        if best is not None and y == best[0]:
            same += int(np.count_nonzero(part.y == y))
        elif best is None or y > best[0]:
            best, same = (y, float(part.x[place]), int(part.row[place])), int(np.count_nonzero(part.y == y))
            before = float(part.y[place - 1]) if place else last
            at_the_end = place + 1 == len(part)
            after = None if at_the_end else float(part.y[place + 1])
        last = float(part.y[-1])
    if best is None:
        raise Problem("There are no points in this range.")
    return Highest(count, *best, same, before, after)
