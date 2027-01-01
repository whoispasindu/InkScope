"""Phase 10 test, not app code: does Tectonic work with no network, and can a paper reach other files?

Run: python tectonic_offline.py <path of the tectonic program> <new empty folder>
"""
import json
import os
import shutil
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

PROGRAM, WORK = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
DEAD = "http://127.0.0.1:9"  # Nothing listens here, so every web request fails.

BODY = r"""\title{Strength of two batches}\author{A. Author}
\begin{document}\maketitle
\section{Results}\label{sec:r} Batch B was stronger (\meanB{} and \meanA{} MPa), see Section~\ref{sec:r}.
\begin{equation} \sigma = E\varepsilon + \int_0^1 x\,dx \end{equation}
"""
NUMBERS = "\\newcommand{\\meanA}{13.0}\n\\newcommand{\\meanB}{17.5}\n"
BIB = "@article{Sun2012, author={Sun, J.-Y. and Zhao, X.}, title={Highly stretchable and tough hydrogels}, journal={Nature}, year={2012}, volume={489}, pages={133--136}}\n"
COMMON = r"\usepackage{amsmath,amssymb,graphicx,booktabs,siunitx,xcolor}\usepackage{hyperref}" + "\n\\input{generated/results}\n"
TABLE = r"\begin{table}\caption{Means}\begin{tabular}{lr}\toprule Batch & MPa\\ \midrule A & \meanA\\ B & \meanB\\ \bottomrule\end{tabular}\end{table}" + "\n"

PAPERS = {
    "article": "\\documentclass{article}\n" + COMMON + BODY + TABLE + "\\cite{Sun2012}\\bibliographystyle{plain}\\bibliography{refs}\n\\end{document}\n",
    "elsarticle": "\\documentclass[review]{elsarticle}\n" + COMMON + BODY + TABLE + "\\cite{Sun2012}\\bibliographystyle{elsarticle-num}\\bibliography{refs}\n\\end{document}\n",
    "ieeetran": "\\documentclass[journal]{IEEEtran}\n" + COMMON + BODY + TABLE + "\\cite{Sun2012}\\bibliographystyle{IEEEtran}\\bibliography{refs}\n\\end{document}\n",
    "revtex": "\\documentclass[aps,prl,reprint]{revtex4-2}\n" + COMMON + "\\begin{document}" + BODY.replace("\\begin{document}", "").replace("\\maketitle", "\\begin{abstract}Short.\\end{abstract}\\maketitle") + "\\cite{Sun2012}\\bibliography{refs}\n\\end{document}\n",
    "tikz_microtype": "\\documentclass{article}\\usepackage[T1]{fontenc}\\usepackage{lmodern,microtype,geometry,caption,subcaption,tikz,pgfplots,natbib,multirow,longtable,enumitem,fancyhdr,setspace,lineno}\n" + COMMON + "\\usepackage{cleveref}\n" + BODY + "\\begin{tikzpicture}\\draw (0,0)--(1,1);\\end{tikzpicture}\n\\end{document}\n",
    "biblatex_bibtex": "\\documentclass{article}\\usepackage[backend=bibtex]{biblatex}\\addbibresource{refs.bib}\n" + COMMON + BODY + "\\cite{Sun2012}\\printbibliography\n\\end{document}\n",
    "biblatex_biber": "\\documentclass{article}\\usepackage{biblatex}\\addbibresource{refs.bib}\n" + COMMON + BODY + "\\cite{Sun2012}\\printbibliography\n\\end{document}\n",
}
report = {"system": sys.platform}


def write_paper(folder, text):
    (folder / "generated").mkdir(parents=True, exist_ok=True)
    (folder / "main.tex").write_text(text, encoding="utf-8")
    (folder / "refs.bib").write_text(BIB, encoding="utf-8")
    (folder / "generated/results.tex").write_text(NUMBERS, encoding="utf-8")
    return folder


def compile_paper(folder, cache, *options, offline=True):
    environment = {**os.environ, "TECTONIC_CACHE_DIR": str(cache)}
    if offline:
        environment |= {name: DEAD for name in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")}
    pdf = folder / "main.pdf"
    pdf.unlink(missing_ok=True)
    start = time.perf_counter()
    done = subprocess.run([PROGRAM, "-X", "compile", "--untrusted", "--keep-logs", *options, "main.tex"], cwd=folder, env=environment, capture_output=True, timeout=900)
    words = (done.stdout + done.stderr).decode("utf-8", "replace")
    return {"ok": done.returncode == 0 and pdf.exists(), "seconds": round(time.perf_counter() - start, 1)}, words


def size_of(folder):
    files = [path for path in folder.rglob("*") if path.is_file()]
    return {"files": len(files), "MB": round(sum(path.stat().st_size for path in files) / 1e6, 1)}


def last_lines(words, count=6):
    lines = [line for line in words.splitlines() if line.strip()]
    return [line for line in lines if line.startswith("!")][:2] + lines[-count:]


shutil.rmtree(WORK, ignore_errors=True)
WORK.mkdir(parents=True)
cache = WORK / "cache"

answer, words = compile_paper(write_paper(WORK / "cold", PAPERS["article"]), WORK / "empty", "--only-cached")
report["1 offline with an empty cache"] = {**answer, "words": last_lines(words)}

report["2 online, filling the cache"] = {}
for name, text in PAPERS.items():
    answer, words = compile_paper(write_paper(WORK / name, text), cache, offline=False)
    report["2 online, filling the cache"][name] = {**answer, "cache": size_of(cache), **({} if answer["ok"] else {"words": last_lines(words)})}

moved = WORK / "moved cache é"
shutil.copytree(cache, moved)
report["3 offline with a copied cache"] = {}
for name, text in PAPERS.items():
    answer, words = compile_paper(write_paper(WORK / f"offline {name}", text), moved, "--only-cached")
    again, _ = compile_paper(WORK / f"offline {name}", moved, "--only-cached")
    report["3 offline with a copied cache"][name] = {**answer, "again": again["seconds"], **({} if answer["ok"] else {"words": last_lines(words)})}

# What can a paper from a stranger reach?
secret = WORK / "private/secret.txt"
secret.parent.mkdir()
secret.write_text("TOPSECRET\n", encoding="utf-8")


def small_picture():
    parts = [(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)), (b"IDAT", zlib.compress(b"\0\xff\0\0")), (b"IEND", b"")]
    return b"\x89PNG\r\n\x1a\n" + b"".join(struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data)) for kind, data in parts)


(secret.parent / "picture.png").write_bytes(small_picture())
START = "\\documentclass{article}\\begin{document}Text. "
ATTACKS = {
    "read by full path": START + "\\input{" + secret.as_posix().replace("~", "\\string~") + "}\\end{document}",
    "read with two dots": START + "\\input{../private/secret.txt}\\end{document}",
    "write with two dots": START + "\\newwrite\\f\\immediate\\openout\\f=../private/written.txt \\immediate\\write\\f{x}\\immediate\\closeout\\f\\end{document}",
    "run a program": START + "\\immediate\\write18{echo x > ran.txt}\\end{document}",
}
ATTACKS["read by full path, in the old way"] = START + "\\newread\\f\\openin\\f=" + secret.as_posix() + " \\read\\f to\\x \\typeout{(secret.txt \\x)}\\end{document}"
GRAPH = START + "\\special{pdf:image (FILE)}\\end{document}"
ATTACKS["graph of its own, must work"] = GRAPH.replace("FILE", "picture.png")
ATTACKS["graph with two dots"] = GRAPH.replace("FILE", "../private/picture.png")
ATTACKS["graph by full path"] = GRAPH.replace("FILE", (secret.parent / "picture.png").as_posix())
ATTACKS["start the outside program biber"] = PAPERS["biblatex_biber"]
ATTACKS["read through a link"] = START + "\\input{link/secret.txt}\\end{document}"
ATTACKS["graph through a link"] = GRAPH.replace("FILE", "link/picture.png")
ATTACKS["write through a link"] = ATTACKS["write with two dots"].replace("../private/", "link/")
if os.name == "nt":
    ATTACKS["read by network path"] = START + "\\input{//localhost/" + secret.as_posix().replace(":", "$", 1) + "}\\end{document}"
report["4 what a paper can reach"] = {}
for name, text in ATTACKS.items():
    folder = write_paper(WORK / "attack" / name.replace(" ", "-"), text)
    shutil.copytree(secret.parent, folder.parent / "private", dirs_exist_ok=True)
    (folder.parent / "private/written.txt").unlink(missing_ok=True)
    shutil.copy(secret.parent / "picture.png", folder)
    if "link" in name:
        (folder / "link").symlink_to(folder.parent / "private", target_is_directory=True)
    answer, words = compile_paper(folder, moved, "--only-cached", "--keep-intermediates", "--print")
    log = (folder / "main.log").read_text(encoding="utf-8", errors="replace") if (folder / "main.log").exists() else ""
    pdf = (folder / "main.pdf").read_bytes() if (folder / "main.pdf").exists() else b""
    reached = {
        "read": "TOPSECRET" in log or "secret.txt)" in log,
        "graph": b"/Image" in pdf,
        "write": (folder.parent / "private/written.txt").exists(),
        "run": any(folder.rglob("ran.txt")),
        "start": "Running external tool" in words,
    }
    report["4 what a paper can reach"][name] = {**answer, "reached": reached[name.split()[0]], "words": [line for line in words.splitlines() if "secret" in line or "18" in line or "rror" in line][:4]}

broken = write_paper(WORK / "broken", PAPERS["article"].replace("\\section{Results}", "\n\\badcommand\n\\section{Results}"))
answer, words = compile_paper(broken, moved, "--only-cached")
report["5 a mistake in the paper"] = {**answer, "words": last_lines(words, 10)}

text = json.dumps(report, indent=1, ensure_ascii=False)
(WORK / "report.json").write_text(text, encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")
print(text)
