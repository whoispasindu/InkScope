"""Reads what a person types or pastes into the worksheet. What is not clear is refused, never guessed."""
import csv
import datetime
import io
import re
from dataclasses import dataclass

from .cells import DEFAULT_MISSING, TOO_LARGE, is_date, is_number, tidy_number
from .problems import Problem

Value = float | str | datetime.datetime | None

MAX_TEXT = 32_767  # In one cell, the same as Excel
UNCLEAR = re.compile(r"[+-]?[1-9]\d{0,2}(,\d{3})+")  # 1,234 is 1234 for some people and 1.234 for others.
THOUSANDS = re.compile(r"[+-]?\d{1,3}(,\d{3})+(\.\d*)?([eE][+-]?\d+)?")


@dataclass(frozen=True)
class Refused:
    reason: str


def read_value(text: str, kind: str, comma: str = "unclear") -> Value | Refused:
    """The value for a column of this kind. `comma` says what a comma in a number means: decimal, thousands or unclear."""
    text = text.strip()
    if not text:
        return None
    if kind == "text":
        return text if len(text) <= MAX_TEXT else Refused("is too long for one cell")
    if text in DEFAULT_MISSING:
        return None
    if kind == "date":
        return datetime.datetime.fromisoformat(text) if _is_real_date(text) else Refused("is not a date such as 2026-12-31")
    return _number(tidy_number(text), comma)


def read_block(text: str) -> list[list[str]]:
    """Cells from Excel or another table: tabs between cells, and quotes around a cell with more than one line."""
    lines = text.replace("\r\n", "\n").replace("\r", "\n").removesuffix("\n")
    if '"' not in lines:
        return [line.split("\t") for line in lines.split("\n")]
    csv.field_size_limit(len(lines) + 1)
    try:
        return list(csv.reader(io.StringIO(lines, newline=""), delimiter="\t", strict=False))
    except csv.Error as error:
        raise Problem("The copied cells cannot be read.") from error


def comma_meaning(cells: list[str]) -> str:
    """Decides for a whole block, because its cells come from one program."""
    with_comma = [cell.strip() for cell in cells if "," in cell]
    if not with_comma:
        return "unclear"
    decimal = any(is_number(cell, "comma") and not UNCLEAR.fullmatch(cell) for cell in with_comma)
    thousands = any("." in cell and THOUSANDS.fullmatch(cell) for cell in with_comma)
    return "unclear" if decimal == thousands else "decimal" if decimal else "thousands"


def _number(text: str, comma: str) -> float | Refused:
    if "," in text:
        if comma == "unclear" and UNCLEAR.fullmatch(text):
            return Refused(f"could mean {text.replace(',', '')} or {text.replace(',', '.')}. Type it without the comma, or with a point")
        if comma == "thousands":
            text = text.replace(",", "") if THOUSANDS.fullmatch(text) else text
        else:
            text = text.replace(",", ".") if text.count(",") == 1 and "." not in text else text
    if not is_number(text, "point"):
        return Refused("is not a number")
    number = float(text)
    return number if abs(number) != float("inf") else Refused(TOO_LARGE.lower())


def _is_real_date(text: str) -> bool:
    if not is_date(text):
        return False
    try:
        datetime.datetime.fromisoformat(text)
    except ValueError:
        return False
    return True
