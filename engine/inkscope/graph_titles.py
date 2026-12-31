"""The names that a graph takes from its columns, for axes and curves."""
import re
from collections.abc import Sequence

from .records import ColumnRecord

BETWEEN_WORDS = re.compile(r"_[A-Za-z]{2}")
# Longer names than this do not fit in a legend.
LONG_NAME = 24
SMALL_WORDS = {"a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "the", "to", "with"}


def spaced(text: str) -> str:
    """Underscores between words become spaces. A short subscript such as T_c stays."""
    return text.replace("_", " ") if BETWEEN_WORDS.search(text) else text


def column_title(column: ColumnRecord) -> str:
    return _with_unit(spaced(column.name), column.unit)


def mean_title(column: ColumnRecord) -> str:
    name = spaced(column.name)
    # “Mass” becomes “Mean mass”, but “pH” and “DNA” stay.
    return _with_unit(f"Mean {name[0].lower() + name[1:] if name[1:2].islower() else name}", column.unit)


def x_title(columns: Sequence[ColumnRecord]) -> str:
    """For curves that each have their own X column: “Strain 1” and “Strain 2” become “Strain”."""
    return _shared(columns, _first_words([spaced(column.name) for column in columns]) or spaced(columns[0].name))


def y_title(columns: Sequence[ColumnRecord], more: str = "") -> str:
    """For an axis with several curves. The words that `short_names` leaves out stand here."""
    names = [spaced(column.name) for column in columns]
    return _shared(columns, (_first_words(names) if _too_long(names) else "") or "Value", more)


def short_names(names: Sequence[str]) -> list[str]:
    """Leaves out the words at the start and the end that all names share, if a name is too long for a legend."""
    if len(set(names)) < 2 or not _too_long(names):
        return list(names)
    words = [name.split() for name in names]
    shortest = min(len(one) for one in words)
    start = min(_same_words(words), shortest - 1)
    end = min(_same_words([one[::-1] for one in words]), shortest - 1 - start)
    return [" ".join(one[start:len(one) - end]) for one in words]


def _too_long(names: Sequence[str]) -> bool:
    return max(map(len, names), default=0) > LONG_NAME


def _same_words(names: Sequence[Sequence[str]]) -> int:
    """How many words are the same in all names, counted from the start"""
    count = 0
    for words in zip(*names, strict=False):
        if len(set(words)) > 1:
            break
        count += 1
    return count


def _first_words(names: Sequence[str]) -> str:
    words = [name.split() for name in names]
    shared = words[0][:_same_words(words)]
    while shared and shared[-1].lower() in SMALL_WORDS:
        shared.pop()
    return " ".join(shared)


def _shared(columns: Sequence[ColumnRecord], different: str, more: str = "") -> str:
    """The name and the unit, where all columns have the same. `different` is the name if they do not."""
    names, units = {spaced(column.name) for column in columns}, {column.unit.strip() for column in columns}
    return _with_unit((names.pop() if len(names) == 1 else different) + more, units.pop() if len(units) == 1 else "")


def _with_unit(name: str, unit: str) -> str:
    return f"{name} ({unit.strip()})" if unit.strip() else name
