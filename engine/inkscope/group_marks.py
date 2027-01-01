"""Where the groups of a picture stand, and how the marks of a test above them find room."""

SURE = 0.05
FEW_PAIRS = 3  # With more pairs, only the ones that differ have a mark.
PART = 0.84  # How much of one place on the axis the groups of a second factor share
FREE = 0.02


def group_places(first: int, second: int) -> list[float]:
    """The middle of each group on an axis with a whole number for each name. With a second factor, its groups stand side by side."""
    if not second:
        return [float(i) for i in range(first)]
    return [i + (j - (second - 1) / 2) * PART / second for i in range(first) for j in range(second)]


def has_mark(p: float, pairs: int) -> bool:
    return pairs <= FEW_PAIRS or p < SURE


def mark_levels(spans: list[tuple[float, float]]) -> list[int]:
    """The row of each mark, from 0 at the bottom. Short marks come first, and no mark crosses another one in its row."""
    rows: list[list[tuple[float, float]]] = []
    levels = [0] * len(spans)
    for i in sorted(range(len(spans)), key=lambda i: (abs(spans[i][1] - spans[i][0]), i)):
        low, high = sorted(spans[i])
        level = next((n for n, row in enumerate(rows) if all(high < a - FREE or low > b + FREE for a, b in row)), len(rows))
        if level == len(rows):
            rows.append([])
        rows[level].append((low, high))
        levels[i] = level
    return levels
