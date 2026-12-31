"""The small curve beside the worksheet. A long column is reduced to the lowest and highest point of each stretch."""
from dataclasses import dataclass
from typing import Any

import polars as pl

from .source_rows import Cancelled
from .table_store import ROW_ID
from .worksheet import Worksheet

STRETCHES = 200
MOST_CURVES = 9
MOST_BACK_STEPS = 0.05


@dataclass(frozen=True)
class QuickLook:
    x_name: str
    x_unit: str
    x_kind: str
    ordered: bool
    curves: list[dict[str, Any]]
    x_range: tuple[float, float]
    y_range: tuple[float, float]


def quick_look(sheet: Worksheet, column: str, cancelled: Cancelled) -> QuickLook | None:
    """The column against the nearest X column on its left, with other Y columns that have the same unit and X."""
    me, x = sheet.columns[column], x_of(sheet, column)
    if me.role != "Y" or me.kind != "number" or x is None or not sheet.rows:
        return None
    others = [
        other.id for other in sheet.record.columns
        if other.id != column and other.role == "Y" and other.kind == "number" and other.unit == me.unit and x_of(sheet, other.id) == x
    ]
    names = [column, *others[: MOST_CURVES - 1]]
    size = max(1, -(-sheet.rows // STRETCHES))
    here = pl.col(x).to_physical().cast(pl.Float64)

    def build(frame: pl.LazyFrame) -> pl.LazyFrame:
        steps = pl.col(x).drop_nulls().diff()
        zero = pl.duration(microseconds=0) if sheet.columns[x].kind == "date" else 0
        back = (steps < zero).sum()
        points = [
            pl.struct(at.alias("at"), here.get(at).alias("x"), pl.col(name).get(at).alias("y")).alias(f"{name} {end}")
            for name in names
            for end, at in (("low", pl.col(name).arg_min()), ("high", pl.col(name).arg_max()))
        ]
        return frame.with_columns(back.alias(" back")).group_by((pl.col(ROW_ID) - 1) // size, maintain_order=True).agg(pl.col(" back").first(), pl.len().alias(" rows"), *points)

    parts = list(sheet.run(build, [x, *names], cancelled=cancelled))
    back = sum(part[" back"][0] for part in parts)
    curves = [curve for name in names if (curve := _curve(parts, name))]
    if not curves or curves[0]["column"] != column:
        return None
    xs, ys = ([value for curve in curves for value in curve[axis]] for axis in ("x", "y"))
    about = sheet.columns[x]
    return QuickLook(about.name, about.unit, about.kind, back <= MOST_BACK_STEPS * sheet.rows, curves, (min(xs), max(xs)), (min(ys), max(ys)))


def x_of(sheet: Worksheet, column: str) -> str | None:
    """The nearest X column (number or date) to the left of this column, or None."""
    ids = [other.id for other in sheet.record.columns]
    left = sheet.record.columns[: ids.index(column)]
    return next((other.id for other in reversed(left) if other.role == "X" and other.kind != "text"), None)


def _curve(parts: list[pl.DataFrame], name: str) -> dict[str, Any] | None:
    points = []
    for part in parts:
        for low, high in zip(part[f"{name} low"], part[f"{name} high"], strict=True):
            points += [point for point in _in_order(low, high) if point["x"] is not None and point["y"] is not None]
    return {"column": name, "x": [point["x"] for point in points], "y": [point["y"] for point in points]} if len(points) > 1 else None


def _in_order(low: dict[str, Any], high: dict[str, Any]) -> list[dict[str, Any]]:
    if low["at"] is None or low["at"] == high["at"]:
        return [low]
    return [low, high] if low["at"] < high["at"] else [high, low]
