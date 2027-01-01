"""Reads a BibTeX file: every entry with its place in the text, and the entries that cannot be read with the line of the mistake.

The file can come from a stranger. Nothing in it is ever run, and the time grows only with its length.
"""
import re
from bisect import bisect_right
from dataclasses import dataclass

from .problems import Problem

MOST_BYTES = 50 * 1024 * 1024
MOST_ENTRIES = 20_000
MOST_FIELDS = 200
LONGEST_VALUE = 100_000
LONGEST_KEY = 200
LONGEST_MISTAKE = 30  # Lines of an entry that cannot be read

START = re.compile(r"@[ \t]*([A-Za-z]+)\s*([{(])")
# An entry inside a value means that the value before it never ended.
IN_VALUE = re.compile(r'[{}"]|\n[ \t]*@[ \t]*[A-Za-z]+[ \t]*[{(][^\s{}(),="]*[ \t]*,')
KEY = re.compile(r"([^,{}\"=]*+)(?=[,})])")
FIELD = re.compile(r"[\s,]*([A-Za-z][A-Za-z0-9_:.+/-]*)\s*=\s*")
PLAIN = re.compile(r"[^\s,{}()\"#=]+")
JOIN = re.compile(r"\s*#\s*")
GAP = re.compile(r"[\s,]*")
NEXT_FIELD = re.compile(r"^[ \t]*[A-Za-z][A-Za-z0-9_-]*[ \t]*=[ \t]*[{\"]", re.MULTILINE)
SPACES = re.compile(r"\s+")
MONTHS = ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")


@dataclass(frozen=True)
class BibField:
    name: str  # In small letters
    value: str  # Without the brackets around it, and with one space for every gap
    start: int  # Of the name
    value_start: int
    end: int  # Of the value


@dataclass(frozen=True)
class BibEntry:
    type: str  # In small letters, such as “article”
    key: str
    written: tuple[BibField, ...]
    start: int
    end: int
    line: int
    last_line: int

    @property
    def fields(self) -> dict[str, str]:
        """BibTeX uses the first one if a field is there twice."""
        found: dict[str, str] = {}
        for field in self.written:
            found.setdefault(field.name, field.value)
        return found


@dataclass(frozen=True)
class BadEntry:
    key: str
    line: int
    wrong_line: int
    why: str
    lines: tuple[str, ...]


@dataclass(frozen=True)
class BibFile:
    text: str
    entries: tuple[BibEntry, ...]
    bad: tuple[BadEntry, ...]
    comments: tuple[tuple[int, int], ...] = ()  # Where each @comment starts and ends


class _Mistake(Exception):
    def __init__(self, why: str, place: int) -> None:
        super().__init__(why)
        self.why, self.place = why, place


def read_bibtex(text: str) -> BibFile:
    """`text` has only \\n at the end of its lines."""
    return _Reader(text).read()


def _keywords(value: str, written: str) -> str:
    """EndNote writes each keyword on a line of its own, with no sign between them."""
    if "\n" not in written or any(sign in written for sign in ",;#"):
        return value
    return "; ".join(words for line in written[1:-1].split("\n") if (words := SPACES.sub(" ", line).strip())) or value


class _Reader:
    def __init__(self, text: str) -> None:
        self._text = text
        self._lines = [0, *(found.end() for found in re.finditer("\n", text))]
        self._words = {month: month for month in MONTHS}  # What @string gives a name

    def _line(self, place: int) -> int:
        return bisect_right(self._lines, place)

    def read(self) -> BibFile:
        entries, bad, comments, place = [], [], [], 0
        while found := START.search(self._text, place):
            kind = found[1].lower()
            try:
                if kind == "comment":
                    place = self._after_comment(found)
                    comments.append((found.start(), place))
                elif kind == "preamble":
                    _, place = self._value(found.end())
                elif kind == "string":
                    place = self._string(found)
                else:
                    entry = self._entry(found, kind)
                    entries.append(entry)
                    place = entry.end
            except _Mistake as mistake:
                place = self._next_entry(found.end())
                if kind not in ("comment", "preamble", "string"):
                    bad.append(self._bad(found, mistake, place))
            if len(entries) + len(bad) > MOST_ENTRIES:
                raise Problem(f"This file has more than {MOST_ENTRIES:,} entries. Export a smaller part of your library.")
        return BibFile(self._text, tuple(entries), tuple(bad), tuple(comments))

    def _next_entry(self, place: int) -> int:
        found = re.compile(r"^[ \t]*(?=@[ \t]*[A-Za-z]+\s*[{(])", re.MULTILINE).search(self._text, place)
        return found.end() if found else len(self._text)

    def _after_comment(self, found: re.Match) -> int:
        """A comment can have any text, also without an end."""
        try:
            return self._braces_end(found.end()) if found[2] == "{" else found.end()
        except _Mistake:
            return found.end()

    def _string(self, found: re.Match) -> int:
        field = FIELD.match(self._text, found.end())
        if not field:
            raise _Mistake("", found.end())
        value, place = self._value(field.end())
        if len(value) <= LONGEST_VALUE:
            self._words[field[1].lower()] = value
        return place

    def _entry(self, found: re.Match, kind: str) -> BibEntry:
        found_key = KEY.match(self._text, found.end())
        key = SPACES.sub("", found_key[1]) if found_key else ""
        if len(key) > LONGEST_KEY or not found_key and not FIELD.match(self._text, found.end()):
            raise _Mistake("InkScope cannot read the citation key", found.end())
        close, place, fields = "}" if found[2] == "{" else ")", found_key.end() if found_key else found.end(), []
        while True:
            place = GAP.match(self._text, place).end()
            if self._text.startswith(close, place):
                place += 1
                break
            if place >= len(self._text) or START.match(self._text, place):
                raise self._never_closed(fields, close)
            name = FIELD.match(self._text, place)
            if not name:
                raise _Mistake(f"InkScope cannot read line {self._line(place)}", place)
            value, end = self._value(name.end())
            if len(value) > LONGEST_VALUE or len(fields) >= MOST_FIELDS:
                raise _Mistake(f"The text in line {self._line(place)} is too long", place)
            if name[1].lower() == "keywords":
                value = _keywords(value, self._text[name.end():end])
            fields.append(BibField(name[1].lower(), value, name.start(1), name.end(), end))
            place = end
        return BibEntry(kind, key, tuple(fields), found.start(), place, self._line(found.start()), self._line(place - 1))

    def _value(self, place: int) -> tuple[str, int]:
        """One value, which can have several parts with # between them. Returns the place after it."""
        parts, size = [], 0
        while True:
            if self._text.startswith("{", place):
                end = self._braces_end(place + 1)
                parts.append(self._text[place + 1:end - 1])
            elif self._text.startswith('"', place):
                end = self._quote_end(place)
                parts.append(self._text[place + 1:end - 1])
            elif found := PLAIN.match(self._text, place):
                end = found.end()
                parts.append(self._words.get(found[0].lower(), found[0]))
            else:
                raise _Mistake(f"InkScope cannot read line {self._line(place)}", place)
            more = JOIN.match(self._text, end)
            if not more:
                return SPACES.sub(" ", "".join(parts)).strip(), end
            size += len(parts[-1])
            if size > LONGEST_VALUE:  # A @string that uses itself again and again grows quickly.
                raise _Mistake(f"The text in line {self._line(place)} is too long", place)
            place = more.end()

    def _braces_end(self, place: int) -> int:
        """The place after the } that belongs to the { before `place`. BibTeX also counts \\{ and \\}."""
        depth = 1
        for found in IN_VALUE.finditer(self._text, place):
            if found[0] == "{":
                depth += 1
            elif found[0] == "}":
                depth -= 1
                if not depth:
                    return found.end()
            elif found[0] != '"':
                break
        raise self._open_end("}", place)

    def _quote_end(self, start: int) -> int:
        depth = 0
        for found in IN_VALUE.finditer(self._text, start + 1):
            if found[0] == "{":
                depth += 1
            elif found[0] == "}":
                depth -= 1
                if depth < 0:
                    break
            elif found[0] == '"':
                if not depth:
                    return found.end()
            else:
                break
        raise self._open_end('"', start + 1)

    def _never_closed(self, fields: list[BibField], close: str) -> _Mistake:
        """One value can take the } of the entry as its own end. Then the other fields are inside this value."""
        for field in fields:
            if inside := NEXT_FIELD.search(self._text, field.value_start, field.end):
                place = len(self._text[:inside.start()].rstrip()) - 1
                return _Mistake(f"A }} is missing in line {self._line(place)}", place)
        place = fields[-1].end - 1 if fields else len(self._text)
        return _Mistake(f"A {close} is missing after line {self._line(place)}", place)

    def _open_end(self, sign: str, place: int) -> _Mistake:
        """The sign is missing at the end of the line before the next field. That is where a person looks for it."""
        after = self._text.find("\n", place) + 1
        following = NEXT_FIELD.search(self._text, after, self._next_entry(place)) if after else None
        if following:
            place = len(self._text[:following.start()].rstrip()) - 1 if following.start() - place < LONGEST_VALUE else place
        return _Mistake(f"A {sign} is missing in line {self._line(place)}", place)

    def _bad(self, found: re.Match, mistake: _Mistake, end: int) -> BadEntry:
        first = self._line(found.start())
        key = re.compile(r"\s*([^\s,{}()\"=]{1,200})").match(self._text, found.end())
        lines = self._text[self._lines[first - 1]:min(end, found.start() + LONGEST_VALUE)].rstrip().split("\n")
        return BadEntry(key[1] if key else "", first, self._line(mistake.place), mistake.why, tuple(line[:300] for line in lines[:LONGEST_MISTAKE]))
