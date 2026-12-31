"""One table as the user sees it: the imported data, the edits on top of it, and the calculated columns.

Everything works on one stored part after the other, so a table of any size needs little memory. Calculated columns
are worked out each time they are read. So they can never be out of date.
"""
from collections.abc import Callable, Iterable, Iterator, Sequence
from dataclasses import dataclass
from itertools import count
from pathlib import Path

import numpy as np
import polars as pl

from .edits import VALUE, TableEdits, rows_between
from .formulas import Formula, read_formula
from .problems import Cancelled as StoppedByUser
from .records import ColumnRecord, TableRecord
from .source_rows import Cancelled
from .table_store import POLARS_TYPES, ROW_ID, collect_all, scan_part

PARTS_AT_ONCE = 8
Rows = range | np.ndarray  # Positions from 0: all in one piece, or any rows in any order
Build = Callable[[pl.LazyFrame], pl.LazyFrame]


def never() -> bool:
    return False


@dataclass(frozen=True)
class _Part:
    index: int  # 0 for the rows that were added after the import
    start: int
    rows: int


_versions = count(1)


class Worksheet:
    def __init__(self, folder: Path, record: TableRecord, edits: TableEdits) -> None:
        self.record, self.edits = record, edits
        self.version = next(_versions)  # Tells a screen whether it already has these values
        self._folder = folder
        self.columns = {column.id: column for column in record.columns}
        self._formulas: dict[str, Formula] = {}
        self._left_out: dict[str, pl.DataFrame] = {}  # Only in the table that `used` gives
        self._used: Worksheet | None = None
        self._whole: Worksheet | None = None  # The same table with them
        for i, column in enumerate(record.columns):
            if column.formula:
                self._formulas[column.id] = read_formula(column.formula, record.columns[:i], stored=True)

    @property
    def rows(self) -> int:
        return self.record.rows

    @property
    def edited(self) -> int:
        """How many imported cells have another value now."""
        last = self.record.imported_rows
        return sum(int(frame[ROW_ID].search_sorted(last, side="right")) for name, frame in self.edits.columns.items() if self.columns[name].stored)

    def changed(self, record: TableRecord | None = None, edits: TableEdits | None = None) -> "Worksheet":
        """The same table with another record or other edits. This one stays as it is."""
        return Worksheet(self._folder, record or self.record, self.edits if edits is None else edits)

    def used(self) -> "Worksheet":
        """The same table without its excluded values. A value that is calculated from an excluded one is missing too."""
        if self._left_out or not self.record.exclusions:
            return self
        if self._used is None:
            used = self.changed()
            used.version, used._whole = self.version, self
            rows: dict[str, list[int]] = {}
            for one in self.record.exclusions:
                rows.setdefault(one.column, []).append(one.row)
            used._left_out = {
                name: pl.DataFrame({ROW_ID: sorted(ids)}, schema={ROW_ID: pl.Int64}).with_columns(pl.lit(None, dtype=POLARS_TYPES[self.columns[name].kind]).alias(VALUE))
                for name, ids in rows.items()
            }
            self._used = used
        return self._used

    def whole(self) -> "Worksheet":
        """The same table with its excluded values"""
        return self._whole or self

    def formula(self, column: str) -> Formula | None:
        return self._formulas.get(column)

    def read(self, rows: Rows, columns: Sequence[str], imported: bool = False) -> pl.DataFrame:
        """These rows in this order. With `imported`, the values as they were before any edit."""
        frames = list(self.run(lambda frame: frame, columns, rows, imported=imported))
        found = pl.concat(frames) if frames else pl.DataFrame(schema=self._schema(columns))
        if isinstance(rows, range):
            return found
        return pl.DataFrame({ROW_ID: rows.astype(np.int64) + 1}).join(found, on=ROW_ID, how="left", maintain_order="left")

    def run(self, build: Build, columns: Sequence[str], rows: Rows | None = None, cancelled: Cancelled = never, imported: bool = False) -> Iterator[pl.DataFrame]:
        """Runs a calculation on each part, in the order of the table. `build` gets `row_id` and the columns."""
        rows = range(self.rows) if rows is None else rows
        waiting = []
        for part, inside in self._split(rows):
            waiting.append(build(self._frame(part, inside, columns, imported)))
            if len(waiting) == PARTS_AT_ONCE:
                yield from self._collect(waiting, cancelled)
                waiting = []
        yield from self._collect(waiting, cancelled)

    @staticmethod
    def _collect(waiting: list[pl.LazyFrame], cancelled: Cancelled) -> list[pl.DataFrame]:
        if cancelled():
            raise StoppedByUser
        return collect_all(waiting)

    def _schema(self, columns: Sequence[str]) -> dict[str, pl.DataType]:
        return {ROW_ID: pl.Int64} | {name: POLARS_TYPES[self.columns[name].kind] for name in columns}

    def _parts(self) -> Iterator[_Part]:
        start = 0
        for i, rows in enumerate(self.record.part_rows, start=1):
            yield _Part(i, start, rows)
            start += rows
        if self.rows > start:
            yield _Part(0, start, self.rows - start)

    def _split(self, rows: Rows) -> Iterator[tuple[_Part, Rows]]:
        """The parts that hold these rows, each with its rows in rising order."""
        if isinstance(rows, range):
            for part in self._parts():
                first, last = max(rows.start, part.start), min(rows.stop, part.start + part.rows)
                if first < last:
                    yield part, range(first, last)
            return
        ordered = np.sort(rows)
        for part in self._parts():
            first, last = np.searchsorted(ordered, [part.start, part.start + part.rows])
            if first < last:
                yield part, ordered[first:last]

    def needed(self, columns: Iterable[str]) -> set[str]:
        """The columns and everything their formulas use."""
        needed, waiting = set(), list(columns)
        while waiting:
            name = waiting.pop()
            if name not in needed:
                needed.add(name)
                waiting += self._formulas[name].uses if name in self._formulas else ()
        return needed

    def _frame(self, part: _Part, rows: Rows, columns: Sequence[str], imported: bool) -> pl.LazyFrame:
        used = self.needed(columns)
        needed = [column for column in self.record.columns if column.id in used]
        frame = self._stored(part, rows, [column for column in needed if column.stored])
        frame = frame.with_columns(pl.lit(None, dtype=POLARS_TYPES[column.kind]).alias(column.id) for column in needed if not column.stored)
        first_id, last_id = int(rows[0]) + 1, int(rows[-1]) + 1
        for column in needed:  # From left to right, so each formula finds what it uses.
            if column.formula:
                frame = frame.with_columns(self._formulas[column.id].expression.alias(column.id))
            elif not imported:
                frame = _replaced(frame, column.id, self.edits.columns.get(column.id), first_id, last_id)
            frame = _replaced(frame, column.id, self._left_out.get(column.id), first_id, last_id)
        return frame.select(ROW_ID, *columns)

    def _stored(self, part: _Part, rows: Rows, columns: list[ColumnRecord]) -> pl.LazyFrame:
        if part.index == 0:
            ids = np.asarray(rows, dtype=np.int64) + 1
            return pl.LazyFrame({ROW_ID: ids}, schema={ROW_ID: pl.Int64}).with_columns(
                pl.lit(None, dtype=POLARS_TYPES[column.kind]).alias(column.id) for column in columns
            )
        frame = scan_part(self._folder, part.index).select(ROW_ID, *(column.id for column in columns))
        if isinstance(rows, range):
            frame = frame.slice(rows.start - part.start, len(rows))
        elif len(rows) < part.rows:
            frame = frame.filter(pl.col(ROW_ID).is_in(pl.Series(rows.astype(np.int64) + 1).implode()))
        # InkScope never stores infinite numbers, but a project from a stranger could hold them.
        numbers = [column.id for column in columns if column.kind == "number"]
        return frame.with_columns(pl.when(pl.col(numbers).is_finite()).then(pl.col(numbers)).name.keep()) if numbers else frame


def _replaced(frame: pl.LazyFrame, column: str, new: pl.DataFrame | None, first_id: int, last_id: int) -> pl.LazyFrame:
    """Puts other values in some rows. `new` has `row_id` (sorted) and `value`."""
    new = None if new is None else rows_between(new, first_id, last_id)
    if new is None:
        return frame
    marked = new.lazy().select(ROW_ID, pl.col(VALUE).alias(" new"), pl.lit(True).alias(" here"))
    value = pl.when(pl.col(" here")).then(pl.col(" new")).otherwise(pl.col(column)).alias(column)
    return frame.join(marked, on=ROW_ID, how="left", maintain_order="left").with_columns(value).drop(" new", " here")
