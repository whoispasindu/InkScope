import csv
import datetime

import pytest

from inkscope.entered_values import Refused, comma_meaning, read_block, read_value


@pytest.mark.parametrize(("text", "kind", "value"), [
    (" 1.5 ", "number", 1.5), ("1,5", "number", 1.5), ("0,125", "number", 0.125), ("−3e-2", "number", -0.03), ("", "number", None), ("NA", "number", None),
    ("1.", "number", 1.0), ("NA", "text", "NA"), (" a b ", "text", "a b"), ("", "text", None),
    ("2026-12-31", "date", datetime.datetime(2026, 12, 31)), ("2026-12-31 08:30", "date", datetime.datetime(2026, 12, 31, 8, 30)),
])
def test_clear_values(text, kind, value):
    assert read_value(text, kind) == value


@pytest.mark.parametrize(("text", "kind", "says"), [
    ("1,234", "number", "could mean 1234 or 1.234"), ("abc", "number", "not a number"), ("1.2.3", "number", "not a number"), ("1.234,5", "number", "not a number"),
    ("inf", "number", "not a number"), ("0x10", "number", "not a number"), ("1_000", "number", "not a number"), ("1e999", "number", "too large"),
    ("31.12.2026", "date", "not a date"), ("2026-02-30", "date", "not a date"), ("x" * 40_000, "text", "too long"),
])
def test_unclear_values_are_refused(text, kind, says):
    found = read_value(text, kind)
    assert isinstance(found, Refused) and says in found.reason


@pytest.mark.parametrize(("cells", "meaning"), [
    (["1,234", "2,5"], "decimal"), (["1,234", "1,234.5"], "thousands"), (["1,234", "5,678"], "unclear"), (["1", "2.5"], "unclear"), (["2,5", "1,234.5"], "unclear"),
])
def test_a_whole_block_says_what_a_comma_means(cells, meaning):
    assert comma_meaning(cells) == meaning


def test_a_block_that_says_how_to_read_commas():
    assert read_value("1,234", "number", "decimal") == 1.234
    assert read_value("1,234,567.5", "number", "thousands") == 1234567.5
    assert isinstance(read_value("1,23", "number", "thousands"), Refused)


@pytest.mark.parametrize(("text", "cells"), [
    ("1\t2\r\n3\t4\r\n", [["1", "2"], ["3", "4"]]), ("a", [["a"]]), ("a\n\nb", [["a"], [""], ["b"]]), ("a\t\n", [["a", ""]]),
    ('"two\nlines"\t"say ""hi"""\n', [["two\nlines", 'say "hi"']]), ('5" pipe\t2', [['5" pipe', "2"]]),
])
def test_cells_from_excel(text, cells):
    assert read_block(text) == cells


def test_a_paste_does_not_change_how_files_are_read():
    from inkscope.text_file import MAX_OPEN_QUOTE  # Reading files sets this limit for the whole program.
    read_block('"a\nb"')
    assert csv.field_size_limit() == MAX_OPEN_QUOTE
    assert read_block('"' + "a" * 32_767 + '"') == [["a" * 32_767]]
