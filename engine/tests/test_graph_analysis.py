"""Excluded points and fitted lines in graphs, on the screen and in the final figure."""
import base64
import io
import json
from dataclasses import replace

import numpy as np
import pytest
from conftest import go_on
from PIL import Image

from inkscope.analysis_records import AnalysisSettings
from inkscope.analysis_requests import AnalysisRequests
from inkscope.exclusions import exclude
from inkscope.figure_drawing import FigureDrawer
from inkscope.figure_requests import FigureRequests
from inkscope.fit_settings import CurveSettings, SignalSettings
from inkscope.fitted_lines import can_show
from inkscope.graph_drawing import draw
from inkscope.graph_records import AxisSettings, GraphSettings, with_styles
from inkscope.problems import Problem
from inkscope.records import ProjectState

DATA = "x (s),a (N),b (N),group\n1,3,1,p\n2,5,2,q\n3,7,4,p\n4,9,8,q\n5,30,16,p\n6,13,32,q\n"


def graph(table, kind="scatter", ys=("c2",), **more):
    keys = ["=p", "=q"] if more.get("group") else ys
    return with_styles(GraphSettings(kind, table, "c1", tuple(ys), **more), keys)


def excluded(sheet, *rows):
    return exclude(sheet, [{"row": row, "column": "c2"} for row in rows], "The grip slipped")


def test_a_graph_shows_excluded_points_beside_the_curve(sheet_of):
    sheet = excluded(sheet_of(DATA), 5).used()
    drawn = draw(sheet, graph(sheet.record.id, ys=("c2", "c3")), go_on)
    first, second = drawn["curves"]
    assert first["y"] == [3, 5, 7, 9, 13] and second["excluded"] == []
    assert first["excluded"] == [{"row": 5, "x": 5.0, "y": 30.0, "reason": "The grip slipped", "columns": ["c2"]}]
    assert draw(sheet, graph(sheet.record.id, excluded=False), go_on)["curves"][0]["excluded"] == []


def test_excluded_points_stay_in_their_group_and_move_up_with_their_curve(sheet_of):
    sheet = excluded(sheet_of(DATA), 5, 6).used()
    drawn = draw(sheet, graph(sheet.record.id, group="c4"), go_on)
    assert [[one["row"] for one in curve["excluded"]] for curve in drawn["curves"]] == [[5], [6]]
    stacked = draw(sheet, graph(sheet.record.id, kind="stacked", ys=("c3", "c2")), go_on)["curves"][1]
    assert stacked["lifted"] > 0 and stacked["excluded"][0]["y"] == 30 + stacked["lifted"]


def test_the_line_of_a_fit_is_the_one_of_the_report(sheet_of):
    sheet = excluded(sheet_of(DATA), 5).used()
    table = sheet.record.id
    fits = {"f1": AnalysisSettings("line", table, ("c2",), range="x", start=1, end=5)}
    line, = draw(sheet, graph(table, fits=("f1",)), go_on, fits)["fits"]
    assert (line["analysis"], line["curve"], line["x"], line["numbers"]["count"]) == ("f1", "c2", [1, 4], 4)
    assert line["y"] == pytest.approx([3, 9]) and line["numbers"]["slope"] == pytest.approx(2)
    logarithmic = draw(sheet, graph(table, fits=("f1",), x_axis=AxisSettings(log=True)), go_on, fits)["fits"][0]
    assert len(logarithmic["x"]) == 200 and logarithmic["y"] == pytest.approx([2 * x + 1 for x in logarithmic["x"]])


def test_a_line_needs_its_own_curve(sheet_of):
    sheet = sheet_of(DATA)
    table = sheet.record.id
    fit = AnalysisSettings("line", table, ("c2",))
    for settings, analysis in [
        (graph(table, ys=("c3",)), fit), (graph(table, group="c4"), fit), (graph(table), replace(fit, x="c3")), (graph(table), replace(fit, kind="area")),
        (graph(table), replace(fit, ys=("c3",))),
    ]:
        assert not can_show(sheet, settings, analysis)
        assert draw(sheet, replace(settings, fits=("f1",)), go_on, {"f1": analysis})["fits"] == []
    grouped = replace(fit, group="c4")
    assert can_show(sheet, graph(table), fit) and can_show(sheet, graph(table, group="c4"), grouped)
    assert [line["curve"] for line in draw(sheet, graph(table, group="c4", fits=("f1",)), go_on, {"f1": grouped})["fits"]] == ["=p", "=q"]
    assert not can_show(sheet, GraphSettings("column", table, "", ("c2",), group="c4"), grouped)
    too_few = replace(fit, range="rows", start=1, end=2)
    assert draw(sheet, graph(table, fits=("f1",)), go_on, {"f1": too_few})["fits"] == []


@pytest.fixture
def work(workspace_of):
    """A project with one sheet, a fit called Stiffness, and the requests for it"""
    workspace = workspace_of(DATA)
    table = workspace._now.sheets[0].record.id
    fit = workspace.add_analysis("Stiffness", AnalysisSettings("line", table, ("c2",)))
    return workspace, table, fit, AnalysisRequests(lambda: workspace, go_on).operations


def test_the_analysis_and_its_line_go_and_come_back_together(work):
    workspace, table, fit, _ = work
    made = workspace.add_graph("Pull", graph(table, fits=(fit,)))
    drawer = FigureDrawer()
    before = drawer.draw(workspace, made, 0, go_on).panels[0].drawing["fits"][0]
    workspace.change_analysis(fit, "Stiffness", AnalysisSettings("line", table, ("c2",), range="x", start=1, end=4))
    assert drawer.draw(workspace, made, 0, go_on).panels[0].drawing["fits"][0]["x"] == [1, 4] != before["x"]
    workspace.remove_analysis(fit)
    assert workspace.graph(made).settings.fits == () and drawer.draw(workspace, made, 0, go_on).panels[0].drawing["fits"] == []
    workspace.undo()
    assert workspace.graph(made).settings.fits == (fit,)
    with pytest.raises(Problem, match="not in the project"):
        workspace.add_graph("Other", graph(table, fits=("0" * len(fit),)))


def test_a_project_of_0_1_opens_and_a_line_without_an_analysis_does_not(work):
    workspace, table, fit, _ = work
    workspace.add_graph("Pull", graph(table, fits=(fit,)))
    state = ProjectState.from_json(plain(workspace))
    assert state.graphs[0].settings.fits == (fit,)
    old = plain(workspace)
    for name in ("fits", "excluded"):
        del old["graphs"][0]["settings"][name]
    settings = ProjectState.from_json(old).graphs[0].settings
    assert settings.fits == () and settings.excluded
    with pytest.raises(Problem, match="a line without an analysis"):
        ProjectState.from_json(plain(workspace) | {"analyses": []})


def plain(workspace):
    workspace.save()
    return json.loads(json.dumps(workspace.project.state.to_json()))


def test_which_graphs_can_show_a_line_and_a_new_one(work):
    workspace, table, fit, operations = work
    shown = workspace.add_graph("With it", graph(table, fits=(fit,)))
    free = workspace.add_graph("Without it", graph(table, kind="both", ys=("c2", "c3")))
    workspace.add_graph("Another curve", graph(table, ys=("c3",)))
    found = operations["graphs_for_line"]({"analysis": fit})
    assert found["graphs"] == [{"id": shown, "name": "With it", "shown": True}, {"id": free, "name": "Without it", "shown": False}]
    assert (found["new"]["kind"], found["new"]["ys"], found["new"]["fits"], list(found["new"]["styles"])) == ("scatter", ("c2",), (fit,), ["c2"])


def test_all_points_of_a_part_are_excluded_with_one_reason(work):
    workspace, table, _, operations = work
    part = {"kind": "statistics", "table": table, "ys": ["c2"], "x": "c1", "group": "c4", "range": "x", "start": 2, "end": 5, "percent": False, "gap": "stop", "decimals": -1}
    operations["exclude_points"]({"analysis": part, "key": "=p", "reason": "Noise"})
    assert [(one.row, one.column, one.reason) for one in workspace.sheet(table).record.exclusions] == [(3, "c2", "Noise"), (5, "c2", "Noise")]
    with pytest.raises(Problem, match="not in the graph"):
        operations["exclude_points"]({"analysis": part, "key": "=z", "reason": "Noise"})


def test_results_as_text_file_and_sheet(work, tmp_path):
    workspace, table, fit, operations = work
    copied = operations["copy_results"]({"analysis": fit})
    names, first = (line.split("\t") for line in copied["text"].splitlines())
    assert names[:3] == ["Dataset", "Slope (N/s)", "Slope SE (N/s)"] and first[0] == "a" and (copied["rows"], copied["columns"]) == (2, len(names))
    path = tmp_path / "results.csv"
    assert operations["save_results"]({"analysis": fit, "path": str(path)}) == {"rows": 1}
    assert path.read_text("utf-8-sig").splitlines() == [line.replace("\t", ",") for line in copied["text"].splitlines()]
    with pytest.raises(Problem, match="ends with"):
        operations["save_results"]({"analysis": fit, "path": str(tmp_path / "results.exe")})

    workspace.change_analysis(fit, "Stiffness", AnalysisSettings("statistics", table, ("c2",), group="c4"))
    made = workspace.sheet(operations["sheet_from_results"]({"analysis": fit})["table"])
    assert made.record.name == "Stiffness results" and made.rows == 2
    assert [(column.name, column.unit, column.role) for column in made.record.columns[:3]] == [("group", "", "Label"), ("Mean", "N", "Y"), ("SD", "N", "Y error")]
    assert made.read(range(2), ["c1", "c2"])["c1"].to_list() == ["p", "q"]
    assert made.read(range(2), ["c2"])["c2"].to_list() == pytest.approx([40 / 3, 9])
    assert list((workspace.project.folder / "data" / "incoming").iterdir()) == []
    workspace.undo()
    assert len(workspace._now.sheets) == 1


X = np.linspace(0, 60, 301)
SPECTRUM = "shift (nm),light (V)\n" + "".join(f"{x},{10 + 0.1 * x + 8 * np.exp(-((x - 20) / 2) ** 2) + 5 * np.exp(-((x - 40) / 3) ** 2)}\n" for x in X.tolist())
SIGNAL = SignalSettings("mean", 3, baseline="ends")


@pytest.fixture
def spectrum(workspace_of):
    """A project with a spectrum, and a function that calculates and shows an analysis of it"""
    workspace = workspace_of(SPECTRUM)
    table = workspace._now.sheets[0].record.id
    operations = AnalysisRequests(lambda: workspace, go_on).operations

    def make(kind, **more):
        made = workspace.add_analysis(f"{kind} {len(workspace.fits())}", AnalysisSettings(kind, table, ("c2",), **more))
        new = operations["graphs_for_line"]({"analysis": made})["new"]
        drawn = draw(workspace.sheet(table).used(), graph(table, new["kind"], fits=(made,)), go_on, workspace.fits())
        return made, new, drawn
    return workspace, operations, make


def test_a_graph_shows_a_fitted_curve_a_new_curve_and_the_names_of_peaks(spectrum):
    _, _, make = spectrum
    made, new, drawn = make("curve", curve=CurveSettings("gaussian"), range="x", start=15.0, end=25.0)
    curve, = drawn["fits"]
    assert (new["kind"], curve["kind"], curve["analysis"], curve["dash"], curve["colors"][0], curve["labels"]) == ("scatter", "curve", made, "solid", "#111111", [])
    assert max(curve["y"]) == pytest.approx(20, abs=0.1) and (curve["x"][0], curve["x"][-1]) == (15, 25) and curve["parameters"][2]["name"] == "xc"
    _, new, drawn = make("peaks", signal=SIGNAL)
    names, = drawn["fits"]
    assert new["kind"] == "line" and names["x"] == [] and [round(label["value"]) for label in names["labels"]] == [20, 40]
    assert names["labels"][0]["y"] == pytest.approx(20, abs=0.1) and drawn["y_axis"]["high"] > 20.5
    fitted, = make("peaks", signal=replace(SIGNAL, shape="gaussian"))[2]["fits"]
    assert np.interp(20, fitted["x"], fitted["y"]) == pytest.approx(20, abs=0.1) and np.interp(30, fitted["x"], fitted["y"]) == pytest.approx(13, abs=0.1) and fitted["dash"] == "dashed"
    _, new, drawn = make("smooth", signal=SIGNAL)
    smooth, = drawn["fits"]
    assert max(smooth["y"]) == pytest.approx(8, abs=0.1) and smooth["dash"] == "solid" and drawn["y_axis"]["low"] <= 0 and new["styles"]["c2"]["color"] == "#8a93a3"


def test_the_results_of_fits_peaks_and_new_curves(spectrum):
    workspace, operations, make = spectrum
    def table_of(made):
        return [line.split("\t") for line in operations["copy_results"]({"analysis": made})["text"].splitlines()]
    names, values = table_of(make("curve", curve=CurveSettings("polynomial", 2))[0])
    assert names[:7] == ["Dataset", "b0 (V)", "b0 SE (V)", "b0 95 % ± (V)", "b1 (V/nm)", "b1 SE (V/nm)", "b1 95 % ± (V/nm)"] and len(names) == len(values) and names[-3:] == ["From X (nm)", "To X (nm)", "Excluded"]
    peaks = table_of(make("peaks", signal=SIGNAL)[0])
    assert peaks[0] == ["Dataset", "Peak", "Position (nm)", "Height (V)", "Width (nm)", "Area (V·nm)", "Share (%)"] and [row[:3] for row in peaks[1:]] == [["light", "1", "20"], ["light", "2", "40"]]
    assert table_of(make("peaks", signal=replace(SIGNAL, shape="gaussian"))[0])[0][2:5] == ["Position (nm)", "Position SE (nm)", "Height (V)"]
    curves = make("smooth", signal=SIGNAL)[0]
    made = workspace.sheet(operations["sheet_from_results"]({"analysis": curves})["table"])
    assert made.rows == 301 and [(column.name, column.unit, column.role) for column in made.record.columns] == [("shift", "nm", "X"), ("light", "V", "Y"), ("light, baseline", "V", "Y"), ("light, new curve", "V", "Y")]


def test_a_group_without_a_fit_has_an_empty_row(workspace_of):
    workspace = workspace_of("x,y,kind\n1,1,b\n" + "".join(f"{x},{x * x},c\n" for x in range(6)))
    table = workspace._now.sheets[0].record.id
    fit = workspace.add_analysis("Fit", AnalysisSettings("curve", table, ("c2",), group="c3", curve=CurveSettings("polynomial", 2)))
    text = AnalysisRequests(lambda: workspace, go_on).operations["copy_results"]({"analysis": fit})["text"]
    first, second = (line.split("\t") for line in text.splitlines()[1:])
    assert first[0] == "b" and set(first[1:-1]) == {""} and float(second[7]) == pytest.approx(1)


def test_no_results_make_no_file(work, tmp_path):
    workspace, table, fit, operations = work
    workspace.change_analysis(fit, "Stiffness", AnalysisSettings("line", table, ("c2",), range="rows", start=1, end=2))
    with pytest.raises(Problem, match="no results yet"):
        operations["save_results"]({"analysis": fit, "path": str(tmp_path / "results.csv")})
    assert list(tmp_path.glob("*results*")) == []


def test_the_dates_of_highest_values(workspace_of):
    workspace = workspace_of("day,y\n2026-12-30,1\n2026-12-31,5\n2027-01-01,2\n")
    table = workspace._now.sheets[0].record.id
    top = workspace.add_analysis("Top", AnalysisSettings("highest", table, ("c2",)))
    operations = AnalysisRequests(lambda: workspace, go_on).operations
    assert operations["copy_results"]({"analysis": top})["text"].splitlines()[1].split("\t")[:3] == ["y", "5", "2026-12-31"]
    made = workspace.sheet(operations["sheet_from_results"]({"analysis": top})["table"])
    assert made.record.columns[2].kind == "date"


def test_the_final_figure_has_the_line_and_the_crossed_points(work):
    workspace, table, fit, _ = work
    workspace.change(excluded(workspace.sheet(table), 5))
    made = workspace.add_graph("Pull", graph(table, fits=(fit,), y_axis=AxisSettings(low=0, high=40)))

    def pixels():
        plot = {"left": 15, "top": 5, "width": 100, "height": 70}
        nothing = {"ends": [], "color": "#111111", "width": 0.2}
        marks = {"panels": [{"place": 0, "plot": plot, "bar_width": 1, "grid": nothing, "frame": nothing, "marks": nothing, "legend": None, "texts": []}], "texts": []}
        answer = FigureRequests(lambda: workspace, go_on, lambda *_: None).operations["final_figure"]({"figure": made, "width": 0, "marks": marks, "dpi": 300, "transparent": False})
        return np.asarray(Image.open(io.BytesIO(base64.b64decode(answer["picture"]))))

    def gray(picture):
        return int((np.abs(picture.astype(int) - (0x7C, 0x85, 0x94)).max(axis=2) < 12).sum())

    full = pixels()
    assert gray(full) > 5
    settings = workspace.graph(made).settings
    workspace.change_graph(made, "Pull", replace(settings, excluded=False))
    plain_picture = pixels()
    assert gray(plain_picture) == 0
    workspace.change_graph(made, "Pull", replace(settings, excluded=False, fits=()))
    assert (pixels() != 255).any(axis=2).sum() < (plain_picture != 255).any(axis=2).sum() - 100
