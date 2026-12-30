"""Phase 0 test: large CSV speed and memory. Each case runs in a fresh process."""
import subprocess, sys, tempfile, time
from pathlib import Path

def peak_mb():
    import ctypes
    from ctypes import wintypes as w
    class C(ctypes.Structure):
        _fields_ = [("cb", w.DWORD), ("faults", w.DWORD)] + [(n, ctypes.c_size_t) for n in ("peak", "ws", "a", "b", "c", "d", "page", "peakpage")]
    c = C(); c.cb = ctypes.sizeof(c)
    k = ctypes.windll.kernel32; k.GetCurrentProcess.restype = w.HANDLE
    k.K32GetProcessMemoryInfo.argtypes = [w.HANDLE, ctypes.c_void_p, w.DWORD]
    assert k.K32GetProcessMemoryInfo(k.GetCurrentProcess(), ctypes.byref(c), c.cb)
    return c.peak / 2**20

def case(name, path):
    t = time.perf_counter()
    if name == "figure":
        import io, numpy as np
        from matplotlib.backends.backend_agg import FigureCanvasAgg
        from matplotlib.figure import Figure
        x = np.arange(100_000); y = np.random.default_rng(0).normal(size=100_000).cumsum()
        print(f"import matplotlib            {time.perf_counter()-t:.2f} s")
        for kind in ("png", "pdf"):
            r = []
            for _ in range(5):
                t = time.perf_counter(); f = Figure(figsize=(7.09, 4.72), dpi=150); FigureCanvasAgg(f)
                f.add_subplot().plot(x, y); f.savefig(io.BytesIO(), format=kind); r.append(time.perf_counter() - t)
            print(f"100,000-point {kind} (median)    {sorted(r)[2]*1000:.0f} ms")
        return
    import polars as pl
    if name == "first":
        d = pl.read_csv(path, n_rows=1000, infer_schema=False)
    else:
        # Text first, then numbers, so a bad cell can be reported with its row.
        d = pl.read_csv(path, infer_schema=False).with_columns(pl.all().cast(pl.Float64, strict=False))
        d.select(pl.all().mean())
    print(f"{name:5} {d.height:>9,} rows x {d.width}   {time.perf_counter()-t:.2f} s   peak {peak_mb():.0f} MB")

if __name__ == "__main__":
    if len(sys.argv) > 1:
        case(*sys.argv[1:])
    else:
        import numpy as np, polars as pl
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "big.csv"
            rng = np.random.default_rng(0)
            pl.DataFrame({f"c{i}": rng.normal(size=1_000_000) * 1000 for i in range(10)}).write_csv(p, float_precision=6)
            print(f"file {p.stat().st_size/1e6:.0f} MB")
            for name in ("first", "first", "first", "all", "all", "figure"):
                subprocess.run([sys.executable, __file__, name, str(p)], check=True)
