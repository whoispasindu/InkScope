"""Writing files so that a crash or power cut never leaves half a file in use."""
import json
import math
import os
import shutil
import time
from pathlib import Path

from .problems import Problem

MAX_JSON_BYTES = 64 * 1024 * 1024


def sync_file(path: Path) -> None:
    """Waits until the file is really on the disk."""
    with open(path, "r+b") as file:
        os.fsync(file.fileno())


def sync_folder(path: Path) -> None:
    """Waits until new names in the folder are on the disk. Windows does this by itself."""
    if os.name == "nt":
        return
    handle = os.open(path, os.O_RDONLY)
    try:
        os.fsync(handle)
    finally:
        os.close(handle)


def replace(source: Path, target: Path) -> None:
    """Gives `source` the name `target` in one step. Virus scanners can hold a file for a moment, so try again."""
    for wait in (0.05, 0.1, 0.2, 0.4, 0.8, None):
        try:
            os.replace(source, target)
            break
        except PermissionError:
            if wait is None:
                raise
            time.sleep(wait)
    sync_folder(target.parent)


def place_new(source: Path, target: Path) -> None:
    """Gives `source` the name `target`, but never replaces a file. Raises FileExistsError if there is one."""
    if os.name == "nt":
        os.rename(source, target)  # Refuses an existing name on Windows
        return
    try:
        os.link(source, target)
    except FileExistsError:
        raise
    except OSError:  # Some USB drives cannot give one file two names.
        with open(target, "xb") as file, open(source, "rb") as made:
            shutil.copyfileobj(made, file)
            file.flush()
            os.fsync(file.fileno())
    os.unlink(source)
    sync_folder(target.parent)


def write_json(path: Path, value: object) -> None:
    """Writes the whole file under another name first, then switches to it."""
    text = json.dumps(value, ensure_ascii=False, indent=1, allow_nan=False)
    draft = path.with_name(path.name + ".new")
    draft.unlink(missing_ok=True)  # In a stranger's project this could be a link to a file somewhere else.
    with open(draft, "x", encoding="utf-8", newline="\n") as file:
        file.write(text)
        file.flush()
        os.fsync(file.fileno())
    replace(draft, path)


def plain_json(data: bytes) -> object:
    """Refuses infinite numbers and halves of letters. They could be read, but never be saved again."""
    def finite(word: str) -> float:
        value = float(word)
        if not math.isfinite(value):
            raise ValueError(word)
        return value

    value = json.loads(data, parse_float=finite, parse_constant=finite)
    if b"\\ud" in data.lower():
        json.dumps(value, ensure_ascii=False).encode("utf-8")
    return value


def read_at_most(path: Path, most: int) -> bytes | None:
    """None if the file is larger. Asks for the size first, because `read(most)` would take that much memory for the smallest file."""
    with open(path, "rb") as file:
        return None if os.fstat(file.fileno()).st_size > most else file.read()


def read_json(path: Path) -> object:
    """Reads a JSON file that may come from a stranger."""
    try:
        data = read_at_most(path, MAX_JSON_BYTES)
        if data is None:
            raise Problem(f"“{path.name}” is too large to be a project file.")
        return plain_json(data)
    except (ValueError, RecursionError) as error:
        raise Problem(f"“{path.name}” is damaged and cannot be read.") from error
