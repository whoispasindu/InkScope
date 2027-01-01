"""Phase 10 test, not app code: how large is a set of LaTeX files for most papers, and does it work offline from a plain folder?

Run: python tectonic_packages.py <path of the tectonic program> <new empty folder>
"""
import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PROGRAM, WORK = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
DEAD = {name: "http://127.0.0.1:9" for name in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")}
CLASSES = "article report book letter amsart amsbook elsarticle IEEEtran revtex4-2 revtex4-1 acmart llncs svjour3 scrartcl scrreprt scrbook memoir beamer standalone extarticle achemso mnras aastex631 aa moderncv ctexart article[twocolumn] article[a4paper,12pt]".split()
PACKAGES = """abstract adjustbox afterpage algorithm algorithm2e algorithmicx algpseudocode amsfonts amsmath amssymb amsthm appendix array authblk babel balance bbm biblatex bm bookmark booktabs braket breakurl calc cancel caption ccaption changepage
chemfig chngcntr circuitikz cite cleveref color colortbl comment csquotes datetime dcolumn diagbox doi dsfont eqnarray endfloat endnotes enumerate enumitem environ epsfig epstopdf esint etoolbox eucal eurosym fancyhdr fancyvrb float
floatrow flushend fontenc[T1] footmisc footnote fontspec framed fullpage geometry glossaries graphicx grffile hhline hyperref hyphenat ifthen indentfirst inputenc[utf8] isodate isotope kpfonts lastpage latexsym lineno lipsum listings lmodern
longtable lscape mathpazo mathptmx mathrsfs mathtools mdframed mfirstuc mhchem[version=4] microtype minitoc multicol multirow natbib ncctools newtxmath newtxtext nicefrac nicematrix nomencl ntheorem numprint orcidlink overpic palatino paralist
parskip pdflscape pdfpages pgfplots physics pifont placeins psfrag ragged2e relsize rotating savesym scalerel sectsty setspace sidecap siunitx soul stfloats stmaryrd subcaption subfig subfigure suffix tabu tabularx tabulary tcolorbox textcomp textgreek
threeparttable tikz tikz-cd times titlesec titling tocbibind tocloft todonotes totcount trimclip txfonts ulem unicode-math units upgreek url varwidth verbatim vmargin wasysym wrapfig xcolor xfrac xltabular xparse xr xspace xurl zref""".split()
STYLES = "plain unsrt alpha abbrv ieeetr acm apalike plainnat unsrtnat abbrvnat elsarticle-num elsarticle-harv elsarticle-num-names IEEEtran IEEEtranN apsrev4-2 aipnum4-2 achemso naturemag spmpsci spbasic splncs04 ACM-Reference-Format mnras aasjournal amsplain chicago vancouver".split()
TEXT = r"Text \textbf{bold} \textit{italic \textbf{both}} \texttt{code} \textsc{caps} \textsf{sans} {\tiny a}{\small a}{\large a}{\Large a}{\Huge a} \textmu{} $a+\alpha\int_0^1\sum\mathbf{x}\mathcal{L}\mathrm{d}x\leq\infty$" + "\n"


def split(name):
    return (name.split("[")[0], "[" + name.split("[")[1]) if "[" in name else (name, "")


def compile_text(name, text, cache, *options, offline=False):
    folder = WORK / "papers" / name
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    (folder / "main.tex").write_text(text, encoding="utf-8")
    (folder / "refs.bib").write_text("@article{Sun2012, author={Sun, J.-Y. and Zhao, X.}, title={Tough hydrogels}, journal={Nature}, year={2012}, volume={489}, pages={133--136}}\n", encoding="utf-8")
    start = time.perf_counter()
    try:
        done = subprocess.run([PROGRAM, "-X", "compile", "--untrusted", "--print", *options, "main.tex"], cwd=folder, env={**os.environ, **(DEAD if offline else {}), "TECTONIC_CACHE_DIR": str(cache)}, capture_output=True, timeout=240)
    except subprocess.TimeoutExpired:
        return "took too long", 240
    words = (done.stdout + done.stderr).decode("utf-8", "replace").splitlines()
    wrong = [line for line in words if line.startswith("! ") or line.startswith("error")]
    return "" if (folder / "main.pdf").exists() else (wrong or words[-1:] or ["?"])[0][:140], round(time.perf_counter() - start, 1)


def paper(kind="article", packages=(), style="plain", body=TEXT):
    name, options = split(kind)
    use = "".join("\\usepackage%s{%s}" % split(item)[::-1] for item in packages)
    cite = "\\cite{Sun2012}\\bibliographystyle{%s}\\bibliography{refs}" % style if style else ""
    return f"\\documentclass{options}{{{name}}}{use}\n\\begin{{document}}{body}{cite}\n\\end{{document}}\n"


shutil.rmtree(WORK, ignore_errors=True)
WORK.mkdir(parents=True)
cache = WORK / "cache"
report = {"system": sys.platform, "first": compile_text("first", paper(), cache)}
jobs = {f"class {item}": paper(item, style="") for item in CLASSES} | {f"package {item}": paper(packages=[item], style="") for item in PACKAGES} | {f"style {item}": paper(packages=["natbib"], style=item) for item in STYLES}
start = time.perf_counter()
with ThreadPoolExecutor(os.cpu_count() or 2) as pool:
    answers = dict(zip(jobs, pool.map(lambda item: compile_text(item[0].replace(" ", "-"), item[1], cache), jobs.items())))
report["asked for"], report["seconds"] = len(jobs), round(time.perf_counter() - start)
report["did not work"] = {name: words for name, (words, _) in answers.items() if words}

# The folder that the installer would carry.
bundle = WORK / "bundle"
shutil.copytree(next(path for path in cache.rglob("data/*") if path.is_dir()), bundle)
(bundle / "SHA256SUM").write_text("0" * 63 + "1\n", encoding="utf-8")
files = [path for path in bundle.rglob("*") if path.is_file()]
zipped = Path(shutil.make_archive(str(WORK / "bundle"), "zip", bundle))
report["folder"] = {"files": len(files), "MB": round(sum(path.stat().st_size for path in files) / 1e6, 1), "zip MB": round(zipped.stat().st_size / 1e6, 1), "largest": [f"{path.name} {path.stat().st_size / 1e6:.1f}" for path in sorted(files, key=lambda path: -path.stat().st_size)[:12]]}
fresh = WORK / "cache of the app"
where = ["--bundle", bundle.as_uri()]
report["offline from the folder"] = {f"{name}, {turn}": compile_text(f"offline-{name}", text, fresh, *where, offline=True) for name, text in {
    "elsarticle": paper("elsarticle", ["siunitx", "hyperref"], "elsarticle-num"), "revtex": paper("revtex4-2", ["graphicx"], "apsrev4-2"), "many": paper("article", ["fontenc[T1]", "lmodern", "microtype", "tikz", "pgfplots", "mhchem[version=4]", "booktabs", "cleveref"])}.items() for turn in ("first", "second")}
report["a package that is missing"] = compile_text("missing", paper(packages=["musixtex"]), fresh, *where, offline=True)
with ThreadPoolExecutor(os.cpu_count() or 2) as pool:
    again = dict(zip(jobs, pool.map(lambda item: compile_text(item[0].replace(" ", "-"), item[1], fresh, *where, offline=True), jobs.items())))
report["worked online but not offline"] = {name: words for name, (words, _) in again.items() if words and not answers[name][0]}
report["fonts"] = {"Arial from the computer": compile_text("font", "\\documentclass{article}\\usepackage{fontspec}\\setmainfont{%s}\\begin{document}Text\\end{document}" % ("Arial" if sys.platform != "linux" else "DejaVu Sans"), fresh, *where, offline=True)}

sys.stdout.reconfigure(encoding="utf-8")
print(json.dumps(report, indent=1, ensure_ascii=False))
