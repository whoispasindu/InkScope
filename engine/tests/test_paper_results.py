"""Every result has a key that stays the same, a name for LaTeX and a text for the paper."""
import json
import re

import pytest

from conftest import go_on
from inkscope.analysis_records import AnalysisSettings
from inkscope.compare_settings import CompareSettings
from inkscope.fit_settings import CurveSettings, SignalSettings
from inkscope.latex_names import free_name
from inkscope.paper_files import from_latex, in_latex
from inkscope.paper_records import WRITTEN
from inkscope.paper_results import difference, paper_results, written
from inkscope.problems import Problem

PEAKS = "x,y (V)\n" + "".join(f"{i},{100 * 2 ** (-((i - 30) / 4) ** 2) + 60 * 2 ** (-((i - 70) / 5) ** 2):.6f}\n" for i in range(101))
GROUPS = "g,h,y\n" + "".join(f"{'ABC'[i % 3]},{'xy'[i % 2]},{i % 3 * 5 + i * 7 % 5}\n" for i in range(36))


@pytest.mark.parametrize(("key", "value", "decimals", "text"), [
    ("numbers:mean:=A", 13, 1, "13.0"), ("numbers:mean:=A", 2.5, 0, "3"), ("numbers:mean:=A", -2.5, 0, "−3"), ("numbers:mean:=A", 1.005, 2, "1.00"), ("numbers:mean:=A", -0.04, 1, "0.0"),
    ("numbers:mean:=A", 1e300, 2, "1" + "0" * 15), ("numbers:mean:=A", 1e-300, 10, "0.0000000000"), ("numbers:count:=A", 4, 3, "4"),
    ("test:p:test", 0.03117, 3, "= 0.031"), ("test:p:test", 0.0009999, 3, "< 0.001"), ("test:p:test", 0.001, 3, "= 0.001"), ("test:p:test", 1e-200, 4, "< 0.0001"), ("test:p:test", 1.0, 2, "= 1.00"),
])
def test_written(key, value, decimals, text):
    found = written(key, value, decimals)
    assert found == text or (value == 1e300 and found.startswith(text))
    assert WRITTEN.fullmatch(found) and from_latex(in_latex(found)) == found


@pytest.mark.parametrize(("before", "after", "change"), [("13.0", "14.0", "+1.0"), ("1.62", "1.68", "+0.06"), ("−0.5", "0.25", "+0.75"), ("14.0", "13.0", "−1.0"), ("13", "13.0", ""), ("= 0.031", "= 0.205", "+0.174"), ("< 0.001", "= 0.2", ""), ("", "1", "")])
def test_difference(before, after, change):
    assert difference("", before, after) == change


CASES = {
    "statistics": (GROUPS, AnalysisSettings("statistics", "0" * 12, ("c3",), group="c1")),
    "line": (PEAKS, AnalysisSettings("line", "0" * 12, ("c2",))),
    "area": (PEAKS, AnalysisSettings("area", "0" * 12, ("c2",))),
    "highest": (PEAKS, AnalysisSettings("highest", "0" * 12, ("c2",))),
    "curve": (PEAKS, AnalysisSettings("curve", "0" * 12, ("c2",), range="x", start=15, end=45, curve=CurveSettings("gaussian"))),
    "peaks": (PEAKS, AnalysisSettings("peaks", "0" * 12, ("c2",), signal=SignalSettings(shape="gaussian"))),
    "test": (GROUPS, AnalysisSettings("compare", "0" * 12, ("c3",), group="c1", compare=CompareSettings("two", "welch_t"))),
    "pairs": (GROUPS, AnalysisSettings("compare", "0" * 12, ("c3",), group="c1", compare=CompareSettings("many", "anova"))),
    "factors": (GROUPS, AnalysisSettings("compare", "0" * 12, ("c3",), group="c1", compare=CompareSettings("factors", "two_way", second="c2"))),
}


@pytest.mark.parametrize("name", CASES)
def test_every_report_gives_results_with_good_names(name, sheet_of):
    from dataclasses import replace
    text, settings = CASES[name]
    sheet = sheet_of(text, None)
    results = paper_results(sheet, replace(settings, table=sheet.record.id), go_on)
    keys = [result.key for result in results]
    assert len(set(keys)) == len(keys) > 3 and len({result.name for result in results}) == len(keys)
    taken = []
    for result in results:
        taken.append(free_name(result.short, taken))
        assert re.fullmatch("[A-Za-z]{1,45}", taken[-1]) and result.value == float(result.digits) and 0 <= result.decimals <= 10
    assert len(set(taken)) == len(taken)
    json.dumps([vars(result) for result in results], allow_nan=False)


def test_the_value_of_a_test_has_its_letter_in_the_name(sheet_of):
    sheet = sheet_of(GROUPS, None)
    results = paper_results(sheet, AnalysisSettings("compare", sheet.record.id, ("c3",), group="c1", compare=CompareSettings("two", "welch_t")), go_on)
    assert {result.key: result.short for result in results}["test:value:test"] == "tValue"


def test_keys_do_not_change_with_the_name_of_a_column(sheet_of):
    from dataclasses import replace
    sheet = sheet_of("a,b,c\n1,5,2\n2,6,4\n3,9,7\n4,8,1\n", None)
    settings = AnalysisSettings("compare", sheet.record.id, ("c1", "c2", "c3"), compare=CompareSettings("again", "friedman"))
    columns = tuple(replace(column, name=f"new {column.name}") for column in sheet.record.columns)
    renamed = sheet.changed(record=replace(sheet.record, columns=columns))
    assert [one.key for one in paper_results(sheet, settings, go_on)] == [one.key for one in paper_results(renamed, settings, go_on)]


def test_a_smooth_curve_has_no_numbers(sheet_of):
    with pytest.raises(Problem, match="Link the graph"):
        paper_results(sheet_of(PEAKS, None), AnalysisSettings("smooth", "0" * 12, ("c2",)), go_on)
