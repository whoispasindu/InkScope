"""Sorting and filtering. Both change only the order in which rows are shown, never the data."""
from dataclasses import dataclass

import numpy as np
import polars as pl

from .entered_values import Refused, read_value
from .problems import Problem
from .source_rows import Cancelled
from .table_store import ROW_ID
from .worksheet import Worksheet


@dataclass(frozen=True)
class Sort:
    column: str
    descending: bool


@dataclass(frozen=True)
class Filter:
    column: str
    test: str  # at_least, at_most, is or contains
    value: str


@dataclass(frozen=True, eq=False)
class View:
    sort: Sort | None
    filter: Filter | None
    rows: np.ndarray  # Positions in the table, in the order they are shown


def make_view(sheet: Worksheet, sort: Sort | None, chosen: Filter | None, cancelled: Cancelled) -> View:
    for used in (sort, chosen):
        if used and used.column not in sheet.columns:
            raise Problem("This column is not in the table any more.")
    if sort is None and chosen is None:
        raise Problem("Choose what to sort or filter by.")
    if sheet.rows >= 2**32:
        raise Problem("This table is too long to sort or filter.")
    places = (pl.col(ROW_ID) - 1).cast(pl.UInt32).alias("at")
    wanted = [_sort_key(sheet, sort).alias("key")] if sort else []
    if chosen:
        keep, wanted = _condition(sheet, chosen), [places, *wanted]

    def build(frame: pl.LazyFrame) -> pl.LazyFrame:
        return (frame.filter(keep) if chosen else frame).select(wanted)

    columns = list(dict.fromkeys(used.column for used in (sort, chosen) if used))
    found = pl.concat(sheet.run(build, columns, cancelled=cancelled))
    if not found.height:
        raise Problem("No rows match, so the filter was not applied.")
    if sort:
        order = found.select(pl.arg_sort_by("key", descending=sort.descending, nulls_last=True, maintain_order=True)).to_series()
        rows = found["at"].gather(order) if chosen else order  # Without a filter the order already holds the rows.
    else:
        rows = found["at"]
    return View(sort, chosen, rows.to_numpy())


def _sort_key(sheet: Worksheet, sort: Sort) -> pl.Expr:
    key = pl.col(sort.column)
    return key.str.to_lowercase() if sheet.columns[sort.column].kind == "text" else key


def _condition(sheet: Worksheet, chosen: Filter) -> pl.Expr:
    cell, kind = pl.col(chosen.column), sheet.columns[chosen.column].kind
    if not chosen.value.strip():
        raise Problem("Type a value to filter by.")
    if kind == "text":
        text, value = cell.str.to_lowercase(), chosen.value.strip().lower()
        tests = {"is": lambda: text == value, "contains": lambda: text.str.contains(value, literal=True)}
    else:
        value = read_value(chosen.value, kind)
        if value is None or isinstance(value, Refused):
            raise Problem("Type a number to filter by." if kind == "number" else "Type a date such as 2026-12-31 to filter by.")
        tests = {"at_least": lambda: cell >= value, "at_most": lambda: cell <= value, "is": lambda: cell == value}
    if chosen.test not in tests:
        raise Problem("This filter does not work for this kind of column.")
    return tests[chosen.test]()


def place_of_row(sheet: Worksheet, view: View | None, row_id: int) -> int | None:
    """Where a row is shown, counted from 0."""
    if not 1 <= row_id <= sheet.rows:
        return None
    if view is None:
        return row_id - 1
    found = np.flatnonzero(view.rows == row_id - 1)
    return int(found[0]) if found.size else None
