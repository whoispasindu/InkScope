"""A whole project in one file, and back. The password is the job of the app."""
import json
import zipfile
from pathlib import Path

import pytest

from conftest import go_on
from inkscope import locked_copy
from inkscope.importing import import_files
from inkscope.library_records import LibraryItem
from inkscope.locked_copy import files_of, pack_project, unpack_project
from inkscope.problems import Cancelled, Problem
from inkscope.project import Project
from inkscope.workspace import Workspace
from paper_help import Author

SECRET = "Ask Kim if figure 3 is good enough"
NOTED = LibraryItem("aaaaaaaaaaaa", "Sun2012", "article", {"title": "Rubber", "year": "2012"}, note=SECRET, tags=("rubber",))
TRASHED = LibraryItem("bbbbbbbbbbbb", "Old1999", "book", {"title": "A deleted book"}, trashed=True)


@pytest.fixture
def copied(author, tmp_path):
    """A project with a history, private notes and a paper, and a way to copy it"""
    author.everything()
    author.set(2, "99")
    author.approve()
    author.workspace.change_library(author.workspace.library.with_items(NOTED, TRASHED))
    made = []

    def make(share: bool) -> tuple[Workspace, Path]:
        path = pack_project(author.workspace, share, str(author.folder), lambda _: None, go_on)
        folder = unpack_project(path, tmp_path / "other computer", f"Copy {len(made)}", go_on)
        made.append(Project.open(folder))
        return Workspace(made[-1]), folder

    yield make
    for project in made:
        project.close()


def shown(workspace: Workspace) -> dict:
    """What the screens see of a project, without its place on the disk"""
    return {key: value for key, value in json.loads(json.dumps(workspace.describe())).items() if key not in ("folder", "can_undo", "can_redo", "library")}


def cells(sheet) -> list:
    return sheet.read(range(sheet.rows), ["c1", "c2"]).rows()


@pytest.mark.parametrize("share", [False, True])
def test_the_copy_opens_with_the_same_data_and_the_same_paper(author, copied, share):
    opened, folder = copied(share)
    sheets, old = opened._now.sheets, author.workspace._now.sheets
    assert [sheet.record.columns for sheet in sheets] == [sheet.record.columns for sheet in old] and cells(sheets[0]) == cells(old[0])
    assert [table["edited"] for table in shown(opened)["tables"]] == [table["edited"] for table in shown(author.workspace)["tables"]]
    assert {key: shown(opened)[key] for key in ("graphs", "analyses", "figures", "name", "id")} == {key: shown(author.workspace)[key] for key in ("graphs", "analyses", "figures", "name", "id")}
    other = Author(opened, folder / "nowhere")
    review = other.review
    assert not review["causes"] and not review["changed_files"] and [number["now"] for number in review["numbers"]] == [number["now"] for number in author.review["numbers"]], "The paper is now a copy in the project, with the same numbers."
    for name in ("main.tex", "sections/results.tex"):
        assert (folder / "paper/source" / name).read_bytes() == (author.folder / name).read_bytes()
    other.set(3, "5")
    assert other.approve()["version"] == (2 if share else 3)


def test_everything_has_the_history_and_the_notes(author, copied):
    opened, folder = copied(False)
    assert opened.library.items[0].note == SECRET and len(opened.library.items) == 2
    assert [version.number for version in opened.project.versions()] == [version.number for version in author.workspace.project.versions()] and len(opened.project.versions()) > 1
    assert len(opened.paper.paper.versions) == 2


def test_a_copy_to_share_has_no_notes_and_no_history(author, copied, tmp_path):
    (author.workspace.project.folder / "paper" / "last.pdf").write_bytes(b"%PDF-old")
    opened, folder = copied(True)
    assert [(item.key, item.note, item.tags) for item in opened.library.items] == [("Sun2012", "", ("rubber",))]
    assert len(opened.project.versions()) == 1 and len(opened.paper.paper.versions) == 1
    assert (folder / "paper/source/generated/results.tex").read_text("utf-8") == author.results.replace("% Version 2", "% Version 1")
    everything = b"".join(path.read_bytes() for path in folder.rglob("*") if path.is_file() and path.name != "project.lock")
    for secret in (SECRET.encode(), b"Old1999", b"%PDF-old", str(tmp_path).encode(), tmp_path.name.encode()):
        assert secret not in everything


def test_a_linked_file_shows_no_folder_of_this_computer(tmp_path, text_file):
    project = Project.create(tmp_path, "Linked")
    import_files(project, [{"path": str(text_file("x,y\n1,2\n", "far away.csv")), "keep": "link"}], lambda _: None, go_on)
    workspace = Workspace(project)
    shared = files_of(workspace, True, None)
    assert json.loads(shared["history/000001.json"])["state"]["sources"][0]["path"] == ""
    assert unpack_project(pack_project(workspace, True, None, lambda _: None, go_on), tmp_path / "other", "Linked", go_on).is_dir()
    project.close()


def test_the_copy_in_the_project_stays_beside_a_linked_folder(author):
    old = author.workspace.project.folder / "paper" / "source"
    old.mkdir()
    (old / "main.tex").write_text("the first text", "utf-8")
    author.everything()
    files = files_of(author.workspace, False, str(author.folder))
    assert files["paper/kept/earlier copy/main.tex"] == old / "main.tex" and files["paper/source/main.tex"] == author.folder / "main.tex"


def test_a_paper_that_cannot_be_found_or_named_stops_the_copy(author, tmp_path):
    author.everything()
    with pytest.raises(Problem, match="cannot find the folder of your paper"):
        files_of(author.workspace, False, str(tmp_path / "gone"))
    (author.folder / " old.txt").write_text("")
    with pytest.raises(Problem, match="does not work on every computer"):
        files_of(author.workspace, False, str(author.folder))


def packed(author) -> Path:
    return pack_project(author.workspace, False, str(author.folder), lambda _: None, go_on)


def nothing_left(parent: Path) -> bool:
    return not parent.exists() or not list(parent.iterdir())


def test_a_stopped_copy_leaves_nothing(author, tmp_path):
    incoming = author.workspace.project.folder / "data" / "incoming"
    with pytest.raises(Cancelled):
        pack_project(author.workspace, False, None, lambda _: None, lambda: True)
    assert nothing_left(incoming)
    path = packed(author)
    with pytest.raises(Cancelled):
        unpack_project(path, tmp_path / "other", "Copy", lambda: True)
    assert nothing_left(tmp_path / "other")


def test_a_full_disk_is_noticed_before_anything_is_written(author, tmp_path, monkeypatch):
    path = packed(author)
    monkeypatch.setattr(locked_copy.shutil, "disk_usage", lambda _: type("Usage", (), {"free": 1_000_000})())
    with pytest.raises(Problem, match="not enough free space"):
        unpack_project(path, tmp_path / "other", "Copy", go_on)
    with pytest.raises(Problem, match="not enough free space"):
        packed(author)
    assert nothing_left(tmp_path / "other") and [*(author.workspace.project.folder / "data" / "incoming").iterdir()] == [path.parent]


def test_an_existing_folder_is_never_replaced(author, tmp_path):
    path = packed(author)
    (tmp_path / "other" / "Copy").mkdir(parents=True)
    with pytest.raises(Problem, match="already exists"):
        unpack_project(path, tmp_path / "other", "Copy", go_on)
    assert nothing_left(tmp_path / "other" / "Copy") and len(list((tmp_path / "other").iterdir())) == 1
    for name in ("../x", "con", "a/b", ""):
        with pytest.raises(Problem, match="does not work"):
            unpack_project(path, tmp_path / "other", name, go_on)


@pytest.mark.parametrize("change", ["no card", "newer", "other app", "outside", "broken project", "no zip"])
def test_a_strange_file_leaves_nothing_behind(author, tmp_path, change):
    path, bad = packed(author), tmp_path / "bad.zip"
    with zipfile.ZipFile(path) as old, zipfile.ZipFile(bad, "w") as new:
        for name in old.namelist():
            data = old.read(name)
            if name == locked_copy.CARD:
                if change == "no card":
                    continue
                data = json.dumps({"app": "Other" if change == "other app" else "InkScope", "format": 2 if change == "newer" else 1}).encode()
            if change == "broken project" and name.endswith("project.json"):
                data = b"{"
            new.writestr(name, data)
        if change == "outside":
            new.writestr("../outside.txt", "x")
    if change == "no zip":
        bad.write_bytes(b"something else")
    words = {"no card": "no InkScope project", "other app": "no InkScope project", "newer": "newer InkScope", "broken project": "damaged"}.get(change, "did not make")
    with pytest.raises(Problem, match=words):
        unpack_project(bad, tmp_path / "other", "Copy", go_on)
    assert nothing_left(tmp_path / "other") and not (tmp_path / "outside.txt").exists()
