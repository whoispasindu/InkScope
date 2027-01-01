"""The results of an analysis as one table: to copy, to save as CSV, or as a new sheet.

It has a row for each dataset. Peaks have a row for each peak, and a smooth curve has one for each point.
"""
import csv
import io
import shutil
from dataclasses import dataclass
from itertools import zip_longest
from pathlib import Path
from typing import Any

from .analysis_data import check, datasets
from .analysis_records import AnalysisSettings
from .analysis_run import run_analysis
from .csv_files import BOM, cell_text, date_text, heading
from .importing import import_files
from .problems import Problem
from .project import Project
from .records import safe_name
from .signal_report import signal_of
from .source_rows import Cancelled
from .worksheet import Worksheet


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


def result_table(sheet: Worksheet, settings: AnalysisSettings, cancelled: Cancelled) -> ResultTable:
    if settings.kind == "smooth":
        return _new_curves(sheet, settings, cancelled)
    found = run_analysis(sheet, settings, cancelled)["datasets"]
    if not any(dataset["numbers"] for dataset in found):
        raise Problem("This report has no results yet. The message in the report says why.")
    column = sheet.columns.get(settings.group)
    first = ResultColumn(column.name, column.unit, "X" if column.kind == "number" else "Label", column.kind) if column else ResultColumn("Dataset", role="Label", kind="text")
    return {"curve": _parameters, "peaks": _peaks}.get(settings.kind, _numbers)(settings.kind, first, found)


def _numbers(kind: str, first: ResultColumn, datasets: list[dict[str, Any]]) -> ResultTable:
    units = datasets[0]["units"]
    columns, wanted = [first], NUMBERS[kind]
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


def _parameters(_: str, first: ResultColumn, datasets: list[dict[str, Any]]) -> ResultTable:
    """All datasets have the same function, so also the same parameters."""
    columns, best = [first], next(dataset for dataset in datasets if dataset["numbers"])
    for one in best["more"]["parameters"]:
        columns += [ResultColumn(one["name"], one["unit"]), *(ResultColumn(f"{one['name']} {error}", one["unit"], "Y error") for error in ERRORS[1:])]
    quality = (("R²", "r2", ""), ("Adjusted R²", "adjusted_r2", ""), ("Residual SD", "residual_sd", "y"), ("N", "count", ""), ("From X", "x_low", "x"), ("To X", "x_high", "x"))
    columns += [ResultColumn(name, datasets[0]["units"].get(unit, "")) for name, _, unit in quality] + [ResultColumn("Excluded")]
    rows = []
    for dataset in datasets:
        numbers, parameters = dataset["numbers"], dataset["more"]["parameters"] if dataset["numbers"] else best["more"]["parameters"]
        values = [one[key] if numbers else None for one in parameters for key in ("value", "se", "ci95")]
        rows.append([dataset["name"], *map(cell_text, [*values, *((numbers or {}).get(key) for _, key, _ in quality)]), str(len(dataset["excluded"]))])
    return ResultTable(columns, rows)


def _peaks(_: str, first: ResultColumn, datasets: list[dict[str, Any]]) -> ResultTable:
    units = datasets[0]["units"]
    with_peaks = [dataset for dataset in datasets if dataset["numbers"]]
    has_errors = any(peak["errors"] for dataset in with_peaks for peak in dataset["more"]["peaks"])
    columns, wanted = [first, ResultColumn("Peak")], (("Position", "x", "x"), ("Height", "height", "y"), ("Width", "width", "x"), ("Area", "area", "area"))
    for name, key, unit in wanted:
        columns.append(ResultColumn(name, units[unit], "X" if key == "x" else "Y"))
        if has_errors:
            columns.append(ResultColumn(f"{name} SE", units[unit], "Y error"))
    rows = []
    for dataset in with_peaks:
        for number, peak in enumerate(dataset["more"]["peaks"], 1):
            cells = [[peak[key], (peak["errors"] or {}).get(key)] if has_errors else [peak[key]] for _, key, _ in wanted]
            rows.append([dataset["name"], str(number), *(cell_text(cell) for some in cells for cell in some), cell_text(peak["share"])])
    return ResultTable([*columns, ResultColumn("Share", "%")], rows)


def _new_curves(sheet: Worksheet, settings: AnalysisSettings, cancelled: Cancelled) -> ResultTable:
    """For each curve its X, the measured values, the baseline and the new curve, with all points"""
    columns: list[ResultColumn] = []
    values: list[list[str]] = []
    for dataset in datasets(sheet, settings, cancelled):
        check(dataset)
        signal = signal_of(dataset)
        x, y = sheet.columns[dataset.x], sheet.columns[dataset.y]
        curves = [(x.name, x.unit, "X", signal.points.x), (dataset.name, y.unit, "Y", signal.points.y)]
        if signal.baseline is not None:
            curves.append((f"{dataset.name}, baseline", y.unit, "Y", signal.baseline))
        curves.append((f"{dataset.name}, new curve", y.unit, "Y", signal.new))
        columns += [ResultColumn(name, unit, role) for name, unit, role, _ in curves]
        values += [[cell_text(value) for value in curve.tolist()] for *_, curve in curves]
    return ResultTable(columns, [list(row) for row in zip_longest(*values, fillvalue="")])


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
