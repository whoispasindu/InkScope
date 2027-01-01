"""The final figure: the same page as on the screen, drawn by Matplotlib in its real size.

The screen decides where texts, ticks and legends stand and sends those places. The curves come from the data here.
"""
import io
import warnings
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from typing import Any

import matplotlib
import numpy as np
from matplotlib.artist import Artist
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.backends.backend_pdf import FigureCanvasPdf
from matplotlib.backends.backend_svg import FigureCanvasSVG
from matplotlib.figure import Figure
from matplotlib.font_manager import fontManager
from matplotlib.patches import Rectangle
from matplotlib.text import Text
from matplotlib.transforms import Bbox, TransformedBbox
from PIL import Image  # Comes with Matplotlib

from .figure_drawing import DrawnFigure
from .final_curves import LIGHT, CurvePainter, Plot, curve_path, line_patch, lines_patch, symbols
from .graph_records import GROUP_KINDS, GraphSettings
from .problems import Problem

INCH = 25.4
KEY_BOX = (4.5, 2.4)  # mm, in the legend of a box plot
MOST_PIXELS = 200_000_000
FAMILIES = {
    "Arial": ("Arial", "Liberation Sans", "Helvetica", "DejaVu Sans"),
    "Times New Roman": ("Times New Roman", "Liberation Serif", "Times", "DejaVu Serif"),
}
TURNS = {"none": 0, "up": 90, "down": -90}
ALIGN = {"left": "left", "middle": "center", "right": "right"}
RULES = {
    "path.simplify_threshold": 1 / 9, "agg.path.chunksize": 5000, "lines.scale_dashes": False, "text.usetex": False, "text.parse_math": False,
    "pdf.fonttype": 42, "pdf.use14corefonts": False, "svg.hashsalt": "InkScope",
}


@dataclass(frozen=True)
class Look:
    dpi: int = 600
    transparent: bool = False
    svg_text: bool = True  # False turns the words of an SVG file into shapes


@dataclass
class Findings:
    """What a reader would notice in the final figure"""

    font: str
    cut: list[str] = field(default_factory=list)  # Texts that reach over the edge of the page
    missing: list[str] = field(default_factory=list)  # Letters that no font on this computer has


def pixels(mm: float, dpi: int) -> int:
    return round(mm / INCH * dpi)


def font_families(font: str) -> list[str]:
    """The fonts of this computer to use, best first. The last one comes with Matplotlib, so there is always one."""
    here = {entry.name for entry in fontManager.ttflist}
    return [name for name in FAMILIES[font] if name in here] or ["DejaVu Sans"]


def picture(drawn: DrawnFigure, marks: dict[str, Any], look: Look) -> tuple[Image.Image, Findings]:
    """The figure in pixels. The width and the height are exactly the size on paper times the resolution."""
    width, height = pixels(drawn.width, look.dpi), pixels(drawn.height, look.dpi)
    if width * height > MOST_PIXELS:
        raise Problem(f"This picture would have {width * height / 1e6:,.0f} million pixels. Choose a lower resolution.")
    with _rules(look, for_pixels=True):
        figure = _build(drawn, marks, look, (width / look.dpi, height / look.dpi), True)
        canvas = FigureCanvasAgg(figure)
        figure.set_dpi(look.dpi)
        findings = Findings(font_families(drawn.font)[0])
        with warnings.catch_warnings(record=True) as heard:
            warnings.simplefilter("always")
            canvas.draw()
        findings.missing = _missing_letters(heard)
        findings.cut = _cut_texts(figure, canvas)
        image = Image.frombuffer("RGBA", canvas.get_width_height(), canvas.buffer_rgba(), "raw", "RGBA", 0, 1)
        return (image.copy() if look.transparent else image.convert("RGB")), findings


def pixel_file(drawn: DrawnFigure, marks: dict[str, Any], look: Look, kind: str) -> bytes:
    image, _ = picture(drawn, marks, look)
    out = io.BytesIO()
    more = {"compression": "tiff_lzw"} if kind == "tiff" else {}
    image.save(out, kind.upper(), dpi=(look.dpi, look.dpi), **more)
    return out.getvalue()


def vector_file(drawn: DrawnFigure, marks: dict[str, Any], look: Look, kind: str) -> bytes:
    """PDF or SVG. Without a date, so the same figure always gives the same file."""
    with _rules(look, for_pixels=False), warnings.catch_warnings():
        warnings.simplefilter("ignore")  # `picture` has already told about missing letters.
        figure = _build(drawn, marks, look, (drawn.width / INCH, drawn.height / INCH), False)
        out = io.BytesIO()
        if kind == "pdf":
            FigureCanvasPdf(figure).print_pdf(out, metadata={"Creator": "InkScope", "Title": drawn.name, "CreationDate": None})
        else:
            FigureCanvasSVG(figure).print_svg(out, metadata={"Creator": "InkScope", "Title": clean(drawn.name), "Date": None})
        return out.getvalue()


@contextmanager
def _rules(look: Look, for_pixels: bool) -> Iterator[None]:
    """Our own rules only. A settings file of Matplotlib on this computer changes nothing."""
    with matplotlib.rc_context():
        matplotlib.rcdefaults()
        matplotlib.rcParams.update(RULES | {"path.simplify": for_pixels, "svg.fonttype": "none" if look.svg_text else "path"})
        yield


def _build(drawn: DrawnFigure, marks: dict[str, Any], look: Look, inches: tuple[float, float], for_pixels: bool) -> Figure:
    figure = Figure(figsize=inches, facecolor="none" if look.transparent else "#ffffff", edgecolor="none")
    paper = figure.add_axes((0, 0, 1, 1))
    paper.set_axis_off()
    paper.set_xlim(0, drawn.width)
    paper.set_ylim(drawn.height, 0)
    families = font_families(drawn.font)
    order = iter(range(1, 1_000_000))

    def put(artist: Artist, inside: Plot | None = None) -> None:
        artist.set_zorder(next(order))
        artist.set_transform(paper.transData)
        paper.add_artist(artist)
        if inside:
            artist.set_clip_box(TransformedBbox(Bbox([[inside.left, inside.top], [inside.right, inside.bottom]]), paper.transData))
        else:
            artist.set_clip_on(False)

    def write(texts: list[dict[str, Any]], inside: Plot | None = None) -> None:
        for one in texts:
            put(Text(
                one["x"], one["y"], clean(one["text"]), fontsize=one["size"] * 72 / INCH, fontfamily=families, fontweight="bold" if one["bold"] else "normal",
                color=one["color"], ha=ALIGN[one["align"]], va="baseline", rotation=TURNS[one["turn"]], rotation_mode="anchor", parse_math=False,
            ), inside)

    def lines(one: dict[str, Any]) -> None:
        if one["ends"]:
            put(lines_patch(one["ends"], one["color"], one["width"], "projecting"))

    for mark in marks["panels"]:
        panel = drawn.panels[mark["place"]] if mark["place"] < len(drawn.panels) else None
        if panel is None or panel.settings is None:
            continue
        plot = Plot(**mark["plot"])
        lines(mark["grid"])
        CurvePainter(panel.settings, panel.drawing, plot, mark["bar_width"], put, lambda artist, inside=plot: put(artist, inside), for_pixels).paint()
        lines(mark["frame"])
        lines(mark["marks"])
        if mark["legend"]:
            box = Plot(**mark["legend"]["box"])
            put(Rectangle((box.left, box.top), box.width, box.height, facecolor="#ffffff", alpha=0.85, edgecolor="none", linewidth=0))
            for key in mark["legend"]["keys"]:
                _legend_key(panel.settings, key, box, put)
            write(mark["legend"]["texts"], box)
        write(mark["texts"])
    write(marks["texts"])
    return figure


def _legend_key(settings: GraphSettings, key: dict[str, Any], box: Plot, put: Callable[[Artist, Plot], None]) -> None:
    style = settings.styles.get(key["curve"])
    if style is None:
        return
    if settings.kind in GROUP_KINDS:
        middle, y = (key["left"] + key["right"]) / 2, key["y"]
        for look in ({"facecolor": style.color, "edgecolor": "none", "alpha": LIGHT}, {"facecolor": "none", "edgecolor": style.color, "linewidth": style.width}):
            put(Rectangle((middle - KEY_BOX[0] / 2, y - KEY_BOX[1] / 2), *KEY_BOX, **look), box)
        return
    if settings.kind != "scatter":
        put(line_patch(curve_path(np.array([key["left"], key["right"]]), np.array([key["y"], key["y"]]), "straight"), style), box)
    if settings.kind in ("scatter", "both"):
        put(symbols(np.array([(key["left"] + key["right"]) / 2]), np.array([key["y"]]), style), box)


def clean(text: str) -> str:
    """One line without control signs. Those would break an SVG file."""
    return "".join(letter if letter.isprintable() else " " for letter in text)


def _missing_letters(heard: list[warnings.WarningMessage]) -> list[str]:
    """Matplotlib says “Glyph 27979 (…) missing from font(s) Arial.”"""
    found = []
    for one in heard:
        words = str(one.message).split()
        if len(words) > 1 and words[0] == "Glyph" and words[1].isdigit():
            found.append(chr(int(words[1])))
    return list(dict.fromkeys(found))[:20]


def _cut_texts(figure: Figure, canvas: FigureCanvasAgg) -> list[str]:
    page, room = figure.bbox, 0.2 / INCH * figure.dpi
    cut = []
    for artist in figure.axes[0].texts:
        if not artist.get_text().strip():
            continue
        box = artist.get_window_extent(canvas.get_renderer())
        if box.x0 < page.x0 - room or box.x1 > page.x1 + room or box.y0 < page.y0 - room or box.y1 > page.y1 + room:
            cut.append(artist.get_text())
    return list(dict.fromkeys(cut))[:10]
