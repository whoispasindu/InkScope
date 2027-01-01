"""Gives the old fonts of LaTeX their bold, italic and small capital letters.

Packages such as `times`, and classes such as IEEEtran, ask for the fonts of old printers by a short name (“ptm” is Times). LaTeX knows these names
only for old text encodings. Our program uses Unicode, so without this file LaTeX takes plain letters for everything, also for bold.
Each name gets a small file that LaTeX looks for (“tuptm.fd”), with the free TeX Gyre fonts that look the same.
"""
# The names, and the files for normal, italic, bold, and bold italic letters
TIMES = [f"TeXGyreTermesX-{shape}" for shape in ("Regular", "Italic", "Bold", "BoldItalic")]
GYRE = {"heros": ["phv", "txss", "qhv"], "cursor": ["pcr", "txtt", "qcr"], "pagella": ["ppl", "pplx", "pplj", "pxr", "qpl"], "schola": ["pnc", "qcs"], "bonum": ["pbk", "qbk"], "adventor": ["pag", "qag"]}
FONTS = {name: TIMES for name in ("ptm", "txr", "qtm")} | {
    name: [f"texgyre{font}-{shape}" for shape in ("regular", "italic", "bold", "bolditalic")] for font, names in GYRE.items() for name in names
}
# The package helvet can make Helvetica smaller, so it fits beside Times.
SCALE = r"\expandafter\ifx\csname Hv@scale\endcsname\relax\let\Hv@@scale\@empty\else\edef\Hv@@scale{s*[\csname Hv@scale\endcsname]}\fi" + "\n"


def definition(name):
    """The text of the file that LaTeX reads when a paper asks for this font"""
    scale = r"\Hv@@scale" if name == "phv" else ""
    lines = []
    for weight, (upright, slanted) in {"m": FONTS[name][:2], "b": FONTS[name][2:]}.items():
        for shape, font, more in (("n", upright, ""), ("it", slanted, ""), ("sc", upright, ";+smcp")):
            lines.append(rf'\DeclareFontShape{{TU}}{{{name}}}{{{weight}}}{{{shape}}}{{<->{scale}"[{font}.otf]:mapping=tex-text{more}"}}{{}}')
        lines.append(rf"\DeclareFontShape{{TU}}{{{name}}}{{{weight}}}{{sl}}{{<->ssub*{name}/{weight}/it}}{{}}")
    lines += [rf"\DeclareFontShape{{TU}}{{{name}}}{{bx}}{{{shape}}}{{<->ssub*{name}/b/{shape}}}{{}}" for shape in ("n", "it", "sc", "sl")]
    return f"\\ProvidesFile{{tu{name}.fd}}[2027/01/01 InkScope: an old font name with Unicode letters]\n{SCALE if scale else ''}\\DeclareFontFamily{{TU}}{{{name}}}{{}}\n" + "\n".join(lines) + "\n"


def sample():
    """A paper that uses each font file, so Tectonic downloads all of them."""
    fonts = sorted({font for files in FONTS.values() for font in files})
    return "\\documentclass{article}\\begin{document}" + "".join(f'{{\\font\\now="[{font}.otf]"\\now Abc }}' for font in fonts) + "\\end{document}\n"


def add_to(files):
    """Puts the definitions beside the other LaTeX files, and into the list of names where Tectonic looks for them."""
    (index,) = (files / "bundles/data").glob("*.index")
    lines = index.read_text(encoding="utf-8").splitlines()
    known = {line.split(" ")[0] for line in lines}
    for name in FONTS:
        file = f"tu{name}.fd"
        if file in known:
            raise SystemExit(f"The LaTeX files have their own {file} now, so this name can be taken out of old_fonts.py")
        (index.with_suffix("") / file).write_text(definition(name), encoding="utf-8", newline="\n")
        lines.append(f"{file} 0 0")
    index.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
