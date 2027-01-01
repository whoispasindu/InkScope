"""Projects that older versions themselves saved open in this version, with the same numbers and the same graphs."""
import json
import shutil

import pytest
from conftest import FIXTURES, go_on

from inkscope.analysis_run import run_analysis
from inkscope.figure_requests import FigureRequests
from inkscope.graph_drawing import draw
from inkscope.project import Project
from inkscope.sheet_requests import SheetRequests
from inkscope.workspace import Workspace

PROJECTS = FIXTURES / "projects"
EXPECTED = {version: json.loads((PROJECTS / version / "expected.json").read_text("utf-8")) for version in ("0.1.0", "0.2.0")}


@pytest.fixture(params=EXPECTED)
def version(request):
    return request.param


@pytest.fixture
def expected(version):
    return EXPECTED[version]


@pytest.fixture
def old(tmp_path, version):
    folder = tmp_path / "Old"
    shutil.copytree(PROJECTS / version / "project", folder)
    project = Project.open(folder)
    yield Workspace(project)
    project.close()


def same(now, before):
    """Everything that the old version wrote is still there. This version may say more."""
    if isinstance(before, dict):
        return all(key in now and (key == "steps" or same(now[key], value)) for key, value in before.items())  # How many steps a fit needs depends on the processor. Its numbers do not.
    if isinstance(before, list):
        return len(now) == len(before) and all(map(same, now, before))
    return now == (pytest.approx(before, rel=1e-6, abs=1e-9) if isinstance(before, float) else before)  # A fit ends a little differently on each system.


def as_sent(answer):
    return json.loads(json.dumps(answer))


def test_every_cell_edit_and_formula_is_the_same(old, expected):
    table = old.describe()["tables"][0]["id"]
    rows = SheetRequests(lambda: old, go_on).operations["read_rows"]({"table": table, "start": 0, "count": 20, "columns": list(expected["rows"]["cells"])})
    assert same(as_sent(rows), expected["rows"])


def test_every_graph_is_the_same(old, expected):
    graphs = {graph.name: graph.settings for graph in old.graphs_by_id().values()}
    assert list(graphs) == list(expected["graphs"])
    for name, settings in graphs.items():
        assert same(as_sent(draw(old.sheet(settings.table).used(), settings, go_on, old.fits())), expected["graphs"][name]), name


@pytest.mark.parametrize("version", ["0.2.0"])  # 0.1.0 had no reports.
def test_every_report_is_the_same(old, expected):
    reports = {report["name"]: report for report in old.describe()["analyses"]}
    assert list(reports) == list(expected["reports"])
    for name, report in reports.items():
        settings = old.analysis(report["id"]).settings
        assert same(as_sent(run_analysis(old.sheet(settings.table), settings, go_on)), expected["reports"][name]), name


def test_a_page_keeps_its_own_changes_and_can_be_drawn(old, expected):
    assert same(as_sent(old.describe()["figures"]), expected["pages"])
    page = old.describe()["figures"][0]["id"]
    drawn = FigureRequests(lambda: old, go_on, lambda *_: None).operations["draw_figure"]({"figure": page, "width": 0})
    assert [panel["problem"] for panel in drawn["panels"]] == [""] * 4


def test_it_can_be_changed_saved_and_opened_again(old, expected):
    table = old.describe()["tables"][0]["id"]
    SheetRequests(lambda: old, go_on).operations["set_cell"]({"table": table, "row": 1, "column": "c2", "text": "9"})
    old.save()
    folder = old.project.folder
    old.project.close()
    again = Project.open(folder)
    try:
        assert len(Workspace(again).graphs_by_id()) == len(expected["graphs"])
    finally:
        again.close()
