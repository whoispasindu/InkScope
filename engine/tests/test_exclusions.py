"""Excluded values stay in the table, and no calculation uses them."""
import pytest
from conftest import go_on

from inkscope.cell_changes import set_cell
from inkscope.column_changes import add_column, remove_column
from inkscope.exclusions import exclude, excluded_rows, put_back
from inkscope.graph_drawing import draw
from inkscope.graph_records import GraphSettings, with_styles
from inkscope.problems import Problem
from inkscope.records import MOST_EXCLUDED, Exclusion
from inkscope.shown_cells import read_block
from inkscope.statistics import describe

STRENGTH = "sample,strength (MPa)\n1,10\n2,12\n3,14\n4,16\n5,\n"


def cell(row, column="c2"):
    return {"row": row, "column": column}


def mean(sheet, column="c2"):
    return describe(sheet.used(), [column], None, go_on).mean


def test_the_value_stays_but_no_number_uses_it(sheet_of):
    before = sheet_of(STRENGTH)
    after = exclude(before, [cell(4)], "  The sample  slipped ")
    assert (mean(before), mean(after), describe(after.used(), ["c2"], None, go_on).count) == (13, 12, 3)
    assert after.version != before.version == before.used().version and after.used().version == after.version
    shown = read_block(after, range(5), ["c1", "c2"])
    assert shown["cells"]["c2"] == [10, 12, 14, 16, None]
    assert shown["excluded"] == [{"row": 3, "column": "c2", "reason": "The sample slipped"}]
    assert read_block(after, range(2), ["c2"])["excluded"] == read_block(after, range(5), ["c1"])["excluded"] == []
    back = put_back(after, [cell(4)])
    assert mean(back) == 13 and back.record.exclusions == () and back.used() is back


def test_a_new_reason_replaces_the_old_one(sheet_of):
    sheet = exclude(exclude(sheet_of(STRENGTH), [cell(1), cell(4)], "First"), [cell(4), cell(5)], "Second")
    assert [(one.row, one.reason) for one in sheet.record.exclusions] == [(1, "First"), (4, "Second")]


def test_a_calculated_value_follows_the_one_it_comes_from(sheet_of):
    sheet = add_column(sheet_of(STRENGTH), "Double", "number", "B * 2")
    without = exclude(sheet, [cell(4)], "Bad")
    assert mean(without, "c3") == 24 and excluded_rows(without, ["c3"]) == {4: [Exclusion("c2", 4, "Bad")]} and excluded_rows(without, ["c1"]) == {}
    own = exclude(sheet, [cell(1, "c3")], "Only here")
    assert (mean(own, "c3"), mean(own)) == (28, 13)
    assert remove_column(own, "c3").record.exclusions == ()


def test_an_edit_does_not_bring_a_value_back(sheet_of):
    sheet = set_cell(exclude(sheet_of(STRENGTH), [cell(4)], "Bad"), None, 3, "c2", "1000")[0]
    assert mean(sheet) == 12 and sheet.read(range(3, 4), ["c2"])["c2"][0] == 1000


@pytest.mark.parametrize(("cells", "reason", "why"), [
    ([cell(4)], " ", "Write a reason"), ([cell(4)], "x" * 201, "at most 200"), ([cell(5)], "Bad", "no value here"), ([], "Bad", "no value here"),
    ([cell(6)], "Bad", "not in the table"), ([cell(0)], "Bad", "not in the table"), ([cell(1, "c9")], "Bad", "not in the table"), ([cell("1")], "Bad", "not in the table"),
])
def test_what_cannot_be_excluded(sheet_of, cells, reason, why):
    with pytest.raises(Problem, match=why):
        exclude(sheet_of(STRENGTH), cells, reason)


def test_text_and_too_many_values(sheet_of):
    with pytest.raises(Problem, match="Only numbers"):
        exclude(sheet_of("name,y\na,1\n"), [cell(1, "c1")], "Bad")
    with pytest.raises(Problem, match="is not excluded"):
        put_back(sheet_of(STRENGTH), [cell(1)])
    long = sheet_of("x\n" + "1\n" * (MOST_EXCLUDED + 1), part_size=None)
    with pytest.raises(Problem, match="at most 10,000"):
        exclude(long, [cell(row, "c1") for row in range(1, MOST_EXCLUDED + 2)], "Bad")


def test_a_graph_does_not_use_it(sheet_of):
    sheet = exclude(sheet_of(STRENGTH), [cell(4)], "Bad")
    settings = with_styles(GraphSettings("scatter", sheet.record.id, "c1", ("c2",)), ["c2"])
    assert draw(sheet, settings, go_on) != draw(sheet.used(), settings, go_on)
    assert max(draw(sheet.used(), settings, go_on)["curves"][0]["y"]) == 14
