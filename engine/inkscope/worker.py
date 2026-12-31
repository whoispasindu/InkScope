"""Talks to the app: one JSON request on each input line, one JSON answer on each output line.

A long job also sends lines with `progress`. The request `cancel` stops the running job.
Paths come from the app's own file windows, never directly from a screen.
"""
import errno
import json
import os
import queue
import sys
import threading
from collections.abc import Callable
from pathlib import Path
from typing import Any

from .problems import Cancelled, Problem

MAX_ROWS_AT_ONCE = 10_000
OWN_MISTAKE = "Something went wrong in InkScope. Your data is safe. Please try again."


class Worker:
    """Runs one request after the other and keeps the open project."""

    def __init__(self, send: Callable[[dict[str, Any]], None]) -> None:
        self._send = send
        self._stop = threading.Event()
        self._running: int | None = None
        self._cancelled_early: set[int] = set()
        self._guard = threading.Lock()
        self._project = None
        self._operations = {
            "ping": lambda _: "pong",
            "list_sheets": self._list_sheets,
            "preview_import": self._preview_import,
            "create_project": self._create_project,
            "open_project": self._open_project,
            "close_project": self._close_project,
            "import_files": self._import_files,
            "read_rows": self._read_rows,
            "read_rejected": self._read_rejected,
            "check_sources": self._check_sources,
            "save_version": self._save_version,
            "list_versions": self._list_versions,
            "restore_version": self._restore_version,
        }

    def cancel(self, request_id: int) -> None:
        """Called from the reading thread while a job runs, or before it starts."""
        with self._guard:
            if self._running == request_id:
                self._stop.set()
            else:
                self._cancelled_early.add(request_id)

    def handle(self, request: dict[str, Any]) -> None:
        request_id = request.get("id")
        with self._guard:
            self._running = request_id
            self._stop.clear()
            if request_id in self._cancelled_early:
                self._cancelled_early.remove(request_id)
                self._stop.set()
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
            self._running = None
        try:
            self._send(answer)
        except ValueError:  # JSON has no word for infinite numbers.
            self._send({"id": request_id, "error": OWN_MISTAKE})

    def close(self) -> None:
        if self._project:
            self._project.close()
            self._project = None

    def _opened(self):
        if self._project is None:
            raise Problem("Open a project first.")
        return self._project

    def _table(self, request: dict[str, Any]):
        table = next((table for table in self._opened().state.tables if table.id == request["table"]), None)
        if table is None:
            raise Problem("This table is not in the project any more.")
        return table

    def _describe(self) -> dict[str, Any]:
        project = self._opened()
        return {"id": project.id, "name": project.name, "folder": str(project.folder), "version": project.number, **project.state.to_json()}

    def _list_sheets(self, request: dict[str, Any]) -> list[str]:
        from .importing import list_sheets
        return list_sheets(Path(request["path"]))

    def _preview_import(self, request: dict[str, Any]) -> dict[str, Any]:
        from .importing import preview
        return preview(Path(request["path"]), request.get("choices") or {})

    def _create_project(self, request: dict[str, Any]) -> dict[str, Any]:
        from .project import Project
        created = Project.create(Path(request["parent"]), request["name"])
        self.close()
        self._project = created
        return self._describe()

    def _open_project(self, request: dict[str, Any]) -> dict[str, Any]:
        from .project import Project
        folder = Path(request["folder"])
        if self._project and self._project.folder == folder:
            self.close()
        opened = Project.open(folder, bool(request.get("recover")))
        self.close()
        self._project = opened
        return self._describe()

    def _close_project(self, _: dict[str, Any]) -> None:
        self.close()

    def _import_files(self, request: dict[str, Any]) -> dict[str, Any]:
        from .importing import import_files

        def progress(state: dict[str, Any]) -> None:
            self._send({"id": request["id"], "progress": state})

        added = import_files(self._opened(), request["files"], progress, self._stop.is_set)
        return {"added": added, "project": self._describe()}

    def _read_rows(self, request: dict[str, Any]) -> dict[str, list[Any]]:
        from .project import stored_table
        from .table_store import read_rows
        table = self._table(request)
        return _columns(read_rows(self._opened().table_folder(table), stored_table(table), request["start"], min(request["count"], MAX_ROWS_AT_ONCE)))

    def _read_rejected(self, request: dict[str, Any]) -> dict[str, list[Any]]:
        from .project import stored_table
        from .table_store import read_rejected
        table = self._table(request)
        return _columns(read_rejected(self._opened().table_folder(table), stored_table(table), request["start"], min(request["count"], MAX_ROWS_AT_ONCE)))

    def _check_sources(self, request: dict[str, Any]) -> dict[str, str]:
        from .sources import check_source
        project = self._opened()
        return {source.id: check_source(source, project.originals, bool(request.get("use_network"))) for source in project.state.sources}

    def _save_version(self, request: dict[str, Any]) -> int:
        project = self._opened()
        return project.save(project.state, request.get("name", ""))

    def _list_versions(self, _: dict[str, Any]) -> list[dict[str, Any]]:
        return [{"number": v.number, "saved": v.saved, "name": v.name, "tables": len(v.state.tables)} for v in self._opened().versions()]

    def _restore_version(self, request: dict[str, Any]) -> dict[str, Any]:
        self._opened().restore(request["number"])
        return self._describe()


def _columns(frame) -> dict[str, list[Any]]:
    """Dates become text such as 2026-12-31T10:00:00, because JSON has no dates."""
    import polars.selectors as cs
    return frame.with_columns(cs.temporal().dt.to_string("iso:strict")).to_dict(as_series=False)


def _system_message(error: OSError) -> str:
    if error.errno == errno.ENOSPC:
        return "The disk is full. Free some space and try again. Nothing was changed."
    if isinstance(error, PermissionError):
        return "InkScope may not read or write here. Another program may be using the file, or the folder is protected."
    if isinstance(error, FileNotFoundError):
        return "The file or folder is not there any more."
    return "The file could not be read or written."


def run() -> None:
    """Works until the app closes the input or stops."""
    output = os.fdopen(os.dup(sys.stdout.fileno()), "w", encoding="utf-8", newline="\n")
    os.dup2(sys.stderr.fileno(), sys.stdout.fileno())  # Only answers go to the app, also if a library prints something.

    def send(message: dict[str, Any]) -> None:
        output.write(json.dumps(message, allow_nan=False) + "\n")
        output.flush()

    worker, jobs = Worker(send), queue.Queue()

    def read_requests() -> None:
        try:
            for line in sys.stdin.buffer:
                request = json.loads(line)
                if request.get("op") == "cancel":
                    worker.cancel(request["job"])
                else:
                    jobs.put(request)
            os._exit(0)  # The app closed the pipe or died, so stop even if a job is running.
        finally:
            os._exit(1)  # A line that is not a request. Without this the worker would wait for ever.

    threading.Thread(target=read_requests, daemon=True).start()
    while True:
        worker.handle(jobs.get())

