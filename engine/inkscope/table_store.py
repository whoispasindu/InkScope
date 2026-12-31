"""Store a table on disk as Parquet parts with a block min/max overview."""

from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import polars as pl
import polars.selectors as cs

from .problems import Problem
from .safe_files import sync_file

ROW_ID = "row_id"
OVERVIEW_ROWS = 1024
ROWS_PER_GROUP = 250_000

POLARS_TYPES: dict[str, Any] = {
    "number": pl.Float64,
    "text": pl.String,
    "date": pl.Datetime("us"),
}

_OVERVIEW_KINDS = ("number", "date")
_OVERVIEW_FILE = "overview.parquet"
_COMPACT_AFTER = 256

REJECTED_TYPES: dict[str, Any] = {
    ROW_ID: pl.Int64,
    "column": pl.String,
    "file_row": pl.Int64,
    "text": pl.String,
    "reason": pl.String,
}

_PARQUET_ERRORS: tuple[type[BaseException], ...] = (
    pl.exceptions.PolarsError,
    OSError,
    ValueError,
    *(
        (pl.exceptions.PanicException,)
        if hasattr(pl.exceptions, "PanicException")
        else ()
    ),
)


@dataclass(frozen=True)
class StoredColumn:
    """One column definition in a stored table."""

    id: str
    kind: str

    def __post_init__(self) -> None:
        if self.kind not in POLARS_TYPES:
            raise ValueError(f"Unknown column kind: {self.kind!r}.")
        if not self.id or self.id == ROW_ID:
            raise ValueError(f"Invalid column id: {self.id!r}.")


@dataclass(frozen=True)
class StoredTable:
    """Metadata for a table stored as Parquet parts."""

    columns: tuple[StoredColumn, ...]
    part_rows: tuple[int, ...]
    rejected: int = 0

    @property
    def rows(self) -> int:
        """Total number of rows across all parts."""
        return sum(self.part_rows)


def _table_schema(columns: Sequence[StoredColumn]) -> dict[str, Any]:
    schema: dict[str, Any] = {ROW_ID: pl.Int64}
    for col in columns:
        schema[col.id] = POLARS_TYPES[col.kind]
    return schema


def _overview_schema(columns: Sequence[StoredColumn]) -> dict[str, Any]:
    schema: dict[str, Any] = {"block": pl.Int64}
    for col in columns:
        if col.kind in _OVERVIEW_KINDS:
            dtype = POLARS_TYPES[col.kind]
            schema[f"{col.id}_low"] = dtype
            schema[f"{col.id}_high"] = dtype
    return schema


def _part_path(folder: Path, index: int) -> Path:
    return folder / f"part-{index:05d}.parquet"


def _rejected_path(folder: Path, index: int) -> Path:
    return folder / f"rejected-{index:05d}.parquet"


def _rejected_paths(folder: Path) -> list[Path]:
    return sorted(folder.glob("rejected-*.parquet"))


def _expected_blocks(rows: int) -> int:
    return (rows + OVERVIEW_ROWS - 1) // OVERVIEW_ROWS if rows > 0 else 0


def _scan_parquet(source: Path | list[Path]) -> pl.LazyFrame:
    return pl.scan_parquet(source, glob=False, hive_partitioning=False)


def _collect(lf: pl.LazyFrame) -> pl.DataFrame:
    """A file can be damaged in the middle, which shows only when that part is read."""
    try:
        return lf.collect()
    except _PARQUET_ERRORS as error:
        raise Problem(
            "A part of this table is damaged and cannot be read."
        ) from error


def _parquet_row_count(lf: pl.LazyFrame) -> int:
    return int(_collect(lf.select(pl.len())).item())


def _write_part(frame: pl.DataFrame, path: Path) -> None:
    # Level 1 writes twice as fast as the default, and the files are only a little larger.
    frame.write_parquet(
        path,
        compression="zstd",
        compression_level=1,
        row_group_size=ROWS_PER_GROUP,
    )
    sync_file(path)


def _validate_schema(frame: pl.DataFrame, expected: dict[str, Any]) -> None:
    expected_names = list(expected.keys())
    if frame.columns != expected_names:
        raise ValueError(
            f"Expected columns {expected_names}, got {frame.columns}."
        )
    for name, expected_type in expected.items():
        actual_type = frame.schema[name]
        if actual_type != expected_type:
            raise ValueError(
                f"Column {name!r} has type {actual_type}, expected {expected_type}."
            )


def _validate_slice(start: int, count: int) -> None:
    if start < 0 or count < 0:
        raise ValueError("start and count must be non-negative.")


def _resolve_columns(
    table: StoredTable, columns: Sequence[str] | None
) -> list[str]:
    if columns is None:
        return [ROW_ID, *(col.id for col in table.columns)]
    known = {col.id for col in table.columns}
    selected = [ROW_ID]
    seen = {ROW_ID}
    for name in columns:
        if name == ROW_ID:
            continue
        if name not in known:
            raise ValueError(f"Unknown column id: {name!r}.")
        if name in seen:
            raise ValueError(f"Duplicate column id: {name!r}.")
        seen.add(name)
        selected.append(name)
    return selected


def _check_parquet_schema(
    filename: str, actual: pl.Schema, expected: dict[str, Any]
) -> None:
    expected_names = list(expected.keys())
    if list(actual.names()) != expected_names:
        raise Problem(
            f"The table file “{filename}” does not have the expected columns."
        )
    for name, expected_type in expected.items():
        if actual[name] != expected_type:
            raise Problem(
                f"Column “{name}” in “{filename}” does not have the expected type."
            )


def _inspect_parquet(path: Path, expected_schema: dict[str, Any]) -> int:
    if not path.is_file():
        raise Problem(f"The table file “{path.name}” is missing.")
    try:
        lf = _scan_parquet(path)
        schema = lf.collect_schema()
        row_count = _parquet_row_count(lf)
    except _PARQUET_ERRORS as error:
        raise Problem(
            f"The table file “{path.name}” is damaged and cannot be read."
        ) from error
    _check_parquet_schema(path.name, schema, expected_schema)
    return row_count


class TableWriter:
    """Write a table to disk piece by piece as Parquet parts and an overview."""

    def __init__(self, folder: Path, columns: Sequence[StoredColumn]) -> None:
        """Create a new table folder and prepare to write parts into it."""
        cols = tuple(columns)
        seen: set[str] = set()
        for col in cols:
            if not isinstance(col, StoredColumn):
                raise ValueError("columns must contain StoredColumn items.")
            if col.id in seen:
                raise ValueError(f"Duplicate column id: {col.id!r}.")
            seen.add(col.id)
        self._folder = Path(folder)
        self._folder.mkdir(parents=True, exist_ok=False)
        self._columns = cols
        self._schema = _table_schema(cols)
        self._overview_columns = tuple(
            col for col in cols if col.kind in _OVERVIEW_KINDS
        )
        self._part_rows: list[int] = []
        self._total_rows = 0
        self._rejected_parts = 0
        self._rejected_rows = 0
        self._overview_chunks: list[pl.DataFrame] = []
        self._finished = False

    def _require_open(self) -> None:
        if self._finished:
            raise RuntimeError("TableWriter is already finished.")

    def _part_overview(self, frame: pl.DataFrame, offset: int) -> pl.DataFrame:
        overview_ids = [col.id for col in self._overview_columns]
        blocks = (
            pl.int_range(offset, offset + frame.height, dtype=pl.Int64, eager=True)
            // OVERVIEW_ROWS
        ).alias("block")
        aggs: list[pl.Expr] = []
        for col in self._overview_columns:
            expr = (
                pl.col(col.id).fill_nan(None)
                if col.kind == "number"
                else pl.col(col.id)
            )
            aggs.append(expr.min().alias(f"{col.id}_low"))
            aggs.append(expr.max().alias(f"{col.id}_high"))
        return (
            frame.select(overview_ids)
            .with_columns(blocks)
            .group_by("block", maintain_order=True)
            .agg(aggs)
        )

    def _merge_overview(self, chunks: list[pl.DataFrame]) -> pl.DataFrame:
        combined = pl.concat(chunks, how="vertical")
        aggs = [
            expr
            for col in self._overview_columns
            for expr in (
                pl.col(f"{col.id}_low").min().alias(f"{col.id}_low"),
                pl.col(f"{col.id}_high").max().alias(f"{col.id}_high"),
            )
        ]
        return combined.group_by("block", maintain_order=True).agg(aggs)

    def _build_overview(self) -> pl.DataFrame:
        if self._total_rows == 0:
            return pl.DataFrame(schema=_overview_schema(self._columns))
        if not self._overview_columns:
            n_blocks = _expected_blocks(self._total_rows)
            return pl.DataFrame(
                {"block": pl.int_range(0, n_blocks, dtype=pl.Int64, eager=True)}
            )
        if len(self._overview_chunks) == 1:
            return self._overview_chunks[0]
        return self._merge_overview(self._overview_chunks)

    def add(self, frame: pl.DataFrame) -> None:
        """Write one piece of table rows and update the block overview."""
        self._require_open()
        _validate_schema(frame, self._schema)
        if frame.height == 0:
            return
        part_index = len(self._part_rows) + 1
        _write_part(frame, _part_path(self._folder, part_index))
        if self._overview_columns:
            self._overview_chunks.append(
                self._part_overview(frame, self._total_rows)
            )
            if len(self._overview_chunks) >= _COMPACT_AFTER:
                self._overview_chunks = [
                    self._merge_overview(self._overview_chunks)
                ]
        self._part_rows.append(frame.height)
        self._total_rows += frame.height

    def add_rejected(self, frame: pl.DataFrame) -> None:
        """Write one piece of rejected cells and add to the rejected count."""
        self._require_open()
        _validate_schema(frame, REJECTED_TYPES)
        if frame.height == 0:
            return
        self._rejected_parts += 1
        _write_part(frame, _rejected_path(self._folder, self._rejected_parts))
        self._rejected_rows += frame.height

    def finish(self) -> StoredTable:
        """Write the overview file and return the stored table metadata."""
        self._require_open()
        overview = self._build_overview()
        _write_part(overview, self._folder / _OVERVIEW_FILE)
        self._finished = True
        return StoredTable(
            columns=self._columns,
            part_rows=tuple(self._part_rows),
            rejected=self._rejected_rows,
        )


def read_rows(
    folder: Path,
    table: StoredTable,
    start: int,
    count: int,
    columns: Sequence[str] | None = None,
) -> pl.DataFrame:
    """Read a slice of rows by position, opening only the needed parts."""
    _validate_slice(start, count)
    selected = _resolve_columns(table, columns)
    full_schema = _table_schema(table.columns)
    empty_schema = {name: full_schema[name] for name in selected}
    if count == 0 or start >= table.rows:
        return pl.DataFrame(schema=empty_schema)

    folder_path = Path(folder)
    end = start + count
    chunks: list[pl.DataFrame] = []
    offset = 0
    for index, part_len in enumerate(table.part_rows, start=1):
        part_end = offset + part_len
        if part_end <= start:
            offset = part_end
            continue
        if offset >= end:
            break
        local_start = max(0, start - offset)
        local_end = min(part_len, end - offset)
        chunk = _collect(
            _scan_parquet(_part_path(folder_path, index))
            .select(selected)
            .slice(local_start, local_end - local_start)
        )
        chunks.append(chunk)
        offset = part_end

    if not chunks:
        return pl.DataFrame(schema=empty_schema)
    if len(chunks) == 1:
        return chunks[0]
    return pl.concat(chunks, how="vertical")


def scan_table(folder: Path, table: StoredTable) -> pl.LazyFrame:
    """Return a LazyFrame over all table parts in order."""
    if not table.part_rows:
        return pl.DataFrame(schema=_table_schema(table.columns)).lazy()
    folder_path = Path(folder)
    paths = [
        _part_path(folder_path, index)
        for index in range(1, len(table.part_rows) + 1)
    ]
    return _scan_parquet(paths)


def read_rejected(
    folder: Path, table: StoredTable, start: int, count: int
) -> pl.DataFrame:
    """Read a slice of rejected rows by position, opening only needed parts."""
    _validate_slice(start, count)
    if count == 0 or table.rejected == 0 or start >= table.rejected:
        return pl.DataFrame(schema=REJECTED_TYPES)

    end = start + count
    chunks: list[pl.DataFrame] = []
    offset = 0
    for path in _rejected_paths(Path(folder)):
        if offset >= end:
            break
        lf = _scan_parquet(path)
        part_len = _parquet_row_count(lf)
        part_end = offset + part_len
        if part_end <= start:
            offset = part_end
            continue
        local_start = max(0, start - offset)
        local_end = min(part_len, end - offset)
        chunks.append(_collect(lf.slice(local_start, local_end - local_start)))
        offset = part_end

    if not chunks:
        return pl.DataFrame(schema=REJECTED_TYPES)
    if len(chunks) == 1:
        return chunks[0]
    return pl.concat(chunks, how="vertical")


def read_overview(folder: Path) -> pl.DataFrame:
    """Read the block min/max overview for a stored table."""
    return _collect(_scan_parquet(Path(folder) / _OVERVIEW_FILE))


def check_table(folder: Path, table: StoredTable) -> None:
    """Verify table files, schemas, and row counts from Parquet metadata only."""
    folder_path = Path(folder)
    if not folder_path.is_dir():
        raise Problem(f"The table folder “{folder_path.name}” is missing.")

    data_schema = _table_schema(table.columns)
    for index, expected_rows in enumerate(table.part_rows, start=1):
        path = _part_path(folder_path, index)
        actual_rows = _inspect_parquet(path, data_schema)
        if actual_rows != expected_rows:
            raise Problem(
                f"The table file “{path.name}” has {actual_rows} rows "
                f"instead of {expected_rows}."
            )

    overview_path = folder_path / _OVERVIEW_FILE
    actual_blocks = _inspect_parquet(
        overview_path, _overview_schema(table.columns)
    )
    expected_blocks = _expected_blocks(table.rows)
    if actual_blocks != expected_blocks:
        raise Problem(
            f"The overview file “{overview_path.name}” has {actual_blocks} rows "
            f"instead of {expected_blocks}."
        )

    if table.rejected < 0:
        raise Problem("The table has an invalid rejected row count.")
    rejected_files = _rejected_paths(folder_path)
    if table.rejected > 0 and not rejected_files:
        raise Problem("The rejected rows file is missing.")
    total_rejected = 0
    for index, path in enumerate(rejected_files, start=1):
        expected_name = _rejected_path(folder_path, index).name
        if path.name != expected_name:
            raise Problem(f"The rejected rows file “{expected_name}” is missing.")
        total_rejected += _inspect_parquet(path, REJECTED_TYPES)
    if total_rejected != table.rejected:
        raise Problem(
            f"The rejected rows files have {total_rejected} rows "
            f"instead of {table.rejected}."
        )


def json_columns(frame: pl.DataFrame) -> dict[str, list[Any]]:
    """Dates become text such as 2026-12-31T10:00:00, because JSON has no dates."""
    return frame.with_columns(cs.temporal().dt.to_string("iso:strict")).to_dict(
        as_series=False
    )
