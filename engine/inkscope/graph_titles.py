"""The names that a graph takes from its columns, for axes and curves."""
import re
from collections.abc import Sequence

from .records import ColumnRecord

BETWEEN_WORDS = re.compile(r"_[A-Za-z]{2}")


def spaced(text: str) -> str:
    """Underscores between words become spaces. A short subscript such as T_c stays."""
    return text.replace("_", " ") if BETWEEN_WORDS.search(text) else text


def column_title(column: ColumnRecord) -> str:
    return _with_unit(spaced(column.name), column.unit)


def mean_title(column: ColumnRecord) -> str:
    name = spaced(column.name)
    # “Mass” becomes “Mean mass”, but “pH” and “DNA” stay.
    return _with_unit(f"Mean {name[0].lower() + name[1:] if name[1:2].islower() else name}", column.unit)


def shared_title(columns: Sequence[ColumnRecord], more: str = "") -> str:
    """For an axis with several curves: the name and the unit, where all of them have the same."""
    names, units = {spaced(column.name) for column in columns}, {column.unit.strip() for column in columns}
    return _with_unit((names.pop() if len(names) == 1 else "Value") + more, units.pop() if len(units) == 1 else "")


def _with_unit(name: str, unit: str) -> str:
    return f"{name} ({unit.strip()})" if unit.strip() else name
