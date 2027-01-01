"""What can be checked before a test: whether the values follow a normal distribution, and whether the groups have the same spread."""
from typing import Any

import numpy as np

MOST_SHAPIRO = 5000  # The test of Shapiro and Wilk is not made for more values.


def normal_check(name: str, values: np.ndarray) -> dict[str, Any]:
    """The test of Shapiro and Wilk. W and p are None where it cannot be used."""
    from scipy.stats import shapiro
    if not 3 <= values.size <= MOST_SHAPIRO or values.min() == values.max():
        return {"name": name, "count": values.size, "w": None, "p": None}
    found = shapiro(values)
    return {"name": name, "count": values.size, "w": float(found.statistic), "p": float(found.pvalue)}


def spread_check(groups: list[np.ndarray]) -> dict[str, Any] | None:
    """The test of Brown and Forsythe, with the smallest and the largest standard deviation"""
    from scipy.stats import levene
    if len(groups) < 2 or min(group.size for group in groups) < 2:
        return None
    sizes = [float(group.std(ddof=1)) for group in groups]
    f = p = None
    if any(np.ptp(np.abs(group - np.median(group))) for group in groups):
        found = levene(*groups, center="median")
        f, p = float(found.statistic), float(found.pvalue)
    return {"f": f, "p": p, "low": min(sizes), "high": max(sizes), "ratio": max(sizes) / min(sizes) if min(sizes) else None}


def normal_places(values: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """For a Q–Q plot: the order of the values, where a normal distribution expects them, and where they are. Both in standard deviations."""
    from scipy.special import ndtri
    count, order = values.size, np.argsort(values, kind="stable")
    shift = 3 / 8 if count <= 10 else 1 / 2  # As in R
    spread = float(values.std(ddof=1)) if count > 1 else 0.0
    return order, ndtri((np.arange(1, count + 1) - shift) / (count + 1 - 2 * shift)), (values[order] - values.mean()) / (spread or 1.0)
