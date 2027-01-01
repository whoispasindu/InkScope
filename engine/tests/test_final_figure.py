import io
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest
from PIL import Image

from inkscope.figure_drawing import DrawnFigure, DrawnPanel, Place
from inkscope.final_curves import CORNERS, DASHES
from inkscope.final_figure import Look, picture, pixel_file, vector_file
from inkscope.graph_records import GraphSettings, Style
from inkscope.problems import Problem


def _text(value: str, x: float = 10.0, y: float = 10.0) -> dict:
    return {"x": x, "y": y, "text": value, "size": 3.0, "bold": False, "color": "#111111", "align": "left", "turn": "none"}


def _line_figure(width: float = 85.0, height: float = 60.0, color: str = "#cc0000", line_width: float = 4.0) -> DrawnFigure:
    settings = GraphSettings("line", "0123456789ab", "c1", ("c2",), styles={"c2": Style(color, "circle", width=line_width)})
    drawing = {
        "curves": [{"key": "c2", "x": [0.0, 10.0], "y": [5.0, 5.0], "right": False, "error": None, "excluded": []}],
        "x_axis": {"low": 0.0, "high": 10.0, "log": False},
        "y_axis": {"low": 0.0, "high": 10.0, "log": False},
        "right_axis": None,
        "fits": [],
    }
    panel = DrawnPanel(Place(0.0, 0.0, width, height), "", settings=settings, drawing=drawing)
    return DrawnFigure("f1", "Chart", width, height, "Arial", 8.0, True, False, [panel])


def _marks(plot: dict | None = None, texts: list[dict] | None = None, legend: dict | None = None) -> dict:
    panel = {
        "place": 0,
        "plot": plot or {"left": 10.0, "top": 10.0, "width": 65.0, "height": 40.0},
        "bar_width": 0.0,
        "grid": {"ends": [], "color": "#dfe2e7", "width": 0.2},
        "frame": {"ends": [], "color": "#111111", "width": 0.3},
        "marks": {"ends": [], "color": "#111111", "width": 0.25},
        "legend": legend,
        "texts": [],
    }
    return {"panels": [panel], "texts": texts or []}


def _svg_texts(svg: bytes) -> list[str]:
    root = ET.fromstring(svg)
    return ["".join(node.itertext()) for node in root.iter() if node.tag.endswith("}text") or node.tag == "text"]


def _ts_object(path: Path, name: str) -> dict:
    body = re.search(rf"export const {name}[^=]*=\s*(\{{.*?\n\}})", path.read_text(encoding="utf-8"), re.DOTALL)
    assert body is not None
    quoted = re.sub(r"(\w+)\s*:", r'"\1":', body.group(1))
    cleaned = re.sub(r",\s*([}\]])", r"\1", quoted)
    return json.loads(cleaned)


@pytest.mark.parametrize("kind", ["png", "tiff"])
def test_png_and_tiff_size_and_dpi(kind):
    data = pixel_file(_line_figure(85.0, 60.0), _marks(), Look(dpi=600), kind)
    with Image.open(io.BytesIO(data)) as image:
        assert image.width == 2008
        dpi = tuple(float(value) for value in image.info["dpi"])
        assert dpi == pytest.approx((600.0, 600.0), abs=0.05)


def test_pdf_media_box_and_no_creation_date():
    data = vector_file(_line_figure(85.0, 60.0), _marks(), Look(), "pdf")
    box = re.search(rb"/MediaBox\s*\[\s*([0-9.+-]+)\s+([0-9.+-]+)\s+([0-9.+-]+)\s+([0-9.+-]+)\s*\]", data)
    assert box is not None
    width_pt = float(box.group(3)) - float(box.group(1))
    assert width_pt == pytest.approx(85.0 * 72 / 25.4, abs=0.01)
    assert b"CreationDate" not in data


def test_svg_text_option():
    drawn = _line_figure(85.0, 60.0)
    marks = _marks(texts=[_text("Sample label")])
    as_text = vector_file(drawn, marks, Look(svg_text=True), "svg")
    as_paths = vector_file(drawn, marks, Look(svg_text=False), "svg")
    assert "Sample label" in _svg_texts(as_text)
    assert _svg_texts(as_paths) == []


def test_same_figure_gives_same_bytes_twice():
    drawn = _line_figure(60.0, 40.0)
    marks = _marks(plot={"left": 8.0, "top": 8.0, "width": 44.0, "height": 24.0}, texts=[_text("Repeat")])
    look = Look(dpi=150)
    for kind in ("pdf", "svg"):
        assert vector_file(drawn, marks, look, kind) == vector_file(drawn, marks, look, kind)
    for kind in ("png", "tiff"):
        assert pixel_file(drawn, marks, look, kind) == pixel_file(drawn, marks, look, kind)


def test_special_text_is_drawn_literally():
    drawn = _line_figure(85.0, 60.0)
    marks = _marks(texts=[_text("$x$", 10.0, 15.0), _text("<b>&", 10.0, 25.0)])
    svg = vector_file(drawn, marks, Look(svg_text=True), "svg")
    texts = _svg_texts(svg)
    assert "$x$" in texts
    assert "<b>&" in texts
    picture(drawn, marks, Look(dpi=150))


def test_text_over_the_edge_is_reported_in_cut():
    drawn = _line_figure(60.0, 40.0)
    marks = _marks(
        plot={"left": 8.0, "top": 8.0, "width": 44.0, "height": 24.0},
        texts=[_text("Inside", 20.0, 20.0), _text("Past edge", 65.0, 20.0)],
    )
    _, findings = picture(drawn, marks, Look(dpi=150))
    assert "Past edge" in findings.cut
    assert "Inside" not in findings.cut


def test_missing_glyph_is_reported():
    drawn = _line_figure(60.0, 40.0)
    marks = _marks(plot={"left": 8.0, "top": 8.0, "width": 44.0, "height": 24.0}, texts=[_text("Test \u6d4b", 15.0, 20.0)])
    _, findings = picture(drawn, marks, Look(dpi=150))
    assert "\u6d4b" in findings.missing


def test_transparent_png_has_zero_alpha_in_corner():
    drawn = _line_figure(40.0, 40.0)
    marks = _marks(plot={"left": 10.0, "top": 10.0, "width": 20.0, "height": 20.0})
    data = pixel_file(drawn, marks, Look(dpi=150, transparent=True), "png")
    with Image.open(io.BytesIO(data)) as image:
        assert image.mode == "RGBA"
        assert image.getpixel((0, 0))[3] == 0


def test_picture_too_large_is_refused():
    huge = DrawnFigure("f1", "Huge", 300.0, 250.0, "Arial", 8.0, True, False, [])
    with pytest.raises(Problem, match="million pixels"):
        picture(huge, {"panels": [], "texts": []}, Look(dpi=2400))


def test_unknown_curve_in_legend_is_ignored():
    drawn = _line_figure(60.0, 40.0)
    legend = {
        "box": {"left": 10.0, "top": 10.0, "width": 20.0, "height": 10.0},
        "keys": [{"curve": "unknown", "left": 11.0, "right": 16.0, "y": 15.0}],
        "texts": [_text("Ghost", 18.0, 15.0)],
    }
    marks = _marks(plot={"left": 8.0, "top": 8.0, "width": 44.0, "height": 24.0}, legend=legend)
    image, _ = picture(drawn, marks, Look(dpi=150))
    assert image.width > 0


def _ink(image: Image.Image, box: tuple[float, float, float, float], dpi: int) -> int:
    """How many dark pixels are inside this box in mm"""
    part = image.convert("L").crop(tuple(round(side / 25.4 * dpi) for side in box))
    return sum(part.histogram()[:128])


def test_a_legend_shows_its_names_and_nothing_outside_its_box():
    legend = {
        "box": {"left": 12.0, "top": 12.0, "width": 24.0, "height": 6.0},
        "keys": [{"curve": "c2", "left": 13.0, "right": 20.0, "y": 15.0}],
        "texts": [_text("Residual and much more than fits", 21.5, 16.0)],
    }
    image, _ = picture(_line_figure(color="#000000", line_width=0.5), _marks(legend=legend), Look(dpi=300))
    assert _ink(image, (13, 13, 20, 17), 300) > 50  # The line
    assert _ink(image, (21, 13, 36, 17.5), 300) > 300  # The name
    assert _ink(image, (36.2, 12, 60, 18), 300) == 0


def test_a_curve_stays_inside_the_axes():
    drawn = _line_figure(color="#000000")
    drawn.panels[0].drawing["curves"][0] |= {"x": [-5.0, 15.0], "y": [5.0, 5.0]}
    image, _ = picture(drawn, _marks(), Look(dpi=300))
    assert _ink(image, (10.2, 25, 74.8, 35), 300) > 1000
    assert _ink(image, (0, 0, 9.8, 60), 300) == _ink(image, (75.2, 0, 85, 60), 300) == 0


def test_red_curve_through_middle_paints_red_pixel():
    drawn = _line_figure(40.0, 40.0, color="#cc0000", line_width=4.0)
    marks = _marks(plot={"left": 0.0, "top": 0.0, "width": 40.0, "height": 40.0})
    image, _ = picture(drawn, marks, Look(dpi=150))
    r, g, b = image.getpixel((image.width // 2, image.height // 2))
    assert r > 180 and g < 20 and b < 20
    assert image.getpixel((2, 2)) == (255, 255, 255)


def test_dashes_and_corners_match_frontend():
    folder = Path(__file__).parents[2] / "app" / "src" / "shared" / "figure"
    ts_dashes = _ts_object(folder / "units.ts", "DASH_MM")
    ts_corners = _ts_object(folder / "symbols.ts", "SYMBOL_VERTICES")
    assert {name: tuple(values) for name, values in ts_dashes.items()} == DASHES
    assert {name: tuple(tuple(point) for point in points) for name, points in ts_corners.items()} == CORNERS
