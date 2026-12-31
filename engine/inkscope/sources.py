"""The original files of a project: exact copies inside it, or links to files that stay where they are."""
import hashlib
import shutil
from collections.abc import Callable
from pathlib import Path

from .ids import new_id
from .problems import Cancelled, Problem
from .records import SourceRecord, safe_name
from .safe_files import sync_file

COPY_BYTES = 8 * 1024 * 1024
SPARE_BYTES = 200 * 1024 * 1024

Stopped = Callable[[], bool]
Report = Callable[[float], None]


def keep_original(path: Path, keep: str, staging: Path, stopped: Stopped, report: Report) -> tuple[SourceRecord, Path]:
    """Returns the record and the file to read. For a copy, that is the copy, so the table always matches it."""
    if keep not in ("copy", "link"):
        raise Problem("Choose if the file is copied into the project or linked.")
    if not path.is_file():
        raise Problem(f"“{path.name}” is not there any more.")
    before = path.stat()
    record_id, name, target = new_id(), path.name, None
    if keep == "copy":
        if shutil.disk_usage(staging).free < 2 * before.st_size + SPARE_BYTES:
            raise Problem(f"There is not enough free space to copy “{path.name}”. Link to it, or free some space.")
        name = safe_name(path.name)
        (staging / record_id).mkdir()
        target = staging / record_id / name
    digest = _read_all(path, target, stopped, lambda done: report(done / max(1, before.st_size)))
    after = path.stat()
    if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        raise Problem(f"“{path.name}” changed while it was read. Close the program that writes it and try again.")
    place = "" if target else str(path.resolve())
    return SourceRecord(record_id, name, keep, after.st_size, digest, max(0, after.st_mtime_ns), place), target or path


def check_source(source: SourceRecord, originals: Path, use_network: bool = False) -> str:
    """“same”, “changed”, “missing”, or “not checked” for a file on a network.

    A project from a stranger could link to a server only to see who opens it. So the user is asked first.
    """
    if source.keep == "link" and not use_network and source.path.replace("\\", "/").startswith("//"):
        return "not checked"
    path = Path(source.path) if source.keep == "link" else originals / source.id / source.name
    try:
        if source.keep == "link" and not path.is_absolute() or source.keep == "copy" and path.is_symlink() or not path.is_file():
            return "missing"
        now = path.stat()
        if now.st_size != source.size:
            return "changed"
        if source.keep == "link" and now.st_mtime_ns == source.modified:
            return "same"
        return "same" if _read_all(path, None, lambda: False, lambda _: None) == source.sha256 else "changed"
    except (OSError, ValueError):
        return "missing"


def _read_all(path: Path, target: Path | None, stopped: Stopped, report: Report) -> str:
    """The SHA-256 of a file, which is also copied if there is a target. Reports the bytes read."""
    digest, read_bytes = hashlib.sha256(), 0
    with open(path, "rb") as source:
        copy = open(target, "xb") if target else None
        try:
            while data := source.read(COPY_BYTES):
                if stopped():
                    raise Cancelled
                digest.update(data)
                if copy:
                    copy.write(data)
                read_bytes += len(data)
                report(read_bytes)
        finally:
            if copy:
                copy.close()
    if target:
        sync_file(target)
    return digest.hexdigest()
