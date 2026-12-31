"""Curve fits against the certified results of NIST, and what happens when a fit cannot work."""
import re
from dataclasses import replace

import numpy as np
import pytest
from conftest import go_on
from nist_data import CURVES, PONTIUS, WAMPLER_4

from inkscope.analysis_records import AnalysisSettings
from inkscope.analysis_run import run_analysis
from inkscope.fit_settings import CurveSettings, ParameterSettings

MISRA_1A = next(problem for problem in CURVES if problem.name == "Misra1a")
PEAK = "x (nm),y (V)\n" + "".join(f"{x},{2 + 5 * np.exp(-4 * np.log(2) * (x - 20) ** 2 / 36) + 0.01 * (-1) ** x}\n" for x in range(41))


def run(sheet, function, parameters=(), ys=("c2",), **more):
    curve = {key: more.pop(key) for key in ("order", "equation", "weights") if key in more}
    settings = AnalysisSettings("curve", sheet.record.id, ys, curve=CurveSettings(function, parameters=tuple(parameters), **curve), **more)
    return run_analysis(sheet, settings, go_on)["datasets"][0]


def fitted(sheet, *args, **more):
    found = run(sheet, *args, **more)
    assert not found["problem"], found["problem"]
    return {one["name"]: one for one in found["more"]["parameters"]}, found


def starts(problem, place):
    return [ParameterSettings(f"b{i}", start) for i, start in enumerate(problem.starts[place], 1)]


@pytest.mark.parametrize("problem", CURVES, ids=lambda problem: problem.name)
def test_nist_curves_from_both_official_starts(sheet_of, problem):
    sheet = sheet_of(problem.csv())
    for place in (0, 1):
        by_name, found = fitted(sheet, "own", starts(problem, place), equation=problem.equation)
        for i, (value, error) in enumerate(zip(problem.values, problem.errors, strict=True), 1):
            assert (by_name[f"b{i}"]["value"], by_name[f"b{i}"]["se"]) == pytest.approx((value, error), rel=1e-6)
        assert found["numbers"]["residual_sd"] == pytest.approx(problem.residual_sd, rel=1e-8)


@pytest.mark.parametrize("problem", [problem for problem in CURVES if problem.function in ("rise", "power")], ids=lambda problem: problem.name)
def test_nist_curves_from_automatic_starts(sheet_of, problem):
    by_name, _ = fitted(sheet_of(problem.csv()), problem.function)
    assert [one["value"] for one in by_name.values()] == pytest.approx(problem.values, rel=1e-6)
    assert [one["se"] for one in by_name.values()] == pytest.approx(problem.errors, rel=1e-6)


def test_the_gaussian_peak_of_nist_with_its_level_fixed_at_zero(sheet_of):
    problem = next(problem for problem in CURVES if problem.name == "Eckerle4")
    by_name, _ = fitted(sheet_of(problem.csv()), "gaussian", [ParameterSettings("y0", 0.0, fixed=True)])
    b1, b2, b3 = problem.values
    assert by_name["xc"]["value"] == pytest.approx(b3, rel=1e-7) and by_name["xc"]["se"] == pytest.approx(problem.errors[2], rel=1e-6)
    assert by_name["w"]["value"] == pytest.approx(b2 * 2 * np.sqrt(2 * np.log(2)), rel=1e-7) and by_name["A"]["value"] == pytest.approx(b1 / b2, rel=1e-7)
    area = by_name["Area of the peak"]
    assert area["value"] == pytest.approx(b1 * np.sqrt(2 * np.pi), rel=1e-7) and area["se"] == pytest.approx(problem.errors[0] * np.sqrt(2 * np.pi), rel=1e-6)
    assert (area["state"], by_name["y0"]["state"], by_name["y0"]["se"]) == ("calculated", "fixed", None)


@pytest.mark.parametrize(("problem", "order"), [(PONTIUS, 2), (WAMPLER_4, 5)], ids=["Pontius", "Wampler4"])
def test_nist_polynomials(sheet_of, problem, order):
    by_name, found = fitted(sheet_of(problem.csv()), "polynomial", order=order)
    # The numbers of Wampler4 are a millionth of their errors, so rounding shows in the sixth digit.
    assert [one["value"] for one in by_name.values()] == pytest.approx(problem.values, rel=1e-5)
    assert [one["se"] for one in by_name.values()] == pytest.approx(problem.errors, rel=1e-8)
    assert found["numbers"]["residual_sd"] == pytest.approx(problem.residual_sd, rel=1e-8) and not found["more"]["warnings"]


def test_common_curves_find_numbers_that_are_known(sheet_of):
    x = np.linspace(0, 12, 60)
    lines = {"decay": 3 + 7 * np.exp(-x / 2.5), "lorentzian": 1 - 4 / (1 + 4 * (x - 5) ** 2 / 0.09)}
    for function, y in lines.items():
        sheet = sheet_of("x (s),y (V)\n" + "".join(f"{a},{b}\n" for a, b in zip(x.tolist(), y.tolist(), strict=True)))
        by_name, found = fitted(sheet, function)
        expected = {"decay": (3, 7, 2.5, 2.5 * np.log(2)), "lorentzian": (1, -4, 5, 0.3, -4 * 0.3 * np.pi / 2)}[function]
        assert [one["value"] for one in by_name.values()] == pytest.approx(expected, rel=1e-6) and found["numbers"]["r2"] == pytest.approx(1)
        assert [one["unit"] for one in by_name.values()] == {"decay": ["V", "V", "s", "s"], "lorentzian": ["V", "V", "s", "s", "V·s"]}[function]


def test_units_of_the_other_curves(sheet_of):
    sheet = sheet_of("x (1/cm),y (V)\n" + "".join(f"{x},{x * x + 1}\n" for x in range(1, 9)))
    assert [one["unit"] for one in fitted(sheet, "polynomial")[1]["more"]["parameters"]] == ["V", "V/(1/cm)", "V/(1/cm)²", "V/(1/cm)³"]
    assert [one["unit"] for one in run(sheet, "rise")["more"]["parameters"]][:2] == ["V", "1/(1/cm)"]


def test_the_size_of_the_numbers_does_not_matter(sheet_of):
    x = np.linspace(1, 5, 30)
    for size in (1e-12, 1e12):
        y = size * (2 + 3 * np.exp(-4 * np.log(2) * (x - 3) ** 2))
        sheet = sheet_of("x,y\n" + "".join(f"{a},{b}\n" for a, b in zip((x * size).tolist(), y.tolist(), strict=True)))
        by_name, _ = fitted(sheet, "gaussian")
        assert [by_name[name]["value"] / size for name in ("y0", "A", "xc", "w")] == pytest.approx([2, 3, 3, 1], rel=1e-6)


def test_limits_fixed_values_and_weights(sheet_of):
    sheet = sheet_of(PEAK)
    free, _ = fitted(sheet, "gaussian")
    assert free["xc"]["value"] == pytest.approx(20, abs=0.01) and free["w"]["state"] == "found"
    held, found = fitted(sheet, "gaussian", [ParameterSettings("w", high=5.0), ParameterSettings("y0", 2.0, fixed=True)])
    assert (held["w"]["value"], held["w"]["state"], held["w"]["se"], held["y0"]["value"], held["y0"]["state"]) == (5, "limit", None, 2, "fixed")
    assert found["more"]["warnings"][0].startswith("w stopped at its limit.") and held["A"]["se"] > 0
    counts, _ = fitted(sheet, "gaussian", weights="counts")
    x, y = np.array(found["points"]["x"]), np.array(found["points"]["y"])
    from scipy.optimize import curve_fit
    values, covariance = curve_fit(lambda x, y0, a, c, w: y0 + a * np.exp(-4 * np.log(2) * (x - c) ** 2 / w**2), x, y, (2, 5, 20, 6), sigma=np.sqrt(y), xtol=1e-12)
    assert [counts[name]["value"] for name in ("y0", "A", "xc", "w")] == pytest.approx(values, rel=1e-6)
    assert [counts[name]["se"] for name in ("y0", "A", "xc", "w")] == pytest.approx(np.sqrt(np.diag(covariance)), rel=1e-4)


@pytest.mark.parametrize(("function", "more", "message"), [
    ("gaussian", {"range": "x", "start": 0, "end": 3}, "Only 4 points for 4 parameters"),
    ("gaussian", {"range": "x", "start": 0, "end": 0.5}, "Only 1 point in this range"),
    ("own", {"equation": "A*exp(x"}, "closing bracket"),
    ("own", {"equation": "a*b*x"}, "Type a start for a, b in the settings"),
    ("own", {"equation": "A*ln(x-5)", "parameters": [ParameterSettings("A", 1.0)]}, "no value at row 1, where X is 0"),
    ("own", {"equation": "A*x", "parameters": [ParameterSettings("A", 1.0, fixed=True)]}, "Every parameter is fixed"),
    ("decay", {"parameters": [ParameterSettings("t", high=-1.0)]}, "t must be above 0"),
])
def test_a_fit_that_cannot_work_says_why(sheet_of, function, more, message):
    found = run(sheet_of(PEAK), function, **{"parameters": (), **more})
    assert re.search(message, found["problem"]), found["problem"]
    assert found["numbers"] is None
    if found["more"]:
        assert all(one["value"] is None for one in found["more"]["parameters"]) and bool(found["more"]["equation_problem"]) == ("closing" in message)


def test_weights_need_values_that_have_one(sheet_of):
    sheet = sheet_of("x,y\n1,3\n2,0\n3,5\n4,7\n5,9\n6,11\n")
    for weights, name in (("counts", "1 / Y"), ("relative", "1 / Y²")):
        assert f"The weight {name} needs a Y" in run(sheet, "polynomial", order=2, weights=weights)["problem"]


def test_points_that_do_not_decide_everything_give_a_warning_and_no_errors(sheet_of):
    sheet = sheet_of("x,y\n" + "".join(f"{x},{3 * x + 0.1 * (-1) ** x}\n" for x in range(9)))
    found = run(sheet, "own", [ParameterSettings("a", 1.0), ParameterSettings("b", 2.0)], equation="a*b*x")
    assert [one["se"] for one in found["more"]["parameters"]] == [None, None] and "do not decide all parameters" in found["more"]["warnings"][0]
    tied = run(sheet_of(MISRA_1A.csv()), "rise")
    assert "A and k depend strongly on each other (correlation −0.99" in tied["more"]["warnings"][0]


def test_excluded_points_and_the_range_do_not_count(sheet_of):
    from inkscope.exclusions import exclude
    sheet = exclude(sheet_of(PEAK.replace("\n20,", "\n20,9")), [{"row": 21, "column": "c2"}], "Spike")
    by_name, found = fitted(sheet, "gaussian", range="x", start=5, end=35)
    assert found["numbers"]["count"] == 30 and len(found["more"]["residuals"]["x"]) == 30 and by_name["A"]["value"] == pytest.approx(5, abs=0.02)
    assert (found["numbers"]["x_low"], found["numbers"]["x_high"], found["more"]["curve"]["x"][0], found["more"]["curve"]["x"][-1]) == (5, 35, 5, 35)


def test_a_group_that_cannot_be_fitted_does_not_stop_the_others(sheet_of):
    sheet = sheet_of("x,y,kind\n" + "".join(f"{x},{x * x},a\n" for x in range(6)) + "1,1,b\n2,4,b\n")
    settings = AnalysisSettings("curve", sheet.record.id, ("c2",), group="c3", curve=CurveSettings("polynomial", 2))
    first, second = run_analysis(sheet, settings, go_on)["datasets"]
    assert first["more"]["parameters"][2]["value"] == pytest.approx(1) and "Only 2 points for 3 parameters" in second["problem"]
    assert run_analysis(sheet, replace(settings, x="c1"), go_on)["datasets"][0]["numbers"]["count"] == 6


def test_a_search_that_stops_too_early_goes_on(sheet_of):
    """From 1, 1, 1, SciPy reported success far from the points, with R² = −3.7. The best curve is the same as from good starts."""
    sheet, equation = sheet_of(MISRA_1A.csv()), "y0 + A*exp(-x/t)"
    good = [ParameterSettings(name, value) for name, value in (("y0", 80.0), ("A", -80.0), ("t", 500.0))]
    first, second = (fitted(sheet, "own", parameters, equation=equation) for parameters in ((), good))
    assert first[1]["numbers"]["r2"] > 0.9999
    for name in ("y0", "A", "t"):
        assert first[0][name]["value"] == pytest.approx(second[0][name]["value"], rel=1e-6)


def test_a_curve_worse_than_a_flat_line_gives_a_warning(sheet_of):
    found = fitted(sheet_of("x,y\n1,10\n2,11\n3,9\n4,10.5\n"), "own", [ParameterSettings("a", 1.0)], equation="a*x")[1]
    assert found["numbers"]["r2"] < 0
    assert found["more"]["warnings"][0].startswith("This curve is farther from the points than a flat line")
