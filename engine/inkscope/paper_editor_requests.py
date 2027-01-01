"""The requests of the paper editor. Only these write the text of the author, and only what the author typed."""
import base64
from collections.abc import Callable
from typing import TYPE_CHECKING, Any

from .problems import Problem
from .sheet_requests import Request

if TYPE_CHECKING:
    from .paper_requests import PaperRequests
    from .paper_source import PaperSource
    from .workspace import Workspace


class PaperEditorRequests:
    def __init__(self, opened: Callable[[], "Workspace"], papers: "PaperRequests") -> None:
        self._opened, self._papers = opened, papers
        self.operations: dict[str, Callable[[Request], Any]] = {
            "paper_place": self._paper_place,
            "paper_source": self._paper_source,
            "save_paper_text": self._save_paper_text,
            "keep_paper_text": self._keep_paper_text,
            "add_paper_text": self._add_paper_text,
            "paper_image": self._paper_image,
            "start_paper": self._start_paper,
        }

    def _source(self, request: Request) -> "PaperSource":
        from .paper_source import PaperSource
        store = self._opened().paper
        if not store.paper.source:
            raise Problem("Link your paper first.")
        return PaperSource(self._papers.root(store, request), store.paper.main)

    def _paper_place(self, _request: Request) -> dict[str, Any]:
        """Is the paper a folder or a copy in the project, and which file is its main file? Only the app asks this, before it opens a file."""
        paper = self._opened().paper.paper
        return {"source": paper.source, "main": paper.main}

    def _paper_source(self, request: Request) -> dict[str, Any]:
        """Every text file of the paper. `used` is true for the files that the main file loads."""
        store = self._opened().paper
        source, used = self._source(request), self._papers.text(store, request).files
        files = source.read(request["known"])
        return {"main": store.paper.main, "files": [file | {"used": file["name"] in used or not file["name"].endswith(".tex") or file["locked"]} for file in files]}

    def _save_paper_text(self, request: Request) -> dict[str, Any]:
        return self._source(request).save(request["file"], request["text"], request["mark"])

    def _keep_paper_text(self, request: Request) -> dict[str, Any]:
        return {"copy": self._opened().paper.keep_text(request["file"], request["text"])}

    def _add_paper_text(self, request: Request) -> dict[str, Any]:
        return self._source(request).add(request["file"])

    def _paper_image(self, request: Request) -> dict[str, Any]:
        kind, data = self._source(request).picture(request["file"])
        return {"kind": kind, "picture": base64.b64encode(data).decode()}

    def _start_paper(self, request: Request) -> dict[str, Any]:
        """Writes the first files of a new paper into the project and starts to use them."""
        from .new_paper import first_files
        workspace = self._opened()
        folder = workspace.paper.new_copy()
        for name, text in first_files(request["title"], request["layout"]).items():
            (folder / name).write_text(text, encoding="utf-8", newline="\n")
        workspace.paper.use_waiting_copy()
        self._papers.start(workspace, request | {"source": "copy", "main": "main.tex"})
        return self._papers.done()
