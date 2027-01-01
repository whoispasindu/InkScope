"""Finds the columns of another table that take the place of the ones an analysis uses."""
from collections.abc import Sequence
from dataclasses import replace

from .analysis_records import AnalysisSettings
from .columns import column_letter
from .problems import Problem
from .quick_look import x_of
from .records import ColumnRecord
from .worksheet import Worksheet


def on_other_sheet(settings: AnalysisSettings, sheet: Worksheet, other: Worksheet) -> tuple[AnalysisSettings, list[str]]:
    """The same settings for `other`, and what the user should know: columns that now have another unit."""
    here, there = sheet.record.columns, other.record.columns

    def match(column: str) -> str:
        return _match(here, there, column).id if column else ""

    ys = tuple(match(y) for y in settings.ys)
    if len(set(ys)) != len(ys):
        raise Problem(f"“{other.record.name}” does not have a column for each one of this analysis.")
    new_keys = dict(zip(settings.ys, ys, strict=True))
    compare = replace(settings.compare.of_columns(new_keys), second=match(settings.second))
    moved = replace(settings, table=other.record.id, ys=ys, x=match(settings.x), group=match(settings.group), signal=settings.signal.of_curves(new_keys), compare=compare)
    pairs = [(sheet.columns[old], other.columns[new]) for old, new in zip(settings.ys, ys, strict=True)]
    pairs += [(sheet.columns[a], other.columns[b]) for old, new in zip(settings.ys, ys, strict=True) if (a := settings.x or x_of(sheet, old)) and (b := moved.x or x_of(other, new))]
    notes = [f"“{new.name}” is in {new.unit or 'no unit'}, but “{old.name}” is in {old.unit or 'no unit'}." for old, new in pairs if old.unit.strip() != new.unit.strip()]
    return moved, list(dict.fromkeys(notes))


def _match(here: Sequence[ColumnRecord], there: Sequence[ColumnRecord], column: str) -> ColumnRecord:
    """The column with the same name, or else the one at the same place."""
    place = next((i for i, one in enumerate(here) if one.id == column), None)
    if place is None:
        raise Problem("This analysis uses a column that is not in the table any more.")
    old = here[place]
    same = [one for one in there if one.name == old.name and one.kind == old.kind]
    if len(same) == 1:
        return same[0]
    if place < len(there) and there[place].kind == old.kind:
        return there[place]
    raise Problem(f"The other sheet has no column like {column_letter(place)}, “{old.name}”.")
