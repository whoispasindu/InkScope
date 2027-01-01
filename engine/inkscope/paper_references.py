"""The .bib files that a paper loads, such as refs.bib. InkScope adds or changes one entry and leaves everything else as it is."""
import difflib
import posixpath
import re
from collections.abc import Collection, Iterable, Mapping
from typing import Any

from .bibtex_reader import BibEntry, BibFile, read_bibtex
from .bibtex_writer import changed_entry, with_entry, without_entry
from .latex_text import LatexText
from .library_items import bibtex_of, describe
from .library_records import LibraryItem
from .paper_change import PaperChange
from .paper_source import PaperSource
from .paper_text import PaperText
from .problems import Problem
from .reference_facts import doi_of, same_words

LOADS = re.compile(r"\\(?:bibliography|addbibresource|addglobalbib|addsectionbib)\s*+(?:\[[^\[\]]{0,200}\])?+\s*+\{([^{}]{0,2000})\}")
STYLE = re.compile(r"\\bibliographystyle\b")
OWN_LIST = re.compile(r"\\bibitem\s*+(?:\[[^\[\]]{0,300}\])?+\s*+\{([^{}]{1,300})\}")
HAS_STYLE = re.compile(r"\\documentclass\s*+(?:\[[^\[\]]{0,500}\])?+\s*+\{(?:revtex|acmart|achemso|apa[67]|biblatex)[^{}]*\}")
NEW_FILE = "refs.bib"
TYPO_LIKENESS = 0.84


class PaperReferences:
    def __init__(self, source: PaperSource, paper: PaperText, known: dict[str, BibFile]) -> None:
        """`known` keeps the files that were read before, by their marks."""
        self._paper = paper
        base = posixpath.dirname(paper.main)
        there = {name.lower(): name for name in source.names() if name.lower().endswith(".bib")}
        wanted = [name.strip() for text in paper.files.values() for found in LOADS.finditer(text.seen) for name in found[1].split(",") if name.strip()]
        paths = [posixpath.normpath(posixpath.join(base, name if name.lower().endswith(".bib") else f"{name}.bib")) for name in wanted]
        self.names = list(dict.fromkeys(there[path.lower()] for path in paths if path.lower() in there))
        self._file = self.names[0] if self.names else next((path for path in paths if not path.startswith("..") and "\\" not in path and "#" not in path), posixpath.join(base, NEW_FILE))
        self.has_list = bool(wanted)
        self.written_by_hand = {found[1].strip() for text in paper.files.values() for found in OWN_LIST.finditer(text.seen)}
        self.files: dict[str, BibFile] = {}
        for name in self.names:
            text, mark = source.text(name) or ("", "")
            self.files[name] = known.get(mark) or read_bibtex(text)
            known[mark] = self.files[name]

    @property
    def file(self) -> str:
        """Where new entries go. It may not be there yet."""
        return self._file

    def entries(self) -> Iterable[tuple[str, BibEntry]]:
        return ((name, entry) for name, file in self.files.items() for entry in file.entries)

    def entry(self, key: str) -> tuple[str, BibEntry] | None:
        """BibTeX uses the first one."""
        return next((found for found in self.entries() if found[1].key == key), None)

    def missing(self, items: Iterable[LibraryItem]) -> list[LibraryItem]:
        """These items have no entry yet. Refuses an item if its key belongs to another work in the paper."""
        new = []
        for item in items:
            there = self.entry(item.key)
            if there is None:
                new.append(item)
            elif not _same_work(there[1].fields, item.fields):
                raise Problem(f"Another work already has the key {item.key} in “{there[0]}”. Give your item another key first, and cite it then.")
        return new

    def add(self, change: PaperChange, items: Iterable[LibraryItem]) -> list[LibraryItem]:
        """Adds the entries that are not there yet, and returns their items."""
        new = self.missing(items)
        if self.written_by_hand and not self.has_list:
            raise Problem("This paper has its own list of references, written with \\bibitem. InkScope cannot add to it.")
        text = change.text(self._file)
        for item in new:
            text = with_entry(text, bibtex_of(item))
        change.put(self._file, text)
        if not self.has_list:
            self._add_list(change)
        return new

    def _add_list(self, change: PaperChange) -> None:
        """A paper without \\bibliography shows a question mark for every citation."""
        text = change.text(self._paper.main)
        seen = LatexText(text).seen
        end = seen.rfind(r"\end{document}")
        if end < 0:
            raise Problem(f"“{self._paper.main}” has no \\end{{document}}, so InkScope cannot add the list of references.")
        name = posixpath.splitext(posixpath.relpath(self._file, posixpath.dirname(self._paper.main) or "."))[0]
        style = "" if HAS_STYLE.search(seen) or any(STYLE.search(one.seen) for one in self._paper.files.values()) else "\\bibliographystyle{plain}\n"
        change.put(self._paper.main, f"{text[:end].rstrip()}\n\n{style}\\bibliography{{{name}}}\n{text[end:]}")

    def follow(self, change: PaperChange, before: LibraryItem, after: LibraryItem) -> bool:
        """Makes the change of an item in its entry too. Answers false if the paper has no entry of it, or if nothing changes there."""
        there = self.entry(before.key)
        if there is None:
            return False
        name, entry = there
        changes = {field: after.fields.get(field, "") for field in before.fields.keys() | after.fields.keys() if before.fields.get(field, "") != after.fields.get(field, "")}
        # A field that the file already has in this form needs no change.
        changes = {field: value for field, value in changes.items() if entry.fields.get(field, "") != value}
        text = change.text(name)
        if text != self.files[name].text:  # An entry of this file changed a moment ago, so this one has another place now.
            entry = next(one for one in read_bibtex(text).entries if one.key == before.key)
        new = changed_entry(text, entry, after.type if after.type != before.type else entry.type, after.key, changes)
        change.put(name, new)
        return new != text

    def lines(self, before: LibraryItem, after: LibraryItem) -> list[dict[str, str]]:
        """What `follow` would change, line by line"""
        there = self.entry(before.key)
        if there is None:
            return []
        name, entry = there
        text = self.files[name].text
        change = PaperChange(_Kept(text))
        if not self.follow(change, before, after):
            return []
        new = change.text(name)
        old_lines, new_lines = _lines(text[entry.start:entry.end]), _lines(new[entry.start:entry.end + len(new) - len(text)])
        return [{"sign": sign, "text": line} for sign, lines, others in (("−", old_lines, set(new_lines)), ("+", new_lines, set(old_lines))) for line in lines if line and line not in others]

    def twice(self) -> list[dict[str, Any]]:
        """Keys with more than one entry. LaTeX stops there, or uses only the first one."""
        by_key: dict[str, list[tuple[str, BibEntry]]] = {}
        for name, entry in self.entries():
            by_key.setdefault(entry.key.lower(), []).append((name, entry))
        return [
            {"key": found[0][1].key, "entries": [self._shown(name, entry, found) for name, entry in found[:2]]}
            for found in by_key.values() if len(found) > 1
        ]

    def _shown(self, name: str, entry: BibEntry, all_of_them: list[tuple[str, BibEntry]]) -> dict[str, Any]:
        text = self.files[name].text
        other = next((one for one in all_of_them[:2] if one[1] is not entry), all_of_them[0])
        others = set(_lines(self.files[other[0]].text[other[1].start:other[1].end]))
        lines = text[entry.start:entry.end].split("\n")
        return {"file": name, "line": entry.line, "last_line": entry.last_line, "at": entry.start, "lines": [{"text": line[:300], "differs": _lines(line)[0] not in others} for line in lines[:60]]}

    def remove(self, change: PaperChange, name: str, at: int, key: str) -> None:
        """Takes out the entry that starts here."""
        file = self.files.get(name)
        entry = next((one for one in file.entries if one.start == at and one.key == key), None) if file else None
        if entry is None:
            raise Problem("This file changed in this moment. Please look again.")
        change.put(name, without_entry(file.text, entry))


def _lines(text: str) -> list[str]:
    """For comparing: only the last field of an entry has no comma, and that is no difference."""
    return [" ".join(line.split()).removesuffix(",") for line in text.split("\n")]


class _Kept:
    """Stands for the files of a paper when a change is only shown and never written."""

    def __init__(self, text: str) -> None:
        self._text = text

    def text(self, _name: str) -> tuple[str, str]:
        return self._text, ""


def _same_work(one: Mapping[str, str], other: Mapping[str, str]) -> bool:
    dois = doi_of(one).lower(), doi_of(other).lower()
    if all(dois):
        return dois[0] == dois[1]
    return same_words(one.get("title", "")) == same_words(other.get("title", "")) or not one.get("title")


def repairs(references: PaperReferences, places: Mapping[str, list[dict[str, Any]]], items: Mapping[str, LibraryItem]) -> list[dict[str, Any]]:
    """Citations that do not work in the PDF. InkScope only shows them. `items` are the items of the library by key."""
    in_files = {entry.key for _, entry in references.entries()}
    found: list[dict[str, Any]] = []
    for key, uses in places.items():
        if key in in_files or key in references.written_by_hand or "\\" in key or "#" in key:
            continue
        if key in items:
            found.append({"kind": "absent", "key": key, "place": uses[0], "places": len(uses), "meant": None})
            continue
        near = _near(key, items)
        found += [{"kind": "typo" if near else "lost", "key": key, "place": use, "places": len(uses), "meant": near and {"key": near.key, "title": describe(near)["title"], "item": near.id}} for use in uses]
    return found + [{"kind": "twice", **twice} for twice in references.twice()]


def _near(key: str, items: Collection[str] | Mapping[str, LibraryItem]) -> LibraryItem | None:
    small = {other.lower(): other for other in items}
    likely = difflib.get_close_matches(key.lower(), small, 1, TYPO_LIKENESS)
    return items[small[likely[0]]] if likely else None
