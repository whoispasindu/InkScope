"""Shared helpers for the tests."""
import zipfile
from pathlib import Path

import pytest

from inkscope.importing import import_files
from inkscope.project import Project
from inkscope.table_store import TableWriter
from inkscope.workspace import Workspace

FIXTURES = Path(__file__).parents[2] / "fixtures"
MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
LINK = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"


@pytest.fixture
def text_file(tmp_path):
    """Writes a text file and returns its path."""
    def make(content: str | bytes, name: str = "data.csv") -> Path:
        path = tmp_path / name
        path.write_bytes(content if isinstance(content, bytes) else content.encode())
        return path
    return make


@pytest.fixture
def excel_book(tmp_path):
    """Writes a small .xlsx file from the XML of its rows, and returns its path."""
    def make(rows: str, styles: str = "", texts: str = "", workbook: str = "", extra: dict[str, str] | None = None, before: str = "") -> Path:
        parts = {
            "[Content_Types].xml": "<Types/>",
            "xl/workbook.xml": f'<workbook {MAIN}>{workbook}<sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
            "xl/_rels/workbook.xml.rels": f'<Relationships><Relationship Id="rId1" Type="{LINK}" Target="worksheets/sheet1.xml"/></Relationships>',
            "xl/worksheets/sheet1.xml": f"{before}<worksheet {MAIN}><sheetData>{rows}</sheetData></worksheet>",
            "xl/styles.xml": f"<styleSheet {MAIN}>{styles}</styleSheet>",
            "xl/sharedStrings.xml": f"<sst {MAIN}>{texts}</sst>",
        } | (extra or {})
        path = tmp_path / "book.xlsx"
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as book:
            for name, content in parts.items():
                book.writestr(name, content)
        return path
    return make


def go_on() -> bool:
    """For calculations that a test never cancels"""
    return False


@pytest.fixture
def sheet_of(tmp_path, monkeypatch, text_file):
    """Imports a text or a file into a new project, and returns the worksheet. Small parts let every calculation cross their edges."""
    projects = []
    add = TableWriter.add

    def make(source: str | Path, part_size: int | None = 2):
        small = lambda self, frame: [add(self, part) for part in frame.iter_slices(part_size)]  # noqa: E731
        monkeypatch.setattr(TableWriter, "add", small if part_size else add)
        path = source if isinstance(source, Path) else text_file(source, f"data {len(projects)}.csv")
        project = Project.create(tmp_path, f"Project {len(projects)}")
        projects.append(project)
        import_files(project, [{"path": str(path)}], lambda _: None, go_on)
        return Workspace(project)._now.sheets[0]

    yield make
    for project in projects:
        project.close()


@pytest.fixture
def workspace_of(tmp_path, text_file):
    """Imports one or more CSV texts into a new project, and returns its workspace."""
    projects = []

    def make(*sources: str) -> Workspace:
        project = Project.create(tmp_path, f"Work {len(projects)}")
        projects.append(project)
        if sources:
            files = [{"path": str(text_file(text, f"table {len(projects)} {i}.csv"))} for i, text in enumerate(sources)]
            import_files(project, files, lambda _: None, go_on)
        return Workspace(project)

    yield make
    for project in projects:
        project.close()


def panels_of(*items):
    """Fills the remaining panel slots of a figure with empty panels."""
    from inkscope.figure_records import MOST_PANELS, Panel

    return (*items, *(Panel() for _ in range(MOST_PANELS - len(items))))


@pytest.fixture
def author(workspace_of, tmp_path):
    """Someone with a project and an empty folder for a paper"""
    from paper_help import DATA, Author
    folder = tmp_path / "paper"
    folder.mkdir()
    return Author(workspace_of(DATA), folder)
