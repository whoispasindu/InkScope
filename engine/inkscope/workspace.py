"""The open project while the user works on it: its tables, undo and redo, sorted views, and saving.

Every change makes new immutable tables, so undo only goes back to the ones before.
"""
from dataclasses import asdict, dataclass, replace
from typing import Any
from weakref import WeakKeyDictionary

from .columns import column_letter
from .edits import TableEdits, write_edits
from .formulas import with_letters
from .graph_records import GraphRecord, GraphSettings, read_graph_name
from .ids import new_id
from .problems import Problem
from .project import Project
from .records import ProjectState, SourceRecord
from .source_rows import Cancelled
from .view import Filter, Sort, View, make_view
from .worksheet import Worksheet

MOST_STEPS = 100


@dataclass(frozen=True, eq=False)
class _Moment:
    sheets: tuple[Worksheet, ...]
    sources: tuple[SourceRecord, ...]
    graphs: tuple[GraphRecord, ...]


class Workspace:
    def __init__(self, project: Project) -> None:
        self.project = project
        self._edit_files: WeakKeyDictionary[TableEdits, str] = WeakKeyDictionary()
        self._views: dict[str, View] = {}
        self._undo: list[_Moment] = []
        self._redo: list[_Moment] = []
        self._now = self._load(project.state)
        self._joinable = ""  # The graph of the last step, so quick changes to it can become one step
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

    def graph(self, graph_id: str) -> GraphRecord:
        found = next((graph for graph in self._now.graphs if graph.id == graph_id), None)
        if found is None:
            raise Problem("This graph is not in the project any more.")
        return found

    def add_graph(self, name: str, settings: GraphSettings) -> str:
        """Returns the ID of the new graph."""
        graph = GraphRecord(new_id(), self._free_graph_name(name), self._checked(settings))
        self._step(replace(self._now, graphs=(*self._now.graphs, graph)))
        return graph.id

    def change_graph(self, graph_id: str, name: str, settings: GraphSettings, join: bool) -> None:
        """With `join`, this and the change before it are one step for undo, for example while a title is typed."""
        before = self.graph(graph_id)
        after = GraphRecord(graph_id, name if name == before.name else self._free_graph_name(name, graph_id), self._checked(settings))
        if after == before:
            return
        new = replace(self._now, graphs=tuple(after if graph is before else graph for graph in self._now.graphs))
        if join and self._joinable == graph_id:
            self._switch(new)
        else:
            self._step(new)
        self._joinable = graph_id

    def remove_graph(self, graph_id: str) -> None:
        gone = self.graph(graph_id)
        self._step(replace(self._now, graphs=tuple(graph for graph in self._now.graphs if graph is not gone)))

    def refuse_if_drawn(self, table_id: str, column: str) -> None:
        """A column that a graph uses cannot go away."""
        for graph in self._now.graphs:
            if graph.settings.table == table_id and column in graph.settings.columns():
                raise Problem(f"The graph “{graph.name}” uses this column. Change or delete the graph first.")

    def _free_graph_name(self, name: str, own_id: str = "") -> str:
        name = read_graph_name(name)
        if any(graph.name == name and graph.id != own_id for graph in self._now.graphs):
            raise Problem(f"Another graph has the name “{name}”.")
        return name

    def _checked(self, settings: GraphSettings) -> GraphSettings:
        if not settings.columns() <= set(self.sheet(settings.table).columns):
            raise Problem("This column is not in the table any more.")
        return settings

    def undo(self) -> tuple[str, str]:
        """Goes one step back. Returns the IDs of the table and of the graph that changed, or nothing if one came or went."""
        return self._go(self._undo, self._redo, "There is nothing to undo.")

    def redo(self) -> tuple[str, str]:
        return self._go(self._redo, self._undo, "There is nothing to redo.")

    def take_from_project(self) -> None:
        """The project was changed on the disk, by an import or an older version. This is one step for undo."""
        self._step(self._load(self.project.state))
        self.unsaved = False

    def save(self, name: str = "") -> int:
        tables = tuple(replace(sheet.record, edits=self._edits_id(sheet)) for sheet in self._now.sheets)
        number = self.project.save(ProjectState(tables, self._now.sources, self._now.graphs), name)
        self.unsaved = False
        return number

    def describe(self) -> dict[str, Any]:
        """What the screens need to know about the project."""
        return {
            "id": self.project.id, "name": self.project.name, "folder": str(self.project.folder),
            "tables": [self._describe_table(sheet) for sheet in self._now.sheets],
            "sources": [{"id": source.id, "name": source.name, "keep": source.keep} for source in self._now.sources],
            "graphs": [{"id": graph.id, "name": graph.name, **asdict(graph.settings)} for graph in self._now.graphs],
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
        return _Moment(tuple(sheets), state.sources, state.graphs)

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
        self._joinable = ""
        self._switch(new)

    def _go(self, back: list[_Moment], forward: list[_Moment], nothing: str) -> tuple[str, str]:
        if not back:
            raise Problem(nothing)
        before = self._now
        forward.append(before)
        self._joinable = ""
        self._switch(back.pop())
        tables = [] if len(before.sheets) != len(self._now.sheets) else zip(before.sheets, self._now.sheets, strict=True)
        graphs = [] if len(before.graphs) != len(self._now.graphs) else zip(before.graphs, self._now.graphs, strict=True)
        return next((new.record.id for old, new in tables if old is not new), ""), next((new.id for old, new in graphs if old is not new), "")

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
