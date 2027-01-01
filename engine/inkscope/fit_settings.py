"""The settings of a curve fit, and those of smoothing, baselines and peaks. They are parts of `AnalysisSettings`."""
import re
from dataclasses import dataclass, replace
from typing import Any

from .checked_values import list_of, number, one_of, parts, refuse, text, word, yes_no
from .expression_reader import MAX_LENGTH
from .graph_records import KEY
from .problems import Problem

FUNCTIONS = ("gaussian", "lorentzian", "decay", "rise", "power", "polynomial", "own")
WEIGHTS = ("same", "counts", "relative")
SMOOTHINGS = ("none", "polynomial", "mean")
BASELINES = ("none", "auto", "ends", "points")
DIRECTIONS = ("up", "down")
SHAPES = ("none", "gaussian", "lorentzian")
MOST_PARAMETERS = 50  # Also of names that the equation does not have now, so their values come back with them.
MOST_PLACES = 500
PARAMETER = re.compile(rf"[A-Za-z][A-Za-z0-9_]{{0,{MAX_LENGTH - 1}}}")


@dataclass(frozen=True)
class ParameterSettings:
    """What the user chose for one parameter. None is chosen by InkScope."""

    name: str
    start: float | None = None
    low: float | None = None
    high: float | None = None
    fixed: bool = False


@dataclass(frozen=True)
class CurveSettings:
    function: str = "gaussian"
    order: int = 3  # Of the polynomial
    equation: str = "y0 + A*exp(-x/t)"  # For “own”. It can be wrong, because the report says what is wrong with it.
    weights: str = "same"  # “counts” is 1 / Y, and “relative” is 1 / Y².
    parameters: tuple[ParameterSettings, ...] = ()


@dataclass(frozen=True)
class Place:
    """A place on one curve that the user clicked"""

    curve: str  # The key of the dataset
    x: float


@dataclass(frozen=True)
class Knot(Place):
    """A point of a baseline that the user chose"""

    y: float


@dataclass(frozen=True)
class SignalSettings:
    smoothing: str = "none"  # “polynomial” is the method of Savitzky and Golay.
    width: int = 11  # How many points smooth one point
    order: int = 2
    baseline: str = "none"
    stiffness: int = 6  # Of the automatic baseline. 9 is almost a straight line.
    knots: tuple[Knot, ...] = ()
    direction: str = "up"  # Where the peaks point to
    least: float = 3.0  # A peak must stand out by this part of the strongest one, in percent.
    apart: float | None = None  # The smallest distance of two peaks, in the unit of X. None is chosen by InkScope.
    shape: str = "none"  # Fits all peaks together with this shape
    added: tuple[Place, ...] = ()
    removed: tuple[Place, ...] = ()

    def of_curves(self, new_keys: dict[str, str]) -> "SignalSettings":
        """The clicked places, for curves that have other keys now"""
        def moved[P: Place](places: tuple[P, ...]) -> tuple[P, ...]:
            return tuple(replace(place, curve=new_keys.get(place.curve, place.curve)) for place in places)

        return replace(self, knots=moved(self.knots), added=moved(self.added), removed=moved(self.removed))


def read_curve(value: Any) -> CurveSettings:
    data = parts(value, CurveSettings)
    parameters = tuple(_parameter(item) for item in list_of(data["parameters"], MOST_PARAMETERS))
    if len({one.name for one in parameters}) != len(parameters):
        refuse()
    return CurveSettings(one_of(data["function"], FUNCTIONS), _whole(data["order"], 2, 6), text(data["equation"], MAX_LENGTH), one_of(data["weights"], WEIGHTS), parameters)


def _parameter(value: Any) -> ParameterSettings:
    data = parts(value, ParameterSettings)
    found = ParameterSettings(word(data["name"], PARAMETER), *(_or_none(data[key]) for key in ("start", "low", "high")), yes_no(data["fixed"]))
    if found.low is not None and found.high is not None and found.low >= found.high:
        raise Problem("“At least” must be smaller than “At most”.")
    if found.fixed and found.start is None:
        raise Problem("A fixed parameter needs a value.")
    return found


def read_signal(value: Any) -> SignalSettings:
    data = parts(value, SignalSettings)
    found = SignalSettings(
        one_of(data["smoothing"], SMOOTHINGS), _whole(data["width"], 3, 201), _whole(data["order"], 2, 4),
        one_of(data["baseline"], BASELINES), _whole(data["stiffness"], 3, 9), tuple(_knot(item) for item in list_of(data["knots"], MOST_PLACES)),
        one_of(data["direction"], DIRECTIONS), number(data["least"], 0, 100), None if data["apart"] is None else number(data["apart"], 0),
        one_of(data["shape"], SHAPES), *(tuple(_place(item) for item in list_of(data[key], MOST_PLACES)) for key in ("added", "removed")),
    )
    if found.width % 2 == 0:
        raise Problem("The number of points must be odd, so that each point has as many neighbors on the left as on the right.")
    if found.smoothing == "polynomial" and found.width < found.order + 2:
        raise Problem(f"Order {found.order} needs at least {(found.order + 2) | 1} points.")
    if found.least <= 0:
        raise Problem("The smallest height must be above 0.")
    return found


def _place(value: Any) -> Place:
    data = parts(value, Place)
    return Place(word(data["curve"], KEY), number(data["x"]))


def _knot(value: Any) -> Knot:
    data = parts(value, Knot)
    return Knot(word(data["curve"], KEY), number(data["x"]), number(data["y"]))


def _or_none(value: Any) -> float | None:
    return None if value is None else number(value)


def _whole(value: Any, least: int, most: int) -> int:
    if type(value) is not int or not least <= value <= most:
        refuse()
    return value
