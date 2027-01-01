"""A project folder: open it, save versions of it and go back to an older one.

Data files never change after they are written. A save writes a new version file first and switches `project.json`
last, in one step. A crash leaves the old version or the new one, never a mixture.
"""
import datetime
import errno
import re
import shutil
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

from .edits import TableEdits, read_edits
from .folder_lock import FolderLock
from .ids import ID, new_id
from .library_records import Library
from .problems import Problem
from .records import ProjectState, TableRecord, safe_name, text, whole
from .safe_files import read_json, sync_folder, write_json
from .safe_files import replace as rename
from .table_store import StoredColumn, StoredTable, check_table

FORMAT = 7  # 2 added graphs, 3 added figures, 4 added analyses and excluded values, 5 added curve fits and peaks, 6 added tests, box plots and violin plots, 7 added references
KEPT_VERSIONS = 30  # Automatic versions. Versions with a name are always kept.
KEPT_NEWEST = 10  # After these, only the last version of each day is kept.
MANIFEST, LOCK = "project.json", "project.lock"
FIGURES = "figures"  # Exported files
FOLDERS = ("data", "data/tables", "data/edits", "data/library", "data/originals", "data/incoming", "graphs", "analysis", "history", "paper", FIGURES)
VERSION_FILE = re.compile(r"(\d{6,9})\.json")


@dataclass(frozen=True)
class Version:
    number: int
    saved: str
    name: str  # Empty for an automatic version
    project_id: str
    project_name: str
    state: ProjectState


class Project:
    """An open project. Only one program can have it open."""

    def __init__(self, folder: Path, lock: FolderLock, version: Version) -> None:
        self.folder, self._lock, self._version = folder, lock, version
        self.id, self.name = version.project_id, version.project_name
        self._read: dict[int, Version] = {}  # Versions never change, so each is read only once.

    @property
    def state(self) -> ProjectState:
        return self._version.state

    @property
    def number(self) -> int:
        return self._version.number

    @staticmethod
    def create(parent: Path, name: str) -> "Project":
        """Makes a new folder with an empty project. Never writes into a folder that already exists."""
        name = name.strip()
        if not name or safe_name(name) != name:
            raise Problem("Choose another project name. It cannot be empty or contain < > : \" / \\ | ? *")
        folder = parent / name
        try:
            folder.mkdir()
        except FileExistsError as error:
            raise Problem(f"A folder with the name “{name}” already exists here.") from error
        except OSError as error:
            if error.errno == errno.ENOSPC or not parent.is_dir():
                raise
            # Windows says “not found” if its protection against ransomware blocks an app.
            raise Problem("This computer does not let InkScope write in this folder. Choose another folder, outside Documents and Desktop.") from error
        lock = FolderLock(folder / LOCK)
        try:
            for part in FOLDERS:
                (folder / part).mkdir()
            project = Project(folder, lock, Version(0, "", "", new_id(), name, ProjectState()))
            project.save(ProjectState())
            return project
        except BaseException:
            lock.release()
            remove(folder)  # Made a moment ago by this function, so nothing of the user is in it.
            raise

    @staticmethod
    def open(folder: Path, recover: bool = False) -> "Project":
        """Opens the current version. With `recover`, opens the newest version that is not damaged."""
        if not (folder / MANIFEST).is_file() and not (folder / "history").is_dir():
            raise Problem("This folder is not an InkScope project.")
        _refuse_links(folder)
        lock = FolderLock(folder / LOCK)
        try:
            for part in FOLDERS:
                (folder / part).mkdir(exist_ok=True)
            version = _newest_healthy(folder) if recover else _current(folder)
            project = Project(folder, lock, version)
            if recover:
                project._write_manifest()
            project._remove_leftovers()
            return project
        except BaseException:
            lock.release()
            raise

    def close(self) -> None:
        self._lock.release()

    def table_folder(self, table: TableRecord) -> Path:
        return self.folder / "data" / "tables" / table.id

    def edits_file(self, edits_id: str) -> Path:
        return _edits_file(self.folder, edits_id)

    def table_edits(self, table: TableRecord) -> TableEdits:
        return _table_edits(self.folder, table)

    def library_file(self, library_id: str) -> Path:
        return _library_file(self.folder, library_id)

    def library(self, state: ProjectState) -> Library:
        return _library(self.folder, state)

    @property
    def originals(self) -> Path:
        return self.folder / "data" / "originals"

    def figures_folder(self) -> Path:
        """Where exported figures go if the user chooses no other folder."""
        folder = self.folder / FIGURES
        if _is_link(folder):
            raise Problem("This project is not safe to use: its folder for figures is a link to another place.")
        folder.mkdir(exist_ok=True)
        return folder

    def new_staging(self) -> Path:
        """A place for unfinished work. Everything in it is removed when the project is opened again."""
        staging = self.folder / "data" / "incoming" / new_id()
        staging.mkdir()
        return staging

    @property
    def version(self) -> Version:
        return self._version

    def save(self, state: ProjectState, name: str = "") -> int:
        """Saves a new version and returns its number. Older versions stay as they are."""
        number = max(_numbers(self.folder), default=0) + 1
        saved = _now()
        version = Version(number, saved, name.strip(), self.id, self.name, state)
        write_json(_version_path(self.folder, number), version_to_json(version))
        self._read[number] = version
        before, self._version = self._version, version
        try:
            self._write_manifest()
        except BaseException:
            self._version = before
            raise
        self._forget_old_versions()
        return number

    def versions(self) -> list[Version]:
        """All versions that can be read, newest first."""
        found = []
        for number in sorted(_numbers(self.folder), reverse=True):
            try:
                if number not in self._read:
                    self._read[number] = _read_version(self.folder, number)
                found.append(self._read[number])
            except Problem:
                continue
        return found

    def restore(self, number: int) -> int:
        """Makes an older version the current one, as a new version. So this can be undone too."""
        version = _read_version(self.folder, number)
        _check_tables(self.folder, version.state)
        return self.save(version.state)

    def _write_manifest(self) -> None:
        write_json(self.folder / MANIFEST, manifest_to_json(self._version))

    def _forget_old_versions(self) -> None:
        versions = self.versions()
        automatic = [version for version in versions if not version.name and version.number != self.number]
        kept, days = automatic[: KEPT_NEWEST - 1], set()
        for version in automatic[KEPT_NEWEST - 1 :]:
            if len(kept) < KEPT_VERSIONS - 1 and version.saved[:10] not in days:
                days.add(version.saved[:10])
                kept.append(version)
        numbers = {version.number for version in kept}
        old = [version for version in automatic if version.number not in numbers]
        still_used = {table.edits for version in versions if version not in old for table in version.state.tables}
        for version in old:
            remove(_version_path(self.folder, version.number))
            self._read.pop(version.number, None)
            for edits_id in {table.edits for table in version.state.tables} - still_used - {""}:
                remove(self.edits_file(edits_id))
        libraries = {version.state.library for version in versions if version not in old}
        for library_id in {version.state.library for version in old} - libraries - {""}:
            remove(self.library_file(library_id))

    def _remove_leftovers(self) -> None:
        """Removes unfinished imports, and data that no version uses. If a version cannot be read, its data stays."""
        for path in (self.folder / "data" / "incoming").iterdir():
            remove(path)
        for path in (self.folder / "history").glob("*.json.new"):
            path.unlink(missing_ok=True)
        versions = self.versions()
        if len(versions) != len(_numbers(self.folder)):
            return
        used = {item.id for version in versions for item in (*version.state.tables, *version.state.sources)}
        for parent in (self.folder / "data" / "tables", self.originals):
            for path in parent.iterdir():
                if ID.fullmatch(path.name) and path.name not in used:
                    remove(path)
        used_edits = {f"{table.edits}.parquet" for version in versions for table in version.state.tables}
        used_libraries = {f"{version.state.library}.json" for version in versions}
        for part, used_files in (("edits", used_edits), ("library", used_libraries)):
            for path in (self.folder / "data" / part).iterdir():
                if ID.fullmatch(path.name.partition(".")[0]) and path.name not in used_files:
                    remove(path)


def version_to_json(version: Version) -> dict[str, Any]:
    return {
        "format": FORMAT, "number": version.number, "saved": version.saved, "name": version.name,
        "project_id": version.project_id, "project_name": version.project_name, "state": version.state.to_json(),
    }


def manifest_to_json(current: Version) -> dict[str, Any]:
    return {"app": "InkScope", "format": FORMAT, "id": current.project_id, "name": current.project_name, "current": current.number}


def stored_table(table: TableRecord) -> StoredTable:
    return StoredTable(tuple(StoredColumn(column.id, column.kind) for column in table.columns if column.stored), table.part_rows, table.rejected)


def with_table_name(state: ProjectState, name: str) -> str:
    """The same name with a number, if it is already used."""
    names, number, free = {table.name for table in state.tables}, 2, name
    while free in names:
        free, number = f"{name} {number}", number + 1
    return free


def add_to_state(state: ProjectState, other: ProjectState) -> ProjectState:
    for table in other.tables:
        state = replace(state, tables=(*state.tables, replace(table, name=with_table_name(state, table.name))))
    return replace(state, sources=(*state.sources, *other.sources))


def _now() -> str:
    return datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")


def _is_link(path: Path) -> bool:
    return path.is_symlink() or path.is_junction()


def _refuse_links(folder: Path) -> None:
    """A folder or file that is a link could make InkScope read or remove something outside the project."""
    places = [folder / part for part in FOLDERS] + [folder / MANIFEST, folder / LOCK]
    for part in ("data/tables", "data/edits", "data/library", "data/originals", "history", "paper", "paper/figures", "paper/tables"):
        if (folder / part).is_dir() and not _is_link(folder / part) and not _is_link((folder / part).parent):
            for path in (folder / part).iterdir():
                places.append(path)
                if part.startswith("data/") and path.is_dir() and not _is_link(path):
                    places += path.iterdir()
    if any(_is_link(path) for path in places):
        raise Problem("This project is not safe to open: a part of it is a link to another place.")


def remove(path: Path) -> None:
    """A file that is still in use can stay. The next start tries again."""
    try:
        if path.is_dir() and not _is_link(path):
            shutil.rmtree(path, ignore_errors=True)
        else:
            path.unlink(missing_ok=True)
    except OSError:
        pass


def version_name(number: int) -> str:
    return f"{number:06}.json"


def _version_path(folder: Path, number: int) -> Path:
    return folder / "history" / version_name(number)


def _numbers(folder: Path) -> list[int]:
    return [int(found[1]) for path in (folder / "history").iterdir() if (found := VERSION_FILE.fullmatch(path.name))]


def _read(path: Path) -> dict[str, Any]:
    try:
        data = read_json(path)
    except FileNotFoundError as error:
        raise Problem(f"“{path.name}” is missing from this project.") from error
    if not isinstance(data, dict):
        raise Problem(f"“{path.name}” is damaged and cannot be read.")
    if whole(data, "format") > FORMAT:
        raise Problem("This project was made with a newer InkScope. Update the app to open it.")
    return data


def _read_version(folder: Path, number: int) -> Version:
    data = _read(_version_path(folder, number))
    if whole(data, "number") != number:
        raise Problem(f"Version {number} of this project is damaged.")
    return Version(number, text(data, "saved"), text(data, "name"), text(data, "project_id", ID), text(data, "project_name"), ProjectState.from_json(data.get("state")))


def _check_tables(folder: Path, state: ProjectState) -> None:
    for table in state.tables:
        check_table(folder / "data" / "tables" / table.id, stored_table(table))
        _table_edits(folder, table)
    _library(folder, state)


def _library_file(folder: Path, library_id: str) -> Path:
    return folder / "data" / "library" / f"{library_id}.json"


def _library(folder: Path, state: ProjectState) -> Library:
    if not state.library:
        return Library()
    try:
        return Library.from_json(read_json(_library_file(folder, state.library)))
    except FileNotFoundError as error:
        raise Problem("This project is damaged: its library of references is missing.") from error


def _edits_file(folder: Path, edits_id: str) -> Path:
    return folder / "data" / "edits" / f"{edits_id}.parquet"


def _table_edits(folder: Path, table: TableRecord) -> TableEdits:
    kinds = {column.id: column.kind for column in table.columns if not column.formula}
    return read_edits(_edits_file(folder, table.edits), kinds, table.rows) if table.edits else TableEdits()


def _current(folder: Path) -> Version:
    try:
        version = _read_version(folder, whole(_read(folder / MANIFEST), "current"))
        _check_tables(folder, version.state)
        return version
    except Problem as problem:
        if "newer InkScope" in str(problem):
            raise
        raise Problem(f"{problem} An older version of this project may still open.") from problem


def _newest_healthy(folder: Path) -> Version:
    for number in sorted(_numbers(folder), reverse=True):
        try:
            version = _read_version(folder, number)
            _check_tables(folder, version.state)
            return version
        except Problem:
            continue
    raise Problem("No version of this project can be read.")


def move_into_place(staging: Path, project: Project, state: ProjectState) -> None:
    """Moves finished tables and copies out of the staging folder. They count only after the next save."""
    for source in state.sources:
        if source.keep == "copy":
            rename(staging / source.id, project.originals / source.id)
    for table in state.tables:
        sync_folder(staging / table.id)
        rename(staging / table.id, project.table_folder(table))
