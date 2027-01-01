"""What a source is: its kind, its authors, and where it was published. BibTeX has other field names for each kind, and programs use them differently."""
import itertools
import re
import unicodedata
from collections.abc import Collection, Mapping

from .bibtex_text import readable, typed

KINDS = ("article", "book", "incollection", "inproceedings", "phdthesis", "techreport", "misc")
OTHER_TYPES = {
    "conference": "inproceedings", "inbook": "incollection", "suppbook": "incollection", "suppcollection": "incollection", "inreference": "incollection",
    "mastersthesis": "phdthesis", "thesis": "phdthesis", "report": "techreport", "manual": "techreport", "standard": "techreport",
    "booklet": "book", "proceedings": "book", "collection": "book", "mvbook": "book", "mvproceedings": "book", "mvcollection": "book", "reference": "book", "periodical": "article", "suppperiodical": "article",
}
# Where the work was published. The first name is what InkScope writes, the others are what it also understands.
PLACES = {
    "article": ("journal", "journaltitle", "booktitle"), "book": ("publisher", "organization"), "incollection": ("booktitle", "maintitle"), "inproceedings": ("booktitle", "eventtitle", "series"),
    "phdthesis": ("school", "institution"), "techreport": ("institution", "organization", "publisher"), "misc": ("howpublished", "publisher", "organization", "archiveprefix", "eprinttype"),
}
VOLUME, NUMBER, PAGES, YEAR = ("volume",), ("number", "issue"), ("pages",), ("year", "date")
STRICT_KEY = re.compile(r"[A-Za-z][A-Za-z0-9_:.+-]*")
KEY = re.compile(r"[^\s,{}()%#\\~\"'=$^&@\x00-\x1f]{1,200}")  # What LaTeX and BibTeX accept, such as DBLP:conf/a/b
AND = re.compile(r"\s+and\s+", re.IGNORECASE)
DOI_START = re.compile(r"^\s*(?:https?://)?(?:dx\.)?(?:doi\.org/|doi:\s*)", re.IGNORECASE)


def kind_of(type: str) -> str:
    return type if type in KINDS else OTHER_TYPES.get(type, "misc")


def used_name(fields: Mapping[str, str], names: tuple[str, ...]) -> str:
    """The field that this entry uses for a value, or the usual one if it has none"""
    return next((name for name in names if fields.get(name)), names[0])


def year_of(fields: Mapping[str, str]) -> str:
    """A date such as 2012-09 has the year at its start."""
    year = readable(fields.get(used_name(fields, YEAR), ""))
    return year[:4] if "year" not in fields and re.match(r"\d{4}", year) else year


def doi_of(fields: Mapping[str, str]) -> str:
    return DOI_START.sub("", fields.get("doi", "").replace("\\_", "_").replace("{", "").replace("}", "")).strip()


def place_of(type: str, fields: Mapping[str, str]) -> str:
    return readable(fields.get(used_name(fields, PLACES[kind_of(type)]), ""))


def split_names(value: str) -> list[str]:
    """The names of an author field as they stand there. An “and” in brackets belongs to the name of a group."""
    names, depth, start = [], 0, 0
    for found in re.finditer(r"[{}]|\s+[Aa][Nn][Dd](?=\s)", value):
        if found[0] == "{":
            depth += 1
        elif found[0] == "}":
            depth -= 1
        elif depth <= 0:
            names.append(value[start:found.start()])
            start = found.end()
    return [name.strip() for name in (*names, value[start:]) if name.strip()]


def typed_name(name: str) -> str:
    """“Sun, Jeong-Yun” becomes “Jeong-Yun Sun”. A family name with several words keeps its comma, or nobody could find it again."""
    words = typed(name)
    last, comma, first = (part.strip() for part in words.partition(","))
    return f"{first} {last}" if comma and first and "," not in first and " " not in last else words


def family_name(name: str) -> str:
    """The name that stands in lists, such as “van Gogh” or “World Health Organization”"""
    if name.startswith("{") and name.endswith("}") and name.count("{") == 1:
        return readable(name)
    last, comma, _ = name.partition(",")
    if comma:
        return readable(last)
    words = re.findall(r"(?:\{[^{}]*\}|[^\s{}])+", name) or [name]
    small = next((i for i, word in enumerate(words[:-1]) if i and word[:1].islower()), len(words) - 1)
    return readable(" ".join(words[small:]))


def authors_of(fields: Mapping[str, str]) -> list[str]:
    """As they stand in the file. A book can have editors only."""
    return split_names(fields.get("author") or fields.get("editor", ""))


def short_authors(fields: Mapping[str, str]) -> str:
    """“Calvert”, “Li & Mooney” or “Sun et al.”"""
    names = [family_name(name) for name in authors_of(fields)]
    return f"{names[0]} et al." if len(names) > 2 or names[1:] == ["others"] else " & ".join(names)


def free_key(wanted: str, taken: Collection[str]) -> str:
    """Student1908, Student1908b, Student1908c, … LaTeX makes no difference between large and small letters in some places, so InkScope makes none."""
    return next_free_key(wanted, {key.lower() for key in taken})


def next_free_key(wanted: str, used: set[str]) -> str:
    """The same, with the used keys in small letters"""
    if wanted.lower() not in used:
        return wanted
    ends = itertools.chain("bcdefghijklmnopqrstuvwxyz", (f"-{number}" for number in itertools.count(len(used) + 1)))
    return next(wanted + end for end in ends if (wanted + end).lower() not in used)


def new_key(fields: Mapping[str, str], taken: Collection[str]) -> str:
    """The family name of the first author and the year"""
    names = authors_of(fields)
    plain = unicodedata.normalize("NFD", family_name(names[0]) if names else "")
    return free_key((re.sub(r"[^A-Za-z]", "", plain) or "Item") + re.sub(r"\D", "", year_of(fields))[:4], taken)


def same_words(value: str) -> str:
    """For comparing titles: without signs, spaces, and the size of letters"""
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKD", readable(value)).casefold())
