"""Changes to columns: adding, naming, calculating and removing them."""
from dataclasses import replace
from typing import Any

from .checked_values import MOST_DECIMALS
from .columns import ROLES, column_letter
from .formulas import read_formula
from .problems import Problem
from .records import ColumnRecord
from .source_rows import MAX_COLUMNS
from .table_store import POLARS_TYPES
from .worksheet import Worksheet

MOST_LETTERS = {"name": 200, "unit": 200, "comment": 2_000}


def add_column(sheet: Worksheet, name: str, kind: str, formula: str) -> Worksheet:
    """Adds a column at the end. With a formula it is calculated, without one its cells can be typed."""
    columns = sheet.record.columns
    if len(columns) >= MAX_COLUMNS:
        raise Problem(f"A table can have at most {MAX_COLUMNS:,} columns.")
    if kind not in POLARS_TYPES:
        raise Problem("Choose numbers, text or dates.")
    if formula.strip():
        kind, formula = "number", read_formula(formula, columns).stored
    number = max((int(column.id[1:]) for column in columns), default=0) + 1
    role = "Y" if kind == "number" else "Label"
    new = ColumnRecord(f"c{number}", kind, _text(name, "name") or f"Column {column_letter(len(columns))}", role=role, formula=formula.strip(), stored=False)
    return sheet.changed(record=replace(sheet.record, columns=(*columns, new)))


def change_column(sheet: Worksheet, column: str, changes: dict[str, Any]) -> Worksheet:
    columns = list(sheet.record.columns)
    place = list(sheet.columns).index(column)
    now, new = columns[place], {}
    for key, value in changes.items():
        if key in MOST_LETTERS:
            new[key] = _text(value, key)
        elif key == "role" and value in ROLES:
            new[key] = value
        elif key == "decimals" and type(value) is int and -1 <= value <= MOST_DECIMALS:
            new[key] = value
        elif key == "formula":
            if not now.formula:
                raise Problem("This column holds typed or imported values. Add a new column for a formula.")
            new[key] = read_formula(value, columns[:place]).stored
        else:
            raise Problem("This change to the column is not possible.")
    if "name" in new:
        new["name"] = new["name"] or f"Column {column_letter(place)}"
    columns[place] = replace(now, **new)
    return sheet.changed(record=replace(sheet.record, columns=tuple(columns)))


def remove_column(sheet: Worksheet, column: str) -> Worksheet:
    if sheet.columns[column].stored:
        raise Problem("This column came with the imported file, so it stays. You can remove only columns that you added.")
    for i, other in enumerate(sheet.record.columns):
        formula = sheet.formula(other.id)
        if formula and column in formula.uses:
            raise Problem(f"Column {column_letter(i)} is calculated from this column. Change its formula first.")
    columns = tuple(other for other in sheet.record.columns if other.id != column)
    if not columns:
        raise Problem("A table needs at least one column.")
    exclusions = tuple(one for one in sheet.record.exclusions if one.column != column)
    return sheet.changed(record=replace(sheet.record, columns=columns, exclusions=exclusions), edits=sheet.edits.without(column))


def _text(value: Any, key: str) -> str:
    text = value.strip() if key == "comment" else " ".join(str(value).split())
    if len(text) > MOST_LETTERS[key]:
        raise Problem(f"This is too long. Use at most {MOST_LETTERS[key]:,} letters.")
    return text
