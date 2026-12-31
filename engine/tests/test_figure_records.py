import json
from dataclasses import replace

import pytest

from conftest import go_on, panels_of
from inkscope.figure_records import (
    FigureSettings,
    Panel,
    panel_settings,
    with_figure_changes,
    with_panel_changes,
)
from inkscope.figure_requests import FigureRequests
from inkscope.graph_records import GraphSettings, Style
from inkscope.graph_requests import GraphRequests
from inkscope.problems import Problem
from inkscope.project import Project
from inkscope.records import ProjectState
from inkscope.workspace import Workspace

SMALL_CSV = "x (s),force (N),speed (m/s)\n1,10,2\n2,20,4\n"


def _add_graph(workspace: Workspace, name: str = "Force", **changes) -> str:
    table = workspace.describe()["tables"][0]["id"]
    base = GraphSettings("line", table, "c1", ("c2",), styles={"c2": Style("#2166d8", "circle")})
    return workspace.add_graph(name, replace(base, **changes))


def test_page_survives_save_close_and_open(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    graph = _add_graph(workspace)
    settings = FigureSettings(
        layout="four",
        width=120.0,
        panel_height=50.0,
        gap=6.0,
        font="Times New Roman",
        size=10.0,
        letters="(a)",
        colors="safe",
        align=False,
        share_x=True,
        caption="Measured force",
        panels=panels_of(Panel(graph, {"grid": True, "styles": {"c2": {"dash": "dashed"}}})),
    )
    page = workspace.add_figure("Figure 1", settings)
    expected = workspace.figure(page)
    workspace.save()
    folder = workspace.project.folder
    workspace.project.close()

    reopened = Project.open(folder)
    try:
        assert Workspace(reopened).figure(page) == expected
    finally:
        reopened.close()


def test_undo_and_redo_add_change_and_remove(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    requests = FigureRequests(lambda: workspace, go_on, lambda *_: None)

    added = requests.operations["add_figure"]({"name": "Page 1", "changes": {"width": 140}})["figure"]
    assert workspace.undo()["figure"] == ""
    assert workspace.describe()["figures"] == []
    assert workspace.redo()["figure"] == ""
    assert workspace.figure(added).name == "Page 1"

    requests.operations["change_figure"]({"figure": added, "changes": {"name": "Results", "width": 120}})
    assert workspace.undo()["figure"] == added
    assert workspace.figure(added).name == "Page 1"
    assert workspace.figure(added).settings.width == 140.0
    assert workspace.redo()["figure"] == added
    assert workspace.figure(added).name == "Results"
    assert workspace.figure(added).settings.width == 120.0

    requests.operations["remove_figure"]({"figure": added})
    assert workspace.describe()["figures"] == []
    assert workspace.undo()["figure"] == ""
    assert workspace.figure(added).name == "Results"
    assert workspace.redo()["figure"] == ""
    assert workspace.describe()["figures"] == []


def test_removing_graph_empties_its_panels_and_undo_restores_both(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    first = _add_graph(workspace, "First")
    second = _add_graph(workspace, "Second", ys=("c3",))
    page = workspace.add_figure(
        "Page 1",
        FigureSettings(panels=panels_of(Panel(first, {"grid": True}), Panel(second), Panel(first))),
    )

    workspace.remove_graph(first)
    assert first not in workspace.graphs_by_id()
    panels = workspace.figure(page).settings.panels
    assert panels[0] == Panel()
    assert panels[1] == Panel(second)
    assert panels[2] == Panel()

    workspace.undo()
    assert first in workspace.graphs_by_id()
    restored = workspace.figure(page).settings.panels
    assert restored[0] == Panel(first, {"grid": True})
    assert restored[1] == Panel(second)
    assert restored[2] == Panel(first)


def test_graph_change_that_breaks_panel_resets_panel_with_note(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    graph = _add_graph(workspace)
    page = workspace.add_figure("Page 1", FigureSettings(panels=panels_of(Panel(graph, {"y_axis": {"low": 10}}))))
    graph_requests = GraphRequests(lambda: workspace, go_on)

    result = graph_requests.operations["change_graph"]({"graph": graph, "changes": {"y_axis": {"high": 5}}})
    assert "Page 1" in result["note"]
    assert "looks like the graph again" in result["note"]
    assert workspace.figure(page).settings.panels[0] == Panel(graph)


def test_switching_graph_to_histogram_resets_panel_kind_change(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    graph = _add_graph(workspace)
    page = workspace.add_figure("Page 1", FigureSettings(panels=panels_of(Panel(graph, {"kind": "scatter"}))))
    table = workspace.graph(graph).settings.table

    note = workspace.change_graph(graph, "Force", GraphSettings("histogram", table, ys=("c2",)))
    assert "Page 1" in note
    assert workspace.figure(page).settings.panels[0] == Panel(graph)

    workspace.save()
    folder = workspace.project.folder
    workspace.project.close()
    reopened = Project.open(folder)
    try:
        assert Workspace(reopened).figure(page).settings.panels[0] == Panel(graph)
    finally:
        reopened.close()


def test_panel_changes_never_change_the_graph(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    graph = _add_graph(workspace, grid=False, connect="straight")
    before = workspace.graph(graph)
    page = workspace.add_figure("Page 1", FigureSettings(panels=panels_of(Panel(graph))))
    requests = FigureRequests(lambda: workspace, go_on, lambda *_: None)

    requests.operations["change_panel"](
        {"figure": page, "place": 0, "changes": {"grid": True, "connect": "step", "styles": {"c2": {"dash": "dotted"}}}},
    )
    assert workspace.graph(graph) == before
    effective = panel_settings(workspace.figure(page).settings.panels[0], workspace.graph(graph))
    assert effective.grid is True
    assert effective.connect == "step"
    assert effective.styles["c2"].dash == "dotted"


def test_none_forgets_all_changes_of_a_panel(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    graph = _add_graph(workspace)
    page = workspace.add_figure("Page 1", FigureSettings(panels=panels_of(Panel(graph, {"grid": True, "connect": "step"}))))
    requests = FigureRequests(lambda: workspace, go_on, lambda *_: None)

    requests.operations["change_panel"]({"figure": page, "place": 0, "changes": None})
    panel = workspace.figure(page).settings.panels[0]
    assert panel == Panel(graph)
    assert panel_settings(panel, workspace.graph(graph)) == workspace.graph(graph).settings


@pytest.mark.parametrize("changes", [
    {"layout": "five"},
    {"width": 39},
    {"width": 301},
    {"panels": [{"graph": "", "changes": {}}] * 5},
    {"panels": [{"graph": "", "changes": {}}] * 7},
    {"panels": [{"graph": "ffffffffffff", "changes": {}}] + [{"graph": "", "changes": {}}] * 5},
    {"panels": [{"graph": "", "changes": {"grid": True}}] + [{"graph": "", "changes": {}}] * 5},
])
def test_bad_figure_settings_are_refused(workspace_of, changes):
    workspace = workspace_of(SMALL_CSV)
    _add_graph(workspace)
    with pytest.raises(Problem):
        with_figure_changes(FigureSettings(), changes, workspace.graphs_by_id())


@pytest.mark.parametrize("changes", [
    {"table": "0123456789ab"},
    {"page": {"width": 100}},
    {"kind": "column"},
])
def test_bad_panel_changes_are_refused(workspace_of, changes):
    workspace = workspace_of(SMALL_CSV)
    graph = _add_graph(workspace)
    settings = FigureSettings(panels=panels_of(Panel(graph)))
    with pytest.raises(Problem):
        with_panel_changes(settings, 0, changes, workspace.graphs_by_id())


def test_changing_empty_panel_is_refused(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    _add_graph(workspace)
    with pytest.raises(Problem):
        with_panel_changes(FigureSettings(), 0, {"grid": True}, workspace.graphs_by_id())


def test_duplicate_page_name_is_refused(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    workspace.add_figure("Page 1", FigureSettings())
    second = workspace.add_figure("Page 2", FigureSettings())
    with pytest.raises(Problem):
        workspace.add_figure("Page 1", FigureSettings())
    with pytest.raises(Problem):
        workspace.change_figure(second, "Page 1", FigureSettings())


def test_format_2_project_without_figures_still_opens(workspace_of):
    workspace = workspace_of(SMALL_CSV)
    workspace.save()
    folder = workspace.project.folder
    version_path = folder / "history" / f"{workspace.project.number:06}.json"
    workspace.project.close()

    manifest = json.loads((folder / "project.json").read_text(encoding="utf-8"))
    manifest["format"] = 2
    (folder / "project.json").write_text(json.dumps(manifest), encoding="utf-8")

    version = json.loads(version_path.read_text(encoding="utf-8"))
    version["format"] = 2
    del version["state"]["figures"]
    version_path.write_text(json.dumps(version), encoding="utf-8")
    assert ProjectState.from_json(version["state"]).figures == ()

    reopened = Project.open(folder)
    try:
        assert reopened.state.figures == ()
        assert Workspace(reopened).describe()["figures"] == []
    finally:
        reopened.close()
