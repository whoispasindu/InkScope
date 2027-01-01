"""Unpacks the ZIP file of a paper, for example from Overleaf. The file can come from a stranger."""
import stat
import zipfile
from pathlib import Path, PurePosixPath

from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .records import safe_name
from .source_rows import Cancelled

MOST_FILES = 5000
MOST_BYTES = 500 * 1024 * 1024  # Of all files together, unpacked
DEEPEST = 12
PIECE = 1024 * 1024
UNSAFE = "This ZIP file is not safe to open: "


def unpack(path: Path, target: Path, cancelled: Cancelled) -> None:
    """Writes the files below `target`, an empty folder. Nothing in the ZIP file can lead to another place."""
    try:
        with zipfile.ZipFile(path) as book:
            files = _checked(book)
            size = 0
            for info, parts in files:
                place = target.joinpath(*parts)
                place.parent.mkdir(parents=True, exist_ok=True)
                with book.open(info) as source, open(place, "xb") as out:
                    while data := source.read(PIECE):
                        if cancelled():
                            raise StoppedByUser
                        size += len(data)  # What a file says about its own size can be wrong.
                        if size > MOST_BYTES:
                            raise Problem(f"{UNSAFE}it becomes far too large when it is unpacked.")
                        out.write(data)
    except (zipfile.BadZipFile, zipfile.LargeZipFile, EOFError, NotImplementedError, RuntimeError, ValueError) as error:
        raise Problem("This ZIP file is damaged, has a password, or is no ZIP file.") from error
    except FileExistsError as error:
        raise Problem(f"{UNSAFE}two files in it have the same name.") from error


def _checked(book: zipfile.ZipFile) -> list[tuple[zipfile.ZipInfo, tuple[str, ...]]]:
    infos = [info for info in book.infolist() if not info.is_dir()]
    if len(infos) > MOST_FILES:
        raise Problem(f"This ZIP file has more than {MOST_FILES:,} files. Choose the one that holds only your paper.")
    if sum(info.file_size for info in infos) > MOST_BYTES:
        raise Problem(f"{UNSAFE}it becomes far too large when it is unpacked.")
    found, names = [], set()
    for info in infos:
        if stat.S_ISLNK(info.external_attr >> 16):
            raise Problem(f"{UNSAFE}it holds a link to another place.")
        parts = PurePosixPath(info.filename).parts
        if not parts or "\\" in info.filename or info.filename.startswith("/") or ":" in parts[0] or ".." in parts or len(parts) > DEEPEST:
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
