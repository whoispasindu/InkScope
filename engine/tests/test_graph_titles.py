from pathlib import Path

import pytest

from inkscope.error_bars import named_error
from inkscope.graph_drawing import draw
from inkscope.graph_records import GraphSettings
from inkscope.graph_titles import short_names, x_title, y_title
from inkscope.records import ColumnRecord

RUBBER = Path(__file__).parents[2] / "fixtures" / "real" / "materials" / "rubber.xlsx"


@pytest.mark.parametrize(
    ("names", "short"),
    [
        (["gel a kPa", "gel b kPa"], ["gel a kPa", "gel b kPa"]),
        (["Stress of the soft rubber sample 1", "Stress of the soft rubber sample 2"], ["1", "2"]),
        (["Sample 1 stress of soft rubber", "Sample 2 stress of soft rubber"], ["1", "2"]),
        (["Stress of the soft rubber", "Stress of the soft rubber again"], ["rubber", "rubber again"]),
        (["The only column with a very long name"], ["The only column with a very long name"]),
        (["The same very long column name"] * 2, ["The same very long column name"] * 2),
        ([], []),
    ],
)
def test_long_names_lose_the_words_they_share(names, short):
    assert short_names(names) == short


def test_titles_of_axes_with_several_columns():
    columns = lambda *names: [ColumnRecord(str(i), "number", name, unit="%") for i, name in enumerate(names)]  # noqa: E731
    assert x_title(columns("Strain 1", "Strain 2")) == "Strain (%)"
    assert x_title(columns("Time", "Strain")) == "Time (%)"
    assert y_title(columns("gel a", "gel b")) == "Value (%)"
    assert y_title(columns("Stress of the soft rubber no.1", "Stress of the soft rubber no.2"), ", moved up") == "Stress of the soft rubber, moved up (%)"
    assert y_title(columns("Stress of the soft rubber")) == "Stress of the soft rubber (%)"


def test_an_error_type_is_never_guessed():
    assert [named_error(name) for name in ("force SD", "force_sem", "force CI95", "force CI", "error")] == ["sd", "se", "ci95", "none", "none"]


def test_the_real_rubber_file_gets_names_that_fit(sheet_of):
    sheet = sheet_of(RUBBER, None)
    ys = tuple(column.id for column in sheet.record.columns if column.role == "Y")
    drawing = draw(sheet, GraphSettings("line", sheet.record.id, ys=ys), lambda: False)
    assert drawing["curves"][0]["name"] == "no.14 at standard strain rate (8mm/s)"
    assert drawing["x_axis"]["title"] == "Strain percentage (%)"
    assert drawing["y_axis"]["title"] == "Engineering stress of the Natural Rubber 60±5 shore A (NR60) sample (MPa)"
