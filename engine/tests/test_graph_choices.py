import json
from dataclasses import replace

import pytest

from conftest import FIXTURES, go_on
from inkscope.graph_choices import KIND_ORDER, all_kinds, suggest
from inkscope.graph_drawing import draw
from inkscope.graph_records import AxisSettings, GraphSettings, read_settings
from inkscope.problems import Problem

CHEMISTRY_FILES = sorted(
    path for path in (FIXTURES / "real/chemistry").iterdir()
    if path.is_file() and path.suffix.lower() in (".csv", ".txt") and path.name.lower() != "readme.txt"
)


def test_suggest_for_various_table_shapes(sheet_of):
    # Few ordered rows -> both, skips Y error columns
    sheet = sheet_of(FIXTURES / "tensile.csv")
    got = suggest(sheet, go_on)
    assert got["graph"]["kind"] == "both"
    assert list(got["graph"]["ys"]) == ["c2", "c4", "c6"]
    drawn = draw(sheet, read_settings(got["graph"]), go_on)
    json.dumps(drawn, allow_nan=False)

    # Many ordered rows with two X columns -> line with x == ""
    rows = "\n".join(f"{i},{i * 2},{i},{i * 3}" for i in range(40))
    sheet = sheet_of(f"x,y1,x,y2\n{rows}\n", part_size=None)
    got = suggest(sheet, go_on)
    assert got["graph"]["kind"] == "line" and got["graph"]["x"] == ""
    assert list(got["graph"]["ys"]) == ["c2", "c4"]

    # Single number column + text group -> column (strength.csv)
    sheet = sheet_of(FIXTURES / "strength.csv")
    got = suggest(sheet, go_on)
    assert got["graph"]["kind"] == "column" and got["graph"]["group"] == "c1"
    json.dumps(draw(sheet, read_settings(got["graph"]), go_on), allow_nan=False)

    # Only one number column and no usable group -> histogram
    sheet = sheet_of("val\n1\n2\n3\n4\n5\n6\n7\n")
    got = suggest(sheet, go_on)
    assert got["graph"]["kind"] == "histogram" and list(got["graph"]["ys"]) == ["c1"]
    assert got["groups"] == []
    json.dumps(draw(sheet, read_settings(got["graph"]), go_on), allow_nan=False)

    # No number columns -> Problem
    sheet = sheet_of("a,b\nx,y\np,q\n")
    with pytest.raises(Problem, match="no column with numbers"):
        suggest(sheet, go_on)


def test_all_kinds_order_family_axis_reset_and_why(sheet_of):
    sheet = sheet_of("x,y1,y2,grp\n"
        "1,10,100,a\n"
        "2,20,200,b\n"
        "3,30,300,a\n"
        "4,40,400,b\n",
    )
    custom = GraphSettings(
        "line", sheet.record.id, x="c1", ys=("c2", "c3"),
        x_axis=AxisSettings(title="Custom X", low=0.0, high=5.0),
        y_axis=AxisSettings(title="Custom Y", low=1.0, high=500.0, log=True),
    )
    kinds = all_kinds(sheet, custom, go_on)
    assert [item["kind"] for item in kinds] == list(KIND_ORDER)
    by_kind = {item["kind"]: item for item in kinds}

    # Within XY family: axes are preserved
    assert by_kind["scatter"]["graph"]["x_axis"]["title"] == "Custom X"
    assert by_kind["scatter"]["graph"]["y_axis"]["log"] is True
    assert by_kind["both"]["suggested"] is True

    # Across families: axes reset to automatic, column/histogram keep ys[0]
    for other in ("column", "histogram", "stacked"):
        g = by_kind[other]["graph"]
        assert g is not None
        assert g["x_axis"] == {"title": None, "low": None, "high": None, "step": None, "log": False}
        assert g["y_axis"] == {"title": None, "low": None, "high": None, "step": None, "log": False}
        assert g["right_axis"] == {"title": None, "low": None, "high": None, "step": None, "log": False}
    assert list(by_kind["column"]["graph"]["ys"]) == ["c2"] and by_kind["column"]["graph"]["group"] == "c4"
    assert list(by_kind["histogram"]["graph"]["ys"]) == ["c2"]

    for item in kinds:
        if item["graph"] is not None:
            drawn = draw(sheet, read_settings(item["graph"]), go_on)
            json.dumps(drawn, allow_nan=False)

    # Single X+Y table without groups: column and stacked report clear `why`
    sheet = sheet_of("x,y\n1,10\n2,20\n3,30\n4,40\n5,50\n6,60\n")
    base = GraphSettings("line", sheet.record.id, x="c1", ys=("c2",))
    by_kind = {item["kind"]: item for item in all_kinds(sheet, base, go_on)}
    assert by_kind["column"]["graph"] is None and by_kind["column"]["why"] == "Needs a column with group names"
    assert by_kind["stacked"]["graph"] is None and by_kind["stacked"]["why"] == "Needs two or more curves"

    # Text-only table: all kinds explain why
    sheet = sheet_of("a,b\nx,y\np,q\n")
    base = GraphSettings("line", sheet.record.id)
    kinds = all_kinds(sheet, base, go_on)
    assert all(item["graph"] is None and item["why"] == "Needs a column with numbers" for item in kinds)


@pytest.mark.parametrize("path", [
    FIXTURES / "real/materials/rubber.xlsx",
    FIXTURES / "real/biology/penguins.csv",
    FIXTURES / "real/physics/fig1-waveform-H.txt",
    *CHEMISTRY_FILES,
], ids=lambda p: p.name)
def test_real_datasets_suggest_and_draw(sheet_of, path):
    sheet = sheet_of(path, None)
    suggestion = suggest(sheet, go_on)
    settings = read_settings(suggestion["graph"])
    drawing = draw(sheet, settings, go_on)
    json.dumps(drawing, allow_nan=False)
    assert drawing["curves"]
    assert drawing["x_axis"]["low"] < drawing["x_axis"]["high"]
    assert drawing["y_axis"]["low"] < drawing["y_axis"]["high"]

    if path.name == "penguins.csv":
        assert settings.kind == "scatter"
        assert settings.group != ""
        assert set(suggestion["groups"]) >= {settings.group}
    if path.name == "fig1-waveform-H.txt":
        assert settings.kind == "line"
        assert len(drawing["curves"]) == 1

    for item in all_kinds(sheet, settings, go_on):
        if item["graph"] is not None:
            other = draw(sheet, read_settings(item["graph"]), go_on)
            json.dumps(other, allow_nan=False)


@pytest.mark.parametrize(("name", "show"), [("force SD", "sd"), ("force_sem", "se"), ("force CI", "ci95"), ("force error", "none")])
def test_errors_are_shown_only_when_their_name_says_what_they_are(sheet_of, name, show):
    sheet = sheet_of(f"x,force,{name}\n1,2,0.1\n2,3,0.2\n3,4,0.1\n")
    assert suggest(sheet, go_on)["graph"]["errors"]["show"] == show
