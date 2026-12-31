"""Values that the user does not want to use, each with a reason. The value itself stays in the table.

`Worksheet.used()` gives the same table without these values. Every mean, graph and analysis reads that one, so all
numbers of a project agree.
"""
from collections.abc import Iterable
from dataclasses import replace
from typing import Any

import numpy as np
import polars as pl

from .problems import Problem
from .records import LONGEST_REASON, MOST_EXCLUDED, Exclusion
from .table_store import ROW_ID
from .worksheet import Worksheet


def exclude(sheet: Worksheet, cells: Iterable[dict[str, Any]], reason: str) -> Worksheet:
    """`cells` have a `row` ID and a `column`. Empty cells are left out. A new reason replaces an old one."""
    reason = " ".join(reason.split())
    if not reason:
        raise Problem("Write a reason first. It is saved with the value.")
    if len(reason) > LONGEST_REASON:
        raise Problem(f"A reason can have at most {LONGEST_REASON} letters.")
    filled = _filled(sheet, _cells(sheet, cells))
    if not filled:
        raise Problem("There is no value here to exclude.")
    kept = [one for one in sheet.record.exclusions if (one.column, one.row) not in filled]
    if len(kept) + len(filled) > MOST_EXCLUDED:
        raise Problem(f"A table can have at most {MOST_EXCLUDED:,} excluded values. Use a filter or a range for so many.")
    return _with(sheet, [*kept, *(Exclusion(column, row, reason) for column, row in filled)])


def put_back(sheet: Worksheet, cells: Iterable[dict[str, Any]]) -> Worksheet:
    chosen = _cells(sheet, cells)
    kept = [one for one in sheet.record.exclusions if (one.column, one.row) not in chosen]
    if len(kept) == len(sheet.record.exclusions):
        raise Problem("This value is not excluded.")
    return _with(sheet, kept)


def reasons(sheet: Worksheet, columns: Iterable[str]) -> dict[int, str]:
    """For each row ID the reason why these columns are not used there, also through a column they are calculated from."""
    needed = sheet.needed(columns)
    found: dict[int, str] = {}
    for one in sheet.record.exclusions:
        if one.column in needed:
            found.setdefault(one.row, one.reason)
    return found


def _with(sheet: Worksheet, exclusions: list[Exclusion]) -> Worksheet:
    return sheet.changed(record=replace(sheet.record, exclusions=tuple(sorted(exclusions, key=lambda one: (one.row, one.column)))))


def _cells(sheet: Worksheet, cells: Iterable[dict[str, Any]]) -> set[tuple[str, int]]:
    chosen = {(cell["column"], cell["row"]) for cell in cells}
    for column, row in chosen:
        if column not in sheet.columns or type(row) is not int or not 1 <= row <= sheet.rows:
            raise Problem("This cell is not in the table any more.")
        if sheet.columns[column].kind != "number":
            raise Problem("Only numbers can be excluded.")
    return chosen


def _filled(sheet: Worksheet, cells: set[tuple[str, int]]) -> set[tuple[str, int]]:
    filled = set()
    for column in {column for column, _ in cells}:
        rows = np.array(sorted(row for name, row in cells if name == column), dtype=np.int64) - 1
        there = sheet.read(rows, [column]).filter(pl.col(column).is_not_null())
        filled |= {(column, row) for row in there[ROW_ID].to_list()}
    return filled
