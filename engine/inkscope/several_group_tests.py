"""Tests of three or more groups, and of two factors."""
from dataclasses import dataclass

import numpy as np

from .problems import Problem
from .two_group_tests import TestResult

NO_SPREAD = "All values in each group are the same, so this test has no spread to compare with."


@dataclass(frozen=True)
class Term:
    """One row of a table of variance. The last one, inside the groups, has no F."""

    name: str
    squares: float
    df: int
    mean_square: float
    f: float | None = None
    p: float | None = None
    effect: float | None = None


@dataclass(frozen=True)
class Variance:
    """What ANOVA needs of the groups"""

    count: np.ndarray
    mean: np.ndarray
    inside: float  # The sum of squares inside the groups
    df: int

    @property
    def mean_square(self) -> float:
        return self.inside / self.df


def variance_of(groups: list[np.ndarray]) -> Variance:
    count = np.array([group.size for group in groups])
    inside = float(sum(((group - group.mean()) ** 2).sum() for group in groups))
    return Variance(count, np.array([group.mean() for group in groups]), inside, int(count.sum()) - len(groups))


def anova(groups: list[np.ndarray]) -> tuple[TestResult, list[Term]]:
    found = variance_of(groups)
    if found.inside <= 0:
        raise Problem(NO_SPREAD)
    middle = float(found.count @ found.mean / found.count.sum())
    between = float(found.count @ (found.mean - middle) ** 2)
    df = len(groups) - 1
    term = _term("groups", between, df, found)
    whole = between + found.inside
    effect = max(0.0, (between - df * found.mean_square) / (whole + found.mean_square))
    term = Term(term.name, term.squares, term.df, term.mean_square, term.f, term.p, effect)
    return TestResult(term.f, term.p, effect, df, found.df), [term, _rest(found)]


def welch_anova(groups: list[np.ndarray]) -> TestResult:
    from scipy.stats import f
    variance = np.array([group.var(ddof=1) for group in groups])
    if not (variance > 0).all():
        raise Problem("One group has no spread, and this test needs the spread of every group.")
    count, size = np.array([group.size for group in groups]), len(groups)
    weight = count / variance
    mean = np.array([group.mean() for group in groups])
    middle = weight @ mean / weight.sum()
    rest = float((((1 - weight / weight.sum()) ** 2) / (count - 1)).sum())
    value = float(weight @ (mean - middle) ** 2) / (size - 1) / (1 + 2 * (size - 2) / (size**2 - 1) * rest)
    df2 = (size**2 - 1) / (3 * rest)
    above = (size - 1) * (value - 1)
    return TestResult(value, float(f.sf(value, size - 1, df2)), max(0.0, above / (above + count.sum())), size - 1, df2)


def kruskal(groups: list[np.ndarray]) -> TestResult:
    from scipy.stats import kruskal as test
    values = np.concatenate(groups)
    if values.min() == values.max():
        raise Problem("All values are the same, so there is nothing to test.")
    found = test(*groups)
    return TestResult(float(found.statistic), float(found.pvalue), float(found.statistic) / (values.size - 1), len(groups) - 1)


def friedman(columns: list[np.ndarray]) -> TestResult:
    from scipy.stats import friedmanchisquare
    if all((column == columns[0]).all() for column in columns):
        raise Problem("Every row has the same value in all columns, so there is nothing to test.")
    found = friedmanchisquare(*columns)
    df = len(columns) - 1
    return TestResult(float(found.statistic), float(found.pvalue), float(found.statistic) / (columns[0].size * df), df)


def two_way(cells: list[list[np.ndarray]], squares: int) -> tuple[TestResult, list[Term]]:
    """`cells[i][j]` has the values of level i of the first factor and level j of the second one. The result itself is that of the interaction."""
    found = variance_of([group for row in cells for group in row])
    if found.df < 1:
        raise Problem("There is only one value for each combination, so the interaction cannot be tested.")
    if found.inside <= 0:
        raise Problem(NO_SPREAD)
    a, b = len(cells), len(cells[0])
    first, second = np.repeat(_contrasts(a), b, axis=0), np.tile(_contrasts(b), (a, 1))
    both = (first[:, :, None] * second[:, None, :]).reshape(a * b, -1)

    def left(*parts: np.ndarray) -> float:
        """What the means of the cells still differ from a model with these parts"""
        model = np.hstack([np.ones((a * b, 1)), *parts])
        root = np.sqrt(found.count)
        mean = (found.mean - found.mean.mean()) * root
        answer = np.linalg.lstsq(model * root[:, None], mean, rcond=None)[0]
        return float(((mean - model * root[:, None] @ answer) ** 2).sum())

    added = left(first, second)
    main = {
        1: (left() - left(first), left(first) - added),
        2: (left(second) - added, left(first) - added),
        3: (left(second, both), left(first, both)),
    }[squares]
    sizes = zip(("first", "second", "both"), (*main, added), (a - 1, b - 1, (a - 1) * (b - 1)), strict=True)
    terms = [_term(name, max(0.0, square), df, found) for name, square, df in sizes]
    return TestResult(terms[2].f, terms[2].p, terms[2].effect, terms[2].df, found.df), [*terms, _rest(found)]


def _contrasts(size: int) -> np.ndarray:
    """Levels that add up to zero, which the third type of sums of squares needs"""
    return np.vstack([np.eye(size - 1), -np.ones(size - 1)])


def _term(name: str, squares: float, df: int, found: Variance) -> Term:
    """With partial omega squared as its effect size"""
    from scipy.stats import f
    value = squares / df / found.mean_square
    effect = (squares - df * found.mean_square) / (squares + (found.count.sum() - df) * found.mean_square)
    return Term(name, squares, df, squares / df, value, float(f.sf(value, df, found.df)), max(0.0, float(effect)))


def _rest(found: Variance) -> Term:
    return Term("rest", found.inside, found.df, found.mean_square)
