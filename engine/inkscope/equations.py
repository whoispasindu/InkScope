"""Equations for a fit, such as “A * exp(-x / t) + y0”, with their exact slopes.

`x` and the functions below are known. Every other name is a parameter that the fit has to find.
"""
import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any

import numpy as np

from .expression_reader import ExpressionReader
from .problems import Problem

MOST_PARAMETERS = 10
OTHER_SIGNS = str.maketrans({"−": "-", "–": "-", "·": "*", "×": "*", "÷": "/"})


@dataclass(frozen=True)
class Sloped:
    """A value, and how fast it changes with each parameter that is in it. So no slope is ever an estimate."""

    value: Any  # A number or an array
    slopes: dict[str, Any] = field(default_factory=dict)

    def through(self, value: Any, slope: Any) -> "Sloped":
        """After a function with this slope"""
        return Sloped(value, {name: one * slope for name, one in self.slopes.items()})

    def __add__(self, other: "Sloped") -> "Sloped":
        return _joined(self.value + other.value, (self, 1.0), (other, 1.0))

    def __sub__(self, other: "Sloped") -> "Sloped":
        return _joined(self.value - other.value, (self, 1.0), (other, -1.0))

    def __mul__(self, other: "Sloped") -> "Sloped":
        return _joined(self.value * other.value, (self, other.value), (other, self.value))

    def __truediv__(self, other: "Sloped") -> "Sloped":
        value = np.divide(self.value, other.value)
        return _joined(value, (self, np.divide(1.0, other.value)), (other, -np.divide(value, other.value)))

    def __pow__(self, other: "Sloped") -> "Sloped":
        value = np.power(np.asarray(self.value, dtype=float), other.value)
        by_base = other.value * np.power(np.asarray(self.value, dtype=float), np.subtract(other.value, 1.0)) if self.slopes else 0.0
        # 0 to a positive power stays 0, whatever the power is.
        by_power = value * np.where(np.equal(self.value, 0), 0.0, np.log(np.where(np.equal(self.value, 0), 1.0, self.value))) if other.slopes else 0.0
        return _joined(value, (self, by_base), (other, by_power))

    def __neg__(self) -> "Sloped":
        return self.through(-self.value, -1.0)


def _joined(value: Any, *parts: tuple[Sloped, Any]) -> Sloped:
    slopes: dict[str, Any] = {}
    for part, times in parts:
        for name, slope in part.slopes.items():
            slopes[name] = slopes.get(name, 0.0) + slope * times
    return Sloped(value, slopes)


# Each function with its slope: from the value inside, and from the result.
FUNCTIONS: dict[str, tuple[Callable[[Any], Any], Callable[[Any, Any], Any]]] = {
    "exp": (np.exp, lambda _, y: y),
    "ln": (np.log, lambda x, _: np.divide(1.0, x)),
    "log": (np.log10, lambda x, _: np.divide(1.0 / math.log(10), x)),
    "sqrt": (np.sqrt, lambda _, y: np.divide(0.5, y)),
    "abs": (np.abs, lambda x, _: np.sign(x)),
    "sin": (np.sin, lambda x, _: np.cos(x)),
    "cos": (np.cos, lambda x, _: -np.sin(x)),
    "tan": (np.tan, lambda _, y: 1.0 + y * y),
}

type Inputs = dict[str, Any]


class _Step:
    """A part of an equation that can be calculated again and again with other numbers"""

    def __init__(self, run: Callable[[Inputs], Sloped]) -> None:
        self.run = run

    def __add__(self, other: "_Step") -> "_Step":
        return _Step(lambda now: self.run(now) + other.run(now))

    def __sub__(self, other: "_Step") -> "_Step":
        return _Step(lambda now: self.run(now) - other.run(now))

    def __mul__(self, other: "_Step") -> "_Step":
        return _Step(lambda now: self.run(now) * other.run(now))

    def __truediv__(self, other: "_Step") -> "_Step":
        return _Step(lambda now: self.run(now) / other.run(now))

    def __pow__(self, other: "_Step") -> "_Step":
        return _Step(lambda now: self.run(now) ** other.run(now))

    def __neg__(self) -> "_Step":
        return _Step(lambda now: -self.run(now))


def _use(function: Callable[[Any], Any], slope: Callable[[Any, Any], Any]) -> Callable[[_Step], _Step]:
    def apply(inside: _Step) -> _Step:
        def run(now: Inputs) -> Sloped:
            at = inside.run(now)
            value = function(at.value)
            return at.through(value, slope(at.value, value)) if at.slopes else Sloped(value)
        return _Step(run)
    return apply


class _EquationReader(ExpressionReader[_Step]):
    functions = {name: _use(*parts) for name, parts in FUNCTIONS.items()}  # noqa: RUF012
    name_pattern = r"[A-Za-z][A-Za-z0-9_]*"
    what = "equation"

    def __init__(self, text: str) -> None:
        super().__init__(text)
        self.parameters: list[str] = []
        self.has_x = False

    def number(self, value: float) -> _Step:
        return _Step(lambda _: Sloped(value))

    def named(self, name: str, place: int) -> _Step:
        if self.now == "(":
            raise Problem(f"“{name}” is not a function here. You can use {', '.join(FUNCTIONS)}. To multiply, write * before the bracket.")
        if not name[0].isalpha():
            raise Problem(self.unexpected(name))
        if name.lower() == "pi":
            return self.number(math.pi)
        if name in ("x", "X"):
            self.has_x = True
            return _Step(lambda now: Sloped(now["x"]))
        if name not in self.parameters:
            self.parameters.append(name)
        return _Step(lambda now: Sloped(now[name], {name: 1.0}))

    def unexpected(self, part: str) -> str:
        if self.before and (part[0].isalnum() or part[0] in "(.") and (self.before[-1].isalnum() or self.before[-1] in ")_."):
            return f"Write * between “{self.before}” and “{part}”."
        return super().unexpected(part)


@dataclass(frozen=True)
class Equation:
    text: str
    parameters: tuple[str, ...]
    _step: _Step

    def at(self, x: np.ndarray, values: Sequence[float]) -> tuple[np.ndarray, np.ndarray]:
        """Y at each X, and one row of slopes for each parameter. NaN or infinite where there is no value."""
        with np.errstate(all="ignore"):
            found = self._step.run({"x": x, **{name: float(value) for name, value in zip(self.parameters, values, strict=True)}})
        rows = [np.broadcast_to(np.asarray(found.slopes.get(name, 0.0), dtype=float), x.shape) for name in self.parameters]
        return np.array(np.broadcast_to(np.asarray(found.value, dtype=float), x.shape)), np.array(rows)


@lru_cache(maxsize=64)
def read_equation(text: str) -> Equation:
    """Says in plain words what is wrong with an equation, or returns it ready to calculate."""
    right = text.translate(OTHER_SIGNS).strip()
    left, sign, rest = right.partition("=")
    if sign and left.strip().lower() == "y":
        right = rest.strip()
    if not right:
        raise Problem("Type an equation, for example A*exp(-x/t) + y0.")
    reader = _EquationReader(right)
    step = reader.read()
    if not reader.has_x:
        raise Problem("The equation needs x.")
    if not reader.parameters:
        raise Problem("The equation needs at least one parameter, such as A.")
    if len(reader.parameters) > MOST_PARAMETERS:
        raise Problem(f"An equation can have at most {MOST_PARAMETERS} parameters. This one has {len(reader.parameters)}.")
    return Equation(right, tuple(reader.parameters), step)
