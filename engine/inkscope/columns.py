"""Finds the names, units and types of the columns in the first rows of a file."""
import re
from dataclasses import dataclass, field

from .cells import DEFAULT_MISSING, is_date, is_number, keeps_digits
from .problems import Problem
from .source_rows import SAMPLE_ROWS, column_id

ROLES = ("X", "Y", "Y error", "Label")
UNIT_PLACES = ("brackets", "next", "none")
IN_BRACKETS = re.compile(r"\s*[\[(]([^\])]*)[\])]")
ERROR_WORDS = frozenset({"sd", "se", "sem", "std", "stdev", "err", "error", "uncertainty"})
WORD_SPLIT = re.compile(r"[\s_.\-]+")
COMMENT_MARKS = "#%';! \t\ufeff"
KNOWN_UNITS = set(
    "s ms µs us ns min h d m cm mm µm um nm km g mg µg ug kg l ml µl mol mmol mol/l mmol/l m/s m/s^2 rad deg ° °c c k n kn mn pa kpa mpa gpa bar "
    "v mv kv a ma µa ua w kw mw j kj mj ev kev hz khz mhz ghz t mt ohm ω % ppm ppb a.u. au arb.u. counts cps db 1/cm cm-1 cm^-1 1/s s-1 g/mol mm/min - 1".split()
)


@dataclass(frozen=True)
class Layout:
    """Where the parts of the table are. Rows count from 1, as in the file."""

    names_row: int | None = None
    units: str = "brackets"
    first_row: int = 1
    missing: tuple[str, ...] = DEFAULT_MISSING

    def __post_init__(self) -> None:
        if self.units not in UNIT_PLACES:
            raise Problem("Choose where the units are.")
        if not 1 <= self.first_row <= SAMPLE_ROWS:
            raise Problem(f"The first data row must be between 1 and {SAMPLE_ROWS:,}.")
        if self.names_row is not None and not 1 <= self.names_row < self.first_row:
            raise Problem("The row with the names must be above the first data row.")


@dataclass(frozen=True)
class ColumnPlan:
    """How one column of the file is imported."""

    index: int
    name: str
    unit: str = ""
    kind: str = "number"
    role: str = "Y"
    use: bool = True
    date_order: str = "ymd"
    looks_empty: bool = field(default=False, compare=False)

    @property
    def id(self) -> str:
        return column_id(self.index)


def column_letter(index: int) -> str:
    """0 is A, 25 is Z, 26 is AA."""
    letters = ""
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        letters = chr(65 + rest) + letters
    return letters


def detect_layout(rows: list[list[str]], decimal: str) -> Layout:
    """The data starts at the first row where at least 40% of the filled cells are numbers or dates."""
    first = next((i for i, row in enumerate(rows) if _looks_like_data(row, decimal)), None)
    if first is None:  # Only words, so the first row is most likely the names.
        first = 1 if len(rows) > 1 and _filled(rows[0]) else 0
    if first == 0:
        return Layout(None, "brackets", 1)
    units_below = first >= 2 and _is_units_row(rows[first - 1]) and len(_filled(rows[first - 2])) >= len(_filled(rows[first - 1]))
    return Layout(first - 1, "next", first + 1) if units_below else Layout(first, "brackets", first + 1)


def table_width(rows: list[list[str]], layout: Layout) -> int:
    names = rows[layout.names_row - 1] if layout.names_row and layout.names_row <= len(rows) else []
    named = max((i + 1 for i, cell in enumerate(names) if cell.strip()), default=0)
    return max(1, named, *(len(row) for row in rows[layout.first_row - 1 :]))


def plan_columns(rows: list[list[str]], layout: Layout, decimal: str) -> list[ColumnPlan]:
    """A sensible start for every column. The user can change each part."""
    width = table_width(rows, layout)
    names = _spread(_row(rows, layout.names_row), width)
    units = _row(rows, layout.names_row + 1) if layout.names_row and layout.units == "next" else []
    body, plans, first_x = rows[layout.first_row - 1 :], [], None
    for i in range(width):
        cells = [row[i].strip() if i < len(row) else "" for row in body]
        filled = [cell for cell in cells if cell and cell not in layout.missing]
        heading = _heading(names[i] if i < len(names) else "", is_first=i == 0)
        name, unit = _split_unit(heading) if layout.units == "brackets" else (heading, units[i].strip().strip("[]()") if i < len(units) else "")
        kind = _kind(filled, decimal)
        empty = not filled and not heading
        word = name.split(" ")[0]
        if kind != "number" and not (kind == "date" and first_x is None):
            role = "Label"
        elif first_x is None:
            role = "Label" if empty else "X"
        elif word and word == first_x:
            role = "X"
        elif plans and plans[-1].role == "Y" and _is_error_name(name):
            role = "Y error"
        else:
            role = "Y"
        if role == "X" and first_x is None:
            first_x = word or "\n"
        plans.append(ColumnPlan(i, name or f"Column {column_letter(i)}", unit, kind, role, not empty, "ymd", empty))
    return plans


def _is_error_name(name: str) -> bool:
    return any(part in ERROR_WORDS for part in WORD_SPLIT.split(name.lower()))


def _row(rows: list[list[str]], number: int | None) -> list[str]:
    return rows[number - 1] if number and number <= len(rows) else []


def _spread(names: list[str], width: int) -> list[str]:
    """Some instruments put tabs between the numbers but spaces between the names."""
    filled = _filled(names)
    parts = filled[0].split() if len(filled) == 1 else []
    return parts if width > 1 and len(parts) == width else names


def _filled(row: list[str]) -> list[str]:
    return [cell.strip() for cell in row if cell.strip()]


def _looks_like_data(row: list[str], decimal: str) -> bool:
    filled = _filled(row)
    return bool(filled) and sum(is_number(cell, decimal) or is_date(cell) for cell in filled) >= max(1, 0.4 * len(filled))


def _is_units_row(row: list[str]) -> bool:
    filled = _filled(row)
    return bool(filled) and all(re.fullmatch(r"[\[(].*[\])]", cell) or cell.lower() in KNOWN_UNITS for cell in filled)


def _heading(text: str, is_first: bool) -> str:
    """A names row can start with a comment mark, such as # or '."""
    text = text.strip()
    return " ".join((text.lstrip(COMMENT_MARKS) if is_first else text).split())


def _split_unit(heading: str) -> tuple[str, str]:
    """“Stress (MPa)” gives the name Stress and the unit MPa."""
    found = IN_BRACKETS.search(heading)
    if not found:
        return heading, ""
    return " ".join((heading[: found.start()] + " " + heading[found.end() :]).split()), found[1].strip()


def _kind(filled: list[str], decimal: str) -> str:
    if not filled:  # Text keeps whatever comes later in the file.
        return "text"
    if all(is_date(cell) for cell in filled):
        return "date"
    numbers = [cell for cell in filled if is_number(cell, decimal)]
    if len(numbers) < len(filled) - len(numbers):
        return "text"
    # Codes such as 007 and very long IDs would change if they became numbers.
    return "number" if all(keeps_digits(cell) for cell in numbers) else "text"
