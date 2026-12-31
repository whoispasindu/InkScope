"""Tests for Parquet chunked table storage and overview generation."""

from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import polars as pl
import pytest

from inkscope.problems import Problem
from inkscope.table_store import (
    OVERVIEW_ROWS,
    POLARS_TYPES,
    ROW_ID,
    ROWS_PER_GROUP,
    StoredColumn,
    StoredTable,
    TableWriter,
    check_table,
    read_overview,
    read_rejected,
    read_rows,
    scan_table,
)


def _sample_columns() -> tuple[StoredColumn, ...]:
    return (
        StoredColumn("c1", "number"),
        StoredColumn("c2", "text"),
        StoredColumn("c3", "date"),
    )


def _make_frame(
    start_id: int,
    values: list[float | None],
    texts: list[str | None] | None = None,
    dates: list[datetime | None] | None = None,
) -> pl.DataFrame:
    n = len(values)
    if texts is None:
        texts = [f"r{start_id + i}" for i in range(n)]
    if dates is None:
        base = datetime(2026, 1, 1)
        dates = [base + timedelta(seconds=start_id + i) for i in range(n)]
    return pl.DataFrame(
        {
            ROW_ID: list(range(start_id, start_id + n)),
            "c1": values,
            "c2": texts,
            "c3": dates,
        },
        schema={
            ROW_ID: pl.Int64,
            "c1": POLARS_TYPES["number"],
            "c2": POLARS_TYPES["text"],
            "c3": POLARS_TYPES["date"],
        },
    )


def _make_rejected(start_id: int, count: int) -> pl.DataFrame:
    return pl.DataFrame(
        {
            ROW_ID: list(range(start_id, start_id + count)),
            "column": ["c1"] * count,
            "file_row": list(range(start_id + 2, start_id + count + 2)),
            "text": [f"bad-{i}" for i in range(start_id, start_id + count)],
            "reason": ["not a number"] * count,
        },
        schema={
            ROW_ID: pl.Int64,
            "column": pl.String,
            "file_row": pl.Int64,
            "text": pl.String,
            "reason": pl.String,
        },
    )


def test_many_small_parts_match_one_large_part_and_numpy(tmp_path: Path) -> None:
    rng = np.random.default_rng(42)
    total = 5_000
    part_sizes = [137, 500, 600, 1, 2000, 333, 777, 652]
    assert sum(part_sizes) == total

    nums = rng.normal(loc=10.0, scale=25.0, size=total)
    missing = np.zeros(total, dtype=bool)
    missing[[0, 136, 137, 1023, 1024, 2500, 4999]] = True
    c1_values = [None if missing[i] else float(nums[i]) for i in range(total)]

    base = datetime(2026, 1, 1)
    seconds = rng.integers(0, 1_000_000, size=total)
    c3_values = [
        None if missing[i] else base + timedelta(seconds=int(seconds[i]))
        for i in range(total)
    ]

    full_frame = _make_frame(0, c1_values, dates=c3_values)
    cols = _sample_columns()

    one_dir = tmp_path / "one_part"
    writer_one = TableWriter(one_dir, cols)
    writer_one.add(full_frame)
    table_one = writer_one.finish()

    many_dir = tmp_path / "many_parts"
    writer_many = TableWriter(many_dir, cols)
    offset = 0
    for size in part_sizes:
        writer_many.add(full_frame.slice(offset, size))
        offset += size
    table_many = writer_many.finish()

    assert table_many.part_rows == tuple(part_sizes)
    assert table_many.rows == total
    assert table_one.rows == total

    ov_one = read_overview(one_dir)
    ov_many = read_overview(many_dir)
    assert ov_many.columns == ["block", "c1_low", "c1_high", "c3_low", "c3_high"]
    assert ov_many.equals(ov_one)

    expected_blocks = (total + OVERVIEW_ROWS - 1) // OVERVIEW_ROWS
    assert ov_many.height == expected_blocks
    assert ov_many["block"].to_list() == list(range(expected_blocks))

    for block in range(expected_blocks):
        lo = block * OVERVIEW_ROWS
        hi = min(total, lo + OVERVIEW_ROWS)
        valid = ~missing[lo:hi]
        np_c1 = nums[lo:hi][valid]
        np_sec = seconds[lo:hi][valid]
        assert ov_many["c1_low"][block] == float(np.min(np_c1))
        assert ov_many["c1_high"][block] == float(np.max(np_c1))
        assert ov_many["c3_low"][block] == base + timedelta(
            seconds=int(np.min(np_sec))
        )
        assert ov_many["c3_high"][block] == base + timedelta(
            seconds=int(np.max(np_sec))
        )

    check_table(one_dir, table_one)
    check_table(many_dir, table_many)


def test_single_spike_in_300k_rows_stays_in_overview(tmp_path: Path) -> None:
    total = 300_000
    spike_row = 187_654
    spike_value = 987_654.25
    rng = np.random.default_rng(7)
    values = rng.normal(scale=1.0, size=total).astype(np.float64)
    values[spike_row] = spike_value

    cols = (StoredColumn("c1", "number"),)
    folder = tmp_path / "spike"
    writer = TableWriter(folder, cols)
    offset = 0
    for size in (70_000, 120_000, 110_000):
        part = pl.DataFrame(
            {
                ROW_ID: np.arange(offset, offset + size, dtype=np.int64),
                "c1": values[offset : offset + size],
            },
            schema={ROW_ID: pl.Int64, "c1": pl.Float64},
        )
        writer.add(part)
        offset += size
    table = writer.finish()

    overview = read_overview(folder)
    assert overview.height == (total + OVERVIEW_ROWS - 1) // OVERVIEW_ROWS
    assert overview["c1_high"].max() == spike_value
    spike_block = spike_row // OVERVIEW_ROWS
    assert (
        overview.filter(pl.col("block") == spike_block)["c1_high"].item()
        == spike_value
    )
    check_table(folder, table)


def test_missing_values_stay_null(tmp_path: Path) -> None:
    cols = (StoredColumn("c1", "number"), StoredColumn("c2", "date"))
    t1 = datetime(2026, 3, 1, 8, 0, 0)
    t2 = datetime(2026, 3, 2, 9, 30, 0)

    c1_vals: list[float | None] = [None] * OVERVIEW_ROWS
    c2_vals: list[datetime | None] = [None] * OVERVIEW_ROWS

    block1_c1: list[float | None] = [None] * OVERVIEW_ROWS
    block1_c1[10] = -5.0
    block1_c1[500] = -2.0
    block1_c1[700] = float("nan")
    block1_c2: list[datetime | None] = [None] * OVERVIEW_ROWS
    block1_c2[20] = t2
    block1_c2[800] = t1

    c1_vals.extend(block1_c1)
    c2_vals.extend(block1_c2)
    c1_vals.extend([None] * OVERVIEW_ROWS)
    c2_vals.extend([None] * OVERVIEW_ROWS)
    c1_vals.extend([float("nan")] * 100)
    c2_vals.extend([None] * 100)

    total = len(c1_vals)
    frame = pl.DataFrame(
        {
            ROW_ID: list(range(total)),
            "c1": c1_vals,
            "c2": c2_vals,
        },
        schema={
            ROW_ID: pl.Int64,
            "c1": pl.Float64,
            "c2": pl.Datetime("us"),
        },
    )

    folder = tmp_path / "nulls"
    writer = TableWriter(folder, cols)
    writer.add(frame.slice(0, 2_500))
    writer.add(frame.slice(2_500, total - 2_500))
    table = writer.finish()

    ov = read_overview(folder)
    assert ov.height == 4
    assert ov["c1_low"][0] is None and ov["c1_high"][0] is None
    assert ov["c2_low"][0] is None and ov["c2_high"][0] is None

    assert ov["c1_low"][1] == -5.0
    assert ov["c1_high"][1] == -2.0
    assert ov["c2_low"][1] == t1
    assert ov["c2_high"][1] == t2

    assert ov["c1_low"][2] is None and ov["c1_high"][2] is None
    assert ov["c2_low"][2] is None and ov["c2_high"][2] is None

    assert ov["c1_low"][3] is None and ov["c1_high"][3] is None
    assert ov["c2_low"][3] is None and ov["c2_high"][3] is None
    check_table(folder, table)


def test_read_rows_across_part_edges_and_only_needed_parts(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    cols = _sample_columns()
    folder = tmp_path / "edges"
    writer = TableWriter(folder, cols)
    writer.add(_make_frame(0, [float(i) for i in range(100)]))
    writer.add(_make_frame(100, [float(i) for i in range(100, 250)]))
    writer.add(_make_frame(250, [float(i) for i in range(250, 330)]))
    table = writer.finish()

    cross = read_rows(folder, table, 95, 160)
    assert cross.columns == [ROW_ID, "c1", "c2", "c3"]
    assert cross[ROW_ID].to_list() == list(range(95, 255))
    assert cross["c1"].to_list() == [float(i) for i in range(95, 255)]

    subset = read_rows(folder, table, 248, 5, columns=["c2", "c1"])
    assert subset.columns == [ROW_ID, "c2", "c1"]
    assert subset[ROW_ID].to_list() == [248, 249, 250, 251, 252]
    assert subset["c2"].to_list() == ["r248", "r249", "r250", "r251", "r252"]

    opened: list[Path] = []
    real_scan = pl.scan_parquet

    def recording_scan(source, *args, **kwargs):
        if isinstance(source, list):
            opened.extend(Path(p) for p in source)
        else:
            opened.append(Path(source))
        return real_scan(source, *args, **kwargs)

    monkeypatch.setattr(pl, "scan_parquet", recording_scan)
    mid = read_rows(folder, table, 110, 20, columns=["c1"])
    assert mid[ROW_ID].to_list() == list(range(110, 130))
    assert [p.name for p in opened] == ["part-00002.parquet"]

    scanned = scan_table(folder, table).collect()
    assert scanned.height == 330
    assert scanned[ROW_ID].to_list() == list(range(330))


def test_read_rows_past_end_and_negative_args(tmp_path: Path) -> None:
    cols = _sample_columns()
    folder = tmp_path / "past_end"
    writer = TableWriter(folder, cols)
    writer.add(_make_frame(0, [1.0, 2.0, 3.0]))
    table = writer.finish()

    tail = read_rows(folder, table, 2, 10)
    assert tail[ROW_ID].to_list() == [2]
    assert tail["c1"].to_list() == [3.0]

    past = read_rows(folder, table, 10, 5, columns=["c3", "c1"])
    assert past.height == 0
    assert past.columns == [ROW_ID, "c3", "c1"]
    assert past.schema[ROW_ID] == pl.Int64
    assert past.schema["c3"] == POLARS_TYPES["date"]
    assert past.schema["c1"] == POLARS_TYPES["number"]

    zero = read_rows(folder, table, 0, 0)
    assert zero.height == 0
    assert zero.columns == [ROW_ID, "c1", "c2", "c3"]

    with pytest.raises(ValueError):
        read_rows(folder, table, -1, 5)
    with pytest.raises(ValueError):
        read_rows(folder, table, 0, -1)


def test_empty_table(tmp_path: Path) -> None:
    cols = _sample_columns()
    folder = tmp_path / "empty"
    writer = TableWriter(folder, cols)
    writer.add(_make_frame(0, []))
    writer.add_rejected(_make_rejected(0, 0))
    table = writer.finish()

    assert table.part_rows == ()
    assert table.rows == 0
    assert table.rejected == 0
    assert not (folder / "part-00001.parquet").exists()
    assert not (folder / "rejected-00001.parquet").exists()
    assert (folder / "overview.parquet").is_file()

    overview = read_overview(folder)
    assert overview.height == 0
    assert overview.columns == ["block", "c1_low", "c1_high", "c3_low", "c3_high"]
    assert overview.schema["block"] == pl.Int64
    assert overview.schema["c1_low"] == pl.Float64
    assert overview.schema["c3_high"] == pl.Datetime("us")

    rows = read_rows(folder, table, 0, 10)
    assert rows.height == 0
    assert rows.columns == [ROW_ID, "c1", "c2", "c3"]
    assert rows.schema["c1"] == pl.Float64
    assert rows.schema["c3"] == pl.Datetime("us")

    scanned = scan_table(folder, table).collect()
    assert scanned.height == 0
    assert scanned.schema == rows.schema

    rejected = read_rejected(folder, table, 0, 10)
    assert rejected.height == 0
    assert rejected.columns == [ROW_ID, "column", "file_row", "text", "reason"]

    check_table(folder, table)


def test_text_only_table_overview(tmp_path: Path) -> None:
    cols = (StoredColumn("c1", "text"),)
    folder = tmp_path / "text_only"
    writer = TableWriter(folder, cols)
    total = OVERVIEW_ROWS + 5
    writer.add(
        pl.DataFrame(
            {ROW_ID: list(range(total)), "c1": ["a"] * total},
            schema={ROW_ID: pl.Int64, "c1": pl.String},
        )
    )
    table = writer.finish()

    ov = read_overview(folder)
    assert ov.columns == ["block"]
    assert ov["block"].to_list() == [0, 1]
    check_table(folder, table)


def test_wrong_types_and_existing_folder_refused(tmp_path: Path) -> None:
    cols = _sample_columns()
    folder = tmp_path / "typed"
    writer = TableWriter(folder, cols)

    with pytest.raises(FileExistsError):
        TableWriter(folder, cols)

    bad_int_number = pl.DataFrame(
        {
            ROW_ID: [0],
            "c1": [1],
            "c2": ["a"],
            "c3": [datetime(2026, 1, 1)],
        },
        schema={
            ROW_ID: pl.Int64,
            "c1": pl.Int64,
            "c2": pl.String,
            "c3": pl.Datetime("us"),
        },
    )
    with pytest.raises(ValueError):
        writer.add(bad_int_number)

    bad_date_unit = pl.DataFrame(
        {
            ROW_ID: [0],
            "c1": [1.0],
            "c2": ["a"],
            "c3": [datetime(2026, 1, 1)],
        },
        schema={
            ROW_ID: pl.Int64,
            "c1": pl.Float64,
            "c2": pl.String,
            "c3": pl.Datetime("ms"),
        },
    )
    with pytest.raises(ValueError):
        writer.add(bad_date_unit)

    bad_row_id = pl.DataFrame(
        {
            ROW_ID: [0],
            "c1": [1.0],
            "c2": ["a"],
            "c3": [datetime(2026, 1, 1)],
        },
        schema={
            ROW_ID: pl.Int32,
            "c1": pl.Float64,
            "c2": pl.String,
            "c3": pl.Datetime("us"),
        },
    )
    with pytest.raises(ValueError):
        writer.add(bad_row_id)

    wrong_order = _make_frame(0, [1.0]).select(["c1", ROW_ID, "c2", "c3"])
    with pytest.raises(ValueError):
        writer.add(wrong_order)

    bad_rejected = pl.DataFrame(
        {
            ROW_ID: [0],
            "column": ["c1"],
            "file_row": [2],
            "text": ["x"],
            "reason": ["bad"],
        },
        schema={
            ROW_ID: pl.Int64,
            "column": pl.String,
            "file_row": pl.Int32,
            "text": pl.String,
            "reason": pl.String,
        },
    )
    with pytest.raises(ValueError):
        writer.add_rejected(bad_rejected)

    with pytest.raises(ValueError):
        StoredColumn("c1", "boolean")


def test_rejected_rows_across_parts(tmp_path: Path) -> None:
    cols = _sample_columns()
    folder = tmp_path / "rejected"
    writer = TableWriter(folder, cols)
    writer.add(_make_frame(0, [1.0, 2.0]))
    writer.add_rejected(_make_rejected(0, 4))
    writer.add_rejected(_make_rejected(4, 6))
    table = writer.finish()

    assert table.rejected == 10
    got = read_rejected(folder, table, 2, 5)
    assert got[ROW_ID].to_list() == [2, 3, 4, 5, 6]
    assert got["file_row"].to_list() == [4, 5, 6, 7, 8]

    past = read_rejected(folder, table, 20, 5)
    assert past.height == 0
    assert past.columns == [ROW_ID, "column", "file_row", "text", "reason"]

    with pytest.raises(ValueError):
        read_rejected(folder, table, -1, 5)
    with pytest.raises(ValueError):
        read_rejected(folder, table, 0, -1)

    check_table(folder, table)


def _write_two_part_table(folder: Path) -> StoredTable:
    writer = TableWriter(folder, _sample_columns())
    writer.add(_make_frame(0, [1.0, 2.0, 3.0, 4.0]))
    writer.add(_make_frame(4, [5.0, 6.0, 7.0]))
    writer.add_rejected(_make_rejected(0, 2))
    return writer.finish()


def test_check_table_detects_deleted_part(tmp_path: Path) -> None:
    folder = tmp_path / "deleted_part"
    table = _write_two_part_table(folder)
    (folder / "part-00002.parquet").unlink()

    with pytest.raises(Problem):
        check_table(folder, table)


def test_check_table_detects_shortened_file(tmp_path: Path) -> None:
    folder = tmp_path / "shortened"
    table = _write_two_part_table(folder)
    part = folder / "part-00001.parquet"
    raw = part.read_bytes()
    part.write_bytes(raw[: len(raw) // 2])

    with pytest.raises(Problem):
        check_table(folder, table)


def test_check_table_detects_changed_row_count(tmp_path: Path) -> None:
    folder = tmp_path / "row_count"
    table = _write_two_part_table(folder)
    _make_frame(0, [1.0, 2.0, 3.0]).write_parquet(folder / "part-00001.parquet")

    with pytest.raises(Problem):
        check_table(folder, table)


def test_check_table_detects_changed_type(tmp_path: Path) -> None:
    folder = tmp_path / "changed_type"
    table = _write_two_part_table(folder)
    wrong = _make_frame(0, [1.0, 2.0, 3.0, 4.0]).with_columns(
        pl.col("c1").cast(pl.Float32)
    )
    wrong.write_parquet(folder / "part-00001.parquet")

    with pytest.raises(Problem):
        check_table(folder, table)


def test_check_table_detects_missing_overview_and_rejected(tmp_path: Path) -> None:
    folder_ov = tmp_path / "missing_overview"
    table_ov = _write_two_part_table(folder_ov)
    (folder_ov / "overview.parquet").unlink()
    with pytest.raises(Problem):
        check_table(folder_ov, table_ov)

    folder_rej = tmp_path / "missing_rejected"
    table_rej = _write_two_part_table(folder_rej)
    (folder_rej / "rejected-00001.parquet").unlink()
    with pytest.raises(Problem):
        check_table(folder_rej, table_rej)

    folder_bad_rej = tmp_path / "short_rejected"
    table_bad_rej = _write_two_part_table(folder_bad_rej)
    rej_file = folder_bad_rej / "rejected-00001.parquet"
    rej_file.write_bytes(b"not a parquet file")
    with pytest.raises(Problem):
        check_table(folder_bad_rej, table_bad_rej)


def test_constants_and_stored_table_rows() -> None:
    assert ROW_ID == "row_id"
    assert OVERVIEW_ROWS == 1024
    assert ROWS_PER_GROUP == 250_000
    table = StoredTable(
        columns=_sample_columns(), part_rows=(10, 20, 5), rejected=3
    )
    assert table.rows == 35
