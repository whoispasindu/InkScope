"""Analyses in a project: saving, undo, older projects, strangers, and running one on another table."""
import json
from dataclasses import asdict, replace

import pytest

from inkscope.analysis_records import AnalysisSettings, read_analysis_settings, with_analysis_changes
from inkscope.exclusions import exclude
from inkscope.fit_settings import CurveSettings, Knot, ParameterSettings, Place, SignalSettings
from inkscope.problems import Problem
from inkscope.records import ProjectState
from inkscope.sheet_matching import on_other_sheet
from inkscope.workspace import Workspace

PLAIN = AnalysisSettings("line", "0123456789ab", ("c2",))
ONE, TWO = "strain (%),stress (kPa)\n0,1\n10,3\n20,4\n", "strain (%),load (N),stress (MPa)\n0,1,2\n10,3,2\n20,5,1\n"


def made(workspace, table=0, **changes):
    return replace(PLAIN, table=workspace._now.sheets[table].record.id, **changes)


def test_settings_survive_json():
    settings = replace(PLAIN, kind="area", range="x", start=1.5, end=9, percent=True, gap="join", decimals=3)
    assert read_analysis_settings(json.loads(json.dumps(asdict(settings)))) == settings
    curve = CurveSettings("own", 4, "A*x^b", "counts", (ParameterSettings("A", 1.5, 0, None), ParameterSettings("b", 2, fixed=True)))
    signal = SignalSettings("polynomial", 9, 3, "points", 8, (Knot("c2", 1, 2),), "down", 2.5, 4, "gaussian", (Place("=a", 3),), (Place("c2", 4),))
    settings = replace(PLAIN, kind="curve", curve=curve, signal=signal)
    assert read_analysis_settings(json.loads(json.dumps(asdict(settings)))) == settings


def test_a_change_of_one_part_keeps_the_others():
    settings = with_analysis_changes(PLAIN, {"kind": "peaks", "signal": {"baseline": "auto", "added": [{"curve": "c2", "x": 5}]}})
    settings = with_analysis_changes(settings, {"signal": {"width": 21}, "curve": {"order": 5}})
    assert (settings.signal.baseline, settings.signal.width, settings.signal.added, settings.curve.order, settings.curve.function) == ("auto", 21, (Place("c2", 5),), 5, "gaussian")


@pytest.mark.parametrize(("part", "changes", "message"), [
    ("curve", {"function": "eval"}, ""), ("curve", {"order": 7}, ""), ("curve", {"order": True}, ""), ("curve", {"equation": "x" * 1001}, ""), ("curve", {"weights": "none"}, ""), ("curve", {"more": 1}, ""),
    ("curve", {"parameters": [{"name": "A"}]}, ""), ("curve", {"parameters": [asdict(ParameterSettings("A", 1)), asdict(ParameterSettings("A", 2))]}, ""),
    ("curve", {"parameters": [asdict(ParameterSettings("__class__", 1))]}, ""), ("curve", {"parameters": [asdict(ParameterSettings("A", float("inf")))]}, ""),
    ("curve", {"parameters": [asdict(ParameterSettings("A", low=2, high=2))]}, "At least"), ("curve", {"parameters": [asdict(ParameterSettings("A", fixed=True))]}, "needs a value"),
    ("signal", {"smoothing": "strong"}, ""), ("signal", {"width": 10}, "odd"), ("signal", {"width": 203}, ""), ("signal", {"smoothing": "polynomial", "width": 5, "order": 4}, "at least 7 points"),
    ("signal", {"stiffness": 10}, ""), ("signal", {"least": 0}, "above 0"), ("signal", {"least": 101}, ""), ("signal", {"apart": -1}, ""), ("signal", {"knots": [{"curve": "c2", "x": 1}]}, ""),
    ("signal", {"added": [{"curve": "../x", "x": 1}]}, ""), ("signal", {"removed": [{"curve": "c2", "x": 1}] * 501}, ""), ("signal", {"direction": "left"}, ""), ("signal", {"shape": "voigt"}, ""),
])
def test_wrong_settings_of_fits_and_signals_are_refused(part, changes, message):
    with pytest.raises(Problem, match=message or "cannot be read"):
        with_analysis_changes(PLAIN, {part: changes})


@pytest.mark.parametrize("changes", [
    {"kind": "magic"}, {"table": "../../x"}, {"ys": []}, {"ys": ["c0"]}, {"ys": ["c2", "c2"]}, {"x": "c2"}, {"x": None}, {"group": "=a"}, {"ys": ["c2", "c3"], "group": "c1"},
    {"range": "y"}, {"range": "x", "start": 2, "end": 2}, {"range": "rows", "start": 0, "end": 3}, {"range": "rows", "start": 1.5, "end": 3}, {"range": "rows", "start": 4, "end": 3},
    {"start": float("nan")}, {"end": True}, {"percent": 1}, {"gap": "guess"}, {"decimals": 11}, {"decimals": 1.0}, {"secret": 1}, {"ys": [f"c{i}" for i in range(1, 60)]},
])
def test_wrong_settings_are_refused(changes):
    with pytest.raises(Problem):
        with_analysis_changes(PLAIN, changes)


def test_add_change_undo_and_open_again(workspace_of):
    workspace = workspace_of(ONE)
    first = workspace.add_analysis("Stiffness", made(workspace))
    with pytest.raises(Problem, match="Another analysis"):
        workspace.add_analysis("Stiffness", made(workspace))
    workspace.change_analysis(first, "Slope", made(workspace, range="x", start=0, end=10))
    assert workspace.undo()["analysis"] == first and workspace.analysis(first).name == "Stiffness"
    assert workspace.redo()["analysis"] == first
    sheet = workspace._now.sheets[0]
    workspace.change(exclude(sheet, [{"row": 2, "column": "c2"}], "It slipped"))
    workspace.save()
    again = Workspace(workspace.project)
    again._now = again._load(workspace.project._version.state)
    assert again.describe()["analyses"] == workspace.describe()["analyses"] and again.describe()["analyses"][0]["name"] == "Slope"
    assert again.describe()["tables"][0]["excluded"] == 1 and again._now.sheets[0].record.exclusions[0].reason == "It slipped"
    workspace.undo()
    assert workspace.describe()["tables"][0]["excluded"] == 0
    workspace.remove_analysis(first)
    assert workspace.describe()["analyses"] == [] and workspace.undo()["analysis"] == "" and workspace.analysis(first)


def test_a_used_column_cannot_go_away(workspace_of):
    workspace = workspace_of(ONE)
    workspace.add_analysis("Stiffness", made(workspace))
    with pytest.raises(Problem, match="The analysis “Stiffness” uses this column"):
        workspace.refuse_if_used(workspace._now.sheets[0].record.id, "c2")
    with pytest.raises(Problem, match="not in the table"):
        workspace.add_analysis("Other", made(workspace, ys=("c7",)))


def test_an_older_project_has_no_analyses(workspace_of):
    state = json.loads(json.dumps(workspace_of(ONE)._now.sheets and workspace_of(ONE).project.state.to_json()))
    del state["analyses"]
    for table in state["tables"]:
        del table["exclusions"]
    assert ProjectState.from_json(state).analyses == () and ProjectState.from_json(state).tables[0].exclusions == ()


@pytest.mark.parametrize("wrong", [
    {"column": "c9"}, {"row": 0}, {"row": 4}, {"row": 1.0}, {"reason": ""}, {"reason": "x" * 201}, {"reason": None}, {"more": 1},
])
def test_excluded_values_of_a_stranger(workspace_of, wrong):
    state = json.loads(json.dumps(workspace_of(ONE).project.state.to_json()))
    good = {"column": "c2", "row": 1, "reason": "Bad"}
    state["tables"][0]["exclusions"] = [good]
    assert ProjectState.from_json(state).tables[0].exclusions[0].row == 1
    state["tables"][0]["exclusions"] = [good | wrong]
    with pytest.raises(Problem, match="damaged"):
        ProjectState.from_json(state)
    state["tables"][0]["exclusions"] = [good, good]
    with pytest.raises(Problem, match="damaged"):
        ProjectState.from_json(state)


def test_analyses_of_a_stranger(workspace_of):
    workspace = workspace_of(ONE)
    workspace.add_analysis("Stiffness", made(workspace))
    workspace.save()
    state = json.loads(json.dumps(workspace.project.state.to_json()))
    for change in ({"settings": {}}, {"id": "../x"}, {"name": ""}, {"settings": state["analyses"][0]["settings"] | {"table": "0" * 12}}):
        with pytest.raises(Problem, match="damaged"):
            ProjectState.from_json(state | {"analyses": [state["analyses"][0] | change]})
    with pytest.raises(Problem, match="same ID"):
        ProjectState.from_json(state | {"analyses": state["analyses"] * 2})


def test_an_analysis_of_release_0_1_has_the_normal_fit_settings(workspace_of):
    workspace = workspace_of(ONE)
    workspace.add_analysis("Stiffness", made(workspace))
    workspace.save()
    state = json.loads(json.dumps(workspace.project.state.to_json()))
    settings = state["analyses"][0]["settings"]
    del settings["curve"], settings["signal"]
    assert ProjectState.from_json(state).analyses[0].settings == made(workspace)
    settings["curve"] = asdict(CurveSettings())
    with pytest.raises(Problem, match="damaged"):
        ProjectState.from_json(state)


def test_another_table_by_name_and_by_place(workspace_of):
    workspace = workspace_of(ONE, TWO, "a,b\n1,2\n", "a,name\n1,x\n")
    one, two, plain, text = workspace._now.sheets
    moved, notes = on_other_sheet(made(workspace, percent=True, range="x", end=10.0), one, two)
    assert (moved.table, moved.ys, moved.percent, moved.end) == (two.record.id, ("c3",), True, 10)
    assert notes == ["“stress” is in MPa, but “stress” is in kPa."]
    clicked = SignalSettings(knots=(Knot("c2", 1, 2),), added=(Place("c2", 3), Place("c9", 4)))
    assert on_other_sheet(made(workspace, signal=clicked), one, two)[0].signal == SignalSettings(knots=(Knot("c3", 1, 2),), added=(Place("c3", 3), Place("c9", 4)))
    moved, notes = on_other_sheet(made(workspace), one, plain)
    assert moved.ys == ("c2",) and len(notes) == 2, "other names, so the place counts, and both units are missing"
    with pytest.raises(Problem, match="no column like B, “stress”"):
        on_other_sheet(made(workspace), one, text)
