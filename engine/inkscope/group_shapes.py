"""The shapes that show the values of a group: a box with thin lines, and a violin."""
from dataclasses import dataclass

import numpy as np

from .statistics import quartiles

NEAR = 1.5  # Times the height of the box, as Tukey (1977) drew it
STEPS = 64  # Of a violin, from its lowest to its highest value
SMALLEST_BOX = 5  # Fewer values are shown one by one.


@dataclass(frozen=True)
class Box:
    low: float  # Where the thin line below the box ends
    q1: float
    median: float
    q3: float
    high: float
    mean: float


def spread_out(rows: np.ndarray) -> np.ndarray:
    """A place from -0.5 to 0.5 beside the middle of a group. It is always the same for one row, so a point does not jump."""
    return (rows * 0.618034) % 1 - 0.5


def box_of(values: np.ndarray, reach: str) -> Box:
    q1, median, q3 = quartiles(values)
    if reach == "near":
        far = NEAR * (q3 - q1)
        low, high = values[values >= q1 - far].min(), values[values <= q3 + far].max()
    else:
        low, high = np.quantile(values, (0.05, 0.95)) if reach == "most" else (values.min(), values.max())
    return Box(float(low), q1, median, q3, float(high), float(values.mean()))


def violin_of(values: np.ndarray) -> tuple[list[float], list[float]]:
    """Places from the smallest to the largest value, and how close together the values are there. The widest place is 1.

    It is a sum of normal curves with the width that Silverman (1986) recommends. R calls it `nrd0`.
    """
    low, high = float(values.min()), float(values.max())
    if low == high:
        return [low], [1.0]
    q1, _, q3 = quartiles(values)
    spread = float(values.std(ddof=1))
    width = 0.9 * min(spread, (q3 - q1) / 1.34 or spread) * values.size**-0.2
    places = np.linspace(low, high, STEPS)
    found, counts = np.unique(values, return_counts=True)
    close = np.array([float(counts @ np.exp(-(((place - found) / width) ** 2) / 2)) for place in places])
    return places.tolist(), (close / close.max()).tolist()
