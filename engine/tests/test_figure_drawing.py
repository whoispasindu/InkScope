from dataclasses import replace

import pytest

from conftest import go_on, panels_of
from inkscope import figure_drawing
from inkscope.curve_colors import INK
from inkscope.figure_drawing import FigureDrawer, panel_letter, places
from inkscope.figure_records import LAYOUTS, FigureSettings, Panel
from inkscope.graph_records import COLORS, GraphSettings, Note, Page, Style


@pytest.mark.parametrize("layout", list(LAYOUTS))
def test_places_for_every_layout(layout):
    width = 175.0
    height, found = places(FigureSettings(layout=layout, width=width, panel_height=50.0, gap=4.0), width)
    assert len(found) == len(LAYOUTS[layout])

    for panel in found:
        assert panel.x >= -1e-9 and panel.y >= -1e-9
        assert panel.width > 0 and panel.height > 0
        assert panel.x + panel.width <= width + 1e-9
        assert panel.y + panel.height <= height + 1e-9

    for i, first in enumerate(found):
        for second in found[i + 1 :]:
            apart = (
                first.x + first.width <= second.x + 1e-9
                or second.x + second.width <= first.x + 1e-9
                or first.y + first.height <= second.y + 1e-9
                or second.y + second.height <= first.y + 1e-9
            )
            assert apart

    columns = max(panel.column + panel.span for panel in found)
    last_column = [panel for panel in found if panel.column + panel.span == columns]
    assert last_column
    for panel in last_column:
        assert panel.x + panel.width == pytest.approx(width, abs=1e-9)


@pytest.mark.parametrize("kind, expected", [
    ("a", ["a", "b", "c", "d", "e", "f"]),
    ("A", ["A", "B", "C", "D", "E", "F"]),
    ("(a)", ["(a)", "(b)", "(c)", "(d)", "(e)", "(f)"]),
    ("none", ["", "", "", "", "", ""]),
])
def test_panel_letters(kind, expected):
    assert [panel_letter(kind, place) for place in range(6)] == expected


def test_page_text_size_and_font_apply_to_every_panel(workspace_of):
    workspace = workspace_of("x,a,b\n1,2,3\n2,4,5\n")
    table = workspace.describe()["tables"][0]["id"]
    first = workspace.add_graph("A", GraphSettings("line", table, "c1", ("c2",), page=Page(font="Arial", size=7.0)))
    second = workspace.add_graph("B", GraphSettings("line", table, "c1", ("c3",), page=Page(font="Arial", size=14.0)))
    page = workspace.add_figure(
        "Page",
        FigureSettings(layout="two", font="Times New Roman", size=11.0, panels=panels_of(Panel(first), Panel(second))),
    )

    drawn = FigureDrawer().draw(workspace, page, 0, go_on)
    for panel in drawn.panels:
        assert panel.settings.page.font == "Times New Roman"
        assert panel.settings.page.size == 11.0


def test_notes_move_in_proportion(workspace_of):
    workspace = workspace_of("x,y\n1,2\n2,4\n")
    table = workspace.describe()["tables"][0]["id"]
    graph = workspace.add_graph(
        "Peak",
        GraphSettings("line", table, "c1", ("c2",), page=Page(width=120.0, height=80.0), notes=(Note(30.0, 20.0, "Peak"),)),
    )
    page = workspace.add_figure(
        "Page",
        FigureSettings(layout="two", width=164.0, panel_height=40.0, gap=4.0, panels=panels_of(Panel(graph))),
    )

    drawn = FigureDrawer().draw(workspace, page, 0, go_on)
    note = drawn.panels[0].settings.notes[0]
    assert note.x == pytest.approx(20.0)
    assert note.y == pytest.approx(10.0)
    assert note.text == "Peak"


def test_share_x_aligns_stacked_panels_with_same_title(workspace_of):
    workspace = workspace_of(
        "Time (s),A\n0,1\n10,2\n",
        "Time (s),B\n20,3\n40,4\n",
        "Temp (K),C\n20,3\n40,4\n",
    )
    tables = [table["id"] for table in workspace.describe()["tables"]]
    top = workspace.add_graph("Top", GraphSettings("line", tables[0], "c1", ("c2",)))
    bottom = workspace.add_graph("Bottom", GraphSettings("line", tables[1], "c1", ("c2",)))
    other = workspace.add_graph("Other", GraphSettings("line", tables[2], "c1", ("c2",)))

    shared = workspace.add_figure("Shared", FigureSettings(layout="stack", share_x=True, panels=panels_of(Panel(top), Panel(bottom))))
    drawn_shared = FigureDrawer().draw(workspace, shared, 0, go_on)
    upper, lower = drawn_shared.panels
    assert drawn_shared.can_share_x is True
    assert upper.drawing["x_axis"]["low"] == lower.drawing["x_axis"]["low"] == 0.0
    assert upper.drawing["x_axis"]["high"] == lower.drawing["x_axis"]["high"] == 40.0
    assert upper.x_hidden is True and upper.x_above is False
    assert lower.x_hidden is False and lower.x_above is True

    different = workspace.add_figure("Different", FigureSettings(layout="stack", share_x=True, panels=panels_of(Panel(top), Panel(other))))
    drawn_different = FigureDrawer().draw(workspace, different, 0, go_on)
    first, second = drawn_different.panels
    assert drawn_different.can_share_x is False
    assert first.drawing["x_axis"]["low"] != second.drawing["x_axis"]["low"]
    assert first.drawing["x_axis"]["high"] != second.drawing["x_axis"]["high"]
    assert not first.x_hidden and not first.x_above
    assert not second.x_hidden and not second.x_above


def test_page_colors_override_graph_and_keep_panel_dash(workspace_of):
    workspace = workspace_of("x,a,b\n1,2,3\n2,4,5\n")
    table = workspace.describe()["tables"][0]["id"]
    styles = {"c2": Style("#990000", "circle", dash="solid"), "c3": Style("#009900", "circle", dash="solid")}
    graph = workspace.add_graph("Two", GraphSettings("line", table, "c1", ("c2", "c3"), styles=styles))
    panels = panels_of(Panel(graph, {"styles": {"c2": {"dash": "dotted"}}}))

    safe_page = workspace.add_figure("Safe", FigureSettings(colors="safe", panels=panels))
    safe_styles = FigureDrawer().draw(workspace, safe_page, 0, go_on).panels[0].settings.styles
    assert safe_styles["c2"].color == COLORS[0]
    assert safe_styles["c2"].dash == "dotted"
    assert safe_styles["c3"].color == COLORS[1]

    bw_page = workspace.add_figure("BW", FigureSettings(colors="bw", panels=panels))
    bw_styles = FigureDrawer().draw(workspace, bw_page, 0, go_on).panels[0].settings.styles
    assert bw_styles["c2"].color == INK
    assert bw_styles["c2"].dash == "dotted"
    assert bw_styles["c3"].color == INK
    assert bw_styles["c3"].dash == "dashed"
    assert bw_styles["c3"].hollow is True


def test_single_graph_with_another_width_keeps_its_shape(workspace_of):
    workspace = workspace_of("x,y\n1,2\n2,4\n")
    table = workspace.describe()["tables"][0]["id"]
    graph = workspace.add_graph("Single", GraphSettings("line", table, "c1", ("c2",), page=Page(width=120.0, height=84.0)))

    drawn = FigureDrawer().draw(workspace, graph, 180.0, go_on)
    assert drawn.width == 180.0
    assert drawn.height == pytest.approx(126.0)
    assert drawn.panels[0].place.width == 180.0
    assert drawn.panels[0].place.height == pytest.approx(126.0)


def test_redraw_with_another_color_uses_cached_drawing(workspace_of, monkeypatch):
    workspace = workspace_of("x,y\n1,2\n2,4\n")
    table = workspace.describe()["tables"][0]["id"]
    graph = workspace.add_graph("Line", GraphSettings("line", table, "c1", ("c2",)))
    page = workspace.add_figure("Page", FigureSettings(colors="own", panels=panels_of(Panel(graph))))

    calls = 0
    real_draw = figure_drawing.draw

    def counted(*args):
        nonlocal calls
        calls += 1
        return real_draw(*args)

    monkeypatch.setattr(figure_drawing, "draw", counted)
    drawer = FigureDrawer()
    drawer.draw(workspace, page, 0, go_on)
    assert calls == 1

    workspace.change_figure(page, "Page", replace(workspace.figure(page).settings, colors="bw"))
    drawer.draw(workspace, page, 0, go_on)
    assert calls == 1
