"""A ZIP file of a paper can come from a stranger, and a project with a paper too."""
import copy
import json
import os
import stat
import zipfile

import pytest

from conftest import go_on
from inkscope.paper_records import Paper, paper_to_json, read_paper
from inkscope.problems import Problem
from inkscope.zip_files import Limits, pack, unpack
from paper_help import DATA, MAIN, RESULTS, Author


def zip_of(path, files):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as book:
        for name, text in files.items():
            book.writestr(name, text)
    return path


@pytest.fixture
def author(workspace_of, tmp_path):
    return Author(workspace_of(DATA), tmp_path / "nowhere")


@pytest.mark.parametrize("name", ["../main.tex", "a/../../b.tex", "/main.tex", "C:/main.tex", "a\\..\\..\\b.tex", "C:main.tex", "x/con.tex", "a:b.tex", "name .tex /x.tex"])
def test_a_file_cannot_leave_the_folder(tmp_path, name):
    target = tmp_path / "in" / "side"
    target.mkdir(parents=True)
    path = zip_of(tmp_path / "bad.zip", {"main.tex": MAIN})
    with zipfile.ZipFile(path, "a") as book:
        info = zipfile.ZipInfo("x")
        info.filename = name
        book.writestr(info, "x")
    with pytest.raises(Problem):
        unpack(path, target, go_on)
    assert sorted(file.name for file in tmp_path.iterdir()) == ["bad.zip", "in"] and list((tmp_path / "in").iterdir()) == [target] and not list(target.iterdir())


def test_links_bombs_and_equal_names_are_refused(tmp_path):
    (tmp_path / "a").mkdir()
    path = tmp_path / "bad.zip"
    with zipfile.ZipFile(path, "w") as book:
        info = zipfile.ZipInfo("main.tex")
        info.create_system, info.external_attr = 3, (stat.S_IFLNK | 0o777) << 16
        book.writestr(info, "/etc/passwd")
    with pytest.raises(Problem, match="a link"):
        unpack(path, tmp_path / "a", go_on)
    with pytest.raises(Problem, match="same name"):
        unpack(zip_of(path, {"Main.tex": "", "main.tex": ""}), tmp_path / "a", go_on)
    with pytest.raises(Problem, match="far too large"):
        unpack(zip_of(path, {"main.tex": "x" * 2000}), tmp_path / "a", go_on, Limits(2, 1000, 12))
    with pytest.raises(Problem, match="more than 2 files"):
        unpack(zip_of(path, {"a": "", "b": "", "c": ""}), tmp_path / "a", go_on, Limits(2, 1000, 12))


def test_a_zip_of_the_same_files_is_always_the_same_file(tmp_path):
    (tmp_path / "picture.png").write_bytes(b"\x89PNG" * 1000)
    for name in ("one.zip", "two.zip"):
        pack(tmp_path / name, [("main.tex", MAIN.encode()), ("figures/picture.png", tmp_path / "picture.png")], go_on)
        os.utime(tmp_path / "picture.png", (1, 1))
    assert (tmp_path / "one.zip").read_bytes() == (tmp_path / "two.zip").read_bytes()
    unpack(tmp_path / "one.zip", tmp_path / "out", go_on)
    assert (tmp_path / "out/main.tex").read_text("utf-8") == MAIN and (tmp_path / "out/figures/picture.png").read_bytes() == b"\x89PNG" * 1000


@pytest.mark.parametrize("data", [b"", b"PK\x03\x04 no zip", b"hello" * 100])
def test_a_file_that_is_no_zip(tmp_path, data):
    (tmp_path / "x.zip").write_bytes(data)
    with pytest.raises(Problem, match="damaged"):
        unpack(tmp_path / "x.zip", tmp_path, go_on)


def test_a_paper_from_overleaf_and_a_newer_one(author, tmp_path):
    files = {"main.tex": MAIN, "sections/results.tex": RESULTS, "__MACOSX/x": "", ".latexmkrc": "system('bad')"}
    found = author.ask("open_paper_zip", path=str(zip_of(tmp_path / "paper.zip", files)))
    assert found == {"files": ["main.tex", "sections/results.tex"], "mains": [{"name": "main.tex", "loads": True}]}
    author.ask("link_paper", source="copy", main="main.tex", zip_name="paper.zip")
    source = author.workspace.project.folder / "paper" / "source"
    assert not (source / ".latexmkrc").exists()
    author.reports()
    author.number("meanA", author.means, "numbers:mean:=A")
    first = (source / "generated" / "results.tex").read_text("utf-8")
    assert "{13.0}" in first
    author.number("meanB", author.means, "numbers:mean:=B")

    # The newer ZIP has a new sentence, and the folder `generated` as it was uploaded some time ago.
    newer = files | {"main.tex": MAIN.replace("was stronger", "was much stronger"), "generated/results.tex": first}
    author.ask("open_paper_zip", path=str(zip_of(tmp_path / "newer.zip", newer)))
    assert author.ask("link_paper", source="copy", main="main.tex", zip_name="newer.zip")["changed"] == ["main.tex"]
    assert "much stronger" in "".join(piece.get("text", "") for piece in author.review["places"][0]["pieces"])
    assert "{17.5}" in (source / "generated" / "results.tex").read_text("utf-8"), "InkScope wrote the older file itself, so nothing is lost."

    edited = newer | {"generated/results.tex": first.replace("13.0", "13.5")}
    author.ask("open_paper_zip", path=str(zip_of(tmp_path / "edited.zip", edited)))
    author.ask("link_paper", source="copy", main="main.tex", zip_name="edited.zip")
    assert author.review["changed_files"][0]["lines"][0] == {"name": "meanA", "ours": "13.0", "theirs": "13.5"}


def test_a_zip_without_a_paper(author, tmp_path):
    with pytest.raises(Problem, match="no .tex files"):
        author.ask("open_paper_zip", path=str(zip_of(tmp_path / "x.zip", {"a.txt": ""})))
    with pytest.raises(Problem, match="documentclass"):
        author.ask("open_paper_zip", path=str(zip_of(tmp_path / "x.zip", {"a.tex": "text"})))


STRANGE = [None, True, -1, 2**70, float("inf"), "", "../../x", "\\input{/etc/passwd}", "13.0}\\write18{x", "x" * 20_000, {}, []]


def places_in(value, path=()):
    yield path
    for key, item in value.items() if isinstance(value, dict) else enumerate(value) if isinstance(value, list) else ():
        yield from places_in(item, (*path, key))


def test_every_strange_value_in_a_saved_paper_is_refused_or_harmless(workspace_of, tmp_path):
    folder = tmp_path / "paper"
    folder.mkdir()
    author = Author(workspace_of(DATA), folder)
    author.everything()
    good = json.loads(json.dumps(paper_to_json(author.workspace.paper.paper)))
    assert read_paper(good) == author.workspace.paper.paper
    refused = 0
    for path in list(places_in(good))[1:]:
        for strange in STRANGE:
            bad = copy.deepcopy(good)
            inside = bad
            for key in path[:-1]:
                inside = inside[key]
            inside[path[-1]] = strange
            try:
                paper = read_paper(bad)
            except Problem:
                refused += 1
                continue
            assert isinstance(paper, Paper)
            text = author.workspace.paper.contents(paper)["results.tex"].decode() if paper.now and all(figure.file == paper.now.figures[0].file for figure in paper.now.figures) and path[-1] != "file" else ""
            assert "write18" not in text and "passwd" not in text
    assert refused > 300


@pytest.mark.skipif(os.name == "nt", reason="Windows needs a special right to make a link")
def test_a_link_in_the_folder_is_not_followed(workspace_of, tmp_path):
    folder, other = tmp_path / "paper", tmp_path / "other"
    folder.mkdir()
    other.mkdir()
    author = Author(workspace_of(DATA), folder)
    author.write({"main.tex": MAIN, "sections/results.tex": RESULTS})
    (folder / "generated").symlink_to(other)
    with pytest.raises(Problem, match="a link"):
        author.link() or author.ask("write_paper_files")
    assert not list(other.iterdir())
