"""Writes BibTeX: one new entry, or a change of one entry. All other text of the file stays as it is, letter by letter."""
import re
from collections.abc import Mapping

from .bibtex_reader import MONTHS, BibEntry

ORDER = (
    "author", "editor", "title", "booktitle", "journal", "publisher", "school", "institution", "howpublished", "year", "month", "volume", "number", "series", "edition", "chapter", "pages",
    "address", "doi", "eprint", "archiveprefix", "primaryclass", "isbn", "issn", "url",
)


def _in_order(fields: Mapping[str, str]) -> list[str]:
    return sorted((name for name in fields if fields[name]), key=lambda name: (ORDER.index(name) if name in ORDER else len(ORDER), name))


def _value(name: str, value: str) -> str:
    """Styles know the short names of months, and print them in their own way."""
    return value if name == "month" and value in MONTHS else f"{{{value}}}"


def entry_text(type: str, key: str, fields: Mapping[str, str]) -> str:
    names = _in_order(fields)
    width = max((len(name) for name in names if len(name) <= 9), default=0)
    return f"@{type}{{{key}" + "".join(f",\n  {name.ljust(width)} = {_value(name, fields[name])}" for name in names) + "\n}"


def with_entry(text: str, entry: str) -> str:
    """Adds an entry at the end, after one empty line."""
    before = text.rstrip("\n")
    return f"{before}\n\n{entry}\n" if before.strip() else f"{entry}\n"


def without_entry(text: str, entry: BibEntry) -> str:
    """Takes an entry out, with the empty lines after it."""
    before, after = text[:entry.start], text[entry.end:]
    return before + after.lstrip("\n") if not before or before.endswith("\n") else before + after


def changed_entry(text: str, entry: BibEntry, type: str, key: str, changes: Mapping[str, str]) -> str:
    """Changes only these fields. An empty value takes the field away."""
    edits: list[tuple[int, int, str]] = []
    if type != entry.type:
        start = re.compile(r"@[ \t]*").match(text, entry.start).end()
        edits.append((start, start + len(entry.type), type))
    if key != entry.key:
        opened = re.compile(r"[{(]\s*").search(text, entry.start).end()
        edits.append((opened, re.compile(r"[^,})]*").match(text, opened).end(), key))
    written = {field.name: field for field in reversed(entry.written)}
    added = [name for name in _in_order(changes) if name not in written]
    for name, value in changes.items():
        field = written.get(name)
        if field and value:
            edits.append((field.value_start, field.end, _value(name, value)))
        elif field:
            edits.append((*_whole_field(text, field.start, field.end), ""))
    gone = {name for name, value in changes.items() if not value}
    edits += _added(text, entry, {name: changes[name] for name in added}, gone)
    for start, end, new in sorted(edits, key=lambda edit: edit[:2], reverse=True):
        text = text[:start] + new + text[end:]
    return text


def _whole_field(text: str, start: int, end: int) -> tuple[int, int]:
    """The field with its comma, and with its line if nothing else stands there"""
    end = re.compile(r"\s*,|").match(text, end).end()
    line, after = text.rfind("\n", 0, start) + 1, re.compile(r"[ \t]*\n").match(text, end)
    return (line, after.end()) if after and not text[line:start].strip() else (start, end)


def _added(text: str, entry: BibEntry, fields: Mapping[str, str], gone: set[str]) -> list[tuple[int, int, str]]:
    """Each new field gets a line of its own, after the field that usually stands before it and in the same form."""
    if not fields:
        return []
    kept = [field for field in entry.written if field.name not in gone]
    if not kept:
        opened = re.compile(r"[{(][^,})]*").search(text, entry.start).end()
        comma = text.startswith(",", opened)
        lines = ",\n".join(f"  {name} = {_value(name, fields[name])}" for name in fields)
        return [(opened + comma, opened + comma, ("\n" if comma else ",\n") + lines + ("" if text[opened + comma:entry.end].startswith("\n") else "\n"))]
    places: dict[int, list[str]] = {}
    for name in fields:
        rank = ORDER.index(name) if name in ORDER else len(ORDER)
        earlier = [i for i, field in enumerate(kept) if field.name in ORDER and ORDER.index(field.name) < rank]
        places.setdefault(earlier[-1] if earlier else len(kept) - 1, []).append(name)
    edits = []
    for number, names in places.items():
        field = kept[number]
        line = text.rfind("\n", 0, field.start) + 1
        indent = text[line:field.start] if not text[line:field.start].strip() else "  "
        width = text.index("=", field.start) - field.start
        new = "".join(f",\n{indent}{name.ljust(width) if width > len(name) else f'{name} '}= {_value(name, fields[name])}" for name in names)
        edits.append((field.end, field.end, new))
    return edits
