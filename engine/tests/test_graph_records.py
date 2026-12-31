import json
from dataclasses import asdict, replace

import pytest

from inkscope.graph_records import GraphSettings, new_style, read_settings, with_changes, with_styles
from inkscope.importing import import_files
from inkscope.problems import Problem
from inkscope.project import Project
from inkscope.records import ProjectState
from inkscope.workspace import Workspace

TABLE = "0123456789ab"
PLAIN = GraphSettings("line", TABLE, "c1", ("c2",))


@pytest.fixture
def workspace(tmp_path):
    (tmp_path / "small.csv").write_text("x (s),force (N)\n1,30\n2,32\n")
    project = Project.create(tmp_path, "Small")
    import_files(project, [{"path": str(tmp_path / "small.csv")}], lambda _: None, lambda: False)
    yield Workspace(project)
    project.close()


def settings_for(workspace, **changes):
    return replace(PLAIN, table=workspace.describe()["tables"][0]["id"], **changes)


def test_settings_survive_json():
    settings = with_styles(replace(PLAIN, bands=(("c2", "=a b"),), legend_at=(0.5, 1)), ["c2", "=a b"])
    assert read_settings(json.loads(json.dumps(asdict(settings)))) == settings


@pytest.mark.parametrize("changes", [
    {"kind": "pie"}, {"table": "../../x"}, {"x": "c0"}, {"ys": ["c2", "c2"]}, {"ys": [f"c{i}" for i in range(1, 52)]}, {"secret": 1}, {"bins": 1}, {"bins": True},
    {"errors": {"show": "error"}}, {"errors": {"show": None}}, {"x_axis": {"low": 5, "high": 5}}, {"x_axis": {"log": True, "low": 0}}, {"x_axis": {"step": -1}},
    {"y_axis": {"low": float("nan")}}, {"page": {"width": 10}}, {"page": {"font": "url(x)"}}, {"bands": [["c2", "c2"]]}, {"legend_at": [2, 0]},
    {"styles": {"c2": {"color": "red"}}}, {"styles": {"x": asdict(new_style([]))}}, {"notes": [{"x": 0, "y": 0}]},
])
def test_wrong_settings_are_refused(changes):
    with pytest.raises(Problem):
        with_changes(PLAIN, changes)


def test_an_unknown_kind_of_error_bar_says_what_is_possible():
    with pytest.raises(Problem, match="standard deviation, standard error or 95%"):
        with_changes(PLAIN, {"errors": {"show": "deviation"}})


@pytest.mark.parametrize("kind", ["column", "histogram"])
def test_columns_start_at_zero(kind):
    with pytest.raises(Problem, match="start at zero"):
        with_changes(PLAIN, {"kind": kind, "y_axis": {"low": 10}})


def test_a_change_keeps_everything_else():
    before = with_styles(replace(PLAIN, grid=True), ["c2"])
    after = with_changes(before, {"styles": {"c2": {"width": 3}}, "x_axis": {"title": "Time"}})
    assert after == replace(before, styles={"c2": replace(before.styles["c2"], width=3)}, x_axis=replace(before.x_axis, title="Time"))


def test_curves_keep_their_colors():
    before = with_styles(PLAIN, ["c2", "c3"])
    after = with_styles(before, ["c4", "c3"])
    assert after.styles["c3"] == before.styles["c3"] and len({style.color for style in after.styles.values()}) == 3
    many = with_styles(PLAIN, [f"c{i}" for i in range(1, 41)])
    assert len({(style.color, style.shape) for style in many.styles.values()}) == 40


def test_graphs_are_saved_and_undone(workspace):
    made = workspace.add_graph("  Force ", settings_for(workspace))
    workspace.change_graph(made, "Force", settings_for(workspace, grid=True), False)
    assert workspace.undo() == ("", made) and not workspace.graph(made).settings.grid
    assert workspace.redo() == ("", made) and workspace.graph(made).settings.grid
    workspace.save()
    folder = workspace.project.folder
    workspace.project.close()
    workspace.project = Project.open(folder)
    again = Workspace(workspace.project)
    assert again.graph(made).name == "Force" and again.graph(made).settings.grid
    again.remove_graph(made)
    assert again.describe()["graphs"] == [] and again.undo() == ("", "") and again.describe()["graphs"][0]["name"] == "Force"


def test_typing_is_one_step(workspace):
    made = workspace.add_graph("G", settings_for(workspace))
    for title in ("T", "Ti", "Tim"):
        workspace.change_graph(made, "G", with_changes(workspace.graph(made).settings, {"x_axis": {"title": title}}), True)
    workspace.undo()
    assert workspace.graph(made).settings.x_axis.title is None
    workspace.change_graph(made, "G", settings_for(workspace, grid=True), True)  # Never joined to a step before the undo
    workspace.undo()
    assert not workspace.graph(made).settings.grid


def test_names_and_columns_of_graphs_are_checked(workspace):
    made = workspace.add_graph("G", settings_for(workspace))
    for name in ("G", " ", "a" * 201):
        with pytest.raises(Problem):
            workspace.add_graph(name, settings_for(workspace))
    with pytest.raises(Problem, match="not in the table"):
        workspace.change_graph(made, "G", settings_for(workspace, ys=("c9",)), False)
    with pytest.raises(Problem, match="“G” uses this column"):
        workspace.refuse_if_drawn(workspace.graph(made).settings.table, "c2")


def test_projects_from_before_graphs_still_open(workspace):
    old = json.loads(json.dumps(workspace.project.state.to_json()))
    del old["graphs"]
    assert ProjectState.from_json(old).graphs == ()


def test_a_strange_graph_in_a_project_is_refused(workspace):
    workspace.add_graph("G", settings_for(workspace))
    workspace.save()
    for change in ({"kind": "pie"}, {"table": "ffffffffffff"}):
        state = json.loads(json.dumps(workspace.project.state.to_json()))
        state["graphs"][0]["settings"] |= change
        with pytest.raises(Problem, match="damaged"):
            ProjectState.from_json(state)
