"""The results of an analysis as one table, with a row for each dataset: to copy, to save as CSV, or as a new sheet."""
import csv
import io
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .csv_files import BOM, cell_text, date_text, heading
from .importing import import_files
from .problems import Problem
from .project import Project
from .records import safe_name
from .source_rows import Cancelled


@dataclass(frozen=True)
class ResultColumn:
    name: str
    unit: str = ""
    role: str = "Y"
    kind: str = "number"


@dataclass(frozen=True)
class ResultTable:
    columns: list[ResultColumn]
    rows: list[list[str]]  # Numbers with all digits. Empty where there is no result.

    def text(self, separator: str) -> str:
        out = io.StringIO()
        writer = csv.writer(out, delimiter=separator, lineterminator="\r\n")
        writer.writerow([heading(column.name, column.unit) for column in self.columns])
        writer.writerows(self.rows)
        return out.getvalue()

    def write(self, path: Path, separator: str = ",") -> int:
        path.write_bytes((BOM + self.text(separator)).encode())
        return len(self.rows)


ERRORS = ("SD", "SE", "95 % ±")
# For each kind of analysis: the name of a number for the user, its name in the result, and which unit it has.
NUMBERS = {
    "statistics": (
        ("Mean", "mean", "y"), ("SD", "sd", "y"), ("SE", "se", "y"), ("95 % ±", "ci95", "y"), ("N", "count", ""),
        ("Smallest", "min", "y"), ("Q1", "q1", "y"), ("Median", "median", "y"), ("Q3", "q3", "y"), ("Largest", "max", "y"),
    ),
    "line": (
        ("Slope", "slope", "slope"), ("Slope SE", "slope_se", "slope"), ("Slope 95 % ±", "slope_ci95", "slope"),
        ("Intercept", "intercept", "y"), ("Intercept SE", "intercept_se", "y"), ("Intercept 95 % ±", "intercept_ci95", "y"),
        ("N", "count", ""), ("Residual SD", "residual_sd", "y"), ("R²", "r2", ""), ("Adjusted R²", "adjusted_r2", ""), ("From X", "x_low", "x"), ("To X", "x_high", "x"),
    ),
    "area": (("Area", "area", "area"), ("From X", "x_from", "x"), ("To X", "x_to", "x"), ("N", "count", "")),
    "highest": (("Highest", "y", "y"), ("At X", "x", "x"), ("Row", "row", ""), ("Same value", "same", ""), ("Point before", "before", "y"), ("Point after", "after", "y"), ("N", "count", "")),
}


def result_table(result: dict[str, Any], group: ResultColumn | None) -> ResultTable:
    """`group` describes the group column, if there is one."""
    datasets = result["datasets"]
    if not any(dataset["numbers"] for dataset in datasets):
        raise Problem("This report has no results yet. The message in the report says why.")
    units = datasets[0]["units"]
    columns, wanted = [group or ResultColumn("Dataset", role="Label", kind="text")], NUMBERS[result["kind"]]
    for name, _, unit in wanted:
        is_date = name == "At X" and datasets[0]["x_kind"] == "date"
        role = "Y error" if name.endswith(ERRORS) and name != "Residual SD" else "Y"
        columns.append(ResultColumn(name, units.get(unit, ""), "X" if is_date else role, "date" if is_date else "number"))
    rows = []
    for dataset in datasets:
        numbers = dataset["numbers"] or {}
        values = [date_text(numbers[key]) if column.kind == "date" and numbers else cell_text(numbers.get(key)) for column, (_, key, _) in zip(columns[1:], wanted, strict=True)]
        rows.append([dataset["name"], *values, str(len(dataset["excluded"]))])
    return ResultTable([*columns, ResultColumn("Excluded")], rows)


def import_results(project: Project, table: ResultTable, name: str, cancelled: Cancelled) -> str:
    """Returns the ID of the new sheet."""
    folder = project.new_staging()
    try:
        path = folder / safe_name(f"{name} results.csv")
        table.write(path)
        plans = {str(place): {"name": column.name, "unit": column.unit, "role": column.role, "kind": column.kind, "use": True} for place, column in enumerate(table.columns)}
        choices = {"encoding": "UTF-8", "separator": "comma", "decimal": "point", "names_row": 1, "units": "brackets", "first_row": 2, "missing": [], "columns": plans, "table_name": f"{name} results"}
        return import_files(project, [{"path": str(path), "tables": [choices]}], lambda _: None, cancelled)[0]
    finally:
        shutil.rmtree(folder, ignore_errors=True)
