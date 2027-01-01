"""What a screen needs to draw a graph. The same shape as `Drawing` in `app/src/shared/engine.ts`."""
from dataclasses import asdict
from typing import Any

from .graph_records import Style


def drawn_curve(key: str, name: str, column: str, style: Style, points: int, **more: Any) -> dict[str, Any]:
    return {
        "key": key, "name": name, "column": column, "x_column": "", "right": False, "style": asdict(style), "points": points,
        "ordered": True, "lifted": 0.0, "x": [], "y": [], "row_id": [], "error": None, "n": None, "excluded": [], "groups": [],
    } | more


def drawing(curves: list[dict[str, Any]], x_axis: dict[str, Any], y_axis: dict[str, Any], left_out: int, **more: Any) -> dict[str, Any]:
    return {
        "curves": curves, "bars": None, "x_axis": x_axis, "y_axis": y_axis, "right_axis": None,
        "left_out": left_out, "mixed_units": [], "errors_from": "nothing", "fits": [], "marks": None,
    } | more
