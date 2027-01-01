"""The open project while the user works on it: its tables, undo and redo, sorted views, and saving.

Every change makes new immutable tables, so undo only goes back to the ones before.
"""
from collections.abc import Callable
from dataclasses import asdict, dataclass, replace
from typing import Any
from weakref import WeakKeyDictionary

from .analysis_records import AnalysisRecord, AnalysisSettings
from .columns import column_letter
from .edits import TableEdits, write_edits
from .figure_records import FigureRecord, FigureSettings, Panel, fits
from .formulas import with_letters
from .graph_records import GraphRecord, GraphSettings, read_graph_name
from .ids import new_id
from .library_records import Library
from .paper_change import PaperEdit
from .paper_store import PaperStore
from .problems import Problem
from .project import Project
from .records import ProjectState, SourceRecord
from .safe_files import write_json
from .source_rows import Cancelled
from .view import Filter, Sort, View, make_view
from .worksheet import Worksheet

MOST_STEPS = 100
Rewrite = Callable[[tuple[PaperEdit, ...], bool], bool]


@dataclass(frozen=True, eq=False)
class _Moment:
    sheets: tuple[Worksheet, ...]
    sources: tuple[SourceRecord, ...]
    graphs: tuple[GraphRecord, ...]
    figures: tuple[FigureRecord, ...]
    analyses: tuple[AnalysisRecord, ...]
    library: Library = Library()
    written: tuple[PaperEdit, ...] = ()  # What the step to this moment changed in the text of the paper


class Workspace:
    def __init__(self, project: Project) -> None:
        self.project, self.paper = project, PaperStore(project)
        self._edit_files: WeakKeyDictionary[TableEdits, str] = WeakKeyDictionary()
        self._library_files: WeakKeyDictionary[Library, str] = WeakKeyDictionary()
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

    def graph(self, graph_id: str) -> GraphRecord:
        found = next((graph for graph in self._now.graphs if graph.id == graph_id), None)
        if found is None:
            raise Problem("This graph is not in the project any more.")
        return found

    def add_graph(self, name: str, settings: GraphSettings) -> str:
        """Returns the ID of the new graph."""
        graph = GraphRecord(new_id(), _free_name(name, self._now.graphs, "graph"), self._checked(settings))
        self._step(replace(self._now, graphs=(*self._now.graphs, graph)))
        return graph.id

    def change_graph(self, graph_id: str, name: str, settings: GraphSettings) -> str:
        """Returns a sentence if a page with this graph had to change too."""
        before = self.graph(graph_id)
        after = GraphRecord(graph_id, _free_name(name, self._now.graphs, "graph", graph_id), self._checked(settings))
        if after == before:
            return ""
        figures, lost = self._with_graph(after)
        self._step(replace(self._now, graphs=tuple(after if graph is before else graph for graph in self._now.graphs), figures=figures))
        return f"This graph has other settings on {' and '.join(lost)}. They do not fit any more, so that panel looks like the graph again." if lost else ""

    def _with_graph(self, graph: GraphRecord) -> tuple[tuple[FigureRecord, ...], list[str]]:
        """The pages with a changed graph, and the names of those where its own look had to go."""
        figures, lost = [], []
        for figure in self._now.figures:
            panels = tuple(Panel(graph.id) if panel.graph == graph.id and not fits(panel, graph) else panel for panel in figure.settings.panels)
            if panels != figure.settings.panels:
                lost.append(f"“{figure.name}”")
                figure = replace(figure, settings=replace(figure.settings, panels=panels))
            figures.append(figure)
        return tuple(figures), lost

    def remove_graph(self, graph_id: str) -> None:
        """Its panels on pages become empty in the same step, so undo brings back everything."""
        self.paper.refuse_if_linked(graph_id, "graph")
        gone = self.graph(graph_id)
        figures = tuple(
            replace(figure, settings=replace(figure.settings, panels=tuple(Panel() if panel.graph == graph_id else panel for panel in figure.settings.panels)))
            if any(panel.graph == graph_id for panel in figure.settings.panels) else figure
            for figure in self._now.figures
        )
        self._step(replace(self._now, graphs=tuple(graph for graph in self._now.graphs if graph is not gone), figures=figures))

    def graphs_by_id(self) -> dict[str, GraphRecord]:
        return {graph.id: graph for graph in self._now.graphs}

    def to_draw(self, item_id: str) -> tuple[GraphRecord | FigureRecord, dict[str, GraphRecord], dict[str, Worksheet], dict[str, AnalysisSettings]]:
        """A graph or a page with everything it shows, all from the same moment. Another request can change the project meanwhile."""
        now = self._now
        found = next((item for item in (*now.graphs, *now.figures) if item.id == item_id), None)
        if found is None:
            raise Problem("This graph or page is not in the project any more.")
        return found, {graph.id: graph for graph in now.graphs}, {sheet.record.id: sheet.used() for sheet in now.sheets}, {fit.id: fit.settings for fit in now.analyses}

    def figure(self, figure_id: str) -> FigureRecord:
        found = next((figure for figure in self._now.figures if figure.id == figure_id), None)
        if found is None:
            raise Problem("This page is not in the project any more.")
        return found

    def add_figure(self, name: str, settings: FigureSettings) -> str:
        """Returns the ID of the new page."""
        figure = FigureRecord(new_id(), _free_name(name, self._now.figures, "page"), settings)
        self._step(replace(self._now, figures=(*self._now.figures, figure)))
        return figure.id

    def change_figure(self, figure_id: str, name: str, settings: FigureSettings) -> None:
        before = self.figure(figure_id)
        after = FigureRecord(figure_id, _free_name(name, self._now.figures, "page", figure_id), settings)
        if after != before:
            self._step(replace(self._now, figures=tuple(after if figure is before else figure for figure in self._now.figures)))

    def remove_figure(self, figure_id: str) -> None:
        self.paper.refuse_if_linked(figure_id, "page")
        gone = self.figure(figure_id)
        self._step(replace(self._now, figures=tuple(figure for figure in self._now.figures if figure is not gone)))

    def analysis(self, analysis_id: str) -> AnalysisRecord:
        found = next((analysis for analysis in self._now.analyses if analysis.id == analysis_id), None)
        if found is None:
            raise Problem("This analysis is not in the project any more.")
        return found

    def fits(self) -> dict[str, AnalysisSettings]:
        """The settings of all analyses by ID, for the lines in graphs"""
        return {analysis.id: analysis.settings for analysis in self._now.analyses}

    def add_analysis(self, name: str, settings: AnalysisSettings) -> str:
        """Returns the ID of the new analysis."""
        analysis = AnalysisRecord(new_id(), _free_name(name, self._now.analyses, "analysis"), self._checked(settings))
        self._step(replace(self._now, analyses=(*self._now.analyses, analysis)))
        return analysis.id

    def change_analysis(self, analysis_id: str, name: str, settings: AnalysisSettings) -> None:
        before = self.analysis(analysis_id)
        after = AnalysisRecord(analysis_id, _free_name(name, self._now.analyses, "analysis", analysis_id), self._checked(settings))
        if after != before:
            self._step(replace(self._now, analyses=tuple(after if analysis is before else analysis for analysis in self._now.analyses)))

    def remove_analysis(self, analysis_id: str) -> None:
        """Its line leaves the graphs in the same step, so undo brings back everything."""
        self.paper.refuse_if_linked(analysis_id, "report")
        gone = self.analysis(analysis_id)
        graphs = tuple(
            replace(graph, settings=replace(graph.settings, fits=tuple(fit for fit in graph.settings.fits if fit != analysis_id)))
            if analysis_id in graph.settings.fits else graph for graph in self._now.graphs
        )
        self._step(replace(self._now, graphs=graphs, analyses=tuple(analysis for analysis in self._now.analyses if analysis is not gone)))

    def refuse_if_used(self, table_id: str, column: str) -> None:
        """A column that a graph or an analysis uses cannot go away."""
        for what, items in (("graph", self._now.graphs), ("analysis", self._now.analyses)):
            for item in items:
                if item.settings.table == table_id and column in item.settings.columns():
                    raise Problem(f"The {what} “{item.name}” uses this column. Change or delete the {what} first.")

    def _checked[Settings: (GraphSettings, AnalysisSettings)](self, settings: Settings) -> Settings:
        if not settings.columns() <= set(self.sheet(settings.table).columns):
            raise Problem("This column is not in the table any more.")
        if isinstance(settings, GraphSettings) and not set(settings.fits) <= set(self.fits()):
            raise Problem("This analysis is not in the project any more.")
        return settings

    @property
    def library(self) -> Library:
        return self._now.library

    def change_library(self, library: Library, written: tuple[PaperEdit, ...] = ()) -> None:
        """One step for undo. `written` is what changed in the paper at the same time."""
        if library is not self._now.library or written:
            self._step(replace(self._now, library=library), written)

    def take_library(self, library: Library) -> None:
        """The library got entries that were already in the paper. That is no step of the user, so there is nothing to undo."""
        if library is not self._now.library:
            self._now, self.unsaved = replace(self._now, library=library), True

    def undo(self, rewrite: Rewrite = lambda _edits, _back: False) -> dict[str, str]:
        """Goes one step back. Returns the IDs of the table, graph, page and analysis that changed, or empty if one came or went, and a note.

        `rewrite` changes the text of the paper back. It answers false if that is not possible any more.
        """
        written = self._now.written
        return self._go(self._undo, self._redo, "There is nothing to undo.") | _paper_note(written, lambda: rewrite(written, True))

    def redo(self, rewrite: Rewrite = lambda _edits, _back: False) -> dict[str, str]:
        changed = self._go(self._redo, self._undo, "There is nothing to redo.")
        written = self._now.written
        return changed | _paper_note(written, lambda: rewrite(written, False))

    def take_from_project(self) -> None:
        """The project was changed on the disk, by an import or an older version. This is one step for undo."""
        self._step(self._load(self.project.state))
        self.unsaved = False

    def save(self, name: str = "") -> int:
        tables = tuple(replace(sheet.record, edits=self._edits_id(sheet)) for sheet in self._now.sheets)
        number = self.project.save(ProjectState(tables, self._now.sources, self._now.graphs, self._now.figures, self._now.analyses, self._library_id()), name)
        self.unsaved = False
        return number

    def describe(self) -> dict[str, Any]:
        """What the screens need to know about the project."""
        return {
            "id": self.project.id, "name": self.project.name, "folder": str(self.project.folder),
            "tables": [self._describe_table(sheet) for sheet in self._now.sheets],
            "sources": [{"id": source.id, "name": source.name, "keep": source.keep} for source in self._now.sources],
            "graphs": [{"id": graph.id, "name": graph.name, **asdict(graph.settings)} for graph in self._now.graphs],
            "figures": [{"id": figure.id, "name": figure.name, **asdict(figure.settings)} for figure in self._now.figures],
            "analyses": [{"id": analysis.id, "name": analysis.name, **asdict(analysis.settings)} for analysis in self._now.analyses],
            "paper": {"linked": bool(self.paper.paper.source), "problem": self.paper.problem, "numbers": len(self.paper.paper.numbers), "figures": [link.figure for link in self.paper.paper.figures]},
            "library": {"stamp": self.library.stamp, "items": sum(not item.trashed for item in self.library.items)},
            "can_undo": bool(self._undo), "can_redo": bool(self._redo), "saved": not self.unsaved,
        }

    def _describe_table(self, sheet: Worksheet) -> dict[str, Any]:
        record, view = sheet.record, self.view(sheet.record.id)
        return {
            "id": record.id, "name": record.name, "source": record.source, "rows": record.rows, "rejected": record.rejected, "edited": sheet.edited, "excluded": len(record.exclusions), "version": sheet.version,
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
        library = next((library for library, file in self._library_files.items() if file == state.library), None) or self.project.library(state)
        if state.library:
            self._library_files[library] = state.library
        return _Moment(tuple(sheets), state.sources, state.graphs, state.figures, state.analyses, library)

    def _library_id(self) -> str:
        """The file with the references. It is written only if they changed."""
        library = self.library
        if not (library.items or library.collections or library.imports or library.deleted):
            return ""
        known = self._library_files.get(library)
        if known and self.project.library_file(known).is_file():
            return known
        made = new_id()
        write_json(self.project.library_file(made), library.to_json())
        self._library_files[library] = made
        return made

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

    def _step(self, new: _Moment, written: tuple[PaperEdit, ...] = ()) -> None:
        self._undo = [*self._undo, self._now][-MOST_STEPS:]
        self._redo = []
        self._switch(replace(new, written=written))

    def _go(self, back: list[_Moment], forward: list[_Moment], nothing: str) -> dict[str, str]:
        if not back:
            raise Problem(nothing)
        before = self._now
        forward.append(before)
        self._switch(back.pop())
        table = _changed_one(before.sheets, self._now.sheets)
        pairs = {"graph": (before.graphs, self._now.graphs), "figure": (before.figures, self._now.figures), "analysis": (before.analyses, self._now.analyses)}
        changed = {what: _changed_one(*pair) for what, pair in pairs.items()}
        return {"table": table.record.id if table else "", **{what: item.id if item else "" for what, item in changed.items()}}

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


def _paper_note(written: tuple[PaperEdit, ...], rewrite: Callable[[], bool]) -> dict[str, str]:
    return {"note": "The text of your paper changed since then, so InkScope left it as it is." if written and not rewrite() else ""}


def _free_name(name: str, others: tuple[GraphRecord, ...] | tuple[FigureRecord, ...] | tuple[AnalysisRecord, ...], what: str, own_id: str = "") -> str:
    name = read_graph_name(name)
    if any(other.name == name and other.id != own_id for other in others):
        raise Problem(f"Another {what} has the name “{name}”.")
    return name


def _changed_one(before: tuple[Any, ...], after: tuple[Any, ...]) -> Any | None:
    """The first one that is different now. None if one came or went."""
    return next((new for old, new in zip(before, after, strict=True) if old is not new), None) if len(before) == len(after) else None
