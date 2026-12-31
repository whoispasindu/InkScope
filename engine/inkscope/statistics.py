"""Count, mean, standard deviation, smallest and largest value. The only place where these are calculated."""
import math
from collections.abc import Sequence
from dataclasses import dataclass

import polars as pl

from .source_rows import Cancelled
from .worksheet import Rows, Worksheet


@dataclass(frozen=True)
class Statistics:
    count: int
    mean: float | None = None
    sd: float | None = None  # Of a sample, so it divides by n - 1
    min: float | None = None
    max: float | None = None
    mixed_units: bool = False


def describe(sheet: Worksheet, columns: Sequence[str], rows: Rows | None, cancelled: Cancelled) -> Statistics:
    """All numbers in these cells together. Columns with different units get no mean, because it would mean nothing."""
    numbers = [name for name in columns if sheet.columns[name].kind == "number"]
    if not numbers:
        counted = sheet.run(lambda frame: frame.select(pl.sum_horizontal(pl.col(columns).count())), columns, rows, cancelled)
        return Statistics(sum(frame.item() for frame in counted))
    total = _Total()
    for frame in sheet.run(lambda part: part.select(_summary(name) for name in numbers), numbers, rows, cancelled):
        for name in numbers:
            total.add(**frame[name][0])
    if len({sheet.columns[name].unit.strip() for name in numbers}) > 1:
        return Statistics(total.count, mixed_units=True)
    return total.result()


def _summary(name: str) -> pl.Expr:
    value = pl.col(name)
    return pl.struct(value.count().alias("count"), value.mean().alias("mean"), value.var(ddof=0).alias("spread"), value.min().alias("low"), value.max().alias("high")).alias(name)


class _Total:
    """Joins the results of parts without adding up the raw squares, which would lose digits."""

    def __init__(self) -> None:
        self.count, self._mean, self._squares = 0, 0.0, 0.0
        self._low, self._high = math.inf, -math.inf

    def add(self, count: int, mean: float | None, spread: float | None, low: float | None, high: float | None) -> None:
        if not count:
            return
        both, step = self.count + count, mean - self._mean
        self._squares += spread * count + step * step * self.count * count / both
        self._mean += step * count / both
        self.count = both
        self._low, self._high = min(self._low, low), max(self._high, high)

    def result(self) -> Statistics:
        if not self.count:
            return Statistics(0)
        sd = math.sqrt(self._squares / (self.count - 1)) if self.count > 1 else None
        values = [self._mean, sd, self._low, self._high]
        return Statistics(self.count, *(value if value is None or math.isfinite(value) else None for value in values))
