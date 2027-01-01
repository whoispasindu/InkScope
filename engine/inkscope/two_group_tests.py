"""Tests of one group against a number, of two groups, and of pairs. The difference is always the second group minus the first."""
import math
from dataclasses import dataclass

import numpy as np

from .problems import Problem

LARGEST_EXACT = 49  # As in R. Larger groups and equal values use the normal approximation.
Z95 = 1.959963984540054


@dataclass(frozen=True)
class TestResult:
    """The result of one test. A part that the test does not have is None."""

    value: float  # t, U, V, F, H or Q
    p: float
    effect: float
    df: float | None = None
    df2: float | None = None
    difference: float | None = None
    low: float | None = None  # The 95 % interval of the difference. A one-sided test has only one end.
    high: float | None = None
    exact: bool | None = None  # False if p of a rank test comes from the normal approximation
    zeros: int = 0  # Differences of exactly zero, which a signed-rank test leaves out


def one_t(values: np.ndarray, number: float, side: str) -> TestResult:
    """Also for pairs, with their differences and 0"""
    count, difference = values.size, float(values.mean()) - number
    sd = float(values.std(ddof=1))
    _has_spread(sd)
    return _t_result(difference, sd / math.sqrt(count), count - 1, side, difference / sd * small_sample(count - 1))


def student_t(first: np.ndarray, second: np.ndarray, side: str) -> TestResult:
    df = first.size + second.size - 2
    sd = pooled_sd(first, second)
    _has_spread(sd)
    difference = float(second.mean() - first.mean())
    return _t_result(difference, sd * math.sqrt(1 / first.size + 1 / second.size), df, side, hedges_g(first, second))


def welch_t(first: np.ndarray, second: np.ndarray, side: str) -> TestResult:
    error, df = welch_error(first, second)
    _has_spread(error)
    return _t_result(float(second.mean() - first.mean()), error, df, side, hedges_g(first, second, equal=False))


def mann_whitney(first: np.ndarray, second: np.ndarray, side: str) -> TestResult:
    from scipy.stats import mannwhitneyu
    both = np.concatenate([first, second])
    _not_all_equal(both)
    exact = max(first.size, second.size) <= LARGEST_EXACT and np.unique(both).size == both.size
    found = mannwhitneyu(second, first, alternative=_sided(side), method="exact" if exact else "asymptotic")
    first, second, all_pairs = np.sort(first), np.sort(second), first.size * second.size
    place = _exact_place(first.size, second.size) if exact else max(1, math.floor(all_pairs / 2 - 0.5 - Z95 * math.sqrt(all_pairs * (both.size + 1) / 12)) + 1)
    middle = (_difference_at(first, second, (all_pairs + 1) // 2) + _difference_at(first, second, all_pairs // 2 + 1)) / 2
    return TestResult(
        float(found.statistic), float(found.pvalue), 2 * float(found.statistic) / all_pairs - 1, difference=middle,
        low=_difference_at(first, second, place), high=_difference_at(first, second, all_pairs + 1 - place), exact=exact,
    )


def signed_rank(differences: np.ndarray, side: str) -> TestResult:
    """The test of Wilcoxon. It leaves out differences of zero, as R does."""
    from scipy.stats import rankdata, wilcoxon
    used = differences[differences != 0]
    if not used.size:
        raise Problem("Every difference is zero, so there is nothing to test.")
    sizes = np.abs(used)
    exact = used.size == differences.size <= LARGEST_EXACT and np.unique(sizes).size == sizes.size
    ranks = rankdata(sizes)
    above, whole = float(ranks[used > 0].sum()), float(ranks.sum())
    found = wilcoxon(used, alternative=_sided(side), correction=True, method="exact" if exact else "asymptotic")
    return TestResult(above, float(found.pvalue), 2 * above / whole - 1, difference=float(np.median(differences)), exact=exact, zeros=differences.size - used.size)


def _t_result(difference: float, error: float, df: float, side: str, effect: float) -> TestResult:
    from scipy.stats import t
    value = difference / error
    if side == "two":
        reach = float(t.ppf(0.975, df)) * error
        return TestResult(value, float(2 * t.sf(abs(value), df)), effect, df, None, difference, difference - reach, difference + reach)
    reach = float(t.ppf(0.95, df)) * error
    if side == "less":
        return TestResult(value, float(t.cdf(value, df)), effect, df, None, difference, None, difference + reach)
    return TestResult(value, float(t.sf(value, df)), effect, df, None, difference, difference - reach, None)


def pooled_sd(first: np.ndarray, second: np.ndarray) -> float:
    squares = (first.size - 1) * first.var(ddof=1) + (second.size - 1) * second.var(ddof=1)
    return math.sqrt(squares / (first.size + second.size - 2))


def welch_error(first: np.ndarray, second: np.ndarray) -> tuple[float, float]:
    """The standard error of the difference of two means, and its degrees of freedom (Welch, 1947)"""
    a, b = float(first.var(ddof=1)) / first.size, float(second.var(ddof=1)) / second.size
    if not a + b:
        return 0.0, 1.0
    return math.sqrt(a + b), (a + b) ** 2 / (a**2 / (first.size - 1) + b**2 / (second.size - 1))


def hedges_g(first: np.ndarray, second: np.ndarray, equal: bool = True) -> float:
    """The difference in standard deviations. Without equal spreads, both groups count the same for the standard deviation."""
    sd = pooled_sd(first, second) if equal else math.sqrt((first.var(ddof=1) + second.var(ddof=1)) / 2)
    return float(second.mean() - first.mean()) / sd * small_sample(first.size + second.size - 2) if sd else 0.0


def small_sample(df: int) -> float:
    """Small samples make the effect look too large. This is the exact factor of Hedges (1981)."""
    if df < 2:
        return 1.0
    return math.exp(math.lgamma(df / 2) - math.lgamma((df - 1) / 2)) / math.sqrt(df / 2)


def rank_effect(first: np.ndarray, second: np.ndarray) -> float:
    """The rank-biserial correlation: 1 if every value of the second group is larger"""
    first = np.sort(first)
    below, not_above = np.searchsorted(first, second, "left"), np.searchsorted(first, second, "right")
    return float((below.sum() + not_above.sum()) / (first.size * second.size) - 1)


def _exact_place(first: int, second: int) -> int:
    """Which of the sorted differences begins the 95 % interval, from the exact distribution of U"""
    ways = [1] + [0] * (first * second)
    for size in range(1, first + 1):
        for k in range(len(ways) - 1, second + size - 1, -1):
            ways[k] -= ways[k - second - size]
        for k in range(size, len(ways)):
            ways[k] += ways[k - size]
    limit, below = sum(ways) * 0.025, 0
    for place, count in enumerate(ways):
        below += count
        if below >= limit:
            return max(1, place)
    return 1


def _difference_at(first: np.ndarray, second: np.ndarray, place: int) -> float:
    """The difference at this place, from 1, of all sorted differences between two sorted groups. It never makes all of them, because that can be too many."""
    low, high = float(second[0] - first[-1]), float(second[-1] - first[0])
    step = np.spacing(max(abs(low), abs(high), np.abs(first[[0, -1]]).max(), np.abs(second[[0, -1]]).max()))
    low -= 2 * step
    while high - low > step:
        middle = (low + high) / 2
        if middle in (low, high):
            break
        if int(np.searchsorted(second, first + middle, "right").sum()) >= place:
            high = middle
        else:
            low = middle
    # The search ends beside a real difference, so that one is the answer.
    near = np.clip(np.searchsorted(second, first + high), 1, second.size - 1) if second.size > 1 else np.zeros(first.size, dtype=int)
    found = np.concatenate([second[near] - first, second[np.maximum(near - 1, 0)] - first])
    return float(found[np.argmin(np.abs(found - high))])


def _sided(side: str) -> str:
    return "two-sided" if side == "two" else side


def _has_spread(size: float) -> None:
    if not size > 0:
        raise Problem("All values in each group are the same, so this test has no spread to compare with.")


def _not_all_equal(values: np.ndarray) -> None:
    if values.min() == values.max():
        raise Problem("All values are the same, so there is nothing to test.")
