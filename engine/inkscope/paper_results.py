"""The results of a report that a paper can use: each with a fixed key, a name for the user, and how it is written in the text."""
import re
import unicodedata
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Context, Decimal
from math import floor, log10

from .analysis_records import AnalysisSettings
from .checked_values import MOST_DECIMALS
from .plain_table import ResultTable
from .problems import Problem
from .result_table import result_tables
from .source_rows import Cancelled
from .worksheet import Worksheet

WHOLE = {"count", "same", "row", "excluded"}  # These are counted, so they never have decimals.
P_DECIMALS = 3
# The start of a name in LaTeX. A name can have letters only.
SHORT = {
    "count": "n", "ci95": "ci", "q1": "lowerQuartile", "q3": "upperQuartile", "r2": "rsq", "adjusted_r2": "adjustedRsq", "residual_sd": "residualSd", "slope_se": "slopeSe", "slope_ci95": "slopeCi",
    "intercept_se": "interceptSe", "intercept_ci95": "interceptCi", "x_low": "fromX", "x_high": "toX", "x_from": "fromX", "x_to": "toX", "df2": "dfInside", "low": "ciLow", "high": "ciHigh", "difference": "diff",
}
DIGITS = ("Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine")
LONGEST_NAME = 40
EXACT = Context(prec=400)  # Enough for every number that a computer knows


@dataclass(frozen=True)
class Result:
    key: str
    name: str
    value: float
    unit: str
    digits: str  # All of them
    decimals: int  # A good start
    short: str  # A good name in LaTeX

    @property
    def is_p(self) -> bool:
        return is_p(self.key)

    @property
    def is_whole(self) -> bool:
        return is_whole(self.key)


def is_p(key: str) -> bool:
    return _column(key) == "p"


def is_whole(key: str) -> bool:
    return _column(key) in WHOLE


def row_of(key: str) -> tuple[str, str]:
    """The table of a result and its row, such as the key of a group"""
    table, _, rest = key.partition(":")
    return table, rest.partition(":")[2]


def _column(key: str) -> str:
    return key.split(":", 2)[1] if key.count(":") >= 2 else ""


def paper_results(sheet: Worksheet, settings: AnalysisSettings, cancelled: Cancelled) -> list[Result]:
    """Every number of a report that has a value now"""
    if settings.kind == "smooth":
        raise Problem("This report makes a new curve and has no single numbers. Link the graph with the curve instead.")
    tables = result_tables(sheet, settings, cancelled)
    return [result for table in tables for result in _results(table, settings)]


def _results(table: ResultTable, settings: AnalysisSettings) -> list[Result]:
    found = []
    for key, row in zip(table.keys, table.rows, strict=True):
        place = f"peak {row[1]}, {row[0]}" if table.kind == "peaks" else row[0]
        for column, digits in zip(table.columns, row, strict=True):
            if not column.key or not digits:
                continue
            value = float(digits)
            whole_key = f"{table.kind}:{column.key}:{key}"
            found.append(Result(whole_key, f"{column.name}, {place}", value, column.unit, digits, _decimals(whole_key, value, settings.decimals), _short_name(f"{column.name} value" if column.key == "value" else column.key, "" if table.kind == "test" else place)))
    return found


def written(key: str, value: float, decimals: int) -> str:
    """The number as the reader sees it. A p value brings its sign, because a very small one is only “< 0.001”. Halves are rounded up, as on the screen."""
    if is_whole(key):
        decimals = 0
    if is_p(key):
        least = Decimal(1).scaleb(-decimals)
        return f"< {least}" if Decimal(value) < least else f"= {_rounded(value, decimals)}"
    return f"{_rounded(value, decimals)}".replace("-", "−")


def difference(key: str, before: str, after: str) -> str:
    """Between two written numbers, so it agrees with what the reader sees. Empty if one of them has no exact value."""
    if before.startswith("<") or after.startswith("<") or not before or not after:
        return ""
    old, new = (Decimal(text.removeprefix("= ").replace("−", "-")) for text in (before, after))
    change = new - old
    return f"{change:+f}".replace("-", "−") if change else ""


def _rounded(value: float, decimals: int) -> str:
    text = f"{Decimal(value).quantize(Decimal(1).scaleb(-decimals), ROUND_HALF_UP, EXACT):f}"
    return text.removeprefix("-") if not text.strip("-0.") else text


def _decimals(key: str, value: float, chosen: int) -> int:
    if is_whole(key):
        return 0
    if is_p(key):
        return P_DECIMALS
    if chosen >= 0:
        return chosen
    return min(MOST_DECIMALS, max(0, 2 - floor(log10(abs(value))))) if value else 1


def _short_name(key: str, place: str) -> str:
    """“meanBatchA” for the mean of “batch A”. Digits become words, and other letters lose their accents."""
    first, _, more = key.partition(".")
    return (_letters(SHORT.get(first, first), False) + _letters(more, True).replace("Value", "") + _letters(place, True))[:LONGEST_NAME] or "number"


def _letters(text: str, large_start: bool) -> str:
    plain = "".join(DIGITS[int(letter)] if letter in "0123456789" else letter for letter in unicodedata.normalize("NFKD", text))
    words = re.findall(r"[A-Za-z]+", "".join(letter for letter in plain if not unicodedata.combining(letter)))
    joined = "".join(word[0].upper() + word[1:] for word in words)
    return joined if large_start else joined[:1].lower() + joined[1:]
