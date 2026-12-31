"""Measures the import of a very large CSV: time, memory and correct numbers. Run it by hand, because it needs free disk space.

    uv run python checks/large_import.py 50000000 4
    uv run python checks/large_import.py 1000000 200
"""
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ENGINE = Path(__file__).parents[1]
sys.path[:0] = [str(ENGINE), str(ENGINE.parent / "spikes")]
from speed_data import peak_mb  # noqa: E402

GOAL_MB = 2000


def make(folder: Path, rows: int, columns: int) -> None:
    import numpy as np
    import polars as pl

    random, part = np.random.default_rng(0), max(1, 20_000_000 // columns)
    with open(folder / "large.csv", "wb") as file:
        for start in range(0, rows, part):
            count = min(part, rows - start)
            data = {"time": np.arange(start, start + count) / 1000} | {f"v{i}": random.normal(size=count) for i in range(1, columns)}
            if start <= rows // 2 < start + count:
                data["v1"][rows // 2 - start] = 50
            pl.DataFrame(data).write_csv(file, include_header=start == 0, float_precision=5)


def load(folder: Path, rows: int, columns: int) -> None:
    from inkscope.importing import import_files
    from inkscope.preview import preview
    from inkscope.project import Project, stored_table
    from inkscope.table_store import read_overview
    from inkscope.workspace import Workspace

    path = folder / "large.csv"
    clock = time.perf_counter()
    shown = preview(path, {})
    print(f"  preview        {time.perf_counter() - clock:6.2f} s")
    assert len(shown["columns"]) == columns
    project = Project.create(folder, "Large")
    clock = time.perf_counter()
    import_files(project, [{"path": str(path), "keep": "link"}], lambda _: None, lambda: False)
    print(f"  import         {time.perf_counter() - clock:6.2f} s")
    table = project.state.tables[0]
    stored, place = stored_table(table), project.table_folder(table)
    assert (stored.rows, stored.rejected, len(table.columns)) == (rows, 0, columns)
    clock = time.perf_counter()
    middle = Workspace(project).sheet(table.id).read(range(rows // 2, rows // 2 + 200), ["c1", "c2"])
    print(f"  200 rows       {(time.perf_counter() - clock) * 1000:6.0f} ms")
    assert middle["c2"][0] == 50 and middle["c1"][0] == rows // 2 / 1000 and middle["row_id"][0] == rows // 2 + 1
    clock = time.perf_counter()
    assert read_overview(place)["c2_high"].max() == 50, "the single high value disappeared"
    print(f"  overview       {(time.perf_counter() - clock) * 1000:6.0f} ms")
    project.close()
    clock = time.perf_counter()
    Project.open(project.folder).close()
    print(f"  open again     {time.perf_counter() - clock:6.2f} s")


if len(sys.argv) == 5:
    step, place, *size = sys.argv[1:]
    {"make": make, "load": load}[step](Path(place), *map(int, size))
    if step == "load":
        print(f"  peak memory    {peak_mb():6.0f} MB")
        assert peak_mb() < GOAL_MB, "over the memory goal"
else:
    with tempfile.TemporaryDirectory() as temporary:
        for step in ("make", "load"):
            subprocess.run([sys.executable, __file__, step, temporary, *sys.argv[1:]], check=True)
            if step == "make":
                print(f"{int(sys.argv[1]):,} rows, {sys.argv[2]} columns, {(Path(temporary) / 'large.csv').stat().st_size / 1e9:.2f} GB", flush=True)
    print("PASS")
