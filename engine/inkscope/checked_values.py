"""Reads the values of saved settings. Refuses everything that InkScope could not have written itself."""
import math
import re
from dataclasses import fields
from typing import Any

from .ids import COLUMN_ID
from .problems import Problem

LARGEST = 1e300
MOST_DECIMALS = 10


def refuse() -> None:
    raise Problem("These settings cannot be read.")


def parts(value: Any, cls: type) -> dict[str, Any]:
    if not isinstance(value, dict) or set(value) != {item.name for item in fields(cls)}:
        refuse()
    return value


def text(value: Any, most: int) -> str:
    if not isinstance(value, str) or len(value) > most:
        refuse()
    return value


def word(value: Any, pattern: re.Pattern) -> str:
    if not isinstance(value, str) or not pattern.fullmatch(value):
        refuse()
    return value


def column_or_none(value: Any) -> str:
    return "" if value == "" else word(value, COLUMN_ID)


def one_of(value: Any, allowed: tuple[str, ...]) -> str:
    if value not in allowed:
        refuse()
    return value


def yes_no(value: Any) -> bool:
    if type(value) is not bool:
        refuse()
    return value


def number(value: Any, least: float = -LARGEST, most: float = LARGEST) -> float:
    if type(value) not in (int, float) or not math.isfinite(value) or not least <= value <= most:
        refuse()
    return float(value)


def list_of(value: Any, most: int) -> list[Any]:
    if not isinstance(value, (list, tuple)) or len(value) > most:
        refuse()
    return list(value)
