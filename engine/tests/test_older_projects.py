"""A project that version 0.1.0 itself saved opens in this version, with the same numbers and the same graphs."""
import json
import shutil

import pytest
from conftest import FIXTURES, go_on

from inkscope.figure_requests import FigureRequests
from inkscope.graph_drawing import draw
from inkscope.project import Project
from inkscope.sheet_requests import SheetRequests
from inkscope.workspace import Workspace

OLD = FIXTURES / "projects" / "0.1.0"
EXPECTED = json.loads((OLD / "expected.json").read_text("utf-8"))


@pytest.fixture
def old(tmp_path):
    folder = tmp_path / "Old"
    shutil.copytree(OLD / "project", folder)
    project = Project.open(folder)
    yield Workspace(project)
    project.close()


def same(now, before):
    """Everything that the old version wrote is still there. This version may say more."""
    if isinstance(before, dict):
        return all(key in now and same(now[key], value) for key, value in before.items())
    if isinstance(before, list):
        return len(now) == len(before) and all(map(same, now, before))
    return now == (pytest.approx(before, rel=1e-12) if isinstance(before, float) else before)


def test_every_cell_edit_and_formula_is_the_same(old):
    table = old.describe()["tables"][0]["id"]
    rows = SheetRequests(lambda: old, go_on).operations["read_rows"]({"table": table, "start": 0, "count": 20, "columns": list(EXPECTED["rows"]["cells"])})
    assert same(json.loads(json.dumps(rows)), EXPECTED["rows"])


@pytest.mark.parametrize("name", EXPECTED["graphs"])
def test_every_graph_is_the_same(old, name):
    graph = next(graph for graph in old.graphs_by_id().values() if graph.name == name)
    assert same(json.loads(json.dumps(draw(old.sheet(graph.settings.table), graph.settings, go_on))), EXPECTED["graphs"][name])


def test_a_page_keeps_its_own_changes_and_can_be_drawn(old):
    assert same(json.loads(json.dumps(old.describe()["figures"])), EXPECTED["pages"])
    page = old.describe()["figures"][0]["id"]
    drawn = FigureRequests(lambda: old, go_on, lambda *_: None).operations["draw_figure"]({"figure": page, "width": 0})
    assert [panel["problem"] for panel in drawn["panels"]] == [""] * 4


def test_it_can_be_changed_saved_and_opened_again(old):
    table = old.describe()["tables"][0]["id"]
    SheetRequests(lambda: old, go_on).operations["set_cell"]({"table": table, "row": 1, "column": "c2", "text": "9"})
    old.save()
    folder = old.project.folder
    old.project.close()
    again = Project.open(folder)
    try:
        assert len(Workspace(again).graphs_by_id()) == len(EXPECTED["graphs"])
    finally:
        again.close()
