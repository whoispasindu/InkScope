import csv
import io
from pathlib import Path

import pytest

from conftest import go_on
from inkscope.csv_files import figure_numbers, write_sheet
from inkscope.figure_drawing import FigureDrawer
from inkscope.figure_requests import FigureRequests
from inkscope.final_files import NewFile, check_names, save_files
from inkscope.graph_records import AxisSettings, GraphSettings
from inkscope.problems import Cancelled as StoppedByUser
from inkscope.problems import Problem
from inkscope.safe_files import place_new
from inkscope.view import Filter, Sort, make_view


def _save_request(folder: Path, graph_id: str, old: str) -> dict:
    return {
        "folder": str(folder),
        "dpi": 150,
        "transparent": False,
        "svg_text": True,
        "old": old,
        "figures": [{"name": "chart", "figure": graph_id, "width": 0, "kinds": ["pdf"], "marks": {"panels": [], "texts": []}}],
    }


@pytest.mark.parametrize("name", ["../a.pdf", "a/b.png", "CON.pdf", "a.exe", ".pdf"])
def test_check_names_refuses_bad_names(name):
    with pytest.raises(Problem):
        check_names([name])


def test_check_names_refuses_case_duplicates():
    with pytest.raises(Problem):
        check_names(["Figure.pdf", "figure.pdf"])


def test_old_files_ask_keep_and_replace(workspace_of, tmp_path):
    workspace = workspace_of("x,y\n1,2\n2,4\n")
    table = workspace.describe()["tables"][0]["id"]
    graph = workspace.add_graph("Chart", GraphSettings("line", table, "c1", ("c2",)))
    requests = FigureRequests(lambda: workspace, go_on, lambda *_: None)

    out = tmp_path / "export"
    out.mkdir()
    (out / "chart.pdf").write_bytes(b"old")
    (out / "other.pdf").write_bytes(b"untouched")

    asked = requests.operations["save_figures"](_save_request(out, graph, "ask"))
    assert asked == {"state": "old files", "names": ["chart.pdf"]}
    assert (out / "chart.pdf").read_bytes() == b"old"
    assert sorted(path.name for path in out.iterdir()) == ["chart.pdf", "other.pdf"]

    kept = requests.operations["save_figures"](_save_request(out, graph, "keep"))
    assert kept == {"state": "saved", "names": ["chart (2).pdf"]}
    assert (out / "chart.pdf").read_bytes() == b"old"
    assert (out / "chart (2).pdf").read_bytes().startswith(b"%PDF")

    replaced = requests.operations["save_figures"](_save_request(out, graph, "replace"))
    assert replaced == {"state": "saved", "names": ["chart.pdf"]}
    assert (out / "chart.pdf").read_bytes().startswith(b"%PDF")
    assert (out / "other.pdf").read_bytes() == b"untouched"


def test_missing_folder_returns_no_folder(workspace_of, tmp_path):
    workspace = workspace_of("x,y\n1,2\n2,4\n")
    table = workspace.describe()["tables"][0]["id"]
    graph = workspace.add_graph("Chart", GraphSettings("line", table, "c1", ("c2",)))
    requests = FigureRequests(lambda: workspace, go_on, lambda *_: None)

    missing = tmp_path / "gone"
    result = requests.operations["save_figures"](_save_request(missing, graph, "ask"))
    assert result == {"state": "no folder", "names": ["chart.pdf"]}
    assert not missing.exists()


def test_failing_file_leaves_no_part_file(tmp_path):
    def fail() -> bytes:
        raise Problem("could not draw")

    with pytest.raises(Problem, match="could not draw"):
        save_files(tmp_path, [NewFile("bad.pdf", fail)], "replace", lambda *_: None, go_on)
    assert list(tmp_path.glob("*.part")) == []
    assert not (tmp_path / "bad.pdf").exists()


def test_cancelling_stops_and_leaves_no_part_file(tmp_path):
    stop = False

    def first() -> bytes:
        nonlocal stop
        stop = True
        return b"first"

    def second() -> bytes:
        raise AssertionError("should not run after cancel")

    with pytest.raises(StoppedByUser):
        save_files(tmp_path, [NewFile("a.pdf", first), NewFile("b.pdf", second)], "replace", lambda *_: None, lambda: stop)
    assert (tmp_path / "a.pdf").read_bytes() == b"first"
    assert not (tmp_path / "b.pdf").exists()
    assert list(tmp_path.glob("*.part")) == []


def test_place_new_never_replaces_existing_file(tmp_path):
    source = tmp_path / "draft.part"
    taken = tmp_path / "taken.pdf"
    free = tmp_path / "free.pdf"
    source.write_bytes(b"new")
    taken.write_bytes(b"old")

    with pytest.raises(FileExistsError):
        place_new(source, taken)
    assert taken.read_bytes() == b"old"
    assert source.read_bytes() == b"new"

    place_new(source, free)
    assert free.read_bytes() == b"new"
    assert not source.exists()


def test_figure_numbers_keeps_points_outside_axes_and_unmoved_stacked_curves(workspace_of):
    workspace = workspace_of("x (s),y (N)\n1,10\n2,20\n100,30\n200,40\n", "x (s),a (N),b (N)\n1,0,10\n2,10,20\n3,20,30\n")
    first_table, second_table = (table["id"] for table in workspace.describe()["tables"])

    clipped = workspace.add_graph("Clipped", GraphSettings("scatter", first_table, "c1", ("c2",), x_axis=AxisSettings(low=0, high=5)))
    drawn_clipped = FigureDrawer().draw(workspace, clipped, 0, go_on)
    assert drawn_clipped.panels[0].drawing["curves"][0]["x"] == [1.0, 2.0]
    rows = list(csv.reader(io.StringIO(figure_numbers(drawn_clipped, go_on).decode("utf-8-sig"))))
    assert rows == [["y: x (s)", "y: y (N)"], ["1", "10"], ["2", "20"], ["100", "30"], ["200", "40"]]

    stacked = workspace.add_graph("Stacked", GraphSettings("stacked", second_table, "c1", ("c2", "c3"), offset=60.0))
    drawn_stacked = FigureDrawer().draw(workspace, stacked, 0, go_on)
    assert drawn_stacked.panels[0].drawing["curves"][1]["lifted"] > 0
    stacked_rows = list(csv.reader(io.StringIO(figure_numbers(drawn_stacked, go_on).decode("utf-8-sig"))))
    assert [row[3] for row in stacked_rows[1:]] == ["10", "20", "30"]


def test_write_sheet_and_save_sheet_formats(workspace_of, tmp_path):
    workspace = workspace_of('mass (µg),temp (°C),note\n5,10,plain\n20,40,"a, ""b"" µ"\n15,,\n30,25,µm\n')
    table = workspace.describe()["tables"][0]["id"]
    sheet = workspace.sheet(table)
    sort, chosen = Sort("c1", descending=True), Filter("c1", "at_least", "15")
    view = make_view(sheet, sort, chosen, go_on)

    csv_path = tmp_path / "out.csv"
    assert write_sheet(csv_path, sheet, view, ",", lambda _: None, go_on) == 3
    raw = csv_path.read_bytes()
    assert raw.startswith(b"\xef\xbb\xbf")
    text = raw.decode("utf-8-sig")
    assert '"a, ""b"" µ"' in text
    assert list(csv.reader(io.StringIO(text))) == [
        ["mass (µg)", "temp (°C)", "note"],
        ["30", "25", "µm"],
        ["20", "40", 'a, "b" µ'],
        ["15", "", ""],
    ]

    workspace.set_view(table, sort, chosen, go_on)
    requests = FigureRequests(lambda: workspace, go_on, lambda *_: None)
    tsv_path = tmp_path / "out.tsv"
    assert requests.operations["save_sheet"]({"table": table, "path": str(tsv_path)}) == {"rows": 3, "hidden": 1}
    tsv_text = tsv_path.read_text(encoding="utf-8-sig")
    assert tsv_text.splitlines()[0] == "mass (µg)\ttemp (°C)\tnote"
    assert list(csv.reader(io.StringIO(tsv_text), delimiter="\t")) == [
        ["mass (µg)", "temp (°C)", "note"],
        ["30", "25", "µm"],
        ["20", "40", 'a, "b" µ'],
        ["15", "", ""],
    ]


@pytest.mark.parametrize("name", ["out.txt", "out.xlsx"])
def test_save_sheet_refuses_other_endings(workspace_of, tmp_path, name):
    workspace = workspace_of("x,y\n1,2\n")
    table = workspace.describe()["tables"][0]["id"]
    requests = FigureRequests(lambda: workspace, go_on, lambda *_: None)
    path = tmp_path / name
    with pytest.raises(Problem):
        requests.operations["save_sheet"]({"table": table, "path": str(path)})
    assert not path.exists()
