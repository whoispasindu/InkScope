"""The open project while the user works on it: its tables, undo and redo, sorted views, and saving.

Every change makes new immutable tables, so undo only goes back to the ones before.
"""
from dataclasses import dataclass, replace
from typing import Any
from weakref import WeakKeyDictionary

from .columns import column_letter
from .edits import TableEdits, write_edits
from .formulas import with_letters
from .problems import Problem
from .project import Project
from .records import ProjectState, SourceRecord, new_id
from .source_rows import Cancelled
from .view import Filter, Sort, View, make_view
from .worksheet import Worksheet

MOST_STEPS = 100


@dataclass(frozen=True, eq=False)
class _Moment:
    sheets: tuple[Worksheet, ...]
    sources: tuple[SourceRecord, ...]


class Workspace:
    def __init__(self, project: Project) -> None:
        self.project = project
        self._edit_files: WeakKeyDictionary[TableEdits, str] = WeakKeyDictionary()
        self._views: dict[str, View] = {}
        self._undo: list[_Moment] = []
        self._redo: list[_Moment] = []
        self._now = self._load(project.state)
        self.unsaved = False

    def sheet(self, table_id: str) -> Worksheet:
        found = next((sheet for sheet in self._now.sheets if sheet.record.id == table_id), None)
        if found is None:
            raise Problem("This table is not in the project any more.")
        return found

    def view(self, table_id: str) -> View | None:
        return self._views.get(table_id)

    def set_view(self, table_id: str, sort: Sort | None, chosen: Filter | None, cancelled: Cancelled) -> None:
        sheet = self.sheet(table_id)
        if sort or chosen:
            self._views[table_id] = make_view(sheet, sort, chosen, cancelled)
        else:
            self._views.pop(table_id, None)

    def change(self, sheet: Worksheet) -> None:
        """Puts a changed table in the place of the old one."""
        sheets = tuple(sheet if old.record.id == sheet.record.id else old for old in self._now.sheets)
        self._step(replace(self._now, sheets=sheets))

    def rename(self, table_id: str, name: str) -> None:
        name = " ".join(name.split())
        if not name or len(name) > 200:
            raise Problem("Type a name with at most 200 letters.")
        if any(sheet.record.name == name and sheet.record.id != table_id for sheet in self._now.sheets):
            raise Problem(f"Another sheet has the name “{name}”.")
        sheet = self.sheet(table_id)
        self.change(sheet.changed(record=replace(sheet.record, name=name)))

    def undo(self) -> str:
        """Goes one step back. Returns the ID of the table that changed, or nothing if a table came or went."""
        return self._go(self._undo, self._redo, "There is nothing to undo.")

    def redo(self) -> str:
        return self._go(self._redo, self._undo, "There is nothing to redo.")

    def take_from_project(self) -> None:
        """The project was changed on the disk, by an import or an older version. This is one step for undo."""
        self._step(self._load(self.project.state))
        self.unsaved = False

    def save(self, name: str = "") -> int:
        tables = tuple(replace(sheet.record, edits=self._edits_id(sheet)) for sheet in self._now.sheets)
        number = self.project.save(ProjectState(tables, self._now.sources), name)
        self.unsaved = False
        return number

    def describe(self) -> dict[str, Any]:
        """What the screens need to know about the project."""
        return {
            "id": self.project.id, "name": self.project.name, "folder": str(self.project.folder),
            "tables": [self._describe_table(sheet) for sheet in self._now.sheets],
            "sources": [{"id": source.id, "name": source.name, "keep": source.keep} for source in self._now.sources],
            "can_undo": bool(self._undo), "can_redo": bool(self._redo), "saved": not self.unsaved,
        }

    def _describe_table(self, sheet: Worksheet) -> dict[str, Any]:
        record, view = sheet.record, self.view(sheet.record.id)
        return {
            "id": record.id, "name": record.name, "source": record.source, "rows": record.rows, "rejected": record.rejected, "edited": sheet.edited,
            "columns": [
                {
                    "id": column.id, "letter": column_letter(i), "kind": column.kind, "name": column.name, "unit": column.unit, "comment": column.comment,
                    "role": column.role, "decimals": column.decimals, "formula": with_letters(column.formula, record.columns), "added": not column.stored,
                }
                for i, column in enumerate(record.columns)
            ],
            "view": view and {
                "rows": len(view.rows),
                "sort": view.sort and {"column": view.sort.column, "descending": view.sort.descending},
                "filter": view.filter and {"column": view.filter.column, "test": view.filter.test, "value": view.filter.value},
            },
        }

    def _load(self, state: ProjectState) -> _Moment:
        """Tables that did not change keep their edits, so they are not read or written again."""
        known = {file: edits for edits, file in self._edit_files.items()}
        sheets = []
        for record in state.tables:
            edits = known.get(record.edits) or self.project.table_edits(record)
            if record.edits:
                self._edit_files[edits] = record.edits
            sheets.append(Worksheet(self.project.table_folder(record), record, edits))
        return _Moment(tuple(sheets), state.sources)

    def _edits_id(self, sheet: Worksheet) -> str:
        """The file with the changed cells of this table. It is written only if the cells changed."""
        edits = sheet.edits
        if not edits.count:
            return ""
        known = self._edit_files.get(edits)
        if known and self.project.edits_file(known).is_file():
            return known
        made = new_id()
        write_edits(self.project.edits_file(made), edits, {column.id: column.kind for column in sheet.record.columns})
        self._edit_files[edits] = made
        return made

    def _step(self, new: _Moment) -> None:
        self._undo = [*self._undo, self._now][-MOST_STEPS:]
        self._redo = []
        self._switch(new)

    def _go(self, back: list[_Moment], forward: list[_Moment], nothing: str) -> str:
        if not back:
            raise Problem(nothing)
        before = self._now
        forward.append(before)
        self._switch(back.pop())
        if len(before.sheets) != len(self._now.sheets):
            return ""
        return next((new.record.id for old, new in zip(before.sheets, self._now.sheets, strict=True) if old is not new), "")

    def _switch(self, new: _Moment) -> None:
        """A sorted or filtered view stays as it is, unless its rows or columns are gone."""
        before = {sheet.record.id: sheet for sheet in self._now.sheets}
        after = {sheet.record.id: sheet for sheet in new.sheets}
        self._views = {
            table_id: view for table_id, view in self._views.items()
            if table_id in after and after[table_id].rows == before[table_id].rows
            and all(used is None or used.column in after[table_id].columns for used in (view.sort, view.filter))
        }
        self._now, self.unsaved = new, True
