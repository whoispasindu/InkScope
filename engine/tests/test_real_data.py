import csv
import math
import xml.etree.ElementTree as ET
import zipfile

import numpy as np
import pytest

from conftest import FIXTURES
from inkscope.importing import import_files
from inkscope.project import Project, stored_table
from inkscope.table_store import ROW_ID, scan_table

CHEMISTRY_FILES = sorted(
    path for path in (FIXTURES / "real/chemistry").iterdir()
    if path.is_file() and path.suffix.lower() in (".csv", ".txt") and path.name.lower() != "readme.txt"
)
PHYSICS_FILES = sorted(
    path for path in (FIXTURES / "real/physics").iterdir()
    if path.is_file() and path.suffix.lower() == ".txt"
)


def _import_and_read(tmp_path, path, tables=None):
    project = Project.create(tmp_path, "test_project")
    try:
        request = {"path": str(path)}
        if tables is not None:
            request["tables"] = tables
        import_files(project, [request], progress=lambda _: None, cancelled=lambda: False)
        source = project.state.sources[0]
        assert (project.originals / source.id / source.name).read_bytes() == path.read_bytes()
        frames = [
            scan_table(project.table_folder(table), stored_table(table)).collect()
            for table in project.state.tables
        ]
        return list(project.state.tables), frames
    finally:
        project.close()


def _parse_float(cell, decimal_comma):
    text = cell.strip()
    if not text:
        return None
    if decimal_comma:
        if "." in text:
            return None
        text = text.replace(",", ".")
    try:
        value = float(text)
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def _detect_chemistry_separator(tail):
    for sep in (";", "\t", ","):
        split_rows = [[part.strip() for part in line.split(sep)] for line in tail]
        drop_trailing = all(len(row) >= 2 and row[-1] == "" for row in split_rows)
        if drop_trailing:
            split_rows = [row[:-1] for row in split_rows]
        widths = {len(row) for row in split_rows}
        if len(widths) == 1 and (width := widths.pop()) >= 2:
            decimal_comma = sep != "," and any("," in cell and "." not in cell for row in split_rows for cell in row)
            if all(_parse_float(cell, decimal_comma) is not None for row in split_rows for cell in row):
                return sep, decimal_comma, width, drop_trailing
    split_rows = [line.split() for line in tail]
    widths = {len(row) for row in split_rows}
    assert len(widths) == 1 and (width := widths.pop()) >= 2
    decimal_comma = any("," in cell and "." not in cell for row in split_rows for cell in row)
    assert all(_parse_float(cell, decimal_comma) is not None for row in split_rows for cell in row)
    return " ", decimal_comma, width, False


def _read_chemistry_lines(path):
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except UnicodeDecodeError:
        lines = path.read_text(encoding="cp1252").splitlines()
    tail = [line for line in lines if line.strip()][-20:]
    sep, decimal_comma, width, drop_trailing = _detect_chemistry_separator(tail)
    first_data_row = None
    expected = []
    for row_num, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        parts = line.split() if sep == " " else [part.strip() for part in line.split(sep)]
        if drop_trailing and parts and parts[-1] == "":
            parts.pop()
        if first_data_row is None:
            if len(parts) != width:
                continue
            parsed = [_parse_float(part, decimal_comma) for part in parts]
            if any(value is None for value in parsed):
                continue
            first_data_row = row_num
            expected.append(tuple(parsed))
        else:
            assert len(parts) == width
            parsed = [_parse_float(part, decimal_comma) for part in parts]
            assert all(value is not None for value in parsed)
            expected.append(tuple(parsed))
    assert first_data_row is not None
    return first_data_row, expected


def _expected_chemistry_spec(path):
    name = path.stem.lower()
    if "ingas" in name:
        return "FTIR_INGAS", 2282
    if "dtgs" in name:
        return "FTIR_DTGS", 1869
    if "absorption" in name:
        return "Absorption", 1249
    if "xrd" in name and "processed" in name:
        return "XRD processed", 1601
    if "xrd" in name and "raw" in name:
        return "XRD raw", 1601
    if "raman" in name:
        return ("Raman a", 1800) if ("_a" in name or name.endswith("a")) else ("Raman b", 1114)
    raise AssertionError(f"Unexpected chemistry file: {path.name}")


@pytest.mark.parametrize(("filename", "column_name", "expected_mean"), [
    ("strength.csv", "strength_MPa", 13),
    ("tensile.csv", "gel_a_kPa", 97),
])
def test_example_csv_means(tmp_path, filename, column_name, expected_mean):
    path = FIXTURES / filename
    tables, frames = _import_and_read(tmp_path, path)
    table, frame = tables[0], frames[0]
    assert table.rejected == 0

    with open(path, encoding="utf-8", newline="") as file:
        expected = [float(row[column_name]) for row in csv.DictReader(file)]

    col_id = next(col.id for col in table.columns if col.name == column_name)
    actual = frame[col_id].to_list()
    assert actual == expected
    assert sum(actual) / len(actual) == expected_mean


def test_penguins_dataset(tmp_path):
    path = FIXTURES / "real/biology/penguins.csv"
    tables, frames = _import_and_read(tmp_path, path)
    table, frame = tables[0], frames[0]
    assert table.rejected == 0
    assert frame.height == 344

    with open(path, encoding="utf-8", newline="") as file:
        rows = list(csv.DictReader(file))
    expected_masses = [None if row["body_mass_g"] == "NA" else float(row["body_mass_g"]) for row in rows]

    col_id = next(col.id for col in table.columns if col.name == "body_mass_g")
    actual_masses = frame[col_id].to_list()
    assert actual_masses == expected_masses
    present = [mass for mass in actual_masses if mass is not None]
    assert actual_masses.count(None) == 2
    assert len(present) == 342
    assert sum(present) / len(present) == pytest.approx(4201.754386, abs=1e-6)


def test_all_seven_chemistry_files_are_present():
    assert {_expected_chemistry_spec(path)[0] for path in CHEMISTRY_FILES} == {
        "FTIR_INGAS", "FTIR_DTGS", "Absorption", "XRD processed", "XRD raw", "Raman a", "Raman b",
    }
    assert len(CHEMISTRY_FILES) == 7


@pytest.mark.parametrize("path", CHEMISTRY_FILES, ids=lambda path: path.name)
def test_chemistry_files(tmp_path, path):
    kind, expected_rows = _expected_chemistry_spec(path)
    first_data_row, expected = _read_chemistry_lines(path)
    tables, frames = _import_and_read(tmp_path, path)
    table, frame = tables[0], frames[0]

    assert table.rejected == 0
    assert frame.height == expected_rows
    assert len(expected) == expected_rows
    if kind == "XRD raw":
        assert first_data_row == 146
        assert table.imported_with["first_row"] == 146
        assert len(table.columns) == 2
    assert frame.drop(ROW_ID).rows() == expected


COMBINED = {
    "H": (["observed-H", "residual-H", "wavelet-reconstruction-H", "template-reconstruction-H", "waveform-H"], [0, 1, 3, 4, 5, 6, 8, 9, 10, 11]),
    "L": (
        ["observed-L", "residual-L", "observed-shifted-inverted-H", "wavelet-reconstruction-L", "template-reconstruction-L", "waveform-L"],
        [0, 1, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13],
    ),
}


@pytest.mark.parametrize("site", COMBINED)
def test_the_combined_wave_files_hold_the_published_numbers(tmp_path, site):
    """`gw150914-*.csv` has the published columns side by side. A time column that would come twice is left out."""
    folder = FIXTURES / "real/physics"
    names, kept = COMBINED[site]
    published = [column for name in names for column in np.loadtxt(folder / f"fig1-{name}.txt").T]
    tables, frames = _import_and_read(tmp_path, folder / f"gw150914-{site.lower()}1.csv")
    assert tables[0].rejected == 0
    columns = frames[0].drop(ROW_ID).get_columns()
    assert len(columns) == len(kept)
    for column, place in zip(columns, kept, strict=True):
        np.testing.assert_allclose(column.drop_nulls().to_numpy(), published[place], rtol=1e-8)


def test_physics_files_are_present():
    assert len(PHYSICS_FILES) > 0


@pytest.mark.parametrize("path", PHYSICS_FILES, ids=lambda path: path.name)
def test_physics_files(tmp_path, path):
    tables, frames = _import_and_read(tmp_path, path)
    table, frame = tables[0], frames[0]
    assert table.rejected == 0

    expected = np.loadtxt(path)
    if expected.ndim == 1:
        expected = expected[:, None]
    actual = frame.drop(ROW_ID).to_numpy()
    assert actual.shape == expected.shape
    assert np.array_equal(actual, expected)


def test_materials_rubber_xlsx(tmp_path):
    path = FIXTURES / "real/materials/rubber.xlsx"
    with zipfile.ZipFile(path) as book:
        workbook = ET.fromstring(book.read("xl/workbook.xml"))
    sheets = [el.attrib["name"] for el in workbook.iter() if el.tag.endswith("}sheet") or el.tag == "sheet"]
    assert len(sheets) == 5

    tables, frames = _import_and_read(tmp_path, path, tables=[{"sheet": sheet} for sheet in sheets])
    assert len(tables) == 5
    assert [frame.height for frame in frames] == [104, 101, 146, 144, 147]
    assert [len(table.columns) for table in tables] == [19, 19, 19, 19, 19]
    assert all(frame.width == 20 for frame in frames)
    assert all(table.rejected == 0 for table in tables)
