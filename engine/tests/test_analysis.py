"""The calculations of Phase 6, with the numbers of the PRD, NumPy and small tables whose answer is known."""
import math
from dataclasses import replace

import numpy as np
import pytest
from conftest import FIXTURES, go_on

from inkscope.analysis_records import AnalysisSettings
from inkscope.analysis_run import run_analysis
from inkscope.cell_changes import clear_cells, set_cell
from inkscope.exclusions import exclude
from inkscope.problems import Problem

GEL_A = [0, 36, 60, 76, 86, 96, 108, 120, 137, 159, 189]
GEL = "strain (%),Gel A (kPa)\n" + "\n".join(f"{i * 10},{y}" for i, y in enumerate(GEL_A)) + "\n"


def run(sheet, kind, ys=("c2",), without=(), **settings):
    """The first dataset"""
    if without:
        sheet = exclude(sheet, [{"column": ys[0], "row": row} for row in without], "Bad")
    return run_analysis(sheet, AnalysisSettings(kind, sheet.record.id, tuple(ys), **settings), go_on)["datasets"][0]


def numbers(*args, **settings):
    found = run(*args, **settings)
    assert not found["problem"], found["problem"]
    return found["numbers"]


@pytest.mark.parametrize(("last", "mean", "slope", "area", "highest"), [(189, 97, 1.616364, 97.25, 189), (204, 98.363636, 1.684545, 98.00, 204)])
def test_gel_a_of_the_prd(sheet_of, last, mean, slope, area, highest):
    sheet = sheet_of(GEL)
    if last != 189:
        sheet = set_cell(sheet, None, 10, "c2", str(last))[0]
    assert numbers(sheet, "statistics")["mean"] == pytest.approx(mean, abs=5e-7)
    assert numbers(sheet, "line")["slope"] == pytest.approx(slope, abs=5e-7)
    found = run(sheet, "area", percent=True)
    assert found["numbers"]["area"] == pytest.approx(area) and found["units"]["area"] == "kJ/m³"
    top = numbers(sheet, "highest")
    assert (top["y"], top["x"], top["row"], top["same"], top["before"], top["after"]) == (highest, 100, 11, 1, 159, None)


def test_without_16_the_mean_of_four_samples_is_12(sheet_of):
    sheet = sheet_of("sample,strength (MPa)\na,10\nb,12\nc,14\nd,16\n")
    assert numbers(sheet, "statistics")["mean"] == 13
    found = run(sheet, "statistics", without=[4])
    assert (found["numbers"]["mean"], found["numbers"]["count"], found["missing"]) == (12.0, 3, 0)
    assert found["excluded"] == [{"row": 4, "x": 4.0, "y": 16.0, "reason": "Bad", "columns": ["c2"]}]


def test_statistics_with_a_known_answer(sheet_of):
    found = numbers(sheet_of("x,y\n1,30\n2,0\n3,20\n4,10\n"), "statistics")
    assert (found["q1"], found["median"], found["q3"], found["min"], found["max"]) == (7.5, 15, 22.5, 0, 30)
    assert found["sd"] == pytest.approx(math.sqrt(500 / 3)) and found["variance"] == pytest.approx(500 / 3)
    assert found["se"] == pytest.approx(found["sd"] / 2) and found["ci95"] == pytest.approx(3.182446305 * found["se"])


def test_one_value_has_no_deviation(sheet_of):
    found = numbers(sheet_of("x,y\n1,5\n2,\n"), "statistics")
    assert (found["mean"], found["median"], found["sd"], found["se"], found["ci95"]) == (5, 5, None, None, None)


def test_a_perfect_line(sheet_of):
    found = numbers(sheet_of("x,y\n" + "".join(f"{x},{2 * x + 1}\n" for x in range(7))), "line")
    assert (found["slope"], found["intercept"], found["r2"], found["adjusted_r2"]) == pytest.approx((2, 1, 1, 1))
    assert found["residual_sd"] == pytest.approx(0, abs=1e-12) and found["slope_se"] == pytest.approx(0, abs=1e-12)


@pytest.mark.parametrize("away", [0, 1e9])
def test_a_line_agrees_with_numpy(sheet_of, away):
    make = np.random.default_rng(6)
    x = np.sort(make.uniform(0, 50, 200)).round(3) + away
    y = (0.3 * (x - away) - 4 + make.normal(0, 2, 200)).round(4)
    found = run(sheet_of("x,y\n" + "".join(f"{a!r},{b!r}\n" for a, b in zip(x.tolist(), y.tolist(), strict=True)), part_size=17), "line")
    centre = x - x.mean()  # NumPy needs small numbers. The slope is the same.
    (slope, middle), cov = np.polyfit(centre, y, 1, cov=True)
    got, rest = found["numbers"], y - slope * centre - middle
    assert got["slope"] == pytest.approx(slope) and got["slope_se"] == pytest.approx(math.sqrt(cov[0, 0]))
    assert got["intercept"] == pytest.approx(middle - slope * x.mean(), rel=1e-6)
    assert got["intercept_se"] == pytest.approx(got["residual_sd"] * math.sqrt(1 / 200 + x.mean() ** 2 / (centre @ centre)), rel=1e-6)
    assert got["residual_sd"] == pytest.approx(math.sqrt(rest @ rest / 198)) and got["r2"] == pytest.approx(1 - rest @ rest / ((y - y.mean()) @ (y - y.mean())))
    assert found["more"]["residuals"]["y"] == pytest.approx(rest.tolist(), abs=1e-6) and found["more"]["residuals"]["row"] == list(range(1, 201))


def test_a_flat_line_has_no_r2(sheet_of):
    found = numbers(sheet_of("x,y\n1,0.1\n2,0.1\n3,0.1\n4,0.1\n"), "line")
    assert (found["slope"], found["r2"], found["adjusted_r2"]) == (pytest.approx(0), None, None)


@pytest.mark.parametrize(("rows", "why"), [
    ("1,2\n2,3\n", "at least 3 points. Here are 2"), ("0.1,2\n0.1,3\n0.1,4\n", "All X values are the same"), ("1,1e200\n2,-1e200\n3,1e250\n", "too large"),
])
def test_a_line_that_is_not_possible(sheet_of, rows, why):
    assert why in run(sheet_of("x,y\n" + rows), "line")["problem"]


def test_an_area_with_a_known_answer(sheet_of):
    sheet = sheet_of("strain (%),stress (kPa)\n0,0\n10,10\n30,10\n")
    found = run(sheet, "area", percent=True)
    assert found["numbers"]["area"] == 2.5 and found["units"]["area"] == "kJ/m³"
    assert found["more"]["total"] == {"x": [0, 10, 30], "y": [0, 0.5, 2.5], "row": [1, 2, 3]}
    assert found["more"]["steps"] == [{"row": 2, "x_from": 0, "x_to": 10, "area": 0.5, "total": 0.5}, {"row": 3, "x_from": 10, "x_to": 30, "area": 2, "total": 2.5}]
    plain = run(sheet, "area")
    assert plain["numbers"]["area"] == 250 and plain["units"]["area"] == "kPa·%"


@pytest.mark.parametrize("part_size", [1, 2, 3, 100])
def test_an_area_stops_at_a_gap_and_can_join_it(sheet_of, part_size):
    sheet = sheet_of("x,y\n-1,\n0,1\n1,1\n2,\n3,3\n4,3\n5,\n", part_size)
    assert run(sheet, "area")["problem"].startswith("Row 4 inside the curve has no value")
    joined = numbers(sheet, "area", gap="join")
    assert (joined["area"], joined["joined"], joined["count"], joined["x_from"], joined["x_to"]) == (8, 1, 4, 0, 4)
    left_out = run(sheet_of(GEL, part_size), "area", without=[5])
    assert left_out["problem"].startswith("Row 5 inside the curve is excluded")
    assert numbers(sheet_of(GEL, part_size), "area", without=[1, 11])["x_to"] == 90, "a point at the end leaves no gap"


@pytest.mark.parametrize("part_size", [1, 2, 100])
def test_an_area_never_sorts(sheet_of, part_size):
    assert "at row 3" in run(sheet_of("x,y\n0,1\n2,1\n1,1\n3,1\n", part_size), "area")["problem"]
    assert "at row 3" in run(sheet_of("x,y\n0,1\n2,1\n2,1\n", part_size), "area")["problem"]
    falling = numbers(sheet_of("x,y\n4000,1\n3000,1\n1000,3\n", part_size), "area")
    assert (falling["area"], falling["falls"], falling["x_from"], falling["x_to"]) == (5000, True, 1000, 4000)


@pytest.mark.parametrize("part_size", [1, 2, 3, 100])
def test_the_first_of_two_highest_values(sheet_of, part_size):
    found = numbers(sheet_of("x,y\n1,1\n2,4\n3,4\n4,2\n", part_size), "highest")
    assert (found["y"], found["x"], found["row"], found["same"], found["before"], found["after"]) == (4, 2, 2, 2, 1, 4)


def test_a_part_of_the_curve(sheet_of):
    sheet = sheet_of(GEL)
    assert numbers(sheet, "highest", range="rows", start=1, end=8)["y"] == 120
    by_x = run(sheet, "highest", range="x", start=0, end=70)
    assert by_x["numbers"]["y"] == 120 and by_x["points"]["row"] == list(range(1, 9)) and by_x["outside"]["row"] == [9, 10, 11]
    assert numbers(sheet, "statistics", range="x", start=15, end=35)["mean"] == 68
    assert run(sheet, "statistics", range="rows", start=50, end=60)["problem"] == "There are no values in this range."
    assert "at least 2 points. Here is 1" in run(sheet, "area", range="x", start=5, end=15)["problem"]
    outside = run(sheet, "statistics", without=[11], range="rows", start=1, end=8)
    assert outside["excluded"] == [], "an excluded point outside the range is not named"


def test_groups(sheet_of):
    sheet = sheet_of("rubber,time (s),force (N)\nb,1,10\na,1,1\nb,2,14\na,2,3\nb,3,\n,4,100\n")
    found = run_analysis(sheet, AnalysisSettings("statistics", sheet.record.id, ("c3",), group="c1"), go_on)["datasets"]
    assert [(one["key"], one["name"], one["numbers"]["mean"], one["numbers"]["count"], one["missing"]) for one in found] == [("=a", "a", 2, 2, 0), ("=b", "b", 12, 2, 1)]


def test_a_problem_in_one_curve_leaves_the_others(sheet_of):
    sheet = sheet_of("x,y,z\n1,1,5\n2,,6\n3,3,7\n4,,8\n")
    found = run_analysis(sheet, AnalysisSettings("line", sheet.record.id, ("c2", "c3")), go_on)["datasets"]
    assert found[0]["problem"] and found[0]["numbers"] is None and found[1]["numbers"]["slope"] == pytest.approx(1)


@pytest.mark.parametrize(("header", "row", "kind", "settings", "why"), [
    ("y,z", "1,2", "line", {"ys": ("c1",)}, "no X column"),
    ("name,y", "a,2", "line", {"x": "c1"}, "holds text"),
    ("day,y", "2026-12-31,2", "area", {}, "holds dates"),
    ("x (mm),y (kPa)", "1,2", "area", {"percent": True}, "X is in mm, not in %"),
    ("x,name", "1,a", "statistics", {}, "does not hold numbers"),
])
def test_columns_that_do_not_fit(sheet_of, header, row, kind, settings, why):
    assert why in run(sheet_of(f"{header}\n{row}\n"), kind, **settings)["problem"]


def test_the_highest_value_can_be_on_a_date(sheet_of):
    found = run(sheet_of("day,y\n2026-12-30,2\n2026-12-31,5\n"), "highest")
    assert found["x_kind"] == "date" and found["numbers"]["x"] == 1798675200e6


@pytest.mark.parametrize(("y", "x", "slope", "area"), [("kPa", "%", "kPa/%", "kPa·%"), ("N/mm", "s", "(N/mm)/s", "(N/mm)·s"), ("", "s", "1/s", "s"), ("V", "", "V", "V")])
def test_units_of_results(sheet_of, y, x, slope, area):
    found = run(sheet_of(f"a ({x}),b ({y})\n1,2\n"), "highest")["units"]
    assert (found["slope"], found["area"]) == (slope, area)


def test_a_column_that_is_gone(sheet_of):
    with pytest.raises(Problem, match="not in the table any more"):
        run(sheet_of(GEL), "line", ys=("c9",))


def test_long_curves_keep_every_peak(sheet_of):
    y = np.sin(np.arange(9000) / 40).round(6)
    y[4321] = 50
    sheet = sheet_of("x,y\n" + "".join(f"{i},{v!r}\n" for i, v in enumerate(y.tolist())), part_size=2000)
    found = run(sheet, "area")
    assert found["numbers"]["area"] == pytest.approx(np.trapezoid(y)) and found["numbers"]["count"] == 9000
    assert len(found["points"]["y"]) < 6100 and max(found["points"]["y"]) == 50 and len(found["more"]["steps"]) == 400
    assert found["more"]["total"]["y"][-1] == pytest.approx(found["numbers"]["area"])


def test_real_rubber_data_agrees_with_numpy(sheet_of):
    """Three samples of natural rubber. Each has its own X column, and the columns have different lengths."""
    book = next((FIXTURES / "real" / "materials").rglob("*.xlsx"))
    sheet = sheet_of(book, part_size=30)
    frame = sheet.read(range(sheet.rows), ["c1", "c2"]).drop_nulls()
    x, y = frame["c1"].to_numpy(), frame["c2"].to_numpy()
    here = x <= 100
    assert numbers(sheet, "line", range="x", start=0, end=100)["slope"] == pytest.approx(np.polyfit(x[here], y[here], 1)[0])
    assert numbers(sheet, "area", percent=True)["area"] == pytest.approx(np.trapezoid(y, x / 100))
    assert numbers(sheet, "statistics")["median"] == pytest.approx(np.median(y)) and numbers(sheet, "highest")["y"] == y.max()


def test_edits_change_the_result_at_once(sheet_of):
    sheet = clear_cells(sheet_of(GEL), None, 0, 1, ["c2"])[0]
    assert numbers(sheet, "statistics")["count"] == 10
    assert numbers(replace_unit(sheet, "MPa"), "area", percent=True)["count"] == 10


def replace_unit(sheet, unit):
    columns = tuple(replace(column, unit=unit) if column.id == "c2" else column for column in sheet.record.columns)
    return sheet.changed(record=replace(sheet.record, columns=columns))
