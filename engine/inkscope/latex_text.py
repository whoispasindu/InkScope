"""Reads one LaTeX file: where commands stand, and the sentence, caption or table row around them.

Nothing here runs LaTeX. The text can come from a stranger, so every step takes a time that grows only with its length.
"""
import hashlib
import re
from bisect import bisect_right
from collections.abc import Collection
from dataclasses import dataclass
from functools import cached_property
from typing import Any

HIDDEN = re.compile(r"\\[\\%]|%|\\verb\*?(?=[^\w\s*])|\\begin\{(comment|verbatim\*?|lstlisting|minted|filecontents\*?)\}")
BRACES = re.compile(r"\\.|[{}]", re.DOTALL)
ENVIRONMENT = re.compile(r"\\(begin|end)\s*\{([^{}\n]{1,40})\}")
TABLES = re.compile(r"(?:tabular[xy]?|longtable|tabu|tblr|longtblr|supertabular|array)\*?")
CAPTION = re.compile(r"\\caption(?:of\{[^{}\n]{1,40}\})?\*?\s*+(?:\[[^\[\]]{0,2000}\])?+\s*+(?=\{)")
HEADING = re.compile(r"\\(?:part|chapter|section|subsection|subsubsection|paragraph|subparagraph|title)\*?\s*+(?:\[[^\[\]]{0,2000}\])?+\s*+(?=\{)")
BREAK = re.compile(r"\n[ \t]*\n\s*|\\(?:begin|end)\s*\{[^{}\n]{1,40}\}|\\item\b|\\par\b|\\maketitle\b|\\[\[\]]")
SENTENCE_END = re.compile(r"[.!?][)}'’”]*[\s\x01]+(?=[A-Z\\(“`$])")
SHORT_WORDS = {"fig", "figs", "eq", "eqs", "ref", "refs", "tab", "sec", "no", "al", "e.g", "i.e", "vs", "cf", "ca", "approx", "resp", "dr", "etc"}
ROW_END = re.compile(r"\\\\(?:\s*\[[^\[\]\n]{0,40}\])?|\\(?:hline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot)\b|\\c(?:mid)?(?:rule|line)\s*+(?:\([^()\n]{0,20}\))?+\s*+\{[^{}\n]{0,20}\}")
COMMAND = re.compile(r"\\([A-Za-z]+)")
CITATION = re.compile(r"\\((?:no|paren|text|auto|foot|super|full|smart)?[Cc]ite[a-zA-Z]*)\*?\s*+(?:\[[^\[\]]{0,500}\]\s*+){0,2}\{([^{}]{0,2000})\}")
DEFINED = re.compile(r"\\(?:(?:re|provide)?newcommand|providecommand|DeclareRobustCommand|DeclareMathOperator|NewDocumentCommand)\*?\s*+\{?+\s*+\\([A-Za-z]+)|\\(?:def|let)\s*\\([A-Za-z]+)")
# The brackets of these commands hold no text that a reader sees.
LAYOUT = re.compile(r"\\(?:includegraphics|hspace|vspace|label|[a-zA-Z]*ref|cite[a-zA-Z]*|input|include|setlength|addtolength|rule|parbox|resizebox|scalebox|url|href|bibitem|usepackage|documentclass|geometry|begin)\*?")
ARGUMENTS = re.compile(r"\s*(?:\[[^\[\]]{0,500}\]\s*){0,2}(?:\{[^{}]{0,500}\}(?:\s*\{[^{}]{0,500}\})?)?")
NEXT_BRACES = re.compile(r"\s*+(?:\[[^\[\]\n]{0,40}\])?+\s*+(?=\{)")
COMMENT = "\x01"  # Takes the place of each letter in a comment. A line with only a comment does not end a paragraph, but an empty line does.
LONGEST = 1500  # Letters of one place on the screen

TOKEN = re.compile(
    r"\\(?P<columns>multicolumn)\s*\{[^{}]{0,20}\}\s*\{[^{}]{0,40}\}"
    r"|\\(?P<skip>label|vspace|hspace|footnotemark|index|centering|noindent|small|footnotesize|includegraphics)\b\*?\s*(?:\[[^\[\]]{0,500}\])?(?:\{[^{}]{0,500}\})?"
    r"|\\(?P<cite>[a-zA-Z]{0,12}cite[a-zA-Z]*|[a-zA-Z]*ref)\b\*?\s*(?:\[[^\[\]]{0,500}\]){0,2}\{(?P<keys>[^{}]{0,2000})\}"
    r"|\\(?P<word>[A-Za-z]+)(?:\{\}|[ \t]*\n?[ \t]*)|\\(?P<sign>.)|(?P<dash>-{2,3})|(?P<quote>``|'')|(?P<gap>[~\s\x01]+)|(?P<cell>&)|(?P<drop>[{}$])",
    re.DOTALL,
)
WORDS = {
    "pm": " ± ", "times": " × ", "cdot": " · ", "approx": " ≈ ", "leq": " ≤ ", "le": " ≤ ", "geq": " ≥ ", "ge": " ≥ ", "sim": " ∼ ", "degree": "°", "circ": "°", "mu": "µ", "textmu": "µ", "alpha": "α", "beta": "β",
    "gamma": "γ", "delta": "δ", "Delta": "Δ", "epsilon": "ε", "eta": "η", "theta": "θ", "lambda": "λ", "nu": "ν", "pi": "π", "rho": "ρ", "sigma": "σ", "tau": "τ", "chi": "χ", "omega": "ω", "Omega": "Ω",
    "ldots": "…", "dots": "…", "textless": "<", "textgreater": ">", "quad": " ", "qquad": " ", "space": " ", "LaTeX": "LaTeX", "ss": "ß",
}
SIGNS = {",": "\u2009", " ": " ", "\n": " ", ";": " ", ":": " ", "!": "", "\\": " ", "-": "", "(": "", ")": "", "[": "", "]": ""}


@dataclass(frozen=True)
class Passage:
    """What a reader sees as one piece: a sentence, a caption, a row of a table or a heading"""

    kind: str
    start: int
    end: int


@dataclass(frozen=True)
class Citation:
    """One command such as \\cite{Sun2012, Gong2003}"""

    command: str
    start: int
    end: int
    keys: tuple[tuple[str, int], ...]  # Each key with its place


class LatexText:
    def __init__(self, text: str) -> None:
        self.text = text.replace("\r\n", "\n").replace("\r", "\n")
        # The same text without the words of comments, which has the same length, and the places of these words
        self.seen, self.comments = _without_hidden(self.text)

    def line(self, place: int) -> int:
        return bisect_right(self._lines, place)

    def commands(self) -> list[tuple[str, int]]:
        """The name and the place of every command that is not in a comment"""
        return [(found[1], found.start()) for found in COMMAND.finditer(self.seen) if not self._is_escaped(found.start())]

    @cached_property
    def citations(self) -> list[Citation]:
        """Every citation that is not in a comment"""
        found = []
        for one in CITATION.finditer(self.seen):
            if not self._is_escaped(one.start()):
                keys = [(key[0], one.start(2) + key.start()) for key in re.finditer(r"[^,\s\x01][^,\x01]*(?<!\s)", one[2])]
                found.append(Citation(one[1], one.start(), one.end(), tuple(keys)))
        return found

    def heading_before(self, place: int) -> str:
        """The title of the part of the paper around this place. Empty at the start."""
        before = bisect_right(self._headings, (place, 0)) - 1
        return "".join(piece.get("text", "") for piece in self.readable(Passage("Heading", *self._headings[before]), ()))[:200] if before >= 0 else ""

    @cached_property
    def stamp(self) -> str:
        """The fingerprint of this text"""
        return hashlib.sha256(self.text.encode("utf-8", "replace")).hexdigest()

    def defined(self) -> set[str]:
        return {found[1] or found[2] for found in DEFINED.finditer(self.seen)}

    @property
    def body(self) -> int:
        """Where the text starts. 0 for a file that another one loads."""
        return max(0, self.seen.find(r"\begin{document}"))

    def passage(self, place: int) -> Passage:
        for kind, spans in (("Caption", self._captions), ("Heading", self._headings)):
            if inside := _span_around(spans, place):
                return Passage(kind, *inside)
        if table := _span_around(self._tables, place):
            start, end = _between(self._row_ends, place, *table)
            return Passage("Table row", start, end)
        start, end = _between(self._breaks, place, 0, len(self.seen))
        return Passage("Sentence", *_between(self._sentence_ends, place, start, end))

    def readable(self, passage: Passage, names: Collection[str], cited: int | None = None) -> list[dict[str, str]]:
        """The passage without its LaTeX, as pieces with `text` or the `name` of a linked number.

        `cited` is the place of one citation. It becomes a piece with `cited`, and all other citations show their keys.
        """
        pieces: list[dict[str, str]] = []

        def add(text: str) -> None:
            if pieces and "text" in pieces[-1]:
                pieces[-1]["text"] += text
            else:
                pieces.append({"text": text})

        place, end = passage.start, min(passage.end, passage.start + 4 * LONGEST)
        while place < end:
            found = TOKEN.search(self.seen, place, end)
            add(self.seen[place:found.start() if found else end])
            if not found:
                break
            if found["word"] in names and found["word"]:
                pieces.append({"name": found["word"]})
            elif found.start() == cited:
                pieces.append({"cited": found["keys"] or ""})
            elif cited is not None and found["cite"] and not found["cite"].endswith("ref"):
                add(f"[{', '.join(key.strip() for key in found['keys'].split(','))}]")
            else:
                add(_plain(found, passage.kind == "Table row"))
            place = found.end()
        return _tidy(pieces)

    def typed(self, numbers: Collection[str]) -> list[tuple[str, int]]:
        """These numbers where they stand in the text as plain digits"""
        if not numbers:
            return []
        wanted = re.compile(r"(?<![\w.\\])(?:" + "|".join(map(re.escape, sorted(numbers, key=len, reverse=True))) + r")(?!\d|\.\d|\s*\\(?:text|line|column|paper)(?:width|height))")
        return [(found[0], found.start()) for found in wanted.finditer(self.seen, self.body) if not _span_around(self._layout, found.start())]

    def _is_escaped(self, place: int) -> bool:
        """In `\\\\meanA` the first two signs are a line break, and `meanA` is only a word."""
        before = place
        while before and self.seen[before - 1] == "\\":
            before -= 1
        return (place - before) % 2 == 1

    @cached_property
    def _lines(self) -> list[int]:
        return [0, *(found.end() for found in re.finditer("\n", self.seen))]

    @cached_property
    def _closing(self) -> dict[int, int]:
        """For each opening brace the place of its partner"""
        open_ones, pairs = [], {}
        for found in BRACES.finditer(self.seen):
            if found[0] == "{":
                open_ones.append(found.start())
            elif found[0] == "}" and open_ones:
                pairs[open_ones.pop()] = found.start()
        return pairs

    def _arguments(self, command: re.Pattern) -> list[tuple[int, int]]:
        return [(found.end() + 1, self._closing[found.end()]) for found in command.finditer(self.seen) if found.end() in self._closing]

    @cached_property
    def _captions(self) -> list[tuple[int, int]]:
        return self._arguments(CAPTION)

    @cached_property
    def _headings(self) -> list[tuple[int, int]]:
        return self._arguments(HEADING)

    @cached_property
    def _tables(self) -> list[tuple[int, int]]:
        """The inside of each table, without the letters for its columns"""
        spans, open_ones = [], []
        for found in ENVIRONMENT.finditer(self.seen):
            if not TABLES.fullmatch(found[2]):
                continue
            if found[1] == "begin":
                open_ones.append(found.end())
            elif open_ones:
                start = open_ones.pop()
                if not open_ones:  # A table inside another one belongs to its row.
                    spans.append((self._after_columns(start), found.start()))
        return spans

    def _after_columns(self, place: int) -> int:
        """A `tabularx` has its width first, so there can be two pairs of braces, and a place in square brackets."""
        for _ in range(3):
            found = NEXT_BRACES.match(self.seen, place)
            if not found or found.end() not in self._closing:
                break
            place = self._closing[found.end()] + 1
        return place

    @cached_property
    def _row_ends(self) -> list[tuple[int, int]]:
        return [found.span() for found in ROW_END.finditer(self.seen)]

    @cached_property
    def _breaks(self) -> list[tuple[int, int]]:
        around = [(self.seen.rfind("\\", 0, start), end + 1) for start, end in (*self._headings, *self._captions)]
        return sorted([*(found.span() for found in BREAK.finditer(self.seen)), *around])

    @cached_property
    def _sentence_ends(self) -> list[tuple[int, int]]:
        """Each as an empty piece at the start of the next sentence"""
        return [(found.end(), found.end()) for found in SENTENCE_END.finditer(self.seen) if _word_before(self.seen, found.start()) not in SHORT_WORDS]

    @cached_property
    def _layout(self) -> list[tuple[int, int]]:
        return [(found.start(), ARGUMENTS.match(self.seen, found.end()).end()) for found in LAYOUT.finditer(self.seen)]


def _without_hidden(text: str) -> tuple[str, list[tuple[int, int]]]:
    """Comments and examples of code lose their letters. Every other letter keeps its place. Also returns where the words of each comment are."""
    parts, comments, place = [], [], 0
    while found := HIDDEN.search(text, place):
        parts.append(text[place:found.start()])
        if found[0] in ("\\\\", "\\%"):
            parts.append(found[0])
            place = found.end()
            continue
        fill = " "
        if found[0] == "%":
            end, fill = text.find("\n", found.start()), COMMENT
        elif found[1]:
            end = text.find(f"\\end{{{found[1]}}}", found.end())
            end = end if end < 0 else end + len(found[1]) + 6
        else:
            end = text.find(text[found.end()], found.end() + 1) + 1 or -1
        end = len(text) if end < 0 else end
        if found[0] == "%":
            comments.append((found.end(), end))
        elif found[1] == "comment":
            close = text.rfind(r"\end{comment}", found.end(), end)
            comments.append((found.end(), end if close < 0 else close))
        parts.append("".join("\n" if letter == "\n" else fill for letter in text[found.start():end]))
        place = end
    return "".join([*parts, text[place:]]), comments


def _span_around(spans: list[tuple[int, int]], place: int) -> tuple[int, int] | None:
    found = bisect_right(spans, (place, float("inf"))) - 1
    return spans[found] if found >= 0 and place < spans[found][1] else None


def _between(ends: list[tuple[int, int]], place: int, start: int, end: int) -> tuple[int, int]:
    """The stretch from the last end before `place` to the next one, inside `start` and `end`"""
    after = bisect_right(ends, (place, float("inf")))
    if after:
        start = max(start, ends[after - 1][1])
    return min(start, place), min(end, ends[after][0]) if after < len(ends) else end


def _word_before(text: str, place: int) -> str:
    return re.split(r"[\s~({]", text[max(0, place - 12):place])[-1].lower()


def _plain(found: re.Match, in_table: bool) -> str:
    if found["word"]:
        return WORDS.get(found["word"], "") + (" " if found["word"] in WORDS and found[0][-1].isspace() else "")
    if found["cite"]:
        return "…" if found["cite"].endswith("ref") else "[…]"
    if found["sign"]:
        return SIGNS.get(found["sign"], found["sign"])
    if found["dash"]:
        return "–" if len(found["dash"]) == 2 else "—"
    if found["quote"]:
        return "“" if found["quote"] == "``" else "”"
    return " " if found["gap"] else " | " if found["cell"] and in_table else ""


def _tidy(pieces: list[dict[str, str]]) -> list[dict[str, str]]:
    """Single spaces, no empty pieces, and not too long"""
    kept: list[dict[str, str]] = []
    length = 0
    for piece in pieces:
        if "text" in piece:
            text = re.sub(r"[ \n\t]+", " ", piece["text"])
            if not kept or kept[-1].get("text", "").endswith(" "):
                text = text.lstrip(" ")
            if length + len(text) > LONGEST:
                text = text[: LONGEST - length] + "…"
            length += len(text)
            piece = {"text": text}
        if piece.get("text") != "":
            kept.append(piece)
        if length >= LONGEST:
            break
    if kept and "text" in kept[-1]:
        kept[-1] = {"text": kept[-1]["text"].rstrip()}
    return [piece for piece in kept if piece.get("text") != ""]
