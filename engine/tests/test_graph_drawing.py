import json
import math
from dataclasses import asdict, replace
from statistics import mean, stdev

import numpy as np
import pytest

from conftest import FIXTURES, go_on
from inkscope.column_changes import change_column
from inkscope.error_bars import error_column
from inkscope.graph_groups import curve_keys, group_names
from inkscope.graph_drawing import draw
from inkscope.graph_records import AxisSettings, ErrorSettings, GraphSettings, Style, read_settings, with_styles
from inkscope.problems import Problem
from inkscope.student_t import t_quantile_95

DRAWING_KEYS = {"curves", "bars", "x_axis", "y_axis", "right_axis", "left_out", "mixed_units", "errors_from", "fits", "marks"}
CURVE_KEYS = {"key", "name", "column", "x_column", "right", "style", "points", "ordered", "lifted", "x", "y", "row_id", "error", "n", "excluded", "groups"}


def _check_contract(drawing):
    assert set(drawing) == DRAWING_KEYS
    for curve in drawing["curves"]:
        assert set(curve) == CURVE_KEYS
    json.dumps(drawing, allow_nan=False)


def test_column_graph_means_sd_se_ci95_across_parts(sheet_of):
    sheet = sheet_of("species,Body_mass (g)\n"
        "Beta,10\n"
        "Alpha,20\n"
        "Beta,30\n"
        "Alpha,40\n"
        "Beta,20\n"
        "Gamma,15\n"
        ",99\n"
        "Alpha,\n",
    )
    assert sheet.record.part_rows == (2, 2, 2, 2)
    base = GraphSettings("column", sheet.record.id, ys=("c2",), group="c1")

    none_draw = draw(sheet, base, go_on)
    _check_contract(none_draw)
    assert none_draw["errors_from"] == "rows"
    assert none_draw["left_out"] == 2
    assert none_draw["x_axis"]["kind"] == "names"
    assert [t["text"] for t in none_draw["x_axis"]["ticks"]] == ["Alpha", "Beta", "Gamma"]
    assert none_draw["y_axis"]["auto_title"] == "Mean body mass (g)"
    assert none_draw["y_axis"]["low"] == 0.0
    assert all(c["error"] is None for c in none_draw["curves"])

    alpha_vals, beta_vals = [20.0, 40.0], [10.0, 30.0, 20.0]
    for mode, factor in (
        ("sd", lambda vals: stdev(vals)),
        ("se", lambda vals: stdev(vals) / math.sqrt(len(vals))),
        ("ci95", lambda vals: stdev(vals) / math.sqrt(len(vals)) * t_quantile_95(len(vals))),
    ):
        shown = draw(sheet, replace(base, errors=ErrorSettings(show=mode)), go_on)
        _check_contract(shown)
        by_name = {c["name"]: c for c in shown["curves"]}
        assert by_name["Alpha"]["x"] == [0.0] and by_name["Alpha"]["y"] == [pytest.approx(mean(alpha_vals))]
        assert by_name["Alpha"]["n"] == [2] and by_name["Alpha"]["error"] == [pytest.approx(factor(alpha_vals))]
        assert by_name["Beta"]["x"] == [1.0] and by_name["Beta"]["y"] == [pytest.approx(mean(beta_vals))]
        assert by_name["Beta"]["n"] == [3] and by_name["Beta"]["error"] == [pytest.approx(factor(beta_vals))]
        assert by_name["Gamma"]["x"] == [2.0] and by_name["Gamma"]["y"] == [15.0]
        assert by_name["Gamma"]["n"] == [1] and by_name["Gamma"]["error"] == [None]

    # Hiding Beta drops it from x positions, axis ticks, and left_out
    styled = with_styles(base, curve_keys(sheet, base, go_on))
    hidden = replace(styled, styles=styled.styles | {"=Beta": replace(styled.styles["=Beta"], show=False)})
    drawn_hidden = draw(sheet, hidden, go_on)
    assert [t["text"] for t in drawn_hidden["x_axis"]["ticks"]] == ["Alpha", "Gamma"]
    by_name = {c["name"]: c for c in drawn_hidden["curves"]}
    assert by_name["Alpha"]["x"] == [0.0] and by_name["Beta"]["x"] == [] and by_name["Gamma"]["x"] == [1.0]


def test_column_graph_negative_means_and_uppercase_title(sheet_of):
    sheet = sheet_of("grp,DNA (ng)\nA,-10\nA,-20\nB,-5\n")
    drawn = draw(sheet, GraphSettings("column", sheet.record.id, ys=("c2",), group="c1"), go_on)
    _check_contract(drawn)
    assert drawn["y_axis"]["auto_title"] == "Mean DNA (ng)"
    assert drawn["y_axis"]["low"] <= -15.0 and drawn["y_axis"]["high"] == 0.0


def test_tensile_fixture_error_columns_and_row_id(sheet_of):
    sheet = sheet_of(FIXTURES / "tensile.csv")
    assert error_column(sheet, "c4") == "c5"

    settings = GraphSettings("both", sheet.record.id, x="c1", ys=("c2", "c4", "c6"), errors=ErrorSettings(show="sd"))
    drawn = draw(sheet, settings, go_on)
    _check_contract(drawn)
    assert drawn["errors_from"] == "columns"
    gel_b = next(c for c in drawn["curves"] if c["column"] == "c4")
    idx = gel_b["x"].index(50.0)
    assert gel_b["y"][idx] == 65.0
    assert gel_b["row_id"][idx] == 6
    assert gel_b["error"][idx] == pytest.approx(2.925)

    # Error column values are used unchanged even if show is "se", and null when show is "none".
    se_drawn = draw(sheet, replace(settings, errors=ErrorSettings(show="se")), go_on)
    assert next(c for c in se_drawn["curves"] if c["column"] == "c4")["error"][idx] == pytest.approx(2.925)
    no_drawn = draw(sheet, replace(settings, errors=ErrorSettings(show="none")), go_on)
    assert no_drawn["errors_from"] == "columns"
    assert all(c["error"] is None for c in no_drawn["curves"])


def test_negative_and_missing_error_column_values(sheet_of):
    sheet = sheet_of("x,y,y_sd\n1,10,2\n2,20,-1\n3,30,\n")
    drawn = draw(sheet, GraphSettings("line", sheet.record.id, x="c1", ys=("c2",), errors=ErrorSettings(show="sd")), go_on)
    _check_contract(drawn)
    assert drawn["errors_from"] == "columns"
    assert drawn["curves"][0]["error"] == [2.0, None, None]
    assert drawn["y_axis"]["high"] >= 30.0


def test_same_x_mean_across_parts(sheet_of):
    sheet = sheet_of("x,y\n"
        "20,100\n"
        "10,10\n"
        "20,110\n"
        "10,20\n"
        "10,30\n"
        "30,50\n"
        "10,\n",
    )
    settings = GraphSettings("both", sheet.record.id, x="c1", ys=("c2",), same_x="mean", errors=ErrorSettings(show="ci95"))
    drawn = draw(sheet, settings, go_on)
    _check_contract(drawn)
    assert drawn["errors_from"] == "rows"
    assert drawn["left_out"] == 1
    curve = drawn["curves"][0]
    assert curve["ordered"] is True
    assert curve["row_id"] == []
    assert curve["x"] == [10.0, 20.0, 30.0]
    assert curve["y"] == [pytest.approx(20.0), pytest.approx(105.0), pytest.approx(50.0)]
    assert curve["n"] == [3, 2, 1]
    assert curve["error"][0] == pytest.approx(stdev([10.0, 20.0, 30.0]) / math.sqrt(3) * t_quantile_95(3))
    assert curve["error"][1] == pytest.approx(stdev([100.0, 110.0]) / math.sqrt(2) * t_quantile_95(2))
    assert curve["error"][2] is None


def test_missing_rows_and_own_x_columns_of_different_lengths(sheet_of):
    sheet = sheet_of("x (s),Stress (MPa),x (s),Stress (MPa)\n"
        "0,0,0,0\n"
        "1,10,1,\n"
        "2,,2,20\n"
        "3,30,,\n"
        "4,40,,\n",
    )
    # Rows 4 and 5 are empty tail for the second sample (not missing). Row 2 and row 3 are missing.
    settings = GraphSettings("line", sheet.record.id, x="", ys=("c2", "c4"))
    drawn = draw(sheet, settings, go_on)
    _check_contract(drawn)
    assert drawn["left_out"] == 2
    assert [c["name"] for c in drawn["curves"]] == ["Stress (B)", "Stress (D)"]
    assert [c["x_column"] for c in drawn["curves"]] == ["c1", "c3"]
    assert drawn["curves"][0]["x"] == [0.0, 1.0, 3.0, 4.0]
    assert drawn["curves"][1]["x"] == [0.0, 2.0]
    assert drawn["y_axis"]["auto_title"] == "Stress (MPa)"


def test_stacked_right_axis_mixed_units_hidden_and_bands(sheet_of):
    sheet = sheet_of("t (s),a (N),b (Pa),c\n"
        "1,0,10,5\n"
        "2,10,33,15\n"
        "3,20,20,25\n",
    )
    # Mixed units on left axis, then moved to right axis
    multi = GraphSettings("line", sheet.record.id, x="c1", ys=("c2", "c3", "c4"))
    drawn = draw(sheet, multi, go_on)
    assert drawn["mixed_units"] == ["N", "Pa", "no unit"]
    assert drawn["right_axis"] is None

    with_right = replace(multi, right=("c3", "c4"))
    drawn_r = draw(sheet, with_right, go_on)
    _check_contract(drawn_r)
    assert drawn_r["mixed_units"] == []
    assert drawn_r["right_axis"] is not None
    assert [c["right"] for c in drawn_r["curves"]] == [False, True, True]

    # Stacked curves: largest range among shown (c2: 20, c3: 23 -> max 23; 60% = 13.8 -> 14.0)
    stacked = GraphSettings("stacked", sheet.record.id, x="c1", ys=("c2", "c3"), offset=60.0)
    drawn_s = draw(sheet, stacked, go_on)
    _check_contract(drawn_s)
    assert drawn_s["curves"][0]["lifted"] == 0.0
    assert drawn_s["curves"][1]["lifted"] == 14.0
    assert drawn_s["curves"][1]["y"] == [24.0, 47.0, 34.0]
    assert drawn_s["y_axis"]["auto_title"] == "Value, moved up"

    # Hidden curve excluded from mixed_units unless part of a valid band
    styled = with_styles(multi, ("c2", "c3", "c4"))
    hide_c3_c4 = replace(
        styled,
        styles=styled.styles
        | {"c3": replace(styled.styles["c3"], show=False), "c4": replace(styled.styles["c4"], show=False)},
    )
    assert draw(sheet, hide_c3_c4, go_on)["mixed_units"] == []
    with_band = replace(hide_c3_c4, bands=(("c2", "c3"), ("c2", "c99")))
    assert draw(sheet, with_band, go_on)["mixed_units"] == ["N", "Pa"]


def test_log_axes_with_zeros_and_negatives(sheet_of):
    sheet = sheet_of("x,y\n"
        "-1,5\n"
        "0,10\n"
        "1,0\n"
        "10,-2\n"
        "100,100\n"
        "1000,500\n",
    )
    settings = GraphSettings(
        "scatter", sheet.record.id, x="c1", ys=("c2",),
        x_axis=AxisSettings(log=True), y_axis=AxisSettings(log=True),
    )
    drawn = draw(sheet, settings, go_on)
    _check_contract(drawn)
    assert drawn["x_axis"]["not_shown"] == 2
    assert drawn["y_axis"]["not_shown"] == 2
    assert drawn["curves"][0]["x"] == [100.0, 1000.0]
    assert drawn["curves"][0]["y"] == [100.0, 500.0]
    assert drawn["curves"][0]["row_id"] == [5, 6]


def test_line_crossing_range_with_no_point_inside(sheet_of):
    sheet = sheet_of("x,y\n"
        "-10,5\n"
        "0,5\n"
        "10,5\n"
        "20,5\n",
        part_size=2,
    )
    settings = GraphSettings(
        "line", sheet.record.id, x="c1", ys=("c2",),
        x_axis=AxisSettings(low=2.0, high=8.0),
        y_axis=AxisSettings(low=0.0, high=10.0),
    )
    drawn = draw(sheet, settings, go_on)
    _check_contract(drawn)
    xs = drawn["curves"][0]["x"]
    assert 0.0 in xs and 10.0 in xs


def test_line_and_scatter_thinning_keeps_extrema_and_row_ids(sheet_of):
    n_line = 10_000
    rows = [f"{i},{math.sin(i / 200.0):.6f}" for i in range(n_line)]
    rows[3333] = "3333,500.0"
    rows[7777] = "7777,-500.0"
    sheet = sheet_of("x,y\n" + "\n".join(rows) + "\n", None)

    for kind in ("line", "both"):
        drawn = draw(sheet, GraphSettings(kind, sheet.record.id, x="c1", ys=("c2",)), go_on)
        _check_contract(drawn)
        curve = drawn["curves"][0]
        assert curve["points"] == n_line
        assert len(curve["x"]) < n_line
        assert max(curve["y"]) == 500.0 and min(curve["y"]) == -500.0
        assert curve["row_id"][curve["y"].index(500.0)] == 3334
        assert curve["row_id"][curve["y"].index(-500.0)] == 7778
        assert curve["row_id"] == sorted(set(curve["row_id"]))
        # Spot-check that row_ids point to the exact cells in the table
        sample_ids = curve["row_id"][::500]
        table_rows = sheet.read(np.array([rid - 1 for rid in sample_ids], dtype=np.int64), ["c1", "c2"])
        assert table_rows["c1"].to_list() == [curve["x"][curve["row_id"].index(rid)] for rid in sample_ids]
        assert table_rows["c2"].to_list() == [curve["y"][curve["row_id"].index(rid)] for rid in sample_ids]

    # Scatter thinning above 20,000 points
    rng = np.random.default_rng(7)
    n_sc = 25_000
    xs_s = rng.uniform(0.0, 100.0, size=n_sc)
    ys_s = rng.uniform(0.0, 100.0, size=n_sc)
    sheet2 = sheet_of("x,y\n" + "\n".join(f"{a:.6f},{b:.6f}" for a, b in zip(xs_s, ys_s, strict=True)) + "\n", None)
    drawn = draw(sheet2, GraphSettings("scatter", sheet2.record.id, x="c1", ys=("c2",)), go_on)
    _check_contract(drawn)
    curve = drawn["curves"][0]
    assert curve["points"] == n_sc
    assert 1 < len(curve["x"]) <= 40_000
    assert curve["row_id"] == sorted(set(curve["row_id"]))
    first_rid = curve["row_id"][0]
    cell = sheet2.read(range(first_rid - 1, first_rid), ["c1", "c2"])
    assert cell["c1"][0] == curve["x"][0] and cell["c2"][0] == curve["y"][0]


def test_histogram_matches_numpy_and_handles_constant_values(sheet_of):
    values = [1.0, 2.0, 2.5, 3.0, 4.0, 4.0, 5.0, 7.0, 8.5, 10.0]
    sheet = sheet_of("body_mass_g\n" + "\n".join(str(v) for v in values) + "\n\n",
    )
    auto = draw(sheet, GraphSettings("histogram", sheet.record.id, ys=("c1",)), go_on)
    _check_contract(auto)
    bars = auto["bars"]
    assert bars is not None
    assert sum(bars["counts"]) == len(values)
    edges = bars["start"] + np.arange(len(bars["counts"]) + 1) * bars["width"]
    expected, _ = np.histogram(values, bins=edges)
    assert bars["counts"] == expected.tolist()
    assert auto["curves"][0]["x"] == [] and auto["curves"][0]["y"] == []
    assert auto["curves"][0]["name"] == "body mass g"
    assert auto["y_axis"]["auto_title"] == "Number of rows"

    fixed = draw(sheet, GraphSettings("histogram", sheet.record.id, ys=("c1",), bins=5), go_on)
    _check_contract(fixed)
    assert len(fixed["bars"]["counts"]) == 5
    assert sum(fixed["bars"]["counts"]) == len(values)
    assert fixed["bars"]["auto_count"] == bars["auto_count"]
    expected_fixed, _ = np.histogram(values, bins=np.linspace(min(values), max(values), 6))
    assert fixed["bars"]["counts"] == expected_fixed.tolist()

    sheet_c = sheet_of("T_c\n42\n42\n42\n")
    const = draw(sheet_c, GraphSettings("histogram", sheet_c.record.id, ys=("c1",)), go_on)
    _check_contract(const)
    assert const["bars"]["counts"] == [3] and const["bars"]["width"] == 1.0
    assert const["curves"][0]["name"] == "T_c"


def test_dates_and_tricky_group_names(sheet_of):
    long_name = "long_group_" + "x" * 350
    quoted_name = 'say "hi" here'
    sheet = sheet_of("day,val,grp\n"
        f"2026-01-01,10,=x\n"
        f"2026-01-02,20,{long_name}\n"
        f'2026-01-03,30,"{quoted_name.replace(chr(34), chr(34) * 2)}"\n'
        f"2026-01-04,40,=x\n",
    )
    names = group_names(sheet, "c3", go_on)
    assert "=x" in names and long_name in names and quoted_name in names

    settings = GraphSettings("line", sheet.record.id, x="c1", ys=("c2",), group="c3")
    styled = with_styles(settings, curve_keys(sheet, settings, go_on))
    # Keys must survive JSON round-trip and read_settings validation.
    assert read_settings(json.loads(json.dumps(asdict(styled)))) == styled

    drawn = draw(sheet, styled, go_on)
    _check_contract(drawn)
    assert drawn["x_axis"]["kind"] == "date"
    assert {c["name"] for c in drawn["curves"]} == {"=x", long_name, quoted_name}


def test_validation_problems(sheet_of):
    sheet = sheet_of("name,val\n" + "\n".join(f"g{i},{i}" for i in range(25)) + "\n",
    )
    tid = sheet.record.id
    with pytest.raises(Problem, match="not in the table"):
        draw(sheet, GraphSettings("line", tid, x="c9", ys=("c2",)), go_on)
    with pytest.raises(Problem, match="at least one Y"):
        draw(sheet, GraphSettings("line", tid, x="c2", ys=()), go_on)
    with pytest.raises(Problem, match="no numbers"):
        draw(sheet, GraphSettings("line", tid, x="c2", ys=("c1",)), go_on)
    with pytest.raises(Problem, match="two or more Y"):
        draw(sheet, GraphSettings("stacked", tid, x="c2", ys=("c2",)), go_on)
    with pytest.raises(Problem, match="group names"):
        draw(sheet, GraphSettings("column", tid, ys=("c2",), group=""), go_on)
    with pytest.raises(Problem, match="values to compare"):
        draw(sheet, GraphSettings("column", tid, ys=(), group="c1"), go_on)
    with pytest.raises(Problem, match="values to count"):
        draw(sheet, GraphSettings("histogram", tid, ys=()), go_on)
    with pytest.raises(Problem, match="too many different values"):
        group_names(sheet, "c1", go_on)
    with pytest.raises(Problem, match="no X column"):
        no_x = change_column(sheet, "c2", {"role": "Y"})
        draw(no_x, GraphSettings("line", tid, x="", ys=("c2",)), go_on)


def test_bars_that_are_longer_than_the_mean_reach_below_zero(sheet_of):
    sheet = sheet_of("grp,v\nA,1\nA,9\nB,20\nB,20\n")
    drawing = draw(sheet, GraphSettings("column", sheet.record.id, ys=("c2",), group="c1", errors=ErrorSettings("sd")), go_on)
    assert drawing["y_axis"]["low"] < 0 < drawing["curves"][0]["error"][0] - drawing["curves"][0]["y"][0]


def test_refuse_axes_that_would_mislead(sheet_of):
    sheet = sheet_of("x,a,b\n1,2,3\n2,3,4\n")
    log = AxisSettings(log=True)
    for settings, words in (
        (GraphSettings("histogram", sheet.record.id, ys=("c2",), x_axis=log), "same width"),
        (GraphSettings("histogram", sheet.record.id, ys=("c2",), y_axis=log), "start at zero"),
        (GraphSettings("stacked", sheet.record.id, x="c1", ys=("c2", "c3"), y_axis=log), "moved up"),
    ):
        with pytest.raises(Problem, match=words):
            draw(sheet, settings, go_on)
