"""Values that the user does not want to use, each with a reason. The value itself stays in the table.

`Worksheet.used()` gives the same table without these values. Every mean, graph and analysis reads that one, so all
numbers of a project agree.
"""
from collections.abc import Iterable, Sequence
from dataclasses import replace
from typing import Any

import numpy as np
import polars as pl

from .problems import Problem
from .records import LONGEST_REASON, MOST_EXCLUDED, Exclusion
from .table_store import ROW_ID
from .worksheet import Build, Worksheet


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


def excluded_rows(sheet: Worksheet, columns: Iterable[str]) -> dict[int, list[Exclusion]]:
    """For each row ID why these columns are not used there, also through a column they are calculated from."""
    needed = sheet.needed(columns)
    found: dict[int, list[Exclusion]] = {}
    for one in sheet.record.exclusions:
        if one.column in needed:
            found.setdefault(one.row, []).append(one)
    return found


def read_excluded(sheet: Worksheet, columns: Sequence[str], build: Build) -> list[dict[str, Any]]:
    """The points that miss a value because of an exclusion, each with the reason and the columns to put back. `build` gives `row_id`, `x` and `y`."""
    sheet = sheet.whole()
    why = excluded_rows(sheet, columns)
    if not why:
        return []
    rows = np.array(sorted(why), dtype=np.int64) - 1
    return [
        {"row": row, "x": x, "y": y, "reason": why[row][0].reason, "columns": [one.column for one in why[row]]}
        for frame in sheet.run(build, columns, rows)
        for row, x, y in frame.select(ROW_ID, "x", "y").iter_rows() if x is not None and y is not None and np.isfinite(x) and np.isfinite(y)
    ]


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
