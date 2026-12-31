"""Count, mean, standard deviation, smallest and largest value. The only place where these are calculated."""
from collections.abc import Sequence
from dataclasses import dataclass

import polars as pl

from .source_rows import Cancelled
from .table_store import POLARS_TYPES
from .worksheet import Rows, Worksheet

_PART_SCHEMA = {
    "count": pl.Int64,
    "mean": pl.Float64,
    "squares": pl.Float64,
    "min": pl.Float64,
    "max": pl.Float64,
}


@dataclass(frozen=True)
class Statistics:
    count: int
    mean: float | None = None
    sd: float | None = None  # Of a sample, so it divides by n - 1
    min: float | None = None
    max: float | None = None
    mixed_units: bool = False


def describe(sheet: Worksheet, columns: Sequence[str], rows: Rows | None, cancelled: Cancelled) -> Statistics:
    """All numbers in these cells together. Columns with different units get no mean, because it would mean nothing."""
    numbers = [name for name in columns if sheet.columns[name].kind == "number"]
    if not numbers:
        counted = sheet.run(lambda frame: frame.select(pl.sum_horizontal(pl.col(columns).count())), columns, rows, cancelled)
        return Statistics(int(sum(frame.item() for frame in counted)))
    mixed = len({sheet.columns[name].unit.strip() for name in numbers}) > 1
    part_rows = []
    for frame in sheet.run(lambda part: part.select(_struct_summary(name) for name in numbers), numbers, rows, cancelled):
        for name in numbers:
            entry = frame[name][0]
            if entry["count"]:
                part_rows.append(entry)
    if not part_rows:
        return Statistics(0, mixed_units=mixed)
    result = _combine(pl.DataFrame(part_rows, schema=_PART_SCHEMA), ())
    count = int(result["count"][0])
    if mixed:
        return Statistics(count, mixed_units=True)
    return Statistics(count, result["mean"][0], result["sd"][0], result["min"][0], result["max"][0])


def is_there(sheet: Worksheet, column: str) -> pl.Expr:
    """True for a cell with a value. An endless number counts as missing."""
    return pl.col(column).is_finite().fill_null(False) if sheet.columns[column].kind == "number" else pl.col(column).is_not_null()


def describe_by(sheet: Worksheet, value: str, by: Sequence[str], cancelled: Cancelled) -> pl.DataFrame:
    """Count, mean and sample SD of `value` for each combination of `by`, sorted by `by`."""
    by = list(by)
    needed = list(dict.fromkeys([*by, value]))

    def build(part: pl.LazyFrame) -> pl.LazyFrame:
        clean = part.filter(is_there(sheet, name) for name in needed).with_columns(pl.col(value).alias("_val"))
        return clean.group_by(by).agg(*_part_exprs("_val")) if by else clean.select(*_part_exprs("_val")).filter(pl.col("count") > 0)

    parts = [part for part in sheet.run(build, needed, cancelled=cancelled) if part.height]
    if not parts:
        schema = {name: POLARS_TYPES[sheet.columns[name].kind] for name in by} | {"count": pl.Int64, "mean": pl.Float64, "sd": pl.Float64}
        return pl.DataFrame(schema=schema)
    combined = _combine(pl.concat(parts), by).select(*by, "count", "mean", "sd")
    return combined.sort(by) if by else combined


def _part_exprs(column: str) -> tuple[pl.Expr, ...]:
    value = pl.col(column)
    count = value.count().cast(pl.Int64)
    return (
        count.alias("count"),
        value.mean().cast(pl.Float64).alias("mean"),
        (value.var(ddof=0).fill_null(0.0) * count).cast(pl.Float64).alias("squares"),
        value.min().cast(pl.Float64).alias("min"),
        value.max().cast(pl.Float64).alias("max"),
    )


def _struct_summary(name: str) -> pl.Expr:
    return pl.struct(*_part_exprs(name)).alias(name)


def _combine(parts: pl.DataFrame, by: Sequence[str]) -> pl.DataFrame:
    """Joins part summaries with one vectorised formula without losing digits on large values."""
    by = list(by)
    over = (lambda expr: expr.over(by)) if by else (lambda expr: expr)
    with_base = parts.with_columns(over(pl.col("mean").first()).alias("_base"))
    with_mean = with_base.with_columns(
        (
            pl.col("_base")
            + over(((pl.col("mean") - pl.col("_base")) * pl.col("count")).sum())
            / over(pl.col("count").sum())
        ).alias("_total_mean")
    )
    aggs = (
        pl.col("count").sum().cast(pl.Int64).alias("count"),
        pl.col("_total_mean").first().cast(pl.Float64).alias("mean"),
        (pl.col("squares") + pl.col("count") * (pl.col("mean") - pl.col("_total_mean")).pow(2)).sum().cast(pl.Float64).alias("_squares"),
        pl.col("min").min().cast(pl.Float64).alias("min"),
        pl.col("max").max().cast(pl.Float64).alias("max"),
    )
    grouped = with_mean.group_by(by).agg(aggs) if by else with_mean.select(aggs)
    denom = (pl.col("count") - 1).clip(lower_bound=1)
    sd = pl.when(pl.col("count") > 1).then((pl.col("_squares").clip(lower_bound=0.0) / denom).sqrt()).alias("sd")
    out = grouped.with_columns(sd).drop("_squares")
    return out.with_columns(
        pl.when(pl.col(name).is_finite()).then(pl.col(name)).alias(name)
        for name in ("mean", "sd", "min", "max")
    )
