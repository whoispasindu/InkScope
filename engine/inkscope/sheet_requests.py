"""The requests of the worksheet: reading, sorting, statistics and every change to a table."""
from collections.abc import Callable
from dataclasses import asdict
from typing import TYPE_CHECKING, Any

from .problems import Problem
from .source_rows import Cancelled

if TYPE_CHECKING:
    from .workspace import Workspace

MAX_ROWS_AT_ONCE = 10_000
Request = dict[str, Any]


class SheetRequests:
    def __init__(self, opened: Callable[[], "Workspace"], cancelled: Cancelled) -> None:
        self._opened, self._cancelled = opened, cancelled
        self.operations: dict[str, Callable[[Request], Any]] = {
            "read_rows": self._read_rows,
            "copy_cells": self._copy_cells,
            "find_row": self._find_row,
            "set_view": self._set_view,
            "statistics": self._statistics,
            "column_statistics": self._column_statistics,
            "quick_look": self._quick_look,
            "set_cell": self._set_cell,
            "paste": self._paste,
            "clear_cells": self._clear_cells,
            "fill": self._fill,
            "exclude_values": self._exclude_values,
            "put_back_values": self._put_back_values,
            "add_column": self._add_column,
            "change_column": self._change_column,
            "remove_column": self._remove_column,
            "rename_table": self._rename_table,
            "undo": lambda request: self._go(request, "undo"),
            "redo": lambda request: self._go(request, "redo"),
        }

    def _sheet(self, request: Request):
        """The table, its view, and a check that the columns still exist."""
        workspace = self._opened()
        sheet = workspace.sheet(request["table"])
        for name in request.get("columns") or [request["column"]] if "column" in request or "columns" in request else []:
            if name not in sheet.columns:
                raise Problem("This column is not in the table any more.")
        return sheet, workspace.view(request["table"])

    def _rows(self, request: Request, most: int | None = None):
        from .shown_cells import shown_rows
        sheet, view = self._sheet(request)
        return sheet, shown_rows(sheet, view, request["start"], request["count"] if most is None else min(request["count"], most))

    def _done(self, note: str = "") -> dict[str, Any]:
        return {"project": self._opened().describe(), "note": note}

    def _changed(self, change: tuple[Any, str]) -> dict[str, Any]:
        self._opened().change(change[0])
        return self._done(change[1])

    def _read_rows(self, request: Request) -> dict[str, Any]:
        from .shown_cells import read_block
        sheet, rows = self._rows(request, MAX_ROWS_AT_ONCE)
        return read_block(sheet, rows, request["columns"])

    def _copy_cells(self, request: Request) -> dict[str, Any]:
        from .shown_cells import copy_text
        sheet, rows = self._rows(request)
        return copy_text(sheet, rows, request["columns"])

    def _find_row(self, request: Request) -> int | None:
        """Where a row is shown now. None if a filter hides it or if it is not in the table."""
        from .view import place_of_row
        sheet, view = self._sheet(request)
        return place_of_row(sheet, view, request["row_id"])

    def _set_view(self, request: Request) -> dict[str, Any]:
        from .view import Filter, Sort
        sort, chosen = request["sort"], request["filter"]
        self._opened().set_view(request["table"], sort and Sort(**sort), chosen and Filter(**chosen), self._cancelled)
        return self._done()

    def _statistics(self, request: Request) -> dict[str, Any]:
        from .statistics import describe
        sheet, rows = self._rows(request)
        return asdict(describe(sheet.used(), request["columns"], None if len(rows) == sheet.rows else rows, self._cancelled))

    def _column_statistics(self, request: Request) -> dict[str, Any]:
        """The whole column, also if a filter hides some rows."""
        from .statistics import describe
        sheet, _ = self._sheet(request)
        return asdict(describe(sheet.used(), [request["column"]], None, self._cancelled))

    def _quick_look(self, request: Request) -> dict[str, Any] | None:
        from .quick_look import quick_look
        sheet, _ = self._sheet(request)
        look = quick_look(sheet.used(), request["column"], self._cancelled)
        return look and asdict(look)

    def _set_cell(self, request: Request) -> dict[str, Any]:
        from .cell_changes import set_cell
        return self._changed(set_cell(*self._sheet(request), request["row"], request["column"], request["text"]))

    def _paste(self, request: Request) -> dict[str, Any]:
        from .cell_changes import paste
        return self._changed(paste(*self._sheet(request), request["row"], request["column"], request["text"]))

    def _clear_cells(self, request: Request) -> dict[str, Any]:
        from .cell_changes import clear_cells
        return self._changed(clear_cells(*self._sheet(request), request["start"], request["count"], request["columns"]))

    def _fill(self, request: Request) -> dict[str, Any]:
        from .cell_changes import fill
        return self._changed(fill(*self._sheet(request), request["start"], request["count"], request["columns"], request["from"], request["from_count"]))

    def _exclude_values(self, request: Request) -> dict[str, Any]:
        from .exclusions import exclude
        return self._changed((exclude(self._sheet(request)[0], request["cells"], request["reason"]), ""))

    def _put_back_values(self, request: Request) -> dict[str, Any]:
        from .exclusions import put_back
        return self._changed((put_back(self._sheet(request)[0], request["cells"]), ""))

    def _add_column(self, request: Request) -> dict[str, Any]:
        from .column_changes import add_column
        return self._changed((add_column(self._sheet(request)[0], request["name"], request["kind"], request["formula"]), ""))

    def _change_column(self, request: Request) -> dict[str, Any]:
        from .column_changes import change_column
        return self._changed((change_column(self._sheet(request)[0], request["column"], request["changes"]), ""))

    def _remove_column(self, request: Request) -> dict[str, Any]:
        from .column_changes import remove_column
        self._opened().refuse_if_used(request["table"], request["column"])
        return self._changed((remove_column(self._sheet(request)[0], request["column"]), ""))

    def _rename_table(self, request: Request) -> dict[str, Any]:
        self._opened().rename(request["table"], request["name"])
        return self._done()

    def _go(self, request: Request, way: str) -> dict[str, Any]:
        """The app adds the folder of the paper, because a step can also have changed its text."""
        def rewrite(edits: tuple[Any, ...], back: bool) -> bool:
            from .paper_change import go_through_again
            from .paper_source import open_source
            try:
                return go_through_again(open_source(self._opened().paper, request.get("folder")), edits, back)
            except (Problem, OSError):
                return False
        changed = getattr(self._opened(), way)(rewrite)
        return {**self._done(), **changed}
