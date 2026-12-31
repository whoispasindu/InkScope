import zipfile

import pytest

from conftest import FIXTURES, LINK
from inkscope.excel_file import NO_SAVED_VALUE, CellRange, list_sheets, parse_range, read_pieces, read_sample
from inkscope.problems import Problem

ALL = CellRange()


def read_all(path, width, area=ALL, sheet="Data"):
    rows, problems = [], []
    for piece in read_pieces(path, sheet, area, 1, width, lambda: False):
        rows += piece.cells.rows()
        problems += piece.problems.rows()
    return rows, problems


def test_values_of_every_kind(excel_book):
    path = excel_book(
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>two</t></is></c><c r="C1" t="b"><v>1</v></c></row>'
        '<row r="3"><c r="A3"><v>0.10000000000000001</v></c><c r="C3" t="str"><f>A1</f><v>007</v></c></row>',
        texts="<si><r><t>Str</t></r><r><t>ess_x000A_(MPa)</t></r><rPh><t>help</t></rPh></si>",
    )
    assert read_all(path, 3)[0] == [(1, "Stress\n(MPa)", "two", "TRUE"), (3, "0.1", None, "007")]
    assert read_sample(path, "Data", ALL) == [["Stress\n(MPa)", "two", "TRUE"], [], ["0.1", "", "007"]]


def test_formulas_use_the_saved_value_and_are_never_run(excel_book):
    path = excel_book('<row r="1"><c r="A1"><f>1+1</f><v>5</v></c><c r="B1"><f>SUM(A1)</f></c><c r="C1" t="e"><f>1/0</f><v>#DIV/0!</v></c></row>')
    rows, problems = read_all(path, 3)
    assert rows == [(1, "5", None, None)]
    assert problems == [(1, "c2", "", NO_SAVED_VALUE), (1, "c3", "#DIV/0!", "Excel shows an error in this cell")]


@pytest.mark.parametrize(("value", "style", "expected"), [
    ("45292", 1, "2024-01-01"), ("45292.5", 2, "2024-01-01 12:00:00"), ("1", 1, "1900-01-01"), ("59", 1, "1900-02-28"),
    ("60", 1, "60"), ("61", 1, "1900-03-01"), ("0.75", 3, "18:00:00"), ("1.5", 4, "1.5"), ("45292", 0, "45292"), ("45292", 5, "45292"), ("45292.25", 6, "2024-01-01 06:00:00"),
])
def test_dates_come_from_the_cell_style(excel_book, value, style, expected):
    styles = (
        '<numFmts><numFmt numFmtId="164" formatCode="[h]:mm"/><numFmt numFmtId="165" formatCode="0.0&quot; days&quot;"/>'
        '<numFmt numFmtId="166" formatCode="[$-409]d\\-mmm\\-yy h:mm"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs>'
        '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="22"/><xf numFmtId="21"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="166"/></cellXfs>'
    )
    path = excel_book(f'<row r="1"><c r="A1" s="{style}"><v>{value}</v></c></row>', styles=styles)
    assert read_all(path, 1)[0] == [(1, expected)]


def test_old_mac_books_count_from_1904(excel_book):
    path = excel_book('<row r="1"><c r="A1" s="0"><v>0</v></c></row>', styles='<cellXfs><xf numFmtId="14"/></cellXfs>', workbook='<workbookPr date1904="1"/>')
    assert read_all(path, 1)[0] == [(1, "1904-01-01")]


def test_a_range_limits_rows_and_columns(excel_book):
    rows = "".join(f'<row r="{r}">' + "".join(f'<c r="{c}{r}"><v>{r}{i}</v></c>' for i, c in enumerate("ABCD")) + "</row>" for r in range(1, 6))
    path = excel_book(rows)
    assert read_all(path, 2, parse_range("b2:C3"))[0] == [(2, "21", "22"), (3, "31", "32")]
    assert read_sample(path, "Data", parse_range("$B$2:$C$3")) == [["21", "22"], ["31", "32"]]


@pytest.mark.parametrize("text", ["B2", "C3:B2", "A0:B2", "A1:XFE9", "A1:B9999999", "Data!A1:B2"])
def test_bad_ranges_are_refused(text):
    with pytest.raises(Problem):
        parse_range(text)


def test_cells_without_places_follow_each_other(excel_book):
    assert read_all(excel_book("<row><c><v>1</v></c><c><v>2</v></c></row><row><c><v>3</v></c></row>"), 2)[0] == [(1, "1", "2"), (2, "3", None)]


BOMB = '<!DOCTYPE x [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;">]>'


@pytest.mark.parametrize(("build", "message"), [
    (dict(rows="", before=BOMB), "document type"),
    (dict(rows="", before='<!DOCTYPE x SYSTEM "file:///c:/windows/win.ini">'), "document type"),
    (dict(rows=" " * 30_000_000), "far too large"),
    (dict(rows='<row r="1"><c r="A1"><v>1</v></c>'), "damaged"),
    (dict(rows='<row r="2"/><row r="1"/>'), "not in order"),
    (dict(rows='<row r="1"><c r="B1"/><c r="A1"/></row>'), "not in order"),
    (dict(rows='<row r="1"><c r="ZZZ1"><v>1</v></c></row>'), "not in order"),
    (dict(rows='<row r="1"><c r="A1" t="s"><v>9</v></c></row>'), "text is missing"),
    (dict(rows='<row r="1"><c r="A1" t="s"><v>-1</v></c></row>'), "text is missing"),
    (dict(rows=f'<row r="1"><c r="A1" t="str"><v>{"ab" * 40_000}</v></c></row>'), "too much text"),
    (dict(rows="", extra={"xl/workbook.bin": "x"}), ".xlsb"),
    (dict(rows="", extra={"xl/_rels/workbook.xml.rels": f'<Relationships><Relationship Id="rId1" Type="{LINK}" TargetMode="External" Target="file://server/x"/></Relationships>'}), "no sheets"),
    (dict(rows="", extra={"xl/_rels/workbook.xml.rels": f'<Relationships><Relationship Id="rId1" Type="{LINK}" Target="../../../secret.xml"/></Relationships>'}), "part is missing"),
])
def test_hostile_and_damaged_books_are_refused(excel_book, build, message):
    with pytest.raises(Problem, match=message):
        read_all(excel_book(**build), 2)


def test_other_files_are_refused(tmp_path):
    path = tmp_path / "x.xlsx"
    for content in (b"", b"a,b\n", b"\xd0\xcf\x11\xe0old", b"PK\x03\x04broken"):
        path.write_bytes(content)
        with pytest.raises(Problem):
            list_sheets(path)
    with zipfile.ZipFile(path, "w") as other:
        other.writestr("hello.txt", "hi")
    with pytest.raises(Problem, match="not an Excel file"):
        list_sheets(path)


def test_a_cut_file_is_refused_at_any_length(tmp_path):
    whole = (FIXTURES / "real/materials/rubber.xlsx").read_bytes()
    path = tmp_path / "x.xlsx"
    for part in range(1, 20):
        path.write_bytes(whole[: len(whole) * part // 20])
        with pytest.raises(Problem):
            list_sheets(path)


def test_changed_bytes_never_cause_other_errors(excel_book):
    """A damaged file may still open, but it can only give rows or a plain message."""
    path = excel_book("".join(f'<row r="{r}"><c r="A{r}" t="s"><v>0</v></c><c r="B{r}"><v>{r}</v></c></row>' for r in range(1, 40)), texts="<si><t>x</t></si>")
    whole = path.read_bytes()
    for place in range(0, len(whole), 7):
        path.write_bytes(whole[:place] + bytes([whole[place] ^ 0x5A]) + whole[place + 1 :])
        try:
            read_all(path, 2)
        except Problem:
            pass


def test_the_real_book():
    path = FIXTURES / "real/materials/rubber.xlsx"
    sheets = list_sheets(path)
    assert len(sheets) == 5
    assert [len(read_all(path, 19, sheet=sheet)[0]) for sheet in sheets] == [105, 102, 147, 145, 148]
