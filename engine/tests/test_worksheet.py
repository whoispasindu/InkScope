import math
from statistics import mean, stdev

import numpy as np
import polars as pl
import pytest

from inkscope import workspace as module
from inkscope.cell_changes import clear_cells, fill, paste, set_cell
from inkscope.column_changes import add_column, change_column, remove_column
from inkscope.importing import import_files
from inkscope.problems import Cancelled, Problem
from inkscope.project import Project
from inkscope.quick_look import quick_look
from inkscope.shown_cells import copy_text, read_block, shown_rows
from inkscope.statistics import describe, describe_by
from inkscope.table_store import TableWriter
from inkscope.view import Filter, Sort, make_view
from inkscope.workspace import Workspace


def go_on():
    return False


@pytest.fixture
def small(tmp_path, monkeypatch):
    """Five rows in parts of two rows, so every step crosses the edge of a part."""
    add = TableWriter.add
    monkeypatch.setattr(TableWriter, "add", lambda self, frame: [add(self, part) for part in frame.iter_slices(2)])
    path = tmp_path / "small.csv"
    path.write_text("x (s),force (N),label,day\n1,30,b,2026-01-03\n2,32,a,2026-01-01\n3,34,B,\n4,,c,2026-01-02\n5,10,,2026-01-05\n")
    project = Project.create(tmp_path, "Small")
    import_files(project, [{"path": str(path)}], lambda _: None, go_on)
    yield Workspace(project)
    project.close()


def only(workspace):
    return workspace._now.sheets[0]


def values(sheet, column):
    return sheet.read(range(sheet.rows), [column])[column].to_list()


def reopen(workspace):
    folder = workspace.project.folder
    workspace.project.close()
    workspace.project = Project.open(folder)
    return Workspace(workspace.project)


def test_the_parts_really_are_small(small):
    assert only(small).record.part_rows == (2, 2, 1)


def test_reading_any_rows_in_any_order(small):
    sheet = only(small)
    assert sheet.read(range(1, 4), ["c2"])["c2"].to_list() == [32, 34, None]
    mixed = sheet.read(np.array([4, 0, 3], dtype=np.uint32), ["c1", "c2"])
    assert mixed.rows() == [(5, 5.0, 10.0), (1, 1.0, 30.0), (4, 4.0, None)]


def test_an_edit_shows_the_value_before_and_can_be_undone(small):
    changed, note = set_cell(only(small), None, 1, "c2", "99")
    small.change(changed)
    assert note == "" and values(only(small), "c2") == [30, 99, 34, None, 10]
    block = read_block(only(small), range(0, 3), ["c1", "c2"])
    assert block["edited"] == [{"row": 1, "column": "c2", "before": 32.0}] and only(small).edited == 1
    assert small.undo()["table"] == only(small).record.id and values(only(small), "c2")[1] == 32
    assert small.redo()["table"] == only(small).record.id and values(only(small), "c2")[1] == 99
    with pytest.raises(Problem, match="nothing to redo"):
        small.redo()


def test_typing_the_old_value_again_is_not_an_edit(small):
    changed, _ = set_cell(only(small), None, 1, "c2", "99")
    changed, _ = set_cell(changed, None, 1, "c2", "32")
    assert changed.edited == 0 and changed.edits.columns == {}


def test_edits_are_kept_on_the_disk(small):
    sheet, _ = set_cell(only(small), None, 0, "c3", "new")
    sheet, _ = set_cell(sheet, None, 0, "c4", "2027-05-06 07:08")
    sheet, _ = set_cell(sheet, None, 5, "c1", "6")
    sheet, _ = clear_cells(sheet, None, 0, 1, ["c2"])
    sheet = add_column(sheet, "double", "number", "A * 2")
    small.change(sheet)
    small.save()
    again = only(reopen(small))
    assert values(again, "c3")[0] == "new" and values(again, "c4")[0].isoformat() == "2027-05-06T07:08:00"
    assert values(again, "c1") == [1, 2, 3, 4, 5, 6] and values(again, "c2")[0] is None and values(again, "c5")[-1] == 12
    assert again.edited == 3 and again.rows == 6


def test_a_save_without_new_edits_uses_the_same_file(small):
    small.change(set_cell(only(small), None, 0, "c2", "1")[0])
    small.save()
    small.rename(only(small).record.id, "Other")
    small.save()
    folder = small.project.folder / "data" / "edits"
    assert len(list(folder.iterdir())) == 1
    small.undo(), small.undo()
    small.save()
    assert small.project.state.tables[0].edits == ""


def test_edit_files_that_no_version_uses_are_removed(small, monkeypatch):
    monkeypatch.setattr("inkscope.project.KEPT_NEWEST", 2)
    for value in range(6):
        small.change(set_cell(only(small), None, 0, "c2", str(value))[0])
        small.save()
    folder = small.project.folder / "data" / "edits"
    assert len(list(folder.iterdir())) <= 3
    for _ in range(4):
        small.undo()
    small.save()  # The file of this step is gone, so it is written again.
    assert values(only(reopen(small)), "c2")[0] == 1


def test_a_damaged_edit_file_is_noticed(small):
    small.change(set_cell(only(small), None, 0, "c2", "1")[0])
    small.save()
    file = next((small.project.folder / "data" / "edits").iterdir())
    frame = pl.read_parquet(file)
    folder = small.project.folder
    small.project.close()
    for wrong in (frame.with_columns(row_id=pl.lit(99, dtype=pl.Int64)), frame.with_columns(column=pl.lit("c9")), pl.concat([frame, frame]), frame.with_columns(number=pl.lit(math.inf)), frame.drop("text")):
        wrong.write_parquet(file)
        with pytest.raises(Problem):
            Project.open(folder)
    frame.write_parquet(file)
    small.project = Project.open(folder)


def test_formulas_follow_every_change(small):
    sheet = add_column(only(small), "", "number", "B / A")
    assert sheet.record.columns[-1].name == "Column E" and values(sheet, "c5") == [30, 16, pytest.approx(34 / 3), None, 2]
    sheet = add_column(sheet, "twice", "number", "E * 2")
    sheet, _ = set_cell(sheet, None, 0, "c2", "50")
    assert values(sheet, "c6")[0] == 100
    with pytest.raises(Problem, match="is calculated"):
        set_cell(sheet, None, 0, "c5", "1")
    with pytest.raises(Problem, match="to the left"):
        change_column(sheet, "c5", {"formula": "F + 1"})
    with pytest.raises(Problem, match="to the left"):
        change_column(sheet, "c5", {"formula": "E + 1"})
    with pytest.raises(Problem, match="Column F is calculated from this"):
        remove_column(sheet, "c5")
    with pytest.raises(Problem, match="came with the imported file"):
        remove_column(sheet, "c1")
    assert list(remove_column(sheet, "c6").columns) == ["c1", "c2", "c3", "c4", "c5"]


def test_typed_columns_hold_values(small):
    sheet = add_column(only(small), "note", "text", "")
    sheet, _ = set_cell(sheet, None, 2, "c5", "good")
    assert values(sheet, "c5") == [None, None, "good", None, None] and sheet.edited == 0
    assert remove_column(sheet, "c5").edits.columns == {}


def test_pasting(small):
    sheet, note = paste(only(small), None, 4, "c1", "7,5\t1\n8,5\tx\n")
    assert values(sheet, "c1") == [1, 2, 3, 4, 7.5, 8.5] and values(sheet, "c2") == [30, 32, 34, None, 1, None]
    assert note == "One cell was not changed: “x” is not a number."
    with pytest.raises(Problem, match="1 more columns"):
        paste(sheet, None, 0, "c4", "2026-01-01\t1")
    with pytest.raises(Problem, match="Nothing was pasted"):
        paste(sheet, None, 0, "c1", "a\nb")
    with pytest.raises(Problem, match="At most 1,000,000 cells"):
        paste(sheet, None, 0, "c1", "1\n" * 1_000_001)


def test_filling(small):
    sheet = only(small)
    assert values(fill(sheet, None, 2, 5, ["c1"], 0, 2)[0], "c1") == [1, 2, 3, 4, 5, 6, 7]
    assert values(fill(sheet, None, 1, 2, ["c2", "c3"], 0, 1)[0], "c2") == [30, 30, 30, None, 10]
    assert values(fill(sheet, None, 2, 3, ["c3"], 0, 2)[0], "c3") == ["b", "a", "b", "a", "b"]
    assert values(fill(sheet, None, 0, 2, ["c1"], 2, 2)[0], "c1") == [1, 2, 3, 4, 5]
    tenths, _ = paste(sheet, None, 0, "c1", "0.1\n0.2")
    assert values(fill(tenths, None, 2, 3, ["c1"], 0, 2)[0], "c1") == [0.1, 0.2, 0.3, 0.4, 0.5]
    days, _ = paste(sheet, None, 0, "c4", "2026-01-30\n2026-01-31")
    assert values(fill(days, None, 2, 1, ["c4"], 0, 2)[0], "c4")[2].isoformat() == "2026-02-01T00:00:00"


def test_sorting_and_filtering(small):
    sheet = only(small)

    def order(sort, chosen=None):
        return make_view(sheet, sort, chosen, go_on).rows.tolist()

    assert order(Sort("c2", False)) == [4, 0, 1, 2, 3] and order(Sort("c2", True)) == [2, 1, 0, 4, 3]
    assert order(Sort("c3", False)) == [1, 0, 2, 3, 4]
    assert order(None, Filter("c2", "at_least", "30")) == [0, 1, 2] and order(Sort("c1", True), Filter("c3", "is", "b")) == [2, 0]
    assert order(None, Filter("c4", "at_most", "2026-01-02")) == [1, 3]
    for wrong in (Filter("c2", "at_least", "x"), Filter("c2", "at_least", ""), Filter("c2", "contains", "3"), Filter("c1", "at_least", "100"), Filter("c9", "is", "1")):
        with pytest.raises(Problem):
            order(None, wrong)


def test_edits_in_a_sorted_view_go_to_the_right_row(small):
    table = only(small).record.id
    small.set_view(table, Sort("c2", False), None, go_on)
    changed, _ = set_cell(only(small), small.view(table), 0, "c2", "1000")
    small.change(changed)
    assert values(only(small), "c2") == [30, 32, 34, None, 1000]
    assert read_block(only(small), shown_rows(only(small), small.view(table), 0, 2), ["c2"])["cells"]["c2"] == [1000, 30]
    with pytest.raises(Problem, match="Remove the sorting"):
        paste(only(small), small.view(table), 4, "c1", "1\n2")
    assert small.describe()["tables"][0]["view"] == {"rows": 5, "sort": {"column": "c2", "descending": False}, "filter": None}
    small.set_view(table, None, None, go_on)
    assert small.view(table) is None


def test_a_view_ends_when_its_column_is_gone(small):
    small.change(add_column(only(small), "x", "number", "A"))
    table = only(small).record.id
    small.set_view(table, Sort("c5", True), None, go_on)
    small.undo()
    assert small.view(table) is None


def test_statistics(small):
    sheet = only(small)
    found = describe(sheet, ["c2"], range(0, 3), go_on)
    assert (found.count, found.mean, found.sd, found.min, found.max) == (3, 32, 2, 30, 34)
    whole = describe(sheet, ["c1", "c2"], None, go_on)
    assert (whole.count, whole.mean, whole.mixed_units) == (9, None, True)
    same = change_column(sheet, "c1", {"unit": "N"})
    numbers = [1, 2, 3, 4, 5, 30, 32, 34, 10]
    found = describe(same, ["c1", "c2", "c3"], None, go_on)
    assert found.mean == pytest.approx(mean(numbers)) and found.sd == pytest.approx(stdev(numbers))
    assert describe(sheet, ["c3"], None, go_on).count == 4 and describe(sheet, ["c2"], range(3, 4), go_on).count == 0
    assert describe(sheet, ["c1"], np.array([4, 0]), go_on).mean == 3
    with pytest.raises(Cancelled):
        describe(sheet, ["c2"], None, lambda: True)


def test_statistics_keep_the_digits_of_large_numbers(small):
    sheet, _ = paste(only(small), None, 0, "c1", "1000000004\n1000000007\n1000000013\n1000000016\n1000000010")
    assert describe(sheet, ["c1"], None, go_on).sd == pytest.approx(math.sqrt(22.5), rel=1e-12)


def test_describe_by_across_parts(tmp_path, monkeypatch):
    add = TableWriter.add
    monkeypatch.setattr(TableWriter, "add", lambda self, frame: [add(self, part) for part in frame.iter_slices(2)])
    path = tmp_path / "groups.csv"
    path.write_text(
        "grp,x,val\n"
        "b,1,1000000004\n"
        "a,1,10\n"
        "b,1,1000000007\n"
        "a,1,20\n"
        "b,1,1000000013\n"
        ",1,99\n"
        "b,1,1000000016\n"
        "c,1,5\n"
        "b,1,1000000010\n"
        "a,1,\n"
    )
    project = Project.create(tmp_path, "Groups")
    try:
        import_files(project, [{"path": str(path)}], lambda _: None, go_on)
        sheet = Workspace(project)._now.sheets[0]
        assert len(sheet.record.part_rows) == 5
        result = describe_by(sheet, "c3", ["c1"], go_on)
        assert result.columns == ["c1", "count", "mean", "sd"]
        assert result["c1"].to_list() == ["a", "b", "c"]
        assert result["count"].to_list() == [2, 5, 1]
        assert result["mean"][0] == pytest.approx(15.0)
        assert result["sd"][0] == pytest.approx(stdev([10.0, 20.0]))
        assert result["mean"][1] == pytest.approx(1000000010.0)
        assert result["sd"][1] == pytest.approx(math.sqrt(22.5), rel=1e-12)
        assert result["mean"][2] == pytest.approx(5.0)
        assert result["sd"][2] is None

        # Multi-column grouping and empty result when all values are null
        two = describe_by(sheet, "c3", ["c1", "c2"], go_on)
        assert two.columns == ["c1", "c2", "count", "mean", "sd"] and two.height == 3
        cleared, _ = clear_cells(sheet, None, 0, sheet.rows, ["c3"])
        empty = describe_by(cleared, "c3", ["c1"], go_on)
        assert empty.height == 0 and empty.columns == ["c1", "count", "mean", "sd"]
        with pytest.raises(Cancelled):
            describe_by(sheet, "c3", ["c1"], lambda: True)
    finally:
        project.close()


def test_quick_look(small):
    look = quick_look(only(small), "c2", go_on)
    assert (look.x_name, look.x_unit, look.ordered) == ("x", "s", True)
    assert look.curves == [{"column": "c2", "x": [1, 2, 3, 5], "y": [30, 32, 34, 10]}] and look.x_range == (1, 5) and look.y_range == (10, 34)
    assert quick_look(only(small), "c1", go_on) is None and quick_look(only(small), "c3", go_on) is None
    zigzag, _ = paste(only(small), None, 0, "c1", "5\n1\n4\n2\n3")
    assert quick_look(zigzag, "c2", go_on).ordered is False


def test_copied_cells_can_be_pasted_again(small):
    sheet = add_column(only(small), "note", "text", "")
    sheet, _ = set_cell(sheet, None, 0, "c5", 'say "hi"\tthere')
    copied = copy_text(sheet, range(0, 5), ["c1", "c2", "c3", "c4", "c5"])
    assert copied["text"].splitlines()[0] == '1\t30\tb\t2026-01-03\t"say ""hi""\tthere"' and (copied["rows"], copied["columns"]) == (5, 5)
    again, note = paste(sheet, None, 5, "c1", copied["text"])
    assert note == "" and all(values(again, name)[5:] == values(again, name)[:5] for name in again.columns)


def test_undo_takes_back_an_import(small, tmp_path):
    path = tmp_path / "more.csv"
    path.write_text("a,b\n1,2\n")
    small.change(set_cell(only(small), None, 0, "c2", "1")[0])
    small.save()
    import_files(small.project, [{"path": str(path)}], lambda _: None, go_on)
    small.take_from_project()
    assert len(small.describe()["tables"]) == 2 and values(only(small), "c2")[0] == 1
    assert not any(small.undo().values()) and len(small.describe()["tables"]) == 1
    small.undo()
    assert values(only(small), "c2")[0] == 30


def test_only_the_last_steps_are_kept(small, monkeypatch):
    monkeypatch.setattr(module, "MOST_STEPS", 2)
    for name in "abc":
        small.rename(only(small).record.id, name)
    small.undo(), small.undo()
    with pytest.raises(Problem, match="nothing to undo"):
        small.undo()
    assert only(small).record.name == "a"


def test_names_of_sheets_and_columns(small):
    table = only(small).record.id
    with pytest.raises(Problem):
        small.rename(table, "  ")
    sheet = change_column(only(small), "c1", {"name": " a \n b ", "unit": "ms", "comment": "two\nlines", "role": "Label", "decimals": 3})
    about = sheet.columns["c1"]
    assert (about.name, about.unit, about.comment, about.role, about.decimals) == ("a b", "ms", "two\nlines", "Label", 3)
    assert change_column(sheet, "c1", {"name": ""}).columns["c1"].name == "Column A"
    for wrong in ({"role": "Z"}, {"decimals": 99}, {"kind": "text"}, {"formula": "A"}, {"name": "x" * 201}):
        with pytest.raises(Problem):
            change_column(sheet, "c1", wrong)
