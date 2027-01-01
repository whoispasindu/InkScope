"""The report “Compare groups”: which values it uses, what it says about them, and that no p is shown before a test is chosen."""
import json
from dataclasses import replace

import pytest
from conftest import FIXTURES, go_on

from inkscope.analysis_records import AnalysisSettings, read_analysis_settings
from inkscope.analysis_run import run_analysis
from inkscope.compare_settings import CompareSettings
from inkscope.exclusions import exclude
from inkscope.group_marks import group_places, mark_levels
from inkscope.plain_table import text_of
from inkscope.result_table import result_tables
from inkscope.sheet_matching import on_other_sheet

PENGUINS = FIXTURES / "real" / "biology" / "penguins.csv"
R = json.loads((FIXTURES / "r" / "group_tests.json").read_text())
SLEEP = "patient,drug 1 (h),drug 2 (h)\n" + "".join(f"{i},{a},{b}\n" for i, (a, b) in enumerate(zip(R["pairs"]["sleep"]["x"], R["pairs"]["sleep"]["y"], strict=True), 1))
SMALL = "group,y (kPa)\na,1\na,2\na,4\nb,3\nb,5\nb,9\nc,8\nc,9\nc,11\n,7\nc,\n"


def run(sheet, compare, ys=("c2",), group="c1", **more):
    found = run_analysis(sheet, AnalysisSettings("compare", sheet.record.id, tuple(ys), group=group, compare=compare, **more), go_on)
    json.dumps(found, allow_nan=False)
    return found


@pytest.fixture
def penguins(sheet_of):
    """The sheet, and the ID of a column by its name"""
    sheet = sheet_of(PENGUINS, None)
    return sheet, lambda name: next(column.id for column in sheet.columns.values() if column.name.startswith(name))


def test_three_species_as_in_r(penguins):
    sheet, column = penguins
    settings = CompareSettings("many", "welch_anova", correction="games_howell")
    found = run(sheet, settings, [column("body_mass")], column("species"))
    report, expected = found["compare"], R["groups"]["penguins"]
    assert [(one["name"], one["numbers"]["count"], one["missing"]) for one in found["datasets"]] == [("Adelie", 151, 1), ("Chinstrap", 68, 0), ("Gentoo", 123, 1)]
    assert (report["problem"], report["left_out"], report["correction"]) == ("", 2, "games_howell")
    assert (report["test"]["value"], report["test"]["p"]) == pytest.approx((expected["welch"]["f"], expected["welch"]["p"]))
    assert [(one["name"], one["mark"]) for one in report["pairs"]] == [("Adelie → Chinstrap", "n.s."), ("Adelie → Gentoo", "***"), ("Chinstrap → Gentoo", "***")]
    assert report["pairs"][0]["p"] == pytest.approx(expected["games_howell"]["p"][0], rel=1e-5)
    assert [(one["w"], one["p"]) for one in report["normal"]] == [pytest.approx((one["w"], one["p"]), rel=1e-6) for one in expected["normal"]]
    assert (report["spread"]["f"], report["spread"]["p"]) == pytest.approx((expected["spread"]["f"], expected["spread"]["p"]))


def test_two_factors_leave_out_rows_without_a_sex(penguins):
    sheet, column = penguins
    settings = CompareSettings("factors", "two_way", second=column("sex"))
    found = run(sheet, settings, [column("body_mass")], column("species"))
    report = found["compare"]
    assert [one["name"] for one in found["datasets"]][:3] == ["Adelie, female", "Adelie, male", "Chinstrap, female"]
    assert [one["numbers"]["count"] for one in found["datasets"]] == [73, 73, 34, 34, 58, 61]
    assert report["left_out"] == 11
    assert [(term["name"], term["f"]) for term in report["terms"][:3]] == [(name, pytest.approx(one["f"])) for name, one in zip(("first", "second", "both"), R["factors"]["penguins"]["type2"], strict=True)]
    assert [one["name"] for one in report["pairs"]] == [f"{species}, female → male" for species in ("Adelie", "Chinstrap", "Gentoo")]
    assert [(one["first"], one["second"]) for one in report["pairs"]] == [(0, 1), (2, 3), (4, 5)]
    assert [(one["name"], one["count"]) for one in report["normal"]] == [("Distances from the group means", 333)]
    means = run(sheet, replace(settings, cells="first", correction="tukey"), [column("body_mass")], column("species"))["compare"]
    assert [(one["name"], one["first"]) for one in means["pairs"]] == [("Adelie → Chinstrap", None), ("Adelie → Gentoo", None), ("Chinstrap → Gentoo", None)]
    assert (means["correction"], run(sheet, replace(settings, correction="tukey"), [column("body_mass")], column("species"))["compare"]["correction"]) == ("tukey", "holm")


def test_pairs_use_only_complete_rows(sheet_of):
    settings = CompareSettings("pairs", "paired_t")
    found = run(sheet_of(SLEEP + "11,3,\n12,,\n"), settings, ["c2", "c3"], "")
    report, expected = found["compare"], R["pairs"]["sleep"]["t"]["two"]
    assert (report["test"]["value"], report["test"]["df"], report["test"]["p"]) == pytest.approx((expected["t"], expected["df"], expected["p"]))
    assert ([one["numbers"]["count"] for one in found["datasets"]], report["left_out"]) == ([10, 10], 1)
    assert [one["name"] for one in report["normal"]] == ["Differences"] and len(report["places"][0]["x"]) == 10
    assert report["pairs"][0]["name"] == "drug 1 → drug 2" and report["pairs"][0]["mark"] == "**"


def test_an_excluded_value_takes_its_pair_with_it(sheet_of):
    sheet = exclude(sheet_of(SLEEP), [{"column": "c3", "row": 9}], "Fell asleep late")
    found = run(sheet, CompareSettings("pairs", "signed_rank"), ["c2", "c3"], "")
    assert [one["numbers"]["count"] for one in found["datasets"]] == [9, 9]
    for dataset, y in zip(found["datasets"], (0.0, 4.6), strict=True):
        assert dataset["excluded"] == [{"row": 9, "x": 9.0, "y": y, "reason": "Fell asleep late", "columns": ["c3"]}]
    assert found["compare"]["left_out"] == 0


def test_no_p_of_a_test_before_the_user_has_chosen(sheet_of):
    for question in ("one", "two", "many"):
        report = run(sheet_of(SMALL), CompareSettings(question))["compare"]
        assert (report["test"], report["terms"], report["pairs"], report["problem"]) == (None, [], [], "")
        assert report["normal"]


def test_the_groups_of_a_question(sheet_of):
    sheet = sheet_of(SMALL)

    def names(question, *groups):
        found = run(sheet, CompareSettings(question, groups=groups))
        assert [one["name"] for one in found["compare"]["all"]] == ["a", "b", "c"]
        return [one["name"] for one in found["datasets"]]

    assert (names("many"), names("two"), names("one")) == (["a", "b", "c"], ["a", "b"], ["a"])
    assert (names("two", "=c", "=a"), names("one", "=b"), names("two", "=c"), names("two", "=gone")) == (["a", "c"], ["b"], ["a", "c"], ["a", "b"])


def test_rows_with_only_a_group_or_only_a_value_are_counted(sheet_of):
    assert run(sheet_of(SMALL), CompareSettings("many"))["compare"]["left_out"] == 2
    assert run(sheet_of(SMALL), CompareSettings("two"))["compare"]["left_out"] == 1  # The row without a value is in group c.


def test_columns_as_groups(sheet_of):
    sheet = sheet_of("a (g),b (g),c (g)\n1,4,7\n2,5,9\n3,6,\n")
    found = run(sheet, CompareSettings("many", "anova", pairs="control", control="c2", correction="tukey"), ["c1", "c2", "c3"], "")
    assert ([one["numbers"]["count"] for one in found["datasets"]], found["compare"]["left_out"]) == ([3, 3, 2], 0)
    assert [one["name"] for one in found["compare"]["pairs"]] == ["b → a", "b → c"]
    assert found["compare"]["correction"] == "holm"  # Tukey is only for all pairs.


def test_boxes_and_violins(sheet_of):
    sheet = sheet_of("g,y\n" + "".join(f"a,{y}\n" for y in (1, 2, 3, 4, 5, 20)) + "b,7\nb,7\n")
    first, second = run(sheet, CompareSettings("two"))["datasets"]
    assert first["more"]["box"] == {"low": 1, "q1": 2.25, "median": 3.5, "q3": 4.75, "high": 5, "mean": pytest.approx(35 / 6)}
    violin = first["more"]["violin"]
    assert (violin["y"][0], violin["y"][-1], max(violin["x"])) == (1, 20, 1)
    assert second["more"]["violin"] == {"x": [1.0], "y": [7.0]}


@pytest.mark.parametrize(("compare", "ys", "group", "says"), [
    (CompareSettings("many", "anova"), ["c2"], "c3", "three groups or more|3 groups or more"),
    (CompareSettings("pairs", "paired_t"), ["c2"], "", "2 columns"),
    (CompareSettings("pairs", "paired_t"), ["c2"], "c1", "every row is one subject"),
    (CompareSettings("factors", "two_way"), ["c2"], "c1", "two columns"),
    (CompareSettings("factors", "two_way", second="c3"), ["c2"], "c1", "every combination"),
    (CompareSettings("two", "welch_t"), ["c2", "c4"], "", "different units"),
])
def test_clear_problems(sheet_of, compare, ys, group, says):
    sheet = sheet_of("g,y (V),h,z (A)\na,1,p,2\na,2,p,3\nb,3,p,4\nb,4,q,5\n")
    found = run(sheet, compare, ys, group)["compare"]
    assert found["test"] is None
    with pytest.raises(AssertionError, match=says):
        raise AssertionError(found["problem"])


def test_a_group_with_one_value(sheet_of):
    report = run(sheet_of("g,y\na,1\na,2\nb,3\n"), CompareSettings("two", "welch_t"))["compare"]
    assert "“b” has only 1 value" in report["problem"] and report["test"] is None and report["normal"]


def test_settings_of_an_older_project():
    settings = read_analysis_settings({"kind": "line", "table": "0" * 12, "ys": ["c2"], "x": "", "group": "", "range": "all", "start": 0, "end": 0, "percent": False, "gap": "stop", "decimals": -1})
    assert settings.compare == CompareSettings()


def tables(sheet, compare, ys=("c2",), group="c1"):
    return result_tables(sheet, AnalysisSettings("compare", sheet.record.id, tuple(ys), group=group, compare=compare), go_on)


def test_the_tables_for_excel(sheet_of):
    sheet = sheet_of(SMALL)
    assert [[column.name for column in table.columns][0] for table in tables(sheet, CompareSettings("many"))] == ["Group"]
    test, pairs, groups = tables(sheet, CompareSettings("many", "anova", correction="tukey"))
    assert [row[0] for row in test.rows] == ["Between the groups", "Inside the groups"] and test.rows[1][4:] == ["", "", ""]
    assert [column.name for column in pairs.columns] == ["Pair", "Difference", "95 % from", "95 % to", "p corrected", "Hedges g", "Mark"]
    assert pairs.columns[1].unit == "kPa" and pairs.rows[1][0] == "a → c"
    assert groups.rows[2][:1] + groups.rows[2][5:6] == ["c", "3"]
    test, groups = tables(sheet, CompareSettings("two", "welch_t", side="greater"))
    assert test.rows[0][0] == "Welch’s t-test, one-sided (greater)"
    assert [column.name for column in test.columns] == ["Test", "t", "df", "p", "Difference", "95 % from", "Hedges g"]
    assert text_of([test, groups], "\t").count("\r\n\r\n") == 1


def test_ranks_have_their_own_columns(sheet_of):
    test, pairs, _ = tables(sheet_of(SMALL), CompareSettings("many", "kruskal", correction="none"))
    assert [column.name for column in test.columns] == ["Test", "H", "df", "p", "ε²"]
    assert [column.name for column in pairs.columns] == ["Pair", "Difference of the medians", "z", "p", "r", "Mark"]


def test_the_same_comparison_on_another_sheet(sheet_of):
    sheet, other = sheet_of(SLEEP), sheet_of("patient,note,drug 1 (h),drug 2 (h)\n1,x,1,2\n")
    settings = AnalysisSettings("compare", sheet.record.id, ("c2", "c3"), compare=CompareSettings("many", groups=("c2", "c3"), control="c3"))
    moved, _ = on_other_sheet(settings, sheet, other)
    assert (moved.ys, moved.compare.groups, moved.compare.control) == (("c3", "c4"), ("c3", "c4"), "c4")


def test_marks_do_not_cross():
    places = group_places(4, 0)
    spans = [(places[a], places[b]) for a, b in ((0, 1), (0, 2), (0, 3), (1, 2), (1, 3), (2, 3))]
    levels = mark_levels(spans)
    assert (levels[0], levels[5]) == (0, 0) and levels[3] > 0
    for level in set(levels):
        row = sorted(span for span, one in zip(spans, levels, strict=True) if one == level)
        assert all(a[1] < b[0] for a, b in zip(row, row[1:]))
    assert group_places(2, 2) == pytest.approx([-0.21, 0.21, 0.79, 1.21])


def test_only_pairs_that_differ_have_a_mark_if_there_are_many(sheet_of):
    sheet = sheet_of("g,y\n" + "".join(f"{g},{base + i}\n" for g, base in zip("abcd", (0, 1, 2, 90), strict=True) for i in range(3)))
    pairs = run(sheet, CompareSettings("many", "anova", correction="tukey"))["compare"]["pairs"]
    assert [(one["name"], one["level"]) for one in pairs if one["level"] is not None] == [("a → d", 2), ("b → d", 1), ("c → d", 0)]
