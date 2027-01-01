"""The paper of a project on the disk: `paper/paper.json`, its figures, and the state of each sheet at every approval."""
import datetime
import hashlib
import json
import shutil
from contextlib import suppress
from dataclasses import asdict
from pathlib import Path, PurePosixPath
from typing import TYPE_CHECKING, Any

from .ids import ID, new_id
from .paper_files import FIGURES, RESULTS, results_text
from .paper_records import Paper, paper_to_json, read_paper
from .problems import Problem
from .records import safe_name
from .safe_files import read_json, sync_file, write_json
from .safe_files import replace as rename

from .project import remove

if TYPE_CHECKING:
    from .project import Project
    from .records import TableRecord
    from .worksheet import Worksheet

MOST_PICTURE_BYTES = 200 * 1024 * 1024


def fingerprint(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode("utf-8", "replace")).hexdigest()


class PaperStore:
    def __init__(self, project: "Project") -> None:
        self._project = project
        self._folder = project.folder / "paper"
        self._figures, self._tables = self._folder / "figures", self._folder / "tables"
        self.problem = ""
        self.paper = self._load()

    @property
    def copy_folder(self) -> Path:
        """The unpacked ZIP file"""
        return self._folder / "source"

    @property
    def waiting_copy(self) -> Path:
        """A ZIP file that was unpacked and is not used yet"""
        return self._folder / "incoming"

    def new_copy(self) -> Path:
        """An empty folder for a ZIP file"""
        remove(self.waiting_copy)
        self.waiting_copy.mkdir()
        return self.waiting_copy

    def keep_text(self, name: str, text: str) -> str:
        """Keeps a text that the author did not choose. Returns the name of the copy in the project folder."""
        copy = self._kept_folder() / safe_name(PurePosixPath(name).name)
        with open(copy, "x", encoding="utf-8", newline="\n") as file:
            file.write(text)
        sync_file(copy)
        return copy.relative_to(self._project.folder).as_posix()

    def _kept_folder(self) -> Path:
        """A new folder in `paper/kept`, named after this moment"""
        now = datetime.datetime.now().strftime("%Y-%m-%d %H.%M.%S")
        for number in range(1, 1000):
            folder = self._folder / "kept" / (now if number == 1 else f"{now} {number}")
            with suppress(FileExistsError):
                folder.mkdir(parents=True)
                return folder
        raise Problem("There are too many kept texts in this project. Delete the folder “kept” in its folder “paper” first.")

    def use_waiting_copy(self) -> None:
        """Puts the new text in the place of the old one, which stays in the folder `kept`: the author could have written in it."""
        old = self._folder / "before"
        self._keep_old_copy()
        if self.copy_folder.exists():
            rename(self.copy_folder, old)
        try:
            rename(self.waiting_copy, self.copy_folder)
        except OSError:
            if old.exists():
                rename(old, self.copy_folder)
            raise
        self._keep_old_copy()

    def _keep_old_copy(self) -> None:
        old = self._folder / "before"
        if old.is_dir():
            rename(old, self._kept_folder() / "paper")

    def _load(self) -> Paper:
        """A damaged file stops only the paper, not the project."""
        path = self._folder / "paper.json"
        if not path.exists():
            return Paper()
        try:
            paper = read_paper(read_json(path))
        except Problem:
            self.problem = "The list of linked numbers in this project is damaged and cannot be read. Your paper and your data are safe."
            return Paper()
        if not self.copy_folder.exists() and (self._folder / "before").is_dir():  # The program stopped between two steps.
            rename(self._folder / "before", self.copy_folder)
        remove(self.waiting_copy)
        with suppress(OSError):
            self._keep_old_copy()
        self._remove_leftovers(paper)
        return paper

    def save(self, paper: Paper) -> None:
        if self.problem:
            raise Problem(self.problem)
        write_json(self._folder / "paper.json", paper_to_json(paper))
        self.paper = paper

    @property
    def texts(self) -> dict[str, str]:
        """Each linked number by its name, as it stands in the paper"""
        texts = {number.link: number.text for number in self.paper.now.numbers} if self.paper.now else {}
        return {link.name: texts.get(link.id, "…") for link in self.paper.numbers}

    def refuse_if_linked(self, item_id: str, what: str) -> None:
        """A report or a graph that the paper uses cannot go away."""
        if not self.paper.source:
            return
        names = [f"\\{link.name}" for link in self.paper.numbers if link.report == item_id] + [f"{link.name}.pdf" for link in self.paper.figures if link.figure == item_id]
        if names:
            raise Problem(f"Your paper uses this {what} for {' and '.join(names) if len(names) < 3 else f'{names[0]} and {len(names) - 1} more'}. Remove the link on the Manuscript tab first.")

    def add_figure(self, pdf: bytes, picture: bytes) -> str:
        """Keeps both files. They count only when a version uses them."""
        self._figures.mkdir(exist_ok=True)
        file_id = new_id()
        for end, data in ((".pdf", pdf), (".png", picture)):
            path = self._figures / f"{file_id}{end}"
            with open(path, "xb") as file:
                file.write(data)
            sync_file(path)
        return file_id

    def figure(self, file_id: str, end: str) -> bytes:
        path = self._figures / f"{file_id}{end}"
        if not ID.fullmatch(file_id) or path.is_symlink() or not path.is_file() or path.stat().st_size > MOST_PICTURE_BYTES:
            raise Problem("This figure is not in the project any more.")
        return path.read_bytes()

    def contents(self, paper: Paper) -> dict[str, bytes]:
        """Every file of the version that is in the paper"""
        names = {link.id: link.name for link in paper.figures}
        figures = paper.now.figures if paper.now else ()
        pictures = {f"{FIGURES}/{names[figure.link]}.pdf": self.figure(figure.file, ".pdf") for figure in figures if figure.link in names}
        return {RESULTS: results_text(paper, paper.now).encode(), **pictures}

    def keep_table(self, table: "TableRecord") -> str:
        """Saves the state of a sheet, so a review can say which cells changed. The project itself forgets old edits. Returns its fingerprint."""
        self._tables.mkdir(exist_ok=True)
        record = json.loads(json.dumps(asdict(table)))
        state = fingerprint(record)
        if table.edits and not (self._tables / f"{state}.parquet").exists():
            draft = self._tables / f"{new_id()}.part"
            shutil.copyfile(self._project.edits_file(table.edits), draft)
            sync_file(draft)
            rename(draft, self._tables / f"{state}.parquet")
        if not (self._tables / f"{state}.json").exists():
            write_json(self._tables / f"{state}.json", record)
        return state

    def old_table(self, table_id: str, state: str) -> "Worksheet | None":
        """A sheet as it was at an approval. None if that is not known any more."""
        from .edits import TableEdits, read_edits
        from .records import read_table
        from .worksheet import Worksheet
        try:
            table = read_table(read_json(self._tables / f"{state}.json"))
            if table.id != table_id:
                return None
            kinds = {column.id: column.kind for column in table.columns if not column.formula}
            edits = read_edits(self._tables / f"{state}.parquet", kinds, table.rows) if table.edits else TableEdits()
            return Worksheet(self._project.table_folder(table), table, edits)
        except (Problem, OSError):
            return None

    def _remove_leftovers(self, paper: Paper) -> None:
        """Figures that were drawn for a review and never approved"""
        used = {figure.file for version in paper.versions for figure in version.figures}
        if self._figures.is_dir():
            for path in self._figures.iterdir():
                if ID.fullmatch(path.stem) and path.stem not in used:
                    path.unlink(missing_ok=True)
