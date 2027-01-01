"""Paints the curves, bars, bands, error bars and symbols of one graph with Matplotlib, in mm on the paper.

It draws the same as `paintCurves.ts` does on the screen. Y grows downwards, as on the screen.
"""
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any

import numpy as np
from matplotlib.artist import Artist
from matplotlib.lines import Line2D
from matplotlib.markers import MarkerStyle
from matplotlib.patches import PathPatch
from matplotlib.path import Path

from .curve_colors import INK
from .graph_records import GROUP_KINDS, XY_KINDS, GraphSettings, Style

MM = 72 / 25.4  # Points in one mm
DASHES = {"solid": (), "dashed": (2.4, 1.4), "dotted": (0.5, 1.1)}
CORNERS = {
    "square": ((-0.89, -0.89), (0.89, -0.89), (0.89, 0.89), (-0.89, 0.89)),
    "triangle": ((0, -1.2), (1.1, 0.8), (-1.1, 0.8)),
    "down": ((0, 1.2), (1.1, -0.8), (-1.1, -0.8)),
    "diamond": ((0, -1.3), (1.15, 0), (0, 1.3), (-1.15, 0)),
}
EXCLUDED, CROSS = "#7c8594", 1.45  # The color of excluded points, and how far the cross reaches out of the circle
LIGHT = 0.18  # How much of its color the inside of a box or a violin has
MEDIAN = 1.8  # How much thicker than the other lines of a box
CAP = 0.4  # The ends of the thin lines, as a part of the box
SMALL = 1.3  # Half of the dark bar in a violin and of the plus sign of a mean, in mm
SMOOTH_STEPS = 12  # Straight pieces for each smooth one, only for pictures made of pixels

Put = Callable[[Artist], None]
Line = tuple[np.ndarray, np.ndarray]


@dataclass(frozen=True)
class Plot:
    """The rectangle inside the axes, in mm on the paper"""

    left: float
    top: float
    width: float
    height: float

    @property
    def right(self) -> float:
        return self.left + self.width

    @property
    def bottom(self) -> float:
        return self.top + self.height


class CurvePainter:
    def __init__(self, settings: GraphSettings, drawing: dict[str, Any], plot: Plot, bar_width: float, put: Put, put_clipped: Put, pixels: bool) -> None:
        self._settings, self._drawing, self._plot, self._bar_width = settings, drawing, plot, bar_width
        self._put, self._put_clipped, self._pixels = put, put_clipped, pixels
        self._shown = [curve for curve in drawing["curves"] if settings.styles[curve["key"]].show]
        self._xy = settings.kind in XY_KINDS

    def paint(self) -> None:
        self._bands()
        if self._xy and self._settings.errors.show != "none" and self._settings.errors.band:
            self._error_bands()
        if self._settings.kind == "column":
            self._columns()
        elif self._settings.kind == "histogram":
            self._bars()
        elif self._settings.kind in GROUP_KINDS:
            self._groups()
        elif self._settings.kind != "scatter":
            for curve in self._shown:
                x, y = self._points(curve)
                if x.size:
                    self._put_clipped(line_patch(self._line(x, y), self._style(curve)))
        if self._settings.errors.show != "none" and not (self._xy and self._settings.errors.band):
            self._error_bars()
        if self._settings.kind in ("scatter", "both"):
            self._symbols()
        for line in self._drawing["fits"]:
            self._fitted_line(line)
        for curve in self._shown:
            if curve["excluded"]:
                self._excluded(curve)

    def _style(self, curve: dict[str, Any]) -> Style:
        return self._settings.styles[curve["key"]]

    def _x(self, values: Any) -> np.ndarray:
        return self._plot.left + _part(values, self._drawing["x_axis"]) * self._plot.width

    def _y(self, values: Any, right: bool, below: bool = False) -> np.ndarray:
        """With `below`, a value that a logarithmic axis cannot show lies under the axis and not nowhere."""
        axis = self._drawing["right_axis"] if right and self._drawing["right_axis"] else self._drawing["y_axis"]
        places = self._plot.top + (1 - _part(values, axis)) * self._plot.height
        return np.where(np.asarray(values) <= 0, self._plot.bottom + 5, places) if below and axis["log"] else places

    def _points(self, curve: dict[str, Any]) -> Line:
        x, y = self._x(curve["x"]), self._y(curve["y"], curve["right"])
        seen = np.isfinite(x) & np.isfinite(y)
        return x[seen], y[seen]

    def _line(self, x: np.ndarray, y: np.ndarray, backwards: bool = False) -> Path:
        return curve_path(x, y, self._settings.connect, backwards, self._pixels)

    def _area(self, above: Line, below: Line) -> Path:
        there, back = self._line(*above), self._line(below[0][::-1], below[1][::-1], True)
        codes = np.concatenate([_codes(there), [Path.LINETO], _codes(back)[1:], [Path.CLOSEPOLY]])
        return Path(np.concatenate([there.vertices, back.vertices, there.vertices[:1]]), codes)

    def _fill(self, path: Path, color: str, alpha: float = 1.0) -> None:
        self._put_clipped(PathPatch(path, facecolor=color, edgecolor="none", linewidth=0, alpha=alpha))

    def _bands(self) -> None:
        by_key = {curve["key"]: curve for curve in self._shown}
        for first, second in self._settings.bands:
            if first in by_key and second in by_key:
                above, below = self._points(by_key[first]), self._points(by_key[second])
                if above[0].size and below[0].size:
                    self._fill(self._area(above, below), self._style(by_key[first]).color, 0.18)

    def _error_bands(self) -> None:
        for curve in self._shown:
            if curve["error"] is None or not curve["x"]:
                continue
            x, high, low, seen = self._error_ends(curve)
            areas = [
                self._area((x[part], high[part]), (x[part], low[part]))
                for part in np.split(np.arange(x.size), np.flatnonzero(np.diff(seen.astype(np.int8))) + 1) if seen[part[0]]  # A point without an error leaves a gap.
            ]
            if areas:
                self._fill(Path.make_compound_path(*areas), self._style(curve).color, 0.22)

    def _error_ends(self, curve: dict[str, Any]) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """X, the upper and the lower end of each error bar, and which points have one"""
        error = np.array([np.nan if value is None else value for value in curve["error"]], dtype=float)
        y, right = np.asarray(curve["y"], dtype=float), curve["right"]
        x, middle = self._x(curve["x"]), self._y(y, right)
        return x, self._y(y + error, right, True), self._y(y - error, right, True), np.isfinite(x) & np.isfinite(middle) & np.isfinite(error)

    def _error_bars(self) -> None:
        half = self._settings.errors.cap / 2
        for curve in self._shown:
            if curve["error"] is None or not curve["x"]:
                continue
            x, high, low, seen = self._error_ends(curve)
            seen &= np.array([bool(value) for value in curve["error"]])
            x, high, low = x[seen], high[seen], low[seen]
            ends = [(x, high, x, low)] + ([(x - half, high, x + half, high), (x - half, low, x + half, low)] if half else [])
            if x.size:
                color = self._style(curve).color if self._xy else INK
                self._put_clipped(lines_patch(np.concatenate([np.stack(one, axis=1) for one in ends]), color, self._settings.errors.width / MM))

    def _columns(self) -> None:
        for curve in self._shown:
            x, y = self._points(curve)
            if x.size:
                self._fill(self._boxes(x - self._bar_width / 2, x + self._bar_width / 2, y, curve["right"]), self._style(curve).color)

    def _bars(self) -> None:
        bars = self._drawing["bars"]
        counts = np.asarray(bars["counts"], dtype=float)
        if not self._shown or not (counts > 0).any():
            return
        edges = self._x(bars["start"] + np.arange(counts.size + 1) * bars["width"])
        gap = min(0.12, (edges[1] - edges[0]) * 0.2)
        seen = counts > 0
        self._fill(self._boxes(edges[:-1][seen] + gap, edges[1:][seen] - gap, self._y(counts[seen], False), False), self._style(self._shown[0]).color)

    def _groups(self) -> None:
        """A box, a violin or a median for each group. Its lines lie over the points."""
        everything = [(self._style(curve), group) for curve in self._shown for group in curve["groups"]]
        outlines = [None if group["single"] else self._violin(group) if group["violin"] else self._box(group, 1.0) for _, group in everything]
        for (style, _), outline in zip(everything, outlines, strict=True):
            if outline:
                self._fill(outline, style.color, LIGHT)
        self._symbols()
        for (style, group), outline in zip(everything, outlines, strict=True):
            if outline:
                self._put_clipped(line_patch(outline, replace(style, dash="solid")))
            self._group_lines(style, group)

    def _group_lines(self, style: Style, group: dict[str, Any]) -> None:
        box, width = group["box"], style.width / MM
        x, half = self._middle(group)
        y = {name: float(self._y(value, False, True)) for name, value in box.items()}

        def draw(ends: list[tuple[float, float, float, float]], color: str, wide: float) -> None:
            self._put_clipped(lines_patch(np.array(ends), color, wide))

        def across(name: str, reach: float) -> tuple[float, float, float, float]:
            return x - reach, y[name], x + reach, y[name]

        if group["single"]:
            draw([across("median", half)], style.color, width * MEDIAN)
        elif not group["violin"]:
            draw([(x, y["q3"], x, y["high"]), (x, y["q1"], x, y["low"]), across("high", half * CAP), across("low", half * CAP)], style.color, width)
            draw([across("median", half)], style.color, width * MEDIAN)
        elif self._settings.boxes.inside == "box":
            self._fill(self._box(group, SMALL / half), style.color)
            draw([across("median", SMALL)], "#ffffff", width * MEDIAN)
        elif self._settings.boxes.inside == "lines":
            draw([across(name, half * float(np.interp(box[name], group["violin"]["y"], group["violin"]["x"]))) for name in ("q1", "median", "q3")], style.color, width)
        if self._settings.boxes.mean:
            draw([across("mean", SMALL), (x, y["mean"] - SMALL, x, y["mean"] + SMALL)], INK, width)

    def _middle(self, group: dict[str, Any]) -> tuple[float, float]:
        """The middle of a group and half of its width, in mm"""
        axis = self._drawing["x_axis"]
        return float(self._x(group["at"])), group["half"] / (axis["high"] - axis["low"]) * self._plot.width

    def _box(self, group: dict[str, Any], part: float) -> Path:
        x, half = self._middle(group)
        low, high = (float(self._y(group["box"][name], False, True)) for name in ("q1", "q3"))
        left, right = x - half * part, x + half * part
        return _closed([[left, low], [left, high], [right, high], [right, low]])

    def _violin(self, group: dict[str, Any]) -> Path:
        x, half = self._middle(group)
        y, wide = self._y(group["violin"]["y"], False, True), half * np.array(group["violin"]["x"])
        return _closed(np.concatenate([np.stack([x + wide, y], axis=1), np.stack([x - wide, y], axis=1)[::-1]]))

    def _boxes(self, left: np.ndarray, right: np.ndarray, top: np.ndarray, on_right: bool) -> Path:
        base = np.full(left.size, float(np.clip(self._y(0.0, on_right), self._plot.top, self._plot.bottom)))
        corners = np.stack([left, base, left, top, right, top, right, base, left, base], axis=1).reshape(-1, 2)
        return Path(corners, np.tile([Path.MOVETO, Path.LINETO, Path.LINETO, Path.LINETO, Path.CLOSEPOLY], left.size))

    def _symbols(self) -> None:
        plot, near = self._plot, 0.05
        for curve in self._shown:
            x, y = self._points(curve)
            inside = (x >= plot.left - near) & (x <= plot.right + near) & (y >= plot.top - near) & (y <= plot.bottom + near)
            self._put(symbols(x[inside], y[inside], self._style(curve)))

    def _fitted_line(self, line: dict[str, Any]) -> None:
        curve = next((curve for curve in self._shown if curve["key"] == line["curve"]), None)
        if curve and line["x"]:
            own = self._style(curve)
            x, y = self._points({"x": line["x"], "y": line["y"], "right": curve["right"]})
            self._put_clipped(line_patch(curve_path(x, y, "straight"), replace(own, dash=line["dash"], color=next((color for color in line["colors"] if color != own.color), own.color))))

    def _excluded(self, curve: dict[str, Any]) -> None:
        """Open gray circles with a cross"""
        size, plot = self._style(curve).size, self._plot
        x, y = self._points({"x": [one["x"] for one in curve["excluded"]], "y": [one["y"] for one in curve["excluded"]], "right": curve["right"]})
        inside = (x >= plot.left) & (x <= plot.right) & (y >= plot.top) & (y <= plot.bottom)
        x, y, arm = x[inside], y[inside], size / MM / 2 * CROSS
        if x.size:
            self._put(symbols(x, y, Style(EXCLUDED, "circle", size, hollow=True)))
            ends = np.concatenate([np.stack([x - arm, y - arm, x + arm, y + arm], axis=1), np.stack([x - arm, y + arm, x + arm, y - arm], axis=1)])
            self._put(lines_patch(ends, EXCLUDED, max(0.2, size / MM / 2 * 0.28)))


def _part(values: Any, axis: dict[str, Any]) -> np.ndarray:
    """From 0 at the low end of the axis to 1 at the high end"""
    values, low, high = np.asarray(values, dtype=float), axis["low"], axis["high"]
    if axis["log"] and 0 < low < high:
        with np.errstate(divide="ignore", invalid="ignore"):
            return np.where(values > 0, np.log(values / low) / np.log(high / low), np.nan)
    return (values - low) / (high - low) if high != low else np.full(values.shape, 0.5)


def curve_path(x: np.ndarray, y: np.ndarray, connect: str, backwards: bool = False, pixels: bool = False) -> Path:
    """Straight, smooth or step lines through every point."""
    points = np.stack([x, y], axis=1)
    if len(points) < 2 or connect == "straight":
        return Path(points)
    if connect == "step":
        corners = np.stack([x[:-1], y[1:]] if backwards else [x[1:], y[:-1]], axis=1)
        return Path(np.concatenate([points[:1], np.stack([corners, points[1:]], axis=1).reshape(-1, 2)]))
    across = np.diff(x)
    slope = np.divide(np.diff(y), across, out=np.zeros_like(across), where=across != 0)
    before, after = slope[:-1], slope[1:]
    bends = before * after > 0  # The harmonic mean keeps the line between its neighbours.
    middle = np.divide(2 * before * after, before + after, out=np.zeros_like(before), where=bends)
    direction = np.concatenate([slope[:1], middle, slope[-1:]])
    third = across / 3
    first = np.stack([x[:-1] + third, y[:-1] + third * direction[:-1]], axis=1)
    second = np.stack([x[1:] - third, y[1:] - third * direction[1:]], axis=1)
    if pixels:  # Many short straight lines can be cut into pieces, so a very long curve does not fill the memory.
        t = (np.arange(1, SMOOTH_STEPS + 1) / SMOOTH_STEPS)[None, :, None]
        a, b, c, d = (part[:, None, :] for part in (points[:-1], first, second, points[1:]))
        fine = a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t**2 * (1 - t) + d * t**3
        return Path(np.concatenate([points[:1], fine.reshape(-1, 2)]))
    return Path(np.concatenate([points[:1], np.stack([first, second, points[1:]], axis=1).reshape(-1, 2)]), [Path.MOVETO] + [Path.CURVE4] * (3 * len(across)))


def _closed(corners: Any) -> Path:
    return Path(np.concatenate([corners, corners[:1]]), closed=True)


def _codes(path: Path) -> np.ndarray:
    return np.array([Path.MOVETO] + [Path.LINETO] * (len(path.vertices) - 1)) if path.codes is None else path.codes


def line_patch(path: Path, style: Style) -> PathPatch:
    dash = tuple(length * MM for length in DASHES[style.dash])
    return PathPatch(path, fill=False, edgecolor=style.color, linewidth=style.width, linestyle=(0, dash) if dash else "solid", joinstyle="round", capstyle="butt")


def lines_patch(ends: np.ndarray, color: str, width: float, capstyle: str = "butt") -> PathPatch:
    """Separate straight lines, each as x1, y1, x2, y2. The width is in mm."""
    path = Path(np.asarray(ends, dtype=float).reshape(-1, 2), np.tile([Path.MOVETO, Path.LINETO], len(ends)))
    return PathPatch(path, fill=False, edgecolor=color, linewidth=width * MM, joinstyle="miter", capstyle=capstyle)


def symbols(x: np.ndarray, y: np.ndarray, style: Style) -> Line2D:
    if style.shape == "circle":
        shape, reach = Path.unit_circle(), 1.0
    else:
        corners = np.array(CORNERS[style.shape], dtype=float) * (1, -1)
        shape, reach = Path(np.concatenate([corners, corners[:1]]), closed=True), float(np.abs(corners).max())
    return Line2D(
        x, y, linestyle="none", marker=MarkerStyle(shape, joinstyle="round"), markersize=style.size * reach,  # Matplotlib makes every shape as large as its longest side.
        markerfacecolor="#ffffff" if style.hollow else style.color, markeredgecolor=style.color, markeredgewidth=max(0.2 * MM, style.size / 2 * 0.28),
    )
