"""Importing a .bib file: what the review says, what the import does, and that no key of a cited item ever changes."""
import shutil

import pytest

from conftest import FIXTURES
from inkscope.problems import Problem
from test_library import MAIN, REFS, add, change, items, main, refs, writer  # noqa: F401

ZOTERO = FIXTURES / "library" / "My Library.bib"


@pytest.fixture
def file(tmp_path):
    return shutil.copy(ZOTERO, tmp_path / "My Library.bib")


@pytest.fixture
def reader(writer):  # noqa: F811
    """An author who also has two works that are in the file in another form"""
    add(writer, title="The probable error of a mean", authors="Student", year="1908", place="Biometrika", doi="10.1093/biomet/6.1.1")
    add(writer, title="Hydrogels for Soft Machines", authors="Paul Calvert", year="2009", place="Advanced Materials", doi="10.1002/adma.200800534")
    return writer


def review(author, file):
    found = author.ask("review_import", path=str(file))
    return found, {group["id"]: group["rows"] for group in found["groups"]}


def bring(author, file, ways=None, left_out=(), collection="Rubber", with_tags=True):
    return author.ask("import_references", path=str(file), stamp=author.ask("review_import", path=str(file))["stamp"], ways=ways or {}, left_out=list(left_out), collection=collection, with_tags=with_tags)


def by_key(rows):
    return {row["key"]: row for row in rows}


def test_the_review_before_a_first_import(reader, file):
    found, groups = review(reader, file)
    assert (found["again"], found["count"], found["name"]) == (False, 7, "My Library.bib")
    ask, new = by_key(groups["ask"]), by_key(groups["new"])
    assert ask["Student1908b"]["head"] == "Two different works have the key Student1908" and [way["id"] for way in ask["Student1908b"]["ways"]] == ["new", "skip"]
    assert ask["Calvert2009"]["head"] == "This looks like a work that you already have" and ask["Calvert2009"]["ways"][1]["key"] == "calvert_hydrogels_2009"
    assert list(new) == ["Treloar1975", "Hunter2007", "muller_2011"] and new["Hunter2007"]["ways"][0]["what"] == "Will be added, pages missing"
    same = groups["same"][0]
    assert same["key"] == "Sun2012" and same["note"] == "The paper cites this item in 3 places, so its key stays Sun2012."
    bad = groups["bad"][0]
    assert bad["title"] == "Entry Ogden1972" and [line["text"].strip() for line in bad["lines"] if line["wrong"]] == ["title   = {Large deformation isotropic elasticity,"]
    assert len(items(reader)) == 4 and main(reader) == MAIN and refs(reader) == REFS


def test_a_first_import(reader, file):
    before = items(reader)
    answer = bring(reader, file)
    now = items(reader)
    assert answer["added"] == 4 and answer["wrote"] == [] and all(now[key] == before[key] for key in before)
    assert set(now) - set(before) == {"Student1908b", "Treloar1975", "Hunter2007", "muller_2011"}
    assert (now["muller_2011"]["by"], now["muller_2011"]["title"]) == ("Müller et al.", "Über die Dehnung von α-Gel")
    rubber = reader.ask("library")["collections"][0]
    assert rubber["name"] == "Rubber" and list(now["Treloar1975"]["collections"]) == [rubber["id"]]
    assert main(reader) == MAIN and refs(reader) == REFS
    reader.go("undo")
    assert items(reader) == before


def test_other_choices(reader, file):
    _, groups = review(reader, file)
    ids = {row["key"]: row["id"] for rows in groups.values() for row in rows}
    bring(reader, file, {ids["Student1908b"]: "skip", ids["Calvert2009"]: "new"}, [ids["Treloar1975"]], collection="")
    assert set(items(reader)) == {"Sun2012", "Gong2010", "Student1908", "Calvert2009", "calvert_hydrogels_2009", "Hunter2007", "muller_2011"}
    with pytest.raises(Problem, match="does not fit"):
        bring(reader, file, {ids["Student1908b"]: "other"})


def test_keywords_become_tags_and_paths_are_left_out(author, file):
    bring(author, file)
    sun = items(author)["sun_highly_2012"]
    assert list(sun["tags"]) == ["hydrogels", "Mechanics"]
    shown = author.ask("library_item", item=sun["id"])
    assert shown["abstract"].endswith("20% or more.") and "someone" not in shown["entry"] and "month" in shown["entry"] and "scaffolds" not in shown["entry"]


def test_the_same_file_again_changes_nothing(reader, file):
    bring(reader, file)
    before = items(reader)
    found, groups = review(reader, file)
    assert found["again"] and found["same"] == 6 and list(groups) == ["bad"]
    bring(reader, file)
    assert items(reader) == before and main(reader) == MAIN and refs(reader) == REFS


def test_a_second_import_keeps_the_choice_about_tags(reader, file):
    bring(reader, file, with_tags=False)
    file.write_text(ZOTERO.read_text("utf-8") + "\n@book{New2026,\n\ttitle = {New},\n\tauthor = {New, Ann},\n\tyear = {2026},\n\tkeywords = {gels},\n}\n", "utf-8")
    bring(reader, file)
    assert not items(reader)["New2026"]["tags"]


def test_a_work_with_another_key_in_the_file_is_the_same_work(reader, file):
    bring(reader, file)
    key = next(key for key, item in items(reader).items() if item["title"].startswith("Highly"))
    item = items(reader)[key]["id"]
    again = ZOTERO.read_text("utf-8").replace("{sun_highly_2012,", "{sunHighlyStretchable2012,")
    file.write_text(again, "utf-8")
    found, groups = review(reader, file)
    assert found["same"] == 6 and list(groups) == ["bad"]  # Nothing but the key is new, and InkScope does not use it.
    file.write_text(again.replace("volume = {489}", "volume = {490}"), "utf-8")
    found, groups = review(reader, file)
    assert list(groups) == ["ask", "bad"] and [row["key"] for row in groups["ask"]] == [key]
    bring(reader, file, left_out=[groups["ask"][0]["id"]])
    assert list(review(reader, file)[1]) == ["ask", "bad"]  # Left out now, so InkScope asks again.
    bring(reader, file)
    assert items(reader)[key]["id"] == item and items(reader)[key]["volume"] == "490" and main(reader) == MAIN
    assert review(reader, file)[0]["same"] == 6


def test_a_newer_file(reader, file, tmp_path):
    bring(reader, file)
    hunter, treloar = items(reader)["Hunter2007"]["id"], items(reader)["Treloar1975"]["id"]
    form = reader.ask("library_item", item=treloar)["form"]
    reader.ask("save_item", item=treloar, form=form | {"place": "OUP"}, collection="")
    text = ZOTERO.read_text("utf-8")
    text = text.replace("\tvolume = {489},", "\tvolume = {489},\n\tnumber = {7414},").replace("\tnumber = {3},", "\tnumber = {3},\n\tpages = {90--95},")
    text = text.replace("publisher = {Oxford University Press}", "publisher = {Clarendon Press}").replace("isotropic elasticity,", "isotropic elasticity},")
    text = text[:text.index("@inproceedings")]
    (tmp_path / "My Library.bib").write_text(text, "utf-8")
    found, groups = review(reader, file)
    ask = by_key(groups["ask"])
    assert list(groups) == ["ask", "new", "gone"] and [row["key"] for row in groups["new"]] == ["Ogden1972"] and [row["key"] for row in groups["gone"]] == ["muller_2011"]
    assert [way["id"] for way in ask["Treloar1975"]["ways"]] == ["mine", "file"] and not ask["Treloar1975"]["can"]
    assert ask["Sun2012"]["ways"][0]["what"] == "Adds the issue, key stays" and ask["Sun2012"]["in_paper"] and not ask["Hunter2007"]["in_paper"]
    answer = bring(reader, file)
    now = items(reader)
    assert (answer["added"], answer["changed"], answer["wrote"]) == (1, 2, ["refs.bib"])
    assert (now["Sun2012"]["number"], now["Hunter2007"]["pages"], now["Treloar1975"]["place"]) == ("7414", "90–95", "OUP") and "muller_2011" in now
    assert refs(reader) == REFS.replace("{489},\n", "{489},\n  number  = {7414},\n") and main(reader) == MAIN
    assert list(now["Ogden1972"]["collections"]) == list(now["Hunter2007"]["collections"]) != []
    reader.go("undo")
    assert refs(reader) == REFS and items(reader)["Hunter2007"]["pages"] == "" and hunter


def test_the_text_of_the_file_if_the_user_wants_it(reader, file, tmp_path):
    bring(reader, file)
    treloar = items(reader)["Treloar1975"]["id"]
    form = reader.ask("library_item", item=treloar)["form"]
    reader.ask("save_item", item=treloar, form=form | {"place": "OUP"}, collection="")
    (tmp_path / "My Library.bib").write_text(ZOTERO.read_text("utf-8").replace("publisher = {Oxford University Press}", "publisher = {Clarendon Press}"), "utf-8")
    _, groups = review(reader, file)
    bring(reader, file, {groups["ask"][0]["id"]: "file"})
    assert items(reader)["Treloar1975"]["place"] == "Clarendon Press"
    assert review(reader, file)[0]["same"] == 6


def test_an_item_in_the_trash_stays_there_and_a_deleted_one_needs_a_yes(author, file):
    bring(author, file)
    one, other = items(author)["Treloar1975"]["id"], items(author)["Hunter2007"]["id"]
    change(author, one, "trash")
    change(author, other, "trash")
    author.ask("delete_items", items=[other])
    _, groups = review(author, file)
    assert [(row["key"], row["on"]) for row in groups["new"]] == [("Hunter2007", False)]
    bring(author, file, left_out=[groups["new"][0]["id"]])
    assert items(author)["Treloar1975"]["trashed"] and "Hunter2007" not in items(author)


def test_an_import_can_repair_a_citation(writer, file):  # noqa: F811
    writer.write({"main.tex": MAIN.replace("The end", r"\cite{Treloar1975} The end")})
    assert [repair["kind"] for repair in writer.ask("library")["repairs"]] == ["lost"]
    bring(writer, file)
    assert [repair["kind"] for repair in writer.ask("library")["repairs"]] == ["absent"]


def test_two_works_with_one_key_in_one_file(author, tmp_path):
    (tmp_path / "two.bib").write_text("@misc{a, title={One}, year=2001}\n@misc{A, title={Two}, year=2001}\n@misc{a, title={One}, year=2001}\n@misc{, title={Three}, author={Li, J}, year=2003}\n@misc{b c, title={Four}}", "utf-8")
    bring(author, tmp_path / "two.bib")
    assert set(items(author)) == {"a", "Ab", "Li2003", "bc"}


def test_files_that_are_no_library(author, tmp_path):
    (tmp_path / "x.bib").write_bytes(bytes(range(256)) * 50)
    with pytest.raises(Problem, match="no references"):
        author.ask("review_import", path=str(tmp_path / "x.bib"))
    (tmp_path / "y.bib").write_text("@misc{a, title={One}}", "utf-8")
    with pytest.raises(Problem, match="changed in this moment"):
        author.ask("import_references", path=str(tmp_path / "y.bib"), stamp="old", ways={}, left_out=[], collection="", with_tags=True)


# How these programs write an entry, with the fields that belong only to their user
OTHER_PROGRAMS = {
    "Mendeley": r"""Automatically generated by Mendeley Desktop 1.19.8
Any changes to this file will be lost if it is regenerated by Mendeley.

@article{Ogden1972a,
abstract = {Large strains.},
annote = {SECRET},
author = {Ogden, R. W. and M{\"{u}}ller, Jos{\'{e}}},
doi = {10.1098/rspa.1972.0026},
file = {:C$\backslash$:/Users/SECRET/paper.pdf:pdf},
journal = {Proc. R. Soc. A},
keywords = {rubber,stress},
mendeley-groups = {SECRET},
mendeley-tags = {rubber},
month = {feb},
number = {1567},
pages = {565--584},
title = {{Large deformation isotropic elasticity}},
url = {https://royalsocietypublishing.org/doi/10.1098/rspa.1972.0026},
volume = {326},
year = {1972}
}
""",
    "JabRef": r"""% Encoding: UTF-8

@Article{Ogden1972a,
  author    = {Ogden, R. W. and Müller, José},
  journal   = {Proc. R. Soc. A},
  title     = {Large deformation isotropic elasticity},
  year      = {1972},
  month     = feb,
  number    = {1567},
  pages     = {565--584},
  volume    = {326},
  abstract  = {Large strains.},
  comment   = {SECRET},
  doi       = {10.1098/rspa.1972.0026},
  file      = {:SECRET/paper.pdf:PDF},
  groups    = {SECRET},
  keywords  = {rubber, stress},
  owner     = {SECRET},
  timestamp = {2027-01-02},
}

@Comment{jabref-meta: databaseType:bibtex;}

@Comment{jabref-meta: grouping:
0 AllEntriesGroup:;
1 StaticGroup:SECRET\;0\;1\;\;\;\;;
}
""",
    "EndNote": """@article{Ogden1972a,
   author = {Ogden, R. W. and Müller, José},
   title = {Large deformation isotropic elasticity},
   journal = {Proc. R. Soc. A},
   volume = {326},
   number = {1567},
   pages = {565-584},
   abstract = {Large strains.},
   keywords = {rubber
stress},
   DOI = {10.1098/rspa.1972.0026},
   year = {1972},
   type = {Journal Article}
}
""",
    "Better BibTeX for BibLaTeX": r"""@article{Ogden1972a,
  title = {Large Deformation Isotropic Elasticity},
  author = {Ogden, R. W. and Müller, José},
  date = {1972-02},
  journaltitle = {Proc. R. Soc. A},
  volume = {326},
  number = {1567},
  pages = {565--584},
  doi = {10.1098/rspa.1972.0026},
  abstract = {Large strains.},
  langid = {english},
  keywords = {rubber,stress},
  annotation = {SECRET},
  file = {C\:\\Users\\SECRET\\paper.pdf}
}
""",
}


@pytest.mark.parametrize("program", OTHER_PROGRAMS)
def test_files_of_other_programs(reader, tmp_path, program):
    file = tmp_path / f"{program}.bib"
    file.write_bytes(OTHER_PROGRAMS[program].replace("\n", "\r\n").encode("utf-8-sig"))
    found, groups = review(reader, file)
    assert (found["count"], list(groups)) == (1, ["new"])
    bring(reader, file)
    item = items(reader)["Ogden1972a"]
    form = reader.ask("library_item", item=item["id"])["form"]
    assert item["by"] == "Ogden & Müller" and item["title"].lower() == "large deformation isotropic elasticity"
    assert [form[name] for name in ("year", "place", "volume", "number", "doi", "abstract")] == ["1972", "Proc. R. Soc. A", "326", "1567", "10.1098/rspa.1972.0026", "Large strains."]
    assert sorted(item["tags"]) == ["rubber", "stress"]
    reader.ask("add_entries", items=[item["id"]])
    assert "Ogden1972a" in refs(reader) and "SECRET" not in refs(reader) and "1972" in refs(reader)
    assert review(reader, file)[0]["same"] == 1
