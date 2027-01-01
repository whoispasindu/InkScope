"""Makes ZIP files, and unpacks them: a paper from Overleaf, or a locked copy of a project. Both can come from a stranger."""
import os
import stat
import zipfile
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .records import safe_name
from .source_rows import Cancelled


@dataclass(frozen=True)
class Limits:
    files: int
    bytes: int  # Of all files together, unpacked
    deepest: int


OF_A_PAPER = Limits(5000, 500 * 1024 * 1024, 12)
PIECE = 1024 * 1024
UNSAFE = "This ZIP file is not safe to open: "
SAME_DATE = (1980, 1, 1, 0, 0, 0)  # So the same files always give the same ZIP, and it does not say when you work.


def pack(target: Path, files: Iterable[tuple[str, Path | bytes]], cancelled: Cancelled) -> None:
    """Writes a new ZIP file. Each file is a path or its content."""
    with open(target, "xb") as out:
        with zipfile.ZipFile(out, "w") as book:
            for name, source in files:
                info = zipfile.ZipInfo(name, SAME_DATE)
                info.compress_type, info.create_system, info.external_attr = zipfile.ZIP_DEFLATED, 3, 0o100644 << 16
                with book.open(info, "w", force_zip64=True) as place:
                    for data in _pieces(source):
                        if cancelled():
                            raise StoppedByUser
                        place.write(data)
        out.flush()
        os.fsync(out.fileno())


def _pieces(source: Path | bytes) -> Iterable[bytes]:
    if isinstance(source, bytes):
        yield source
        return
    with open(source, "rb") as file:
        while data := file.read(PIECE):
            yield data


def unpack(path: Path, target: Path, cancelled: Cancelled, limits: Limits = OF_A_PAPER) -> None:
    """Writes the files below `target`, an empty folder. Nothing in the ZIP file can lead to another place."""
    try:
        with zipfile.ZipFile(path) as book:
            files = _checked(book, limits)
            size = 0
            for info, parts in files:
                place = target.joinpath(*parts)
                place.parent.mkdir(parents=True, exist_ok=True)
                with book.open(info) as source, open(place, "xb") as out:
                    while data := source.read(PIECE):
                        if cancelled():
                            raise StoppedByUser
                        size += len(data)  # What a file says about its own size can be wrong.
                        if size > limits.bytes:
                            raise Problem(f"{UNSAFE}it becomes far too large when it is unpacked.")
                        out.write(data)
    except (zipfile.BadZipFile, zipfile.LargeZipFile, EOFError, NotImplementedError, RuntimeError, ValueError) as error:
        raise Problem("This ZIP file is damaged, has a password, or is no ZIP file.") from error
    except FileExistsError as error:
        raise Problem(f"{UNSAFE}two files in it have the same name.") from error


def _checked(book: zipfile.ZipFile, limits: Limits) -> list[tuple[zipfile.ZipInfo, tuple[str, ...]]]:
    infos = [info for info in book.infolist() if not info.is_dir()]
    if len(infos) > limits.files:
        raise Problem(f"This ZIP file has more than {limits.files:,} files. Choose the one that holds only your paper.")
    if sum(info.file_size for info in infos) > limits.bytes:
        raise Problem(f"{UNSAFE}it becomes far too large when it is unpacked.")
    found, names = [], set()
    for info in infos:
        if stat.S_ISLNK(info.external_attr >> 16):
            raise Problem(f"{UNSAFE}it holds a link to another place.")
        parts = PurePosixPath(info.filename).parts
        if not parts or "\\" in info.filename or info.filename.startswith("/") or ":" in parts[0] or ".." in parts or len(parts) > limits.deepest:
            raise Problem(f"{UNSAFE}a file in it wants to go to another folder.")
        if parts[0] == "__MACOSX" or any(part.startswith(".") for part in parts):
            continue
        if any(safe_name(part) != part for part in parts):
            raise Problem(f"“{info.filename[:100]}” in this ZIP file has a name that does not work on every computer. Rename it in Overleaf first.")
        low = "/".join(parts).lower()
        if low in names:
            raise Problem(f"{UNSAFE}two files in it have the same name.")
        names.add(low)
        found.append((info, parts))
    return found
