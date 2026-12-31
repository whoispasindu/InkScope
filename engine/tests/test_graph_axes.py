import json
import math
from datetime import datetime, timezone

import pytest

from inkscope.graph_axes import EPOCH, US_PER_SEC, AxisRange, build_axis
from inkscope.graph_records import AxisSettings
from inkscope.problems import Problem
from inkscope.student_t import t_quantile_95

AXIS_KEYS = {"title", "auto_title", "kind", "low", "high", "log", "auto", "ticks", "small_ticks", "not_shown"}


def _us(year: int, month: int, day: int, hour: int = 0, minute: int = 0, second: int = 0) -> float:
    delta = datetime(year, month, day, hour, minute, second, tzinfo=timezone.utc) - EPOCH
    return float((delta.days * 86400 + delta.seconds) * US_PER_SEC)


@pytest.mark.parametrize(("df", "expected"), [
    (1, 12.706205),
    (2, 4.302653),
    (3, 3.182446),
    (4, 2.776445),
    (10, 2.228139),
    (30, 2.042272),
    (100, 1.983972),
])
def test_student_t_exact_values(df, expected):
    assert t_quantile_95(df + 1) == pytest.approx(expected, abs=1e-6)


def test_student_t_large_and_invalid():
    assert t_quantile_95(1_000_001) == pytest.approx(1.959964, abs=5e-6)
    assert abs(t_quantile_95(1001) - t_quantile_95(1002)) < 1e-5
    with pytest.raises(ValueError):
        t_quantile_95(1)


def test_linear_zero_start_and_tight_rules():
    near_zero = build_axis(AxisSettings(), AxisRange(10.0, 50.0), auto_title="Force (N)")
    assert set(near_zero) == AXIS_KEYS
    assert near_zero["low"] == 0.0 and near_zero["high"] == 50.0
    assert [t["at"] for t in near_zero["ticks"]] == [0.0, 10.0, 20.0, 30.0, 40.0, 50.0]
    assert near_zero["small_ticks"] == [5.0, 15.0, 25.0, 35.0, 45.0]
    assert near_zero["title"] == "Force (N)" and near_zero["auto_title"] == "Force (N)"

    away = build_axis(AxisSettings(), AxisRange(20.0, 50.0))
    assert away["low"] == 20.0 and away["high"] == 50.0

    # For X of line graphs, do not leave more than one step empty.
    tight = build_axis(AxisSettings(), AxisRange(12.0, 40.0), tight_x=True)
    assert tight["low"] == 10.0 and tight["high"] == 40.0
    assert 12.0 - tight["low"] <= tight["auto"]["step"]

    # Histogram X axis goes from first to last edge rounded out to steps without snapping to zero.
    hist = build_axis(AxisSettings(), AxisRange(10.0, 50.0), exact_ends=True)
    assert hist["low"] == 10.0 and hist["high"] == 50.0


def test_linear_start_at_zero_for_positive_and_negative_columns():
    pos = build_axis(AxisSettings(), AxisRange(30.0, 50.0), start_at_zero=True)
    assert pos["low"] == 0.0 and pos["high"] == 50.0

    neg = build_axis(AxisSettings(), AxisRange(-50.0, -30.0), start_at_zero=True)
    assert neg["low"] == -50.0 and neg["high"] == 0.0

    both = build_axis(AxisSettings(), AxisRange(-12.0, 38.0), start_at_zero=True)
    assert both["low"] <= -12.0 and both["high"] >= 38.0 and both["low"] < 0.0 < both["high"]


def test_linear_formatting_decimals_zero_and_scientific():
    axis = build_axis(AxisSettings(), AxisRange(-1.0, 1.0))
    texts = [t["text"] for t in axis["ticks"]]
    assert texts == ["-1.0", "-0.5", "0.0", "0.5", "1.0"]
    assert not {"-0", "-0.0", "-0.00"} & set(texts)

    big = build_axis(AxisSettings(), AxisRange(0.0, 1e7))
    big_texts = [t["text"] for t in big["ticks"]]
    assert "0" in big_texts and "2×10^6" in big_texts

    tiny = build_axis(AxisSettings(), AxisRange(0.0, 1e-4))
    tiny_texts = [t["text"] for t in tiny["ticks"]]
    assert tiny_texts[0] == "0"
    assert any("×10^-" in text for text in tiny_texts[1:])


def test_user_overrides_and_errors():
    custom = build_axis(AxisSettings(title="", low=5.0, high=25.0, step=5.0), AxisRange(0.0, 100.0), auto_title="Auto")
    assert custom["title"] == "" and custom["auto_title"] == "Auto"
    assert (custom["low"], custom["high"]) == (5.0, 25.0)
    assert custom["auto"] == {"low": 0.0, "high": 100.0, "step": 20.0}
    assert [t["at"] for t in custom["ticks"]] == [5.0, 10.0, 15.0, 20.0, 25.0]

    with pytest.raises(Problem, match="smaller than"):
        build_axis(AxisSettings(low=120.0), AxisRange(0.0, 100.0))
    with pytest.raises(Problem, match="more than 60"):
        build_axis(AxisSettings(low=0.0, high=100.0, step=1.0), AxisRange(0.0, 100.0))


def test_log_axis_ticks_and_formatting():
    plain = build_axis(AxisSettings(log=True), AxisRange(0.001, 1000.0, 0.001, 3))
    assert plain["log"] is True and plain["not_shown"] == 3 and plain["auto"]["step"] is None
    assert [t["text"] for t in plain["ticks"]] == ["0.001", "0.01", "0.1", "1", "10", "100", "1000"]
    assert 2.0 in plain["small_ticks"] and 9.0 in plain["small_ticks"]

    large = build_axis(AxisSettings(log=True), AxisRange(1e4, 1e6, 1e4))
    texts = [t["text"] for t in large["ticks"]]
    assert "10^5" in texts and "2×10^5" in texts

    wide = build_axis(AxisSettings(log=True), AxisRange(1.0, 1e12, 1.0))
    assert len(wide["ticks"]) <= 8
    assert [t["text"] for t in wide["ticks"]][:2] == ["10^0", "10^2"]

    # All numbers of an axis are written in the same way.
    small = build_axis(AxisSettings(log=True), AxisRange(5e-5, 2.0, 5e-5))
    assert [t["text"] for t in small["ticks"]] == ["10^-4", "10^-3", "10^-2", "10^-1", "10^0"]
    plain = build_axis(AxisSettings(log=True), AxisRange(200.0, 9000.0, 200.0))
    assert plain["ticks"][-1]["text"] == "10000"

    with pytest.raises(Problem, match="above zero"):
        build_axis(AxisSettings(log=True, low=0.0), AxisRange(1.0, 10.0, 1.0))


def test_date_axis_steps_and_formats():
    sec = build_axis(AxisSettings(), AxisRange(_us(2026, 1, 1, 14, 30, 0), _us(2026, 1, 1, 14, 30, 30)), kind="date")
    assert sec["kind"] == "date" and sec["auto"]["step"] is None
    assert "14:30:05" in [t["text"] for t in sec["ticks"]]

    minute = build_axis(AxisSettings(), AxisRange(_us(2026, 1, 1, 14, 0), _us(2026, 1, 1, 15, 0)), kind="date")
    assert "14:30" in [t["text"] for t in minute["ticks"]]

    day = build_axis(AxisSettings(), AxisRange(_us(2026, 1, 1), _us(2026, 1, 5)), kind="date")
    assert [t["text"] for t in day["ticks"]] == ["1 Jan", "2 Jan", "3 Jan", "4 Jan", "5 Jan"]

    month = build_axis(AxisSettings(), AxisRange(_us(2026, 1, 1), _us(2026, 7, 1)), kind="date")
    assert "Jan 2026" in [t["text"] for t in month["ticks"]]

    year = build_axis(AxisSettings(step=123.0), AxisRange(_us(2020, 1, 1), _us(2026, 1, 1)), kind="date")
    assert [t["text"] for t in year["ticks"]] == ["2020", "2021", "2022", "2023", "2024", "2025", "2026"]

    with pytest.raises(Problem):
        build_axis(AxisSettings(log=True), AxisRange(_us(2026, 1, 1), _us(2026, 1, 5)), kind="date")


def test_names_axis():
    axis = build_axis(AxisSettings(), AxisRange(), kind="names", auto_title="Species", names=["Adelie", "Chinstrap", "Gentoo"])
    assert axis["kind"] == "names" and axis["low"] == -0.5 and axis["high"] == 2.5
    assert axis["ticks"] == [{"at": 0.0, "text": "Adelie"}, {"at": 1.0, "text": "Chinstrap"}, {"at": 2.0, "text": "Gentoo"}]
    assert axis["small_ticks"] == []


def test_many_ranges_always_give_valid_ticks_and_json():
    linear_ranges = [
        (None, None),
        (0.0, 0.0),
        (5.0, 5.0),
        (-7.5, -7.5),
        (1e-9, 1e-9),
        (0.0, 1.0),
        (0.1, 0.1005),
        (-100.0, 100.0),
        (-50.0, -10.0),
        (1.0, 1.00001),
        (1e-8, 5e-8),
        (1e6, 7e6),
        (1e12, 1e12 + 10.0),
        (0.0, 3.14159),
        (250.0, 260.0),
        (-1e9, 1e9),
    ]
    for lo, hi in linear_ranges:
        for flag in ({}, {"start_at_zero": True}, {"tight_x": True}, {"exact_ends": True}):
            axis = build_axis(AxisSettings(), AxisRange(lo, hi), **flag)
            assert axis["low"] < axis["high"]
            assert 2 <= len(axis["ticks"]) <= 60
            assert all(math.isfinite(t["at"]) for t in axis["ticks"])
            json.dumps(axis, allow_nan=False)

    log_ranges = [
        (None, None),
        (0.0, 0.0),
        (1.0, 1.0),
        (1e-6, 1e-5),
        (0.001, 9999.0),
        (1.0, 1e10),
        (1e-50, 1e50),
        (3.0, 4.0),
    ]
    for lo, hi in log_ranges:
        axis = build_axis(AxisSettings(log=True), AxisRange(lo, hi, lo))
        assert 0.0 < axis["low"] < axis["high"]
        assert 2 <= len(axis["ticks"]) <= 60
        json.dumps(axis, allow_nan=False)

    date_ranges = [
        (None, None),
        (_us(2026, 1, 1), _us(2026, 1, 1)),
        (_us(2026, 1, 1, 0, 0, 0), _us(2026, 1, 1, 0, 0, 10)),
        (_us(2026, 1, 1, 0, 0), _us(2026, 1, 1, 0, 20)),
        (_us(2026, 1, 1, 0, 0), _us(2026, 1, 1, 18, 0)),
        (_us(2026, 1, 1), _us(2026, 1, 15)),
        (_us(2026, 1, 1), _us(2026, 3, 1)),
        (_us(2026, 1, 1), _us(2027, 6, 1)),
        (_us(2000, 1, 1), _us(2050, 1, 1)),
    ]
    for lo, hi in date_ranges:
        axis = build_axis(AxisSettings(), AxisRange(lo, hi), kind="date")
        assert axis["low"] < axis["high"]
        assert 2 <= len(axis["ticks"]) <= 60
        json.dumps(axis, allow_nan=False)
