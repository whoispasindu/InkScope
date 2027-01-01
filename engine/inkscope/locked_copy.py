"""Puts a whole project into one ZIP file, and makes a project from such a file again.

The app locks the file with a password and opens it, see `app/electron/lockedCopies.js`. This file never sees the password.
"""
import json
import shutil
import zipfile
from collections.abc import Callable, Iterator
from dataclasses import replace
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .folder_files import files_below
from .ids import new_id
from .library_records import Library
from .paper_files import GENERATED, file_mark
from .paper_records import Paper, paper_to_json
from .paper_source import paper_folder
from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .project import FIGURES, MANIFEST, Project, manifest_to_json, remove, version_name, version_to_json
from .records import ProjectState, safe_name
from .safe_files import read_json
from .safe_files import replace as rename
from .source_rows import Cancelled
from .zip_files import Limits, pack, unpack

if TYPE_CHECKING:
    from .workspace import Workspace

CARD, INSIDE = "inkscope-copy.json", "project"
FORMAT = 1
DEEPEST = 20
LIMITS = Limits(1_000_000, 1 << 50, DEEPEST + 10)  # A project can be large. Free space is checked before anything is written.
SPARE_BYTES = 50 * 1024 * 1024
WHOLE_FOLDERS = ("data/tables", "data/edits", "data/library", "data/originals", "graphs", "analysis", "history", FIGURES)
OLD_COPY = "paper/kept/earlier copy"
DRAFTS = (".new", ".part")
Files = Iterator[tuple[str, Path | bytes]]


def files_of(workspace: "Workspace", share: bool, chosen: str | None) -> dict[str, Path | bytes]:
    """Everything that goes into the copy, by its name in the project folder. `chosen` is the folder of a paper outside the project.

    With `share`, only what the project uses now goes in: no older versions, no private notes, nothing from the Trash.
    """
    if workspace.unsaved:
        workspace.save()
    if workspace.paper.problem:
        raise Problem(workspace.paper.problem)
    return dict(_shared(workspace, chosen) if share else _everything(workspace, chosen))


def _everything(workspace: "Workspace", chosen: str | None) -> Files:
    project, paper = workspace.project, workspace.paper.paper
    yield MANIFEST, project.folder / MANIFEST
    for part in WHOLE_FOLDERS:
        yield from _folder(project.folder / part, part)
    outside = paper.source == "folder"
    for name, path in _folder(project.folder / "paper", "paper"):
        if name.startswith(("paper/incoming/", "paper/before/")) or name == "paper/paper.json":
            continue
        yield name.replace("paper/source", OLD_COPY, 1) if outside and name.startswith("paper/source/") else name, path
    if outside:
        yield from _folder(paper_folder(workspace.paper, chosen), "paper/source")
    if (project.folder / "paper" / "paper.json").is_file():
        yield "paper/paper.json", _json(paper_to_json(_inside(paper)))


def _shared(workspace: "Workspace", chosen: str | None) -> Files:
    project, state = workspace.project, workspace.project.state
    library = replace(workspace.library, items=tuple(replace(item, note="") for item in workspace.library.items if not item.trashed), imports=(), deleted=())
    library_id = new_id() if library.items or library.collections else ""
    sources = tuple(replace(source, path="") for source in state.sources)  # The path of a linked file shows folders of this computer.
    version = replace(project.version, number=1, name="", state=replace(state, library=library_id, sources=sources))
    yield MANIFEST, _json(manifest_to_json(version))
    yield f"history/{version_name(1)}", _json(version_to_json(version))
    if library_id:
        yield f"data/library/{library_id}.json", _json(library.to_json())
    yield from _data(project, state)
    yield from _folder(project.folder / FIGURES, FIGURES)
    if workspace.paper.paper.source:
        yield from _shared_paper(workspace, chosen)


def _data(project: Project, state: ProjectState) -> Files:
    for table in state.tables:
        yield from _folder(project.table_folder(table), f"data/tables/{table.id}")
        if table.edits:
            yield f"data/edits/{table.edits}.parquet", project.edits_file(table.edits)
    for source in state.sources:
        if source.keep == "copy":
            yield from _folder(project.originals / source.id, f"data/originals/{source.id}")


def _shared_paper(workspace: "Workspace", chosen: str | None) -> Files:
    """The paper with only the version that is in it now, as version 1"""
    store = workspace.paper
    old = store.paper
    now = old.now and replace(old.now, number=1, note="", back_to=0)
    paper = replace(_inside(old), versions=(now,) if now else (), removed=(), written=())
    written = store.contents(paper)
    paper = paper.with_written([file_mark(name, data) for name, data in written.items()])
    yield "paper/paper.json", _json(paper_to_json(paper))
    base = (Path("paper/source") / old.main).parent.as_posix()
    own = {f"{base}/{GENERATED}/{name}": data for name, data in written.items()}
    for name, path in _folder(paper_folder(store, chosen), "paper/source"):
        if name not in own:
            yield name, path
    yield from own.items()
    for figure in now.figures if now else ():
        for end in (".pdf", ".png"):
            yield f"paper/figures/{figure.file}{end}", store.figure(figure.file, end)
    for state in sorted(set(now.tables.values())) if now else ():
        for end in (".json", ".parquet"):
            if (path := workspace.project.folder / "paper" / "tables" / f"{state}{end}").is_file():
                yield f"paper/tables/{state}{end}", path


def _inside(paper: Paper) -> Paper:
    """A folder outside the project goes into it, because the other computer does not have this folder."""
    return replace(paper, source="copy", zip_name="") if paper.source == "folder" else paper


def _folder(folder: Path, name: str) -> Files:
    if not folder.is_dir():
        return
    for inside in files_below(folder, DEEPEST, strict=True):
        if inside.endswith(DRAFTS):
            continue
        if any(safe_name(part) != part for part in inside.split("/")):
            raise Problem(f"The file “{inside[:200]}” has a name that does not work on every computer. Rename it first, then make the copy.")
        yield f"{name}/{inside}", folder / inside


def _json(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")


def size_of(files: dict[str, Path | bytes]) -> int:
    return sum(len(one) if isinstance(one, bytes) else one.stat().st_size for one in files.values())


def pack_project(workspace: "Workspace", share: bool, chosen: str | None, tell: Callable[[float], None], cancelled: Cancelled) -> Path:
    """Returns a new ZIP file in a folder for unfinished work inside the project. The app removes that folder."""
    files = files_of(workspace, share, chosen)
    size = size_of(files)
    staging = workspace.project.new_staging()
    try:
        _refuse_if_full(staging, size)
        target = staging / "copy.zip"
        card = _json({"app": "InkScope", "format": FORMAT, "name": workspace.project.name})
        pack(target, _counted({CARD: card} | {f"{INSIDE}/{name}": source for name, source in files.items()}, size, tell), cancelled)
        return target
    except BaseException:
        remove(staging)
        raise


def _counted(files: dict[str, Path | bytes], size: int, tell: Callable[[float], None]) -> Files:
    done = 0
    for name, source in files.items():
        tell(done / max(1, size))
        yield name, source
        done += size_of({name: source})


def unpack_project(path: Path, parent: Path, name: str, cancelled: Cancelled) -> Path:
    """Makes the folder `name` in `parent` from a file of `pack_project`. The folder appears only when the project in it can be opened."""
    target = parent / name
    if safe_name(name) != name:
        raise Problem("This name does not work for a folder. Rename the locked copy first.")
    parent.mkdir(parents=True, exist_ok=True)
    staging = parent / f".inkscope-{new_id()}"
    staging.mkdir()
    try:
        _check_space(path, staging)
        try:
            unpack(path, staging, cancelled, LIMITS)
        except Problem as problem:
            raise Problem("The password is right, but InkScope did not make what is in this file, or a part of it is not safe to open. Nothing was opened.") from problem
        _check_card(staging)
        Project.open(staging / INSIDE).close()
        if cancelled():
            raise StoppedByUser
        if target.exists():
            raise Problem(f"A folder with the name “{name}” already exists here.")
        rename(staging / INSIDE, target)
        return target
    finally:
        remove(staging)


def _check_card(staging: Path) -> None:
    try:
        card = read_json(staging / CARD)
    except (OSError, Problem):
        card = None
    if not isinstance(card, dict) or card.get("app") != "InkScope" or type(card.get("format")) is not int:
        raise Problem("The password is right, but there is no InkScope project in this file.")
    if card["format"] > FORMAT:
        raise Problem("This locked copy was made with a newer InkScope. Update the app to open it.")


def _check_space(path: Path, folder: Path) -> None:
    try:
        with zipfile.ZipFile(path) as book:
            size = sum(info.file_size for info in book.infolist())
    except (zipfile.BadZipFile, ValueError, NotImplementedError):
        return  # `unpack` says what is wrong.
    _refuse_if_full(folder, size)


def _refuse_if_full(folder: Path, size: int) -> None:
    free = shutil.disk_usage(folder).free
    if free < size + SPARE_BYTES:
        raise Problem(f"There is not enough free space on this disk. InkScope needs {_megabytes(size + SPARE_BYTES)}, and {_megabytes(free)} are free.")


def _megabytes(size: int) -> str:
    return f"{max(1, round(size / 1_000_000)):,} MB"
