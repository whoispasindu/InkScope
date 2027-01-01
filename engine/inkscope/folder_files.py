"""Lists the files of a folder that the user chose. Hidden files and links are left out."""
import os
from collections.abc import Collection, Iterator
from pathlib import Path

from .problems import Problem

MOST_ENTRIES = 20_000  # More means that it is not the folder of a paper.


def files_below(folder: Path, deepest: int, without: Collection[str] = (), strict: bool = False) -> Iterator[str]:
    """The names with “/” between the folders. `without` are names of folders that are left out.

    With `strict`, a folder that cannot be read or is too deep is a problem. Otherwise it is left out.
    """
    seen, waiting = 0, [("", 0)]
    while waiting:
        inside, depth = waiting.pop()
        try:
            entries = sorted(os.scandir(folder / inside), key=lambda entry: entry.name)
        except OSError:
            if strict or not inside:
                raise
            continue
        for entry in entries:
            seen += 1
            if seen > MOST_ENTRIES:
                raise Problem("This folder has too many files. Choose the folder that holds only your paper.")
            if entry.name.startswith(".") or entry.is_symlink() or entry.is_junction():
                continue
            name = f"{inside}{entry.name}"
            if not entry.is_dir(follow_symlinks=False):
                yield name
            elif entry.name not in without:
                if depth < deepest:
                    waiting.append((f"{name}/", depth + 1))
                elif strict:
                    raise Problem(f"The folder “{name}” is too deep inside other folders. Move it up first.")
