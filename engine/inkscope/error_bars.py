"""Error bars: from repeated rows, or from a column that already holds the errors."""
import math
import re

from .student_t import t_quantile_95
from .worksheet import Worksheet

# “CI” alone is not enough: it can also be 90% or 99%.
NAMED = {"sd": "sd", "std": "sd", "stdev": "sd", "se": "se", "sem": "se", "ci95": "ci95"}


def error_of_mean(count: int, sd: float | None, show: str) -> float | None:
    """The length of the error bar on a mean of `count` rows. One row alone has no error."""
    if show == "none" or count < 2 or sd is None:
        return None
    if show == "sd":
        return sd
    standard_error = sd / math.sqrt(count)
    return standard_error if show == "se" else standard_error * t_quantile_95(count)


def error_column(sheet: Worksheet, y: str) -> str | None:
    """The column directly right of `y`, if its role is “Y error”"""
    ids = [column.id for column in sheet.record.columns]
    after = sheet.record.columns[ids.index(y) + 1 :][:1]
    return next((column.id for column in after if column.role == "Y error" and column.kind == "number"), None)


def named_error(name: str) -> str:
    """What the errors are, if the name of their column says so. Otherwise the user must say it."""
    return next((NAMED[word] for word in re.split(r"[^a-z0-9]+", name.lower()) if word in NAMED), "none")
