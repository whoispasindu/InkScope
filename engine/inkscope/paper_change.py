"""Changes of the text of a paper that belong together, and how they are undone. Text that the author wrote meanwhile always stays."""
from collections.abc import Iterable
from dataclasses import dataclass
from typing import TYPE_CHECKING

from .problems import Problem

if TYPE_CHECKING:
    from .paper_source import PaperSource

AROUND = (60, 25, 12)  # Letters before and after a change that find its place again


@dataclass(frozen=True)
class PaperEdit:
    file: str
    before: str
    after: str


class PaperChange:
    """Collects what changes, and then writes it."""

    def __init__(self, source: "PaperSource") -> None:
        self._source = source
        self._there: dict[str, tuple[str, str] | None] = {}
        self._new: dict[str, str] = {}

    def text(self, name: str) -> str:
        if name not in self._new:
            self._there[name] = there = self._source.text(name)
            self._new[name] = there[0] if there else ""
        return self._new[name]

    def put(self, name: str, text: str) -> None:
        self.text(name)
        self._new[name] = text

    def write(self) -> tuple[PaperEdit, ...]:
        """The .bib files come first, so a citation never stands in the paper before its entry does."""
        edits = []
        for name in sorted(self._new, key=lambda name: not name.lower().endswith(".bib")):
            there, new = self._there[name], self._new[name]
            if new == (there[0] if there else ""):
                continue
            if not self._source.save(name, new, there[1] if there else "")["saved"]:
                raise Problem(f"“{name}” was just changed by another program. Please try again.")
            edits.append(PaperEdit(name, there[0] if there else "", new))
        return tuple(edits)


def go_through_again(source: "PaperSource", edits: Iterable[PaperEdit], back: bool) -> bool:
    """Undoes these changes, or makes them again. Answers false if the text there is different now. Then nothing is written."""
    change = PaperChange(source)
    for edit in edits:
        was, wanted = (edit.after, edit.before) if back else (edit.before, edit.after)
        text = _replaced(change.text(edit.file), was, wanted)
        if text is None:
            return False
        change.put(edit.file, text)
    change.write()
    return True


def _replaced(now: str, was: str, wanted: str) -> str | None:
    """Makes the step from `was` to `wanted` in the text of now. None if its place is not clear any more."""
    if now == was:
        return wanted
    start = _same_start(was, wanted)
    end = _same_start(was[start:][::-1], wanted[start:][::-1])
    for around in AROUND:
        before, after = was[max(0, start - around):start], was[len(was) - end:][:around]
        old = before + was[start:len(was) - end] + after
        if was.count(old) == now.count(old) == 1:
            place = now.index(old)
            return now[:place] + before + wanted[start:len(wanted) - end] + after + now[place + len(old):]
    return None


def _same_start(one: str, other: str) -> int:
    """How many letters at the start are the same"""
    low, high = 0, min(len(one), len(other))
    while low < high:
        middle = (low + high + 1) // 2
        low, high = (middle, high) if one[:middle] == other[:middle] else (low, middle - 1)
    return low
