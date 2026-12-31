"""What every file reader hands over: rows of plain text cells, a piece at a time."""
from collections.abc import Callable
from dataclasses import dataclass

import polars as pl

FILE_ROW = "file_row"
MAX_COLUMNS = 16_384  # The same limit as Excel.
MAX_CELLS = 4_000_000  # In one piece, so a strange file cannot fill the memory.
SAMPLE_ROWS = 1_000

PROBLEM_CELLS = {FILE_ROW: pl.Int64, "column": pl.String, "text": pl.String, "reason": pl.String}
TOO_MANY_CELLS = "This row has more cells than the table has columns"

Cancelled = Callable[[], bool]


def column_id(index: int) -> str:
    return f"c{index + 1}"


@dataclass(frozen=True)
class Piece:
    """Some rows of a file. `problems` lists cells that the reader itself could not use."""

    cells: pl.DataFrame  # FILE_ROW, then c1, c2, ... as text
    problems: pl.DataFrame  # PROBLEM_CELLS
    done: float  # How much of the file is read, from 0 to 1


def make_piece(rows: list[list[str | None]], file_rows: list[int], width: int, problems: list[tuple], done: float) -> Piece:
    """Builds a piece from Python rows. Cells past the last column become problems, so they are never lost silently."""
    problems = list(problems)
    columns: list[list[str | None]] = [[] for _ in range(width)]
    for row, number in zip(rows, file_rows, strict=True):
        extra = [cell.strip() for cell in row[width:] if cell and cell.strip()]
        if extra:
            problems.append((number, "", " ; ".join(extra), TOO_MANY_CELLS))
        for i, column in enumerate(columns):
            column.append(row[i] if i < len(row) else None)
    cells = pl.DataFrame(
        {FILE_ROW: file_rows} | {column_id(i): column for i, column in enumerate(columns)},
        schema={FILE_ROW: pl.Int64} | {column_id(i): pl.String for i in range(width)},
    )
    return Piece(cells, pl.DataFrame(problems, schema=PROBLEM_CELLS, orient="row"), done)
