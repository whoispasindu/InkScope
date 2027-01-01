"""Box plots, violin plots and graphs of every value, and the marks of a test above them."""
import json
from dataclasses import asdict, replace

import numpy as np
import pytest
from conftest import FIXTURES, go_on

from inkscope.analysis_records import AnalysisRecord, AnalysisSettings
from inkscope.analysis_run import run_analysis
from inkscope.compare_settings import CompareSettings
from inkscope.csv_files import _panel_columns
from inkscope.exclusions import exclude
from inkscope.figure_drawing import DrawnFigure, DrawnPanel, Place
from inkscope.figure_records import Panel, panel_settings
from inkscope.final_figure import Look, picture, vector_file
from inkscope.graph_choices import KIND_ORDER, all_kinds
from inkscope.graph_drawing import draw
from inkscope.graph_marks import can_show, graph_of_comparison
from inkscope.graph_records import BoxSettings, GraphRecord, GraphSettings, MarkSettings, read_settings
from inkscope.problems import Problem
from inkscope.records import _graph

PENGUINS = FIXTURES / "real" / "biology" / "penguins.csv"
SLEEP = FIXTURES / "sleep.csv"
FIT = "0123456789ab"
GAMES_HOWELL = CompareSettings("many", "welch_anova", correction="games_howell")


@pytest.fixture
def penguins(sheet_of):
    """The sheet, and a graph and a report of its body masses"""
    sheet = sheet_of(PENGUINS, None)
    species, sex, mass = (next(column.id for column in sheet.columns.values() if column.name.startswith(name)) for name in ("species", "sex", "body_mass"))

    def graph(kind="box", **more):
        return GraphSettings(kind, sheet.record.id, ys=(mass,), group=species, **more)

    def report(compare=GAMES_HOWELL, **more):
        return {FIT: AnalysisSettings("compare", sheet.record.id, (mass,), group=species, compare=compare, **more)}
    return sheet, graph, report, sex


def drawn(sheet, settings, fits=None):
    found = draw(sheet.used(), settings, go_on, fits)
    json.dumps(found, allow_nan=False)
    return found


def groups_of(drawing):
    return [group for curve in drawing["curves"] for group in curve["groups"]]


def test_a_box_has_the_same_numbers_as_the_report(penguins):
    sheet, graph, report, _ = penguins
    found = drawn(sheet, graph())
    boxes = run_analysis(sheet, report()[FIT], go_on)["datasets"]
    assert [(group["name"], group["count"], group["box"]) for group in groups_of(found)] == [(one["name"], one["numbers"]["count"], one["more"]["box"]) for one in boxes]
    assert [group["at"] for group in groups_of(found)] == [0, 1, 2]
    assert [tick["text"] for tick in found["x_axis"]["ticks"]] == ["Adelie", "Chinstrap", "Gentoo"]
    assert (found["left_out"], found["marks"], found["y_axis"]["auto_title"]) == (2, None, "body mass g")
    assert [len(curve["x"]) for curve in found["curves"]] == [151, 68, 123]
    for curve, group in zip(found["curves"], groups_of(found), strict=True):
        assert np.abs(np.array(curve["x"]) - group["at"]).max() <= group["half"] / 2


@pytest.mark.parametrize(("points", "reach", "count"), [("none", "near", 0), ("outside", "near", 2), ("outside", "all", 0), ("all", "near", 342)])
def test_which_points_are_drawn(penguins, points, reach, count):
    sheet, graph, _, _ = penguins
    assert sum(len(curve["x"]) for curve in drawn(sheet, graph(boxes=BoxSettings(reach, points=points)))["curves"]) == count


def test_thin_lines_from_5_to_95_percent(penguins):
    sheet, graph, _, _ = penguins
    found = drawn(sheet, graph(boxes=BoxSettings("most", points="all")))
    for curve, group in zip(found["curves"], groups_of(found), strict=True):
        assert (group["box"]["low"], group["box"]["high"]) == pytest.approx(tuple(np.quantile(curve["y"], (0.05, 0.95))))


def test_a_violin_ends_at_the_smallest_and_the_largest_value(penguins):
    sheet, graph, _, _ = penguins
    found = drawn(sheet, graph("violin", boxes=BoxSettings(points="none")))
    assert [(group["violin"]["y"][0], group["violin"]["y"][-1], max(group["violin"]["x"])) for group in groups_of(found)] == [(2850, 4775, 1), (2700, 4800, 1), (3950, 6300, 1)]


def test_a_second_column_puts_groups_side_by_side(penguins):
    sheet, graph, _, sex = penguins
    found = drawn(sheet, graph(second=sex))
    assert [(curve["key"], curve["points"]) for curve in found["curves"]] == [("=female", 165), ("=male", 168)]
    assert [group["name"] for group in found["curves"][0]["groups"]] == ["Adelie, female", "Chinstrap, female", "Gentoo, female"]
    first, second = (curve["groups"][0] for curve in found["curves"])
    assert first["at"] == -second["at"] == pytest.approx(-0.21)
    assert second["at"] - first["at"] > first["half"] * 2
    assert (len(found["x_axis"]["ticks"]), found["left_out"]) == (3, 11)
    settings = graph(second=sex, styles={"=female": replace(read_style(found), show=False)})
    assert [group["at"] for group in groups_of(drawn(sheet, settings))] == [0, 1, 2]


def read_style(found):
    from inkscope.graph_records import Style
    return Style(**found["curves"][0]["style"])


def test_columns_as_groups_and_few_values(sheet_of):
    sheet = sheet_of("a (g),b (g),c (mm)\n1,5,1\n2,6,\n3,,\n4,8,\n9,,\n")
    found = drawn(sheet, GraphSettings("box", sheet.record.id, ys=("c1", "c2")))
    assert [(group["name"], group["count"], group["single"]) for group in groups_of(found)] == [("a", 5, False), ("b", 3, True)]
    assert (found["y_axis"]["title"], found["x_axis"]["title"], found["mixed_units"]) == ("Value (g)", "", [])
    assert drawn(sheet, GraphSettings("box", sheet.record.id, ys=("c1", "c3")))["mixed_units"] == ["g", "mm"]
    hidden = drawn(sheet, GraphSettings("box", sheet.record.id, ys=("c1", "c2"), boxes=BoxSettings(points="none")))
    assert [len(curve["x"]) for curve in hidden["curves"]] == [0, 3]  # Three values are never only a line.


def test_an_excluded_value_is_shown_but_not_used(penguins):
    sheet, graph, _, _ = penguins
    row = drawn(sheet, graph())["curves"][0]["row_id"][0]
    less = exclude(sheet, [{"row": row, "column": graph().ys[0]}], "Ill")
    first = drawn(less, graph())["curves"][0]
    assert (first["points"], [(one["row"], one["reason"]) for one in first["excluded"]]) == (150, [(row, "Ill")])
    assert abs(first["excluded"][0]["x"]) < 0.5


def test_marks_follow_the_report(penguins):
    sheet, graph, report, _ = penguins
    fits = report()
    expected = run_analysis(sheet, fits[FIT], go_on)["compare"]["pairs"]
    for kind in ("box", "violin", "values", "column"):
        marks = drawn(sheet, graph(kind, fits=(FIT,)), fits)["marks"]
        assert [(pair["p"], pair["mark"], pair["level"]) for pair in marks["pairs"]] == [(pair["p"], pair["mark"], pair["level"]) for pair in expected]
        assert (marks["problem"], marks["correction"], marks["pairs"][1]["from"], marks["pairs"][1]["to"]) == ("", "games_howell", 0, 2)
    changed = report(CompareSettings("many", "kruskal"))
    assert drawn(sheet, graph(fits=(FIT,)), changed)["marks"]["pairs"][0]["p"] != expected[0]["p"]


@pytest.mark.parametrize(("marks", "shown"), [
    (MarkSettings("all"), [0, 1, 2]), (MarkSettings("clear"), [1, 2]), (MarkSettings("chosen", (("=Gentoo", "=Adelie"),)), [1]), (MarkSettings("chosen"), []),
])
def test_which_pairs_have_a_mark(penguins, marks, shown):
    sheet, graph, report, _ = penguins
    pairs = drawn(sheet, graph(fits=(FIT,), marks=marks), report())["marks"]["pairs"]
    assert [i for i, pair in enumerate(pairs) if pair["level"] is not None] == shown


def test_a_hidden_group_takes_its_marks_with_it(penguins):
    sheet, graph, report, _ = penguins
    style = read_style(drawn(sheet, graph()))
    pairs = drawn(sheet, graph(fits=(FIT,), styles={"=Chinstrap": replace(style, show=False)}), report())["marks"]["pairs"]
    assert [(pair["name"], pair["from"], pair["to"], pair["level"]) for pair in pairs] == [("Adelie → Chinstrap", 0, None, None), ("Adelie → Gentoo", 0, 1, 0), ("Chinstrap → Gentoo", None, 1, None)]


def test_the_axis_makes_room_for_marks(penguins):
    sheet, graph, report, _ = penguins
    without, marked = drawn(sheet, graph()), drawn(sheet, graph(fits=(FIT,)), report())
    assert marked["y_axis"]["high"] > without["y_axis"]["high"] >= marked["marks"]["top"] == 6300
    assert marked["y_axis"]["low"] == without["y_axis"]["low"]
    logarithmic = graph(fits=(FIT,), y_axis=replace(graph().y_axis, log=True))
    assert drawn(sheet, logarithmic, report())["y_axis"]["high"] >= 7000


@pytest.mark.parametrize(("compare", "more", "word"), [
    (CompareSettings("many"), {}, "No test is chosen"), (GAMES_HOWELL, {"range": "rows", "start": 1, "end": 200}, "other values"), (CompareSettings("one", "one_t"), {}, "other values"),
])
def test_a_report_that_does_not_fit_gives_no_marks_and_says_why(penguins, compare, more, word):
    sheet, graph, report, _ = penguins
    marks = drawn(sheet, graph(fits=(FIT,)), report(compare, **more))["marks"]
    assert word in marks["problem"]
    assert marks["pairs"] == []


def test_two_factors_have_marks_between_the_cells(penguins):
    sheet, graph, report, sex = penguins
    fits = report(CompareSettings("factors", "two_way", second=sex))
    marks = drawn(sheet, graph(fits=(FIT,), second=sex), fits)["marks"]
    assert [(round(pair["from"], 2), round(pair["to"], 2), pair["level"]) for pair in marks["pairs"]] == [(-0.21, 0.21, 0), (0.79, 1.21, 0), (1.79, 2.21, 0)]
    assert "other values" in drawn(sheet, graph(fits=(FIT,)), fits)["marks"]["problem"]
    means = report(CompareSettings("factors", "two_way", second=sex, cells="first"))
    assert "several groups" in drawn(sheet, graph(fits=(FIT,), second=sex), means)["marks"]["problem"]


def test_pairs_use_only_complete_rows(sheet_of):
    sheet = sheet_of(SLEEP.read_text(encoding="utf-8") + "11,3.5,\n")
    settings = GraphSettings("values", sheet.record.id, ys=("c2", "c3"), fits=(FIT,))
    fits = {FIT: AnalysisSettings("compare", sheet.record.id, ("c2", "c3"), compare=CompareSettings("pairs", "paired_t"))}
    found = drawn(sheet, settings, fits)
    assert ([group["count"] for group in groups_of(found)], found["left_out"], found["marks"]["pairs"][0]["mark"]) == ([10, 10], 1, "**")
    assert [group["count"] for group in groups_of(drawn(sheet, settings))] == [11, 10]


def test_a_new_graph_of_a_report_shows_only_the_compared_groups(penguins):
    sheet, _, report, sex = penguins
    fits = report(CompareSettings("two", "welch_t", groups=("=Adelie", "=Gentoo")))
    made = graph_of_comparison(sheet, AnalysisRecord(FIT, "Report", fits[FIT]), go_on)
    assert ({key: style.show for key, style in made.styles.items()}, can_show(sheet, made, fits[FIT])) == ({"=Adelie": True, "=Chinstrap": False, "=Gentoo": True}, True)
    assert [pair["level"] for pair in drawn(sheet, made, fits)["marks"]["pairs"]] == [0]
    factors = report(CompareSettings("factors", "two_way", second=sex))
    assert list(graph_of_comparison(sheet, AnalysisRecord(FIT, "Report", factors[FIT]), go_on).styles) == ["=female", "=male"]


def test_changing_the_kind_keeps_groups_and_gives_small_symbols(penguins):
    sheet, graph, _, sex = penguins
    kinds = {one["kind"]: one["graph"] for one in all_kinds(sheet, graph("column"), go_on)}
    assert tuple(kinds) == KIND_ORDER
    assert [(kinds[kind]["group"], kinds[kind]["ys"], kinds[kind]["boxes"]["points"]) for kind in ("box", "violin", "values")] == [(graph().group, graph().ys, points) for points in ("all", "none", "all")]
    assert {style["size"] for style in kinds["box"]["styles"].values()} == {2.0}
    boxes = graph(second=sex, styles={"=female": replace(read_style(drawn(sheet, graph(second=sex))), size=7.0)})
    after = {one["kind"]: one["graph"] for one in all_kinds(sheet, boxes, go_on)}
    assert (after["violin"]["second"], after["column"]["second"], after["violin"]["styles"]["=female"]["size"], after["box"]) == (sex, "", 7.0, kinds_of(boxes, after))


def kinds_of(settings, after):
    return asdict(settings) | {"styles": after["box"]["styles"]}


def test_without_groups_every_column_is_one(sheet_of):
    sheet = sheet_of(SLEEP.read_text(encoding="utf-8"))
    kinds = {one["kind"]: one for one in all_kinds(sheet, GraphSettings("line", sheet.record.id, x="c1", ys=("c2", "c3")), go_on)}
    assert (kinds["box"]["graph"]["ys"], kinds["box"]["graph"]["group"]) == (("c2", "c3"), "")


@pytest.mark.parametrize("changes", [
    {"boxes": {"reach": "far"}}, {"boxes": {"width": 5}}, {"boxes": {"points": "some"}}, {"boxes": {"inside": "text"}}, {"marks": {"show": "false"}}, {"marks": {"chosen": [["=a"]]}}, {"marks": {"text": "**"}},
    {"second": "c2"}, {"group": "c3", "second": "c3"}, {"second": "x"},
])
def test_wrong_settings_are_refused(changes):
    from inkscope.graph_records import with_changes
    with pytest.raises(Problem):
        with_changes(GraphSettings("box", FIT, ys=("c2",)), changes)


def test_a_graph_of_an_older_project_gets_the_new_parts():
    settings = asdict(GraphSettings("column", FIT, ys=("c2",), group="c1"))
    old = {key: value for key, value in settings.items() if key not in ("second", "boxes", "marks")}
    assert _graph({"id": FIT, "name": "Old", "settings": old}).settings == read_settings(settings)


def test_a_panel_can_show_the_same_groups_as_another_kind(penguins):
    _, graph, _, _ = penguins
    record = GraphRecord(FIT, "Masses", graph())
    assert panel_settings(Panel(FIT, {"kind": "violin", "boxes": {"mean": True}, "marks": {"text": "p"}}), record).boxes.mean
    with pytest.raises(Problem):
        panel_settings(Panel(FIT, {"kind": "column"}), record)


def figure_of(sheet, settings, fits=None):
    found = drawn(sheet, settings, fits)
    styled = replace(settings, styles={curve["key"]: type(read_style(found))(**curve["style"]) for curve in found["curves"]})
    return DrawnFigure("f1", "Boxes", 90.0, 60.0, "Arial", 8.0, True, False, [DrawnPanel(Place(0, 0, 90.0, 60.0), "", settings=styled, drawing=found)])


NOTHING = {"ends": [], "color": "#111111", "width": 0.3}
PLOT = {"left": 10.0, "top": 5.0, "width": 75.0, "height": 45.0}


@pytest.mark.parametrize("settings", [{"kind": "box"}, {"kind": "violin"}, {"kind": "violin", "boxes": BoxSettings(inside="lines")}, {"kind": "violin", "boxes": BoxSettings(inside="none")}, {"kind": "values"}])
def test_the_final_figure_shows_each_median_at_its_place(penguins, settings):
    sheet, graph, _, sex = penguins
    figure = figure_of(sheet, graph(**settings))
    legend = {"box": {"left": 60.0, "top": 40.0, "width": 20.0, "height": 8.0}, "keys": [{"curve": "=Adelie", "left": 61.0, "right": 68.0, "y": 44.0}], "texts": []}
    bracket = {"ends": [[20.0, 7.0, 60.0, 7.0]], "color": "#ff0000", "width": 0.5}
    marks = {"panels": [{"place": 0, "plot": PLOT, "bar_width": 0.0, "grid": NOTHING, "frame": NOTHING, "marks": bracket, "legend": legend, "texts": []}], "texts": []}
    image, _ = picture(figure, marks, Look(dpi=300))

    def pixel(x, y):
        return image.getpixel((round(x / 25.4 * 300), round(y / 25.4 * 300)))

    drawing = figure.panels[0].drawing
    axis = drawing["y_axis"]
    assert pixel(40.0, 7.0) == (255, 0, 0)
    for curve, group in zip(drawing["curves"], groups_of(drawing), strict=True):
        x = PLOT["left"] + (group["at"] + 0.5) / 3 * PLOT["width"]
        y = PLOT["top"] + (1 - (group["box"]["median"] - axis["low"]) / (axis["high"] - axis["low"])) * PLOT["height"]
        color = tuple(int(curve["style"]["color"][i : i + 2], 16) for i in (1, 3, 5))
        inside = settings.get("boxes", BoxSettings()).inside if settings["kind"] == "violin" else ""
        if inside != "none":
            assert pixel(x, y) == ((255, 255, 255) if inside == "box" else color)
    assert vector_file(figure, marks, Look(), "svg") == vector_file(figure, marks, Look(), "svg")


def test_the_numbers_behind_a_box_plot(penguins):
    sheet, graph, report, _ = penguins
    columns = dict(_panel_columns(figure_of(sheet, graph(fits=(FIT,)), report()).panels[0], go_on))
    assert (columns["species"], columns["n"], list(columns["body mass g, median"])) == (["Adelie", "Chinstrap", "Gentoo"], [151, 68, 123], ["3700", "3700", "5000"])
    assert [len(columns[f"{name}: body mass g"]) for name in columns["species"]] == columns["n"]
    assert (columns["Pair"][1], len(columns["p"])) == ("Adelie → Gentoo", 3)
