"""The editor of a paper: it never overwrites the work of another program, and it changes only what was typed."""
import base64
import os
from pathlib import Path

import pytest

from inkscope.paper_source import PaperSource
from inkscope.problems import Problem
from paper_help import MAIN, RESULTS, Author

TEXT = "results/one.tex"


@pytest.fixture
def folder(tmp_path):
    folder = tmp_path / "my paper é"
    (folder / "results").mkdir(parents=True)
    (folder / "main.tex").write_bytes(b"\\documentclass{article}\n\\input{results/one}\n")
    (folder / TEXT).write_bytes(b"One.\nTwo.\nThree.\n")
    (folder / "refs.bib").write_bytes(b"@book{a}\n")
    return folder


@pytest.fixture
def source(folder):
    return PaperSource(folder, "main.tex")


def opened(source, name=TEXT):
    return next(file for file in source.read({}) if file["name"] == name)


def test_the_editor_gets_every_file_and_later_only_the_changed_ones(folder, source):
    (folder / "generated").mkdir()
    (folder / "generated/results.tex").write_text("numbers")
    (folder / "generated/own.tex").write_text("not shown")
    (folder / ".git").mkdir()
    (folder / ".git/hidden.tex").write_text("not shown")
    files = source.read({})
    assert [(file["name"], file["locked"]) for file in files] == [("main.tex", False), ("refs.bib", False), (TEXT, False), ("generated/results.tex", True)]
    known = {file["name"]: file["mark"] for file in files}
    assert all(file["text"] is None for file in source.read(known))
    (folder / TEXT).write_text("New.")
    assert [file["text"] for file in source.read(known)] == [None, None, "New.", None]


def test_a_saved_text_can_be_saved_again(folder, source):
    first = source.save(TEXT, "One.\nTwo!\nThree.\n", opened(source)["mark"])
    second = source.save(TEXT, "One.\nTwo!\n", first["mark"])
    assert first["saved"] and second["saved"] and (folder / TEXT).read_bytes() == b"One.\nTwo!\n"
    assert sorted(path.name for path in (folder / "results").iterdir()) == ["one.tex"]


def test_a_file_that_changed_outside_is_not_overwritten(folder, source):
    mark = opened(source)["mark"]
    (folder / TEXT).write_text("From another program")
    answer = source.save(TEXT, "From InkScope", mark)
    assert (answer["saved"], answer["text"]) == (False, "From another program") and answer["changed"]
    assert (folder / TEXT).read_text() == "From another program"
    assert source.save(TEXT, "From InkScope", answer["mark"])["saved"]  # After the author decided


def test_a_change_in_the_last_moment_is_seen_too(folder, source, monkeypatch):
    import inkscope.paper_source as module
    mark = opened(source)["mark"]
    monkeypatch.setattr(module, "sync_file", lambda _: (folder / TEXT).write_text("Just now"))
    with pytest.raises(Problem, match="just changed by another program"):
        source.save(TEXT, "From InkScope", mark)
    assert (folder / TEXT).read_text() == "Just now" and len(list((folder / "results").iterdir())) == 1


def test_a_deleted_file_comes_back(folder, source):
    mark = opened(source)["mark"]
    (folder / TEXT).unlink()
    (folder / "results").rmdir()
    assert source.save(TEXT, "Still here", mark)["saved"] and (folder / TEXT).read_text() == "Still here"


@pytest.mark.parametrize(("before", "text", "after"), [
    (b"a\r\nb\r\nc\r\n", "a\nB\nnew\nc\n", b"a\r\nB\r\nnew\r\nc\r\n"),
    (b"a\r\nb\nc\rd", "a\nb\nC\nd", b"a\r\nb\nC\rd"),
    (b"a\nb\r\nc\r\nd", "a\nc\nd", b"a\nc\r\nd"),
    (b"a\r\nb", "a", b"a"),
    (b"a", "a\nb\n", b"a\nb\n"),
    (b"a\na\na", "a\na", b"a\na"),
    (b"\xef\xbb\xbfgr\xc3\xbcn\n", "grün!\n", b"\xef\xbb\xbfgr\xc3\xbcn!\n"),
    (b"gr\xfcn\n", "grün!\n", b"gr\xfcn!\n"),
    (b"gr\xfcn \x81\n", "grün \x81!\n", b"gr\xfcn \x81!\n"),
    (b"", "a\nb", b"a\nb"),
])
def test_only_the_typed_part_of_a_file_changes(folder, source, before, text, after):
    (folder / TEXT).write_bytes(before)
    read = opened(source)
    assert source.save(TEXT, read["text"], read["mark"])["saved"] and (folder / TEXT).read_bytes() == before
    assert source.save(TEXT, text, read["mark"])["saved"] and (folder / TEXT).read_bytes() == after


def test_a_letter_that_the_file_cannot_hold_is_refused(folder, source):
    (folder / TEXT).write_bytes(b"gr\xfcn")
    with pytest.raises(Problem, match="old alphabet that has no “β”"):
        source.save(TEXT, "grün β", opened(source)["mark"])
    (folder / TEXT).write_text("a")
    with pytest.raises(Problem, match="damaged letter"):
        source.save(TEXT, "a\ud800", opened(source)["mark"])


@pytest.mark.parametrize("name", [
    "../out.tex", "a/../../out.tex", "/out.tex", "C:/out.tex", "C:out.tex", "a\\out.tex", "//server/out.tex", "", ".", "./x.tex", "a//b.tex", ".hidden.tex", ".git/x.tex", "con.tex", "a/nul/x.tex", "x.tex.", "x?.tex",
    "x.sty", "x.tex.exe", "generated/x.tex", "Generated/x.tex", "a/generated/x.tex", "generated/results.tex",
])
def test_names_that_lead_somewhere_else_are_refused(tmp_path, folder, source, name):
    before = sorted(tmp_path.rglob("*"))
    for ask in (lambda: source.add(name), lambda: source.save(name, "x", "")):
        with pytest.raises(Problem):
            ask()
    assert sorted(tmp_path.rglob("*")) == before


def test_links_are_never_followed(tmp_path, folder, source):
    private = tmp_path / "private"
    private.mkdir()
    (private / "x.tex").write_text("secret")
    (private / "x.png").write_bytes(b"\x89PNG\r\n\x1a\n secret")
    try:
        (folder / "link").symlink_to(private, target_is_directory=True)
    except OSError:
        import _winapi
        _winapi.CreateJunction(str(private), str(folder / "link"))
    assert "link/x.tex" not in source.names()
    for ask in (lambda: source.save("link/x.tex", "new", ""), lambda: source.add("link/y.tex"), lambda: source.picture("link/x.png")):
        with pytest.raises(Problem):
            ask()
    assert (private / "x.tex").read_text() == "secret" and len(list(private.iterdir())) == 2


def test_a_new_file_never_replaces_one(folder, source):
    assert source.add("sections/discussion.tex") == {"name": "sections/discussion.tex"}
    assert (folder / "sections/discussion.tex").read_bytes() == b""
    for name in ("sections/discussion.tex", "sections/Discussion.tex", TEXT):
        with pytest.raises(Problem, match="already a file"):
            source.add(name)


def test_pictures_come_only_from_the_folder_of_the_paper(tmp_path, folder, source):
    (folder / "photo.png").write_bytes(b"\x89PNG\r\n\x1a\n1")
    (tmp_path / "private.png").write_bytes(b"\x89PNG\r\n\x1a\n1")
    (folder / "page.png").write_bytes(b"<html>")
    assert source.picture("photo.png") == ("image/png", b"\x89PNG\r\n\x1a\n1")
    for name in ("../private.png", (tmp_path / "private.png").as_posix(), "page.png", "missing.png", "results", "", "results/../../private.png"):
        with pytest.raises(Problem):
            source.picture(name)


def test_pictures_are_found_as_latex_finds_them(tmp_path):
    picture = b"\xff\xd8\xff1"
    for name in ("paper/figures/machine.jpg", "paper/plain.png", "outside.jpg"):
        (tmp_path / name).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / name).write_bytes(picture)
    (tmp_path / "paper/main.tex").write_text("\\graphicspath{{figures/}{../}}", "utf-8")
    source = PaperSource(tmp_path, "paper/main.tex")
    for name in ("machine", "machine.jpg", "figures/machine", "plain"):
        assert source.picture(name) == ("image/jpeg", picture)
    for name in ("outside", "paper/plain"):
        with pytest.raises(Problem, match="not in the folder"):
            source.picture(name)


def test_a_mode_of_a_file_stays(folder, source):
    if os.name == "nt":
        pytest.skip("Windows has no such modes")
    (folder / TEXT).chmod(0o640)
    source.save(TEXT, "x", opened(source)["mark"])
    assert (folder / TEXT).stat().st_mode & 0o777 == 0o640


def test_the_requests_of_the_editor(author: Author):
    author.write({"main.tex": MAIN, "sections/results.tex": RESULTS, "old.tex": "Not used", "refs.bib": ""})
    with pytest.raises(Problem, match="Link your paper first"):
        author.ask("paper_source", known={})
    assert author.ask("paper_place") == {"source": "", "main": ""}
    author.link()
    assert author.ask("paper_place") == {"source": "folder", "main": "main.tex"}
    found = author.ask("paper_source", known={})
    assert found["main"] == "main.tex"
    assert {file["name"]: file["used"] for file in found["files"]} == {"main.tex": True, "old.tex": False, "refs.bib": True, "sections/results.tex": True, "generated/results.tex": True}
    mark = next(file["mark"] for file in found["files"] if file["name"] == "main.tex")
    assert author.ask("save_paper_text", file="main.tex", text=MAIN + "% new\n", mark=mark)["saved"]
    kept = author.ask("keep_paper_text", file="sections/results.tex", text="The other text é")["copy"]
    assert kept.startswith("paper/kept/") and (author.workspace.project.folder / kept).read_text("utf-8") == "The other text é"
    assert author.ask("keep_paper_text", file="sections/results.tex", text="2")["copy"] != kept
    (author.folder / "photo.png").write_bytes(b"\x89PNG\r\n\x1a\n1")
    assert base64.b64decode(author.ask("paper_image", file="photo.png")["picture"]).startswith(b"\x89PNG")


@pytest.mark.parametrize("layout", ["two", "one", "empty"])
def test_a_new_paper_is_ready_to_write(author: Author, layout):
    author.ask("start_paper", title="Strength of A & B,  50% $x_1$", layout=layout)
    paper = author.ask("paper")
    assert (paper["source"], paper["main"], paper["problem"], paper["loads"]["file"]) == ("copy", "main.tex", "", "main.tex")
    files = {file["name"]: file["text"] for file in author.ask("paper_source", known={})["files"]}
    assert list(files) == ["main.tex", "refs.bib", "generated/results.tex"]
    assert r"\title{Strength of A \& B, 50\% \$x\_1\$}" in files["main.tex"]
    assert ("twocolumn" in files["main.tex"]) == (layout == "two")
    with pytest.raises(Problem, match="title"):
        author.ask("start_paper", title="  ", layout=layout)


def test_an_older_copy_is_kept_when_a_new_paper_starts(author: Author):
    author.ask("start_paper", title="First", layout="one")
    author.ask("unlink_paper")
    author.ask("start_paper", title="Second", layout="two")
    project: Path = author.workspace.project.folder
    assert [("First" in path.read_text("utf-8")) for path in (project / "paper/kept").rglob("main.tex")] == [True]
    assert "Second" in (project / "paper/source/main.tex").read_text("utf-8")
