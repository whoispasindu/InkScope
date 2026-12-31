"""Smoothing, baselines and peaks: against SciPy, against curves whose answer is known, and on a real spectrum."""
from dataclasses import replace

import numpy as np
import pytest
from conftest import FIXTURES, go_on
from scipy.optimize import curve_fit
from scipy.signal import find_peaks as scipy_peaks
from scipy.signal import peak_prominences, peak_widths, savgol_filter

from inkscope.analysis_records import AnalysisSettings
from inkscope.analysis_run import run_analysis
from inkscope.baseline import automatic_baseline, straight_baseline
from inkscope.fit_settings import Knot, Place, SignalSettings
from inkscope.peak_finding import find_peaks, measure_peaks
from inkscope.smoothing import smooth

RAMAN = FIXTURES / "real" / "chemistry" / "Rb2CuCl4_H2O2_Raman_spectrum_a.txt"
CLEAN = SignalSettings("polynomial", baseline="auto")


def bell(x, center, height, width):
    return height * np.exp(-4 * np.log(2) * (x - center) ** 2 / width**2)


def csv(x, y):
    return "x (nm),y (V)\n" + "".join(f"{a},{b}\n" for a, b in zip(x.tolist(), y.tolist(), strict=True))


def run(sheet, kind, signal, **more):
    return run_analysis(sheet, AnalysisSettings(kind, sheet.record.id, ("c2",), signal=signal, **more), go_on)["datasets"][0]


def found_peaks(*args, **more):
    found = run(*args, **more)
    assert not found["problem"], found["problem"]
    return found["more"]["peaks"]


@pytest.mark.parametrize(("width", "order"), [(5, 3), (11, 2), (21, 4), (201, 2)])
def test_smoothing_is_the_one_of_scipy_for_even_steps(width, order):
    x = np.linspace(0, 10, 600)
    y = np.sin(3 * x) + np.random.default_rng(1).normal(0, 0.1, x.size)
    middle = slice(width // 2, -(width // 2))
    assert smooth(x, y, width, order, go_on)[middle] == pytest.approx(savgol_filter(y, width, order)[middle], abs=1e-9)
    assert smooth(x, y, width, 0, go_on)[middle] == pytest.approx(np.convolve(y, np.ones(width) / width, "valid"), abs=1e-12)


def test_smoothing_uses_the_real_distances_and_keeps_a_curve_of_its_order():
    x = np.sort(np.random.default_rng(2).uniform(0, 10, 300))
    y = x**3 - 4 * x
    assert smooth(x, y, 21, 3, go_on) == pytest.approx(y, abs=1e-8)
    assert np.abs(savgol_filter(y, 21, 3) - y).max() > 0.1  # Even steps would be wrong here.
    few = np.arange(4.0)
    assert smooth(few, few**2, 201, 4, go_on) == pytest.approx(few**2)


def test_the_automatic_baseline_stays_below_the_peaks():
    x = np.linspace(0, 100, 1000)
    base = 200 + 3 * x + 20 * np.sin(x / 30)
    y = base + bell(x, 30, 400, 4) + bell(x, 70, 900, 3) + np.random.default_rng(3).normal(0, 2, x.size)
    assert np.abs(automatic_baseline(y, 6, go_on) - base).max() < 6
    small = automatic_baseline(y * 1e-9, 6, go_on)
    assert small * 1e9 == pytest.approx(automatic_baseline(y, 6, go_on), rel=1e-6)


def test_straight_baselines():
    x = np.arange(5.0)
    assert straight_baseline(x, [(3, 6), (1, 2)]).tolist() == [2, 2, 4, 6, 6]
    assert straight_baseline(x, []).tolist() == [0] * 5


def test_peaks_stand_out_as_much_as_in_scipy():
    random = np.random.default_rng(4)
    for _ in range(200):
        y = random.integers(0, 9, 60).astype(float)
        x = np.arange(60.0)
        places = scipy_peaks(y)[0]
        out = peak_prominences(y, places)[0] if places.size else np.empty(0)
        for least in (1, 40):
            expected = places[out >= out.max(initial=0) * least / 100].tolist()
            assert find_peaks(x, y, least, 0) == expected
    assert find_peaks(np.arange(4.0), np.ones(4), 3, 0) == [] == find_peaks(np.arange(4.0), np.arange(4.0), 3, 0)


def test_two_near_peaks_leave_the_higher_one():
    x = np.arange(0, 40.0)
    y = bell(x, 10, 5, 3) + bell(x, 16, 9, 3) + bell(x, 30, 4, 3)
    assert find_peaks(x, y, 3, 0) == [10, 16, 30] and find_peaks(x, y, 3, 7) == [16, 30]


def test_position_height_width_and_area_of_a_known_peak():
    x = np.linspace(0, 40, 4001)
    peak, = measure_peaks(x, bell(x, 17, 5, 3), find_peaks(x, bell(x, 17, 5, 3), 3, 1))
    assert (peak.x, peak.height, peak.width) == pytest.approx((17, 5, 3), rel=1e-4)
    assert peak.area == pytest.approx(5 * 3 * np.sqrt(np.pi / np.log(2)) / 2, rel=3e-3)  # It ends at 1 % of the height.
    two = bell(x, 17, 5, 3) + bell(x, 21.5, 3, 4)
    first, second = measure_peaks(x, two, find_peaks(x, two, 1, 0))
    assert first.last == second.first and first.width and second.width is None


def raman_points():
    rows = [line.split() for line in RAMAN.read_text(encoding="latin1").splitlines()]
    return np.array([[float(row[0]), float(row[1])] for row in rows if len(row) == 2 and row[0][:1].isdigit()]).T


def test_the_peaks_of_a_real_raman_spectrum_agree_with_scipy(sheet_of):
    """The agreed limits: the same peaks at the same points, heights within 0.1 %, and widths within 1 %."""
    peaks = found_peaks(sheet_of(RAMAN, None), "peaks", CLEAN)
    # SciPy makes its own smooth curve and finds the peaks in it. Only the baseline is ours.
    x, y = raman_points()
    flat = savgol_filter(y, 11, 2)
    flat = flat - automatic_baseline(flat, 6, go_on)
    places = scipy_peaks(flat, prominence=0.03 * peak_prominences(flat, [int(flat.argmax())])[0][0], distance=16)[0]
    assert [peak["at"] for peak in peaks] == pytest.approx(x[places].tolist()) and len(peaks) == 7
    assert [round(peak["at"]) for peak in peaks] == [91, 112, 146, 226, 388, 1059, 1121]
    assert [peak["height"] for peak in peaks] == pytest.approx(flat[places].tolist(), rel=1e-3)
    # SciPy measures at half of what a peak stands out. Here that is half of the height.
    base = (flat[places], np.zeros(places.size, dtype=int), np.full(places.size, x.size - 1))
    _, _, left, right = peak_widths(flat, places, 0.5, base)
    widths = np.interp(right, np.arange(x.size), x) - np.interp(left, np.arange(x.size), x)
    measured = [(peak["width"], width) for peak, width in zip(peaks, widths, strict=True) if peak["width"]]
    assert len(measured) == 6 and all(ours == pytest.approx(theirs, rel=1e-2) for ours, theirs in measured)


def test_the_fitted_peaks_of_a_real_raman_spectrum_agree_with_scipy(sheet_of):
    """The agreed limits: numbers within 0.1 % and their errors within 1 %. Our smoothing, and so the baseline, uses the real distances in X."""
    found = run(sheet_of(RAMAN, None), "peaks", replace(CLEAN, shape="gaussian"))
    x, y = raman_points()
    flat = y - automatic_baseline(savgol_filter(y, 11, 2), 6, go_on)

    def together(x, *values):
        return sum(bell(x, *values[i : i + 3]) for i in range(0, len(values), 3))

    start = [number for center, height, width in ((91, 2600, 12), (112, 1200, 15), (146, 1200, 12), (226, 4500, 19), (388, 1050, 22), (1059, 120, 30), (1121, 380, 7)) for number in (center, height, width)]
    values, covariance = curve_fit(together, x, flat, start, xtol=1e-12, ftol=1e-12)
    errors = np.sqrt(np.diag(covariance))
    peaks = found["more"]["peaks"]
    assert [peak[key] for peak in peaks for key in ("x", "height", "width")] == pytest.approx(values, rel=1e-3)
    assert [peak["errors"][key] for peak in peaks for key in ("x", "height", "width")] == pytest.approx(errors, rel=1e-2)
    rest = flat - together(x, *values)
    assert found["numbers"]["r2"] == pytest.approx(1 - rest @ rest / np.sum((flat - flat.mean()) ** 2), rel=1e-5)


@pytest.mark.parametrize("shape", ["gaussian", "lorentzian"])
def test_fitted_peaks_find_what_was_hidden(sheet_of, shape):
    x = np.linspace(0, 60, 601)
    one = bell if shape == "gaussian" else lambda x, c, h, w: h / (1 + 4 * (x - c) ** 2 / w**2)
    known = [(15, 8, 3), (17.4, 3, 3), (42, 6, 5)]
    y = sum(one(x, *peak) for peak in known) + np.random.default_rng(5).normal(0, 0.02, x.size)
    found = run(sheet_of(csv(x, y), None), "peaks", SignalSettings("polynomial", shape=shape, added=(Place("c2", 17.8),)))
    for peak, (center, height, width) in zip(found["more"]["peaks"], known, strict=True):
        for key, value in (("x", center), ("height", height), ("width", width)):
            assert abs(peak[key] - value) < 4 * peak["errors"][key] < 0.2
        assert peak["area"] == pytest.approx(height * width * (np.pi / 2 if shape == "lorentzian" else 1.0644670194), rel=0.02)
    assert found["numbers"]["r2"] > 0.999 and sum(peak["share"] for peak in found["more"]["peaks"]) == pytest.approx(100)
    assert found["numbers"]["residual_sd"] == pytest.approx(0.02, rel=0.1)


def test_peaks_can_be_added_and_removed_by_hand(sheet_of):
    x = np.linspace(0, 60, 601)
    sheet = sheet_of(csv(x, bell(x, 15, 8, 3) + bell(x, 30, 2, 3) + bell(x, 45, 5, 3)), None)
    peaks = found_peaks(sheet, "peaks", SignalSettings(added=(Place("c2", 20.02), Place("c9", 50), Place("c2", 99)), removed=(Place("c2", 30.1), Place("c9", 45))))
    assert [(round(peak["at"], 6), peak["found"], peak["added"]) for peak in peaks] == [(15, True, None), (20, False, 20.02), (45, True, None)]
    assert [round(peak["at"]) for peak in found_peaks(sheet, "peaks", SignalSettings(least=30))] == [15, 45]


def test_peaks_that_point_down_and_x_that_falls(sheet_of):
    x = np.linspace(0, 60, 601)
    y = 100 - 0.2 * x - bell(x, 20, 30, 3)
    falling = csv(x[::-1], y[::-1])
    peak, = found_peaks(sheet_of(falling, None), "peaks", SignalSettings(direction="down", baseline="ends"))
    assert (peak["at"], peak["height"], peak["width"]) == pytest.approx((20, 30, 3), rel=1e-3) and peak["top"] == pytest.approx(66)
    assert peak["row"] == 401 and peak["area"] > 0
    assert "need a baseline" in run(sheet_of(falling, None), "peaks", SignalSettings(direction="down"))["problem"]


def test_the_new_curve_is_the_smooth_one_without_its_baseline(sheet_of):
    x = np.linspace(0, 60, 601)
    y = 5 + x + bell(x, 30, 20, 4) + np.random.default_rng(6).normal(0, 0.5, x.size)
    sheet = sheet_of(csv(x, y), None)
    found = run(sheet, "smooth", SignalSettings("mean", 5, baseline="points", knots=(Knot("c2", 0, 5), Knot("c2", 60, 65), Knot("c3", 9, 9))))
    more, numbers = found["more"], found["numbers"]
    assert np.array(more["new"]["y"]) == pytest.approx(np.array(more["smooth"]["y"]) - 5 - x) and more["baseline"]["y"][-1] == 65
    assert numbers["noise"] == pytest.approx(0.5, rel=0.2) and (numbers["baseline_low"], numbers["baseline_high"]) == (5, 65)
    assert found["points"]["y"] == pytest.approx(y.tolist()) and len(more["knots"]) == 5
    plain = run(sheet, "smooth", SignalSettings())
    assert plain["more"]["smooth"] is None and plain["more"]["baseline"] is None and plain["numbers"]["noise"] is None


@pytest.mark.parametrize(("text", "signal", "message"), [
    ("x,y\n1,1\n2,2\n3,1\n", SignalSettings(), "Only 3 points in this range. This report needs at least 5"),
    ("x,y\n1,1\n2,2\n2,3\n4,1\n5,1\n", SignalSettings(), "direction at row 3"),
    ("x,y\n1,1\n2,2\n3,3\n4,4\n5,5\n", SignalSettings(), "No peak is high enough"),
    ("x,y\n" + "".join(f"{i},{i % 2}\n" for i in range(500)), SignalSettings(apart=0.0), "more than 200 peaks"),
])
def test_curves_without_peaks_say_why(sheet_of, text, signal, message):
    assert message in run(sheet_of(text, None), "peaks", signal)["problem"]


def test_warnings_about_smoothing_and_a_missing_baseline(sheet_of):
    x = np.linspace(0, 60, 601)
    sharp = sheet_of(csv(x, 1 + bell(x, 30, 9, 0.5)), None)
    assert "% lower. Use fewer points" in run(sharp, "smooth", SignalSettings("mean", 21))["more"]["warnings"][0]
    assert not run(sharp, "smooth", replace(CLEAN, width=5))["more"]["warnings"]
    high = run(sheet_of(csv(x, 50 + bell(x, 30, 9, 5)), None), "peaks", SignalSettings())
    assert "does not come down to zero" in high["more"]["warnings"][0]


def test_too_many_peaks_to_fit_still_shows_the_measured_ones(sheet_of):
    x = np.arange(0, 700.0)
    found = run(sheet_of(csv(x, 1 + np.sin(x / 1.5)), None), "peaks", SignalSettings(shape="gaussian", apart=0.0))
    assert "More than 60 peaks" in found["more"]["fit_problem"] and found["more"]["fit"] is None and len(found["more"]["peaks"]) == found["numbers"]["peaks"] > 60
