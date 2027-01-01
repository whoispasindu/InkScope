"""The text of a BibTeX field in three forms: as it stands in the file, as a person types it, and as a reader sees it."""
import re
import unicodedata

from .latex_text import WORDS

ACCENTS = {
    "'": "\u0301", "`": "\u0300", "^": "\u0302", '"': "\u0308", "~": "\u0303", "=": "\u0304", ".": "\u0307",
    "u": "\u0306", "v": "\u030c", "H": "\u030b", "c": "\u0327", "k": "\u0328", "r": "\u030a", "d": "\u0323", "b": "\u0331",
}
LETTERS = {
    "ss": "ß", "ae": "æ", "AE": "Æ", "oe": "œ", "OE": "Œ", "o": "ø", "O": "Ø", "l": "ł", "L": "Ł", "aa": "å", "AA": "Å",
    "i": "ı", "j": "ȷ", "dh": "ð", "DH": "Ð", "th": "þ", "TH": "Þ", "dj": "đ", "DJ": "Đ", "ng": "ŋ", "NG": "Ŋ",
}
SIGNS = {"textendash": "–", "textemdash": "—", "textquoteright": "’", "textquoteleft": "‘", "textquotedblleft": "“", "textquotedblright": "”", "textregistered": "®", "texttrademark": "™", "copyright": "©", "textasciitilde": "~", "textbackslash": "\\"}

_LETTER = r"(?:\{\s*(?:\\(?P<{0}a>[ij])(?![A-Za-z])|(?P<{0}b>[^\W\d_]))\s*\}|\\(?P<{0}c>[ij])(?![A-Za-z])|(?P<{0}d>[^\W\d_]))"
ACCENT = re.compile(r"\{?\\(?:(?P<sign>['`^\"~=.])\s*" + _LETTER.replace("{0}", "s") + r"|(?P<word>[uvHckrdb])(?:\s+|(?=[\\{]))" + _LETTER.replace("{0}", "w") + ")")
SPECIAL = re.compile(r"(\{?)\\(" + "|".join(sorted((*LETTERS, *SIGNS), key=len, reverse=True)) + r")(?![A-Za-z])(\{\}|[ \t]*)(\}?)")
TYPED = re.compile(r"\\([&%#_$])|(?<!\\)(---?)|(?<!\\)(~)")
TO_LATEX = re.compile(r"(?<!\\)[&%#_]|[–—]")
FORMULA = re.compile(r"(?<!\\)\$[^$]*(?<!\\)\$")
SEEN = re.compile(r"\\([A-Za-z]+)[ \t]*(?:\{\})?|\\(.)|[{}$]|``|''|---?|~", re.DOTALL)
SEEN_SIGNS = {"``": "“", "''": "”", "--": "–", "---": "—", "~": " "}
SPACES = re.compile(r"[ \t\n]+")


def _accented(found: re.Match) -> str:
    letter = next(found[name] for name in ("sa", "sb", "sc", "sd", "wa", "wb", "wc", "wd") if found[name])
    return unicodedata.normalize("NFC", letter + ACCENTS[found["sign"] or found["word"]])


def with_letters(value: str) -> str:
    """{\\"u}, \\"{u} and \\"u all become ü. The brackets around such a letter go away with it."""
    parts, place = [], 0
    while found := ACCENT.search(value, place):
        start, end = found.span()
        if value[start] == "{":
            if value.startswith("}", end):
                end += 1
            else:
                start += 1
        parts += [value[place:start], _accented(found)]
        place = end
    value = "".join([*parts, value[place:]])

    def special(one: re.Match) -> str:
        sign = LETTERS.get(one[2]) or SIGNS[one[2]]
        opened, closed = bool(one[1]), bool(one[4])
        return sign if opened == closed else (one[1] + sign + one[4])
    return SPECIAL.sub(special, value)


def typed(value: str) -> str:
    """The form for an input field. Brackets that protect large letters stay, and so do formulas and other commands."""
    def sign(found: re.Match) -> str:
        return found[1] or ({"--": "–", "---": "—"}[found[2]] if found[2] else " ")
    return _outside_formulas(with_letters(value), TYPED, sign)


def latex(words: str) -> str:
    """What a person typed, as it goes into a file. `&` and `%` have a meaning in LaTeX, so they get a backslash."""
    def sign(found: re.Match) -> str:
        return {"–": "--", "—": "---"}.get(found[0]) or f"\\{found[0]}"
    return _outside_formulas(SPACES.sub(" ", words).strip(), TO_LATEX, sign)


def _outside_formulas(value: str, pattern: re.Pattern, change) -> str:
    parts, place = [], 0
    for formula in FORMULA.finditer(value):
        parts += [pattern.sub(change, value[place:formula.start()]), formula[0]]
        place = formula.end()
    return "".join([*parts, pattern.sub(change, value[place:])])


def readable(value: str) -> str:
    """Without any LaTeX, for lists and for the search"""
    def seen(found: re.Match) -> str:
        if found[1]:
            return WORDS.get(found[1], "")
        return found[2] or SEEN_SIGNS.get(found[0], "")
    flat = FORMULA.sub(lambda formula: re.sub(r"(?<!\\)[_^]", "", formula[0]), with_letters(value))
    return SPACES.sub(" ", SEEN.sub(seen, flat)).strip()


def fits(value: str) -> bool:
    """True if every { has its }. Otherwise the text would break the whole file."""
    depth = 0
    for sign in re.findall(r"[{}]", value):
        depth += 1 if sign == "{" else -1
        if depth < 0:
            return False
    return not depth
