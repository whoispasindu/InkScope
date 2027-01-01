"""What changed in a sheet since a version of the paper was approved: cells, formulas and excluded values."""
from collections.abc import Collection
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import polars as pl

from .analysis_records import WITHOUT_X, AnalysisSettings
from .edits import VALUE
from .graph_records import GraphSettings
from .quick_look import x_of
from .shown_cells import cell_texts
from .table_store import ROW_ID
from .wording import many
from .worksheet import Worksheet

MOST_SHOWN = 6


@dataclass
class SheetChanges:
    columns: set[str] = field(default_factory=set)
    cells: list[dict[str, Any]] = field(default_factory=list)  # The first ones. `row` is a row ID.
    more: int = 0
    notes: list[str] = field(default_factory=list)


def used_columns(sheet: Worksheet, settings: AnalysisSettings | GraphSettings) -> set[str]:
    """Everything that can change these results, also the X column that InkScope chose, and what formulas use"""
    there = {name for name in settings.columns() if name in sheet.columns}
    without_x = isinstance(settings, AnalysisSettings) and settings.kind in WITHOUT_X and settings.range != "x"
    chosen = set() if settings.x or without_x else {x_of(sheet, name) for name in there} - {None}
    return sheet.needed(there | chosen)


def sheet_changes(old: Worksheet, new: Worksheet, columns: Collection[str]) -> SheetChanges:
    found = SheetChanges()
    for column in new.record.columns:
        name = column.id
        if name not in columns:
            continue
        before = old.columns.get(name)
        if before is None:
            found.columns.add(name)
            found.notes.append(f"The column “{column.name}” is new.")
        elif before.formula != column.formula:
            found.columns.add(name)
            found.notes.append(f"“{column.name}” is calculated in another way now.")
        elif not column.formula:
            _add_cells(found, old, new, name)
    _add_exclusions(found, old, new, columns)
    return found


def _add_cells(found: SheetChanges, old: Worksheet, new: Worksheet, name: str) -> None:
    rows = _different_rows(old.edits.columns.get(name), new.edits.columns.get(name))
    if not rows.size:
        return
    before, after = (cell_texts(sheet, rows, [name])[name].to_list() for sheet in (old, new))
    changed = [(row, a or "", b or "") for row, a, b in zip(rows.tolist(), before, after, strict=True) if (a or "") != (b or "")]
    if not changed:
        return
    found.columns.add(name)
    room = MOST_SHOWN - len(found.cells)
    found.cells += [{"place": f"row {row + 1:,}, {new.columns[name].name}", "old": a or "empty", "new": b or "empty", "row": row + 1, "column": name} for row, a, b in changed[:room]]
    found.more += max(0, len(changed) - max(0, room))


def _different_rows(old: pl.DataFrame | None, new: pl.DataFrame | None) -> np.ndarray:
    """The positions of the rows where the edits are not the same"""
    if old is new or (old is not None and new is not None and old.equals(new)):
        return np.array([], dtype=np.int64)
    if old is None or new is None:
        ids = (new if old is None else old)[ROW_ID]
    else:
        both = old.join(new, on=ROW_ID, how="full", suffix=" new", coalesce=True)
        in_one = pl.col(ROW_ID).is_in(old[ROW_ID].implode()) != pl.col(ROW_ID).is_in(new[ROW_ID].implode())
        ids = both.filter(in_one | pl.col(VALUE).ne_missing(pl.col(f"{VALUE} new")))[ROW_ID].sort()
    return ids.to_numpy().astype(np.int64) - 1


def _add_exclusions(found: SheetChanges, old: Worksheet, new: Worksheet, columns: Collection[str]) -> None:
    before, after = ({(one.column, one.row): one for one in sheet.record.exclusions if one.column in columns} for sheet in (old, new))
    gone, added = sorted(set(before) - set(after)), sorted(set(after) - set(before))
    found.columns |= {column for column, _ in (*gone, *added)}
    for keys, what in ((added, "excluded now"), (gone, "used again")):
        if len(keys) > 3:
            found.notes.append(f"{many(len(keys), 'value')} are {what}.")
            continue
        for column, row in keys:
            reason = f": {after[column, row].reason}" if what == "excluded now" else ""
            found.notes.append(f"Row {row:,}, {new.columns[column].name} is {what}{reason}{'' if reason.endswith('.') else '.'}")
