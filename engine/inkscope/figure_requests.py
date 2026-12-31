"""The requests of the page and export screens: every change to a page, the final figure, and the files made from it."""
import base64
import io
from collections.abc import Callable
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .problems import Problem
from .sheet_requests import Request
from .source_rows import Cancelled

if TYPE_CHECKING:
    from .workspace import Workspace

SHEET_SEPARATORS = {".csv": ",", ".tsv": "\t"}


class FigureRequests:
    def __init__(self, opened: Callable[[], "Workspace"], cancelled: Cancelled, tell: Callable[[Request, dict[str, Any]], None]) -> None:
        self._opened, self._cancelled, self._tell = opened, cancelled, tell
        self._drawer = None
        self.operations: dict[str, Callable[[Request], Any]] = {
            "add_figure": self._add_figure,
            "change_figure": self._change_figure,
            "change_panel": self._change_panel,
            "remove_figure": self._remove_figure,
            "draw_figure": lambda request: self._draw(request).to_json(),
            "final_figure": self._final_figure,
            "look_for_files": self._look_for_files,
            "save_figures": self._save_figures,
            "save_sheet": self._save_sheet,
        }

    def _done(self, figure: str = "") -> dict[str, Any]:
        return {"project": self._opened().describe(), "note": "", "figure": figure}

    def _add_figure(self, request: Request) -> dict[str, Any]:
        from .figure_records import FigureSettings, with_figure_changes
        workspace = self._opened()
        settings = with_figure_changes(FigureSettings(), request["changes"], workspace.graphs_by_id())
        return self._done(workspace.add_figure(request["name"], settings))

    def _change_figure(self, request: Request) -> dict[str, Any]:
        from .figure_records import with_figure_changes
        workspace, changes = self._opened(), dict(request["changes"])
        before = workspace.figure(request["figure"])
        name = changes.pop("name", before.name)
        workspace.change_figure(before.id, name, with_figure_changes(before.settings, changes, workspace.graphs_by_id()))
        return self._done(before.id)

    def _change_panel(self, request: Request) -> dict[str, Any]:
        from .figure_records import with_panel_changes
        workspace = self._opened()
        before = workspace.figure(request["figure"])
        workspace.change_figure(before.id, before.name, with_panel_changes(before.settings, request["place"], request["changes"], workspace.graphs_by_id()))
        return self._done(before.id)

    def _remove_figure(self, request: Request) -> dict[str, Any]:
        self._opened().remove_figure(request["figure"])
        return self._done()

    def _draw(self, request: Request):
        """Works for a page and for a single graph."""
        from .figure_drawing import FigureDrawer
        self._drawer = self._drawer or FigureDrawer()
        return self._drawer.draw(self._opened(), request["figure"], request["width"], self._cancelled)

    def _final_figure(self, request: Request) -> dict[str, Any]:
        """The figure as Matplotlib draws it, as a picture for the screen, and what is wrong with it."""
        from .final_figure import Look, picture
        image, findings = picture(self._draw(request), request["marks"], Look(request["dpi"], request["transparent"]))
        out = io.BytesIO()
        image.save(out, "PNG", compress_level=1)
        return {"picture": base64.b64encode(out.getvalue()).decode(), "width": image.width, "height": image.height, **vars(findings)}

    def _folder(self, request: Request) -> Path:
        """The folder that the user chose, or the one for figures in the project."""
        return Path(request["folder"]) if request["folder"] else self._opened().project.figures_folder()

    def _look_for_files(self, request: Request) -> dict[str, Any]:
        from .final_files import names_there
        folder = self._folder(request)
        return {"found": folder.is_dir(), "there": names_there(folder, request["names"])}

    def _save_figures(self, request: Request) -> dict[str, Any]:
        """Saves nothing if the folder is gone, or if there are old files and the user did not say what to do with them."""
        from .final_files import NewFile, check_names, names_there, save_files
        from .final_figure import Look
        look = Look(request["dpi"], request["transparent"], request["svg_text"])
        files = [
            NewFile(f"{one['name']}_data.csv" if kind == "csv" else f"{one['name']}.{kind}", lambda one=one, kind=kind: self._make(one, look, kind))
            for one in request["figures"] for kind in one["kinds"]
        ]
        names = [file.name for file in files]
        check_names(names)
        folder = self._folder(request)
        if not folder.is_dir():
            return {"state": "no folder", "names": names}
        there = names_there(folder, names)
        if there and request["old"] == "ask":
            return {"state": "old files", "names": there}
        saved = save_files(folder, files, request["old"], lambda done, name: self._tell(request, {"done": done, "of": len(files), "name": name}), self._cancelled)
        return {"state": "saved", "names": saved}

    def _make(self, one: dict[str, Any], look: Any, kind: str) -> bytes:
        from .csv_files import figure_numbers
        from .final_figure import pixel_file, vector_file
        drawn = self._draw(one)
        if kind == "csv":
            return figure_numbers(drawn, self._cancelled)
        return (vector_file if kind in ("pdf", "svg") else pixel_file)(drawn, one["marks"], look, kind)

    def _save_sheet(self, request: Request) -> dict[str, Any]:
        """The window for choosing a file name has already asked before it replaces a file."""
        from .csv_files import write_sheet
        from .ids import new_id
        from .safe_files import replace, sync_file
        workspace, path = self._opened(), Path(request["path"])
        sheet, view = workspace.sheet(request["table"]), workspace.view(request["table"])
        separator = SHEET_SEPARATORS.get(path.suffix.lower())
        if separator is None:
            raise Problem("Choose a name that ends with .csv or .tsv.")
        draft = path.with_name(f".inkscope-{new_id()}.part")
        try:
            rows = write_sheet(draft, sheet, view, separator, lambda done: self._tell(request, {"done": done}), self._cancelled)
            sync_file(draft)
            replace(draft, path)
        finally:
            draft.unlink(missing_ok=True)
        return {"rows": rows, "hidden": sheet.rows - rows}
