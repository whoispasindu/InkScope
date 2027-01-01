"""The submission check of a project on the disk: what the author decided, the last ZIP that was ready, and a list of earlier checks."""
import hashlib
import shutil
from collections.abc import Mapping
from dataclasses import asdict, dataclass, replace
from pathlib import Path
from typing import Any

from .checked_values import list_of, number, one_of, parts, text, yes_no
from .problems import Problem
from .safe_files import read_json, write_json
from .safe_files import replace as rename
from .zip_files import PIECE

MOST_CHECKS = 50
MOST_NAMES = 5000
LONGEST_NAME = 1000
FORMAT = 1
REFERENCES = ("", "bibtex", "biblatex", "text")  # How the list of references is made. “text” is written by hand.


@dataclass(frozen=True)
class Answers:
    """What the author decided about the ZIP. Nothing of this changes the files of the author."""

    put_in: tuple[str, ...] = ()  # Files that the paper does not use
    private_out: bool = False
    comments_out: bool = False
    kept: tuple[str, ...] = ()  # Questions that were answered with “keep”, by their fingerprints


@dataclass(frozen=True)
class CheckRecord:
    at: str
    result: str  # ready, raw or found
    problems: int = 0
    questions: int = 0
    saved: str = ""  # The name of the saved file
    fingerprint: str = ""


@dataclass(frozen=True)
class ReadyZip:
    """The facts of the ZIP that made its PDF. They are not in the ZIP."""

    at: str
    name: str
    size: int
    files: dict[str, str]  # The fingerprint of each file
    fingerprint: str
    pages: int
    references: str  # bibtex, biblatex, text or empty
    version: int
    version_at: str


@dataclass(frozen=True)
class Submission:
    answers: Answers = Answers()
    ready: ReadyZip | None = None
    checks: tuple[CheckRecord, ...] = ()  # The newest one is first.


class SubmissionStore:
    def __init__(self, paper_folder: Path) -> None:
        self._folder = paper_folder / "submission"
        self._path = self._folder / "submission.json"
        self.now = self._load()

    @property
    def ready_zip(self) -> Path:
        return self._folder / "checked.zip"

    @property
    def ready_pdf(self) -> Path:
        return self._folder / "checked.pdf"

    @property
    def waiting_zip(self) -> Path:
        """The ZIP of this moment. A locked copy leaves out files with this end."""
        return self._folder / "waiting.part"

    def _load(self) -> Submission:
        """A damaged file only forgets the checks. The next check makes everything again."""
        try:
            return read_submission(read_json(self._path))
        except (OSError, Problem):
            return Submission()

    def save(self, submission: Submission) -> None:
        self._folder.mkdir(exist_ok=True)
        write_json(self._path, {"format": FORMAT, **asdict(submission)})
        self.now = submission

    def new_waiting_zip(self) -> Path:
        self._folder.mkdir(exist_ok=True)
        self.waiting_zip.unlink(missing_ok=True)
        return self.waiting_zip

    def keep(self, ready: ReadyZip, pdf: Path) -> None:
        """The waiting ZIP becomes the ready one. The facts come last, and they say which ZIP they belong to."""
        draft = self._folder / "pdf.part"
        draft.unlink(missing_ok=True)
        shutil.copyfile(pdf, draft)
        rename(self.waiting_zip, self.ready_zip)
        rename(draft, self.ready_pdf)
        self.save(self.with_check(CheckRecord(ready.at, "ready", fingerprint=ready.fingerprint), ready))

    def with_check(self, check: CheckRecord, ready: ReadyZip | None = None) -> Submission:
        return replace(self.now, ready=ready or self.now.ready, checks=(check, *self.now.checks)[:MOST_CHECKS])

    def ready(self) -> ReadyZip | None:
        """None if there is no ready ZIP, or if the file is another one now"""
        ready = self.now.ready
        return ready if ready and self.ready_zip.is_file() and not self.ready_zip.is_symlink() and self.ready_zip.stat().st_size == ready.size else None


def file_fingerprint(path: Path) -> str:
    found = hashlib.sha256()
    with open(path, "rb") as file:
        while data := file.read(PIECE):
            found.update(data)
    return found.hexdigest()


def read_answers(value: Any) -> Answers:
    found = parts(value, Answers)
    return Answers(
        tuple(text(name, LONGEST_NAME) for name in list_of(found["put_in"], MOST_NAMES)), yes_no(found["private_out"]), yes_no(found["comments_out"]),
        tuple(text(stamp, 64) for stamp in list_of(found["kept"], 100)),
    )


def read_submission(value: Any) -> Submission:
    if not isinstance(value, dict) or value.get("format") != FORMAT:
        raise Problem("The list of checks cannot be read.")
    found = parts({name: one for name, one in value.items() if name != "format"}, Submission)
    checks = tuple(_read_check(one) for one in list_of(found["checks"], MOST_CHECKS))
    return Submission(read_answers(found["answers"]), None if found["ready"] is None else _read_ready(found["ready"]), checks)


def _count(value: Any) -> int:
    return int(number(value, 0, 1e12))


def _read_check(value: Any) -> CheckRecord:
    one = parts(value, CheckRecord)
    return CheckRecord(
        text(one["at"], 40), one_of(one["result"], ("ready", "raw", "found")), _count(one["problems"]), _count(one["questions"]), text(one["saved"], LONGEST_NAME), text(one["fingerprint"], 64),
    )


def _read_ready(value: Any) -> ReadyZip:
    one = parts(value, ReadyZip)
    files: Mapping[str, Any] = one["files"] if isinstance(one["files"], dict) else {}
    return ReadyZip(
        text(one["at"], 40), text(one["name"], LONGEST_NAME), _count(one["size"]), {name: text(mark, 64) for name, mark in files.items()}, text(one["fingerprint"], 64), _count(one["pages"]),
        one_of(one["references"], REFERENCES), _count(one["version"]), text(one["version_at"], 40),
    )
