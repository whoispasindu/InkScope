"""Column formulas such as “A * 2 + sqrt(B)”. Only this small list of functions and signs exists. Nothing runs as code.

A formula can only use columns to its left, so it can never depend on itself. A project stores column IDs instead of
letters (“c1 * 2”), so a formula stays right if a column is removed.
"""
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Protocol

import polars as pl

from .columns import column_letter
from .problems import Problem

MAX_LENGTH = 1_000
MAX_DEPTH = 40
PART = re.compile(r"\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z]+\d*)|(\S))")
FUNCTIONS: dict[str, Callable[[pl.Expr], pl.Expr]] = {
    "sqrt": lambda x: x.sqrt(),
    "ln": lambda x: x.log(),
    "log": lambda x: x.log10(),
    "exp": lambda x: x.exp(),
    "abs": lambda x: x.abs(),
}


class FormulaColumn(Protocol):
    id: str
    kind: str


@dataclass(frozen=True)
class Formula:
    expression: pl.Expr
    uses: frozenset[str]  # Column IDs
    stored: str


def with_letters(stored: str, columns: Sequence[FormulaColumn]) -> str:
    """The formula as the user sees it, with column letters."""
    letters = {column.id: column_letter(i) for i, column in enumerate(columns)}
    return re.sub(r"\bc\d+\b", lambda found: letters.get(found[0], "?"), stored)


def read_formula(text: str, columns: Sequence[FormulaColumn], stored: bool = False) -> Formula:
    """`columns` are the ones to the left. With `stored`, the text has column IDs, otherwise letters."""
    if len(text) > MAX_LENGTH:
        raise Problem(f"A formula can have at most {MAX_LENGTH:,} letters.")
    reader = _Reader(text.strip().removeprefix("=").strip(), columns, stored)
    expression = reader.sum(0)
    if reader.now is not None:
        raise Problem(f"“{reader.now}” is not expected here.")
    return Formula(_finite(expression), frozenset(reader.uses), "".join(reader.out).strip())


def _finite(value: pl.Expr) -> pl.Expr:
    """Dividing by zero or the root of a negative number gives a missing value."""
    return pl.when(value.is_finite()).then(value)


class _Reader:
    def __init__(self, text: str, columns: Sequence[FormulaColumn], stored: bool) -> None:
        self._parts = [next(part for part in found if part) for found in PART.findall(text)]
        self._columns, self._stored = columns, stored
        self._at = 0
        self.uses: set[str] = set()
        self.out: list[str] = []

    @property
    def now(self) -> str | None:
        return self._parts[self._at] if self._at < len(self._parts) else None

    def _take(self, write: str | None = None) -> str:
        part = self.now
        if part is None:
            raise Problem("The formula is not finished.")
        self._at += 1
        self.out.append(part if write is None else write)
        return part

    def _need(self, part: str) -> None:
        if self.now != part:
            raise Problem("A closing bracket is missing." if part == ")" else f"Add {part} after the function name.")
        self._take()

    def sum(self, depth: int) -> pl.Expr:
        value = self._product(depth)
        while self.now in ("+", "-"):
            plus = self._take(f" {self.now} ").strip() == "+"
            value = value + self._product(depth) if plus else value - self._product(depth)
        return value

    def _product(self, depth: int) -> pl.Expr:
        value = self._power(depth)
        while self.now in ("*", "/"):
            times = self._take(f" {self.now} ").strip() == "*"
            value = value * self._power(depth) if times else _finite(value / self._power(depth))
        return value

    def _power(self, depth: int) -> pl.Expr:
        value = self._one(depth)
        if self.now != "^":
            return value
        self._take()
        return _finite(value ** self._power(depth + 1))

    def _one(self, depth: int) -> pl.Expr:
        if depth > MAX_DEPTH:
            raise Problem("This formula has too many brackets inside each other.")
        place = len(self.out)
        part = self._take()
        if part in ("-", "+"):
            value = self._power(depth + 1)
            return -value if part == "-" else value
        if part == "(":
            value = self.sum(depth + 1)
            self._need(")")
            return value
        if part[0].isdigit() or (part[0] == "." and len(part) > 1):
            return pl.lit(float(part), dtype=pl.Float64)
        if self.now == "(" and part.lower() in FUNCTIONS:
            self.out[place] = part.lower()
            self._need("(")
            value = self.sum(depth + 1)
            self._need(")")
            return _finite(FUNCTIONS[part.lower()](value))
        if part.lower() in FUNCTIONS and self._column(part) is None:
            raise Problem("Add ( after the function name.")
        column = self._column(part)
        if column is None:
            raise Problem(self._unknown(part))
        if column.kind != "number":
            raise Problem(f"Column {part.upper()} does not hold numbers, so it cannot be used in a formula.")
        self.out[place] = column.id
        self.uses.add(column.id)
        return pl.col(column.id)

    def _column(self, part: str) -> FormulaColumn | None:
        for i, column in enumerate(self._columns):
            if part == column.id if self._stored else part.upper() == column_letter(i):
                return column
        return None

    @staticmethod
    def _unknown(part: str) -> str:
        if re.fullmatch(r"[A-Za-z]{1,3}\d+", part):
            return f"“{part}” is one cell. A formula works on whole columns, such as {part.rstrip('0123456789').upper()}."
        if re.fullmatch(r"[A-Za-z]{1,3}", part):
            return f"There is no column {part.upper()} to the left of this one."
        return f"“{part}” is not a column or a function."
