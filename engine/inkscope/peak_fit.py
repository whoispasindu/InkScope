"""Fits all peaks of a curve together, so peaks that overlap share the curve in the right way."""
import math
from dataclasses import dataclass

import numpy as np

from .curve_functions import AREA_OF_GAUSSIAN, AREA_OF_LORENTZIAN
from .least_squares import Fit, Limits, fit_least_squares
from .peak_finding import Peak
from .problems import Problem
from .source_rows import Cancelled

MOST_FITTED = 60
MOST_NUMBERS = 40_000_000  # Points times parameters, so the memory is enough
WAY = 1.5  # A center can move this many widths from where the peak was found.
AREAS = {"gaussian": AREA_OF_GAUSSIAN, "lorentzian": AREA_OF_LORENTZIAN}


@dataclass(frozen=True)
class FittedPeak:
    x: float
    height: float
    width: float
    area: float
    errors: dict[str, float | None]  # Of these four


@dataclass(frozen=True)
class PeakFit:
    shape: str
    fit: Fit
    peaks: list[FittedPeak]

    def one(self, place: int, x: np.ndarray) -> np.ndarray:
        """The curve of one peak"""
        peak = self.peaks[place]
        return peak.height * _shape(self.shape, (x - peak.x) / peak.width)[0]

    def all(self, x: np.ndarray) -> np.ndarray:
        return _sum(self.shape, x, self.fit.values)[0]


def fit_peaks(x: np.ndarray, y: np.ndarray, found: list[Peak], shape: str, cancelled: Cancelled) -> PeakFit:
    """`y` is the measured curve without its baseline, and not the smooth one."""
    if len(found) > MOST_FITTED:
        raise Problem(f"More than {MOST_FITTED} peaks cannot be fitted together. Choose a part of X, or make “Smallest height” larger.")
    if x.size * len(found) * 3 > MOST_NUMBERS:
        raise Problem("These are too many points for so many peaks. Choose a part of X.")
    span, low, high = float(np.ptp(x)), float(x.min()), float(x.max())
    known = [peak.width for peak in found if peak.width]
    usual = float(np.median(known)) if known else span / 60
    start, least, most = [], [], []
    for peak in found:
        width = peak.width or usual
        start += [max(peak.height, 0.0), peak.x, width]
        least += [0.0, max(low, peak.x - WAY * width), span / x.size / 10]
        most += [np.inf, min(high, peak.x + WAY * width), span]
    limits = Limits(*(np.array(numbers, dtype=float) for numbers in (start, least, most)), np.zeros(len(start), dtype=bool))
    fit = fit_least_squares(lambda values: _sum(shape, x, values), y, None, limits, cancelled)
    return PeakFit(shape, fit, [_fitted(fit, place, AREAS[shape]) for place in range(len(found))])


def _fitted(fit: Fit, place: int, area: float) -> FittedPeak:
    height, x, width = fit.values[3 * place : 3 * place + 3].tolist()
    slopes = np.zeros(fit.values.size)
    slopes[3 * place], slopes[3 * place + 2] = width * area, height * area
    of_height, of_x, of_width = fit.errors[3 * place : 3 * place + 3]
    whole = None not in (of_height, of_x, of_width)
    return FittedPeak(x, height, width, height * width * area, {"x": of_x, "height": of_height, "width": of_width, "area": fit.error_of(slopes) if whole else None})


def _shape(shape: str, d: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """A peak of height 1 and width 1, and how fast it falls with the distance"""
    if shape == "gaussian":
        y = np.exp(-4 * math.log(2) * d * d)
        return y, 8 * math.log(2) * d * y
    y = 1 / (1 + 4 * d * d)
    return y, 8 * d * y * y


def _sum(shape: str, x: np.ndarray, values: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    total, slopes = np.zeros(x.size), np.empty((values.size, x.size))
    for i in range(0, values.size, 3):
        height, center, width = values[i : i + 3]
        d = (x - center) / width
        y, fall = _shape(shape, d)
        total += height * y
        slopes[i], slopes[i + 1], slopes[i + 2] = y, height * fall / width, height * fall * d / width
    return total, slopes
