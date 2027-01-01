"""What a project remembers about its tables and files, and the checks for records written by a stranger."""
import re
from dataclasses import asdict, dataclass, field, fields
from typing import Any

from .analysis_records import AnalysisRecord, read_analysis
from .checked_values import MOST_DECIMALS
from .figure_records import FigureRecord, read_figure
from .formulas import read_formula
from .graph_records import BoxSettings, GraphRecord, MarkSettings, read_graph
from .ids import COLUMN_ID, ID
from .problems import Problem

DAMAGED = "This project is damaged: "
SHA256 = re.compile(r"[0-9a-f]{64}")
BAD_IN_NAMES = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
RESERVED = re.compile(r"(con|prn|aux|nul|com\d|lpt\d)(\..*)?", re.IGNORECASE)
MAX_TEXT = 100_000
MAX_ADDED_ROWS = 5_000_000  # Rows that were typed or pasted below the imported ones
MOST_EXCLUDED = 10_000  # Values of one table
LONGEST_REASON = 200


def safe_name(name: str) -> str:
    """A file name that works on Windows, Mac and Linux and never points to another folder."""
    name = BAD_IN_NAMES.sub("_", name).strip().rstrip(". ")
    if len(name.encode()) > 150:
        stem, dot, end = name.rpartition(".")
        end = dot + end if dot and len(end) <= 10 else ""
        name = (stem if end else name).encode()[: 150 - len(end)].decode(errors="ignore").rstrip(". ") + end
    if not name.strip("."):
        return "file"
    return "_" + name if RESERVED.fullmatch(name) else name


@dataclass(frozen=True)
class ColumnRecord:
    id: str
    kind: str
    name: str
    unit: str = ""
    role: str = "Y"
    comment: str = ""
    decimals: int = -1  # -1 shows as many as needed
    formula: str = ""  # With column IDs, see formulas.py
    stored: bool = True  # False for a column that was added in the worksheet


@dataclass(frozen=True)
class Exclusion:
    """A value that no calculation uses. It stays in the table."""

    column: str
    row: int  # The row ID
    reason: str


@dataclass(frozen=True)
class TableRecord:
    id: str
    name: str
    source: str
    columns: tuple[ColumnRecord, ...]
    part_rows: tuple[int, ...]
    rejected: int
    next_row_id: int  # IDs are never used twice, also after rows are deleted.
    empty_rows: int = 0
    changed: dict[str, int] = field(default_factory=dict)
    left_out: dict[str, int] = field(default_factory=dict)
    imported_with: dict[str, Any] = field(default_factory=dict)
    edits: str = ""  # The ID of a file in data/edits with the changed cells
    exclusions: tuple[Exclusion, ...] = ()

    @property
    def rows(self) -> int:
        return self.next_row_id - 1

    @property
    def imported_rows(self) -> int:
        return sum(self.part_rows)


@dataclass(frozen=True)
class SourceRecord:
    id: str
    name: str
    keep: str  # "copy" or "link"
    size: int
    sha256: str
    modified: int  # Nanoseconds, only to notice quickly that a linked file changed
    path: str = ""  # Only for a link


@dataclass(frozen=True)
class ProjectState:
    tables: tuple[TableRecord, ...] = ()
    sources: tuple[SourceRecord, ...] = ()
    graphs: tuple[GraphRecord, ...] = ()
    figures: tuple[FigureRecord, ...] = ()
    analyses: tuple[AnalysisRecord, ...] = ()
    library: str = ""  # The ID of a file in data/library with the references

    def to_json(self) -> dict[str, Any]:
        return asdict(self)

    @staticmethod
    def from_json(value: Any) -> "ProjectState":
        """Refuses anything that InkScope could not have written itself."""
        data = _object(value, "the list of tables")
        sources = tuple(_source(item) for item in _list(data, "sources"))
        tables = tuple(read_table(item) for item in _list(data, "tables"))
        _check(len({item.id for item in sources}) == len(sources), "two files have the same ID")
        _check(len({item.id for item in tables}) == len(tables), "two tables have the same ID")
        _check({table.source for table in tables} <= {item.id for item in sources}, "a table has no original file")
        graphs = tuple(_graph(item) for item in _list(data, "graphs")) if "graphs" in data else ()  # Format 1 had no graphs.
        _check(len({item.id for item in graphs}) == len(graphs), "two graphs have the same ID")
        _check({graph.settings.table for graph in graphs} <= {item.id for item in tables}, "a graph has no table")
        by_id = {graph.id: graph for graph in graphs}
        figures = tuple(_figure(item, by_id) for item in _list(data, "figures")) if "figures" in data else ()  # Format 2 had no figures.
        _check(len({item.id for item in figures}) == len(figures), "two pages have the same ID")
        analyses = tuple(_analysis(item) for item in _list(data, "analyses")) if "analyses" in data else ()  # Format 3 had no analyses.
        _check(len({item.id for item in analyses}) == len(analyses), "two analyses have the same ID")
        _check({analysis.settings.table for analysis in analyses} <= {item.id for item in tables}, "an analysis has no table")
        _check({fit for graph in graphs for fit in graph.settings.fits} <= {item.id for item in analyses}, "a graph has a line without an analysis")
        library = text(data, "library") if "library" in data else ""  # Format 6 had no references.
        _check(not library or ID.fullmatch(library) is not None, "“library” cannot be read")
        return ProjectState(tables, sources, graphs, figures, analyses, library)


def _check(good: bool, what: str) -> None:
    if not good:
        raise Problem(DAMAGED + what + ".")


def _object(value: Any, what: str) -> dict[str, Any]:
    _check(isinstance(value, dict), f"{what} cannot be read")
    return value


def _list(data: dict[str, Any], key: str) -> list[Any]:
    value = data.get(key)
    _check(isinstance(value, list) and len(value) <= 1_000_000, f"“{key}” cannot be read")
    return value


def text(data: dict[str, Any], key: str, pattern: re.Pattern | None = None) -> str:
    value = data.get(key)
    _check(isinstance(value, str) and len(value) <= MAX_TEXT and (pattern is None or pattern.fullmatch(value) is not None), f"“{key}” cannot be read")
    return value


def whole(data: dict[str, Any], key: str) -> int:
    value = data.get(key)
    _check(type(value) is int and 0 <= value < 2**63, f"“{key}” cannot be read")
    return value


def _counts(data: dict[str, Any], key: str) -> dict[str, int]:
    value = _object(data.get(key), f"“{key}”")
    return {name: whole(value, name) for name in value}


def _known(cls: type, data: dict[str, Any]) -> None:
    _check(set(data) == {item.name for item in fields(cls)}, "it has unknown or missing parts")


def _source(value: Any) -> SourceRecord:
    data = _object(value, "a file")
    _known(SourceRecord, data)
    _check(data["keep"] in ("copy", "link"), "a file is neither a copy nor a link")
    name = text(data, "name")
    _check(data["keep"] == "link" or safe_name(name) == name, "a file name is not safe")
    return SourceRecord(text(data, "id", ID), name, data["keep"], whole(data, "size"), text(data, "sha256", SHA256), whole(data, "modified"), text(data, "path"))


NO_GROUPS = {"second": "", "boxes": asdict(BoxSettings()), "marks": asdict(MarkSettings())}


def _graph(value: Any) -> GraphRecord:
    data = _object(value, "a graph")
    if isinstance(data.get("settings"), dict):
        data = data | {"settings": {"excluded": True, "fits": []} | NO_GROUPS | data["settings"]}  # Format 3 had neither, and format 5 had no box plots.
    try:
        return read_graph(data)
    except Problem as problem:
        raise Problem(DAMAGED + "a graph cannot be read.") from problem


def _analysis(value: Any) -> AnalysisRecord:
    try:
        return read_analysis(value)
    except Problem as problem:
        raise Problem(DAMAGED + "an analysis cannot be read.") from problem


def _figure(value: Any, graphs: dict[str, GraphRecord]) -> FigureRecord:
    try:
        return read_figure(value, graphs)
    except Problem as problem:
        raise Problem(DAMAGED + "a page with several graphs cannot be read.") from problem


def read_table(value: Any) -> TableRecord:
    data = {"exclusions": []} | _object(value, "a table")  # Format 3 had no exclusions.
    _known(TableRecord, data)
    columns = []
    for item in _list(data, "columns"):
        column = _object(item, "a column")
        _known(ColumnRecord, column)
        _check(column["kind"] in ("number", "text", "date"), "a column has an unknown type")
        columns.append(_column(column, columns))
    _check(len({column.id for column in columns}) == len(columns), "two columns have the same ID")
    part_rows = tuple(whole({"rows": rows}, "rows") for rows in _list(data, "part_rows"))
    _check(0 < whole(data, "next_row_id") - sum(part_rows) <= MAX_ADDED_ROWS + 1, "its row IDs cannot be right")
    edits = text(data, "edits")
    _check(not edits or ID.fullmatch(edits) is not None, "“edits” cannot be read")
    return TableRecord(
        text(data, "id", ID), text(data, "name"), text(data, "source", ID), tuple(columns), part_rows,
        whole(data, "rejected"), data["next_row_id"], whole(data, "empty_rows"), _counts(data, "changed"), _counts(data, "left_out"),
        _object(data["imported_with"], "the import settings"), edits, _exclusions(data, columns),
    )


def _exclusions(data: dict[str, Any], columns: list[ColumnRecord]) -> tuple[Exclusion, ...]:
    numbers, found = {column.id for column in columns if column.kind == "number"}, []
    for item in _list(data, "exclusions"):
        one = _object(item, "an excluded value")
        _known(Exclusion, one)
        _check(one["column"] in numbers and 1 <= whole(one, "row") < data["next_row_id"], "an excluded value is not in the table")
        _check(0 < len(text(one, "reason")) <= LONGEST_REASON, "the reason of an excluded value cannot be read")
        found.append(Exclusion(one["column"], one["row"], one["reason"]))
    _check(len({(one.column, one.row) for one in found}) == len(found) <= MOST_EXCLUDED, "its excluded values cannot be right")
    return tuple(found)


def _column(data: dict[str, Any], left: list[ColumnRecord]) -> ColumnRecord:
    """`left` are the columns before this one, because a formula can use only those."""
    column = ColumnRecord(
        text(data, "id", COLUMN_ID), data["kind"], *(text(data, key) for key in ("name", "unit", "role", "comment")),
        data["decimals"], text(data, "formula"), data["stored"],
    )
    _check(type(column.decimals) is int and -1 <= column.decimals <= MOST_DECIMALS, "“decimals” cannot be read")
    _check(type(column.stored) is bool, "“stored” cannot be read")
    if column.formula:
        _check(not column.stored and column.kind == "number", "a calculated column cannot be right")
        read_formula(column.formula, left, stored=True)
    return column
