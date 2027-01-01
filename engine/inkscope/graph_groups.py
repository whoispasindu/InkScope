"""The groups of a graph: the different values of a column, their names, and the keys of their curves."""
import hashlib
from datetime import datetime
from typing import Any

import polars as pl

from .graph_records import GROUP_KINDS, GraphSettings
from .problems import Problem
from .source_rows import Cancelled
from .worksheet import Worksheet

MOST_GROUPS = 20


def group_names(sheet: Worksheet, column: str, cancelled: Cancelled) -> list[str]:
    """Distinct non-null values of `column` formatted as text, sorted; Problem if more than 20."""
    return [name for _, name in group_values(sheet, column, cancelled)]


def curve_keys(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled) -> list[str]:
    """Curve keys: Y column IDs, or `=` + group name for graphs of groups and single-Y grouped XY graphs. Second groups have the colors."""
    if settings.kind in GROUP_KINDS and settings.group:
        names = settings.second or settings.group
        return group_keys(group_values(sheet, names, cancelled)) if names in sheet.columns else []
    if settings.kind == "column":
        if not settings.group or settings.group not in sheet.columns:
            return []
        return group_keys(group_values(sheet, settings.group, cancelled))
    if settings.kind == "histogram":
        return list(settings.ys[:1])
    if settings.group and len(settings.ys) == 1:
        if settings.group not in sheet.columns:
            return []
        return group_keys(group_values(sheet, settings.group, cancelled))
    return list(settings.ys)


def _format_group(value: Any, kind: str) -> str:
    if kind == "text":
        return str(value)
    if kind == "number":
        return "0" if value == 0 else f"{float(value):.10g}"
    if isinstance(value, datetime):
        if value.hour == 0 and value.minute == 0 and value.second == 0 and value.microsecond == 0:
            return value.date().isoformat()
        return value.isoformat()
    return str(value)


def group_values(sheet: Worksheet, column: str, cancelled: Cancelled) -> list[tuple[Any, str]]:
    if column not in sheet.columns:
        raise Problem("This graph uses a column that is not in the table any more.")
    col = sheet.columns[column]

    def build(part: pl.LazyFrame) -> pl.LazyFrame:
        present = pl.col(column).is_finite().fill_null(False) if col.kind == "number" else pl.col(column).is_not_null()
        return part.filter(present).select(pl.col(column).unique().head(MOST_GROUPS + 1))

    found: set[Any] = set()
    for frame in sheet.run(build, [column], cancelled=cancelled):
        found.update(frame[column].to_list())
        if len(found) > MOST_GROUPS:
            raise Problem(f"“{col.name}” has too many different values to use as groups.")
    ordered = sorted(found, key=lambda v: (v.lower(), v)) if col.kind == "text" else sorted(found)
    return [(value, _format_group(value, col.kind)) for value in ordered]


def group_keys(groups: list[tuple[Any, str]]) -> list[str]:
    """Builds valid curve keys (`=` + name, shortened with a hash if longer than 300 chars)."""
    keys: list[str] = []
    used: set[str] = set()
    for _, name in groups:
        key, turn = "=" + name, 0
        while len(key) > 301 or key in used:
            digest = hashlib.sha256((name + str(turn or "")).encode("utf-8")).hexdigest()[:8]
            key, turn = f"={name[:291]}_{digest}", turn + 1
        used.add(key)
        keys.append(key)
    return keys
