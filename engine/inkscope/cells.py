"""Turns text cells into numbers, dates or text. A cell that does not fit is listed, never changed silently."""
import re
from dataclasses import dataclass
from typing import TYPE_CHECKING

import polars as pl

from .problems import Problem
from .source_rows import FILE_ROW, Piece

if TYPE_CHECKING:
    from .columns import ColumnPlan

ROW_ID = "row_id"
KINDS = {"number": pl.Float64, "text": pl.String, "date": pl.Datetime("us")}
DEFAULT_MISSING = ("NA", "NaN")
REJECTED = {ROW_ID: pl.Int64, "column": pl.String, FILE_ROW: pl.Int64, "text": pl.String, "reason": pl.String}

NOT_A_NUMBER = "Not a number"
NOT_A_DATE = "Not a date"
TOO_LARGE = "The number is too large"

NUMBER = re.compile(r"[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?")
CHANGES = r"^[+-]?(0\d|\d{16,}$)"  # 007 would become 7, and a number keeps about 15 digits.
ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?)?")
DATE_ORDERS = {"ymd": "%Y-%m-%d", "dmy": "%d-%m-%Y", "mdy": "%m-%d-%Y"}
TIMES = ("", " %H:%M", " %H:%M:%S", " %H:%M:%S%.f")


@dataclass(frozen=True)
class Converted:
    table: pl.DataFrame  # ROW_ID and the used columns
    rejected: pl.DataFrame  # REJECTED
    empty_rows: int
    missing: dict[str, int]
    changed: dict[str, int]  # Numbers that lost leading zeros or digits
    left_out: dict[str, int]  # Filled cells in columns that looked empty


def _tidy_number(text: str) -> str:
    """Printed papers use a real minus sign, and some programs put thin spaces between digits."""
    return re.sub(r"(?<=\d)[\u00a0\u202f\u2009](?=\d)", "", text.replace("\u2212", "-"))


def is_number(text: str, decimal: str) -> bool:
    text = _tidy_number(text)
    if decimal == "comma":
        if "." in text:
            return False
        text = text.replace(",", ".")
    return NUMBER.fullmatch(text) is not None


def keeps_digits(text: str) -> bool:
    return re.match(CHANGES, _tidy_number(text)) is None


def is_date(text: str) -> bool:
    return ISO_DATE.fullmatch(text) is not None


def convert(piece: Piece, plans: list["ColumnPlan"], missing: tuple[str, ...], decimal: str, first_id: int) -> Converted:
    """Gives every row that is not empty a permanent ID, starting at `first_id`."""
    ids = [plan.id for plan in plans]
    trimmed = piece.cells.with_columns(pl.col(ids).str.strip_chars().replace("", None))
    marked = pl.Series(piece.problems[FILE_ROW]).unique()
    filled = trimmed.filter(pl.any_horizontal(pl.col(ids).is_not_null()) | pl.col(FILE_ROW).is_in(marked.implode()))
    rows = filled.with_columns(pl.int_range(first_id, first_id + filled.height, dtype=pl.Int64).alias(ROW_ID))
    known = rows.with_columns(pl.when(pl.col(ids).is_in(list(missing)).not_()).then(pl.col(ids)).name.keep())

    used = [plan for plan in plans if plan.use]
    table = known.select(ROW_ID, *(_typed(plan, decimal) for plan in used))
    rejected = [_problems(piece, rows)]
    for plan in used:
        if plan.kind == "text":
            continue
        failed = known[plan.id].is_not_null() & table[plan.id].is_null()
        if failed.any():
            table, still_wrong = _second_try(table, known, plan, failed, decimal)
            rejected.append(still_wrong)
    return Converted(
        table, pl.concat(rejected).sort(ROW_ID, maintain_order=True), piece.cells.height - rows.height,
        {plan.id: known[plan.id].null_count() for plan in used},
        _count(known, [p for p in used if p.kind == "number"], lambda c: c.str.contains(CHANGES)),
        _count(known, [p for p in plans if p.looks_empty and not p.use], lambda c: c.is_not_null()),
    )


def _typed(plan: "ColumnPlan", decimal: str) -> pl.Expr:
    cell = pl.col(plan.id)
    if plan.kind == "number":
        return _number(cell, decimal).alias(plan.id)
    if plan.kind == "date":
        return _date(cell, plan.date_order).alias(plan.id)
    return cell


def _number(cell: pl.Expr, decimal: str) -> pl.Expr:
    if decimal == "comma":  # 1.234 could mean 1234 here, so a point is refused.
        cell = pl.when(cell.str.contains(".", literal=True).not_()).then(cell.str.replace(",", ".", literal=True))
    number = cell.cast(pl.Float64, strict=False)
    return pl.when(number.is_finite()).then(number)


def _date(cell: pl.Expr, order: str) -> pl.Expr:
    if order not in DATE_ORDERS:
        raise Problem("Choose the order of day, month and year.")
    day = cell.str.extract(r"^([\d./-]+)").str.replace_all(r"[./]", "-")
    whole = day + cell.str.extract(r"^[\d./-]+(.*)$").str.replace("T", " ", literal=True)
    found = pl.coalesce(whole.str.to_datetime(DATE_ORDERS[order] + time, time_unit="us", strict=False, exact=True) for time in TIMES)
    return pl.when(day.str.contains(r"\d{4}")).then(found)


def _second_try(table: pl.DataFrame, known: pl.DataFrame, plan: "ColumnPlan", failed: pl.Series, decimal: str) -> tuple[pl.DataFrame, pl.DataFrame]:
    """Few cells come here, so this can be slower: unusual minus signs and spaces are tidied first."""
    wrong = known.filter(failed).select(ROW_ID, FILE_ROW, pl.col(plan.id).alias("text"))
    if plan.kind == "number":
        tidy = pl.Series("tidy", [_tidy_number(text) for text in wrong["text"]], dtype=pl.String)
        value = wrong.with_columns(tidy).select(_number(pl.col("tidy"), decimal))["tidy"]
        wrong = wrong.with_columns(value.alias("value"))
        saved = wrong.filter(pl.col("value").is_not_null()).select(ROW_ID, pl.col("value").alias(plan.id))
        if saved.height:
            table = table.update(saved, on=ROW_ID)
        wrong = wrong.filter(pl.col("value").is_null())
        reasons = [TOO_LARGE if is_number(text, decimal) else NOT_A_NUMBER for text in wrong["text"]]
    else:
        reasons = [NOT_A_DATE] * wrong.height
    return table, wrong.with_columns(pl.lit(plan.id).alias("column"), pl.Series("reason", reasons, dtype=pl.String)).select(*REJECTED)


def _problems(piece: Piece, rows: pl.DataFrame) -> pl.DataFrame:
    """Cells that the file reader could not use, now with their row ID."""
    return piece.problems.join(rows.select(FILE_ROW, ROW_ID), on=FILE_ROW, how="inner", maintain_order="left").select(*REJECTED).cast(REJECTED)


def _count(known: pl.DataFrame, plans: list["ColumnPlan"], test) -> dict[str, int]:
    if not plans:
        return {}
    counts = known.select(test(pl.col([plan.id for plan in plans])).sum()).row(0, named=True)
    return {name: count for name, count in counts.items() if count}
