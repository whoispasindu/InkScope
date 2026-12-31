"""Shows what an import will give, before anything is added to a project."""
from dataclasses import asdict
from pathlib import Path
from typing import Any

import polars as pl

from .cells import Converted, convert, is_number
from .columns import ColumnPlan, column_letter
from .importing import Prepared, prepare
from .source_rows import FILE_ROW, SAMPLE_ROWS, make_piece
from .table_store import ROW_ID, json_columns

SHOWN_ROWS = 200
SHOWN_CELLS = 100_000
SHOWN_GROUPS = 3


def preview(path: Path, choices: dict[str, Any]) -> dict[str, Any]:
    """What the first 1,000 rows give with these choices."""
    ready = prepare(path, choices)
    body = ready.sample[ready.layout.first_row - 1 :]
    first = ready.source.top_row + ready.layout.first_row - 1
    piece = make_piece(body, list(range(first, first + len(body))), len(ready.plans), [], 1.0)
    result = convert(piece, ready.plans, ready.layout.missing, ready.source.decimal, 1)
    wrong = dict(result.rejected.group_by("column").len().iter_rows())
    groups = _groups(result, ready.plans)
    return {
        "settings": ready.settings(),
        "columns": [
            asdict(plan) | {
                "id": plan.id,
                "letter": column_letter(plan.index),
                "missing": result.missing.get(plan.id, 0),
                "rejected": wrong.get(plan.id, 0),
                "other_decimal": _has_other_decimal(plan, ready, body),
            }
            for plan in ready.plans
        ],
        "shown": _shown(result),
        "groups": groups[:SHOWN_GROUPS],
        "group_count": len(groups),
        "problem_count": result.rejected.height,
        "rows": result.table.height,
        "empty_rows": result.empty_rows,
        "whole_file": len(ready.sample) < SAMPLE_ROWS,
    }


def _shown(result: Converted) -> dict[str, Any]:
    """The first rows of the table, and the cells in them that could not be used."""
    rows = min(SHOWN_ROWS, max(20, SHOWN_CELLS // result.table.width))
    wrong = result.rejected.filter(pl.col(ROW_ID) <= rows).select(ROW_ID, "column", "text", "reason")
    return {FILE_ROW: result.file_rows.head(rows).to_list(), "cells": json_columns(result.table.head(rows).drop(ROW_ID)), "wrong": wrong.to_dicts()}


def _groups(result: Converted, plans: list[ColumnPlan]) -> list[dict[str, Any]]:
    """Cells with the same text are usually one problem, such as “n/a” in 40 rows."""
    names = {plan.id: plan.name for plan in plans}
    grouped = (
        result.rejected.group_by("text", "reason", maintain_order=True)
        .agg(pl.len().alias("count"), pl.col("column").unique(maintain_order=True), pl.col(FILE_ROW).first())
        .sort("count", descending=True, maintain_order=True)
    )
    return [group | {"first_name": names.get(group["column"][0], "")} for group in grouped.iter_rows(named=True)]


def _has_other_decimal(plan: ColumnPlan, ready: Prepared, body: list[list[str]]) -> bool:
    """True for a column that is only text because its numbers use the other decimal mark."""
    if plan.kind != "text" or not plan.use:
        return False
    other = "comma" if ready.source.decimal == "point" else "point"
    filled = [cell for row in body if plan.index < len(row) and (cell := row[plan.index].strip()) and cell not in ready.layout.missing]
    return bool(filled) and sum(is_number(cell, other) and not is_number(cell, ready.source.decimal) for cell in filled) > len(filled) / 2
