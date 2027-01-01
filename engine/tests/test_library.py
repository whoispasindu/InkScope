"""The references of a project: items, collections, the Trash, the .bib file of the paper, citations, and undo of all of it."""
import json

import pytest

from conftest import FIXTURES
from inkscope.library_citing import from_screen, to_screen
from inkscope.library_records import Library
from inkscope.problems import Problem
from inkscope.project import Project
from inkscope.workspace import Workspace

REFS = """% My own notes stay here.
@article{Sun2012,
  author  = {Jeong-Yun Sun and Xuanhe Zhao and Zhigang Suo},
  title   = {Highly stretchable and tough hydrogels},
  journal = {Nature},
  year    = {2012},
  volume  = {489},
  pages   = {133--136},
  doi     = {10.1038/nature11409}
}

@article{Gong2010,
  author  = {Jian Ping Gong},
  title   = {Why are double network hydrogels so tough?},
  journal = {Soft Matter},
  year    = {2010}
}
"""
MAIN = r"""\documentclass{article}
\begin{document}
\section{Introduction}
Tough gels show the same effect \cite{Sun2012}, and the cause is the network~\citep[see][p. 3]{Gong2010}.
% An old idea \cite{Nobody1900}
\section{Discussion}
This agrees with earlier work on gels \cite{Sun2012}. A second network helps \cite{Gong2010, Sun2012}.

The end is here.
\bibliographystyle{plain}
\bibliography{refs}
\end{document}
"""
FORM = {"kind": "article", "title": "", "authors": "", "place": "", "year": "", "volume": "", "number": "", "pages": "", "doi": "", "key": "", "abstract": ""}


@pytest.fixture
def writer(author):
    """An author whose paper has two sources"""
    author.write({"main.tex": MAIN, "refs.bib": REFS})
    author.link()
    return author


def items(author):
    return {item["key"]: item for item in author.ask("library")["items"]}


def places(author, key):
    return [place for place in author.ask("library")["places"] if place["key"] == key]


def main(author):
    return (author.folder / "main.tex").read_text("utf-8")


def refs(author):
    return (author.folder / "refs.bib").read_text("utf-8")


def add(author, **form):
    return author.ask("save_item", item="", form=FORM | form, collection="")["item"]


def change(author, item, what, value=""):
    return author.ask("change_items", items=[item], what=what, value=value)


def test_the_library_takes_what_is_in_the_paper(writer):
    found = writer.ask("library")
    assert [item["key"] for item in found["items"]] == ["Sun2012", "Gong2010"] and found["repairs"] == [] and found["file"] == "refs.bib"
    sun = items(writer)["Sun2012"]
    assert (sun["by"], sun["place"], sun["pages"], sun["doi"], sun["kind"]) == ("Sun et al.", "Nature", "133–136", "10.1038/nature11409", "article")
    assert not found["project"]["can_undo"] and refs(writer) == REFS


def test_every_place_with_its_sentence(writer):
    first, second, third = places(writer, "Sun2012")
    assert (first["before"], first["after"], first["line"], first["part"]) == ("Tough gels show the same effect ", ", and the cause is the network [Gong2010].", 4, "Introduction")
    assert (second["line"], second["part"], second["before"]) == (7, "Discussion", "This agrees with earlier work on gels ")
    assert third["group"] == ["Gong2010", "Sun2012"] and third["before"] == "A second network helps "
    assert len(places(writer, "Gong2010")) == 2 and not places(writer, "Nobody1900")


def test_remove_one_use_and_keep_the_others(writer):
    first, second, third = places(writer, "Sun2012")
    answer = writer.ask("remove_citation", **{name: second[name] for name in ("file", "at", "stamp")})
    assert answer["wrote"] == ["main.tex"] and main(writer) == MAIN.replace(r"gels \cite{Sun2012}.", "gels.")
    assert len(places(writer, "Sun2012")) == 2 and refs(writer) == REFS
    with pytest.raises(Problem, match="changed in this moment"):
        writer.ask("remove_citation", **{name: third[name] for name in ("file", "at", "stamp")})
    third = places(writer, "Sun2012")[1]
    writer.ask("remove_citation", **{name: third[name] for name in ("file", "at", "stamp")})
    assert r"helps \cite{Gong2010}." in main(writer)
    assert writer.go("undo")["note"] == "" and writer.go("undo")["note"] == ""
    assert main(writer) == MAIN
    writer.go("redo")
    assert main(writer) == MAIN.replace(r"gels \cite{Sun2012}.", "gels.")


def test_undo_keeps_what_the_author_wrote_meanwhile(writer):
    place = places(writer, "Sun2012")[1]
    writer.ask("remove_citation", **{name: place[name] for name in ("file", "at", "stamp")})
    writer.write({"main.tex": main(writer).replace("The end is here.", "A new end.")})
    assert writer.go("undo")["note"] == "" and main(writer) == MAIN.replace("The end is here.", "A new end.")
    writer.go("redo")
    writer.write({"main.tex": main(writer).replace("earlier work on gels.", "other words.")})
    before = main(writer)
    assert "left it as it is" in writer.go("undo")["note"] and main(writer) == before


def test_cite_an_item_at_a_place(writer):
    item = add(writer, title="New & better", authors="Ana García Márquez; Li, J.", year="2020", place="Gels")
    at = MAIN.index("The end is") + len("The end")
    seen = writer.ask("look_at_place", items=[item], file="main.tex", at=at)
    assert (seen["before"], seen["after"], seen["joins"], seen["entries"]) == ("The end", " is here.", False, ["Marquez2020"])
    writer.ask("cite_items", items=[item], file="main.tex", at=at)
    assert main(writer) == MAIN.replace("The end is", r"The end~\cite{Marquez2020} is")
    assert refs(writer).startswith(REFS) and r"title   = {New \& better}" in refs(writer)
    assert len(places(writer, "Marquez2020")) == 1
    writer.go("undo")
    assert main(writer) == MAIN and refs(writer) == REFS


def test_a_place_with_a_citation_gets_one_more_key(writer):
    library = items(writer)
    at = MAIN.index("Sun2012}.") + 8
    seen = writer.ask("look_at_place", items=[library["Gong2010"]["id"], library["Sun2012"]["id"]], file="main.tex", at=at)
    assert seen["joins"] and seen["keys"] == ["Gong2010"] and seen["entries"] == [] and seen["before"] == "This agrees with earlier work on gels [Sun2012]"
    writer.ask("cite_items", items=[library["Gong2010"]["id"]], file="main.tex", at=at)
    assert r"gels \cite{Sun2012,Gong2010}." in main(writer)
    with pytest.raises(Problem, match="already cited"):
        writer.ask("cite_items", items=[library["Gong2010"]["id"]], file="main.tex", at=at)


@pytest.mark.parametrize("place", ["documentclass", "old idea", r"\end{document}"])
def test_places_where_a_citation_cannot_be(writer, place):
    item = next(iter(items(writer).values()))["id"]
    at = MAIN.index(place) + (len(place) + 1 if place.startswith("\\end") else 0)
    with pytest.raises(Problem, match="Click in the text"):
        writer.ask("cite_items", items=[item], file="main.tex", at=at)
    assert main(writer) == MAIN


def test_a_paper_without_a_list_gets_one(author):
    author.write({"main.tex": "\\documentclass{article}\n\\begin{document}\nHello.\n\\end{document}\n"})
    author.link()
    item = add(author, title="T", authors="A B", year="2001")
    author.ask("cite_items", items=[item], file="main.tex", at=main(author).index("."))
    assert main(author).endswith("Hello~\\cite{B2001}.\n\n\\bibliographystyle{plain}\n\\bibliography{refs}\n\\end{document}\n")
    assert refs(author).startswith("@article{B2001,")
    author.go("undo")
    assert "cite" not in main(author)


def test_a_list_written_by_hand_is_left_alone(author):
    text = "\\documentclass{article}\n\\begin{document}\nHello \\cite{x}.\n\\begin{thebibliography}{9}\\bibitem{x} X.\\end{thebibliography}\n\\end{document}\n"
    author.write({"main.tex": text})
    author.link()
    assert author.ask("library")["repairs"] == []
    with pytest.raises(Problem, match="bibitem"):
        author.ask("cite_items", items=[add(author, title="T")], file="main.tex", at=text.index("Hello"))
    assert main(author) == text


def test_the_key_of_a_cited_item_cannot_change(writer):
    sun = items(writer)["Sun2012"]["id"]
    form = writer.ask("library_item", item=sun)["form"]
    with pytest.raises(Problem, match="this key cannot change"):
        writer.ask("save_item", item=sun, form=form | {"key": "Sun2013"}, collection="")
    with pytest.raises(Problem, match="cites Sun2012"):
        change(writer, sun, "trash")


def test_a_change_of_a_cited_item_changes_one_line(writer):
    sun = items(writer)["Sun2012"]["id"]
    form = writer.ask("library_item", item=sun)["form"] | {"number": "7414"}
    assert writer.ask("check_item", item=sun, form=form) == {"wrong": {}, "key": "Sun2012", "uses": 3, "lines": [{"sign": "+", "text": "number = {7414}"}], "file": "refs.bib"}
    assert refs(writer) == REFS
    writer.ask("save_item", item=sun, form=form, collection="")
    assert refs(writer) == REFS.replace("{489},\n", "{489},\n  number  = {7414},\n") and main(writer) == MAIN
    writer.go("undo")
    assert refs(writer) == REFS and items(writer)["Sun2012"]["number"] == ""


def test_private_things_stay_out_of_the_paper(writer):
    sun = items(writer)["Sun2012"]["id"]
    change(writer, sun, "note", "My secret")
    change(writer, sun, "add_tag", " Tough  gels ")
    change(writer, sun, "add_tag", "tough gels")
    made = writer.ask("save_collection", collection="", name="Reading")["collection"]
    change(writer, sun, "add_collection", made)
    row = items(writer)["Sun2012"]
    assert (row["note"], list(row["tags"]), list(row["collections"])) == ("My secret", ["Tough gels"], [made])
    assert refs(writer) == REFS and "secret" not in writer.ask("library_item", item=sun)["entry"]
    path = writer.folder / "out.bib"
    writer.ask("save_references", items=[sun], path=str(path))
    assert "keywords = {Tough gels}" in path.read_text("utf-8") and "secret" not in path.read_text("utf-8")


def test_collections_can_be_renamed_and_deleted(writer):
    sun = items(writer)["Sun2012"]["id"]
    made = writer.ask("save_collection", collection="", name="Reading")["collection"]
    change(writer, sun, "add_collection", made)
    with pytest.raises(Problem, match="Another collection"):
        writer.ask("save_collection", collection="", name="reading")
    writer.ask("save_collection", collection=made, name="Gels")
    assert writer.ask("library")["collections"] == [{"id": made, "name": "Gels"}]
    writer.ask("remove_collection", collection=made)
    assert list(items(writer)["Sun2012"]["collections"]) == [] and writer.ask("library")["collections"] == []
    writer.go("undo")
    assert list(items(writer)["Sun2012"]["collections"]) == [made]


def test_the_trash(writer):
    item = add(writer, title="Old", authors="A B", year="1999")
    with pytest.raises(Problem, match="Trash first"):
        writer.ask("delete_items", items=[item])
    change(writer, item, "trash")
    with pytest.raises(Problem, match="in the Trash"):
        writer.ask("cite_items", items=[item], file="main.tex", at=MAIN.index("The end"))
    assert items(writer)["B1999"]["trashed"] and writer.ask("library")["project"]["library"]["items"] == 2
    change(writer, item, "restore")
    change(writer, item, "trash")
    writer.ask("delete_items", items=[item])
    assert "B1999" not in items(writer)


def test_an_entry_that_was_deleted_for_good_comes_back_only_if_it_is_cited(writer):
    writer.write({"refs.bib": REFS + "\n@misc{Extra, title = {Extra}}\n"})
    extra = items(writer)["Extra"]["id"]
    change(writer, extra, "trash")
    writer.ask("delete_items", items=[extra])
    assert "Extra" not in items(writer)
    writer.write({"main.tex": MAIN.replace("The end", r"The \cite{Extra} end")})
    assert "Extra" in items(writer)


@pytest.mark.parametrize("form, wrong", [
    ({"title": ""}, {"title"}), ({"title": "T", "year": "12"}, {"year"}), ({"title": "T", "key": "1a"}, {"key"}), ({"title": "T", "key": "sun2012"}, {"key"}), ({"title": "T {", "key": "x"}, {"title"}),
])
def test_mistakes_in_the_form(writer, form, wrong):
    writer.ask("library")
    values = FORM | {"authors": "A B", "year": "2001"} | form
    assert set(writer.ask("check_item", item="", form=values)["wrong"]) == wrong
    with pytest.raises(Problem):
        writer.ask("save_item", item="", form=values, collection="")


def test_an_item_without_author_and_year_gets_a_key_too(writer):
    add(writer, title="One")
    add(writer, title="Two")
    assert {"Item", "Itemb"} <= set(items(writer))


def test_repairs(writer):
    writer.ask("library")
    add(writer, title="Old", authors="A B", year="1999")
    writer.write({"main.tex": MAIN.replace("The end", r"\cite{Sun2021} and \cite{Treloar1975} and \cite{B1999} The end"), "refs.bib": REFS + "\n@article{Gong2010,\n  title = {Why?},\n  year  = {2010}\n}\n"})
    found = {repair["kind"]: repair for repair in writer.ask("library")["repairs"]}
    assert set(found) == {"typo", "lost", "absent", "twice"}
    assert found["typo"]["meant"]["key"] == "Sun2012" and found["lost"]["key"] == "Treloar1975" and found["lost"]["place"]["line"] == 9
    writer.ask("change_citation", item=found["typo"]["meant"]["item"], **{name: found["typo"]["place"][name] for name in ("file", "at", "stamp")})
    assert r"\cite{Sun2012} and \cite{Treloar1975}" in main(writer)
    writer.ask("add_entries", items=[items(writer)["B1999"]["id"]])
    first, second = found["twice"]["entries"]
    assert (first["line"], second["line"]) == (12, 19) and [line["differs"] for line in second["lines"]] == [False, True, False, False]
    writer.ask("keep_entry", file="refs.bib", at=second["at"], key="Gong2010")
    assert refs(writer).count("Gong2010") == 1 and [repair["kind"] for repair in writer.ask("library")["repairs"]] == ["lost"]
    writer.go("undo")
    assert refs(writer).count("Gong2010") == 2


def test_a_new_item_for_a_key_that_is_cited_already(writer):
    writer.write({"main.tex": MAIN.replace("The end", r"\cite{Treloar1975} The end")})
    made = writer.ask("save_item", item="", form=FORM | {"title": "Rubber", "key": "Treloar1975"}, collection="")
    assert made["wrote"] == ["refs.bib"] and "@article{Treloar1975," in refs(writer) and writer.ask("library")["repairs"] == []
    writer.go("undo")
    assert refs(writer) == REFS


def test_a_key_that_belongs_to_another_work_in_the_paper(writer):
    writer.write({"refs.bib": REFS.replace("Why are double network hydrogels so tough?", "Something else")})
    writer.ask("library")
    gong = items(writer)["Gong2010"]["id"]
    writer.write({"refs.bib": REFS})
    with pytest.raises(Problem, match="Another work already has the key Gong2010"):
        writer.ask("add_entries", items=[gong])


def test_the_editor_gets_the_change_and_makes_it_itself(writer):
    library = items(writer)
    text = "\\begin{document}😀 Tough gels \\cite{Sun2012}. More\\end{document}"
    at = to_screen(text, text.index("}. More") + 1)
    edit = writer.ask("citation_edit", file="main.tex", text=text, at=at, items=[library["Gong2010"]["id"]], remove="")
    assert edit == {"from": at - 1, "to": at - 1, "insert": ",Gong2010"}
    edit = writer.ask("citation_edit", file="main.tex", text=text, at=at, items=[], remove="Sun2012")
    assert text[from_screen(text, edit["from"]):from_screen(text, edit["to"])] == r" \cite{Sun2012}"
    assert writer.ask("citation_edit", file="main.tex", text=text, at=at, items=[], remove="Other") is None
    assert main(writer) == MAIN


def test_the_library_works_without_a_paper(author):
    item = add(author, title="T", authors="A B", year="2001")
    found = author.ask("library")
    assert not found["has_paper"] and found["problem"] == "" and found["items"][0]["key"] == "B2001"
    with pytest.raises(Problem, match="Link your paper first"):
        author.ask("cite_items", items=[item], file="main.tex", at=0)


def test_the_library_is_saved_with_the_project(author):
    item = add(author, title="T", authors="A B", year="2001")
    change(author, item, "note", "Mine")
    author.workspace.save()
    folder = author.workspace.project.folder
    first = author.workspace.project.state.library
    author.set(1, "5")
    author.workspace.save()
    assert author.workspace.project.state.library == first and len(list((folder / "data/library").iterdir())) == 1
    author.workspace.project.close()
    project = Project.open(folder)
    try:
        assert Workspace(project).library.items[0].note == "Mine"
    finally:
        project.close()


def _places(value, path=()):
    yield path
    for key, one in value.items() if isinstance(value, dict) else enumerate(value) if isinstance(value, list) else ():
        yield from _places(one, (*path, key))


def test_a_new_item_without_an_author_or_a_year_gets_a_key_too(author):
    for key in ("Item", "Itemb"):
        seen = author.ask("check_item", item="", form=FORM | {"title": "A website"})
        assert seen["wrong"] == {} and seen["key"] == key
        assert author.ask("save_item", item="", form=FORM | {"title": "A website"}, collection="")["key"] == key


def test_a_strange_library_gives_a_plain_sentence(author):
    made = author.ask("save_collection", collection="", name="Gels")["collection"]
    author.ask("save_item", item="", form=FORM | {"title": "T", "authors": "A B", "year": "2001"}, collection=made)
    path = str(FIXTURES / "library" / "My Library.bib")
    seen = author.ask("review_import", path=path)
    author.ask("import_references", path=path, stamp=seen["stamp"], ways={}, left_out=[], collection="New", with_tags=True)
    whole = json.loads(json.dumps(author.workspace.library.to_json()))
    assert json.loads(json.dumps(Library.from_json(whole).to_json())) == whole
    whole["items"], whole["imports"][0]["entries"] = whole["items"][:2], whole["imports"][0]["entries"][:2]
    for path in _places(whole):
        for strange in (None, 7, -1.5, "", "x" * 200_001, "a } b", [], {}, ["../x"], True):
            changed = json.loads(json.dumps(whole))
            place = changed
            for key in path[:-1]:
                place = place[key]
            if path:
                place[path[-1]] = strange
            try:
                Library.from_json(changed if path else strange)
            except Problem as problem:
                assert str(problem) == "This project is damaged: its library of references cannot be read."
