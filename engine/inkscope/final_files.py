"""Puts finished files into a folder of the user. An old file is only replaced if the user said so."""
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path

from .ids import new_id
from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .records import safe_name
from .safe_files import place_new, replace, sync_file
from .source_rows import Cancelled

KINDS = ("pdf", "svg", "png", "tiff", "csv")
OLD_FILES = ("ask", "keep", "replace")


@dataclass(frozen=True)
class NewFile:
    name: str
    make: Callable[[], bytes]


def check_names(names: Sequence[str]) -> None:
    """Only plain names of files that InkScope can make, so no name can lead to another folder."""
    for name in names:
        if safe_name(name) != name or Path(name).suffix[1:] not in KINDS or not Path(name).stem:
            raise Problem(f"“{name}” cannot be a file name on every computer. Choose another name.")
    if len({name.lower() for name in names}) != len(names):
        raise Problem("Two files have the same name. Give each figure its own name.")


def names_there(folder: Path, names: Sequence[str]) -> list[str]:
    return [name for name in names if (folder / name).exists() or (folder / name).is_symlink()]


def save_files(folder: Path, files: Sequence[NewFile], old: str, progress: Callable[[int, str], None], cancelled: Cancelled) -> list[str]:
    """Makes one file after the other and returns their names. With `keep`, a new file gets a number if its name is taken."""
    saved = []
    for number, file in enumerate(files):
        if cancelled():
            raise StoppedByUser
        progress(number, file.name)
        draft = folder / f".inkscope-{new_id()}.part"
        try:
            with open(draft, "xb") as out:
                out.write(file.make())
            sync_file(draft)
            saved.append(_put(draft, folder, file.name, old))
        finally:
            draft.unlink(missing_ok=True)
    return saved


def _put(draft: Path, folder: Path, name: str, old: str) -> str:
    if old == "replace":
        replace(draft, folder / name)
        return name
    stem, end = Path(name).stem, Path(name).suffix
    for number in range(1, 10_000):
        free = name if number == 1 else f"{stem} ({number}){end}"
        try:
            place_new(draft, folder / free)
            return free
        except FileExistsError as error:
            if old != "keep":
                raise Problem(f"“{name}” is in the folder now, so it was not replaced.") from error
    raise Problem(f"There are too many files with the name “{name}”.")
