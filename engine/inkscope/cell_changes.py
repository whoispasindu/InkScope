"""Changes to cells: typing, pasting, clearing and filling. Each function returns the changed table and a note.

The note is a sentence for the user if something was left out, otherwise it is empty.
"""
from collections.abc import Sequence
from dataclasses import replace

import numpy as np
import polars as pl

from .columns import column_letter
from .edits import VALUE
from .entered_values import Refused, Value, comma_meaning, read_block, read_value
from .problems import Problem
from .records import MAX_ADDED_ROWS, ColumnRecord
from .table_store import POLARS_TYPES, ROW_ID
from .view import View
from .worksheet import Rows, Worksheet

MOST_CELLS = 1_000_000  # In one step

Changed = tuple[Worksheet, str]


def set_cell(sheet: Worksheet, view: View | None, row: int, column: str, text: str) -> Changed:
    rows = _target_rows(sheet, view, row, 1)
    about = _editable(sheet, column)
    value = read_value(text, about.kind)
    if isinstance(value, Refused):
        raise Problem(_sentence(text, value))
    return _with_values(sheet, {column: _values(rows, about, [value])}), ""


def paste(sheet: Worksheet, view: View | None, row: int, column: str, text: str) -> Changed:
    """Puts copied cells into the table. `row` and `column` are the top left cell."""
    block = read_block(text)
    width = max(map(len, block))
    _check_size(len(block) * width)
    names = list(sheet.columns)
    columns = [_editable(sheet, name) for name in names[names.index(column) :][:width]]
    if len(columns) < width:
        raise Problem(f"The copied cells need {width - len(columns)} more columns. Add them first, or start further to the left.")
    rows = _target_rows(sheet, view, row, len(block))
    ids = np.asarray(rows)
    comma = comma_meaning([cell for line in block for cell, about in zip(line, columns, strict=False) if about.kind == "number"])
    values, refused, filled = {}, [], 0
    for i, about in enumerate(columns):
        places, good = [], []
        for place, line in zip(ids, block, strict=True):
            if i >= len(line):
                continue
            filled += bool(line[i].strip())
            value = read_value(line[i], about.kind, comma)
            if isinstance(value, Refused):
                refused.append(_sentence(line[i], value))
            else:
                places.append(place)
                good.append(value)
        if places:
            values[about.id] = _values(np.array(places, dtype=np.int64), about, good)
    if refused and len(refused) == filled:
        raise Problem(f"Nothing was pasted. {refused[0]}")
    return _with_values(sheet, values), _left_out(refused)


def clear_cells(sheet: Worksheet, view: View | None, start: int, count: int, columns: Sequence[str]) -> Changed:
    typed = [sheet.columns[name] for name in columns if not sheet.columns[name].formula]
    if not typed:
        raise Problem("These cells are calculated, so they cannot be cleared.")
    _check_size(count * len(typed))
    rows = _target_rows(sheet, view, start, count)
    cleared = _with_values(sheet, {about.id: _values(rows, about, [None] * count) for about in typed})
    return cleared, "Calculated columns were not cleared." if len(typed) < len(columns) else ""


def fill(sheet: Worksheet, view: View | None, start: int, count: int, columns: Sequence[str], source: int, source_count: int) -> Changed:
    """Continues the cells from `source` on into the rows from `start` on. 1, 2, 3 goes on with 4. Other cells are repeated."""
    typed = [sheet.columns[name] for name in columns if not sheet.columns[name].formula]
    if not typed:
        raise Problem("These cells are calculated, so they cannot be filled.")
    if not count or not source_count:
        raise Problem("Select the cells to fill.")
    _check_size((count + source_count) * len(typed))
    given = sheet.read(_target_rows(sheet, view, source, source_count, grow=False), [about.id for about in typed])
    rows = _target_rows(sheet, view, start, count)
    steps = np.arange(start, start + count) - source
    values = {about.id: _frame(rows, _continued(given[about.id], steps)) for about in typed}
    return _with_values(sheet, values), "Calculated columns were not filled." if len(typed) < len(columns) else ""


def _continued(given: pl.Series, steps: np.ndarray) -> pl.Series:
    step = _constant_step(given)
    if step is None:
        return given.gather(steps % len(given))
    if given.dtype == pl.Float64:
        values = given[0] + step * steps
        largest = np.abs(values).max()
        digits = 14 - int(np.floor(np.log10(largest))) if largest else 0
        return pl.Series(np.round(values, digits) if digits < 300 else values)  # So 0.1, 0.2 goes on with 0.3 and not 0.30000000000000004.
    return pl.Series(given.to_physical()[0] + int(step) * steps.astype(np.int64)).cast(given.dtype)


def _constant_step(given: pl.Series) -> float | None:
    if given.dtype == pl.String or len(given) < 2 or given.has_nulls():
        return None
    numbers = given.to_physical().to_numpy()
    step = (numbers[-1] - numbers[0]) / (len(numbers) - 1)
    allowed = 1e-9 * abs(step) + 1e-15 * np.abs(numbers).max()
    return step if step and np.abs(np.diff(numbers) - step).max() <= allowed else None


def _editable(sheet: Worksheet, name: str) -> ColumnRecord:
    about = sheet.columns[name]
    if about.formula:
        raise Problem(f"Column {column_letter(list(sheet.columns).index(name))} is calculated. Change its formula instead.")
    return about


def _target_rows(sheet: Worksheet, view: View | None, start: int, count: int, grow: bool = True) -> Rows:
    """The rows to change. New rows can be added at the end, but only if the table is shown as it is."""
    shown, end = sheet.rows if view is None else len(view.rows), start + count
    if end > shown and not grow:
        raise Problem("These rows are not in the table.")
    if view is not None:
        if end > shown:  # A view has no place for new rows.
            raise Problem("Remove the sorting and the filter first. Then new rows can be added at the end.")
        return view.rows[start:end]
    if end - sheet.record.imported_rows > MAX_ADDED_ROWS:
        raise Problem(f"At most {MAX_ADDED_ROWS:,} rows can be added. Import large data as a file.")
    return range(start, end)


def _check_size(cells: int) -> None:
    if cells > MOST_CELLS:
        raise Problem(f"At most {MOST_CELLS:,} cells can be changed at once. Import larger data as a file.")


def _values(rows: Rows, about: ColumnRecord, values: list[Value]) -> pl.DataFrame:
    return _frame(rows, pl.Series(values, dtype=POLARS_TYPES[about.kind]))


def _frame(rows: Rows, values: pl.Series) -> pl.DataFrame:
    return pl.DataFrame({ROW_ID: np.asarray(rows, dtype=np.int64) + 1, VALUE: values})


def _with_values(sheet: Worksheet, values: dict[str, pl.DataFrame]) -> Worksheet:
    if not values:
        return sheet
    last = max(frame[ROW_ID].max() for frame in values.values())
    sheet = sheet.changed(record=replace(sheet.record, next_row_id=max(sheet.record.next_row_id, last + 1)))
    edits = sheet.edits
    for name, new in values.items():
        before = sheet.read(new[ROW_ID].to_numpy() - 1, [name], imported=True)[name]
        edits = edits.with_values(name, new, new[VALUE].eq_missing(before))
    return sheet.changed(edits=edits)


def _sentence(text: str, refused: Refused) -> str:
    text = text.strip()
    return f"“{text if len(text) <= 40 else text[:39] + '…'}” {refused.reason}."


def _left_out(refused: list[str]) -> str:
    if not refused:
        return ""
    return f"One cell was not changed: {refused[0]}" if len(refused) == 1 else f"{len(refused):,} cells were not changed. The first: {refused[0]}"
