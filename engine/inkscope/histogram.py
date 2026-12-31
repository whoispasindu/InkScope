"""Histograms: how many rows fall into each range of values."""
import math
from typing import Any

import numpy as np
import polars as pl

from .drawn_graph import drawing, drawn_curve
from .graph_axes import AxisRange, build_axis, ceil_step, clean_float, floor_step, nice_step
from .graph_records import GraphSettings, symbol_size, with_styles
from .graph_titles import column_title, spaced
from .source_rows import Cancelled
from .statistics import is_there
from .table_store import ROW_ID
from .worksheet import Worksheet

MOST_BARS = 200
SAMPLE = 500_000  # Rows that are enough to choose the width of the bars


def draw_histogram(sheet: Worksheet, settings: GraphSettings, cancelled: Cancelled) -> dict[str, Any]:
    name = settings.ys[0]
    column = sheet.columns[name]
    edges, auto_count, count = _edges(sheet, name, settings.bins, cancelled)
    counts = np.zeros(len(edges) - 1, dtype=np.int64)
    if count:
        for frame in sheet.run(lambda part: part.filter(is_there(sheet, name)).select(name), [name], cancelled=cancelled):
            counts += np.histogram(frame[name].to_numpy(), bins=edges)[0]

    style = with_styles(settings, [name], symbol_size(sheet.rows)).styles[name]
    x_range = AxisRange(clean_float(edges[0]), clean_float(edges[-1])) if count else AxisRange()
    x_axis = build_axis(settings.x_axis, x_range, auto_title=column_title(column), exact_ends=True)
    y_axis = build_axis(settings.y_axis, AxisRange(0.0, float(counts.max())), auto_title="Number of rows", start_at_zero=True)
    bars = {"start": float(edges[0]), "width": float(edges[-1] - edges[0]) / len(counts), "counts": counts.tolist() if count else [], "auto_count": auto_count}
    return drawing([drawn_curve(name, spaced(column.name), name, style, count)], x_axis, y_axis, sheet.rows - count, bars=bars)


def _edges(sheet: Worksheet, name: str, bars: int, cancelled: Cancelled) -> tuple[np.ndarray, int, int]:
    """The edges of the bars, how many bars are a good choice, and the number of values. A value on an edge counts to its right."""
    every = max(1, sheet.rows // SAMPLE)
    value, there = pl.col(name), is_there(sheet, name)
    summary = [
        there.sum().alias("count"), value.filter(there).min().alias("low"), value.filter(there).max().alias("high"),
        value.filter(there & (pl.col(ROW_ID) % every == 0)).implode().alias("sample"),
    ]
    parts = [frame.row(0, named=True) for frame in sheet.run(lambda part: part.select(summary), [name], cancelled=cancelled)] if sheet.rows else []
    parts = [part for part in parts if part["count"]]
    if not parts:
        return np.array([0.0, 1.0]), 1, 0
    count, low, high = sum(part["count"] for part in parts), min(part["low"] for part in parts), max(part["high"] for part in parts)
    if low == high:
        width = 1.0 if low == 0 or 0.1 <= abs(low) <= 1000 else nice_step(abs(low) * 0.1)
        return np.array([low - width / 2, low + width / 2]), 1, count

    # The rule of Freedman and Diaconis, with a round width
    lower, upper = np.quantile(np.concatenate([part["sample"] for part in parts]) if any(part["sample"] for part in parts) else [low, high], [0.25, 0.75])
    width = nice_step(max(2 * (upper - lower) / count ** (1 / 3) or (high - low) / 10, (high - low) / MOST_BARS))
    start, end = floor_step(low, width), ceil_step(high, width)
    auto_count = max(1, round((end - start) / width))
    edges = np.linspace(low, high, bars + 1) if bars else start + np.arange(auto_count + 1) * width
    edges[0], edges[-1] = min(edges[0], low), max(edges[-1], high)
    return edges, auto_count, count
