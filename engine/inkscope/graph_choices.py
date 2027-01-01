"""Suggests a first graph for a table and converts settings between all kinds of graph."""
from dataclasses import asdict, replace
from typing import Any

import polars as pl

from .error_bars import error_column, named_error
from .graph_groups import curve_keys, group_names
from .graph_records import GROUP_KINDS, MARK_KINDS, AxisSettings, GraphSettings, first_sizes, with_styles
from .problems import Problem
from .quick_look import x_of as nearest_x
from .source_rows import Cancelled
from .worksheet import Worksheet

KIND_ORDER = ("line", "scatter", "both", "column", "box", "violin", "values", "histogram", "stacked")
SAMPLE_ROWS = 200_000
MAX_TEXT_GROUPS = 12
MAX_NUMBER_GROUPS = 5
FEW_ROWS = 30
MANY_VALUES = 1000  # A box plot of more values shows only the ones outside its lines.


def usable_groups(sheet: Worksheet, cancelled: Cancelled) -> list[str]:
    """Columns with 2..12 distinct text values or 2..5 distinct number values (from the first 200,000 rows)."""
    candidates = [col for col in sheet.record.columns if col.kind in ("text", "number")]
    if not candidates or not sheet.rows:
        return []
    limit = MAX_TEXT_GROUPS + 1
    rows = range(min(sheet.rows, SAMPLE_ROWS))
    ids = [col.id for col in candidates]
    seen: dict[str, set[Any]] = {col.id: set() for col in candidates}

    def build(part: pl.LazyFrame) -> pl.LazyFrame:
        exprs = []
        for col in candidates:
            expr = pl.col(col.id)
            if col.kind == "number":
                clean = pl.when(expr.is_finite().fill_null(False)).then(expr).drop_nulls()
            else:
                clean = expr.drop_nulls()
            exprs.append(clean.unique().head(limit).implode().alias(col.id))
        return part.select(exprs)

    for frame in sheet.run(build, ids, rows, cancelled=cancelled):
        for col in candidates:
            bucket = seen[col.id]
            if len(bucket) >= limit:
                continue
            values = frame[col.id][0]
            if values is not None:
                bucket.update(values.to_list())

    most = {"text": MAX_TEXT_GROUPS, "number": MAX_NUMBER_GROUPS}
    groups = [col for col in candidates if 2 <= len(seen[col.id]) <= most[col.kind]]
    return [col.id for col in sorted(groups, key=lambda col: col.kind != "text")]  # Names come before numbers.


def suggest(sheet: Worksheet, cancelled: Cancelled) -> dict[str, Any]:
    """Suggests a good first graph for `sheet` and lists the columns that can be used as groups."""
    value_numbers = [col.id for col in sheet.record.columns if col.kind == "number" and col.role != "Y error"]
    if not value_numbers:
        raise Problem("This table has no column with numbers.")
    groups = usable_groups(sheet, cancelled)
    settings = _with_known_errors(sheet, _suggest_settings(sheet, value_numbers, groups, cancelled))
    styled = _styled(sheet, settings, cancelled)
    return {"graph": asdict(styled), "groups": groups}


def all_kinds(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled) -> list[dict[str, Any]]:
    """Returns `settings` adapted to each kind of graph, or None with `why` when it cannot work."""
    value_numbers = [col.id for col in sheet.record.columns if col.kind == "number" and col.role != "Y error"]
    if not value_numbers:
        return [{"kind": kind, "graph": None, "why": "Needs a column with numbers", "suggested": False} for kind in KIND_ORDER]

    groups = usable_groups(sheet, cancelled)
    suggested_kind = _suggest_settings(sheet, value_numbers, groups, cancelled).kind

    results: list[dict[str, Any]] = []
    for target in KIND_ORDER:
        converted, why = _convert_kind(sheet, settings, target, value_numbers, groups, cancelled)
        if converted is None:
            results.append({"kind": target, "graph": None, "why": why, "suggested": False})
        else:
            styled = _styled(sheet, converted, cancelled)
            results.append({"kind": target, "graph": asdict(styled), "why": "", "suggested": target == suggested_kind})
    return results


def _styled(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled) -> GraphSettings:
    return with_styles(settings, curve_keys(sheet, settings, cancelled), sheet.rows)


def _with_known_errors(sheet: Worksheet, settings: GraphSettings) -> GraphSettings:
    """Shows errors when it is clear what they are: the SD of repeated rows, or a column such as “force SD”."""
    if settings.kind == "column":
        return replace(settings, errors=replace(settings.errors, show="sd"))
    names = {sheet.columns[column].name for y in settings.ys if (column := error_column(sheet, y))}
    kinds = {named_error(name) for name in names}
    return replace(settings, errors=replace(settings.errors, show=kinds.pop())) if len(kinds) == 1 else settings


def _family(kind: str) -> str:
    return "xy" if kind in ("line", "scatter", "both") else "groups" if kind in GROUP_KINDS else kind


def _as_groups(sheet: Worksheet, settings: GraphSettings, target: str, ys: list[str], value_numbers: list[str], group: str) -> GraphSettings:
    """A group column with one column of values. Without groups, every column is a group."""
    if settings.kind != target:
        points = "none" if target == "violin" else "all" if sheet.rows <= MANY_VALUES else "outside"
        settings = replace(settings, boxes=replace(settings.boxes, points=points))
    if settings.kind in GROUP_KINDS and ys:
        return replace(settings, kind=target, ys=tuple(ys))
    chosen = ys or value_numbers
    if group:
        return replace(settings, kind=target, ys=(next((y for y in chosen if y != group), chosen[0]),), group=group, second="")
    unit = sheet.columns[chosen[0]].unit
    same = [y for y in value_numbers if sheet.columns[y].unit == unit and sheet.columns[y].role == sheet.columns[chosen[0]].role]
    return replace(settings, kind=target, ys=tuple(ys if len(ys) > 1 else same), group="", second="")


def _with_sizes(settings: GraphSettings, kind: str, rows: int) -> GraphSettings:
    """Symbols beside a box are smaller than in a scatter graph. A size that the user chose stays."""
    before, (size, width) = first_sizes(settings.kind, rows), first_sizes(kind, rows)
    styles = {key: replace(style, size=size, width=width) if (style.size, style.width) == before else style for key, style in settings.styles.items()}
    return replace(settings, styles=styles)


def _is_x_ordered(sheet: Worksheet, col_id: str, cancelled: Cancelled) -> bool:
    if not sheet.rows:
        return True
    col = sheet.columns[col_id]
    rows = range(min(sheet.rows, SAMPLE_ROWS))

    def build(part: pl.LazyFrame) -> pl.LazyFrame:
        if col.kind == "date":
            xv = pl.col(col_id).drop_nulls().to_physical().cast(pl.Float64)
        else:
            xv = pl.when(pl.col(col_id).is_finite().fill_null(False)).then(pl.col(col_id)).drop_nulls()
        return part.select(
            xv.first().cast(pl.Float64).alias("first"),
            xv.last().cast(pl.Float64).alias("last"),
            (xv.diff() < 0.0).sum().cast(pl.Int64).alias("back"),
        )

    prev_last: float | None = None
    for frame in sheet.run(build, [col_id], rows, cancelled=cancelled):
        if int(frame["back"][0]) > 0:
            return False
        first = frame["first"][0]
        last = frame["last"][0]
        if first is not None and prev_last is not None and first < prev_last:
            return False
        if last is not None:
            prev_last = float(last)
    return True


def _suggest_settings(
    sheet: Worksheet,
    value_numbers: list[str],
    groups: list[str],
    cancelled: Cancelled,
) -> GraphSettings:
    table = sheet.record.id
    text_groups = [g for g in groups if sheet.columns[g].kind == "text"]
    x_cols = [col.id for col in sheet.record.columns if col.role == "X" and col.kind != "text"]
    y_cols = [col.id for col in sheet.record.columns if col.kind == "number" and col.role == "Y"]

    if x_cols and y_cols:
        return _suggest_xy(sheet, x_cols, y_cols, text_groups, cancelled)

    # No usable X+Y pair: try a column graph if there is a group and a value column, else histogram.
    if text_groups:
        val = y_cols[0] if y_cols else value_numbers[0]
        return GraphSettings(kind="column", table=table, ys=(val,), group=text_groups[0])
    for grp in groups:
        others = [v for v in value_numbers if v != grp]
        if others:
            val = next((y for y in y_cols if y != grp), others[0])
            return GraphSettings(kind="column", table=table, ys=(val,), group=grp)
    if len(value_numbers) == 1:
        return GraphSettings(kind="histogram", table=table, ys=(value_numbers[0],))

    x_col = x_cols[0] if x_cols else value_numbers[0]
    rest = [v for v in value_numbers if v != x_col]
    return _suggest_xy(sheet, [x_col], rest, text_groups, cancelled)


def _suggest_xy(
    sheet: Worksheet,
    x_cols: list[str],
    y_cols: list[str],
    text_groups: list[str],
    cancelled: Cancelled,
) -> GraphSettings:
    table = sheet.record.id
    if _is_x_ordered(sheet, x_cols[0], cancelled):
        kind = "both" if sheet.rows <= FEW_ROWS else "line"
        if len(x_cols) > 1:
            valid_ys = [y for y in y_cols if nearest_x(sheet, y) is not None]
            if valid_ys:
                unit0 = sheet.columns[valid_ys[0]].unit
                ys = tuple(y for y in valid_ys if sheet.columns[y].unit == unit0)
                return GraphSettings(kind=kind, table=table, x="", ys=ys)
        unit0 = sheet.columns[y_cols[0]].unit
        ys = tuple(y for y in y_cols if sheet.columns[y].unit == unit0)
        return GraphSettings(kind=kind, table=table, x=x_cols[0], ys=ys)
    group = text_groups[0] if text_groups else ""
    return GraphSettings(kind="scatter", table=table, x=x_cols[0], ys=(y_cols[0],), group=group)


def _valid_group_count(sheet: Worksheet, column: str, cancelled: Cancelled) -> int | None:
    if not column or column not in sheet.columns:
        return None
    try:
        return len(group_names(sheet, column, cancelled))
    except Problem:
        return None


def _convert_kind(
    sheet: Worksheet,
    settings: GraphSettings,
    target: str,
    value_numbers: list[str],
    groups: list[str],
    cancelled: Cancelled,
) -> tuple[GraphSettings | None, str]:
    if _family(target) != _family(settings.kind):  # The old ranges and titles would not fit.
        settings = replace(settings, x_axis=AxisSettings(), y_axis=AxisSettings(), right_axis=AxisSettings())
        settings = _with_sizes(settings, target, sheet.rows)
    ys = [y for y in settings.ys if y in sheet.columns and sheet.columns[y].kind == "number"]
    one_value = replace(settings, kind=target, ys=tuple(ys[:1] or value_numbers[:1]), y_axis=replace(settings.y_axis, low=None, log=False))

    if target == "histogram":
        return replace(one_value, second=""), ""
    if target in MARK_KINDS:
        group = next((name for name in [settings.group, *groups] if _valid_group_count(sheet, name, cancelled)), "")
        if target in GROUP_KINDS:
            if group != settings.group and 2 * (_valid_group_count(sheet, group, cancelled) or 0) > sheet.rows:
                group = ""  # A name for each row, such as a patient, is no group.
            return _as_groups(sheet, settings, target, ys, value_numbers, group), ""
        if not group:
            return None, "Needs a column with group names"
        changed = replace(one_value, group=group, second="")
        return changed if settings.kind == "column" else _with_known_errors(sheet, changed), ""

    x_cols = [col.id for col in sheet.record.columns if col.role == "X" and col.kind != "text"]
    x_candidates = [col.id for col in sheet.record.columns if col.kind != "text"]
    y_cols = [col.id for col in sheet.record.columns if col.kind == "number" and col.role == "Y"]

    x: str | None
    if settings.x and settings.x in sheet.columns and sheet.columns[settings.x].kind != "text":
        x = settings.x
    elif settings.x == "" and ys and all(nearest_x(sheet, y) is not None for y in ys):
        x = ""
    elif x_cols:
        x = x_cols[0]
    elif len(x_candidates) >= 2:
        x = x_candidates[0]
    else:
        x = None

    if x is None:
        return None, "Needs two or more curves" if target == "stacked" else "Needs a column with numbers"

    if x != "":
        ys = [y for y in ys if y != x]
    if not ys:
        pool = [y for y in y_cols if y != x] + [y for y in value_numbers if y != x]
        chosen = next((y for y in pool if x != "" or nearest_x(sheet, y) is not None), None)
        if chosen is None:
            return None, "Needs two or more curves" if target == "stacked" else "Needs a column with numbers"
        ys = [chosen]

    grp = settings.group if settings.group and settings.group in sheet.columns else ""
    if grp and len(ys) == 1 and _valid_group_count(sheet, grp, cancelled) is None:
        grp = ""

    if target == "stacked" and len(ys) < 2:
        grp_count = _valid_group_count(sheet, grp, cancelled) if grp else None
        if grp_count is not None and grp_count >= 2:
            pass
        elif (picked := next((g for g in groups if (_valid_group_count(sheet, g, cancelled) or 0) >= 2), "")):
            grp = picked
        else:
            extra = [y for y in value_numbers if y != x and (x != "" or nearest_x(sheet, y) is not None)]
            combined = list(dict.fromkeys([*ys, *extra]))
            if len(combined) >= 2:
                ys = combined
            else:
                return None, "Needs two or more curves"

    return replace(settings, kind=target, x=x, ys=tuple(ys), group=grp, second=""), ""
