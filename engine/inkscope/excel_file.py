"""Reads values from .xlsx files, a piece at a time. Macros, links and formulas in the file are never run.

An .xlsx file is a ZIP of XML files. It may come from a stranger, so sizes, names and XML features are limited.
"""
import datetime
import posixpath
import re
import zipfile
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from xml.parsers import expat

from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .source_rows import MAX_CELLS, MAX_COLUMNS, SAMPLE_ROWS, Cancelled, Piece, make_piece

MAX_ROWS = 1_048_576
MAX_CELL_TEXT = 32_767  # Excel's own limit.
MAX_PART_BYTES = 8 * 1024**3
MAX_TEXTS_BYTES = 1024**3
MAX_SMALL_PART_BYTES = 64 * 1024**2
MAX_RATIO = 400  # Real sheets shrink 5 to 50 times. A ZIP bomb shrinks about 1,000 times.
READ_BYTES = 256 * 1024
ROWS_IN_PIECE = 50_000

NO_SAVED_VALUE = "The formula has no saved value. Open the file in Excel and save it again"
RANGE = re.compile(r"\$?([A-Z]{1,3})\$?([1-9]\d{0,6}):\$?([A-Z]{1,3})\$?([1-9]\d{0,6})")
CELL = re.compile(r"([A-Z]{1,3})([1-9]\d{0,6})")
HEX_LETTER = re.compile(r"_x([0-9A-Fa-f]{4})_")
NOT_FORMAT_LETTERS = re.compile(r'"[^"]*"|\\.|\[[^\]]*\]|[_*].')
DATE_FORMATS = {*range(14, 23), *range(27, 37), 45, 46, 47, *range(50, 59)}
TIME_ONLY_FORMATS = {18, 19, 20, 21, 45, 46, 47}


@dataclass(frozen=True)
class CellRange:
    first_column: int = 0
    first_row: int = 1
    last_column: int = MAX_COLUMNS - 1
    last_row: int = MAX_ROWS


def parse_range(text: str) -> CellRange:
    """“B3:F50” or, for the whole sheet, an empty text."""
    if not text.strip():
        return CellRange()
    found = RANGE.fullmatch(text.strip().upper())
    if not found:
        raise Problem("Write the range like B3:F50.")
    area = CellRange(column_index(found[1]), int(found[2]), column_index(found[3]), int(found[4]))
    if area.first_column > area.last_column or area.first_row > area.last_row or area.last_column >= MAX_COLUMNS or area.last_row > MAX_ROWS:
        raise Problem("The range must start at the top left cell and end inside the sheet.")
    return area


def column_index(letters: str) -> int:
    index = 0
    for letter in letters:
        index = index * 26 + ord(letter) - 64
    return index - 1


def list_sheets(path: Path) -> list[str]:
    with _open(path) as book:
        return list(_sheet_parts(book))


def read_sample(path: Path, sheet: str, area: CellRange) -> list[list[str]]:
    """The first rows of the range as text cells. A row that is not in the file is an empty row."""
    rows: list[list[str]] = []
    for row, cells, _, _ in _read_rows(path, sheet, area, lambda: False):
        while len(rows) < min(row - area.first_row, SAMPLE_ROWS):
            rows.append([])
        if len(rows) >= SAMPLE_ROWS:
            break
        rows.append([cell or "" for cell in cells])
    if not any(cell for row in rows for cell in row):
        raise Problem(f"The sheet “{sheet}” has no values in this range.")
    return rows


def read_pieces(path: Path, sheet: str, area: CellRange, first_row: int, width: int, cancelled: Cancelled) -> Iterator[Piece]:
    """All rows from `first_row`, counted from the top of the range. `file_row` is the row number that Excel shows."""
    limit = max(1, min(ROWS_IN_PIECE, MAX_CELLS // (width + 1)))
    rows, numbers, problems, done = [], [], [], 0.0
    for row, cells, wrong, done in _read_rows(path, sheet, area, cancelled):
        if row < area.first_row + first_row - 1:
            continue
        rows.append(cells)
        numbers.append(row)
        problems += wrong
        if len(rows) == limit:
            yield make_piece(rows, numbers, width, problems, done)
            rows, numbers, problems = [], [], []
    if rows:
        yield make_piece(rows, numbers, width, problems, done)


def _open(path: Path) -> zipfile.ZipFile:
    with open(path, "rb") as file:
        start = file.read(8)
    if start.startswith(b"\xd0\xcf\x11\xe0"):
        raise Problem("This is an old .xls file or it has a password. Open it in Excel and save it as .xlsx without a password.")
    try:
        book = zipfile.ZipFile(path)
    except (zipfile.BadZipFile, ValueError, OSError, NotImplementedError) as error:
        raise Problem("This Excel file is damaged and cannot be read.") from error
    if "xl/workbook.bin" in book.namelist():
        book.close()
        raise Problem("This is an .xlsb file. Open it in Excel and save it as .xlsx.")
    if "[Content_Types].xml" not in book.namelist():
        book.close()
        raise Problem("This is not an Excel file.")
    return book


def _local(name: str) -> str:
    return name.rpartition(" ")[2]


def _read_xml(book: zipfile.ZipFile, name: str, limit: int, start, end=None, text=None) -> Iterator[float]:
    """Sends one XML part to the handlers and yields how much is read. Refuses XML tricks and ZIP bombs."""
    try:
        info = book.getinfo(name)
    except KeyError as error:
        raise Problem("This Excel file is damaged: a part is missing.") from error
    if info.file_size > limit or info.file_size > 10 * 1024**2 and info.file_size > MAX_RATIO * max(1, info.compress_size):
        raise Problem("This Excel file is not safe to open: it becomes far too large when it is unpacked.")
    parser = expat.ParserCreate(namespace_separator=" ")
    parser.buffer_text = True

    def refuse(*_):
        raise Problem("This Excel file is not safe to open: it has a document type, which Excel never writes.")

    parser.StartDoctypeDeclHandler = refuse
    parser.EntityDeclHandler = refuse
    parser.StartElementHandler = start
    parser.EndElementHandler = end
    parser.CharacterDataHandler = text
    try:
        with book.open(info) as part:
            read_bytes = 0
            while data := part.read(READ_BYTES):
                read_bytes += len(data)
                parser.Parse(data)
                yield read_bytes / max(1, info.file_size)
            parser.Parse(b"", True)
    except (expat.ExpatError, zipfile.BadZipFile, zipfile.LargeZipFile, EOFError, OSError, RuntimeError, NotImplementedError) as error:
        raise Problem("This Excel file is damaged and cannot be read.") from error
    except Exception as error:
        if type(error).__module__ in ("zlib", "lzma", "_lzma"):
            raise Problem("This Excel file is damaged and cannot be read.") from error
        raise


def _attributes(book: zipfile.ZipFile, name: str, wanted: str) -> list[dict[str, str]]:
    found = []

    def start(tag, attributes):
        if _local(tag) == wanted:
            found.append({_local(key): value for key, value in attributes.items()})

    for _ in _read_xml(book, name, MAX_SMALL_PART_BYTES, start):
        pass
    return found


def _sheet_parts(book: zipfile.ZipFile) -> dict[str, str]:
    """The name of each worksheet and its place in the ZIP. Chart sheets have no cells and are left out."""
    targets = {
        link.get("Id"): posixpath.normpath(posixpath.join("xl", link.get("Target", ""))).lstrip("/")
        for link in _attributes(book, "xl/_rels/workbook.xml.rels", "Relationship")
        if link.get("Type", "").endswith("/worksheet") and link.get("TargetMode") != "External"
    }
    sheets = {sheet["name"]: targets[sheet["id"]] for sheet in _attributes(book, "xl/workbook.xml", "sheet") if sheet.get("id") in targets and "name" in sheet}
    if not sheets:
        raise Problem("This Excel file has no sheets with cells.")
    return sheets


def _shared_texts(book: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in book.namelist():
        return []
    texts: list[str] = []
    parts: list[str] = []
    state = {"in_text": False, "in_reading_help": False}

    def start(tag, _):
        tag = _local(tag)
        if tag == "si":
            parts.clear()
        elif tag == "rPh":
            state["in_reading_help"] = True
        elif tag == "t":
            state["in_text"] = not state["in_reading_help"]

    def end(tag):
        tag = _local(tag)
        if tag == "t":
            state["in_text"] = False
        elif tag == "rPh":
            state["in_reading_help"] = False
        elif tag == "si":
            texts.append(_clean_text("".join(parts)))

    def text(data):
        if state["in_text"]:
            parts.append(data)

    for _ in _read_xml(book, "xl/sharedStrings.xml", MAX_TEXTS_BYTES, start, end, text):
        pass
    return texts


def _clean_text(text: str) -> str:
    if len(text) > 2 * MAX_CELL_TEXT:
        raise Problem("This Excel file is damaged: a cell has too much text.")
    return HEX_LETTER.sub(lambda code: chr(int(code[1], 16)), text) if "_x" in text else text


def _date_styles(book: zipfile.ZipFile) -> dict[int, bool]:
    """Styles that show a number as a date. The value says if the style shows only the time."""
    if "xl/styles.xml" not in book.namelist():
        return {}
    custom: dict[int, str] = {}
    styles: dict[int, bool] = {}
    state = {"cells": False, "next": 0}

    def start(tag, attributes):
        tag = _local(tag)
        if tag == "numFmt":
            custom[_whole(attributes.get("numFmtId"))] = attributes.get("formatCode", "")
        elif tag == "cellXfs":
            state["cells"] = True
        elif tag == "xf" and state["cells"]:
            number = _whole(attributes.get("numFmtId"))
            letters = NOT_FORMAT_LETTERS.sub("", custom[number]).split(";")[0].lower() if number in custom else ""
            elapsed = number in custom and re.search(r"\[[hms]+\]", custom[number].lower())
            if number in custom:
                if re.search(r"[dyhs]|mmm", letters) and not elapsed and "general" not in letters:
                    styles[state["next"]] = not re.search(r"[dy]|mmm", letters)
            elif number in DATE_FORMATS and number != 46:
                styles[state["next"]] = number in TIME_ONLY_FORMATS
            state["next"] += 1

    def end(tag):
        if _local(tag) == "cellXfs":
            state["cells"] = False

    for _ in _read_xml(book, "xl/styles.xml", MAX_SMALL_PART_BYTES, start, end):
        pass
    return styles


def _whole(text: str | None) -> int:
    return int(text) if text and text.isascii() and text.isdigit() and len(text) < 10 else -1


def _date_text(value: str, time_only: bool, from_1904: bool) -> str:
    """Excel counts days. It also believes that 29 February 1900 existed, so early dates are one day off."""
    try:
        days = float(value)
        if days < 0 or days > 2_958_466:
            return value
        if time_only and days < 1:
            return _time_text(datetime.datetime(2000, 1, 1) + datetime.timedelta(seconds=round(days * 86_400, 3)), " ")[11:]
        if from_1904:
            start = datetime.datetime(1904, 1, 1)
        elif days < 60:
            start = datetime.datetime(1899, 12, 31)
        elif days < 61:
            return value
        else:
            start = datetime.datetime(1899, 12, 30)
        return _time_text(start + datetime.timedelta(days=int(days), milliseconds=round(days % 1 * 86_400_000)), " ").removesuffix(" 00:00:00")
    except (ValueError, OverflowError):
        return value


def _time_text(moment: datetime.datetime, between: str) -> str:
    return moment.isoformat(between, "milliseconds" if moment.microsecond else "seconds")


def _number_text(value: str) -> str:
    """Excel writes 0.1 as 0.10000000000000001. This gives the shortest text for exactly the same number."""
    value = value.strip()
    if len(value) <= 15 and "E" not in value:
        return value
    try:
        number = float(value)
    except ValueError:
        return value
    return str(int(number)) if number.is_integer() and abs(number) < 1e15 else repr(number)


def _read_rows(path: Path, sheet: str, area: CellRange, cancelled: Cancelled) -> Iterator[tuple[int, list[str | None], list[tuple], float]]:
    """Row number, cells from the first column of the range, cells that cannot be used, and progress."""
    with _open(path) as book:
        parts = _sheet_parts(book)
        if sheet not in parts:
            raise Problem(f"The sheet “{sheet}” is not in this file.")
        reader = _SheetReader(area, _shared_texts(book), _date_styles(book), _uses_1904(book))
        for done in _read_xml(book, parts[sheet], MAX_PART_BYTES, reader.start, reader.end, reader.text):
            if cancelled():
                raise StoppedByUser
            for row, cells, wrong in reader.take():
                yield row, cells, wrong, done
            if reader.row > area.last_row:
                return
        for row, cells, wrong in reader.take():
            yield row, cells, wrong, 1.0


def _uses_1904(book: zipfile.ZipFile) -> bool:
    return any(part.get("date1904") in ("1", "true") for part in _attributes(book, "xl/workbook.xml", "workbookPr"))


class _SheetReader:
    """Collects the cells of one sheet while the XML streams past."""

    def __init__(self, area: CellRange, texts: list[str], dates: dict[int, bool], from_1904: bool) -> None:
        self.area, self.texts, self.dates, self.from_1904 = area, texts, dates, from_1904
        self.rows: list[tuple[int, list[str | None], list[tuple]]] = []
        self.row = 0
        self.column = -1
        self.cells: list[str | None] = []
        self.wrong: list[tuple] = []
        self.kind = self.style = ""
        self.parts: list[str] = []
        self.length = 0
        self.listening = self.has_formula = self.in_reading_help = False

    def take(self) -> list[tuple[int, list[str | None], list[tuple]]]:
        rows, self.rows = self.rows, []
        return rows

    def start(self, tag: str, attributes: dict[str, str]) -> None:
        tag = _local(tag)
        if tag == "c":
            place = CELL.fullmatch(attributes.get("r", ""))
            column = column_index(place[1]) if place else self.column + 1
            if column <= self.column or column >= MAX_COLUMNS:
                raise Problem("This Excel file is damaged: its cells are not in order.")
            self.column = column
            self.kind, self.style = attributes.get("t", "n"), attributes.get("s", "")
            self.parts, self.length, self.has_formula = [], 0, False
        elif tag in ("v", "t"):
            self.listening = not self.in_reading_help
        elif tag == "f":
            self.has_formula = True
        elif tag == "rPh":
            self.in_reading_help = True
        elif tag == "row":
            number = _whole(attributes["r"]) if "r" in attributes else self.row + 1
            if number <= self.row or number > MAX_ROWS:
                raise Problem("This Excel file is damaged: its rows are not in order.")
            self.row, self.column, self.cells, self.wrong = number, -1, [], []

    def text(self, data: str) -> None:
        if self.listening:
            self.length += len(data)
            if self.length > 2 * MAX_CELL_TEXT:
                raise Problem("This Excel file is damaged: a cell has too much text.")
            self.parts.append(data)

    def end(self, tag: str) -> None:
        tag = _local(tag)
        if tag in ("v", "t"):
            self.listening = False
        elif tag == "rPh":
            self.in_reading_help = False
        elif tag == "c":
            self._finish_cell()
        elif tag == "row" and self.area.first_row <= self.row <= self.area.last_row:
            self.rows.append((self.row, self.cells, self.wrong))

    def _finish_cell(self) -> None:
        index = self.column - self.area.first_column
        if index < 0 or self.column > self.area.last_column:
            return
        value = "".join(self.parts)
        if not value:
            if self.has_formula and self.kind != "str":
                self.wrong.append((self.row, f"c{index + 1}", "", NO_SAVED_VALUE))
            return
        if self.kind == "e":
            self.wrong.append((self.row, f"c{index + 1}", value, "Excel shows an error in this cell"))
            return
        self.cells += [None] * (index - len(self.cells))
        self.cells.append(self._value(value))

    def _value(self, value: str) -> str:
        if self.kind == "s":
            number = _whole(value.strip())
            if not 0 <= number < len(self.texts):
                raise Problem("This Excel file is damaged: a text is missing.")
            return self.texts[number]
        if self.kind == "b":
            return "TRUE" if value.strip() == "1" else "FALSE"
        if self.kind == "d":
            return value.strip().removesuffix("Z")
        if self.kind in ("str", "inlineStr"):
            return _clean_text(value)
        time_only = self.dates.get(_whole(self.style)) if self.style else None
        return _number_text(value) if time_only is None else _date_text(value.strip(), time_only, self.from_1904)
