"""Two-sided 95% Student's t quantile without SciPy."""
import functools
import math

_Z95 = 1.959963984540054  # Standard normal 97.5% quantile
_EXACT_LIMIT = 1000


@functools.lru_cache(maxsize=256)
def t_quantile_95(n: int) -> float:
    """Two-sided 95% value of Student's t with n - 1 degrees of freedom."""
    df = n - 1
    if df < 1:
        raise ValueError("Need at least two rows to compute Student's t.")
    if df > _EXACT_LIMIT:
        return _cornish_fisher(df)
    low, high = 1.95, 13.0
    for _ in range(55):
        mid = 0.5 * (low + high)
        if _two_sided_cdf(mid, df) < 0.95:
            low = mid
        else:
            high = mid
    return 0.5 * (low + high)


def _two_sided_cdf(t: float, df: int) -> float:
    """Exact P(|T_df| <= t) for whole degrees of freedom using the finite series."""
    x = t / math.sqrt(df)
    inv = 1.0 / (1.0 + x * x)  # cos^2(theta)
    sin_t = x * math.sqrt(inv)
    if df % 2 == 1:
        theta = math.atan(x)
        if df == 1:
            return 2.0 * theta / math.pi
        cos_t = math.sqrt(inv)
        total, term = 1.0, 1.0
        for j in range(1, df // 2):
            term *= (2 * j) / (2 * j + 1) * inv
            total += term
        return 2.0 * (theta + sin_t * cos_t * total) / math.pi
    total, term = 1.0, 1.0
    for j in range(1, df // 2):
        term *= (2 * j - 1) / (2 * j) * inv
        total += term
    return sin_t * total


def _cornish_fisher(df: int) -> float:
    """Four-term Cornish-Fisher expansion for large degrees of freedom."""
    z = _Z95
    z2 = z * z
    g1 = z * (z2 + 1.0) / 4.0
    g2 = z * ((5.0 * z2 + 16.0) * z2 + 3.0) / 96.0
    g3 = z * (((3.0 * z2 + 19.0) * z2 + 17.0) * z2 - 15.0) / 384.0
    g4 = z * ((((79.0 * z2 + 776.0) * z2 + 1482.0) * z2 - 1920.0) * z2 - 945.0) / 92160.0
    return z + (((g4 / df + g3) / df + g2) / df + g1) / df
