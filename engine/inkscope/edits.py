"""The cells that a person changed. The imported data stays as it is, so the value before an edit is never lost.

`TableEdits` never changes after it is made. Undo can therefore keep many of them, and they share what is equal.
"""
from dataclasses import dataclass, field
from pathlib import Path

import polars as pl

from .problems import Problem
from .safe_files import sync_file
from .table_store import POLARS_TYPES, ROW_ID, read_parquet

VALUE = "value"
_COLUMN = "column"
_FILE_TYPES = {_COLUMN: pl.String, ROW_ID: pl.Int64, **POLARS_TYPES}


@dataclass(frozen=True, eq=False)
class TableEdits:
    """For each column ID a frame with `row_id` (sorted) and `value`. An empty value means that the cell was cleared."""

    columns: dict[str, pl.DataFrame] = field(default_factory=dict)

    @property
    def count(self) -> int:
        return sum(frame.height for frame in self.columns.values())

    def with_values(self, column: str, new: pl.DataFrame, same_as_before: pl.Series) -> "TableEdits":
        """Adds values. A row that gets its imported value back is not an edit any more."""
        old = self.columns.get(column)
        kept = old.join(new, on=ROW_ID, how="anti") if old is not None else new.clear()
        changed = new.filter(~same_as_before)
        merged = pl.concat([kept, changed]).sort(ROW_ID)
        others = {name: frame for name, frame in self.columns.items() if name != column}
        return TableEdits(others | {column: merged} if merged.height else others)

    def without(self, column: str) -> "TableEdits":
        return TableEdits({name: frame for name, frame in self.columns.items() if name != column})

    def between(self, column: str, first_id: int, last_id: int) -> pl.DataFrame | None:
        """The edits of a column in these rows, or None."""
        frame = self.columns.get(column)
        return None if frame is None else rows_between(frame, first_id, last_id)


def rows_between(frame: pl.DataFrame, first_id: int, last_id: int) -> pl.DataFrame | None:
    """The rows of a frame that is sorted by `row_id`, or None if there are none."""
    ids = frame[ROW_ID]
    start, end = ids.search_sorted(first_id, side="left"), ids.search_sorted(last_id, side="right")
    return frame.slice(start, end - start) if end > start else None


def write_edits(path: Path, edits: TableEdits, kinds: dict[str, str]) -> None:
    parts = [
        frame.select(pl.lit(name).alias(_COLUMN), ROW_ID, *(
            (pl.col(VALUE) if kind == kinds[name] else pl.lit(None, dtype=of)).alias(kind) for kind, of in POLARS_TYPES.items()
        ))
        for name, frame in edits.columns.items()
    ]
    pl.concat(parts).write_parquet(path, compression="zstd")
    sync_file(path)


def read_edits(path: Path, kinds: dict[str, str], rows: int) -> TableEdits:
    """Reads and checks a file that may come from a stranger. `kinds` are the columns that can be edited."""
    frame = read_parquet(path, _FILE_TYPES)
    names = frame[_COLUMN].unique().to_list()
    ids = frame[ROW_ID]
    good = set(names) <= set(kinds) and frame["number"].is_finite().all() and not ids.has_nulls() and (not len(ids) or (ids.min() >= 1 and ids.max() <= rows))
    if not good or frame.select(_COLUMN, ROW_ID).is_duplicated().any():
        raise Problem("The changed cells of this project are damaged.")
    return TableEdits({
        name: frame.filter(pl.col(_COLUMN) == name).select(ROW_ID, pl.col(kinds[name]).alias(VALUE)).sort(ROW_ID) for name in names
    })
