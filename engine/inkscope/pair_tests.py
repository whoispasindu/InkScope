"""Which groups differ: the comparisons of pairs after a test of several groups, and the corrections for many of them."""
import math
from dataclasses import dataclass
from itertools import combinations

import numpy as np

from .problems import Cancelled as Stopped
from .several_group_tests import variance_of
from .source_rows import Cancelled
from .two_group_tests import hedges_g, rank_effect, signed_rank, welch_error

Pair = tuple[int, int]
MOST_LIMITS = 12


@dataclass(frozen=True)
class PairResult:
    """The second group minus the first one. `first` and `second` are the places of the groups, or None for a mean over several of them."""

    first: int | None
    second: int | None
    difference: float
    p: float  # Corrected
    effect: float
    low: float | None = None
    high: float | None = None
    z: float | None = None


def mark_of(p: float) -> str:
    """The stars for a graph"""
    return "***" if p < 0.001 else "**" if p < 0.01 else "*" if p < 0.05 else "n.s."


def corrected(p: np.ndarray, how: str) -> np.ndarray:
    """p for all pairs together: Holm (1979), Bonferroni, or Benjamini and Hochberg (1995)"""
    count, order = p.size, np.argsort(p, kind="stable")
    if how == "none" or not count:
        return p
    if how == "bonferroni":
        return np.minimum(1, p * count)
    found = np.empty(count)
    if how == "holm":
        found[order] = np.maximum.accumulate((count - np.arange(count)) * p[order])
    else:
        found[order[::-1]] = np.minimum.accumulate(count / (count - np.arange(count)) * p[order[::-1]])
    return np.minimum(1, found)


def pairs_of(count: int, control: int | None) -> list[Pair]:
    """All pairs, or the control with each other group"""
    return list(combinations(range(count), 2)) if control is None else [(control, other) for other in range(count) if other != control]


def mean_pairs(groups: list[np.ndarray], pairs: list[Pair], correction: str, equal: bool, cancelled: Cancelled) -> list[PairResult]:
    """After an ANOVA: with the spread of all groups together, or after Welch's ANOVA with that of each pair"""
    found = variance_of(groups)
    errors = [(math.sqrt(found.mean_square * (1 / groups[a].size + 1 / groups[b].size)), float(found.df)) if equal else welch_error(groups[a], groups[b]) for a, b in pairs]
    error, df = (np.array(part) for part in zip(*errors, strict=True))
    difference = np.array([found.mean[b] - found.mean[a] for a, b in pairs])
    p, reach = _with_intervals(difference, error, df, correction, len(groups), cancelled)
    return [
        PairResult(a, b, float(d), float(one), hedges_g(groups[a], groups[b], equal), float(d - half), float(d + half))
        for (a, b), d, one, half in zip(pairs, difference, p, reach, strict=True)
    ]


def cell_pairs(cells: list[list[np.ndarray]], which: str, correction: str, cancelled: Cancelled) -> list[PairResult]:
    """After a two-way ANOVA: means of single cells, or means of one factor over all levels of the other one, which count the same"""
    a, b = len(cells), len(cells[0])
    found = variance_of([group for row in cells for group in row])
    rows = list[tuple[int | None, int | None, np.ndarray]]()
    if which == "second_in_first":
        rows = [_cells_apart(a * b, i * b + j, i * b + k) for i in range(a) for j, k in combinations(range(b), 2)]
    elif which == "first_in_second":
        rows = [_cells_apart(a * b, i * b + j, k * b + j) for j in range(b) for i, k in combinations(range(a), 2)]
    else:
        level = np.repeat(np.arange(a), b) if which == "first" else np.tile(np.arange(b), a)
        rows = [(None, None, (level == k) / np.sum(level == k) - (level == i) / np.sum(level == i)) for i, k in combinations(range(a if which == "first" else b), 2)]
    weights = np.array([row[2] for row in rows])
    difference, error = weights @ found.mean, np.sqrt(found.mean_square * (weights**2 @ (1 / found.count)))
    p, reach = _with_intervals(difference, error, np.full(len(rows), float(found.df)), correction, a if which == "first" else b, cancelled)
    return [
        PairResult(one, other, float(d), float(each), float(d) / math.sqrt(found.mean_square), float(d - half), float(d + half))
        for (one, other, _), d, each, half in zip(rows, difference, p, reach, strict=True)
    ]


def _cells_apart(count: int, first: int, second: int) -> tuple[int, int, np.ndarray]:
    weights = np.zeros(count)
    weights[first], weights[second] = -1, 1
    return first, second, weights


def rank_pairs(groups: list[np.ndarray], pairs: list[Pair], correction: str) -> list[PairResult]:
    """After a Kruskal–Wallis test: the test of Dunn (1964), with its correction for equal values"""
    from scipy.stats import norm, rankdata
    values = np.concatenate(groups)
    ranks, count = rankdata(values), values.size
    _, same = np.unique(values, return_counts=True)
    spread = count * (count + 1) / 12 - float((same.astype(float) ** 3 - same).sum()) / (12 * (count - 1))
    mean = [part.mean() for part in np.split(ranks, np.cumsum([group.size for group in groups])[:-1])]
    z = np.array([(mean[b] - mean[a]) / math.sqrt(spread * (1 / groups[a].size + 1 / groups[b].size)) for a, b in pairs])
    p = corrected(2 * norm.sf(np.abs(z)), correction)
    return [
        PairResult(a, b, float(np.median(groups[b]) - np.median(groups[a])), float(one), rank_effect(groups[a], groups[b]), z=float(each))
        for (a, b), one, each in zip(pairs, p, z, strict=True)
    ]


def subject_pairs(columns: list[np.ndarray], pairs: list[Pair], correction: str) -> list[PairResult]:
    """After a Friedman test: a signed-rank test of each pair. Two columns with the same values do not differ."""
    found = [signed_rank(columns[b] - columns[a], "two") if (columns[b] != columns[a]).any() else None for a, b in pairs]
    p = corrected(np.array([one.p if one else 1.0 for one in found]), correction)
    return [PairResult(a, b, one.difference if one else 0.0, float(each), one.effect if one else 0.0) for (a, b), one, each in zip(pairs, found, p, strict=True)]


def _with_intervals(difference: np.ndarray, error: np.ndarray, df: np.ndarray, correction: str, groups: int, cancelled: Cancelled) -> tuple[np.ndarray, np.ndarray]:
    """p, and half of each 95 % interval. Only the intervals of Tukey, Games–Howell and Bonferroni are corrected too."""
    from scipy.stats import studentized_range, t
    value = np.abs(difference) / error
    if correction not in ("tukey", "games_howell"):
        parts = difference.size if correction == "bonferroni" else 1
        return corrected(2 * t.sf(value, df), correction), t.ppf(1 - 0.025 / parts, df) * error
    p = np.clip(studentized_range.sf(value * math.sqrt(2), groups, df), 0, 1)
    return p, _range_limits(groups, df, cancelled) / math.sqrt(2) * error


def _range_limits(groups: int, df: np.ndarray, cancelled: Cancelled) -> np.ndarray:
    """The 95 % limits of the studentized range. One takes about a tenth of a second, so many of them are read from a smooth curve through a few exact ones."""
    from scipy.stats import studentized_range
    wanted, back = np.unique(df, return_inverse=True)
    places = wanted
    if wanted.size > MOST_LIMITS:
        # The logarithm of the limit is nearly straight against 1 / df. These places (Chebyshev) keep the curve right at its ends too.
        low, high = 1 / wanted[-1], 1 / wanted[0]
        places = 1 / ((low + high) / 2 + (high - low) / 2 * np.cos(np.pi * (np.arange(MOST_LIMITS) + 0.5) / MOST_LIMITS))
    found = []
    for place in places.tolist():
        if cancelled():
            raise Stopped
        found.append(float(studentized_range.ppf(0.95, groups, place)))
    if places is not wanted:
        curve = np.polynomial.Chebyshev.fit(1 / places, np.log(found), MOST_LIMITS - 1, domain=[low, high])
        return np.exp(curve(1 / wanted))[back]
    return np.array(found)[back]
