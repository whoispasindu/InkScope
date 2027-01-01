"""Reads the text files of a paper and finds every place that uses a linked number or graph. It never changes them."""
import os
import posixpath
import re
from collections.abc import Collection, Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .latex_text import LatexText, Passage
from .problems import Problem

GENERATED = "generated"
MOST_FILES = 500
MOST_ENTRIES = 20_000  # Of a folder. More means that it is not the folder of a paper.
DEEPEST = 8
MOST_FILE_BYTES = 2 * 1024 * 1024
MOST_BYTES = 30 * 1024 * 1024
MOST_PLACES = 5000
LOADED = re.compile(r"\\(?:input|include|subfile|subfileinclude)\s*+(?:\{\s*([^{}\n]{1,300}?)\s*\}|([^\s{}\\]{1,300}))")
PICTURE = re.compile(r"\\includegraphics\*?\s*+(?:\[[^\[\]]{0,500}\])?+\s*+\{\s*([^{}\n]{1,300}?)\s*\}")
PICTURE_FOLDERS = re.compile(r"\\graphicspath\s*+\{((?:\s*\{[^{}\n]{0,300}\}){1,20})")
TITLE = re.compile(r"\\title\b")


@dataclass(frozen=True)
class Place:
    kind: str
    file: str
    line: int  # Of the first linked number in it
    pieces: tuple[dict[str, str], ...]
    names: frozenset[str]
    key: str


def picture_folders(text: str) -> list[str]:
    """Where \\graphicspath says that the pictures are"""
    return [one.strip() for found in PICTURE_FOLDERS.finditer(text) for one in re.findall(r"\{([^{}]*)\}", found[1])]


def text_files(folder: Path, ends: tuple[str, ...] = (".tex",)) -> list[str]:
    """All text files of a folder, without hidden folders and the one that InkScope writes. Links are not followed."""
    found, seen, waiting = [], 0, [("", 0)]
    while waiting:
        inside, depth = waiting.pop()
        try:
            entries = sorted(os.scandir(folder / inside), key=lambda entry: entry.name)
        except OSError:
            if not inside:
                raise
            continue
        for entry in entries:
            seen += 1
            if seen > MOST_ENTRIES:
                raise Problem("This folder has too many files. Choose the folder that holds only your paper.")
            if entry.name.startswith(".") or entry.is_symlink() or entry.is_junction():
                continue
            name = f"{inside}{entry.name}"
            if entry.is_dir(follow_symlinks=False):
                if entry.name != GENERATED and depth < DEEPEST:
                    waiting.append((f"{name}/", depth + 1))
            elif entry.name.lower().endswith(ends):
                found.append(name)
    if len(found) > MOST_FILES:
        raise Problem(f"This folder has more than {MOST_FILES} text files. Choose the folder that holds only your paper.")
    return sorted(found, key=lambda name: (name.count("/"), name.lower()))


class PaperReader:
    """Keeps the files that did not change, so the paper can be read again after every change of the data."""

    def __init__(self) -> None:
        self._kept: dict[Path, tuple[tuple[int, int], LatexText]] = {}

    def read(self, folder: Path) -> dict[str, LatexText]:
        kept, files, size = {}, {}, 0
        for name in text_files(folder):
            path = folder / name
            about = path.stat()
            size += about.st_size
            if about.st_size > MOST_FILE_BYTES or size > MOST_BYTES:
                raise Problem(f"“{name}” is too large to be the text of a paper.")
            stamp = (about.st_mtime_ns, about.st_size)
            known = self._kept.get(path)
            kept[path] = known if known and known[0] == stamp else (stamp, LatexText(decoded(_read(path))[0]))
            files[name] = kept[path][1]
        self._kept = kept
        return files


def _read(path: Path) -> bytes:
    with open(path, "rb") as file:
        return file.read(MOST_FILE_BYTES + 1)


def decoded(data: bytes) -> tuple[str, str]:
    """The text of a file, and the alphabet that gives exactly the same bytes again"""
    for alphabet in ("utf-8-sig" if data.startswith(b"\xef\xbb\xbf") else "utf-8", "cp1252"):
        try:
            return data.decode(alphabet), alphabet
        except UnicodeDecodeError:
            continue
    return data.decode("latin-1"), "latin-1"  # Every byte is a letter in it.


def main_files(files: dict[str, LatexText]) -> list[str]:
    """The files that a paper can start with"""
    found = [name for name, text in files.items() if r"\documentclass" in text.seen]
    return sorted(found, key=lambda name: (name.count("/"), posixpath.basename(name).lower() != "main.tex"))


class PaperText:
    """The text of one paper: its main file and everything that this one loads"""

    def __init__(self, files: dict[str, LatexText], main: str) -> None:
        if main not in files:
            raise Problem(f"The main file “{main}” is not in the folder of your paper any more.")
        self.main, self._base = main, posixpath.dirname(main)
        self.loads: tuple[str, int] | None = None  # The file and the line that loads the linked numbers
        self.files = self._used(files)

    def _used(self, files: dict[str, LatexText]) -> dict[str, LatexText]:
        """In the order of the paper. If InkScope cannot follow every step, it takes all files, so no place is forgotten."""
        used, waiting, complete = {}, [self.main], True
        by_low_name = {name.lower(): name for name in files}  # On Windows and Mac, large and small letters are the same.
        while waiting:
            name = waiting.pop(0)
            if name in used:
                continue
            used[name] = text = files[name]
            for found in LOADED.finditer(text.seen):
                wanted = self._inside(found[1] or found[2])
                if wanted in (f"{GENERATED}/results", f"{GENERATED}/results.tex"):
                    self.loads = self.loads or (name, text.line(found.start()))
                    continue
                there = next((by_low_name[one] for end in ("", ".tex") if (one := self._from_base(f"{wanted}{end}").lower()) in by_low_name), None)
                if there:
                    waiting.append(there)
                elif "\\" in wanted or "#" in wanted:
                    complete = False
        return used if complete else used | files

    def _inside(self, name: str) -> str:
        return posixpath.normpath(name.strip("\"'"))

    def _from_base(self, name: str) -> str:
        return posixpath.normpath(posixpath.join(self._base, name))

    @property
    def title(self) -> str:
        """Empty if the paper has none"""
        text = self.files[self.main]
        found = TITLE.search(text.seen)
        if not found:
            return ""
        brace = text.seen.find("{", found.end())
        passage = text.passage(brace + 1) if brace >= 0 else None
        return "".join(piece.get("text", "") for piece in text.readable(passage, ()))[:200] if passage and passage.kind == "Heading" else ""

    def places(self, names: Collection[str]) -> list[Place]:
        """Every passage with one of these linked numbers, in the order of the paper"""
        found: dict[tuple[str, int], tuple[Passage, int, set[str]]] = {}
        for file, place, name in self._commands():
            if name in names:
                passage = self.files[file].passage(place)
                found.setdefault((file, passage.start), (passage, place, set()))[2].add(name)
                if len(found) > MOST_PLACES:
                    raise Problem(f"This paper uses linked numbers in more than {MOST_PLACES:,} places.")
        return [
            Place(passage.kind, file, self.files[file].line(first), tuple(self.files[file].readable(passage, names)), frozenset(used), f"{file}:{passage.start}")
            for (file, _), (passage, first, used) in found.items()
        ]

    def _commands(self) -> Iterator[tuple[str, int, str]]:
        for file, text in self.files.items():
            for name, place in text.commands():
                yield file, place, name

    def first_use(self, names: Collection[str]) -> dict[str, tuple[str, int]]:
        """The file and the line where each of these names stands first"""
        found: dict[str, tuple[str, int]] = {}
        for file, place, name in self._commands():
            if name in names and name not in found:
                found[name] = (file, self.files[file].line(place))
        return found

    def defined(self) -> set[str]:
        """The commands that the author made"""
        return set().union(*(text.defined() for text in self.files.values()))

    def pictures(self, names: Collection[str]) -> dict[str, list[tuple[str, int]]]:
        """For each linked graph the files and lines that show it"""
        folders = {""}.union(*(picture_folders(text.seen) for text in self.files.values()))
        ways = {f"{GENERATED}/figures/{name}{end}": name for name in names for end in ("", ".pdf")}
        places: dict[str, list[tuple[str, int]]] = {name: [] for name in names}
        for file, text in self.files.items():
            for found in PICTURE.finditer(text.seen):
                name = next((ways[way] for folder in folders if (way := self._inside(f"{folder}/{found[1]}" if folder else found[1])) in ways), None)
                if name:
                    places[name].append((file, text.line(found.start())))
        return places

    def typed(self, numbers: Collection[str]) -> list[tuple[str, str, int, str]]:
        """These numbers where the author typed them: the number, the file, the line, and the words around it"""
        found = []
        for file, text in self.files.items():
            if file == self.main and r"\begin{document}" not in text.seen:
                continue
            for number, place in text.typed(numbers):
                passage = text.passage(place)
                near = Passage(passage.kind, max(passage.start, place - 60), min(passage.end, place + 60))
                words = "".join(piece.get("text", "") for piece in text.readable(near, ()))
                found.append((number, file, text.line(place), words))
        return found


def describe_folder(folder: Path, reader: PaperReader) -> dict[str, Any]:
    """What InkScope found, before anything is linked"""
    files = reader.read(folder)
    mains = main_files(files)
    if not mains:
        raise Problem("InkScope found no LaTeX paper here. It needs a .tex file with \\documentclass." if files else "There are no .tex files in this folder. Choose the folder that holds the text of your paper.")
    return {"files": list(files), "mains": [{"name": name, "loads": PaperText(files, name).loads is not None} for name in mains]}
