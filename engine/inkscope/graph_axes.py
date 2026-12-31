"""Turns a range of numbers, dates or group names and AxisSettings into a DrawnAxis dictionary."""
import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np

from .graph_records import AxisSettings
from .problems import Problem

EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)
US_PER_SEC = 1_000_000
MAX_STEPS = 60
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
MIN_DATE_US = float((datetime(1, 1, 1, tzinfo=timezone.utc) - EPOCH).days * 86400 * US_PER_SEC)
MAX_DATE_US = float((datetime(9999, 12, 31, tzinfo=timezone.utc) - EPOCH).days * 86400 * US_PER_SEC)


@dataclass
class AxisRange:
    """The smallest and largest value that an axis must show"""

    low: float | None = None
    high: float | None = None
    positive_low: float | None = None  # The smallest value above zero, for a logarithmic axis
    not_shown: int = 0  # Values that a logarithmic axis cannot show

    def add(self, low: float | None, high: float | None, positive_low: float | None = None) -> None:
        self.low = min((value for value in (self.low, low) if value is not None), default=None)
        self.high = max((value for value in (self.high, high) if value is not None), default=None)
        self.positive_low = min((value for value in (self.positive_low, positive_low) if value is not None), default=None)

    def add_all(self, values: np.ndarray) -> None:
        above = values[values > 0]
        self.add(float(values.min()), float(values.max()), float(above.min()) if above.size else None)

    def moved(self, by: float) -> "AxisRange":
        if not by or self.low is None or self.high is None:
            return self
        return AxisRange(self.low + by, self.high + by)


def clean_float(value: float) -> float:
    """Removes tiny binary rounding dust and turns -0.0 into 0.0."""
    if value == 0.0:
        return 0.0
    return float(f"{value:.15g}")


def nice_step(raw: float) -> float:
    """Smallest 1, 2 or 5 times a power of ten that is at least `raw`."""
    if raw <= 0.0 or not math.isfinite(raw):
        return 1.0
    unit = 10.0 ** math.floor(math.log10(raw))
    for factor in (1.0, 2.0, 5.0, 10.0):
        step = factor * unit
        if step >= raw * (1.0 - 1e-9):
            return clean_float(step)
    return clean_float(10.0 * unit)


def floor_step(value: float, step: float) -> float:
    return clean_float(math.floor(value / step + 1e-9) * step)


def ceil_step(value: float, step: float) -> float:
    return clean_float(math.ceil(value / step - 1e-9) * step)


def build_axis(
    settings: AxisSettings,
    data: AxisRange,
    *,
    kind: str = "number",
    auto_title: str = "",
    start_at_zero: bool = False,
    tight_x: bool = False,
    exact_ends: bool = False,
    names: Sequence[str] = (),
) -> dict[str, Any]:
    """Builds a DrawnAxis dictionary matching the contract in engine.ts."""
    title = auto_title if settings.title is None else settings.title
    if kind == "names":
        return _names_axis(title, auto_title, names)
    if kind == "date":
        return _date_axis(settings, data.low, data.high, title, auto_title)
    if settings.log:
        return _log_axis(settings, data.positive_low, data.high, title, auto_title, data.not_shown)
    return _linear_axis(
        settings, data.low, data.high, title, auto_title,
        start_at_zero=start_at_zero, tight_x=tight_x, exact_ends=exact_ends,
    )


def _names_axis(title: str, auto_title: str, names: Sequence[str]) -> dict[str, Any]:
    low = -0.5
    high = float(max(len(names), 1) - 0.5)
    return {
        "title": title,
        "auto_title": auto_title,
        "kind": "names",
        "low": low,
        "high": high,
        "log": False,
        "auto": {"low": low, "high": high, "step": None},
        "ticks": [{"at": float(i), "text": name} for i, name in enumerate(names)],
        "small_ticks": [],
        "not_shown": 0,
    }


def _linear_auto(
    data_low: float | None,
    data_high: float | None,
    *,
    start_at_zero: bool,
    tight_x: bool,
    exact_ends: bool,
) -> tuple[float, float, float]:
    if data_low is None or data_high is None or not (math.isfinite(data_low) and math.isfinite(data_high)):
        return 0.0, 1.0, 0.2
    lo, hi = float(data_low), float(data_high)
    if hi < lo:
        lo, hi = hi, lo
    scale = max(abs(lo), abs(hi))
    if hi - lo <= scale * 1e-13:
        if start_at_zero:
            if lo == 0.0:
                return 0.0, 1.0, 0.2
            lo, hi = (0.0, hi) if hi > 0.0 else (lo, 0.0)
        elif lo == 0.0:
            lo, hi = -1.0, 1.0
        else:
            pad = abs(lo) * 0.1
            lo, hi = lo - pad, lo + pad

    if start_at_zero:
        lo = min(0.0, lo)
        hi = max(0.0, hi)
        if lo == hi:
            return 0.0, 1.0, 0.2
        step = nice_step((hi - lo) / 6.0)
        auto_low = 0.0 if lo == 0.0 else floor_step(lo, step)
        auto_high = 0.0 if hi == 0.0 else ceil_step(hi, step)
        return auto_low, auto_high, step

    snap_zero = not exact_ends and lo > 0.0 and hi > 0.0 and lo <= 0.3 * hi
    start = 0.0 if snap_zero else lo
    step = nice_step((hi - start) / 6.0)
    auto_low = 0.0 if snap_zero else floor_step(lo, step)
    if tight_x and snap_zero and lo - auto_low > step * (1.0 + 1e-9):
        step = nice_step((hi - lo) / 6.0)
        auto_low = floor_step(lo, step)
    auto_high = ceil_step(hi, step)
    if auto_low >= auto_high:
        auto_high = clean_float(auto_low + step)
    return auto_low, auto_high, step


def _linear_axis(
    settings: AxisSettings,
    data_low: float | None,
    data_high: float | None,
    title: str,
    auto_title: str,
    *,
    start_at_zero: bool,
    tight_x: bool,
    exact_ends: bool,
) -> dict[str, Any]:
    auto_low, auto_high, auto_step = _linear_auto(
        data_low, data_high, start_at_zero=start_at_zero, tight_x=tight_x, exact_ends=exact_ends,
    )
    low = auto_low if settings.low is None else float(settings.low)
    high = auto_high if settings.high is None else float(settings.high)
    if low >= high:
        raise Problem("“From” must be smaller than “to”.")
    if settings.step is not None:
        if settings.step <= 0:
            raise Problem("The step must be above zero.")
        step = float(settings.step)
    elif settings.low is None and settings.high is None:
        step = auto_step
    else:
        step = nice_step((high - low) / 6.0)
    if (high - low) / step > MAX_STEPS + 1e-9:
        raise Problem("That step would draw more than 60 numbers. Choose a larger step.")

    first_i = math.ceil(low / step - 1e-9)
    last_i = math.floor(high / step + 1e-9)
    values = [clean_float(i * step) for i in range(first_i, last_i + 1)]
    ticks = [{"at": v, "text": _format_linear_tick(v, step)} for v in values]

    half = step / 2.0
    first_h = math.ceil(low / half - 1e-9)
    last_h = math.floor(high / half + 1e-9)
    small_ticks = [clean_float(i * half) for i in range(first_h, last_h + 1) if i % 2 != 0]

    return {
        "title": title,
        "auto_title": auto_title,
        "kind": "number",
        "low": low,
        "high": high,
        "log": False,
        "auto": {"low": auto_low, "high": auto_high, "step": auto_step},
        "ticks": ticks,
        "small_ticks": small_ticks,
        "not_shown": 0,
    }


def _decimals_of(step: float) -> int:
    text = f"{step:.8f}".rstrip("0")
    return min(6, len(text.split(".")[1])) if "." in text else 0


def _format_linear_tick(value: float, step: float) -> str:
    if abs(value) < step * 1e-9:
        value = 0.0
    if step >= 1e6 or step < 1e-4:
        if value == 0.0:
            return "0"
        exp = math.floor(math.log10(abs(value)))
        scale = 10.0 ** exp
        mantissa = value / scale
        dec = _decimals_of(step / scale)
        text = f"{mantissa:.{dec}f}"
        if text.startswith("-") and float(text) == 0.0:
            text = text[1:]
        return f"{text}×10^{exp}"
    dec = _decimals_of(step)
    text = f"{value:.{dec}f}"
    if text.startswith("-") and float(text) == 0.0:
        text = text[1:]
    return text


def _nice_down(value: float) -> float:
    unit = 10.0 ** math.floor(math.log10(value))
    for factor in (5.0, 2.0, 1.0):
        candidate = factor * unit
        if candidate <= value * (1.0 + 1e-9):
            return clean_float(candidate)
    return clean_float(unit)


def _log_axis(
    settings: AxisSettings,
    positive_low: float | None,
    data_high: float | None,
    title: str,
    auto_title: str,
    not_shown: int,
) -> dict[str, Any]:
    if any(end is not None and end <= 0 for end in (settings.low, settings.high)):
        raise Problem("A logarithmic axis needs numbers above zero.")
    if (
        positive_low is None
        or data_high is None
        or positive_low <= 0.0
        or data_high <= 0.0
        or not (math.isfinite(positive_low) and math.isfinite(data_high))
    ):
        auto_low, auto_high = 1.0, 10.0
    else:
        lo, hi = float(positive_low), float(data_high)
        if hi < lo:
            lo, hi = hi, lo
        if hi <= lo * (1.0 + 1e-12):
            auto_low = _nice_down(lo * 0.5)
            auto_high = nice_step(hi * 2.0)
        else:
            auto_low = _nice_down(lo)
            auto_high = nice_step(hi)
            if auto_low >= auto_high:
                auto_low = _nice_down(lo * 0.5)
                auto_high = nice_step(hi * 2.0)

    low = auto_low if settings.low is None else float(settings.low)
    high = auto_high if settings.high is None else float(settings.high)
    if low >= high:
        raise Problem("“From” must be smaller than “to”.")

    ticks, small_ticks = _log_ticks(low, high)
    return {
        "title": title,
        "auto_title": auto_title,
        "kind": "number",
        "low": low,
        "high": high,
        "log": True,
        "auto": {"low": auto_low, "high": auto_high, "step": None},
        "ticks": ticks,
        "small_ticks": small_ticks,
        "not_shown": int(not_shown),
    }


def _log_ticks(low: float, high: float) -> tuple[list[dict[str, Any]], list[float]]:
    decades = math.log10(high / low)
    exponents = range(math.floor(math.log10(low)), math.ceil(math.log10(high)) + 1)
    inside = [
        (clean_float(k * 10.0 ** e), k, e) for e in exponents for k in (range(1, 10) if decades <= 8.0 else [1])
        if low * (1.0 - 1e-9) <= k * 10.0 ** e <= high * (1.0 + 1e-9)
    ]
    if decades > 8.0:
        every = max(2, math.ceil(decades / 8.0))
        named = [value for value, _, e in inside if e % every == 0]
    else:
        named = [value for value, k, _ in inside if k == 1 or (decades <= 2.3 and k in (2, 5))]
    if len(named) < 2:  # Less than one step between two powers of ten: plain numbers with equal steps are easier to read.
        step = nice_step((high - low) / 5.0)
        values = [clean_float(i * step) for i in range(math.ceil(low / step - 1e-9), math.floor(high / step + 1e-9) + 1)]
        return [{"at": value, "text": _format_linear_tick(value, step)} for value in values], []
    # All numbers of one axis are written in the same way.
    plain = named[0] >= 0.000999 and named[-1] < 100_000
    small = [value for value, _, _ in inside if value not in named] if decades <= 40.0 else []
    return [{"at": value, "text": _log_text(value, plain)} for value in named], small


def _log_text(value: float, plain: bool) -> str:
    if plain:
        return f"{value:.6f}".rstrip("0").rstrip(".")
    exponent = math.floor(math.log10(value) + 1e-9)
    factor = round(value / 10.0 ** exponent)
    return f"10^{exponent}" if factor == 1 else f"{factor}×10^{exponent}"


_DATE_STEPS: tuple[tuple[str, int, float], ...] = (
    ("second", 1, 1.0),
    ("second", 2, 2.0),
    ("second", 5, 5.0),
    ("second", 10, 10.0),
    ("second", 30, 30.0),
    ("minute", 1, 60.0),
    ("minute", 2, 120.0),
    ("minute", 5, 300.0),
    ("minute", 10, 600.0),
    ("minute", 30, 1800.0),
    ("hour", 1, 3600.0),
    ("hour", 3, 10800.0),
    ("hour", 6, 21600.0),
    ("hour", 12, 43200.0),
    ("day", 1, 86400.0),
    ("day", 2, 172800.0),
    ("day", 7, 604800.0),
    ("month", 1, 30.4375 * 86400.0),
    ("month", 3, 91.3125 * 86400.0),
    ("month", 6, 182.625 * 86400.0),
)


def _date_candidates() -> list[tuple[str, int, float]]:
    steps = list(_DATE_STEPS)
    for power in range(4):
        base = 10 ** power
        for factor in (1, 2, 5):
            years = factor * base
            steps.append(("year", years, years * 365.25 * 86400.0))
    return steps


_ALL_DATE_STEPS = tuple(_date_candidates())


def _us_to_dt(us: float) -> datetime:
    clamped = max(MIN_DATE_US, min(MAX_DATE_US, us))
    return EPOCH + timedelta(microseconds=round(clamped))


def _dt_to_us(dt: datetime) -> float:
    delta = dt - EPOCH
    return float((delta.days * 86400 + delta.seconds) * US_PER_SEC + delta.microseconds)


def _choose_date_step(span_sec: float) -> tuple[str, int]:
    for candidate in _ALL_DATE_STEPS:
        intervals = span_sec / candidate[2]
        if 3.0 <= intervals <= 7.0:
            return candidate[0], candidate[1]
    best = min(_ALL_DATE_STEPS, key=lambda c: abs(math.log(max(span_sec / c[2], 1e-12) / 5.0)))
    return best[0], best[1]


def _floor_date(dt: datetime, unit: str, n: int) -> datetime:
    if unit == "second":
        return dt.replace(second=(dt.second // n) * n, microsecond=0)
    if unit == "minute":
        return dt.replace(minute=(dt.minute // n) * n, second=0, microsecond=0)
    if unit == "hour":
        return dt.replace(hour=(dt.hour // n) * n, minute=0, second=0, microsecond=0)
    if unit == "day":
        base = dt.replace(hour=0, minute=0, second=0, microsecond=0)
        if n == 1:
            return base
        if n == 7:
            return base - timedelta(days=base.weekday())
        days_since = (base - EPOCH).days
        return base - timedelta(days=days_since % n)
    if unit == "month":
        month = ((dt.month - 1) // n) * n + 1
        return dt.replace(month=month, day=1, hour=0, minute=0, second=0, microsecond=0)
    year = max(1, (dt.year // n) * n)
    return datetime(year, 1, 1, tzinfo=timezone.utc)


def _next_date(dt: datetime, unit: str, n: int) -> datetime | None:
    try:
        if unit == "second":
            return dt + timedelta(seconds=n)
        if unit == "minute":
            return dt + timedelta(minutes=n)
        if unit == "hour":
            return dt + timedelta(hours=n)
        if unit == "day":
            return dt + timedelta(days=n)
        if unit == "month":
            total = dt.year * 12 + (dt.month - 1) + n
            year, month = divmod(total, 12)
            if year > 9999:
                return None
            return datetime(year, month + 1, 1, tzinfo=timezone.utc)
        year = dt.year + n
        if year > 9999:
            return None
        return datetime(year, 1, 1, tzinfo=timezone.utc)
    except OverflowError:
        return None


def _date_ticks_between(low: float, high: float, unit: str, n: int) -> list[dict[str, Any]]:
    tol = 1.0  # 1 microsecond
    current = _floor_date(_us_to_dt(low), unit, n)
    if _dt_to_us(current) < low - tol:
        current = _next_date(current, unit, n)
    ticks: list[dict[str, Any]] = []
    while current is not None:
        at = _dt_to_us(current)
        if at > high + tol:
            break
        ticks.append({"at": at, "text": _format_date_tick(current, unit)})
        current = _next_date(current, unit, n)
        if len(ticks) > MAX_STEPS:
            break
    return ticks


def _format_date_tick(dt: datetime, unit: str) -> str:
    if unit == "year":
        return f"{dt.year}"
    if unit == "month":
        return f"{MONTHS[dt.month - 1]} {dt.year}"
    if unit == "day":
        return f"{dt.day} {MONTHS[dt.month - 1]}"
    if unit in ("hour", "minute"):
        return f"{dt.hour:02d}:{dt.minute:02d}"
    return f"{dt.hour:02d}:{dt.minute:02d}:{dt.second:02d}"


def _date_axis(
    settings: AxisSettings,
    data_low: float | None,
    data_high: float | None,
    title: str,
    auto_title: str,
) -> dict[str, Any]:
    if settings.log:
        raise Problem("A logarithmic axis cannot be used for dates.")
    if data_low is None or data_high is None or not (math.isfinite(data_low) and math.isfinite(data_high)):
        lo = _dt_to_us(datetime(2026, 1, 1, tzinfo=timezone.utc))
        hi = _dt_to_us(datetime(2026, 1, 2, tzinfo=timezone.utc))
    else:
        lo, hi = float(data_low), float(data_high)
        if hi < lo:
            lo, hi = hi, lo
        if hi - lo < US_PER_SEC:
            mid = 0.5 * (lo + hi)
            lo = mid - 2.0 * US_PER_SEC
            hi = mid + 2.0 * US_PER_SEC

    unit, n = _choose_date_step((hi - lo) / US_PER_SEC)
    start_dt = _floor_date(_us_to_dt(lo), unit, n)
    auto_low = _dt_to_us(start_dt)
    end_dt = _floor_date(_us_to_dt(hi), unit, n)
    if _dt_to_us(end_dt) < hi - 1.0:
        nxt = _next_date(end_dt, unit, n)
        if nxt is not None:
            end_dt = nxt
    auto_high = _dt_to_us(end_dt)
    if auto_high <= auto_low:
        nxt = _next_date(start_dt, unit, n)
        auto_high = _dt_to_us(nxt) if nxt is not None else auto_low + US_PER_SEC

    low = auto_low if settings.low is None else float(settings.low)
    high = auto_high if settings.high is None else float(settings.high)
    if low >= high:
        raise Problem("“From” must be smaller than “to”.")

    tick_unit, tick_n = _choose_date_step((high - low) / US_PER_SEC)
    ticks = _date_ticks_between(low, high, tick_unit, tick_n)
    if len(ticks) < 2:
        ticks = [
            {"at": low, "text": _format_date_tick(_us_to_dt(low), tick_unit)},
            {"at": high, "text": _format_date_tick(_us_to_dt(high), tick_unit)},
        ]

    return {
        "title": title,
        "auto_title": auto_title,
        "kind": "date",
        "low": low,
        "high": high,
        "log": False,
        "auto": {"low": auto_low, "high": auto_high, "step": None},
        "ticks": ticks,
        "small_ticks": [],
        "not_shown": 0,
    }
