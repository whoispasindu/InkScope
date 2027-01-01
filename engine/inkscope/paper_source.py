"""The text files of a paper, as the editor opens and saves them.

A file is saved only if it is still the one that the editor read. Its alphabet and its line ends stay as they were.
"""
import datetime
import re
import shutil
from collections import Counter
from pathlib import Path, PurePosixPath
from typing import TYPE_CHECKING, Any

from .ids import new_id
from .paper_files import RESULTS, file_mark
from .paper_text import DEEPEST, GENERATED, MOST_BYTES, MOST_FILE_BYTES, decoded, picture_folders, text_files
from .problems import Problem
from .records import safe_name
from .safe_files import place_new, read_at_most, replace, sync_file

if TYPE_CHECKING:
    from .paper_store import PaperStore

ENDS = (".tex", ".bib")
LINE_ENDS = re.compile(r"\r\n|\n|\r")
PICTURES = {b"\x89PNG\r\n\x1a\n": "image/png", b"\xff\xd8\xff": "image/jpeg"}
PICTURE_ENDS = ("", ".pdf", ".png", ".jpg", ".jpeg")  # LaTeX looks in this order.
MOST_PICTURE_BYTES = 20 * 1024 * 1024


NO_FOLDER = "InkScope cannot find the folder of your paper. Choose it again on the Manuscript tab."


def paper_folder(store: "PaperStore", chosen: str | None) -> Path:
    """`chosen` is the folder that the user chose on this computer. The app knows it, and the project does not."""
    folder = store.copy_folder if store.paper.source == "copy" else Path(chosen) if chosen else None
    if folder is None or not folder.is_dir():
        raise Problem(NO_FOLDER)
    return folder


def open_source(store: "PaperStore", chosen: str | None) -> "PaperSource":
    if not store.paper.source:
        raise Problem("Link your paper first.")
    return PaperSource(paper_folder(store, chosen), store.paper.main)


class PaperSource:
    def __init__(self, root: Path, main: str) -> None:
        self._root = root
        self._main = PurePosixPath(main)
        self.results = PurePosixPath(main).with_name(GENERATED).joinpath(RESULTS).as_posix()

    def names(self) -> list[str]:
        """Every file that the editor shows. InkScope writes the last one, so nobody edits it here."""
        return [*text_files(self._root, ENDS), *([self.results] if self._results_there() else [])]

    def _results_there(self) -> bool:
        path = self._root / self.results
        return path.is_file() and not any(part.is_symlink() or part.is_junction() for part in (path.parent, path))

    def read(self, known: dict[str, str]) -> list[dict[str, Any]]:
        """All files. `known` has the marks of the files that the editor has already, so their text is not sent again."""
        files, size = [], 0
        for name in self.names():
            data = self._data(name)
            if data is None:  # It went away in this moment.
                continue
            size += len(data)
            if size > MOST_BYTES:
                raise Problem("The text of this paper is too large to open it here.")
            mark = file_mark(name, data)
            files.append({"name": name, "mark": mark, "text": None if known.get(name) == mark else _plain(data), "locked": name == self.results})
        return files

    def text(self, name: str) -> tuple[str, str] | None:
        """The text of one file and its mark. None if it is not there."""
        data = self._data(name)
        return None if data is None else (_plain(data), file_mark(name, data))

    def _data(self, name: str) -> bytes | None:
        try:
            data = read_at_most(self._root / name, MOST_FILE_BYTES)
        except (FileNotFoundError, NotADirectoryError):
            return None
        if data is None:
            raise Problem(f"“{name}” is too large to be the text of a paper.")
        return data

    def save(self, name: str, text: str, mark: str) -> dict[str, Any]:
        """Writes the text only over the file with this mark. Otherwise the answer has the text that is there now."""
        path = self._root / name if name in text_files(self._root, ENDS) else self._place(name)
        old = self._data(name)
        if old is not None and file_mark(name, old) != mark:
            return {"saved": False, "mark": file_mark(name, old), "text": _plain(old), "changed": _changed_at(path)}
        new = _written(name, text, old or b"")
        if new != old:
            self._write(path, new, mark if old is not None else "")
        return {"saved": True, "mark": file_mark(name, new)}

    def add(self, name: str) -> dict[str, Any]:
        """Makes a new empty file."""
        path = self._place(name)
        if name.lower() in (other.lower() for other in self.names()) or path.exists():
            raise Problem(f"There is already a file “{name}”.")
        self._write(path, b"", "")
        return {"name": name}

    def _place(self, name: str) -> Path:
        """The path of a new file. A name can never lead out of the folder of the paper."""
        parts = PurePosixPath(name).parts
        if not parts or name != "/".join(parts) or len(parts) > DEEPEST or any(safe_name(part) != part or part.startswith(".") for part in parts):
            raise Problem("This name does not work on every computer. Use letters, digits, and hyphens, for example sections/discussion.tex.")
        if not name.lower().endswith(ENDS):
            raise Problem("The name must end with .tex or .bib.")
        if GENERATED in (part.lower() for part in parts[:-1]):
            raise Problem("InkScope writes the files in “generated”. Choose another folder.")
        path = self._root
        for part in parts:
            path /= part
            if path.is_symlink() or path.is_junction():
                raise Problem(f"“{name}” is a link to another place, so InkScope does not write there.")
        return path

    def _write(self, path: Path, data: bytes, mark: str) -> None:
        """`mark` is empty for a file that is not there yet."""
        path.parent.mkdir(parents=True, exist_ok=True)
        draft = path.parent / f".inkscope-{new_id()}.part"
        try:
            with open(draft, "xb") as out:
                out.write(data)
            sync_file(draft)
            if not mark:
                place_new(draft, path)
                return
            shutil.copymode(path, draft)
            if file_mark(path.name, path.read_bytes()) != mark:  # Another program could have saved it while the draft was written.
                raise Problem(f"“{path.name}” was just changed by another program. InkScope did not save over it.")
            replace(draft, path)
        except FileExistsError as error:
            raise Problem(f"“{path.name}” was just made by another program. InkScope did not save over it.") from error
        finally:
            draft.unlink(missing_ok=True)

    def picture(self, name: str) -> tuple[str, bytes]:
        """A PNG or JPEG picture of the author, and its kind. LaTeX looks for it beside the main file, or in the folders of \\graphicspath."""
        main = self._data(self._main.as_posix())
        ways = [f"{folder}/{name}{end}" if folder else f"{name}{end}" for folder in ("", *picture_folders(_plain(main) if main else "")) for end in PICTURE_ENDS]
        path = next((path for way in ways if (path := self._inside(way)) and path.is_file()), None) if name else None
        try:
            data = path and read_at_most(path, MOST_PICTURE_BYTES)
        except OSError:
            path = None
        if path is None:
            raise Problem("This picture is not in the folder of your paper.")
        kind = next((kind for start, kind in PICTURES.items() if data and data.startswith(start)), None)
        if kind is None:
            raise Problem("InkScope cannot show this kind of picture here. It is still in the PDF.")
        return kind, data

    def _inside(self, name: str) -> Path | None:
        """The path of a file that the paper names from the folder of its main file. None if it is outside of the paper."""
        parts = PurePosixPath(name).parts
        if not parts or ".." in parts or "\\" in name or ":" in name or name.startswith("/"):
            return None
        path = self._root.joinpath(self._main.parent, *parts)
        return path if path.resolve().is_relative_to(self._root.resolve()) else None


def _plain(data: bytes) -> str:
    return LINE_ENDS.sub("\n", decoded(data)[0])


def _changed_at(path: Path) -> str:
    return datetime.datetime.fromtimestamp(path.stat().st_mtime, datetime.UTC).isoformat(timespec="seconds")


def _written(name: str, text: str, old: bytes) -> bytes:
    """The new text in the alphabet of the file. Lines that did not change keep their line ends, also if the file mixes them."""
    before, alphabet = decoded(old)
    lines, ends = LINE_ENDS.split(before), LINE_ENDS.findall(before)
    new = text.split("\n")
    usual = Counter(ends).most_common(1)[0][0] if ends else "\n"
    most = min(len(lines), len(new)) - 1
    same = next((number for number in range(most) if lines[number] != new[number]), most)
    same_at_end = next((number for number in range(most - same) if lines[-1 - number] != new[-1 - number]), most - same)
    between = len(new) - 1 - same - same_at_end
    ends = [*ends[:same], *[usual] * between, *ends[len(ends) - same_at_end:]]
    whole = "".join(line + end for line, end in zip(new, [*ends, ""], strict=True))
    try:
        data = whole.encode(alphabet)
    except UnicodeEncodeError as error:
        letter = whole[error.start]
        raise Problem(f"“{name}” uses an old alphabet that has no “{letter}”. Write it as a LaTeX command, or save the file as UTF-8 in another program." if letter.isprintable() else "This text has a damaged letter. InkScope did not save it.") from error
    if len(data) > MOST_FILE_BYTES:
        raise Problem(f"“{name}” is too large to be the text of a paper.")
    return data
