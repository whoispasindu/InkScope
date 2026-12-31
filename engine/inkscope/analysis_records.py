"""The settings of an analysis: which data it uses and how.

An analysis keeps no results. They are calculated from the table each time, so they can never be out of date.
"""
from dataclasses import asdict, dataclass, field
from typing import Any

from .checked_values import MOST_DECIMALS, column_or_none, list_of, number, one_of, parts, refuse, word, yes_no
from .fit_settings import CurveSettings, SignalSettings, read_curve, read_signal
from .graph_records import MOST_CURVES, merged, read_graph_name
from .ids import COLUMN_ID, ID
from .problems import Problem

KINDS = ("statistics", "line", "area", "highest", "curve", "peaks", "smooth")
RANGES = ("all", "x", "rows")
GAPS = ("stop", "join")


@dataclass(frozen=True)
class AnalysisSettings:
    kind: str
    table: str
    ys: tuple[str, ...]
    x: str = ""  # Empty takes the nearest X column on the left of each Y column.
    group: str = ""
    range: str = "all"
    start: float = 0.0  # Of the range: X, or a row ID. Dates are microseconds since 1970.
    end: float = 0.0
    percent: bool = False  # Area: 100 % of X counts as 1, so stress and strain give an energy.
    gap: str = "stop"  # Area: "join" connects the points on both sides of a missing or excluded one.
    decimals: int = -1  # Only for the display. -1 chooses them.
    curve: CurveSettings = field(default_factory=CurveSettings)  # For “curve”
    signal: SignalSettings = field(default_factory=SignalSettings)  # For “peaks” and “smooth”

    def columns(self) -> set[str]:
        """Every column that this analysis names."""
        return {self.x, self.group, *self.ys} - {""}


@dataclass(frozen=True)
class AnalysisRecord:
    id: str
    name: str
    settings: AnalysisSettings


def read_analysis(value: Any) -> AnalysisRecord:
    """Refuses anything that InkScope could not have written itself."""
    data = parts(value, AnalysisRecord)
    return AnalysisRecord(word(data["id"], ID), read_graph_name(data["name"]), read_analysis_settings(data["settings"]))


def with_analysis_changes(settings: AnalysisSettings, changes: dict[str, Any]) -> AnalysisSettings:
    """`changes` holds only the changed parts, also of `curve` and `signal`."""
    return read_analysis_settings(merged(asdict(settings), changes))


def read_analysis_settings(value: Any) -> AnalysisSettings:
    if isinstance(value, dict) and not {"curve", "signal"} & set(value):  # Format 4 had no fits and no peaks.
        value = value | {"curve": asdict(CurveSettings()), "signal": asdict(SignalSettings())}
    data = parts(value, AnalysisSettings)
    ys = tuple(word(item, COLUMN_ID) for item in list_of(data["ys"], MOST_CURVES))
    settings = AnalysisSettings(
        kind=one_of(data["kind"], KINDS), table=word(data["table"], ID), ys=ys, x=column_or_none(data["x"]), group=column_or_none(data["group"]),
        range=one_of(data["range"], RANGES), start=number(data["start"]), end=number(data["end"]),
        percent=yes_no(data["percent"]), gap=one_of(data["gap"], GAPS), decimals=_decimals(data["decimals"]),
        curve=read_curve(data["curve"]), signal=read_signal(data["signal"]),
    )
    if not ys:
        raise Problem("Choose at least one column.")
    if len(set(ys)) != len(ys) or (settings.kind != "statistics" and settings.x in ys):
        refuse()
    if settings.group and len(ys) > 1:
        raise Problem("With groups, an analysis can use only one Y column.")
    if settings.range == "x" and settings.start >= settings.end:
        raise Problem("“To” must be larger than “From”.")
    if settings.range == "rows" and not (settings.start.is_integer() and settings.end.is_integer() and 1 <= settings.start <= settings.end):
        raise Problem("Choose whole row numbers, starting at 1. “To” cannot be smaller than “From”.")
    return settings


def _decimals(value: Any) -> int:
    if type(value) is not int or not -1 <= value <= MOST_DECIMALS:
        refuse()
    return value
