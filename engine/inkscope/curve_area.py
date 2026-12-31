"""The area between a curve and zero, with the trapezoidal rule and the real distances of X."""
from collections.abc import Callable, Iterator
from dataclasses import dataclass

import numpy as np

from .problems import Problem
from .thinning import Points, join

MOST_STEPS = 400


@dataclass(frozen=True)
class Area:
    count: int
    area: float
    x_from: float
    x_to: float
    falls: bool  # X falls from row to row, as in some spectra. The area counts from the smallest X all the same.
    joined: int  # Missing places that the curve goes across
    steps: list[dict[str, float]]  # Only the first ones


def curve_area(points: Iterator[Points], join_gaps: bool, percent: bool, excluded: set[int], keep: Callable[[Points], Points]) -> tuple[Area, Points]:
    """Also returns the area up to each point that `keep` leaves. Stops at a gap or if X turns back, and never sorts."""
    by = 100.0 if percent else 1.0
    last: Points | None = None
    way, count, total, joined, hole, start = 0.0, 0, 0.0, 0, 0, 0.0
    steps: list[dict[str, float]] = []
    grown: list[Points] = []
    for part in points:
        good = np.isfinite(part.x) & np.isfinite(part.y)
        places = np.flatnonzero(good)
        if not places.size:
            hole = hole or (int(part.row[0]) if last is not None else 0)
            continue
        between = np.flatnonzero(~good[places[0] : places[-1]]) + places[0]
        if last is not None and not hole and places[0] > 0:
            hole = int(part.row[0])
        first_hole = hole or (int(part.row[between[0]]) if between.size else 0)
        if first_hole and not join_gaps:
            what = "is excluded" if first_hole in excluded else "has no value"
            raise Problem(f"Row {first_hole:,} inside the curve {what}. Join the points beside it, or choose another range.")
        joined += (1 if hole else 0) + int(np.count_nonzero(np.diff(places) > 1))
        hole = int(part.row[places[-1] + 1]) if places[-1] + 1 < len(part) else 0
        here = part.at(places)
        chain = here if last is None else join([last, here])
        across = np.diff(chain.x)
        if across.size:
            way = way or float(np.sign(across[0]))
            wrong = np.flatnonzero(across * way <= 0)
            if wrong.size or not way:
                raise Problem(f"X does not go on in one direction at row {int(chain.row[wrong[0] + 1]):,}. Correct or sort the data first.")
        pieces = np.abs(across) * (chain.y[1:] + chain.y[:-1]) / 2
        sums = total + np.cumsum(pieces)
        for i in range(min(pieces.size, MOST_STEPS - len(steps))):
            steps.append({"row": int(chain.row[i + 1]), "x_from": float(chain.x[i]), "x_to": float(chain.x[i + 1]), "area": float(pieces[i] / by), "total": float(sums[i] / by)})
        if last is None:
            start = float(here.x[0])
            sums = np.concatenate(([0.0], sums))
        grown.append(keep(Points(here.x, sums / by, here.row)))
        total, count, last = float(sums[-1]), count + len(here), here.at(np.array([len(here) - 1]))
    if last is None or count < 2:
        raise Problem(f"An area needs at least 2 points. Here {'is 1' if count else 'are 0'}.")
    ends = sorted((start, float(last.x[0])))
    if not np.isfinite(total):
        raise Problem("These numbers are too large to calculate an area.")
    return Area(count, total / by, *ends, way < 0, joined, steps), join(grown)
