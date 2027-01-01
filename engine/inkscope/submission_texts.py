"""Words in the files of a paper that nobody sees in the PDF but a journal can read: comments, private lines of a .bib file, and folders of this computer."""
import re
from bisect import bisect_right
from collections.abc import Iterable, Iterator
from typing import NamedTuple

from .bibtex_reader import BibFile, read_bibtex
from .bibtex_writer import whole_field
from .latex_text import LatexText
from .library_records import is_private
from .new_paper import RESULTS_COMMENT, SOURCES

# A folder with the name of a person, or any full path of Windows. Not a part of a web address.
OWN_FOLDER = re.compile(r"(?<![\w\\])[A-Za-z]:(?:/(?=\w)|\\{1,2}(?:Users|Documents and Settings)\\)[^\s{}%\"<>|,;]*|(?<![\w.~/-])/(?:Users|home)/[^\s/{}%\"<>|,;]+/[^\s{}%\"<>|,;]*|\bfile:/{2,3}[^\s{}%\"<>|,;]+")
DRAFT_WORD = re.compile(r"\b(?:TODO|FIXME|XXX)\b|\\todo\b")
BY_KEYWORD = re.compile(r"\b(?:not)?keyword\s*=")  # A paper that sorts its list of references by keywords
OURS = {line for line in (RESULTS_COMMENT, *SOURCES.splitlines()) if line}  # InkScope wrote these comments into a new paper.


class Words(NamedTuple):
    start: int
    end: int


class PrivateLine(NamedTuple):
    start: int  # With its comma and its line
    end: int
    line: int
    field: str  # Empty for a comment of another program
    value: str
    has_folder: bool


def _cut(text: str, places: Iterable[tuple[int, int]], keep_lines: bool = False) -> str:
    """The text without these places, which are in order. With `keep_lines`, every later line keeps its number."""
    parts, place = [], 0
    for start, end in places:
        parts += [text[place:start], "\n" * text.count("\n", start, end) if keep_lines else ""]
        place = max(place, end)
    return "".join([*parts, text[place:]])


def _says_something(text: str) -> bool:
    return any(letter.isalnum() for letter in text)


def comments_in(text: LatexText) -> list[Words]:
    """The words of every comment, without the `%`, and everything after the end of the paper"""
    end = text.seen.find(r"\end{document}")
    last = len(text.text) if end < 0 else end + len(r"\end{document}")
    found = [Words(*one) for one in text.comments if one[0] < last]
    return [one for one in [*found, Words(last, len(text.text))] if _says_something(words := text.text[one.start:one.end]) and f"%{words}".strip() not in OURS]


def without_comments(text: LatexText) -> str:
    """Every line keeps its number. The `%` stays, because it can change the space between two words."""
    return _cut(text.text, comments_in(text), keep_lines=True)


def drafts_in(text: LatexText) -> list[Words]:
    """Words such as TODO that are in the PDF too"""
    return [Words(*found.span()) for found in DRAFT_WORD.finditer(text.seen)]


def folders_in(text: str) -> list[Words]:
    return [Words(*found.span()) for found in OWN_FOLDER.finditer(text)]


def private_lines(file: BibFile, paper_uses_keywords: bool) -> list[PrivateLine]:
    """What other programs wrote into a .bib file for their own use. An abstract is public, so it can stay."""
    found, lines = [], [0, *(line.end() for line in re.finditer("\n", file.text))]
    for entry in file.entries:
        for field in entry.written:
            has_folder = bool(OWN_FOLDER.search(file.text, field.value_start, field.end))
            is_url_of_a_file = has_folder and field.name in ("url", "howpublished", "note", "doi")
            if (is_private(field.name) and field.name != "abstract" and not (paper_uses_keywords and field.name == "keywords")) or is_url_of_a_file:
                start, end = whole_field(file.text, field.start, field.end)
                found.append(PrivateLine(start, end, bisect_right(lines, field.start), field.name, field.value, has_folder))
    for start, end in file.comments:
        words = file.text[start:end]
        found.append(PrivateLine(start, end, bisect_right(lines, start), "", words, bool(OWN_FOLDER.search(words))))
    return sorted(found)


def without_private_lines(file: BibFile, paper_uses_keywords: bool) -> str:
    return _cut(file.text, [(one.start, one.end) for one in private_lines(file, paper_uses_keywords)])


def bib_comments(file: BibFile) -> list[Words]:
    """Lines with % between the entries. BibTeX skips them."""
    found = []
    for start, end in _between_entries(file):
        for line in re.finditer(r"^[ \t]*%(.*)$", file.text[start:end], re.MULTILINE):
            if line[0].strip() not in OURS and _says_something(line[1]):
                found.append(Words(start + line.start(1), start + line.end(1)))
    return found


def _between_entries(file: BibFile) -> Iterator[tuple[int, int]]:
    place = 0
    for start, end in sorted([*((entry.start, entry.end) for entry in file.entries), *file.comments]):
        yield place, start
        place = end
    yield place, len(file.text)


def without_bib_comments(text: str) -> str:
    return _cut(text, bib_comments(read_bibtex(text)))
