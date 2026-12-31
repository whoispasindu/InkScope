import csv
import io
import random

import pytest

from inkscope import text_file as reader
from inkscope.problems import Cancelled, Problem
from inkscope.source_rows import FILE_ROW, TOO_MANY_CELLS
from inkscope.text_file import TextFormat, detect_format, read_pieces, read_sample


def read_all(path, form, width, first_row=1):
    rows, problems = [], []
    for piece in read_pieces(path, form, first_row, width, lambda: False):
        rows += piece.cells.rows()
        problems += piece.problems.rows()
    return rows, problems


@pytest.mark.parametrize(("content", "expected"), [
    ("a,b\n1.5,2\n", TextFormat("UTF-8", "comma", "point")),
    ("a;b\n1,5;2,5\n", TextFormat("UTF-8", "semicolon", "comma")),
    ("a;b\n1.5;2.5\n", TextFormat("UTF-8", "semicolon", "point")),
    ("a\tb\n1,5\t2,5\n", TextFormat("UTF-8", "tab", "comma")),
    ("  1.0   2.0\n 10.0  20.0\n", TextFormat("UTF-8", "space", "point")),
    ("a;b\n1,5;2\n".encode("utf-16"), TextFormat("UTF-16", "semicolon", "comma")),
    ("temp °C,b\n1,2\n".encode("cp1252"), TextFormat("Windows-1252", "comma", "point")),
    ("1.5\n2.5\n", TextFormat("UTF-8", "comma", "point")),
    ('size,n\n5",2\n6",3\n', TextFormat("UTF-8", "comma", "point")),
])
def test_format_is_detected(text_file, content, expected):
    assert detect_format(text_file(content)) == expected


@pytest.mark.parametrize("content", [b"%PDF-1.7", b"PK\x03\x04rest", b"\xd0\xcf\x11\xe0rest", b"\x89PNG", b"a\0b\n", b"", b"\n\n"])
def test_other_files_are_refused(text_file, content):
    with pytest.raises(Problem):
        detect_format(text_file(content))


def test_rows_keep_their_row_number_in_the_file(text_file):
    rows, _ = read_all(text_file("1,2\n\n3,4\r\n5\n6,7"), TextFormat(), 2)
    assert rows == [(1, "1", "2"), (2, None, None), (3, "3", "4"), (4, "5", None), (5, "6", "7")]


def test_extra_cells_are_listed_and_never_lost(text_file):
    rows, problems = read_all(text_file("1,2\n3,4,5,,6\n7,8,\n"), TextFormat(), 2)
    assert [row[1:] for row in rows] == [("1", "2"), ("3", "4"), ("7", "8")]
    assert problems == [(2, "", "5 ; 6", TOO_MANY_CELLS)]


def test_quoted_cells_may_hold_separators_and_line_breaks(text_file):
    path = text_file('"Stress\n(MPa)",b\n"1,5","say ""hi"""\n2,3\n')
    assert read_sample(path, TextFormat())[0] == ["Stress\n(MPa)", "b"]
    assert read_all(path, TextFormat(), 2, first_row=2)[0] == [(2, "1,5", 'say "hi"'), (3, "2", "3")]


def test_a_quotation_mark_that_never_closes_is_explained(text_file):
    path = text_file('a,b\n1,"open\n3,4\n5,6\n')
    with pytest.raises(Problem, match="never closed"):
        read_sample(path, TextFormat())
    assert detect_format(path).quoted is False
    assert read_all(path, TextFormat(quoted=False), 2)[0][1] == (2, "1", '"open')


def test_old_mac_line_ends(text_file):
    path = text_file("a,b\r1,2\r3,4\r")
    assert read_all(path, detect_format(path), 2, first_row=2)[0] == [(2, "1", "2"), (3, "3", "4")]


def test_wrong_encoding_is_explained(text_file):
    path = text_file(b"a,b\n" + b"1,2\n" * 10 + b"\xe9,3\n")
    with pytest.raises(Problem, match="encoding"):
        read_all(path, TextFormat("UTF-8"), 2)
    assert read_all(path, TextFormat("Windows-1252"), 2)[0][-1] == (12, "é", "3")


def test_too_many_columns_are_refused(text_file):
    with pytest.raises(Problem, match="columns"):
        read_sample(text_file("," * 20_000 + "\n1,2\n"), TextFormat())


def test_cancel_stops_the_reading(text_file):
    with pytest.raises(Cancelled):
        list(read_pieces(text_file("1,2\n"), TextFormat(), 1, 2, lambda: True))


@pytest.mark.parametrize("separator", ["comma", "tab", "semicolon"])
@pytest.mark.parametrize("quoted", [True, False])
def test_small_blocks_give_the_same_rows_as_python(text_file, monkeypatch, separator, quoted):
    """Random small files, cut at every possible place, against Python's own CSV reader."""
    mark = reader.SEPARATORS[separator]
    letters = ["1", "2.5", " ", mark, mark, "\n", "\r\n", "é", "x"] + ['"a' + mark + '\nb"', '""', '5"'] * quoted
    random.seed(1)
    compared = 0
    for block in (3, 7, 20):
        monkeypatch.setattr(reader, "BLOCK_BYTES", block)
        for _ in range(80):
            content = "".join(random.choices(letters, k=random.randint(1, 25)))
            rows = list(csv.reader(io.StringIO(content, newline=""), delimiter=mark, quoting=csv.QUOTE_MINIMAL if quoted else csv.QUOTE_NONE))
            path, form = text_file(content), TextFormat(separator=separator, quoted=quoted)
            try:
                got, problems = read_all(path, form, 3)
            except Problem:
                continue
            compared += 1
            want = [tuple(cell or None for cell in (row + [None] * 3)[:3]) for row in rows]
            assert [tuple(cell or None for cell in row[1:]) for row in got] == want, repr(content)
            assert [row[0] for row in got] == list(range(1, len(rows) + 1))
            assert len(problems) == sum(any(cell.strip() for cell in row[3:]) for row in rows)
    assert compared > 150


def test_many_empty_columns_do_not_fill_the_memory(text_file, monkeypatch):
    monkeypatch.setattr(reader, "MAX_CELLS", 1000)
    pieces = list(read_pieces(text_file("1\n" * 5000), TextFormat(), 1, 99, lambda: False))
    assert max(piece.cells.height for piece in pieces) <= 10
    assert [n for piece in pieces for n in piece.cells[FILE_ROW]] == list(range(1, 5001))
