"""What a project remembers about its references: the items, the collections and the last imports. Everything is checked, because a project can come from a stranger."""
import datetime
import hashlib
import itertools
import re
from collections.abc import Mapping
from dataclasses import asdict, dataclass, replace
from functools import cached_property
from typing import Any

from .bibtex_reader import LONGEST_VALUE, MOST_ENTRIES, MOST_FIELDS
from .bibtex_text import fits
from .checked_values import list_of, parts, refuse, text, word, yes_no
from .ids import ID
from .problems import Problem
from .reference_facts import KEY

_STAMPS = itertools.count(1)
MOST_COLLECTIONS = 1000
MOST_TAGS = 100  # Of one item
MOST_IMPORTS = 50
LONGEST_NAME = 200
LONGEST_NOTE = 100_000
TYPE = re.compile(r"[a-z]{1,40}")
FIELD_NAME = re.compile(r"[a-z][a-z0-9_:.+/-]{0,99}")
MARK = re.compile(r"[0-9a-f]{10}")
# These belong to one person or to one computer. They never go into a paper.
PRIVATE = frozenset({
    "file", "keywords", "abstract", "annote", "annotation", "review", "comment", "owner", "groups", "timestamp", "creationdate", "modificationdate", "date-added", "date-modified",
    "rating", "read", "priority", "ranking", "readstatus", "qualityassured", "printed", "username", "citedby", "cited-by", "localfile", "pdf", "attachments", "rss",
})
PRIVATE_STARTS = ("bdsk-", "mendeley", "jabref", "zotero", "citeulike", "posted-at", "x-")


def is_private(field: str) -> bool:
    return field in PRIVATE or field.startswith(PRIVATE_STARTS)


@dataclass(frozen=True)
class LibraryItem:
    id: str
    key: str
    type: str  # Of BibTeX, such as “article”
    fields: Mapping[str, str]  # As they stand in a .bib file, without the private ones
    abstract: str = ""
    note: str = ""
    tags: tuple[str, ...] = ()
    collections: tuple[str, ...] = ()
    trashed: bool = False


@dataclass(frozen=True)
class Collection:
    id: str
    name: str


@dataclass(frozen=True)
class ImportedEntry:
    """What an entry said at the last import. `marks` has a short fingerprint of each field."""

    key: str
    item: str
    marks: Mapping[str, str]


@dataclass(frozen=True)
class ImportedFile:
    name: str
    at: str
    collection: str  # The ID of the collection for new items, or empty
    with_tags: bool
    entries: tuple[ImportedEntry, ...]


@dataclass(frozen=True, eq=False)
class Library:
    items: tuple[LibraryItem, ...] = ()
    collections: tuple[Collection, ...] = ()
    imports: tuple[ImportedFile, ...] = ()
    deleted: tuple[str, ...] = ()  # Keys that the user deleted for good. They do not come back from refs.bib by themselves.

    @cached_property
    def by_id(self) -> dict[str, LibraryItem]:
        return {item.id: item for item in self.items}

    @cached_property
    def by_key(self) -> dict[str, LibraryItem]:
        return {item.key: item for item in self.items}

    @cached_property
    def stamp(self) -> int:
        """Another number for every other library, so a screen knows when to read it again"""
        return next(_STAMPS)

    def item(self, item_id: str) -> LibraryItem:
        found = self.by_id.get(item_id)
        if found is None:
            raise Problem("This item is not in your library any more.")
        return found

    def with_items(self, *changed: LibraryItem) -> "Library":
        """Puts changed items in the place of the old ones, and new ones at the end."""
        new = {item.id: item for item in changed}
        kept = tuple(new.pop(item.id, item) for item in self.items)
        if len(kept) + len(new) > MOST_ENTRIES:
            raise Problem(f"A library can have at most {MOST_ENTRIES:,} items.")
        return replace(self, items=(*kept, *new.values()))

    def to_json(self) -> dict[str, Any]:
        return asdict(self)

    @staticmethod
    def from_json(value: Any) -> "Library":
        try:
            return _library(value)
        except Problem as problem:
            raise Problem("This project is damaged: its library of references cannot be read.") from problem


def mark_of(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8", "replace")).hexdigest()[:10]


def now() -> str:
    return datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")


def clean_name(name: str) -> str:
    """The name of a collection or a tag, on one line"""
    name = " ".join(name.split())
    if not name or len(name) > LONGEST_NAME:
        raise Problem(f"Type a name with at most {LONGEST_NAME} letters.")
    return name


def _library(value: Any) -> Library:
    data = parts(value, Library)
    collections = tuple(_collection(one) for one in list_of(data["collections"], MOST_COLLECTIONS))
    known = {one.id for one in collections}
    items = tuple(_item(one, known) for one in list_of(data["items"], MOST_ENTRIES))
    if len(known) != len(collections) or len({item.id for item in items}) != len(items) or len({item.key for item in items}) != len(items):
        refuse()
    deleted = tuple(word(key, KEY) for key in list_of(data["deleted"], MOST_ENTRIES))
    return Library(items, collections, tuple(_import(one) for one in list_of(data["imports"], MOST_IMPORTS)), deleted)


def _collection(value: Any) -> Collection:
    data = parts(value, Collection)
    return Collection(word(data["id"], ID), _name(data["name"]))


def _name(value: Any) -> str:
    if not text(value, LONGEST_NAME).strip():
        refuse()
    return value


def _item(value: Any, collections: set[str]) -> LibraryItem:
    data = parts(value, LibraryItem)
    inside = tuple(word(one, ID) for one in list_of(data["collections"], MOST_COLLECTIONS))
    if not set(inside) <= collections:
        refuse()
    fields = _texts(data["fields"], LONGEST_VALUE)
    if any(is_private(name) or not fits(value) for name, value in fields.items()):
        refuse()
    return LibraryItem(
        word(data["id"], ID), word(data["key"], KEY), word(data["type"], TYPE), fields, text(data["abstract"], LONGEST_VALUE), text(data["note"], LONGEST_NOTE),
        tuple(_name(tag) for tag in list_of(data["tags"], MOST_TAGS)), inside, yes_no(data["trashed"]),
    )


def _texts(value: Any, longest: int) -> dict[str, str]:
    if not isinstance(value, dict) or len(value) > MOST_FIELDS:
        refuse()
    return {word(name, FIELD_NAME): text(one, longest) for name, one in value.items()}


def _import(value: Any) -> ImportedFile:
    data = parts(value, ImportedFile)
    collection = text(data["collection"], 40) and word(data["collection"], ID)
    return ImportedFile(_name(data["name"]), text(data["at"], 40), collection, yes_no(data["with_tags"]), tuple(_imported(one) for one in list_of(data["entries"], MOST_ENTRIES)))


def _imported(value: Any) -> ImportedEntry:
    data = parts(value, ImportedEntry)
    marks = _texts(data["marks"], 10)
    for mark in marks.values():
        word(mark, MARK)
    return ImportedEntry(text(data["key"], LONGEST_NAME), word(data["item"], ID), marks)
