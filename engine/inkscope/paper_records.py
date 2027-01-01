"""What a project remembers about its paper: the linked numbers and graphs, and every version that the author approved."""
import re
from dataclasses import asdict, dataclass, replace
from typing import Any

from .checked_values import MOST_DECIMALS, list_of, number, one_of, parts, refuse, text, word
from .ids import ID
from .problems import Problem

SOURCES = ("", "folder", "copy")  # No paper, a folder of the author, or an unpacked ZIP file inside the project
LINK_NAME = re.compile(r"[A-Za-z]{1,60}")
FILE_NAME = re.compile(r"[a-z0-9]+(-[a-z0-9]+)*")
SHA256 = re.compile(r"[0-9a-f]{64}")
MOST_LINKS = 2000
MOST_VERSIONS = 5000
MOST_WRITTEN = 2000
LONGEST_NOTE = 200


@dataclass(frozen=True)
class NumberLink:
    """A result of a report under a name for LaTeX"""

    id: str
    name: str
    report: str
    result: str  # Its key, see paper_results.py
    decimals: int


@dataclass(frozen=True)
class FigureLink:
    id: str
    name: str  # Of the file, without its end
    figure: str  # A graph or a page


@dataclass(frozen=True)
class PaperNumber:
    """A number as one version of the paper has it"""

    link: str
    value: float
    decimals: int
    text: str
    what: str
    settings: str  # A fingerprint of the settings of the report


@dataclass(frozen=True)
class PaperFigure:
    link: str
    look: str  # A fingerprint of everything in the drawing
    settings: str
    file: str  # The ID of its PDF and picture in the project


@dataclass(frozen=True)
class PaperVersion:
    number: int
    saved: str
    note: str
    back_to: int  # The older version with the same numbers, or 0
    numbers_changed: int
    figures_changed: int
    numbers: tuple[PaperNumber, ...]
    figures: tuple[PaperFigure, ...]
    tables: dict[str, str]  # For each sheet the fingerprint of its saved state, see paper_store.py


@dataclass(frozen=True)
class Paper:
    source: str = ""
    main: str = ""
    zip_name: str = ""
    numbers: tuple[NumberLink, ...] = ()
    figures: tuple[FigureLink, ...] = ()
    versions: tuple[PaperVersion, ...] = ()
    removed: tuple[str, ...] = ()  # Names that were linked before. The text could still have them.
    written: tuple[str, ...] = ()  # Fingerprints of all files that InkScope wrote. A file with another one was changed by someone else.

    @property
    def now(self) -> PaperVersion | None:
        """The version that is in the paper"""
        return self.versions[-1] if self.versions else None

    def number(self, link_id: str) -> NumberLink:
        found = next((link for link in self.numbers if link.id == link_id), None)
        if found is None:
            raise Problem("This number is not linked any more.")
        return found

    def version(self, number: int) -> PaperVersion:
        found = next((version for version in self.versions if version.number == number), None)
        if found is None:
            raise Problem("This version is not in the project any more.")
        return found

    def with_written(self, fingerprints: list[str]) -> "Paper":
        new = [one for one in fingerprints if one not in self.written]
        return replace(self, written=(*self.written, *new)[-MOST_WRITTEN:])


def paper_to_json(paper: Paper) -> dict[str, Any]:
    return asdict(paper)


def read_paper(value: Any) -> Paper:
    """Refuses anything that InkScope could not have written itself."""
    data = parts(value, Paper)
    numbers = tuple(_number_link(item) for item in list_of(data["numbers"], MOST_LINKS))
    figures = tuple(_figure_link(item) for item in list_of(data["figures"], MOST_LINKS))
    versions = tuple(_version(item) for item in list_of(data["versions"], MOST_VERSIONS))
    for names in ([link.id for link in (*numbers, *figures)], [link.name for link in numbers], [link.name for link in figures]):
        if len(set(names)) != len(names):
            refuse()
    if [version.number for version in versions] != list(range(1, len(versions) + 1)):
        refuse()
    return Paper(
        one_of(data["source"], SOURCES), text(data["main"], 1000), text(data["zip_name"], 300), numbers, figures, versions,
        tuple(word(item, LINK_NAME) for item in list_of(data["removed"], MOST_LINKS)),
        tuple(word(item, SHA256) for item in list_of(data["written"], MOST_WRITTEN)),
    )


def read_decimals(value: Any) -> int:
    return _whole(value, MOST_DECIMALS)


def _whole(value: Any, most: int) -> int:
    if type(value) is not int or not 0 <= value <= most:
        refuse()
    return value


def _number_link(value: Any) -> NumberLink:
    data = parts(value, NumberLink)
    return NumberLink(word(data["id"], ID), word(data["name"], LINK_NAME), word(data["report"], ID), text(data["result"], 2000), read_decimals(data["decimals"]))


def _figure_link(value: Any) -> FigureLink:
    data = parts(value, FigureLink)
    return FigureLink(word(data["id"], ID), word(text(data["name"], 80), FILE_NAME), word(data["figure"], ID))


def _version(value: Any) -> PaperVersion:
    data = parts(value, PaperVersion)
    tables = data["tables"]
    if not isinstance(tables, dict):
        refuse()
    return PaperVersion(
        _whole(data["number"], MOST_VERSIONS), text(data["saved"], 40), text(data["note"], LONGEST_NOTE), _whole(data["back_to"], MOST_VERSIONS),
        _whole(data["numbers_changed"], MOST_LINKS), _whole(data["figures_changed"], MOST_LINKS),
        tuple(_paper_number(item) for item in list_of(data["numbers"], MOST_LINKS)), tuple(_paper_figure(item) for item in list_of(data["figures"], MOST_LINKS)),
        {word(table, ID): word(state, SHA256) for table, state in tables.items()},
    )


WRITTEN = re.compile(r"(?:[=<] )?−?\d{1,400}(?:\.\d{1,10})?")


def _paper_number(value: Any) -> PaperNumber:
    data = parts(value, PaperNumber)
    # The text goes into the paper, so nothing but a number may come from a project of a stranger.
    return PaperNumber(word(data["link"], ID), number(data["value"]), read_decimals(data["decimals"]), word(data["text"], WRITTEN), text(data["what"], 2000), word(data["settings"], SHA256))


def _paper_figure(value: Any) -> PaperFigure:
    data = parts(value, PaperFigure)
    return PaperFigure(word(data["link"], ID), word(data["look"], SHA256), word(data["settings"], SHA256), word(data["file"], ID))
