"""Talks to the app: one JSON request on each input line, one JSON answer on each output line.

A long job also sends lines with `progress`. The request `cancel` stops the running job.
Changes are saved a moment after the last one. A line with `event` tells the app about it.
Paths come from the app's own file windows, never directly from a screen.
"""
import errno
import json
import os
import queue
import sys
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any, BinaryIO

from .analysis_requests import AnalysisRequests
from .figure_requests import FigureRequests
from .graph_requests import GraphRequests
from .library_requests import LibraryRequests
from .paper_requests import PaperRequests
from .problems import Cancelled, Problem
from .sheet_requests import SheetRequests
from .submission_requests import SubmissionRequests

MAX_ROWS_AT_ONCE = 10_000
SAVE_AFTER = 1.0  # Seconds after a change
TRY_AGAIN_AFTER = 10.0
LONGEST_GOODBYE = 10.0
OWN_MISTAKE = "Something went wrong in InkScope. Your data is safe. Please try again."


# These only read, and tables never change after they are made. So they can run beside the other requests, and the
# table still scrolls while a long column is measured.
BESIDE = {
    "statistics", "column_statistics", "quick_look", "draw_graph", "suggest_graph", "graph_kinds", "color_curves", "run_analysis", "graphs_for_line", "copy_results", "save_results",
    "draw_figure", "final_figure", "look_for_files", "save_figures", "save_sheet", "paper", "paper_results", "draw_paper_figure", "paper_picture",  # Matplotlib only works in one thread.
}


class Worker:
    """Answers requests and keeps the open project."""

    def __init__(self, send: Callable[[dict[str, Any]], None]) -> None:
        self._send = send
        self._stops: dict[int, threading.Event] = {}
        self._here = threading.local()  # The stop sign of the job in this thread
        self._guard = threading.Lock()
        self._workspace = None
        self._save_at: float | None = None
        self._leaving = False
        self._operations = {
            "ping": lambda _: "pong",
            "list_sheets": self._list_sheets,
            "preview_import": self._preview_import,
            "read_lines": self._read_lines,
            "create_project": self._create_project,
            "open_project": self._open_project,
            "close_project": self._close_project,
            "import_files": self._import_files,
            "read_rejected": self._read_rejected,
            "check_sources": self._check_sources,
            "save_version": self._save_version,
            "list_versions": self._list_versions,
            "restore_version": self._restore_version,
            "size_of_copy": self._size_of_copy,
            "pack_project": self._pack_project,
            "unpack_project": self._unpack_project,
        }
        self._operations |= SheetRequests(self._opened, self._cancelled).operations
        self._operations |= GraphRequests(self._opened, self._cancelled).operations
        self._operations |= AnalysisRequests(self._opened, self._cancelled).operations
        self._operations |= FigureRequests(self._opened, self._cancelled, self._tell).operations
        papers = PaperRequests(self._opened, self._cancelled)
        self._operations |= papers.operations | LibraryRequests(self._opened, papers).operations
        self._operations |= SubmissionRequests(self._opened, papers, self._cancelled, self._tell).operations

    def cancel(self, request_id: int) -> None:
        """Called from the reading thread while a job runs, or before it starts."""
        with self._guard:
            self._stops.setdefault(request_id, threading.Event()).set()

    def _cancelled(self) -> bool:
        return self._leaving or self._here.stop.is_set()

    def handle(self, request: dict[str, Any]) -> None:
        request_id = request.get("id")
        with self._guard:
            self._here.stop = self._stops.setdefault(request_id, threading.Event())
        try:
            operation = self._operations.get(request.get("op"))
            if operation is None:
                raise Problem(f"unknown operation: {request.get('op')}")
            answer = {"id": request_id, "result": operation(request)}
        except Cancelled:
            answer = {"id": request_id, "error": "Cancelled", "cancelled": True}
        except Problem as problem:
            answer = {"id": request_id, "error": str(problem)}
        except OSError as error:
            answer = {"id": request_id, "error": _system_message(error)}
        except BaseException as error:  # A mistake in our own code. The worker keeps running, so nothing else is lost.
            print(f"{type(error).__name__}: {error}", file=sys.stderr, flush=True)
            answer = {"id": request_id, "error": OWN_MISTAKE}
        with self._guard:
            self._stops.pop(request_id, None)
        try:
            self._send(answer)
        except ValueError:  # JSON has no word for infinite numbers.
            self._send({"id": request_id, "error": OWN_MISTAKE})

    def seconds_to_save(self) -> float | None:
        """How long to wait for the next request before `save_changes` must run. None if there is nothing to save."""
        if self._workspace is None or not self._workspace.unsaved:
            self._save_at = None
        elif self._save_at is None:
            self._save_at = time.monotonic() + SAVE_AFTER
        return None if self._save_at is None else max(0.0, self._save_at - time.monotonic())

    def save_changes(self) -> bool:
        """Saves on its own, so nobody waits for an answer. A failure is told to the app and tried again later."""
        if self._workspace is None or not self._workspace.unsaved:
            return True
        try:
            self._workspace.save()
        except Exception as error:
            if not isinstance(error, (Problem, OSError)):
                print(f"{type(error).__name__}: {error}", file=sys.stderr, flush=True)
            message = str(error) if isinstance(error, Problem) else _system_message(error) if isinstance(error, OSError) else OWN_MISTAKE
            self._save_at = time.monotonic() + TRY_AGAIN_AFTER
            self._send({"event": "not_saved", "message": message})
            return False
        self._save_at = None
        self._send({"event": "saved"})
        return True

    def leave(self) -> None:
        """Called from the reading thread when the app is gone. Stops the running job."""
        self._leaving = True

    def close(self) -> None:
        """Saves the last changes first. If that is not possible, the project stays open."""
        if self._workspace is None:
            return
        if self._workspace.unsaved:
            self._workspace.save()
        self._workspace.project.close()
        self._workspace = None

    def _opened(self):
        if self._workspace is None:
            raise Problem("Open a project first.")
        return self._workspace

    def _use(self, project) -> dict[str, Any]:
        from .workspace import Workspace
        try:
            self.close()
            self._workspace = Workspace(project)
        except BaseException:
            project.close()
            raise
        return self._workspace.describe()

    def _list_sheets(self, request: dict[str, Any]) -> list[str]:
        from .importing import list_sheets
        return list_sheets(Path(request["path"]))

    def _preview_import(self, request: dict[str, Any]) -> dict[str, Any]:
        from .preview import preview
        return preview(Path(request["path"]), request.get("choices") or {})

    def _read_lines(self, request: dict[str, Any]) -> list[str]:
        from .text_file import read_lines
        return read_lines(Path(request["path"]), request["encoding"])

    def _create_project(self, request: dict[str, Any]) -> dict[str, Any]:
        from .project import Project
        return self._use(Project.create(Path(request["parent"]), request["name"]))

    def _open_project(self, request: dict[str, Any]) -> dict[str, Any]:
        from .project import Project
        folder = Path(request["folder"])
        if self._workspace and self._workspace.project.folder == folder:
            self.close()
        return self._use(Project.open(folder, bool(request.get("recover"))))

    def _close_project(self, _: dict[str, Any]) -> None:
        self.close()

    def _tell(self, request: dict[str, Any], state: dict[str, Any]) -> None:
        """How far a long job is"""
        self._send({"id": request["id"], "progress": state})

    def _import_files(self, request: dict[str, Any]) -> dict[str, Any]:
        from .importing import import_files
        workspace = self._opened()
        if workspace.unsaved:
            workspace.save()
        added = import_files(workspace.project, request["files"], lambda state: self._tell(request, state), self._cancelled)
        workspace.take_from_project()
        return {"added": added, "project": workspace.describe()}

    def _read_rejected(self, request: dict[str, Any]) -> dict[str, list[Any]]:
        from .project import stored_table
        from .table_store import json_columns, read_rejected
        workspace = self._opened()
        table = workspace.sheet(request["table"]).record
        return json_columns(read_rejected(workspace.project.table_folder(table), stored_table(table), request["start"], min(request["count"], MAX_ROWS_AT_ONCE)))

    def _check_sources(self, request: dict[str, Any]) -> dict[str, str]:
        from .sources import check_source
        project = self._opened().project
        return {source.id: check_source(source, project.originals, bool(request.get("use_network"))) for source in project.state.sources}

    def _save_version(self, request: dict[str, Any]) -> int:
        return self._opened().save(request.get("name", ""))

    def _list_versions(self, _: dict[str, Any]) -> list[dict[str, Any]]:
        return [{"number": v.number, "saved": v.saved, "name": v.name, "tables": len(v.state.tables)} for v in self._opened().project.versions()]

    def _restore_version(self, request: dict[str, Any]) -> dict[str, Any]:
        workspace = self._opened()
        if workspace.unsaved:
            workspace.save()
        workspace.project.restore(request["number"])
        workspace.take_from_project()
        return workspace.describe()

    def _size_of_copy(self, request: dict[str, Any]) -> dict[str, int]:
        """How large a locked copy can become, before the files are made smaller"""
        from .locked_copy import files_of, size_of
        return {way: size_of(files_of(self._opened(), way == "share", request["folder"])) for way in ("all", "share")}

    def _pack_project(self, request: dict[str, Any]) -> dict[str, str]:
        from .locked_copy import pack_project
        return {"path": str(pack_project(self._opened(), request["share"], request["folder"], lambda done: self._tell(request, {"step": "pack", "done": done}), self._cancelled))}

    def _unpack_project(self, request: dict[str, Any]) -> dict[str, str]:
        from .locked_copy import unpack_project
        return {"folder": str(unpack_project(Path(request["path"]), Path(request["parent"]), request["name"], self._cancelled))}


def _system_message(error: OSError) -> str:
    if error.errno == errno.ENOSPC:
        return "The disk is full. Free some space and try again. Nothing was changed."
    if isinstance(error, PermissionError):
        return "InkScope may not read or write here. Another program may be using the file, or the folder is protected."
    if isinstance(error, FileNotFoundError):
        return "The file or folder is not there any more."
    return "The file could not be read or written."


def _own_input() -> BinaryIO:
    """The requests of the app, where only this file can read them.

    Some libraries look at the standard input when they load. On Windows they would wait there forever, because one thread always reads it.
    """
    own = os.fdopen(os.dup(sys.stdin.fileno()), "rb")
    nothing = os.open(os.devnull, os.O_RDONLY)
    os.dup2(nothing, sys.stdin.fileno())
    os.close(nothing)
    return own


def run() -> None:
    """Works until the app closes the input or stops."""
    output = os.fdopen(os.dup(sys.stdout.fileno()), "w", encoding="utf-8", newline="\n")
    os.dup2(sys.stderr.fileno(), sys.stdout.fileno())  # Only answers go to the app, also if a library prints something.

    requests = _own_input()

    one_at_a_time = threading.Lock()

    def send(message: dict[str, Any]) -> None:
        line = json.dumps(message, allow_nan=False) + "\n"
        with one_at_a_time:
            try:
                output.write(line)
                output.flush()
            except OSError:  # The app is gone, so nobody needs this answer. The last changes are still saved.
                pass

    worker, jobs, jobs_beside = Worker(send), queue.Queue(), queue.Queue()

    codes = []

    def read_requests() -> None:
        code = 1  # A line that is not a request
        try:
            for line in requests:
                request = json.loads(line)
                if b"\\ud" in line:  # Half a letter cannot be saved, so a question mark takes its place.
                    request = json.loads(json.dumps(request, ensure_ascii=False).encode("utf-8", "replace"))
                if request.get("op") == "cancel":
                    worker.cancel(request["job"])
                else:
                    (jobs_beside if request.get("op") in BESIDE else jobs).put(request)
            code = 0  # The app closed the pipe or died.
        finally:
            codes.append(code)
            worker.leave()
            jobs.put(None)
            time.sleep(LONGEST_GOODBYE)
            os._exit(1)

    def work_beside() -> None:
        while True:
            worker.handle(jobs_beside.get())

    threading.Thread(target=read_requests, daemon=True).start()
    threading.Thread(target=work_beside, daemon=True).start()
    while True:
        wait = worker.seconds_to_save()
        try:
            request = jobs.get(timeout=wait) if wait != 0 else jobs.get_nowait()
        except queue.Empty:
            worker.save_changes()
            continue
        if request is None or codes:
            break
        worker.handle(request)
        if worker.seconds_to_save() == 0:  # Also while requests come without a pause
            worker.save_changes()
    try:
        worker.close()
    finally:
        os._exit(codes[0])
