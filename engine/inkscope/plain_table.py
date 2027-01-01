"""A table of results as text, for the clipboard or a CSV file."""
import csv
import io
from dataclasses import dataclass
from pathlib import Path

from .csv_files import BOM, heading


@dataclass(frozen=True)
class ResultColumn:
    name: str
    unit: str = ""
    role: str = "Y"
    kind: str = "number"
    key: str = ""  # Names the result for the paper, also after the text changed. Empty if it cannot be linked.


@dataclass(frozen=True)
class ResultTable:
    columns: list[ResultColumn]
    rows: list[list[str]]  # Numbers with all digits. Empty where there is no result.
    kind: str = ""
    keys: tuple[str, ...] = ()  # One for each row, which stays the same when the numbers change

    def text(self, separator: str) -> str:
        out = io.StringIO()
        writer = csv.writer(out, delimiter=separator, lineterminator="\r\n")
        writer.writerow([heading(column.name, column.unit) for column in self.columns])
        writer.writerows(self.rows)
        return out.getvalue()


def text_of(tables: list[ResultTable], separator: str) -> str:
    """One table below the other, with an empty line between them"""
    return "\r\n".join(table.text(separator) for table in tables)


def write_tables(path: Path, tables: list[ResultTable], separator: str = ",") -> int:
    path.write_bytes((BOM + text_of(tables, separator)).encode())
    return sum(len(table.rows) for table in tables)
