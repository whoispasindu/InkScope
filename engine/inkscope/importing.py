"""Shows what an import will give, and imports files into a project. Both use the same steps, so they always agree."""
import shutil
import time
from collections.abc import Callable, Iterator
from dataclasses import asdict, dataclass, fields, replace
from pathlib import Path
from typing import Any

from . import excel_file, text_file
from .cells import convert
from .columns import ROLES, ColumnPlan, Layout, detect_layout, plan_columns
from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .project import Project, add_to_state, move_into_place
from .records import ColumnRecord, ProjectState, TableRecord, new_id
from .source_rows import MAX_COLUMNS, SAMPLE_ROWS, Cancelled, Piece, make_piece
from .sources import keep_original
from .table_store import POLARS_TYPES, StoredColumn, TableWriter

EXCEL_ENDINGS = (".xlsx", ".xlsm")
PROGRESS_SECONDS = 0.1
SHOWN_PROBLEMS = 200
SHOWN_CELLS = 100_000

Progress = Callable[[dict[str, Any]], None]


@dataclass(frozen=True)
class TextSource:
    path: Path
    form: text_file.TextFormat

    @property
    def decimal(self) -> str:
        return self.form.decimal

    @property
    def top_row(self) -> int:
        return 1

    def sample(self) -> list[list[str]]:
        return text_file.read_sample(self.path, self.form)

    def pieces(self, first_row: int, width: int, cancelled: Cancelled) -> Iterator[Piece]:
        return text_file.read_pieces(self.path, self.form, first_row, width, cancelled)

    def settings(self) -> dict[str, Any]:
        return asdict(self.form)


@dataclass(frozen=True)
class ExcelSource:
    path: Path
    sheet: str
    range: str = ""
    decimal: str = "point"

    @property
    def top_row(self) -> int:
        return excel_file.parse_range(self.range).first_row

    def sample(self) -> list[list[str]]:
        return excel_file.read_sample(self.path, self.sheet, excel_file.parse_range(self.range))

    def pieces(self, first_row: int, width: int, cancelled: Cancelled) -> Iterator[Piece]:
        return excel_file.read_pieces(self.path, self.sheet, excel_file.parse_range(self.range), first_row, width, cancelled)

    def settings(self) -> dict[str, Any]:
        return {"sheet": self.sheet, "range": self.range}


@dataclass(frozen=True)
class Prepared:
    source: TextSource | ExcelSource
    layout: Layout
    plans: list[ColumnPlan]
    sample: list[list[str]]

    def settings(self) -> dict[str, Any]:
        return self.source.settings() | asdict(self.layout) | {"missing": list(self.layout.missing)}


def is_excel(path: Path) -> bool:
    return path.suffix.lower() in EXCEL_ENDINGS


def list_sheets(path: Path) -> list[str]:
    """The sheets of an Excel file. Other files have none."""
    return excel_file.list_sheets(path) if is_excel(path) else []


def prepare(path: Path, choices: dict[str, Any]) -> Prepared:
    """Detects everything that the user has not chosen. `choices` can hold any setting, and `columns` by position."""
    if not path.is_file():
        raise Problem(f"“{path.name}” is not there any more.")
    source = _source(path, choices)
    rows = source.sample()
    if not rows:
        raise Problem("This file is empty.")
    layout = _with(detect_layout(rows, source.decimal), choices)
    plans = plan_columns(rows, layout, source.decimal)
    if len(plans) > MAX_COLUMNS:
        raise Problem(f"A table can have at most {MAX_COLUMNS:,} columns.")
    for position, chosen in _dict(choices.get("columns", {})).items():
        if not str(position).isdigit() or int(position) >= len(plans):
            raise Problem("A chosen column is not in this file any more.")
        plans[int(position)] = _with(plans[int(position)], _dict(chosen), ("name", "unit", "kind", "role", "use", "date_order"))
    for plan in plans:
        if plan.kind not in POLARS_TYPES or plan.role not in ROLES:
            raise Problem("A column has an unknown type or role.")
    return Prepared(source, layout, plans, rows)


def preview(path: Path, choices: dict[str, Any]) -> dict[str, Any]:
    """What the first 1,000 rows give with these choices."""
    ready = prepare(path, choices)
    body = ready.sample[ready.layout.first_row - 1 :]
    first = ready.source.top_row + ready.layout.first_row - 1
    piece = make_piece(body, list(range(first, first + len(body))), len(ready.plans), [], 1.0)
    result = convert(piece, ready.plans, ready.layout.missing, ready.source.decimal, 1)
    wrong = dict(result.rejected.group_by("column").len().iter_rows())
    return {
        "settings": ready.settings(),
        "columns": [
            asdict(plan) | {"id": plan.id, "missing": result.missing.get(plan.id, 0), "rejected": wrong.get(plan.id, 0)}
            for plan in ready.plans
        ],
        "rows": ready.sample[: max(20, SHOWN_CELLS // len(ready.plans))],
        "problems": result.rejected.head(SHOWN_PROBLEMS).to_dicts(),
        "problem_count": result.rejected.height,
        "empty_rows": result.empty_rows,
        "changed": result.changed,
        "whole_file": len(ready.sample) < SAMPLE_ROWS,
    }


def import_files(project: Project, requests: list[dict[str, Any]], progress: Progress, cancelled: Cancelled) -> list[str]:
    """Imports all files or none. Returns the IDs of the new tables."""
    if not requests:
        raise Problem("Choose at least one file.")
    staging = project.new_staging()
    try:
        added = ProjectState()
        for number, request in enumerate(requests):
            def report(done: float, rows: int, step: str = "table", position: int = number) -> None:
                progress({"file": position, "files": len(requests), "step": step, "done": min(1.0, done), "rows": rows})

            path = Path(request["path"])
            source, file = keep_original(path, request.get("keep", "copy"), staging, cancelled, lambda done: report(done, 0, "original"))
            tables = []
            for choices in request.get("tables") or [{}]:
                ready = prepare(file, choices)
                table = _import_table(ready, staging, report, cancelled)
                name = str(choices.get("table_name") or choices.get("sheet") or path.stem)
                tables.append(replace(table, source=source.id, name=name[:200]))
            added = add_to_state(added, ProjectState(tuple(tables), (source,)))
        if cancelled():
            raise StoppedByUser
        move_into_place(staging, project, added)
        state = add_to_state(project.state, added)
        project.save(state)
        return [table.id for table in added.tables]
    finally:
        shutil.rmtree(staging, ignore_errors=True)


def _import_table(ready: Prepared, staging: Path, report: Callable[..., None], cancelled: Cancelled) -> TableRecord:
    used = [plan for plan in ready.plans if plan.use]
    if not used:
        raise Problem("Choose at least one column to import.")
    table_id = new_id()
    writer = TableWriter(staging / table_id, tuple(StoredColumn(plan.id, plan.kind) for plan in used))
    next_id, empty, changed, left_out, last = 1, 0, {}, {}, 0.0
    for piece in ready.source.pieces(ready.layout.first_row, len(ready.plans), cancelled):
        result = convert(piece, ready.plans, ready.layout.missing, ready.source.decimal, next_id)
        writer.add(result.table)
        writer.add_rejected(result.rejected)
        next_id += result.table.height
        empty += result.empty_rows
        changed, left_out = _sum(changed, result.changed), _sum(left_out, result.left_out)
        if time.monotonic() - last > PROGRESS_SECONDS:
            report(piece.done, next_id - 1)
            last = time.monotonic()
    if next_id == 1:
        raise Problem("There are no rows with data below the first data row.")
    stored = writer.finish()
    report(1.0, stored.rows)
    columns = tuple(ColumnRecord(plan.id, plan.kind, plan.name, plan.unit, plan.role) for plan in used)
    return TableRecord(table_id, "", "", columns, stored.part_rows, stored.rejected, next_id, empty, changed, left_out, ready.settings())


def _source(path: Path, choices: dict[str, Any]) -> TextSource | ExcelSource:
    if not is_excel(path):
        return TextSource(path, _with(text_file.detect_format(path, choices.get("encoding")), choices))
    sheet = choices.get("sheet") or excel_file.list_sheets(path)[0]
    return ExcelSource(path, str(sheet), str(choices.get("range") or ""))


def _dict(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise Problem("The import settings cannot be read.")
    return value


def _with(settings: Any, choices: dict[str, Any], names: tuple[str, ...] | None = None) -> Any:
    """The detected settings with the user's own choices. Each choice must have the right type."""
    chosen = {}
    for item in fields(settings):
        if item.name not in choices or names is not None and item.name not in names:
            continue
        value, now = choices[item.name], getattr(settings, item.name)
        if item.name == "missing":
            value = tuple(str(marker).strip() for marker in value) if isinstance(value, (list, tuple)) else None
        elif item.name == "names_row":
            value = value if value is None or type(value) is int else False
        if value is False and item.name == "names_row" or item.name != "names_row" and type(value) is not type(now):
            raise Problem("The import settings cannot be read.")
        chosen[item.name] = value
    return replace(settings, **chosen)


def _sum(one: dict[str, int], two: dict[str, int]) -> dict[str, int]:
    return {name: one.get(name, 0) + two.get(name, 0) for name in one | two}
