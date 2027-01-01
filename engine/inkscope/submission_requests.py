"""The requests of the view “Submission”: make the ZIP for a journal, check it, and keep the one that made its PDF.

The app compiles the ZIP, see `app/electron/submissions.js`. Nothing here sends anything.
"""
import datetime
import hashlib
import json
import re
import shutil
import zipfile
from collections.abc import Callable
from dataclasses import asdict, dataclass, replace
from pathlib import Path, PurePosixPath
from typing import TYPE_CHECKING, Any

from .ids import new_id
from .problems import Problem
from .sheet_requests import Request
from .source_rows import Cancelled

if TYPE_CHECKING:
    from .paper_requests import PaperRequests
    from .paper_text import PaperText
    from .submission_files import NamedFile
    from .submission_store import SubmissionStore
    from .submission_zip import SubmissionZip
    from .workspace import Workspace

MOST_OUTSIDE = 300  # Files in the list “Left out”
MOST_LIST_BYTES = 20 * 1024 * 1024
LONGEST_TITLE = 80
CHANGED = "The ZIP of this check is not there any more. Check the paper again."
PICTURE_STARTS = {b"\x89PNG\r\n\x1a\n": ".png", b"\xff\xd8\xff": ".jpg", b"%PDF-": ".pdf", b"%!PS": ".eps"}
BIBLATEX = re.compile(r"\{[^{}]*\bbiblatex\b[^{}]*\}")


@dataclass
class Waiting:
    """A ZIP that was made and has no PDF yet"""

    workspace: "Workspace"
    at: str
    main: str
    name: str
    files: dict[str, str]
    clean: bool
    fingerprint: str
    references: str
    version: int
    version_at: str


class SubmissionRequests:
    def __init__(self, opened: Callable[[], "Workspace"], papers: "PaperRequests", cancelled: Cancelled, tell: Callable[[Request, dict[str, Any]], None]) -> None:
        self._opened, self._papers, self._cancelled, self._tell = opened, papers, cancelled, tell
        self._waiting: Waiting | None = None
        self._stores: tuple[Workspace, SubmissionStore] | None = None
        self._fingerprints = None
        self.operations: dict[str, Callable[[Request], Any]] = {
            "submission": self._submission,
            "decide_submission": self._decide,
            "check_submission": self._check,
            "unpack_submission": self._unpack,
            "add_list_to_submission": self._add_list,
            "keep_submission": self._keep,
            "note_submission": self._note,
            "save_submission": self._save,
            "submission_change": self._change,
            "copy_picture_in": self._copy_picture_in,
            "correct_file_name": self._correct_file_name,
        }

    # What is there now

    def _store(self) -> "SubmissionStore":
        from .submission_store import SubmissionStore
        workspace = self._opened()
        if self._stores is None or self._stores[0] is not workspace:
            self._stores = (workspace, SubmissionStore(workspace.project.folder / "paper"))
        return self._stores[1]

    def _root(self, request: Request) -> Path:
        from .paper_source import paper_folder
        store = self._opened().paper
        if not store.paper.source:
            raise Problem("Link your paper first.")
        return paper_folder(store, request.get("folder"))

    def _made(self, request: Request) -> tuple["SubmissionZip", "PaperText"]:
        from .submission_zip import Fingerprints, SubmissionZip
        root = self._root(request)
        text = self._papers.text(self._opened().paper, request)
        self._fingerprints = self._fingerprints or Fingerprints()
        return SubmissionZip(root, text, self._store().now.answers), text

    def _submission(self, request: Request) -> dict[str, Any]:
        made, text = self._made(request)
        store, answers = self._store(), self._store().now.answers
        ready = store.ready()
        return {
            "name": self._zip_name(text),
            "stamp": hashlib.sha256(json.dumps(sorted(self._marks(made).items())).encode()).hexdigest(),  # Another one after each change of a file
            "answers": asdict(answers),
            "inside": [{"name": file.name, "size": file.size} for file in made.files],
            "bad_names": made.bad_names,
            "outside": [{"name": name, "put_in": name in answers.put_in} for name in made.outside[:MOST_OUTSIDE]],
            "more_outside": max(0, len(made.outside) - MOST_OUTSIDE),
            "ready": ready and {name: value for name, value in asdict(ready).items() if name != "files"} | {"files": len(ready.files), "list": self._list_in_zip(store), "changed": self._what_changed(ready.files, made, text)},
            "checks": [asdict(check) for check in store.now.checks],
        }

    def _list_in_zip(self, store: "SubmissionStore") -> dict[str, Any] | None:
        """The finished list of references, which only the ZIP has"""
        name = self._list_name()
        try:
            with zipfile.ZipFile(store.ready_zip) as book:
                return {"name": name, "size": book.getinfo(name).file_size}
        except (KeyError, OSError, zipfile.BadZipFile):
            return None

    def _list_name(self) -> str:
        return PurePosixPath(self._opened().paper.paper.main).with_suffix(".bbl").as_posix()

    def _marks(self, made: "SubmissionZip") -> dict[str, str]:
        return {file.name: self._fingerprints.of(file) for file in made.files}

    def _what_changed(self, old: dict[str, str], made: "SubmissionZip", text: "PaperText") -> dict[str, Any] | None:
        """The first file that is different now, or the linked numbers. None if the paper is the same."""
        own_list, now = self._list_name(), self._marks(made)
        for name in dict.fromkeys([*now, *old]):
            if name != own_list and now.get(name) != old.get(name):
                path = next((file.source for file in made.files if file.name == name), None)
                at = datetime.datetime.fromtimestamp(path.stat().st_mtime, datetime.UTC).isoformat(timespec="seconds") if path and name in old else ""
                return {"file": name, "at": at, "is_text": name in old and name in now and name.lower().endswith((".tex", ".bib"))}
        causes = self._papers.review(self._opened()).describe(text, None)["causes"]
        return {"file": "", "at": "", "is_text": False} if causes else None

    def _decide(self, request: Request) -> dict[str, Any]:
        from .submission_store import read_answers
        store = self._store()
        store.save(replace(store.now, answers=read_answers(request["answers"])))
        return self._submission(request)

    def _change(self, request: Request) -> dict[str, str]:
        """One text as it was in the ready ZIP, and as it would be in a new one"""
        from .paper_text import decoded
        made, _ = self._made(request)
        file = next((file for file in made.files if file.name == request["file"] and file.name.lower().endswith((".tex", ".bib"))), None)
        try:
            with zipfile.ZipFile(self._store().ready_zip) as book:
                old = book.read(request["file"]) if file else b""
        except (KeyError, OSError, zipfile.BadZipFile) as error:
            raise Problem(CHANGED) from error
        if file is None:
            raise Problem("This file is not in the paper any more.")
        new = file.changed if file.changed is not None else file.source.read_bytes()
        return {way: decoded(data)[0].replace("\r\n", "\n").replace("\r", "\n") for way, data in (("old", old), ("new", new))}

    # The check

    def _check(self, request: Request) -> dict[str, Any]:
        """Makes the ZIP, unpacks it, and looks for problems there. With `by_author`, the result goes into the list of checks."""
        from .project import remove
        from .submission_checks import SubmissionChecks
        from .submission_store import CheckRecord, file_fingerprint
        from .zip_files import pack, unpack
        workspace, store = self._opened(), self._store()
        made, text = self._made(request)
        marks = self._marks(made)
        target = store.new_waiting_zip()
        pack(target, made.contents(), self._cancelled)
        staging = workspace.project.new_staging()
        try:
            unpack(target, staging, self._cancelled)
            checks = SubmissionChecks(staging, self._root(request), text.main, workspace, self._papers.review(workspace), made.bad_names, store.now.answers.kept)
            findings = checks.run(lambda step: self._tell(request, {"step": step}))
        finally:
            remove(staging)
        problems, questions = (sum(one["ask"] is ask for one in findings) for ask in (False, True))
        version = workspace.paper.paper.now
        self._waiting = Waiting(
            workspace, _now(), text.main, self._zip_name(text), marks, not findings, file_fingerprint(target), _kind_of_references(text, checks.references), version.number if version else 0, version.saved if version else "",
        )
        if findings and request["by_author"]:
            store.save(store.with_check(CheckRecord(self._waiting.at, "found", problems, questions)))
        return {"findings": findings, "about": self._submission(request)}

    def _zip_name(self, text: "PaperText") -> str:
        from .records import safe_name
        title = " ".join((text.title or self._opened().project.name).split())[:LONGEST_TITLE]
        return f"{safe_name(title)}.zip"

    def _clean_zip(self) -> Waiting:
        """The ZIP that was just checked and has no open problem. Refuses if another program changed it."""
        from .submission_store import file_fingerprint
        waiting, path = self._waiting, self._store().waiting_zip
        if waiting is None or waiting.workspace is not self._opened() or not waiting.clean or not path.is_file() or file_fingerprint(path) != waiting.fingerprint:
            raise Problem(CHANGED)
        return waiting

    def _unpack(self, request: Request) -> dict[str, Any]:
        """Writes the files of the ZIP into an empty folder of the app, where it is compiled."""
        from .zip_files import unpack
        waiting = self._clean_zip()
        unpack(self._store().waiting_zip, Path(request["path"]), self._cancelled)
        return {"main": waiting.main, "has_list": waiting.references in ("bibtex", "biblatex") and self._list_name() not in waiting.files}

    def _add_list(self, request: Request) -> dict[str, Any]:
        """Puts the finished list of references into the ZIP. Some journals do not run BibTeX."""
        from .project import remove
        from .safe_files import read_at_most
        from .submission_store import file_fingerprint
        from .zip_files import pack, unpack
        waiting, store, name = self._clean_zip(), self._store(), self._list_name()
        data = read_at_most(Path(request["path"]), MOST_LIST_BYTES)
        if not data:
            return {"added": False}
        staging = self._opened().project.new_staging()
        try:
            unpack(store.waiting_zip, staging, self._cancelled)
            (staging / name).write_bytes(data)
            waiting.files[name] = file_fingerprint(staging / name)
            pack(store.new_waiting_zip(), ((one, staging / one) for one in waiting.files), self._cancelled)
            waiting.fingerprint = file_fingerprint(store.waiting_zip)
        finally:
            remove(staging)
        return {"added": True}

    def _keep(self, request: Request) -> dict[str, Any]:
        """The ZIP made its PDF, so it is ready."""
        from .submission_store import ReadyZip
        waiting, store = self._clean_zip(), self._store()
        size = store.waiting_zip.stat().st_size
        store.keep(ReadyZip(waiting.at, waiting.name, size, waiting.files, waiting.fingerprint, request["pages"], waiting.references, waiting.version, waiting.version_at), Path(request["path"]))
        self._waiting = None
        return self._submission(request)

    def _note(self, request: Request) -> dict[str, Any]:
        """The ZIP made no PDF. `raw` means that only something on this computer is missing."""
        from .submission_store import CheckRecord
        waiting, store = self._clean_zip(), self._store()
        store.save(store.with_check(CheckRecord(waiting.at, "raw", fingerprint=waiting.fingerprint) if request["raw"] else CheckRecord(waiting.at, "found", 1)))
        return self._submission(request)

    def _save(self, request: Request) -> dict[str, Any]:
        """Writes exactly the ZIP that was checked."""
        from .safe_files import replace as rename
        from .safe_files import sync_file
        from .submission_store import file_fingerprint
        store, target = self._store(), Path(request["path"])
        if request["ready"]:
            ready = store.ready()
            source, fingerprint = store.ready_zip, ready.fingerprint if ready else ""
        else:
            source, fingerprint = store.waiting_zip, self._clean_zip().fingerprint
        draft = target.parent / f".inkscope-{new_id()}.part"
        try:
            if not fingerprint:
                raise Problem(CHANGED)
            shutil.copyfile(source, draft)
            if file_fingerprint(draft) != fingerprint:
                raise Problem(CHANGED)
            sync_file(draft)
            rename(draft, target)
        finally:
            draft.unlink(missing_ok=True)
        number = next((number for number, check in enumerate(store.now.checks) if check.fingerprint == fingerprint), None)
        if number is not None:
            store.save(replace(store.now, checks=tuple(replace(check, saved=target.name) if place == number else check for place, check in enumerate(store.now.checks))))
        return self._submission(request)

    # Repairs that change the text of the author at one place

    def _named(self, request: Request) -> "NamedFile":
        made, _ = self._made(request)
        found = next((one for one in made.named if (one.file, one.line, one.name) == (request["file"], request["line"], request["name"])), None)
        if found is None:
            raise Problem("The text of your paper changed in this moment. Check it again.")
        return found

    def _write_name(self, request: Request, place: "NamedFile", name: str) -> dict[str, Any]:
        """This is one step for undo."""
        from .paper_change import PaperChange
        from .paper_source import open_source
        workspace = self._opened()
        change = PaperChange(open_source(workspace.paper, request.get("folder")))
        text = change.text(place.file)
        if text[place.start:place.end] != place.name:
            raise Problem("The text of your paper changed in this moment. Check it again.")
        change.put(place.file, text[:place.start] + name + text[place.end:])
        workspace.change_library(workspace.library, change.write())
        return self._papers.done() | {"name": name}

    def _correct_file_name(self, request: Request) -> dict[str, Any]:
        """Writes the small and large letters of the file."""
        place = self._named(request)
        if not place.found or place.found == place.wanted:
            raise Problem("This name is right now. Check the paper again.")
        return self._write_name(request, place, place.found_as_written)

    def _copy_picture_in(self, request: Request) -> dict[str, Any]:
        """Copies a picture into the folder of the paper, and writes its new name. `path` is a picture that the author chose, or empty for the one in the text."""
        from .submission_files import file_outside
        place = self._named(request)
        root = self._root(request)
        source = Path(request["path"]) if request["path"] else file_outside(root, place)
        if place.kind != "picture" or source is None:
            raise Problem("This picture is not there any more. Choose another one.")
        base = PurePosixPath(self._opened().paper.paper.main).parent
        return self._write_name(request, place, _copied(source, root / base))


def _copied(source: Path, base: Path) -> str:
    """The name of the copy from the folder of the main file. The same picture is not copied twice."""
    from .safe_files import place_new, sync_file
    from .submission_store import file_fingerprint
    with open(source, "rb") as file:
        start = file.read(8)
    end = next((end for sign, end in PICTURE_STARTS.items() if start.startswith(sign)), None)
    if end is None:
        raise Problem("LaTeX cannot use this kind of file as a picture. It needs a PDF, PNG, JPEG or EPS file.")
    folder = next((one for one in base.iterdir() if one.name.lower() == "figures" and one.is_dir() and not one.is_symlink() and not one.is_junction()), base / "figures")
    folder.mkdir(exist_ok=True)
    stem = re.sub(r"[^A-Za-z0-9_-]+", "-", source.stem).strip("-") or "picture"
    draft = folder / f".inkscope-{new_id()}.part"
    try:
        shutil.copyfile(source, draft)
        sync_file(draft)
        mark = file_fingerprint(draft)
        for number in range(1, 1000):
            target = folder / f"{stem}{'' if number == 1 else f'-{number}'}{end}"
            if target.is_file() and file_fingerprint(target) == mark:
                return f"{folder.name}/{target.name}"
            try:
                place_new(draft, target)
                return f"{folder.name}/{target.name}"
            except FileExistsError:
                continue
        raise Problem("There are too many pictures with this name in your paper.")
    finally:
        draft.unlink(missing_ok=True)


def _kind_of_references(text: "PaperText", references: Any) -> str:
    if references.names:
        return "biblatex" if any(BIBLATEX.search(one.seen) for one in text.files.values()) else "bibtex"
    return "text" if references.written_by_hand else ""


def _now() -> str:
    return datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")
