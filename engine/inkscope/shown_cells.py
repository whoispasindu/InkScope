"""What the screen shows and what goes to the clipboard."""
import csv
import io
from collections.abc import Sequence
from typing import Any

import polars as pl

from .problems import Problem
from .table_store import ROW_ID, json_columns
from .view import View
from .worksheet import Rows, Worksheet

MOST_COPIED = 5_000_000


def shown_rows(sheet: Worksheet, view: View | None, start: int, count: int) -> Rows:
    """The rows of the table that are shown from `start` on. A count that goes past the end is cut."""
    if view is not None:
        return view.rows[start : start + count]
    return range(min(start, sheet.rows), min(start + count, sheet.rows))


def read_block(sheet: Worksheet, rows: Rows, columns: Sequence[str]) -> dict[str, Any]:
    frame = sheet.read(rows, columns)
    return {ROW_ID: frame[ROW_ID].to_list(), "cells": json_columns(frame.drop(ROW_ID)), "edited": _edited(sheet, frame[ROW_ID], columns), "excluded": _excluded(sheet, frame[ROW_ID], columns)}


def _excluded(sheet: Worksheet, ids: pl.Series, columns: Sequence[str]) -> list[dict[str, Any]]:
    """The cells that no calculation uses, with the reasons."""
    if not sheet.record.exclusions:
        return []
    places = {row_id: place for place, row_id in enumerate(ids.to_list())}
    return [{"row": places[one.row], "column": one.column, "reason": one.reason} for one in sheet.record.exclusions if one.row in places and one.column in columns]


def _edited(sheet: Worksheet, ids: pl.Series, columns: Sequence[str]) -> list[dict[str, Any]]:
    """The changed cells of imported data with the value they had before."""
    if ids.is_empty():
        return []
    found, places = [], pl.DataFrame({ROW_ID: ids}).with_row_index("row").filter(pl.col(ROW_ID) <= sheet.record.imported_rows)
    for name in columns:
        edits = sheet.edits.between(name, ids.min(), ids.max()) if sheet.columns[name].stored else None
        if edits is None:
            continue
        hit = places.join(edits, on=ROW_ID, how="semi", maintain_order="left")
        if hit.height:
            before = sheet.read(hit[ROW_ID].to_numpy() - 1, [name], imported=True).select(name)
            found += [{"row": row, "column": name, "before": value} for row, value in zip(hit["row"], json_columns(before)[name], strict=True)]
    return found


def copy_text(sheet: Worksheet, rows: Rows, columns: Sequence[str]) -> dict[str, Any]:
    """The cells as Excel and other programs expect them: tabs between cells, with all digits of a number."""
    if len(rows) * len(columns) > MOST_COPIED:
        raise Problem(f"You can copy at most {MOST_COPIED:,} cells at once.")
    out = io.StringIO()
    csv.writer(out, delimiter="\t", lineterminator="\n").writerows(cell_texts(sheet, rows, columns).rows())
    return {"text": out.getvalue(), "rows": len(rows), "columns": len(columns)}


def cell_texts(sheet: Worksheet, rows: Rows, columns: Sequence[str]) -> pl.DataFrame:
    """All digits of a number, and dates without a time that is only zeros. A missing value is null."""
    frame = sheet.read(rows, columns).drop(ROW_ID)
    numbers = [name for name in columns if sheet.columns[name].kind == "number"]
    text = pl.DataFrame(json_columns(frame.with_columns(pl.col(numbers).cast(pl.String).str.strip_suffix(".0"))), schema=dict.fromkeys(columns, pl.String))
    dates = [name for name in columns if sheet.columns[name].kind == "date"]
    return text.with_columns(pl.col(dates).str.strip_suffix(".000000").str.strip_suffix("T00:00:00").str.replace("T", " ", literal=True))
