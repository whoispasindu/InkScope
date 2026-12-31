"""Phase 0 test: is an 85 mm figure exactly 2,008 px wide at 600 dpi, and 85 mm wide as a PDF?"""
import re, struct, sys
from pathlib import Path
import polars as pl
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
root = Path(__file__).parent.parent
d = pl.read_csv(root / "fixtures/tensile.csv")
MM, DPI = 85, 600

def draw(width_in):
    f = Figure(figsize=(width_in, width_in * 2 / 3), layout="constrained")
    FigureCanvasAgg(f); a = f.add_subplot()
    for g in "abc":
        a.errorbar(d["strain_pct"], d[f"gel_{g}_kPa"], d[f"gel_{g}_sd_kPa"], marker="o", ms=3, lw=1, capsize=2, label=f"Gel {g.upper()}")
    a.set(xlabel="Strain (%)", ylabel="Stress (kPa)"); a.legend(fontsize=7)
    return f

def png_width(p): return struct.unpack(">I", p.read_bytes()[16:20])[0]

want = round(MM / 25.4 * DPI)
draw(MM / 25.4).savefig(out / "plain.png", dpi=DPI)
draw(want / DPI).savefig(out / "exact.png", dpi=DPI)
draw(MM / 25.4).savefig(out / "figure.pdf")
draw(MM / 25.4).savefig(out / "figure.svg")
box = re.search(rb"/MediaBox \[ ?0 0 ([\d.]+)", (out / "figure.pdf").read_bytes())
mm = float(box.group(1)) / 72 * 25.4
print(f"wanted {want} px; plain size gives {png_width(out/'plain.png')}, exact size gives {png_width(out/'exact.png')}")
print(f"PDF width {mm:.3f} mm")
assert png_width(out / "exact.png") == want == 2008 and abs(mm - MM) < 0.01
print("PASS")
