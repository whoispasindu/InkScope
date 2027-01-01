"""Starts our Tectonic in the way the app does. Used by the scripts and the tests in this folder."""
import os
import shutil
import subprocess
from pathlib import Path

DIST = Path(__file__).parent / "dist"
PROGRAM = DIST / ("tectonic.exe" if os.name == "nt" else "tectonic")
FILES = DIST / "files"
# Always the same set of LaTeX files: TeX Live 2022 as Tectonic gives it out.
BUNDLE = Path(__file__).with_name("bundle.txt").read_text(encoding="utf-8").strip()
NO_INTERNET = "http://127.0.0.1:9"  # Nothing listens here
SUN_2012 = "@article{Sun2012, author={Sun, J.-Y. and Zhao, X.}, title={Highly stretchable and tough hydrogels}, journal={Nature}, year={2012}, volume={489}, pages={133--136}}\n"


def write_paper(folder, text):
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    (folder / "main.tex").write_text(text, encoding="utf-8")
    (folder / "refs.bib").write_text(SUN_2012, encoding="utf-8")
    return folder


def compile_paper(folder, *options, files=FILES, proxy=NO_INTERNET, program=PROGRAM):
    """Gives the PDF, or None, and everything that Tectonic said. Without a proxy it may use the internet."""
    out = folder.with_name(folder.name + " out")
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    environment = {**os.environ, "TECTONIC_CACHE_DIR": str(files)}
    if proxy:
        environment |= {name: proxy for name in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")}
    command = [program, "-X", "compile", "--untrusted", "--bundle", BUNDLE, "--outdir", out, *options, "main.tex"]
    done = subprocess.run(command, cwd=folder, env=environment, capture_output=True, timeout=300)
    pdf = out / "main.pdf"
    return pdf if done.returncode == 0 and pdf.exists() else None, (done.stdout + done.stderr).decode("utf-8", "replace")
