"""A straight line through points, with the errors of its slope and intercept: ordinary least squares, all points count the same."""
import math
from collections.abc import Callable, Iterator
from dataclasses import dataclass

import numpy as np

from .problems import Problem
from .student_t import t_quantile_95
from .thinning import Points


@dataclass(frozen=True)
class Line:
    count: int
    slope: float
    slope_se: float
    slope_ci95: float
    intercept: float
    intercept_se: float
    intercept_ci95: float
    residual_sd: float
    r2: float | None  # None if all Y are the same, because then it is not defined
    adjusted_r2: float | None
    x_low: float
    x_high: float


@dataclass
class _Sums:
    """Means and squares around them. Two parts are joined without losing digits."""

    n: int = 0
    x: float = 0.0
    y: float = 0.0
    xx: float = 0.0
    xy: float = 0.0
    yy: float = 0.0

    def add(self, part: Points) -> None:
        n, x, y = len(part), float(part.x.mean()), float(part.y.mean())
        dx, dy = part.x - x, part.y - y
        total = self.n + n
        away_x, away_y, share = x - self.x, y - self.y, self.n * n / total
        self.xx += float(dx @ dx) + away_x * away_x * share
        self.xy += float(dx @ dy) + away_x * away_y * share
        self.yy += float(dy @ dy) + away_y * away_y * share
        self.x += away_x * n / total
        self.y += away_y * n / total
        self.n = total


def fit_line(points: Callable[[], Iterator[Points]]) -> tuple[Line, Callable[[Points], Points]]:
    """Reads the points twice. Also returns how to get the residuals of some points."""
    sums, x_ends, y_ends = _Sums(), [math.inf, -math.inf], [math.inf, -math.inf]
    with np.errstate(over="ignore", invalid="ignore"):
        for part in points():
            sums.add(part)
            for ends, values in ((x_ends, part.x), (y_ends, part.y)):
                ends[:] = min(ends[0], float(values.min())), max(ends[1], float(values.max()))
        if sums.n < 3:
            raise Problem(f"A line with errors needs at least 3 points. Here {'is 1' if sums.n == 1 else f'are {sums.n}'}.")
        if x_ends[0] == x_ends[1]:
            raise Problem("All X values are the same, so there is no line.")
        if not all(map(math.isfinite, (sums.xx, sums.xy, sums.yy))) or not sums.xx:
            raise Problem("These numbers are too large or too close together to fit a line.")
        slope = sums.xy / sums.xx

        def residuals(part: Points) -> Points:
            return Points(part.x, (part.y - sums.y) - slope * (part.x - sums.x), part.row)

        left = sum(float(rest @ rest) for rest in (residuals(part).y for part in points()))
    flat = y_ends[0] == y_ends[1]
    sd = math.sqrt(left / (sums.n - 2))
    slope_se = sd / math.sqrt(sums.xx)
    intercept_se = sd * math.sqrt(1 / sums.n + sums.x * sums.x / sums.xx)
    r2 = None if flat else 1 - left / sums.yy
    t = t_quantile_95(sums.n - 1)  # A line has n - 2 degrees of freedom.
    return Line(
        sums.n, slope, slope_se, slope_se * t, sums.y - slope * sums.x, intercept_se, intercept_se * t, sd,
        r2, None if r2 is None else 1 - (1 - r2) * (sums.n - 1) / (sums.n - 2), *x_ends,
    ), residuals
