"""Phase 0 test: can 50 million rows be converted, opened and zoomed inside the memory goal?

Each step runs in a fresh process, so its peak memory is its own.
"""
import json, subprocess, sys, tempfile, time
from pathlib import Path
from speed_data import peak_mb

ROWS, PIXELS, BLOCK = 50_000_000, 2000, 1024
SPIKE = 31_234_567  # one single high value that must never disappear from a graph

def make(csv, _):
    import numpy as np, polars as pl
    rng = np.random.default_rng(0); part = 5_000_000
    with open(csv, "wb") as f:
        for s in range(0, ROWS, part):
            a = np.sin(np.arange(s, s + part) / 1e6) + rng.normal(scale=0.1, size=part)
            if s <= SPIKE < s + part: a[SPIKE - s] = 50
            pl.DataFrame({"time": np.arange(s, s + part) / 1000, "a": a, "b": rng.normal(size=part), "c": rng.normal(size=part)}
                         ).write_csv(f, include_header=s == 0, float_precision=5)

def convert(csv, pq, rows_per_group=250_000):
    import polars as pl
    # Text first, then numbers, so bad cells can be counted instead of stopping the import.
    text = pl.scan_csv(csv, infer_schema=False)
    text.with_columns(pl.all().cast(pl.Float64, strict=False)).sink_parquet(pq, row_group_size=rows_per_group)

def convert_1m(csv, pq):
    convert(csv, str(pq) + ".1m", 1_000_000)

def overview(_, pq):
    import polars as pl
    pl.scan_parquet(pq).select("a").with_row_index("i").group_by(pl.col("i") // BLOCK, maintain_order=True).agg(
        lo=pl.col("a").min(), hi=pl.col("a").max()).sink_parquet(str(pq) + ".overview")

def timed(name, fn):
    r = []
    for _ in range(7):
        t = time.perf_counter(); v = fn(); r.append((time.perf_counter() - t) * 1000)
    print(f"  {name:34} first {r[0]:6.0f} ms, median {sorted(r)[3]:6.0f} ms"); return v

def reduce(frame, lo, hi):
    import polars as pl
    step = max(1, frame.height // PIXELS)
    return frame.with_row_index("p").group_by(pl.col("p") // step, maintain_order=True).agg(lo.min(), hi.max())

def all_rows(_, pq):
    import polars as pl
    v = timed("whole graph from all rows", lambda: reduce(pl.scan_parquet(pq).select(lo="a", hi="a").collect(), pl.col("lo"), pl.col("hi")))
    assert v["hi"].max() == 50

def use(_, pq):
    import polars as pl
    lf = pl.scan_parquet(pq); ov = pl.scan_parquet(str(pq) + ".overview")
    timed("read 200 rows in the middle", lambda: lf.slice(ROWS // 2, 200).collect())
    fast = timed("whole graph from the overview", lambda: reduce(ov.select("lo", "hi").collect(), pl.col("lo"), pl.col("hi")))
    mid = timed("10% of the graph from the overview", lambda: reduce(ov.slice(SPIKE // BLOCK - 2000, ROWS // BLOCK // 10).select("lo", "hi").collect(), pl.col("lo"), pl.col("hi")))
    near = timed("1 million rows from the real data", lambda: reduce(lf.slice(SPIKE - 500_000, 1_000_000).select(lo="a", hi="a").collect(), pl.col("lo"), pl.col("hi")))
    assert all(v["hi"].max() == 50 for v in (fast, mid, near)), "the spike disappeared"
    t = time.perf_counter()
    stats = lf.select(pl.len(), pl.all().mean(), pl.all().std().name.suffix("_sd")).collect(engine="streaming")
    n, mean = stats["len"][0], stats["time"][0]
    print(f"  mean and SD of all 4 columns        {(time.perf_counter() - t) * 1000:6.0f} ms")
    assert n == ROWS and abs(mean - (ROWS - 1) / 2000) < 1e-3, (n, mean)
    print("  spike visible in every view, row count and mean correct")

if len(sys.argv) > 1:
    step, csv, pq = sys.argv[1:]; t = time.perf_counter(); globals()[step](csv, pq)
    seconds, peak = time.perf_counter() - t, peak_mb()
    print(f"{step:10} {seconds:6.1f} s   peak {peak:5.0f} MB", flush=True)
    # The two comparison steps are not how the app will work, so they may break the goal.
    if step not in ("convert_1m", "all_rows"): assert peak < 2000, "over the memory goal"
else:
    with tempfile.TemporaryDirectory() as tmp:
        csv, pq = Path(tmp) / "big.csv", Path(tmp) / "big.parquet"
        for step in ("make", "convert_1m", "convert", "overview", "all_rows", "use"):
            subprocess.run([sys.executable, __file__, step, str(csv), str(pq)], check=True)
        print(f"CSV {csv.stat().st_size/1e9:.2f} GB, Parquet {pq.stat().st_size/1e9:.2f} GB\nPASS")
