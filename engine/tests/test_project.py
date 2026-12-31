import json
import os
import shutil
from pathlib import Path

import pytest

from inkscope import project as module
from inkscope.importing import import_files
from inkscope.problems import Cancelled, Problem
from inkscope.project import Project
from inkscope.records import ProjectState, safe_name
from inkscope.sources import check_source


def quiet(_):
    pass


def never():
    return False


@pytest.fixture
def project(tmp_path):
    (tmp_path / "data.csv").write_text("a,b\n1,2\n3,x\n")
    made = Project.create(tmp_path, "Étude 研究")
    import_files(made, [{"path": str(tmp_path / "data.csv")}], quiet, never)
    yield made
    made.close()


def change(path, edit):
    data = json.loads(path.read_text("utf-8"))
    edit(data)
    path.write_text(json.dumps(data), "utf-8")


def test_reopening_gives_the_same_project(project):
    project.close()
    again = Project.open(project.folder)
    assert (again.id, again.name, again.number, again.state) == (project.id, "Étude 研究", 2, project.state)
    again.close()


@pytest.mark.parametrize("name", ["", "  ", "a/b", "..", "a:b", "CON", "nul.txt", "end.", "a\nb"])
def test_names_that_some_system_refuses(tmp_path, name):
    with pytest.raises(Problem):
        Project.create(tmp_path, name)
    assert list(tmp_path.iterdir()) == []


def test_an_existing_folder_is_never_used(tmp_path):
    (tmp_path / "Mine").mkdir()
    with pytest.raises(Problem, match="already exists"):
        Project.create(tmp_path, "Mine")


@pytest.mark.parametrize(("name", "safe"), [("../../evil.csv", ".._.._evil.csv"), ("a:b?.csv", "a_b_.csv"), ("COM1.csv", "_COM1.csv"), ("...", "file"), ("é" * 200 + ".csv", "é" * 73 + ".csv")])
def test_safe_names(name, safe):
    assert safe_name(name) == safe
    assert safe_name(safe) == safe


def test_restore_makes_a_new_version_and_loses_nothing(project, tmp_path):
    named = project.save(project.state, "Before")
    import_files(project, [{"path": str(tmp_path / "data.csv")}], quiet, never)
    assert [table.name for table in project.state.tables] == ["data", "data 2"]
    assert project.restore(named) == named + 2
    assert len(project.state.tables) == 1
    project.restore(named + 1)
    assert len(project.state.tables) == 2


def test_old_automatic_versions_go_but_named_ones_stay(project, monkeypatch):
    monkeypatch.setattr(module, "KEPT_VERSIONS", 3)
    monkeypatch.setattr(module, "KEPT_NEWEST", 3)
    project.save(project.state, "Keep me")
    for _ in range(6):
        project.save(project.state)
    versions = project.versions()
    assert [version.name for version in versions] == ["", "", "", "Keep me"]
    assert versions[0].number == project.number


def test_the_last_version_of_each_day_is_kept_longer(project, monkeypatch):
    monkeypatch.setattr(module, "KEPT_NEWEST", 2)
    monkeypatch.setattr(module, "KEPT_VERSIONS", 4)
    days = [f"2026-01-0{day}T{hour}:00:00+00:00" for day in range(1, 7) for hour in (10, 20)]
    for saved in days:
        monkeypatch.setattr(module, "_now", lambda saved=saved: saved)
        project.save(project.state)
    assert [version.saved[5:13] for version in project.versions()] == ["01-06T20", "01-06T10", "01-05T20", "01-04T20"]


def test_cancel_adds_nothing(project, tmp_path):
    before = sorted(project.folder.rglob("*"))
    calls = iter([False, False, True])
    with pytest.raises(Cancelled):
        import_files(project, [{"path": str(tmp_path / "data.csv")}], quiet, lambda: next(calls, True))
    assert sorted(project.folder.rglob("*")) == before


def test_one_bad_file_stops_the_whole_import(project, tmp_path):
    (tmp_path / "bad.pdf").write_bytes(b"%PDF-1.7")
    before = sorted(project.folder.rglob("*"))
    with pytest.raises(Problem, match="PDF"):
        import_files(project, [{"path": str(tmp_path / name)} for name in ("data.csv", "bad.pdf")], quiet, never)
    assert sorted(project.folder.rglob("*")) == before


def test_a_damaged_version_can_be_recovered(project):
    project.save(project.state, "Good")
    good = project.number
    project.save(ProjectState())
    project.close()
    (project.folder / "history" / f"{good + 1:06}.json").write_text('{"format": 1, "numb')
    with pytest.raises(Problem, match="older version"):
        Project.open(project.folder)
    saved = Project.open(project.folder, recover=True)
    assert saved.number == good and len(saved.state.tables) == 1
    assert saved.save(saved.state) == good + 2
    saved.close()
    Project.open(project.folder).close()


def test_a_lost_main_file_can_be_recovered(project):
    project.close()
    (project.folder / "project.json").unlink()
    saved = Project.open(project.folder, recover=True)
    assert saved.name == "Étude 研究" and len(saved.state.tables) == 1
    saved.close()
    Project.open(project.folder).close()


def test_missing_data_is_noticed(project):
    project.close()
    next(project.folder.glob("data/tables/*/part-00001.parquet")).unlink()
    with pytest.raises(Problem, match="missing"):
        Project.open(project.folder)


def test_newer_projects_are_refused_and_not_changed(project):
    project.close()
    change(project.folder / "project.json", lambda data: data.update(format=99))
    before = (project.folder / "project.json").read_bytes()
    with pytest.raises(Problem, match="newer InkScope"):
        Project.open(project.folder)
    assert (project.folder / "project.json").read_bytes() == before


HOSTILE = {
    "path in table ID": lambda s: s["tables"][0].update(id="../../../x"),
    "path in file name": lambda s: s["sources"][0].update(name="../../secret.txt"),
    "windows path in file name": lambda s: s["sources"][0].update(name="C:\\secret.txt"),
    "unknown part": lambda s: s["tables"][0].update(run="calc.exe"),
    "missing part": lambda s: s["tables"][0].pop("columns"),
    "wrong type": lambda s: s["tables"][0].update(rejected="1"),
    "true as a number": lambda s: s["tables"][0].update(rejected=True),
    "negative rows": lambda s: s["tables"][0].update(part_rows=[-1]),
    "row IDs that repeat": lambda s: s["tables"][0].update(next_row_id=1),
    "two tables, one ID": lambda s: s["tables"].append(s["tables"][0]),
    "no original": lambda s: s.update(sources=[]),
    "bad column ID": lambda s: s["tables"][0]["columns"][0].update(id="row_id"),
    "other columns": lambda s: s["tables"][0]["columns"].pop(),
    "path in the name of the edits": lambda s: s["tables"][0].update(edits="../../../x"),
    "edits that are missing": lambda s: s["tables"][0].update(edits="0123456789ab"),
    "too many added rows": lambda s: s["tables"][0].update(next_row_id=2**40),
    "a formula for an imported column": lambda s: s["tables"][0]["columns"][1].update(formula="c1 * 2"),
    "a formula that uses itself": lambda s: s["tables"][0]["columns"].append({**s["tables"][0]["columns"][1], "id": "c3", "stored": False, "formula": "c3 + 1"}),
    "a formula that runs code": lambda s: s["tables"][0]["columns"].append({**s["tables"][0]["columns"][1], "id": "c3", "stored": False, "formula": "__import__('os')"}),
    "wrong decimals": lambda s: s["tables"][0]["columns"][1].update(decimals=10**9),
    "not a list": lambda s: s.update(tables={}),
}


@pytest.mark.parametrize("edit", HOSTILE.values(), ids=HOSTILE.keys())
def test_records_that_inkscope_never_writes_are_refused(project, edit):
    project.close()
    change(project.folder / "history/000002.json", lambda data: edit(data["state"]))
    with pytest.raises(Problem):
        Project.open(project.folder)


@pytest.mark.parametrize("content", ["", "[]", "null", "[" * 100_000, '{"format": 1}', '{"format": 1, "current": "../x"}', '{"format": -1, "current": 2}'])
def test_a_strange_main_file_gives_a_plain_message(project, content):
    project.close()
    (project.folder / "project.json").write_text(content)
    with pytest.raises(Problem):
        Project.open(project.folder)


@pytest.mark.parametrize("part", ["data/tables", "data/incoming", "history"])
def test_a_folder_that_leads_out_of_the_project_is_refused(project, tmp_path, part):
    """Otherwise opening a stranger's project could remove files somewhere else."""
    project.close()
    outside = tmp_path / "outside"
    shutil.move(project.folder / part, outside)
    (outside / "0123456789ab").mkdir()
    place = project.folder / part
    if os.name == "nt":
        import _winapi
        _winapi.CreateJunction(str(outside), str(place))
    else:
        place.symlink_to(outside, target_is_directory=True)
    with pytest.raises(Problem, match="not safe"):
        Project.open(project.folder)
    assert (outside / "0123456789ab").is_dir()


@pytest.mark.parametrize("draft", ["project.json.new", "history/000003.json.new"])
def test_saving_never_writes_through_a_hidden_link(project, tmp_path, draft):
    outside = tmp_path / "private.txt"
    outside.write_text("mine")
    os.link(outside, project.folder / draft)
    assert project.save(project.state) == 3
    assert outside.read_text() == "mine"


def test_an_old_version_that_is_in_use_does_not_fail_the_save(project, monkeypatch):
    monkeypatch.setattr(module, "KEPT_VERSIONS", 1)
    monkeypatch.setattr(module, "KEPT_NEWEST", 1)
    unlink = module.Path.unlink

    def busy(path, missing_ok=False):
        if path.name == "000001.json":
            raise PermissionError
        unlink(path, missing_ok)

    monkeypatch.setattr(module.Path, "unlink", busy)
    assert project.save(project.state) == 3


def test_a_failed_create_leaves_no_folder(tmp_path, monkeypatch):
    def full(*_):
        raise OSError("disk full")

    monkeypatch.setattr(module, "write_json", full)
    with pytest.raises(OSError):
        Project.create(tmp_path, "Study")
    assert list(tmp_path.iterdir()) == []


def test_linked_files_are_watched(project, tmp_path):
    path = tmp_path / "data.csv"
    import_files(project, [{"path": str(path), "keep": "link"}], quiet, never)
    copy, link = project.state.sources
    assert [check_source(source, project.originals) for source in (copy, link)] == ["same", "same"]
    os.utime(path, (1, 1))
    assert check_source(link, project.originals) == "same"
    path.write_text("a,b\n1,2\n3,y\n")
    assert check_source(link, project.originals) == "changed"
    path.unlink()
    assert check_source(link, project.originals) == "missing"
    assert check_source(copy, project.originals) == "same"


def test_a_link_to_a_server_is_not_touched(project, monkeypatch):
    from dataclasses import replace
    from pathlib import Path

    monkeypatch.setattr(Path, "is_file", lambda _: pytest.fail("the server was asked"))
    for path in ("\\\\evil\\share\\x.csv", "//evil/share/x.csv", "\\/evil/x"):
        assert check_source(replace(project.state.sources[0], keep="link", path=path), project.originals) == "not checked"


def test_a_folder_that_windows_protects_gets_a_clear_message(tmp_path, monkeypatch):
    def blocked(self, *_, **__):
        raise FileNotFoundError(2, "The system cannot find the file specified")

    monkeypatch.setattr(Path, "mkdir", blocked)
    with pytest.raises(Problem, match="does not let InkScope write"):
        Project.create(tmp_path, "New")
    with pytest.raises(FileNotFoundError):
        Project.create(tmp_path / "missing", "New")
