"""Opens a project after someone changed every single value in it. Each time it opens and works, or gives a plain sentence."""
import copy
import json
import shutil
from dataclasses import asdict, replace

import pytest

from conftest import go_on, panels_of
from inkscope.analysis_records import AnalysisSettings, read_analysis_settings
from inkscope.analysis_run import run_analysis
from inkscope.figure_records import FigureSettings, Panel
from inkscope.figure_requests import FigureRequests
from inkscope.fit_settings import CurveSettings, Knot, ParameterSettings, Place, SignalSettings
from inkscope.graph_records import GraphSettings, Note
from inkscope.importing import import_files
from inkscope.library_records import Collection, Library, LibraryItem
from inkscope.problems import Problem
from inkscope.project import LOCK, MANIFEST, Project, _check_tables
from inkscope.records import ProjectState
from inkscope.safe_files import plain_json
from inkscope.sheet_requests import SheetRequests
from inkscope.workspace import Workspace

STRANGE = {
    "nothing": None, "yes": True, "zero": 0, "minus one": -1, "huge": 1e308, "huge whole number": 2**70, "no number": float("nan"),
    "infinite": float("inf"), "empty text": "", "path": "../../../x", "half a letter": "\ud800", "long text": "x" * 20_000, "object": {},
}


@pytest.fixture(scope="module")
def rich(tmp_path_factory):
    """A project that uses everything: a formula, an edit, all kinds of graphs, pages with their own changes, and references."""
    folder = tmp_path_factory.mktemp("hostile")
    source = folder / "data.csv"
    source.write_text("time (s),force (N),gel,error\n" + "".join(f"{i},{i * 2.5},{'AB'[i % 2]},0.5\n" for i in range(12)), "utf-8")
    project = Project.create(folder, "Rich")
    import_files(project, [{"path": str(source)}], lambda _: None, go_on)
    work = Workspace(project)
    table = work.describe()["tables"][0]["id"]
    ask = SheetRequests(lambda: work, go_on).operations
    ask["add_column"]({"table": table, "name": "double", "kind": "number", "formula": "B * 2"})
    ask["set_cell"]({"table": table, "row": 1, "column": "c2", "text": "7"})
    base = GraphSettings("both", table, "c1", ("c2", "c4"), notes=(Note(10, 10, "Peak ^2"),))
    line = work.add_graph("Line", base)
    column = work.add_graph("Columns", GraphSettings("column", table, group="c3", ys=("c2",)))
    bars = work.add_graph("Bars", GraphSettings("histogram", table, ys=("c2",)))
    drawn = FigureRequests(lambda: work, go_on, lambda *_: None).operations["draw_figure"]({"figure": line, "width": 0})
    style = drawn["panels"][0]["settings"]["styles"]["c2"]
    changes = {"grid": True, "x_axis": {"low": 1.0}, "styles": {"c2": {**style, "dash": "dashed"}}}
    work.add_figure("Page", FigureSettings(layout="four", caption="Text", panels=panels_of(Panel(line, changes), Panel(column), Panel(bars))))
    work.change_library(Library((LibraryItem("a1b2c3d4e5f6", "Sun2012", "article", {"title": "Tough gels"}, collections=("0123456789ab",)),), (Collection("0123456789ab", "Gels"),)))
    work.save()
    yield project
    project.close()


def _places(value, path=()):
    """The way to every value, and to every list and object, of the saved project"""
    yield path
    items = value.items() if isinstance(value, dict) else enumerate(value) if isinstance(value, list) else ()
    for key, item in items:
        yield from _places(item, (*path, key))


def _changed(state, path, value):
    state = copy.deepcopy(state)
    if not path:
        return value
    place = state
    for key in path[:-1]:
        place = place[key]
    place[path[-1]] = value
    return state


def _use(project, state):
    """What the app asks for when a project opens, and what is saved after the next change"""
    _check_tables(project.folder, state)
    project._version = replace(project._version, state=state)
    work = Workspace(project)
    figures = FigureRequests(lambda: work, go_on, lambda *_: None).operations
    sheets = SheetRequests(lambda: work, go_on).operations
    answers = [work.describe()]
    for item in (*state.graphs, *state.figures):
        answers.append(figures["draw_figure"]({"figure": item.id, "width": 0}))
    for table in state.tables:
        columns = [column.id for column in table.columns]
        answers.append(sheets["read_rows"]({"table": table.id, "start": 0, "count": 50, "columns": columns}))
        sheets["set_view"]({"table": table.id, "sort": {"column": "c1", "descending": True}, "filter": None})
    json.dumps(answers, allow_nan=False)
    json.dumps(state.to_json(), ensure_ascii=False, allow_nan=False).encode("utf-8")


def _try(project, state) -> str:
    try:
        read = plain_json(json.dumps(state).encode())
    except ValueError:  # `read_json` makes a plain sentence of it.
        return "damaged"
    try:
        _use(project, ProjectState.from_json(read))
        return "opened"
    except Problem as problem:
        return str(problem)


@pytest.mark.parametrize("name", STRANGE)
def test_every_value_can_be_strange(rich, name):
    good = rich.state
    saved = json.loads(json.dumps(good.to_json()))
    try:
        for path in _places(saved):
            assert _try(rich, _changed(saved, path, STRANGE[name])), path
    finally:
        rich._version = replace(rich._version, state=good)


@pytest.mark.parametrize("name", STRANGE)
def test_every_value_of_an_analysis_can_be_strange(rich, name):
    sheet = Workspace(rich).sheet(rich.state.tables[0].id)
    parameters = (ParameterSettings("A", 2.0, 0.0, 90.0), ParameterSettings("b", 1.0, fixed=True))
    clicked = SignalSettings("polynomial", 5, 2, "points", knots=(Knot("c2", 1.0, 2.0),), apart=1.0, shape="gaussian", added=(Place("c2", 5.0),), removed=(Place("c2", 9.0),))
    for settings in (
        AnalysisSettings("curve", sheet.record.id, ("c2",), "c1", range="x", start=1.0, end=9.0, curve=CurveSettings("own", 3, "A*x+b", "same", parameters)),
        AnalysisSettings("peaks", sheet.record.id, ("c2",), "c1", signal=clicked), AnalysisSettings("smooth", sheet.record.id, ("c2",), "c1", signal=clicked),
    ):
        saved = json.loads(json.dumps(asdict(settings)))
        for path in _places(saved):
            try:
                read = read_analysis_settings(plain_json(json.dumps(_changed(saved, path, STRANGE[name])).encode()))
                if read.table == sheet.record.id and read.columns() <= set(sheet.columns):
                    json.dumps(run_analysis(sheet, read, go_on), allow_nan=False)
            except (Problem, ValueError) as problem:  # `read_json` makes a plain sentence of a ValueError.
                assert str(problem), path


DAMAGE = {
    "empty": lambda data: b"",
    "cut": lambda data: data[: len(data) // 2],
    "without its end": lambda data: data[:-9],
    "other bytes in the middle": lambda data: data[: len(data) // 2] + bytes(16) + data[len(data) // 2 + 16 :],
    "something else": lambda data: b"PK\3\4" + bytes(200),
}


def _files(folder):
    return {path: path.read_bytes() for path in folder.rglob("*") if path.is_file() and path.name != LOCK}


@pytest.mark.parametrize("damage", DAMAGE.values(), ids=DAMAGE.keys())
def test_every_file_can_be_damaged(rich, tmp_path, damage):
    folder = tmp_path / "Copy"
    shutil.copytree(rich.folder, folder, ignore=shutil.ignore_patterns(LOCK))
    good, manifest = _files(folder), folder / MANIFEST
    for file in good:
        file.write_bytes(damage(good[file]))
        damaged = _files(folder)
        for recover in (False, True):
            try:
                project = Project.open(folder, recover)
            except Problem:
                continue
            try:
                _use(project, project.state)
            except Problem:
                pass
            finally:
                project.close()
        # Recovering chooses the version to open, which is written in the manifest. Everything else stays as it was.
        assert _files(folder) | {manifest: b""} == damaged | {manifest: b""}, file
        file.write_bytes(good[file])
        manifest.write_bytes(good[manifest])
    project = Project.open(folder)
    assert project.state == rich.state
    project.close()


def test_a_project_of_release_0_3_has_an_empty_library(rich, tmp_path):
    folder = tmp_path / "Older"
    shutil.copytree(rich.folder, folder, ignore=shutil.ignore_patterns(LOCK))
    for file in (folder / MANIFEST, *(folder / "history").glob("*.json")):
        saved = json.loads(file.read_text("utf-8")) | {"format": 6}
        for state in (saved, saved.get("state")):
            if isinstance(state, dict):
                state.pop("library", None)
        file.write_text(json.dumps(saved), "utf-8")
    shutil.rmtree(folder / "data" / "library")
    project = Project.open(folder)
    work = Workspace(project)
    assert work.library.items == () and len(work.describe()["graphs"]) == 3
    work.change_library(Library(collections=(Collection("0123456789ab", "Gels"),)))
    work.save()
    project.close()
    project = Project.open(folder)
    assert Workspace(project).library.collections[0].name == "Gels"
    project.close()
