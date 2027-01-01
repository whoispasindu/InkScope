"""Reading .bib files of other programs, and changing one entry without touching anything else."""
import time

import pytest

from conftest import FIXTURES
from inkscope.bibtex_reader import read_bibtex
from inkscope.bibtex_text import fits, latex, readable, typed
from inkscope.bibtex_writer import changed_entry, entry_text, with_entry, without_entry
from inkscope.library_items import complete
from inkscope.reference_facts import family_name, free_key, new_key, short_authors, split_names, typed_name

ZOTERO = (FIXTURES / "library" / "My Library.bib").read_text("utf-8")


def only(text):
    file = read_bibtex(text)
    assert not file.bad and len(file.entries) == 1
    return file.entries[0]


def test_a_file_from_zotero():
    file = read_bibtex(ZOTERO)
    assert [entry.key for entry in file.entries] == ["sun_highly_2012", "Student1908", "calvert_hydrogels_2009", "Treloar1975", "Hunter2007", "muller_2011"]
    sun = file.entries[0]
    assert (sun.type, sun.fields["pages"], sun.fields["month"], sun.line) == ("article", "133--136", "sep", 2)
    assert ZOTERO[sun.start:sun.end].startswith("@article{sun_highly_2012,") and ZOTERO[sun.start:sun.end].endswith("\n}")


def test_an_entry_with_a_missing_bracket_does_not_hide_the_others():
    bad = read_bibtex(ZOTERO).bad[0]
    title = next(number for number, line in enumerate(ZOTERO.split("\n"), 1) if "isotropic" in line)
    assert (bad.key, bad.wrong_line, bad.why) == ("Ogden1972", title, f"A }} is missing in line {title}")
    assert bad.lines[0] == "@article{Ogden1972," and bad.lines[-1] == "}"


@pytest.mark.parametrize("text, key, fields", [
    ('@Article(a1, Title = "A {"}quote{"}", year = 2001)', "a1", {"title": 'A {"}quote{"}', "year": "2001"}),
    ("@string{nat = {Nature}}\n@article{a, journal = nat # { Physics}, month = 3 # \"~\" # mar}", "a", {"journal": "Nature Physics", "month": "3~mar"}),
    ("words of a person, me at home\n@comment{jabref-meta: x}\n@misc{k\n, note={a\n  b}}", "k", {"note": "a b"}),
    ("@preamble{\"\\newcommand\"}@book{DBLP:conf/a/b, title={T}, title={U},}", "DBLP:conf/a/b", {"title": "T"}),
    ("@misc{x}", "x", {}),
    ("@misc{title = {No key}}", "", {"title": "No key"}),
    ("@misc{x, title = {One} year = {2001}}", "x", {"title": "One", "year": "2001"}),
])
def test_every_way_to_write_an_entry(text, key, fields):
    entry = only(text)
    assert (entry.key, entry.fields) == (key, fields)


@pytest.mark.parametrize("text, line", [
    ("@article{a,\n title = {T,\n year = {2001}\n}\n@misc{b}", 2),
    ("@article{a,\n title = {T},\n year = {2001}\n\n@misc{b}", 3),
    ('@article{a,\n title = "T,\n year = {2001}\n}\n@misc{b}', 2),
    ("@article{a,\n title = {T},\n !!\n}\n@misc{b}", 3),
])
def test_the_line_of_a_mistake(text, line):
    file = read_bibtex(text)
    assert [entry.key for entry in file.entries] == ["b"] and [bad.wrong_line for bad in file.bad] == [line]


@pytest.mark.parametrize("text", ["@a{" * 40_000, "@misc{a, b = {" + "{" * 200_000, "@misc{a" + " " * 200_000, "@misc{a, b = " + "x # " * 50_000, "@" * 200_000, '@misc{a, b = "' + "\n" * 200_000, "@string{a = {xxxxxxxxxx}}" + "@string{a = a # a}" * 40, "@misc{a,b={}" + ",\n b = {" * 30_000])
def test_a_strange_file_takes_no_time(text):
    start = time.perf_counter()
    try:
        read_bibtex(text)
    except Exception as error:
        assert "more than" in str(error)
    assert time.perf_counter() - start < 3


@pytest.mark.parametrize("raw, seen, form", [
    (r"M{\"u}ller and Garc{\'\i}a", "Müller and García", "Müller and García"),
    (r'{\"{U}}ber \v{S}koda {\O}rsted \ss{} \aa', "Über Škoda Ørsted ß å", "Über Škoda Ørsted ß å"),
    (r"Science \& Engineering, 5\% of {DNA}", "Science & Engineering, 5% of DNA", "Science & Engineering, 5% of {DNA}"),
    ("133--136", "133–136", "133–136"),
    (r"{$\alpha$}-Gel in H$_2$O", "α-Gel in H2O", r"{$\alpha$}-Gel in H$_2$O"),
    (r"The \emph{new} ``test''", "The new “test”", r"The \emph{new} ``test''"),
])
def test_the_three_forms_of_a_text(raw, seen, form):
    assert readable(raw) == seen and typed(raw) == form


def test_typed_text_works_in_latex():
    assert latex("Science & Engineering 5% a_b – $a_1 & b$") == r"Science \& Engineering 5\% a\_b -- $a_1 & b$"
    assert latex(typed(r"Science \& more, 1--2, {DNA}")) == r"Science \& more, 1--2, {DNA}"
    assert fits("a {b} c") and not fits("a } { c")


@pytest.mark.parametrize("name, family, form", [
    ("Sun, Jeong-Yun", "Sun", "Jeong-Yun Sun"), ("Jeong-Yun Sun", "Sun", "Jeong-Yun Sun"), ("{Student}", "Student", "{Student}"), ("Student", "Student", "Student"),
    ("{World Health Organization}", "World Health Organization", "{World Health Organization}"), ("van Gogh, Vincent", "van Gogh", "van Gogh, Vincent"),
    ("Vincent van Gogh", "van Gogh", "Vincent van Gogh"), (r"Garc{\'i}a M{\'a}rquez, Ana", "García Márquez", "García Márquez, Ana"), ("King, Jr, Martin", "King", "King, Jr, Martin"),
])
def test_names(name, family, form):
    assert family_name(name) == family and typed_name(name) == form


def test_lists_of_authors():
    assert split_names("A, B and {C and D} AND E") == ["A, B", "{C and D}", "E"]
    assert [short_authors({"author": value}) for value in ("", "Calvert, Paul", "Li, J and Mooney, D", "A and B and C", "A and others")] == ["", "Calvert", "Li & Mooney", "A et al.", "A et al."]


def test_keys():
    assert new_key({"author": r"M{\"u}ller, J", "date": "2011-05"}, []) == "Muller2011"
    assert free_key("Student1908", ["student1908", "Student1908b"]) == "Student1908c"
    assert free_key("A", ["A", *(f"A{end}" for end in "bcdefghijklmnopqrstuvwxyz")]) == "A-27"


def test_a_chapter_gets_the_facts_of_its_book():
    chapter, book = complete(read_bibtex("@inbook{c, crossref = {B}, title = {Chapter}}\n@book{b, title = {Book}, year = 2001, file = {x}}").entries)
    assert chapter == {"title": "Chapter", "booktitle": "Book", "year": "2001"} and book["title"] == "Book"


REFS = """% My sources. Do not sort them.
@article{Sun2012,
  author  = {Sun, J.},
  title   = {Highly stretchable},
  journal = {Nature},
  year    = {2012},
  volume  = {489},
  pages   = {133--136}
}

@Book{ other , title="Kept  as it is", year = 2001 }
"""


def test_a_new_field_adds_one_line():
    sun = read_bibtex(REFS).entries[0]
    new = changed_entry(REFS, sun, "article", "Sun2012", {"number": "7414"})
    assert new == REFS.replace("{489},\n", "{489},\n  number  = {7414},\n")
    with_doi = changed_entry(REFS, sun, "article", "Sun2012", {"doi": "10.1/x"})
    assert with_doi == REFS.replace("{133--136}\n", "{133--136},\n  doi     = {10.1/x}\n")
    assert only(with_doi.partition("@Book")[0]).fields["doi"] == "10.1/x"


def test_other_changes_of_an_entry():
    sun, other = read_bibtex(REFS).entries
    assert changed_entry(REFS, sun, "article", "Sun2012", {"journal": "", "year": "2013"}) == REFS.replace("  journal = {Nature},\n", "").replace("{2012}", "{2013}")
    assert changed_entry(REFS, other, "misc", "New1", {"title": "New"}) == REFS.replace('@Book{ other , title="Kept  as it is"', "@misc{ New1, title={New}")
    last = changed_entry(REFS, sun, "article", "Sun2012", {"pages": ""})
    assert "pages" not in last and len(read_bibtex(last).entries) == 2
    assert read_bibtex(changed_entry("@misc{x}", only("@misc{x}"), "misc", "x", {"title": "T", "year": "1"})).entries[0].fields == {"title": "T", "year": "1"}


def test_entries_come_and_go():
    entry = entry_text("article", "A1", {"title": "T", "author": "A and B", "month": "jan", "year": "2001"})
    assert entry == "@article{A1,\n  author = {A and B},\n  title  = {T},\n  year   = {2001},\n  month  = jan\n}"
    more = with_entry(REFS, entry)
    assert more == f"{REFS}\n{entry}\n"
    assert without_entry(more, read_bibtex(more).entries[1]) == REFS.partition("@Book")[0] + entry + "\n"
    assert with_entry("", entry) == entry + "\n"


@pytest.mark.parametrize("written, value", [("{rubber\n   stress}", "rubber; stress"), ("{rubber, soft\n gels}", "rubber, soft gels"), ("{one thing}", "one thing"), ("rubber", "rubber"), ("{}", ""), ('"a" # "b"', "ab")])
def test_keywords_on_lines_of_their_own(written, value):
    assert only(f"@misc{{k, keywords = {written}, note = {{a\nb}}}}").fields == {"keywords": value, "note": "a b"}


def test_many_spaces_in_keywords_are_quick():
    assert only(f"@misc{{k, keywords = {{{' ' * 400_000}x\n{' ' * 400_000}y}}}}").fields["keywords"] == "x; y"
