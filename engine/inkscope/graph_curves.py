"""The curves of line, scatter and stacked graphs: which columns they use, their points, errors and ranges."""
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import polars as pl

from .columns import column_letter
from .drawn_graph import drawn_curve
from .error_bars import error_column, error_of_mean
from .exclusions import read_excluded
from .graph_axes import AxisRange, clean_float
from .graph_groups import group_keys, group_values
from .graph_records import GraphSettings, Style, symbol_size, with_styles
from .graph_titles import short_names, spaced
from .problems import Problem
from .quick_look import x_of as nearest_x
from .source_rows import Cancelled
from .statistics import describe_by, is_there
from .table_store import POLARS_TYPES, ROW_ID
from .thinning import LONG_LINE, MANY_SYMBOLS, STRETCHES, Points, join, keep_peaks, near_the_axes, one_per_place
from .worksheet import Worksheet


def x_of(sheet: Worksheet, settings: GraphSettings, y: str) -> str:
    """The X column for `y`: settings.x, or the nearest X column to the left of `y`."""
    if y not in sheet.columns:
        raise Problem("This graph uses a column that is not in the table any more.")
    if settings.x:
        col = sheet.columns.get(settings.x)
        if col is None:
            raise Problem("This graph uses a column that is not in the table any more.")
        if col.kind == "text":
            raise Problem("Choose a column with numbers or dates for the X axis.")
        return settings.x
    found = nearest_x(sheet, y)
    if found is None:
        raise Problem(f"There is no X column to the left of “{sheet.columns[y].name}”. Choose an X column first.")
    return found


@dataclass(frozen=True)
class CurveSpec:
    """A curve before its points are read"""

    key: str
    name: str
    column: str
    x_column: str
    err_column: str | None
    group_raw: Any
    right: bool
    style: Style
    active: bool  # Drawn, or the edge of a shaded area


@dataclass
class CurveStats:
    count: int = 0  # Rows with both values
    visible: int = 0  # Without those that a logarithmic axis cannot show
    x: AxisRange = field(default_factory=AxisRange)
    y: AxisRange = field(default_factory=AxisRange)
    ordered: bool = True
    last_x: float | None = None
    lifted: float = 0.0


@dataclass
class XyPlan:
    specs: list[CurveSpec]
    stats: list[CurveStats]
    grouped: bool
    errors_from: str
    show_err: bool
    mixed_units: list[str]
    x_kind: str
    left_out: int
    means: list[Points] | None  # Already read, when rows with the same X are joined

    def range_of(self, name: str) -> AxisRange:
        """Of everything that uses the axis `x`, `y` or `right`"""
        total = AxisRange()
        for spec, stats in zip(self.specs, self.stats, strict=True):
            if spec.active and (name == "x" or spec.right == (name == "right")):
                one = stats.x if name == "x" else stats.y.moved(stats.lifted)
                total.add(one.low, one.high, one.positive_low)
                total.not_shown += one.not_shown
        return total


def _xy_specs(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled) -> tuple[list[CurveSpec], bool]:
    grouped = bool(settings.group and len(settings.ys) == 1)
    entries: list[tuple[str, str, str, str, Any]] = []
    if grouped:
        y = settings.ys[0]
        x = x_of(sheet, settings, y)
        groups = group_values(sheet, settings.group, cancelled)
        keys = group_keys(groups)
        entries = [(key, name, y, x, raw) for (raw, name), key in zip(groups, keys, strict=True)]
    else:
        name_counts = Counter(sheet.columns[y].name for y in settings.ys)
        col_index = {col.id: i for i, col in enumerate(sheet.record.columns)}
        names = dict(zip(settings.ys, short_names([spaced(sheet.columns[y].name) for y in settings.ys]), strict=True))
        for y in settings.ys:
            x = x_of(sheet, settings, y)
            if name_counts[sheet.columns[y].name] > 1:
                names[y] = f"{names[y]} ({column_letter(col_index[y])})"
            entries.append((y, names[y], y, x, None))

    if settings.kind == "stacked" and len(entries) < 2:
        raise Problem("Choose two or more Y columns, or a group column.")

    styled = with_styles(settings, [item[0] for item in entries], symbol_size(sheet.rows))
    key_set = {item[0] for item in entries}
    band_keys = {k for a, b in settings.bands if a in key_set and b in key_set for k in (a, b)}
    can_right = settings.kind in ("line", "scatter", "both") and not grouped
    right_set = set(settings.right) if can_right else set()

    specs = [
        CurveSpec(
            key=key,
            name=name,
            column=y,
            x_column=x,
            err_column=error_column(sheet, y),
            group_raw=raw,
            right=key in right_set,
            style=styled.styles[key],
            active=styled.styles[key].show or key in band_keys,
        )
        for key, name, y, x, raw in entries
    ]
    return specs, grouped


def _x_numbers(sheet: Worksheet, column: str) -> pl.Expr:
    value = pl.col(column)
    return (value.to_physical() if sheet.columns[column].kind == "date" else value).cast(pl.Float64)


def _in_curve(sheet: Worksheet, settings: GraphSettings, spec: CurveSpec, grouped: bool) -> pl.Expr:
    """True for the rows that are points of this curve"""
    mask = is_there(sheet, spec.x_column) & is_there(sheet, spec.column)
    if grouped:
        kind = POLARS_TYPES[sheet.columns[settings.group].kind]
        mask = mask & (pl.col(settings.group) == pl.lit(spec.group_raw, dtype=kind)).fill_null(False)
    return mask


def _needed(settings: GraphSettings, specs: list[CurveSpec], grouped: bool, errors: bool) -> list[str]:
    names = [name for spec in specs for name in (spec.x_column, spec.column, spec.err_column if errors else None) if name]
    return list(dict.fromkeys([*names, settings.group] if grouped else names))


def prepare_xy(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled) -> XyPlan:
    """The first look at the data: the ranges of the axes, and what the graph can say about itself."""
    specs, grouped = _xy_specs(sheet, settings, cancelled)
    active = [spec for spec in specs if spec.active]
    units = list(dict.fromkeys(sheet.columns[spec.column].unit.strip() or "no unit" for spec in active if not spec.right))
    first = (active or specs)[0] if specs else None
    x_kind = "date" if first and sheet.columns[first.x_column].kind == "date" else "number"
    mean = settings.same_x == "mean"
    errors_from = "rows" if mean else "columns" if any(spec.err_column for spec in specs) else "nothing"
    show_err = settings.errors.show != "none" and errors_from != "nothing"
    logs = [(settings.x_axis.log and x_kind == "number", (settings.right_axis if spec.right else settings.y_axis).log) for spec in specs]
    if mean:
        means = _means(sheet, settings, specs, show_err, cancelled)
        stats = [_stats_of(points, *log) for points, log in zip(means, logs, strict=True)]
    else:
        means = None
        stats = _read_stats(sheet, settings, specs, grouped, show_err, logs, cancelled)
    _lift(settings, specs, stats)
    left_out = _count_left_out(sheet, settings, active, grouped, cancelled)
    return XyPlan(specs, stats, grouped, errors_from, show_err, units if len(units) > 1 else [], x_kind, left_out, means)


def _means(sheet: Worksheet, settings: GraphSettings, specs: list[CurveSpec], show_err: bool, cancelled: Cancelled) -> list[Points]:
    """One point for all rows with the same X, for each curve"""
    results = []
    groups = None
    for spec in specs:
        if spec.key != spec.column:  # A group. All groups are calculated together.
            if groups is None:
                groups = describe_by(sheet, spec.column, list(dict.fromkeys([settings.group, spec.x_column])), cancelled)
            kind = POLARS_TYPES[sheet.columns[settings.group].kind]
            rows = groups.filter(pl.col(settings.group) == pl.lit(spec.group_raw, dtype=kind))
        else:
            rows = describe_by(sheet, spec.column, [spec.x_column], cancelled)
        errors = [error_of_mean(n, sd, settings.errors.show) for n, sd in zip(rows["count"], rows["sd"], strict=True)]
        results.append(Points(
            rows.select(_x_numbers(sheet, spec.x_column)).to_series().to_numpy(),
            rows["mean"].to_numpy(),
            error=np.array(errors, dtype=np.float64) if show_err else None,
            n=rows["count"].to_numpy(),
        ))
    return results


def _stats_of(points: Points, x_log: bool, y_log: bool) -> CurveStats:
    stats = CurveStats(len(points))
    seen = points.at((~x_log | (points.x > 0)) & (~y_log | (points.y > 0))) if x_log or y_log else points
    stats.visible = len(seen)
    stats.x.not_shown = int((points.x <= 0).sum()) if x_log else 0
    stats.y.not_shown = int((points.y <= 0).sum()) if y_log else 0
    if len(seen):
        error = np.zeros(len(seen)) if seen.error is None else np.nan_to_num(seen.error)
        stats.x.add_all(seen.x)
        for values in (seen.y, seen.y - error, seen.y + error):
            stats.y.add_all(values)
    return stats


def _read_stats(
    sheet: Worksheet, settings: GraphSettings, specs: list[CurveSpec], grouped: bool, show_err: bool, logs: list[tuple[bool, bool]], cancelled: Cancelled,
) -> list[CurveStats]:
    """The same as `_stats_of`, for single rows. It never holds a whole column, so it works for any size."""
    def summary(place: int, spec: CurveSpec) -> pl.Expr:
        x, y, inside = _x_numbers(sheet, spec.x_column), pl.col(spec.column), _in_curve(sheet, settings, spec, grouped)
        x_log, y_log = logs[place]
        seen = inside & (x > 0 if x_log else True) & (y > 0 if y_log else True)
        error = pl.col(spec.err_column) if show_err and spec.err_column else pl.lit(0.0)
        error = pl.when(error.is_finite() & (error >= 0)).then(error).otherwise(0.0)
        used = pl.when(inside).then(x).drop_nulls()

        def least(value: pl.Expr, only: pl.Expr = seen) -> pl.Expr:
            return pl.when(only).then(value).min().cast(pl.Float64)

        return pl.struct(
            inside.sum().alias("count"), seen.sum().alias("visible"),
            (inside & (x <= 0)).sum().alias("x_hidden"), (inside & (y <= 0)).sum().alias("y_hidden"),
            least(x).alias("x_low"), (-least(-x)).alias("x_high"), least(x, seen & (x > 0)).alias("x_positive"),
            least(y - error).alias("y_low"), (-least(-y - error)).alias("y_high"),
            pl.min_horizontal(least(y, seen & (y > 0)), least(y - error, seen & (y > error))).alias("y_positive"),
            used.first().alias("first"), used.last().alias("last"), (used.diff() < 0).sum().alias("back"),
        ).alias(str(place))

    stats = [CurveStats() for _ in specs]
    if not specs or not sheet.rows:
        return stats
    for frame in sheet.run(lambda part: part.select(summary(*item) for item in enumerate(specs)), _needed(settings, specs, grouped, show_err), cancelled=cancelled):
        for place, one in enumerate(stats):
            row = frame[str(place)][0]
            if not row["count"]:
                continue
            one.count += row["count"]
            one.visible += row["visible"]
            one.x.add(row["x_low"], row["x_high"], row["x_positive"])
            one.y.add(row["y_low"], row["y_high"], row["y_positive"])
            one.x.not_shown += row["x_hidden"] if logs[place][0] else 0
            one.y.not_shown += row["y_hidden"] if logs[place][1] else 0
            one.ordered &= not row["back"] and (one.last_x is None or row["first"] >= one.last_x)
            one.last_x = row["last"]
    return stats


def _lift(settings: GraphSettings, specs: list[CurveSpec], stats: list[CurveStats]) -> None:
    """Moves each stacked curve up by the same step, a part of the height of the largest one."""
    if settings.kind != "stacked":
        return
    drawn = [one for spec, one in zip(specs, stats, strict=True) if spec.active]
    largest = max((one.y.high - one.y.low for one in drawn if one.y.low is not None and one.y.high is not None), default=0.0)
    step = float(f"{largest * settings.offset / 100:.2g}")
    for place, one in enumerate(drawn):
        one.lifted = clean_float(place * step)


def _count_left_out(sheet: Worksheet, settings: GraphSettings, active: list[CurveSpec], grouped: bool, cancelled: Cancelled) -> int:
    """Rows with a missing value in one of the drawn curves"""
    if not active or not sheet.rows:
        return 0
    there = {spec.key: (is_there(sheet, spec.x_column), is_there(sheet, spec.column)) for spec in active}
    needed = _needed(settings, active, grouped, False)
    if grouped:
        group = pl.col(settings.group)
        x, y = there[active[0].key]
        missing = [group.is_null() | (group.is_in([spec.group_raw for spec in active]).fill_null(False) & ~(x & y))]
    elif not settings.x and len({spec.x_column for spec in active}) == len(active) > 1:
        # Curves with their own X can have different lengths. The empty end of a short one is not a missing value.
        last = pl.struct(pl.when(x | y).then(pl.col(ROW_ID)).max().alias(key) for key, (x, y) in there.items()).alias("last")
        ends = [frame["last"][0] for frame in sheet.run(lambda part: part.select(last), needed, cancelled=cancelled)]
        missing = [(pl.col(ROW_ID) <= max(end[key] or 0 for end in ends)) & ~(x & y) for key, (x, y) in there.items()]
    else:
        missing = [~(x & y) for x, y in there.values()]
    return sum(frame.item() for frame in sheet.run(lambda part: part.select(pl.any_horizontal(missing).sum()), needed, cancelled=cancelled))


def all_points(sheet: Worksheet, settings: GraphSettings, plan: XyPlan, cancelled: Cancelled) -> list[Points]:
    """Every point of each curve, also outside the axes and also of a very long curve"""
    found: list[list[Points]] = [[] for _ in plan.specs]
    for place, points in _read_points(sheet, settings, plan, list(range(len(plan.specs))), cancelled):
        found[place].append(points)
    return [join(parts) for parts in found]


def _read_points(sheet: Worksheet, settings: GraphSettings, plan: XyPlan, places: list[int], cancelled: Cancelled) -> Iterator[tuple[int, Points]]:
    """The points of some curves, in parts"""
    if plan.means is not None:
        for place in places:
            points = plan.means[place]
            yield place, Points(points.x, points.y + plan.stats[place].lifted, None, points.error, points.n)
        return
    specs = [plan.specs[place] for place in places]
    if not specs or not sheet.rows:
        return
    for part in sheet.run(lambda frame: frame, _needed(settings, specs, plan.grouped, plan.show_err), cancelled=cancelled):
        for place, spec in zip(places, specs, strict=True):
            points = _points(sheet, settings, plan, spec, part, plan.stats[place].lifted)
            if len(points):
                yield place, points


def finish_xy(sheet: Worksheet, settings: GraphSettings, plan: XyPlan, x_axis: dict[str, Any], y_axis: dict[str, Any], right_axis: dict[str, Any] | None, cancelled: Cancelled) -> list[dict[str, Any]]:
    """The points to draw. Long curves are made shorter, after everything outside the axes is gone."""
    line = settings.kind != "scatter"
    limit = LONG_LINE if line else MANY_SYMBOLS
    y_axes = [right_axis if spec.right and right_axis else y_axis for spec in plan.specs]

    def read(places: list[int]) -> Iterator[tuple[int, Points]]:
        """The points near the axes, in parts"""
        for place, points in _read_points(sheet, settings, plan, places, cancelled):
            yield place, near_the_axes(points, x_axis, y_axes[place], line)

    long = [place for place, stats in enumerate(plan.stats) if stats.visible > limit]
    counts = dict.fromkeys(long, 0)
    if line:  # The length of a stretch depends on how much of the curve can be seen.
        for place, points in read(long):
            counts[place] += len(points)

    found: list[list[Points]] = [[] for _ in plan.specs]
    for place, points in read(list(range(len(plan.specs)))):
        if line and counts.get(place, 0) > limit:
            found[place].append(keep_peaks(points, counts[place] // STRETCHES, plan.stats[place].ordered))
        elif not line and place in counts:
            counts[place] += len(points)
            found[place].append(points)
            if counts[place] > limit:
                found[place] = [one_per_place(join(found[place]), x_axis, y_axes[place], (settings.page.width, settings.page.height))]
        else:
            found[place].append(points)
    return [
        _drawn(plan, spec, stats, join(parts), _excluded(sheet, settings, plan, spec, stats.lifted) if settings.excluded else [])
        for spec, stats, parts in zip(plan.specs, plan.stats, found, strict=True)
    ]


def _excluded(sheet: Worksheet, settings: GraphSettings, plan: XyPlan, spec: CurveSpec, lifted: float) -> list[dict[str, Any]]:
    y = pl.col(spec.column).cast(pl.Float64) + lifted
    return read_excluded(
        sheet, _needed(settings, [spec], plan.grouped, False),
        lambda part: part.filter(_in_curve(sheet, settings, spec, plan.grouped)).select(ROW_ID, _x_numbers(sheet, spec.x_column).alias("x"), y.alias("y")),
    )


def _points(sheet: Worksheet, settings: GraphSettings, plan: XyPlan, spec: CurveSpec, part: pl.DataFrame, lifted: float) -> Points:
    error = pl.col(spec.err_column).cast(pl.Float64) if plan.show_err and spec.err_column else pl.lit(None, dtype=pl.Float64)
    rows = part.filter(_in_curve(sheet, settings, spec, plan.grouped)).select(
        _x_numbers(sheet, spec.x_column).alias("x"), (pl.col(spec.column).cast(pl.Float64) + lifted).alias("y"), pl.col(ROW_ID).alias("row"),
        pl.when(error.is_finite() & (error >= 0)).then(error).otherwise(float("nan")).alias("error"),
    )
    return Points(rows["x"].to_numpy(), rows["y"].to_numpy(), rows["row"].to_numpy(), rows["error"].to_numpy() if plan.show_err and spec.err_column else None)


def _drawn(plan: XyPlan, spec: CurveSpec, stats: CurveStats, points: Points, excluded: list[dict[str, Any]]) -> dict[str, Any]:
    has_errors = plan.show_err and (plan.means is not None or spec.err_column is not None)
    errors = [] if points.error is None else points.error.tolist()
    return drawn_curve(
        spec.key, spec.name, spec.column, spec.style, stats.count,
        x_column=spec.x_column, right=spec.right, ordered=stats.ordered, lifted=stats.lifted,
        x=points.x.tolist(), y=points.y.tolist(), row_id=[] if points.row is None else points.row.tolist(),
        error=[None if value != value else value for value in errors] if has_errors else None,
        n=None if plan.means is None else [] if points.n is None else points.n.tolist(), excluded=excluded,
    )
