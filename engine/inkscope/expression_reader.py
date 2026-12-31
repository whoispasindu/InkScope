"""Reads calculations that a user typed, such as “A * 2 + sqrt(B)”. Column formulas and equations for a fit share it.

Only the functions of a reader and these signs exist. Nothing runs as code.
"""
import re
from abc import ABC, abstractmethod
from collections.abc import Callable, Mapping
from typing import Any, ClassVar

from .problems import Problem

MAX_LENGTH = 1_000
MAX_DEPTH = 40
NUMBER = r"\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?"


class ExpressionReader[Value](ABC):
    """`Value` can be anything that knows + − * / and **."""

    functions: ClassVar[Mapping[str, Callable[[Any], Any]]]
    name_pattern: ClassVar[str]
    what: ClassVar[str]  # In messages: “formula” or “equation”

    def __init__(self, text: str) -> None:
        if len(text) > MAX_LENGTH:
            raise Problem(f"{'An' if self.what[0] in 'aeiou' else 'A'} {self.what} can have at most {MAX_LENGTH:,} letters.")
        parts = re.findall(rf"\s*(?:({NUMBER})|({self.name_pattern})|(\S))", text)
        self._parts = [next(part for part in found if part) for found in parts]
        self._at = 0
        self.out: list[str] = []

    @abstractmethod
    def number(self, value: float) -> Value: ...

    @abstractmethod
    def named(self, name: str, place: int) -> Value:
        """The value of a name. `place` is its place in `out`, for a reader that stores another name."""

    def is_name(self, part: str) -> bool:
        """True if this part names a value, although a function has the same name."""
        return False

    def finite(self, value: Value) -> Value:
        """Called after each step that may have no result, such as a division."""
        return value

    def read(self) -> Value:
        value = self._sum(0)
        if self.now is not None:
            raise Problem(self.unexpected(self.now))
        return value

    def unexpected(self, part: str) -> str:
        return f"“{part}” is not expected here."

    @property
    def now(self) -> str | None:
        return self._parts[self._at] if self._at < len(self._parts) else None

    @property
    def before(self) -> str:
        """The part that was read last"""
        return self._parts[self._at - 1] if self._at else ""

    def _take(self, write: str | None = None) -> str:
        part = self.now
        if part is None:
            raise Problem(f"The {self.what} is not finished.")
        self._at += 1
        self.out.append(part if write is None else write)
        return part

    def _need(self, part: str) -> None:
        if self.now != part:
            raise Problem("A closing bracket is missing." if part == ")" else f"Add {part} after the function name.")
        self._take()

    def _sum(self, depth: int) -> Value:
        value = self._product(depth)
        while self.now in ("+", "-"):
            plus = self._take(f" {self.now} ").strip() == "+"
            value = value + self._product(depth) if plus else value - self._product(depth)
        return value

    def _product(self, depth: int) -> Value:
        value = self._power(depth)
        while self.now in ("*", "/"):
            times = self._take(f" {self.now} ").strip() == "*"
            value = value * self._power(depth) if times else self.finite(value / self._power(depth))
        return value

    def _power(self, depth: int) -> Value:
        value = self._one(depth)
        if self.now != "^":
            return value
        self._take()
        return self.finite(value ** self._power(depth + 1))

    def _one(self, depth: int) -> Value:
        if depth > MAX_DEPTH:
            raise Problem(f"This {self.what} has too many brackets inside each other.")
        place = len(self.out)
        part = self._take()
        if part in ("-", "+"):
            value = self._power(depth + 1)
            return -value if part == "-" else value
        if part == "(":
            value = self._sum(depth + 1)
            self._need(")")
            return value
        if re.fullmatch(NUMBER, part):
            return self.number(float(part))
        function = self.functions.get(part.lower())
        if function and self.now == "(":
            self.out[place] = part.lower()
            self._need("(")
            value = self._sum(depth + 1)
            self._need(")")
            return self.finite(function(value))
        if function and not self.is_name(part):
            raise Problem("Add ( after the function name.")
        return self.named(part, place)
