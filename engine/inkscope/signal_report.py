"""The two reports about a measured signal: a new curve with less noise or without its baseline, and the peaks of a curve."""
import math
from dataclasses import dataclass
from typing import Any

import numpy as np

from .analysis_data import Dataset, all_points
from .baseline import automatic_baseline, straight_baseline, suggested_knots
from .peak_finding import Peak, find_peaks, measure_peaks
from .peak_fit import PeakFit, fit_peaks
from .problems import Problem, UnfinishedReport
from .smoothing import smooth
from .thinning import Points

FEWEST = 5
MOST_PEAKS = 200
TOO_MUCH_LOWER = 12  # Percent
FAR_FROM_ZERO = 0.2  # Of the highest value
NORMAL_STIFFNESS = 6
TAILS = {"gaussian": 2.5, "lorentzian": 12}  # How many widths of a fitted peak are drawn on each side
BENDS = 160


@dataclass(frozen=True)
class Signal:
    """All curves have the same X, which always rises. `sign` is -1 for peaks that point down."""

    points: Points
    smooth: np.ndarray | None  # None without smoothing
    baseline: np.ndarray | None
    new: np.ndarray  # The smooth curve above the baseline. Peaks that point down stand upright here.
    sign: int

    @property
    def noise(self) -> float | None:
        """The part that smoothing takes away, as a standard deviation"""
        return None if self.smooth is None else float(np.sqrt(np.mean((self.points.y - self.smooth) ** 2)))

    @property
    def lost(self) -> float:
        """How much lower smoothing makes the highest point, in percent"""
        if self.smooth is None:
            return 0.0
        raw, soft = self.points.y * self.sign, self.smooth * self.sign
        whole = float(raw.max() - soft.min())
        return float(raw.max() - soft.max()) / whole * 100 if whole else 0.0


def signal_of(dataset: Dataset) -> Signal:
    settings = dataset.settings.signal
    points = _rising(all_points(dataset, FEWEST))
    x, y = points.x, points.y
    sign = -1 if dataset.settings.kind == "peaks" and settings.direction == "down" else 1
    smoothed = None if settings.smoothing == "none" else smooth(x, y, settings.width, settings.order if settings.smoothing == "polynomial" else 0, dataset.cancelled)
    curve = y if smoothed is None else smoothed
    baseline = _baseline(dataset, x, curve, sign)
    return Signal(points, smoothed, baseline, (curve if baseline is None else curve - baseline) * sign, sign)


def _baseline(dataset: Dataset, x: np.ndarray, curve: np.ndarray, sign: int) -> np.ndarray | None:
    settings = dataset.settings.signal
    if settings.baseline == "none":
        return None
    if settings.baseline == "auto":
        return automatic_baseline(curve * sign, settings.stiffness, dataset.cancelled) * sign
    if settings.baseline == "ends":
        return straight_baseline(x, [(float(x[i]), float(curve[i])) for i in (0, -1)])
    return straight_baseline(x, [(knot.x, knot.y) for knot in settings.knots if knot.curve == dataset.key])


def _rising(points: Points) -> Points:
    steps = np.diff(points.x)
    if steps[0] < 0:  # Many instruments write the largest X first.
        points, steps = points.at(np.arange(len(points))[::-1]), -steps
    wrong = np.flatnonzero(steps <= 0)
    if wrong.size:
        row = points.row[wrong[0] + 1]
        raise Problem(f"X does not go on in one direction at row {int(row):,}. Correct or sort the data first.")
    return points


def smooth_report(dataset: Dataset) -> tuple[dict[str, Any], dict[str, Any]]:
    signal = signal_of(dataset)
    raw, new, base = signal.points.y, signal.new, signal.baseline
    numbers = {
        "count": raw.size, "raw_highest": float(raw.max()), "raw_lowest": float(raw.min()), "highest": float(new.max()), "lowest": float(new.min()),
        "noise": signal.noise, "lost": signal.lost, "baseline_low": None if base is None else float(base.min()), "baseline_high": None if base is None else float(base.max()),
    }
    return numbers, _curves(dataset, signal) | {"warnings": _warnings(dataset, signal)}


def peaks_report(dataset: Dataset) -> tuple[dict[str, Any], dict[str, Any]]:
    settings = dataset.settings.signal
    if settings.direction == "down" and settings.baseline == "none":
        raise Problem("Peaks that point down need a baseline. Choose one in the settings.")
    signal = signal_of(dataset)
    x = signal.points.x
    apart = _automatic_distance(x) if settings.apart is None else settings.apart
    more = _curves(dataset, signal) | {"apart": apart, "peaks": [], "fit": None, "fit_problem": "", "warnings": _warnings(dataset, signal)}
    found, places, added = _places(dataset, signal, apart)
    if not places:
        raise UnfinishedReport("No peak is high enough. Make “Smallest height” smaller, or add a peak by hand.", more)
    if len(places) > MOST_PEAKS:
        raise UnfinishedReport(f"There are more than {MOST_PEAKS} peaks, so most of them are noise. Make “Smallest height” larger, or smooth the curve more.", more)
    peaks = measure_peaks(x, signal.new, places)
    fit = None
    if settings.shape != "none":
        flat = signal.points.y if signal.baseline is None else signal.points.y - signal.baseline
        try:
            fit = fit_peaks(x, flat * signal.sign, peaks, settings.shape, dataset.cancelled)
        except Problem as problem:
            more["fit_problem"] = str(problem)
        else:
            more["fit"] = _drawn_fit(dataset, signal, fit)
            more["warnings"] = [*more["warnings"], *_fit_warnings(fit)]
    more["peaks"] = _listed(signal, peaks, fit, found, added)
    strongest = max(more["peaks"], key=lambda peak: peak["height"])
    numbers = {
        "count": x.size, "peaks": len(peaks), "highest_x": strongest["x"], "highest": strongest["height"], "area": sum(peak["area"] for peak in more["peaks"]),
        "noise": signal.noise, "r2": fit.fit.r2 if fit else None, "residual_sd": fit.fit.residual_sd if fit else None,
    }
    return numbers, more


def _automatic_distance(x: np.ndarray) -> float:
    """About a hundredth of the range, as a round number"""
    hundredth = float(np.ptp(x)) / 100
    return round(hundredth, -math.floor(math.log10(hundredth)))


def _places(dataset: Dataset, signal: Signal, apart: float) -> tuple[set[int], list[int], dict[int, float]]:
    """The peaks that InkScope found, all peaks together, and the clicked X of those that the user added"""
    settings, x = dataset.settings.signal, signal.points.x
    # Other settings can move a peak a little, and it still is the one that was removed.
    near = max(apart / 2, 1.5 * float(np.median(np.diff(x))))
    removed = [place.x for place in settings.removed if place.curve == dataset.key]
    found = {place for place in find_peaks(x, signal.new, settings.least, apart) if all(abs(x[place] - gone) > near for gone in removed)}
    added = {int(np.argmin(np.abs(x - place.x))): place.x for place in settings.added if place.curve == dataset.key and x[0] <= place.x <= x[-1]}
    return found, sorted(found | set(added)), added


def _listed(signal: Signal, peaks: list[Peak], fit: PeakFit | None, found: set[int], added: dict[int, float]) -> list[dict[str, Any]]:
    x, curve = signal.points.x, signal.points.y if signal.smooth is None else signal.smooth
    best = fit.peaks if fit else peaks
    total = sum(peak.area for peak in best)
    return [
        {
            "row": int(signal.points.row[peak.place]), "at": peak.x, "top": float(curve[peak.place]), "from_x": float(x[peak.first]), "to_x": float(x[peak.last]),
            "x": one.x, "height": one.height, "width": one.width, "area": one.area, "share": one.area / total * 100 if total else None,
            "errors": one.errors if fit else None, "found": peak.place in found, "added": added.get(peak.place),
        }
        for peak, one in zip(peaks, best, strict=True)
    ]


def _curves(dataset: Dataset, signal: Signal) -> dict[str, Any]:
    """The curves for the graphs of the report, with fewer points if they are long"""
    x, base = signal.points.x, signal.baseline
    normal = base if base is not None and dataset.settings.signal.baseline != "points" else automatic_baseline(signal.points.y * signal.sign, NORMAL_STIFFNESS, dataset.cancelled) * signal.sign
    return {
        "smooth": None if signal.smooth is None else drawn(dataset, x, signal.smooth), "baseline": None if base is None else drawn(dataset, x, base),
        "new": drawn(dataset, x, signal.new), "knots": [{"x": at, "y": y} for at, y in suggested_knots(x, normal)],
    }


def drawn(dataset: Dataset, x: np.ndarray, y: np.ndarray, row: np.ndarray | None = None) -> dict[str, list[float]]:
    fewer = dataset.fewer(Points(x, y, row))
    return {"x": fewer.x.tolist(), "y": fewer.y.tolist()} | ({} if row is None else {"row": fewer.row.tolist()})


def fitted_places(x: np.ndarray, fit: PeakFit) -> np.ndarray:
    """Enough X for the sum of all fitted peaks"""
    return np.unique(np.concatenate([np.linspace(x[0], x[-1], 1_000), *(_around(x, fit, place) for place in range(len(fit.peaks)))]))


def _around(x: np.ndarray, fit: PeakFit, place: int) -> np.ndarray:
    peak = fit.peaks[place]
    side = TAILS[fit.shape] * peak.width
    # More points near the top, where the curve bends most
    steps = np.linspace(-1, 1, BENDS | 1)
    return np.unique(np.clip(peak.x + side * steps * np.abs(steps), x[0], x[-1]))


def _drawn_fit(dataset: Dataset, signal: Signal, fit: PeakFit) -> dict[str, Any]:
    x, base = signal.points.x, signal.baseline
    whole = fitted_places(x, fit)
    each = [_around(x, fit, place) for place in range(len(fit.peaks))]
    flat = (signal.points.y if base is None else signal.points.y - base) * signal.sign
    return {
        "measured": drawn(dataset, x, flat), "sum": {"x": whole.tolist(), "y": fit.all(whole).tolist()},
        "each": [{"x": here.tolist(), "y": fit.one(place, here).tolist()} for place, here in enumerate(each)],
        "residuals": drawn(dataset, x, fit.fit.residuals, signal.points.row), "steps": fit.fit.steps,
    }


def _warnings(dataset: Dataset, signal: Signal) -> list[str]:
    warnings = []
    if dataset.settings.kind == "peaks" and signal.baseline is None and signal.new.min() > FAR_FROM_ZERO * signal.new.max():
        warnings.append("This curve does not come down to zero, but heights, widths and areas count from zero. Choose a baseline.")
    if signal.smooth is not None:
        # The noise on top of the highest point is not a part of the peak.
        raw = signal.points.y * signal.sign
        noise = 2 * signal.noise / float(np.ptp(raw)) * 100 if np.ptp(raw) else 0.0
        if signal.lost - noise > TOO_MUCH_LOWER:
            warnings.append(f"Smoothing makes the highest point {signal.lost:.0f} % lower. Use fewer points.")
    return warnings


def _fit_warnings(fit: PeakFit) -> list[str]:
    stuck = [place + 1 for place in range(len(fit.peaks)) if fit.fit.at_limit[3 * place : 3 * place + 3].any()]
    if fit.fit.covariance is None:
        return ["The curve does not decide all peaks, so there are no errors. Remove a peak that is not certain."]
    if not stuck:
        return []
    names = " and ".join(map(str, stuck)) if len(stuck) < 4 else f"{', '.join(map(str, stuck[:3]))} and {len(stuck) - 3} more"
    return [f"Peak{'s' if len(stuck) > 1 else ''} {names} stopped at a limit, so {'they have' if len(stuck) > 1 else 'it has'} no complete errors. Remove {'them' if len(stuck) > 1 else 'it'}, or choose the other shape."]
