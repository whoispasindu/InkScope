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
from .expression_reader import ExpressionReader
from .problems import Problem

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
    reader = _FormulaReader(text.strip().removeprefix("=").strip(), columns, stored)
    expression = reader.read()
    return Formula(reader.finite(expression), frozenset(reader.uses), "".join(reader.out).strip())


class _FormulaReader(ExpressionReader[pl.Expr]):
    functions = FUNCTIONS
    name_pattern = r"[A-Za-z]+\d*"
    what = "formula"

    def __init__(self, text: str, columns: Sequence[FormulaColumn], stored: bool) -> None:
        super().__init__(text)
        self._columns, self._stored = columns, stored
        self.uses: set[str] = set()

    def finite(self, value: pl.Expr) -> pl.Expr:
        """Dividing by zero or the root of a negative number gives a missing value."""
        return pl.when(value.is_finite()).then(value)

    def number(self, value: float) -> pl.Expr:
        return pl.lit(value, dtype=pl.Float64)

    def is_name(self, part: str) -> bool:
        return self._column(part) is not None

    def named(self, name: str, place: int) -> pl.Expr:
        column = self._column(name)
        if column is None:
            raise Problem(self._unknown(name))
        if column.kind != "number":
            raise Problem(f"Column {name.upper()} does not hold numbers, so it cannot be used in a formula.")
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
