"""Puts together the ZIP that a journal would get, with what the author decided to leave out. The files of the author never change here."""
import hashlib
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from .bibtex_reader import read_bibtex
from .latex_text import LatexText
from .paper_files import GENERATED, RESULTS
from .paper_text import MOST_FILE_BYTES, PaperText, decoded
from .problems import Problem
from .records import safe_name
from .safe_files import read_at_most
from .submission_checks import paper_uses_keywords
from .submission_files import NeededFiles
from .submission_store import Answers, file_fingerprint
from .submission_texts import without_bib_comments, without_comments, without_private_lines
from .zip_files import OF_A_PAPER


@dataclass(frozen=True)
class FileInZip:
    name: str
    source: Path
    changed: bytes | None  # What the ZIP gets instead, or None for the file as it is

    @property
    def content(self) -> Path | bytes:
        return self.source if self.changed is None else self.changed

    @property
    def size(self) -> int:
        return self.source.stat().st_size if self.changed is None else len(self.changed)


class Fingerprints:
    """Remembers the files that did not change, because a paper can have large pictures."""

    def __init__(self) -> None:
        self._known: dict[Path, tuple[tuple[int, int], str]] = {}

    def of(self, file: FileInZip) -> str:
        if file.changed is not None:
            return hashlib.sha256(file.changed).hexdigest()
        about = file.source.stat()
        stamp = (about.st_mtime_ns, about.st_size)
        known = self._known.get(file.source)
        if not known or known[0] != stamp:
            known = self._known[file.source] = (stamp, file_fingerprint(file.source))
        return known[1]


class SubmissionZip:
    def __init__(self, root: Path, paper: PaperText, answers: Answers) -> None:
        self._root, self._answers = root, answers
        self._uses_keywords = paper_uses_keywords(paper.files.values())
        needed = NeededFiles(root, paper)
        self.named = needed.named
        put_in = [name for name in needed.outside if name in answers.put_in]
        self.outside = needed.outside  # Also the ones that the author put in
        names = [*needed.inside, *put_in]
        self.bad_names = _bad_names(names)
        self.files = [FileInZip(name, root / name, self._changed(name)) for name in names if name not in self.bad_names]
        if len(self.files) > OF_A_PAPER.files or sum(file.size for file in self.files) > OF_A_PAPER.bytes:
            raise Problem(f"This paper needs more than {OF_A_PAPER.files:,} files or {OF_A_PAPER.bytes // 1024 ** 2} MB. That is too large for one ZIP.")

    def _changed(self, name: str) -> bytes | None:
        end = PurePosixPath(name).suffix.lower()
        cleans = self._answers.comments_out or end == ".bib" and self._answers.private_out
        if not cleans or end not in (".tex", ".bib") or name.endswith(f"{GENERATED}/{RESULTS}"):
            return None
        data = read_at_most(self._root / name, MOST_FILE_BYTES)
        if data is None:
            raise Problem(f"“{name}” is too large to be the text of a paper.")
        text, alphabet = decoded(data)
        plain = LatexText(text)
        new = without_comments(plain) if end == ".tex" else self._clean_references(plain.text)
        return None if new == plain.text else new.encode(alphabet)

    def _clean_references(self, text: str) -> str:
        if self._answers.private_out:
            text = without_private_lines(read_bibtex(text), self._uses_keywords)
        return without_bib_comments(text) if self._answers.comments_out else text

    def contents(self) -> Iterator[tuple[str, Path | bytes]]:
        return ((file.name, file.content) for file in self.files)


def _bad_names(names: list[str]) -> list[str]:
    """Names that do not work on every computer, and names that are the same on Windows and Mac"""
    seen: dict[str, str] = {}
    return [name for name in names if any(safe_name(part) != part for part in name.split("/")) or seen.setdefault(name.lower(), name) != name]
