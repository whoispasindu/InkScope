"""Finds the files that a paper needs: its texts, pictures, lists of references, and the styles in its folder. The ZIP for a journal has these files and no others."""
import posixpath
import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

from .folder_files import files_below
from .latex_text import LatexText
from .paper_references import LOADS
from .paper_source import PICTURE_ENDS
from .paper_text import DEEPEST, GENERATED, LOADED, MOST_FILE_BYTES, PICTURE, PaperText, decoded, picture_folders
from .safe_files import read_at_most

STYLES = re.compile(r"\\(documentclass|LoadClass(?:WithOptions)?|usepackage|RequirePackage(?:WithOptions)?|bibliographystyle)\s*+(?:\[[^\[\]]{0,2000}\])?+\s*+\{([^{}]{0,2000})\}")
STYLE_ENDS = {"documentclass": ".cls", "LoadClass": ".cls", "LoadClassWithOptions": ".cls", "bibliographystyle": ".bst"}  # All others load a package.
HELPERS = (".bbx", ".cbx", ".lbx", ".cfg", ".clo", ".def", ".fd", ".ldf")  # Packages load these files by themselves.
NAMED = re.compile(r"\{([^{}\n]{1,300})\}")
OTHER_FOLDER = re.compile(r"\\(?:sub)?import\b|\\(?:sub)?(?:input|include)from\b")  # These commands name a folder and a file, which InkScope does not put together.
ABSOLUTE = re.compile(r"[A-Za-z]:|[/\\~]")
PICTURES = (*PICTURE_ENDS, ".eps")
TEXT_ENDS = ("", ".tex")


@dataclass(frozen=True)
class NamedFile:
    """A place in the text that names another file"""

    kind: str  # text, picture or references
    file: str
    line: int
    start: int  # Of the name in the text
    name: str
    found: str  # The file in the folder of the paper, or empty
    wanted: str  # Its path if the text is right letter by letter
    base: str  # The folder of the main file, where LaTeX starts

    @property
    def end(self) -> int:
        return self.start + len(self.name)

    @property
    def is_far(self) -> bool:
        """The name leads out of the folder of the paper."""
        return _is_far(self.wanted)

    @property
    def found_as_written(self) -> str:
        """The name in the text with the small and large letters of the file"""
        name = self.name.strip("\"' ").removeprefix("./")
        start = self.wanted.lower().find(name.lower())
        return self.found[start:start + len(name)] if start >= 0 else posixpath.relpath(self.found, self.base or ".")


def _is_far(path: str) -> bool:
    return bool(ABSOLUTE.match(path)) or path.startswith("../")


def names_below(root: Path) -> list[str]:
    return list(files_below(root, DEEPEST))


class NeededFiles:
    def __init__(self, root: Path, paper: PaperText) -> None:
        self._root, self._base = root, posixpath.dirname(paper.main)
        self.names = names_below(root)
        self._by_low_name = {name.lower(): name for name in self.names}  # On Windows and Mac, large and small letters are the same.
        self._texts = dict(paper.files)
        self._folders = ["", *dict.fromkeys(one for text in paper.files.values() for one in picture_folders(text.seen))]
        self.named: list[NamedFile] = []
        self.inside = self._needed()

    def _needed(self) -> list[str]:
        """In the order of the paper"""
        needed, waiting = {}, list(self._texts)
        while waiting:
            name = waiting.pop(0)
            if name in needed:
                continue
            needed[name] = True
            text = self._text(name)
            if text is not None:
                waiting += self._named_in(name, text)
        near = [name for name in self.names if name.lower().endswith(HELPERS) and posixpath.dirname(name) == self._base]
        return list(dict.fromkeys([*needed, *near]))

    def _text(self, name: str) -> LatexText | None:
        """The text of a file that can name others. None for a picture or a table with data."""
        if name in self._texts or not name.lower().endswith((".tex", ".sty", ".cls", ".tikz", ".pgf", ".ltx")):
            return self._texts.get(name)
        data = read_at_most(self._root / name, MOST_FILE_BYTES)
        return LatexText(decoded(data)[0]) if data is not None else None

    def _named_in(self, file: str, text: LatexText) -> Iterator[str]:
        named = [*self._places(file, text)]
        self.named += named
        yield from (one.found for one in named if one.found)
        for found in STYLES.finditer(text.seen):
            for name in found[2].split(","):
                yield from self._there(f"{name.strip()}{STYLE_ENDS.get(found[1], '.sty')}")
        for found in NAMED.finditer(text.seen):  # A command that InkScope does not know, such as \lstinputlisting{code.py}
            if "." in found[1]:
                yield from self._there(found[1])
        # A name that a command of the author puts together cannot be followed. All files of this kind go in then, so none is forgotten.
        if any("\\" in one.name or "#" in one.name for one in named if one.kind == "picture"):
            yield from (name for name in self.names if name.lower().endswith(PICTURES[1:]) and not name.endswith("-changed.pdf"))
        if OTHER_FOLDER.search(text.seen):
            yield from (name for name in self.names if name.lower().endswith(".tex") and f"{GENERATED}/" not in name)

    def _places(self, file: str, text: LatexText) -> Iterator[NamedFile]:
        for command, kind, ends, folders in ((LOADED, "text", TEXT_ENDS, [""]), (PICTURE, "picture", PICTURES, self._folders)):
            for found in command.finditer(text.seen):
                group = 1 if found[1] is not None else 2
                yield self._named(kind, file, text, found.start(group), found[group], ends, folders)
        for found in LOADS.finditer(text.seen):
            for name in re.finditer(r"[^,\s\x01][^,\x01]*(?<!\s)", found[1]):
                yield self._named("references", file, text, found.start(1) + name.start(), name[0], ("",) if name[0].lower().endswith(".bib") else (".bib",), [""])

    def _named(self, kind: str, file: str, text: LatexText, start: int, name: str, ends: tuple[str, ...], folders: list[str]) -> NamedFile:
        ways = [self._path(f"{folder}/{name}{end}" if folder else f"{name}{end}") for folder in folders for end in ends]
        wanted = next((way for way in ways if way.lower() in self._by_low_name), None) or next((way for way in ways if _is_far(way)), ways[0])
        return NamedFile(kind, file, text.line(start), start, name, self._by_low_name.get(wanted.lower(), ""), wanted, self._base)

    def _there(self, name: str) -> list[str]:
        found = self._by_low_name.get(self._path(name).lower())
        return [found] if found else []

    def _path(self, name: str) -> str:
        name = name.strip().strip("\"'")
        return name if ABSOLUTE.match(name) else posixpath.normpath(posixpath.join(self._base, name))

    @property
    def outside(self) -> list[str]:
        """Files in the folder that the paper does not use"""
        return [name for name in self.names if name not in self.inside]


def file_outside(root: Path, named: NamedFile) -> Path | None:
    """The file on this computer that the text means, if it is outside of the folder of the paper. Never asks another computer for it."""
    name = named.wanted.replace("\\", "/")
    if name.startswith(("//", "~")) or "\0" in name:
        return None
    for end in PICTURES if named.kind == "picture" else TEXT_ENDS:
        path = root / f"{name}{end}"
        try:
            if path.is_file():
                return path
        except (OSError, ValueError):
            continue
    return None
