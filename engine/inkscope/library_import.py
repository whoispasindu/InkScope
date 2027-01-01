"""Compares a .bib file with the library before anything is imported. The review shows every choice, and the import does what was chosen there."""
import re
from collections import Counter
from collections.abc import Collection, Mapping
from dataclasses import dataclass, field, replace
from typing import Any

from .bibtex_reader import BadEntry, BibFile
from .bibtex_text import readable
from .ids import new_id
from .library_items import complete, describe, item_from, tags_from, usable_key
from .library_records import MOST_COLLECTIONS, MOST_IMPORTS, MOST_TAGS, Collection as Folder, ImportedEntry, ImportedFile, Library, LibraryItem, clean_name, is_private, mark_of, now
from .problems import Problem
from .reference_facts import PLACES, authors_of, doi_of, kind_of, new_key, next_free_key, same_words, typed_name, used_name, year_of

GROUPS = ("ask", "new", "gone", "same", "bad")
NAMES = {
    "title": "title", "author": "authors", "editor": "editors", "year": "year", "date": "date", "journal": "journal", "journaltitle": "journal", "booktitle": "book", "publisher": "publisher", "school": "university",
    "institution": "institution", "howpublished": "website", "volume": "volume", "number": "issue", "issue": "issue", "pages": "pages", "doi": "DOI", "abstract": "abstract", "url": "web address", "month": "month",
}
ABSTRACT = "abstract"


@dataclass(frozen=True)
class Way:
    """One thing that can happen with an entry"""

    id: str
    what: str  # For the list
    title: str = ""
    text: str = ""
    item: LibraryItem | None = None  # New, or in the place of the old one
    known: str = ""  # The item that the next import compares with


@dataclass(frozen=True)
class Row:
    id: str
    group: str
    key: str
    title: str
    by: str
    head: str
    text: str
    ways: tuple[Way, ...] = ()
    facts: tuple[tuple[str, str, str], ...] = ()  # The name, in the library, in the file
    note: str = ""
    can: bool = False  # Can be left out
    on: bool = True
    bad: BadEntry | None = None
    file_key: str = ""
    marks: Mapping[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class Review:
    name: str
    before: ImportedFile | None  # The last import of a file with this name
    count: int
    rows: tuple[Row, ...]
    quiet: tuple[ImportedEntry, ...]  # Nothing changed since the last import

    def describe(self, in_paper: Collection[str]) -> dict[str, Any]:
        """`in_paper` are the keys with an entry in refs.bib."""
        return {
            "name": self.name, "again": self.before is not None, "at": self.before.at if self.before else "", "count": self.count, "same": len(self.quiet),
            "groups": [{"id": group, "rows": [_shown(row, in_paper) for row in rows]} for group in GROUPS if (rows := [row for row in self.rows if row.group == group])],
        }


def _shown(row: Row, in_paper: Collection[str]) -> dict[str, Any]:
    return {
        "id": row.id, "key": row.key, "title": row.title, "by": row.by, "head": row.head, "text": row.text, "note": row.note, "can": row.can, "on": row.on,
        "facts": [{"name": name, "mine": mine, "file": theirs, "differs": row.group != "new" and mine != theirs} for name, mine, theirs in row.facts],
        "ways": [{"id": way.id, "title": way.title, "text": way.text, "what": way.what, "key": way.item.key if way.item else row.key, "changes": way.item is not None} for way in row.ways],
        "in_paper": row.group == "ask" and row.key in in_paper, "lines": [{"number": row.bad.line + i, "text": line, "wrong": row.bad.line + i == row.bad.wrong_line} for i, line in enumerate(row.bad.lines)] if row.bad else [],
    }


def review_import(library: Library, file: BibFile, name: str, cited: Mapping[str, int]) -> Review:
    """`cited` says in how many places the paper cites a key."""
    before = next((one for one in library.imports if one.name.casefold() == name.casefold()), None)
    return _Comparison(library, file, before, cited).review(name)


class _Comparison:
    def __init__(self, library: Library, file: BibFile, before: ImportedFile | None, cited: Mapping[str, int]) -> None:
        self._library, self._file, self._before, self._cited = library, file, before, cited
        self._records = {entry.key: entry for entry in before.entries} if before else {}
        self._tags = {tag.casefold(): tag for item in library.items for tag in item.tags}
        self._by_doi: dict[str, LibraryItem] = {}
        self._by_work: dict[tuple[str, str], LibraryItem] = {}
        self._by_key: dict[str, LibraryItem] = {}
        for item in library.items:
            self._remember(item)
        self._used = {item.key.lower() for item in library.items}
        self._in_file = Counter(usable_key(entry.key).lower() for entry in file.entries)
        self._quiet: list[ImportedEntry] = []

    def _remember(self, item: LibraryItem) -> None:
        if doi := doi_of(item.fields).lower():
            self._by_doi.setdefault(doi, item)
        if title := same_words(item.fields.get("title", "")):
            self._by_work.setdefault((title, year_of(item.fields)), item)
        self._by_key.setdefault(item.key.lower(), item)

    def review(self, name: str) -> Review:
        rows = []
        in_file = {entry.key for entry in self._file.entries} | {bad.key for bad in self._file.bad}
        missing = {record.item: record for record in self._records.values() if record.key not in in_file}
        for number, (entry, fields) in enumerate(zip(self._file.entries, complete(self._file.entries), strict=True)):
            marks = {field: mark_of(value) for field, value in fields.items() if field == ABSTRACT or not is_private(field)}
            record = self._records.get(entry.key)
            held = self._library.by_id.get(record.item) if record else None
            new = item_from(entry.type, usable_key(entry.key), fields)
            if record is None:  # Another program can give a work another key. It is still the work of the last import.
                why, same = self._match(new)
                if same and why == "same" and (known := missing.pop(same.id, None)):
                    held, record = same, replace(known, key=entry.key)
            row = self._changed(held, record, fields, marks) if held and record else self._first_time(new, fields, was_deleted=record is not None)
            if row:
                rows.append(replace(row, id=str(number), file_key=entry.key, marks=marks))
        for record in missing.values():
            item = self._library.by_id.get(record.item)
            if item and not item.trashed:
                rows.append(self._gone(record, item))
        rows += [_unreadable(bad) for bad in self._file.bad]
        return Review(name, self._before, len(self._file.entries) + len(self._file.bad), tuple(rows), tuple(self._quiet))

    def _first_time(self, new: LibraryItem, fields: Mapping[str, str], was_deleted: bool) -> Row | None:
        """An entry that the last import did not have"""
        why, held = self._match(new)
        if why == "same":
            return self._same(held, new)
        tagged = replace(new, tags=tags_from(fields, self._tags))
        if why == "ask":
            other = replace(tagged, key=self._free(tagged))
            return _row("ask", held.key, tagged, "This looks like a work that you already have", "The title and the year are the same, but there is no DOI to be sure. So InkScope asks.", facts=_facts(held, new, with_key=True), ways=(
                Way("same", "Same work, nothing to add", "It is the same work", "Keep the one in your library.", known=held.id),
                Way("new", "Imported as a second item", "It is another work", f"Import it with the key {other.key}.", other, other.id),
            ))
        if why == "key":
            other = replace(tagged, key=self._free(tagged))
            self._remember(other)
            return _row("ask", other.key, tagged, f"Two different works have the key {held.key}", "Each key can belong to one work only. The item in your library keeps its key.", facts=_facts(held, new), ways=(
                Way("new", "New key, because it is taken", f"Import it with the key {other.key}", "Both works are then in your library.", other, other.id),
                Way("skip", "Not imported", "Do not import it", "Your library stays as it is."),
            ))
        item = tagged if tagged.key else replace(tagged, key=self._free(tagged))
        self._used.add(item.key.lower())
        self._remember(item)
        missing = [name for name, there in (("author", authors_of(item.fields)), ("year", year_of(item.fields)), ("pages", item.fields.get("pages") or item.type != "article")) if not there]
        text = "You deleted this item after the last import." if was_deleted else "It is not in your library yet."
        if missing:
            text += f" The file gives no {' and no '.join(missing)}. You can add {'it' if missing in (['author'], ['year']) else 'them'} later."
        what = f"Will be added, {missing[0]} missing" if missing else "Will be added"
        return _row("new", item.key, item, describe(item)["title"] or "This entry has no title", text, can=True, on=not was_deleted, facts=_facts(None, item), ways=(Way("new", what, item=item, known=item.id),))

    def _free(self, item: LibraryItem) -> str:
        """A key that no other work has, in the library or in the file"""
        own = item.key.lower()
        key = item.key if own and own not in self._used and self._in_file[own] == 1 else next_free_key(item.key or new_key(item.fields, ()), self._used | self._in_file.keys())
        self._used.add(key.lower())
        return key

    def _match(self, new: LibraryItem) -> tuple[str, LibraryItem | None]:
        """Is this work in the library? `same`, `ask`, `key` if only the key is the same, or empty"""
        doi, title = doi_of(new.fields).lower(), same_words(new.fields.get("title", ""))
        if doi and doi in self._by_doi:
            return "same", self._by_doi[doi]
        with_key = self._by_key.get(new.key.lower()) if new.key else None
        held = self._by_work.get((title, year_of(new.fields))) if title else None
        if held and not (doi and doi_of(held.fields)):
            return ("same" if held is with_key else "ask"), held
        if with_key:
            is_same = title and title == same_words(with_key.fields.get("title", "")) and not (doi and doi_of(with_key.fields))
            return ("same" if is_same else "key"), with_key
        return "", None

    def _same(self, held: LibraryItem, new: LibraryItem) -> Row:
        facts = _facts(held, new, with_key=True)
        why = "Everything is the same." if all(mine == theirs for _, mine, theirs in facts) else "The DOI is the same, so nothing is added." if doi_of(new.fields) and doi_of(held.fields) else "The key and the title are the same, so nothing is added."
        text = f"{why} It is in the Trash of your library and stays there." if held.trashed else why
        return _row("same", held.key, held, "You already have this work", text, facts=facts, note=self._locked(held.key), ways=(Way("same", "Key stays" if held.key != new.key else "Nothing to add", known=held.id),))

    def _locked(self, key: str) -> str:
        count = self._cited.get(key, 0)
        return f"The paper cites this item in {count} place{'s' if count > 1 else ''}, so its key stays {key}." if count else ""

    def _changed(self, held: LibraryItem, record: ImportedEntry, fields: Mapping[str, str], marks: Mapping[str, str]) -> Row | None:
        """An entry that the last import had too"""
        mine = {**held.fields, ABSTRACT: held.abstract}
        take, ask = {}, {}
        for name, mark in marks.items():
            value = readable(fields[name]) if name == ABSTRACT else fields[name]
            if record.marks.get(name) == mark or _plain(name, mine.get(name, "")) == _plain(name, value):
                continue
            untouched = not mine.get(name) or name != ABSTRACT and record.marks.get(name) == mark_of(mine[name])
            (take if untouched else ask)[name] = value
        if not take and not ask:
            self._quiet.append(ImportedEntry(record.key, held.id, marks))
            return None
        safe, both = _with(held, take), _with(held, take | ask)
        names = [*take, *(name for name in ask if name not in take)]
        facts = [("Title", readable(mine.get("title", "")), readable(fields.get("title", "")))] if "title" not in names else []
        facts += [(_capital(NAMES.get(name, name)), _plain(name, mine.get(name, "")), _plain(name, (take | ask)[name])) for name in names]
        facts += [("Key", held.key, record.key)] if held.key != record.key else []
        note = " ".join(part for part in (self._locked(held.key), "The key of the file is not used." if held.key != record.key else "") if part)
        if ask:
            words, rest = _listed(ask), f" InkScope also takes the new {_listed(take)}." if take else ""
            return _row("ask", held.key, held, "You and the file both changed this item", f"Since the last import you changed the {words} here, and the file has another text too.{rest}", facts=tuple(facts), note=note, ways=(
                Way("mine", "Your text stays", "Keep my text", _first(mine, ask), safe if take else None, held.id),
                Way("file", "Takes the text of the file", "Take the text of the file", _first(ask, ask), both, held.id),
            ))
        new, other = [name for name in take if not mine.get(name)], [name for name in take if mine.get(name)]
        parts = [f"{verb} the {_listed(some)}" for verb, some in (("adds", new), ("changes", other)) if some]
        what = _capital(" and ".join(parts)) + (", key stays" if held.key != record.key else "")
        head = f"The {_listed(take)} {'are' if len(take) > 1 or next(iter(take)) in ('pages', 'author') else 'is'} {'new' if new else 'different in the file'}"
        return _row("ask", held.key, held, head, f"InkScope {' and '.join(parts)} of your item.", can=True, facts=tuple(facts), note=note, ways=(Way("file", what, item=both, known=held.id),))

    def _gone(self, record: ImportedEntry, item: LibraryItem) -> Row:
        count = self._cited.get(item.key, 0)
        text = "Somebody removed this work from the file. InkScope never deletes an item because of an import."
        return _row(
            "gone", item.key, item, "It stays in your library", text if count else f"{text} You can move it to the Trash yourself.", note=self._locked(item.key), id=f"gone-{item.id}",
            ways=(Way("same", f"Stays, cited {count} time{'s' if count > 1 else ''}" if count else "Stays"),),
        )


def _row(group: str, key: str, item: LibraryItem, head: str, text: str, *, id: str = "", **more: Any) -> Row:
    shown = describe(item)
    return Row(id, group, key, shown["title"] or item.key, ", ".join(part for part in (shown["by"], shown["place"], shown["year"]) if part), head, text, **more)


def _unreadable(bad: BadEntry) -> Row:
    text = "InkScope cannot see where the text ends. All other entries are not affected. Correct this one in the program that made the file, and import the file again."
    return Row(f"bad-{bad.line}", "bad", bad.key, f"Entry {bad.key}" if bad.key else "An entry without a key", f"Line {bad.line} of the file", bad.why, text, (Way("bad", "Not imported"),), bad=bad)


def _facts(mine: LibraryItem | None, theirs: LibraryItem, with_key: bool = False) -> tuple[tuple[str, str, str], ...]:
    def shown(item: LibraryItem | None) -> dict[str, str]:
        if item is None:
            return {}
        row = describe(item)
        return {"Title": row["title"], "Authors": row["by"], "Year": row["year"], "Published in": row["place"], "DOI": row["doi"]} | ({"Key": item.key} if with_key else {})
    place = _capital(NAMES.get(used_name(theirs.fields, PLACES[kind_of(theirs.type)]), "published in"))
    left, right = shown(mine), shown(theirs)
    return tuple((place if name == "Published in" else name, left.get(name, ""), value) for name, value in right.items())


def _plain(name: str, value: str) -> str:
    """What a reader sees. Programs write the same names and web addresses in different ways, and that is no change."""
    if name in ("author", "editor"):
        return "; ".join(readable(typed_name(one)) for one in authors_of({"author": value}))
    return doi_of({"doi": value}) if name == "doi" else readable(value)


def _with(item: LibraryItem, values: Mapping[str, str]) -> LibraryItem:
    return replace(item, abstract=values.get(ABSTRACT, item.abstract), fields={**item.fields, **{name: value for name, value in values.items() if name != ABSTRACT}})


def _first(values: Mapping[str, str], names: Mapping[str, str]) -> str:
    """The text of the first field, as an example under a choice"""
    name = next(iter(names))
    return _plain(name, values.get(name, ""))[:200]


def _listed(names: Collection[str]) -> str:
    words = [NAMES.get(name, name) for name in names]
    return " and the ".join([", the ".join(words[:-1]), words[-1]]) if len(words) > 1 else words[0]


def _capital(words: str) -> str:
    return words[:1].upper() + words[1:]


@dataclass(frozen=True)
class Imported:
    library: Library
    items: list[str]  # New or changed
    added: int
    changed: list[tuple[LibraryItem, LibraryItem]]  # Before and after


def finish_import(library: Library, review: Review, ways: Mapping[str, str], left_out: Collection[str], collection: str, with_tags: bool) -> Imported:
    """`ways` has the choice for a row, if it is not the first one. New items go into the collection with this name. A file that was imported before keeps the collection and the choice of the tags."""
    with_tags = review.before.with_tags if review.before else with_tags
    chosen, records = [], [*review.quiet]
    old_records = {entry.key: entry for entry in review.before.entries} if review.before else {}
    by_item = {entry.item: entry for entry in old_records.values()}
    for row in review.rows:
        way = next((way for way in row.ways if way.id == ways.get(row.id, row.ways[0].id)), None)
        if way is None:
            raise Problem("This choice does not fit to the file any more. Please look at the import again.")
        if row.can and row.id in left_out or row.group == "bad":
            kept = old_records.get(row.file_key or row.key) or by_item.get(row.ways[0].known)
            records += [replace(kept, key=row.file_key or kept.key)] if kept else []
            continue
        if way.item:
            chosen.append(way.item)
        if way.known and row.marks:
            records.append(ImportedEntry(row.file_key, way.known, row.marks))
    before = {item.id: library.by_id[item.id] for item in chosen if item.id in library.by_id}
    added = [item for item in chosen if item.id not in before]
    library, folder = _folder(library, collection if not review.before else "", review.before.collection if review.before else "", bool(added))
    added = [replace(item, collections=(folder,) if folder else (), tags=item.tags if with_tags else ()) for item in added]
    after = [item for item in chosen if item.id in before]
    record = ImportedFile(review.name, now(), folder, with_tags, tuple(records))
    others = tuple(one for one in library.imports if one.name.casefold() != review.name.casefold())
    library = replace(library.with_items(*after, *added), imports=(record, *others)[:MOST_IMPORTS])
    return Imported(library, [item.id for item in (*added, *after)], len(added), [(before[item.id], item) for item in after])


def _folder(library: Library, name: str, last: str, is_needed: bool) -> tuple[Library, str]:
    """The ID of the collection for new items. It is made if there is none with this name."""
    if last in {one.id for one in library.collections}:
        return library, last
    if not name.strip() or not is_needed:
        return library, ""
    name = clean_name(name)
    found = next((one for one in library.collections if one.name.casefold() == name.casefold()), None)
    if found:
        return library, found.id
    if len(library.collections) >= MOST_COLLECTIONS:
        raise Problem(f"A library can have at most {MOST_COLLECTIONS:,} collections.")
    made = Folder(new_id(), name)
    return replace(library, collections=(*library.collections, made)), made.id


def take_from_paper(library: Library, entries: Collection[Any], cited: Collection[str]) -> Library:
    """Entries of refs.bib that the library does not have yet. One that the user deleted for good comes back only if the paper cites it."""
    known, new = {key.lower() for key in library.by_key}, []
    tags = {tag.casefold(): tag for item in library.items for tag in item.tags}
    for entry, fields in zip(entries, complete(entries), strict=True):
        key = entry.key
        if key.lower() in known or usable_key(key) != key or key in library.deleted and key not in cited:
            continue
        known.add(key.lower())
        new.append(replace(item_from(entry.type, key, fields), tags=tags_from(fields, tags)))
    return library.with_items(*new) if new else library


def merged_tags(tags: Collection[str], more: str) -> tuple[str, ...]:
    if more.casefold() in (tag.casefold() for tag in tags):
        return tuple(tags)
    if len(tags) >= MOST_TAGS:
        raise Problem(f"An item can have at most {MOST_TAGS} tags.")
    return (*tags, more)


def file_name(name: str) -> str:
    """The name of an imported file, on one line"""
    return re.sub(r"[\x00-\x1f]", " ", name).strip()[-200:] or "references.bib"
