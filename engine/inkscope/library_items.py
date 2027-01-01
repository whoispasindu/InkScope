"""One item of the library: from an entry of a file, as a form for a person, and as a reader sees it."""
import re
from collections.abc import Collection, Mapping
from dataclasses import replace
from functools import partial
from typing import Any

from .bibtex_reader import BibEntry
from .bibtex_text import fits, latex, readable, typed
from .bibtex_writer import entry_text
from .ids import new_id
from .library_records import FIELD_NAME, LONGEST_NAME, LONGEST_NOTE, MOST_TAGS, TYPE, LibraryItem, is_private
from .problems import Problem
from .reference_facts import (
    AND, DOI_START, KEY, NUMBER, PAGES, PLACES, STRICT_KEY, VOLUME, YEAR, authors_of, doi_of, kind_of, new_key, place_of, short_authors, split_names, typed_name, used_name, year_of,
)

FORM = ("kind", "title", "authors", "place", "year", "volume", "number", "pages", "doi", "key", "abstract")
OWN_NOTES = ("annote", "annotation", "review")  # Where Mendeley and JabRef keep private notes
NEW = LibraryItem("", "", "article", {})


def complete(entries: Collection[BibEntry]) -> list[dict[str, str]]:
    """The fields of each entry. A chapter that names its book with `crossref` gets what only the book says."""
    by_key = {entry.key.lower(): entry.fields for entry in reversed(tuple(entries))}
    found = []
    for entry in entries:
        fields = dict(entry.fields)
        book = by_key.get(fields.pop("crossref", "").lower())
        if book and book is not entry.fields:
            shared = {name: value for name, value in book.items() if name not in ("title", "crossref") and not is_private(name)}
            fields = {"booktitle": book.get("title", "")} | shared | fields
        found.append({name: value for name, value in fields.items() if value})
    return found


def item_from(type: str, key: str, fields: Mapping[str, str]) -> LibraryItem:
    """A new item. Places of files on the computer of someone else are left out."""
    kept = {name: value for name, value in fields.items() if not is_private(name) and FIELD_NAME.fullmatch(name)}
    notes = "\n\n".join(readable(fields[name]) for name in OWN_NOTES if fields.get(name))
    return LibraryItem(new_id(), key, type if TYPE.fullmatch(type) else "misc", kept, readable(fields.get("abstract", "")), notes[:LONGEST_NOTE])


def usable_key(key: str) -> str:
    """Without the signs that LaTeX does not accept in a key. Empty if nothing is left."""
    return "".join(KEY.findall(key))[:200]


def tags_from(fields: Mapping[str, str], known: Mapping[str, str]) -> tuple[str, ...]:
    """The keywords of an entry. `known` has the tags of the library by their small letters, so “hydrogels” becomes “Hydrogels”."""
    words = readable(fields.get("keywords", ""))
    found = {word.casefold(): word for part in words.split(";" if ";" in words else ",") if (word := part.strip()) and len(word) <= LONGEST_NAME}
    return tuple(known.get(small, word) for small, word in found.items())[:MOST_TAGS]


def describe(item: LibraryItem) -> dict[str, Any]:
    """One row of the library"""
    fields = item.fields
    return {
        "id": item.id, "key": item.key, "kind": kind_of(item.type), "title": readable(fields.get("title", "")), "by": short_authors(fields), "authors": [readable(typed_name(name)) for name in authors_of(fields)],
        "year": year_of(fields), "place": place_of(item.type, fields), **{name: readable(fields.get(used_name(fields, names), "")) for name, names in (("volume", VOLUME), ("number", NUMBER), ("pages", PAGES))},
        "doi": doi_of(fields), "note": item.note, "tags": item.tags, "collections": item.collections, "trashed": item.trashed,
    }


def printed(item: LibraryItem) -> str:
    """One line for a list of references"""
    row = describe(item)
    names = [name for name in row["authors"] if name != "others"]
    who = f"{names[0]} and others" if len(names) > 3 or len(names) < len(row["authors"]) and names else " and ".join(part for part in (", ".join(names[:-1]), names[-1] if names else "") if part)
    title = row["title"] if row["title"].endswith(("?", "!", ".")) else f"{row['title']}."
    numbers = ":".join(part for part in (row["volume"], row["pages"]) if part)
    return " ".join(part for part in (who and f"{who.rstrip('.')}.", title, ", ".join(part for part in (row["place"], numbers, row["year"]) if part) + ".") if part)


def form_of(item: LibraryItem) -> dict[str, str]:
    fields = item.fields
    return {
        "kind": kind_of(item.type), "title": typed(fields.get("title", "")), "authors": "; ".join(typed_name(name) for name in authors_of(fields)),
        "place": typed(fields.get(used_name(fields, PLACES[kind_of(item.type)]), "")), "year": year_of(fields),
        **{name: typed(fields.get(used_name(fields, names), "")) for name, names in (("volume", VOLUME), ("number", NUMBER), ("pages", PAGES))},
        "doi": doi_of(fields), "key": item.key, "abstract": item.abstract,
    }


def changed_item(item: LibraryItem, form: Mapping[str, str]) -> LibraryItem:
    """Only what the person changed gets a new text. Everything else stays as it was in its file."""
    before, fields = form_of(item), dict(item.fields)
    old_kind, kind = kind_of(item.type), form["kind"]

    def put(name: str, value: str) -> None:
        fields[name] = value

    changed = partial(_differs, before, form)
    if kind != old_kind:
        place = fields.pop(used_name(fields, PLACES[old_kind]), "")
        put(PLACES[kind][0], place)
    if changed("place"):
        put(used_name(fields, PLACES[kind]), latex(form["place"]))
    if changed("title"):
        put("title", latex(form["title"]))
    if changed("authors"):
        put("editor" if fields.get("editor") and not fields.get("author") else "author", _names(form["authors"], authors_of(item.fields)))
    for name, names in (("volume", VOLUME), ("number", NUMBER), ("pages", PAGES), ("year", YEAR)):
        if changed(name):
            put(used_name(fields, names), latex(form[name]))
    if changed("doi"):
        put("doi", DOI_START.sub("", form["doi"]).strip())
    return replace(
        item, key=form["key"].strip(), type=item.type if kind == old_kind else kind, fields={name: value for name, value in fields.items() if value},
        abstract=form["abstract"].strip() if changed("abstract") else item.abstract,
    )


def _differs(before: Mapping[str, str], form: Mapping[str, str], name: str) -> bool:
    return " ".join(form[name].split()) != " ".join(before[name].split())


def _names(words: str, before: list[str]) -> str:
    """People write a semicolon between two authors. Names that were there before stay exactly as they were."""
    known = {typed_name(name): name for name in before}
    names = split_names(words) if ";" not in words and AND.search(words) else [" ".join(name.split()) for name in words.split(";") if name.strip()]
    return " and ".join(known.get(name) or (f"{{{latex(name)}}}" if AND.search(name) and not name.startswith("{") else latex(name)) for name in names)


def automatic_key(form: Mapping[str, str], taken: Collection[str]) -> str:
    """Empty until there is an author and a year"""
    fields = changed_item(NEW, {**form, "key": ""}).fields
    return new_key(fields, taken) if fields.get("author") and year_of(fields) else ""


def mistakes(form: Mapping[str, str], taken: Collection[str], own_key: str) -> dict[str, str]:
    """What the person has to correct, by field. `taken` are the keys of all other items. A key that came with an import can stay as it is."""
    found = {name: "A { or a } is missing here." for name in ("title", "authors", "place", "volume", "number", "pages", "doi") if not fits(form[name])}
    if not form["title"].strip():
        found["title"] = "Please write a title."
    if form["year"].strip() and not re.fullmatch(r"[0-9]{4}", form["year"].strip()):
        found["year"] = "A year has four digits."
    key = form["key"].strip()
    if not key:
        found["key"] = "Please write a key."
    elif key != own_key and not (KEY.fullmatch(key) and STRICT_KEY.fullmatch(key)):
        found["key"] = "Start with a letter. Use only letters, digits and _ : . + -"
    elif key.lower() in {other.lower() for other in taken}:
        found["key"] = "Another item already has this key."
    return found


def refuse_mistakes(found: Mapping[str, str]) -> None:
    if found:
        raise Problem(next(iter(found.values())))


def bibtex_of(item: LibraryItem, for_others: bool = False) -> str:
    """The entry for a paper. For another program it also has the abstract and the tags, but never the private note."""
    more = {"abstract": latex(item.abstract) if fits(item.abstract) else "", "keywords": latex(", ".join(tag for tag in item.tags if fits(tag)))} if for_others else {}
    return entry_text(item.type, item.key, {**item.fields, **more})
