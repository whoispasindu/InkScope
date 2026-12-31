from datetime import datetime

import pytest

from conftest import FIXTURES
from inkscope.cells import DEFAULT_MISSING, NOT_A_DATE, NOT_A_NUMBER, TOO_LARGE, convert
from inkscope.columns import ColumnPlan, Layout, column_letter, detect_layout, plan_columns
from inkscope.importing import prepare
from inkscope.source_rows import make_piece
from inkscope.table_store import ROW_ID


@pytest.mark.parametrize(("rows", "decimal", "expected"), [
    ([["1", "2"], ["3", "4"]], "point", Layout(None, "brackets", 1)),
    ([["x", "y"], ["1", "2"]], "point", Layout(1, "brackets", 2)),
    ([["# instrument export"], ["x", "y"], ["1", "2"]], "point", Layout(2, "brackets", 3)),
    ([["Time", "Stress"], ["s", "MPa"], ["1", "2"]], "point", Layout(1, "next", 3)),
    ([["a", "b"], ["c", "d"]], "point", Layout(1, "brackets", 2)),
])
def test_detect_layout(rows, decimal, expected):
    assert detect_layout(rows, decimal) == expected


def test_plan_columns_splits_bracketed_units():
    rows = [["Stress (MPa)", "Wavenumbers [1/cm]"], ["1", "2"]]
    plans = plan_columns(rows, Layout(1, "brackets", 2), "point")
    assert [(p.name, p.unit) for p in plans] == [("Stress", "MPa"), ("Wavenumbers", "1/cm")]


@pytest.mark.parametrize(("first_heading", "expected_first"), [
    ("# x", "x"),
    ("'x", "x"),
])
def test_plan_columns_strips_comment_mark_from_first_name_only(first_heading, expected_first):
    rows = [[first_heading, "'y"], ["1", "2"]]
    plans = plan_columns(rows, Layout(1, "brackets", 2), "point")
    assert [p.name for p in plans] == [expected_first, "'y"]


def test_plan_columns_splits_space_separated_names_in_single_cell():
    rows = [["Ramanshift[1/cm] Intensity"], ["82.6", "1608"]]
    plans = plan_columns(rows, Layout(1, "brackets", 2), "point")
    assert [(p.name, p.unit) for p in plans] == [("Ramanshift", "1/cm"), ("Intensity", "")]


def test_plan_columns_assigns_roles_dates_and_unused_empty_column():
    rows = [
        ["Sample", "Time", "Signal", "", "Recorded"],
        ["S1", "1", "2.5", "", "2026-12-31"],
        ["S2", "2", "3.5", "", "2026-12-31 10:30:00"],
    ]
    plans = plan_columns(rows, Layout(1, "brackets", 2), "point")
    assert [(p.kind, p.role, p.use) for p in plans] == [
        ("text", "Label", True),
        ("number", "X", True),
        ("number", "Y", True),
        ("text", "Label", False),
        ("date", "Label", True),
    ]


@pytest.mark.parametrize("code", ["007", "12345678901234567"])
def test_plan_columns_keeps_codes_and_long_ids_as_text(code):
    plans = plan_columns([["id", "val"], [code, "1"]], Layout(1, "brackets", 2), "point")
    assert plans[0].kind == "text"
    assert plans[0].role == "Label"


@pytest.mark.parametrize(("index", "expected"), [
    (0, "A"),
    (25, "Z"),
    (26, "AA"),
    (701, "ZZ"),
    (702, "AAA"),
])
def test_column_letter(index, expected):
    assert column_letter(index) == expected


def test_convert_treats_blanks_and_na_as_null_never_zero():
    plans = [ColumnPlan(0, "sample", kind="text", role="Label"), ColumnPlan(1, "val", kind="number", role="Y")]
    piece = make_piece([["a", ""], ["b", "  "], ["c", "NA"], ["d", "5"]], [2, 3, 4, 5], 2, [], 1.0)
    result = convert(piece, plans, DEFAULT_MISSING, "point", 1)
    assert result.table["c2"].to_list() == [None, None, None, 5.0]
    assert result.rejected.height == 0
    assert result.missing == {"c1": 0, "c2": 3}


def test_convert_reports_non_numbers_too_large_and_unicode_minus():
    plans = [ColumnPlan(0, "val", kind="number", role="X")]
    piece = make_piece([["abc"], ["1e999"], ["\u22125"]], [2, 3, 4], 1, [], 1.0)
    result = convert(piece, plans, DEFAULT_MISSING, "point", 1)
    assert result.table["c1"].to_list() == [None, None, -5.0]
    assert result.rejected.to_dicts() == [
        {"row_id": 1, "column": "c1", "file_row": 2, "text": "abc", "reason": NOT_A_NUMBER},
        {"row_id": 2, "column": "c1", "file_row": 3, "text": "1e999", "reason": TOO_LARGE},
    ]


def test_convert_decimal_comma_reads_scientific_notation_and_refuses_point():
    plans = [ColumnPlan(0, "val", kind="number", role="X")]
    piece = make_piece([["3,000744e+003"], ["1.5"]], [2, 3], 1, [], 1.0)
    result = convert(piece, plans, DEFAULT_MISSING, "comma", 1)
    assert result.table["c1"].to_list() == [3000.744, None]
    assert result.rejected.to_dicts() == [
        {"row_id": 2, "column": "c1", "file_row": 3, "text": "1.5", "reason": NOT_A_NUMBER},
    ]


def test_convert_drops_empty_rows_without_row_id_gaps_and_respects_first_id():
    plans = [ColumnPlan(0, "val", kind="number", role="X")]
    piece = make_piece([["10"], [""], ["  "], ["20"], ["bad"]], [2, 3, 4, 5, 6], 1, [], 1.0)

    first = convert(piece, plans, DEFAULT_MISSING, "point", 1)
    assert first.empty_rows == 2
    assert first.table[ROW_ID].to_list() == [1, 2, 3]
    assert first.rejected.to_dicts() == [
        {"row_id": 3, "column": "c1", "file_row": 6, "text": "bad", "reason": NOT_A_NUMBER},
    ]

    later = convert(piece, plans, DEFAULT_MISSING, "point", 50)
    assert later.table[ROW_ID].to_list() == [50, 51, 52]
    assert later.rejected["row_id"].to_list() == [52]


def test_convert_parses_dmy_and_mdy_dates_and_rejects_invalid_date():
    dmy_plans = [ColumnPlan(0, "d", kind="date", role="X", date_order="dmy")]
    dmy = convert(make_piece([["31/12/2026"], ["31/02/2026"]], [2, 3], 1, [], 1.0), dmy_plans, DEFAULT_MISSING, "point", 1)
    assert dmy.table["c1"].to_list() == [datetime(2026, 12, 31), None]
    assert dmy.rejected.to_dicts() == [
        {"row_id": 2, "column": "c1", "file_row": 3, "text": "31/02/2026", "reason": NOT_A_DATE},
    ]

    mdy_plans = [ColumnPlan(0, "d", kind="date", role="X", date_order="mdy")]
    mdy = convert(make_piece([["12/31/2026 10:30"]], [2], 1, [], 1.0), mdy_plans, DEFAULT_MISSING, "point", 1)
    assert mdy.table["c1"].to_list() == [datetime(2026, 12, 31, 10, 30)]
    assert mdy.rejected.height == 0


def test_convert_counts_changed_numbers_and_left_out_cells():
    plans = [
        ColumnPlan(0, "code", kind="number", role="X"),
        ColumnPlan(1, "Column B", kind="text", role="Label", use=False, looks_empty=True),
    ]
    piece = make_piece([["007", "late"], ["8", ""], ["12345678901234567", None]], [2, 3, 4], 2, [], 1.0)
    result = convert(piece, plans, DEFAULT_MISSING, "point", 1)
    assert result.changed == {"c1": 2}
    assert result.left_out == {"c2": 1}


def test_plan_columns_detects_y_error_columns():
    rows = [
        ["Time", "sd", "Stress (MPa)", "Stress SD (MPa)", "strain_se", "Force", "Force-std.err", "Speed", "observed", "Error note", "Val", "uncertainty"],
        ["1", "0.1", "10", "0.5", "0.2", "20", "1.0", "5", "6", "ok", "8", "0.3"],
    ]
    plans = plan_columns(rows, Layout(1, "brackets", 2), "point")
    assert [p.role for p in plans] == [
        "X",
        "Y",        # Right of X, not Y
        "Y",
        "Y error",  # Right of Y, has whole word "sd"
        "Y",        # Right of Y error, not Y
        "Y",
        "Y error",  # Split at "-" and "." -> "std" / "err"
        "Y",        # "speed" does not contain whole word "se"
        "Y",        # "observed" does not contain whole word "se"
        "Label",    # Text column, never Y error
        "Y",
        "Y error",  # Right of Y, has "uncertainty"
    ]


def test_tensile_fixture_roles():
    ready = prepare(FIXTURES / "tensile.csv", {})
    assert [plan.role for plan in ready.plans] == ["X", "Y", "Y error", "Y", "Y error", "Y", "Y error"]
