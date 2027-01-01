"""The data of an analysis: its curves or groups, and the points inside the chosen range."""
import re
from collections.abc import Iterator
from dataclasses import dataclass
from functools import cached_property
from typing import Any

import numpy as np
import polars as pl

from .analysis_records import WITHOUT_X, AnalysisSettings
from .columns import column_letter
from .exclusions import read_excluded
from .graph_groups import group_keys, group_values
from .problems import Problem
from .quick_look import x_of as nearest_x
from .records import MOST_EXCLUDED
from .source_rows import Cancelled
from .statistics import is_there
from .table_store import ROW_ID
from .thinning import LONG_LINE, STRETCHES, Points, join, keep_peaks
from .wording import many
from .worksheet import Build, Rows, Worksheet

MOST_IN_MEMORY = 1_000_000  # For calculations that need all points of a curve at once
POWERS = ("", "", *"²³⁴⁵⁶")
ENERGY = {"Pa": "J/m³", "kPa": "kJ/m³", "MPa": "MJ/m³", "GPa": "GJ/m³"}


@dataclass(frozen=True)
class Dataset:
    """One curve or one group. Points without X or Y are NaN, so a calculation can see where a value is missing."""

    key: str  # The ID of the Y column, or `=` and the name of a group, as in graphs
    name: str
    letter: str
    y: str
    x: str  # Empty if there is none. Only statistics can work without it.
    value: Any  # Of the group column. None without groups.
    sheet: Worksheet  # With all values, also the excluded ones
    settings: AnalysisSettings
    cancelled: Cancelled
    second: Any = None  # The value of the second factor, if there is one

    @property
    def needs_x(self) -> bool:
        return self.settings.kind not in WITHOUT_X or self.settings.range == "x"

    @property
    def columns(self) -> list[str]:
        return list(dict.fromkeys(name for name in (self.y, self.x if self.needs_x else "", self.settings.group, self.settings.second, *self._same_rows) if name))

    @property
    def _same_rows(self) -> tuple[str, ...]:
        """The columns that all need a value in a row"""
        return self.settings.ys if self.settings.same_rows else ()

    @property
    def rows(self) -> Rows | None:
        if self.settings.range != "rows":
            return None
        return range(min(int(self.settings.start) - 1, self.sheet.rows), min(int(self.settings.end), self.sheet.rows))

    def inside(self, part: pl.LazyFrame) -> pl.LazyFrame:
        """The rows of this group and range. For an area, a row without X stays, because it can be a gap in the curve."""
        part = self._group(part)
        if self.settings.range == "x":
            x = _number(self.x)
            here = x.is_between(self.settings.start, self.settings.end)
            part = part.filter(here | x.is_null() if self.settings.kind == "area" else here)
        return part

    def _group(self, part: pl.LazyFrame) -> pl.LazyFrame:
        factors = ((self.settings.group, self.value), (self.settings.second, self.second))
        return part.filter(pl.lit(True), *(pl.col(name) == value for name, value in factors if name), *(is_there(self.sheet, name) for name in self._same_rows))

    def points(self) -> Iterator[Points]:
        """All rows of the range in the order of the table, part by part"""
        return self._read(self.sheet.used(), self.rows, self.inside)

    def good_points(self) -> Iterator[Points]:
        for part in self.points():
            good = np.isfinite(part.x) & np.isfinite(part.y)
            if good.any():
                yield part.at(good)

    def outside(self) -> Points:
        """The points of the curve that the range leaves out, for the graph beside the numbers"""
        if self.settings.range == "all":
            return join([])
        start, end = self.settings.start, self.settings.end

        def rest(part: pl.LazyFrame) -> pl.LazyFrame:
            place = _number(self.x) if self.settings.range == "x" else pl.col(ROW_ID)
            there = [pl.col(name).is_not_null() for name in self.columns]
            return self._group(part).filter(~place.is_between(start, end), *there)

        return join([self.fewer(part) for part in self._read(self.sheet.used(), None, rest)])

    def fewer(self, part: Points) -> Points:
        """Enough points for a graph. Every peak stays."""
        rows = self.sheet.rows
        return part if rows <= LONG_LINE else keep_peaks(part, -(-rows // STRETCHES), ordered=True)

    @cached_property
    def excluded(self) -> list[dict[str, Any]]:
        """The excluded points inside the range, with their reasons"""
        found = read_excluded(self.sheet, self.columns, self._points(self.inside))
        return found if self.rows is None else [one for one in found if self.rows.start < one["row"] <= self.rows.stop]

    def _read(self, sheet: Worksheet, rows: Rows | None, only: Build) -> Iterator[Points]:
        for frame in sheet.run(self._points(only), self.columns, rows, self.cancelled):
            if frame.height:
                yield Points(*(frame[name].fill_null(float("nan")).to_numpy() for name in ("x", "y")), frame[ROW_ID].to_numpy())

    def _points(self, only: Build) -> Build:
        """Without X, the number of the row takes its place."""
        x = pl.col(ROW_ID).cast(pl.Float64) if self.settings.kind in WITHOUT_X else _number(self.x)
        return lambda part: only(part).select(ROW_ID, x.alias("x"), _number(self.y).alias("y"))


def all_points(dataset: Dataset, least: int) -> Points:
    """The good points of the range, for a calculation that needs all of them at once"""
    kept, count = [], 0
    for part in dataset.good_points():
        kept.append(part)
        count += len(part)
        if count > MOST_IN_MEMORY:
            raise Problem(f"This range has more than {MOST_IN_MEMORY:,} points. Choose a smaller part{'' if dataset.settings.kind in WITHOUT_X else ' of X'}.")
    if count < least:
        raise Problem(f"Only {many(count, 'point')} in this range. This report needs at least {least}.")
    return join(kept)


def datasets(sheet: Worksheet, settings: AnalysisSettings, cancelled: Cancelled) -> list[Dataset]:
    if not settings.columns() <= set(sheet.columns):
        raise Problem("This analysis uses a column that is not in the table any more.")
    places = list(sheet.columns)

    def one(key: str, name: str, y: str, value: Any = None, second: Any = None) -> Dataset:
        return Dataset(key, name, column_letter(places.index(y)), y, settings.x or nearest_x(sheet, y) or "", value, sheet, settings, cancelled, second)

    if settings.group:
        groups = groups_of(sheet, settings.group, cancelled)
        if settings.second:
            cells = [(f"{a}, {b}", value, second) for value, a in groups for second, b in groups_of(sheet, settings.second, cancelled)]
            return [one(key, name, settings.ys[0], value, second) for key, (name, value, second) in zip(group_keys([(None, cell[0]) for cell in cells]), cells, strict=True)]
        return [one(key, name, settings.ys[0], value) for key, (value, name) in zip(group_keys(groups), groups, strict=True)]
    return [one(y, sheet.columns[y].name, y) for y in settings.ys]


def groups_of(sheet: Worksheet, column: str, cancelled: Cancelled) -> list[tuple[Any, str]]:
    """The values of a group column, with their names"""
    groups = group_values(sheet, column, cancelled)
    if not groups:
        raise Problem(f"“{sheet.columns[column].name}” has no values to use as groups.")
    return groups


def rows_of(sheet: Worksheet, settings: AnalysisSettings, key: str, cancelled: Cancelled) -> tuple[str, list[int]]:
    """The Y column of one dataset, and the row IDs of its points inside the range"""
    dataset = next((one for one in datasets(sheet, settings, cancelled) if one.key == key), None)
    if dataset is None:
        raise Problem("This curve is not in the graph any more.")
    check(dataset)
    rows: list[int] = []
    for part in dataset.good_points():
        rows += part.row.tolist()
        if len(rows) > MOST_EXCLUDED:
            raise Problem(f"This part has more than {MOST_EXCLUDED:,} points. Choose a smaller part, or give the analysis a range.")
    return dataset.y, rows


def check(dataset: Dataset) -> None:
    """Says what is wrong with the columns of this dataset, before anything is calculated."""
    sheet, settings = dataset.sheet, dataset.settings
    y = sheet.columns[dataset.y]
    if y.kind != "number":
        raise Problem(f"“{y.name}” does not hold numbers.")
    if not dataset.needs_x:
        return
    if not dataset.x:
        raise Problem(f"There is no X column to the left of “{y.name}”. Choose an X column first.")
    x = sheet.columns[dataset.x]
    if x.kind == "text":
        raise Problem(f"“{x.name}” holds text. X must be numbers.")
    if x.kind == "date" and settings.kind not in (*WITHOUT_X, "highest"):
        raise Problem(f"“{x.name}” holds dates. This report needs numbers for X.")
    if settings.kind == "area" and settings.percent and x.unit != "%":
        raise Problem(f"X is in {x.unit or 'no unit'}, not in %. Switch off “Count 100 % as 1”.")


def units(dataset: Dataset) -> dict[str, str]:
    """The units of the results"""
    y = dataset.sheet.columns[dataset.y].unit
    x = dataset.sheet.columns[dataset.x].unit if dataset.x else ""
    if dataset.settings.percent and x == "%":
        area = ENERGY.get(y, y)
    else:
        area = f"{_whole(y)}·{_whole(x)}" if y and x else y or x
    return {"x": x, "y": y, "slope": factor_unit(y, x, 1), "area": area}


def factor_unit(y: str, x: str, power: int) -> str:
    """The unit of a factor of x, or of a power of x: “kPa/s²”"""
    if not x or not power:
        return y
    return f"{_whole(y) or '1'}/{_whole(x)}{POWERS[power]}"


def _whole(unit: str) -> str:
    """Brackets around a unit with several parts, so “N/mm” for each second is “(N/mm)/s”"""
    return f"({unit})" if re.search(r"[/·* ]", unit) else unit


def _number(column: str) -> pl.Expr:
    return pl.col(column).to_physical().cast(pl.Float64)
