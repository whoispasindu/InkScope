"""Reads CSV and other text files of any size, a piece at a time. The file may come from a stranger."""
import codecs
import csv
import io
import re
from collections.abc import Iterator
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np
import polars as pl

from .problems import Cancelled as StoppedByUser
from .problems import Problem
from .source_rows import FILE_ROW, MAX_CELLS, MAX_COLUMNS, PROBLEM_CELLS, SAMPLE_ROWS, Cancelled, Piece, column_id, make_piece

SAMPLE_BYTES = 2 * 1024 * 1024
SHOWN_LINES, SHOWN_LETTERS = 200, 2_000
BLOCK_BYTES = 32 * 1024 * 1024
MAX_OPEN_QUOTE = 2 * BLOCK_BYTES

ENCODINGS = {
    "UTF-8": "utf-8", "UTF-16": "utf-16", "Windows-1252": "cp1252", "Windows-1250": "cp1250",
    "Windows-1251": "cp1251", "Mac Roman": "mac-roman", "Shift JIS": "shift_jis", "GB 18030": "gb18030",
}
SEPARATORS = {"tab": "\t", "semicolon": ";", "comma": ",", "space": " "}
DECIMALS = {"point": ".", "comma": ","}

# Files that people choose by mistake, by their first bytes.
OTHER_FILES = {
    b"%PDF": "a PDF", b"PK\x03\x04": "a ZIP or Office file", b"\xd0\xcf\x11\xe0": "an old Office file",
    b"\x89PNG": "a picture", b"\xff\xd8\xff": "a picture", b"GIF8": "a picture", b"PAR1": "a Parquet file",
    b"\x1f\x8b": "a compressed file",
}
RUNS_OF_SPACE = re.compile(rb'"[^"\n]*"|[ \t]+')
LINE_EDGES = re.compile(rb"(?m)^ | (?=\r?$)")
csv.field_size_limit(MAX_OPEN_QUOTE)


@dataclass(frozen=True)
class TextFormat:
    encoding: str = "UTF-8"
    separator: str = "comma"
    decimal: str = "point"
    quoted: bool = True  # Cells may be written as "a, b".

    def __post_init__(self) -> None:
        for value, known, what in ((self.encoding, ENCODINGS, "encoding"), (self.separator, SEPARATORS, "separator"), (self.decimal, DECIMALS, "decimal mark")):
            if value not in known:
                raise Problem(f"InkScope does not know the {what} “{value}”.")


def detect_format(path: Path, encoding: str | None = None) -> TextFormat:
    """Finds the encoding, separator and decimal mark from the start of the file."""
    encoding = encoding or _detect_encoding(path)
    first = TextFormat(encoding, quoted=False)
    lines = [line for line in _sample_text(path, first).splitlines()[:SAMPLE_ROWS] if line.strip()][-25:]
    if not lines:
        raise Problem("This file is empty.")
    separator = next((name for name in SEPARATORS if _same_width(lines, name)), "comma")
    decimal = "point"
    if separator != "comma":
        cells = [cell for line in lines for cell in _split_quietly(line, separator)]
        commas = sum(bool(re.search(r"\d,\d", cell)) for cell in cells)
        points = sum(bool(re.search(r"\d\.\d", cell)) for cell in cells)
        decimal = "comma" if commas > points else "point"
    found = TextFormat(encoding, separator, decimal)
    try:
        read_sample(path, found)
    except Problem:
        return replace(found, quoted=False)
    return found


def read_sample(path: Path, form: TextFormat) -> list[list[str]]:
    """The first rows of the file as text cells."""
    return _split_sample(_sample_text(path, form), form)[0]


def read_lines(path: Path, encoding: str | None = None) -> list[str]:
    """The start of the file as it is written, to show it to the user."""
    form = TextFormat(encoding or _detect_encoding(path), quoted=False)
    return [line[:SHOWN_LETTERS] for line in _sample_text(path, form).split("\n")[:SHOWN_LINES]]


def read_pieces(path: Path, form: TextFormat, first_row: int, width: int, cancelled: Cancelled) -> Iterator[Piece]:
    """All rows from `first_row` (the first row of the file is 1) to the end."""
    if not 1 <= width <= MAX_COLUMNS:
        raise Problem(f"A table can have at most {MAX_COLUMNS:,} columns.")
    size = max(1, path.stat().st_size)
    row = first_row
    for block, read_bytes in _read_blocks(path, form, _lines_before(path, form, first_row)):
        for part in _small_enough(block, width, form.quoted):
            if cancelled():
                raise StoppedByUser
            piece = _parse(part, form, row, width, min(1.0, read_bytes / size))
            row += piece.cells.height
            yield piece


def _detect_encoding(path: Path) -> str:
    with open(path, "rb") as file:
        start = file.read(SAMPLE_BYTES)
    for magic, what in OTHER_FILES.items():
        if start.startswith(magic):
            raise Problem(f"This is {what}, not a text file. InkScope can import CSV, text and Excel (.xlsx) files.")
    if start.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        return "UTF-16"
    if b"\0" in start:
        raise Problem("This is not a text file. InkScope can import CSV, text and Excel (.xlsx) files.")
    try:
        codecs.getincrementaldecoder("utf-8")().decode(start)
        return "UTF-8"
    except UnicodeDecodeError:
        return "Windows-1252"


def _decoder(form: TextFormat) -> codecs.IncrementalDecoder:
    return codecs.getincrementaldecoder("utf-8-sig" if form.encoding == "UTF-8" else ENCODINGS[form.encoding])()


def _decode(decoder: codecs.IncrementalDecoder, raw: bytes, form: TextFormat, final: bool) -> str:
    try:
        text = decoder.decode(raw, final)
    except UnicodeError as error:
        raise Problem(f"Some letters in this file are not {form.encoding}. Choose another encoding.") from error
    if "\0" in text:
        raise Problem("This is not a text file, or it has another encoding. Choose UTF-16 if it came from an instrument.")
    return text


def _sample_text(path: Path, form: TextFormat) -> str:
    """The start of the file, cut after the last whole line."""
    text, whole = _start_of(path, form)
    if _is_old_mac(text):
        text = text.replace("\r", "\n")
    if whole:
        return text
    end = text.rfind("\n")
    if end < 0:
        raise Problem("The first line of this file is too long to be a table.")
    return text[: end + 1]


def _start_of(path: Path, form: TextFormat) -> tuple[str, bool]:
    with open(path, "rb") as file:
        raw = file.read(SAMPLE_BYTES)
        whole = not file.read(1)
    return _decode(_decoder(form), raw, form, whole), whole


def _is_old_mac(text: str) -> bool:
    """Very old Mac files end a line with a carriage return only."""
    return "\r" in text and "\n" not in text


def _split_sample(text: str, form: TextFormat) -> tuple[list[list[str]], list[int]]:
    rows, ends = _split_lines(text, form.separator, form.quoted, SAMPLE_ROWS)
    if rows and max(map(len, rows)) > MAX_COLUMNS:
        raise Problem(f"A table can have at most {MAX_COLUMNS:,} columns. The separator is probably different.")
    return rows, ends


def _split_lines(text: str, separator: str, quoted: bool, limit: int | None = None) -> tuple[list[list[str]], list[int]]:
    """Cells of each row, and the number of the line where each row ends. A quoted cell may contain line breaks."""
    text = text.replace("\r\n", "\n").replace("\r", " ")
    if separator == "space":
        text = _single_spaces(text.encode()).decode()
    reader = csv.reader(
        io.StringIO(text, newline=""), delimiter=SEPARATORS[separator],
        quoting=csv.QUOTE_MINIMAL if quoted else csv.QUOTE_NONE, strict=False,
    )
    rows, ends = [], []
    try:
        for row in reader:
            rows.append(row)
            ends.append(reader.line_num)
            if len(rows) == limit:
                return rows, ends
    except csv.Error as error:
        raise Problem(f"Row {len(rows) + 1} cannot be read. It may have a quotation mark that is never closed.") from error
    if quoted and rows and _is_open(text, rows[-1]):
        raise Problem(f"A quotation mark opens in row {len(rows)} and is never closed. Switch off “Cells in quotation marks”.")
    return rows, ends


def _is_open(text: str, last: list[str]) -> bool:
    """Python's reader accepts a cell whose quotation mark never closes. It then holds the rest of the text."""
    cell = last[-1] if last else ""
    end = text.rstrip("\r\n")
    tail = '"' + cell.rstrip("\r\n").replace('"', '""')
    return bool(cell) and end.endswith(tail) and not end.endswith(tail + '"')


def _same_width(lines: list[str], separator: str) -> bool:
    widths = {len(_split_quietly(line, separator)) for line in lines}
    return len(widths) == 1 and widths.pop() > 1


def _split_quietly(line: str, separator: str) -> list[str]:
    try:
        return next(iter(_split_lines(line, separator, True)[0]), [])
    except Problem:
        return []


def _lines_before(path: Path, form: TextFormat, first_row: int) -> int:
    """How many lines to skip. A name in quotation marks can take more than one line."""
    if first_row <= 1:
        return 0
    ends = _split_sample(_sample_text(path, form), form)[1]
    if first_row - 1 > len(ends):
        raise Problem("The first data row is after the end of the file or past the first 1,000 rows.")
    return ends[first_row - 2]


def _read_blocks(path: Path, form: TextFormat, skip_lines: int) -> Iterator[tuple[bytes, int]]:
    """UTF-8 blocks that always end after a whole row, and how many bytes of the file were read."""
    decoder, waiting, read_bytes = _decoder(form), b"", 0
    old_mac = _is_old_mac(_start_of(path, form)[0])
    with open(path, "rb") as file:
        while True:
            raw = file.read(BLOCK_BYTES)
            read_bytes += len(raw)
            text = _decode(decoder, raw, form, not raw)
            waiting += (text.replace("\r", "\n") if old_mac else text).encode()
            while skip_lines and (end := waiting.find(b"\n")) >= 0:
                waiting, skip_lines = waiting[end + 1 :], skip_lines - 1
            if not raw:
                if waiting and not skip_lines:
                    yield waiting, read_bytes
                return
            if skip_lines:
                continue
            end = _last_row_end(waiting, form.quoted)
            if end:
                yield waiting[:end], read_bytes
                waiting = waiting[end:]
            elif len(waiting) > MAX_OPEN_QUOTE:
                raise Problem("A quotation mark opens and is never closed, or a line is too long. Try switching off “Cells in quotation marks”.")


def _last_row_end(block: bytes, quoted: bool, before: int | None = None) -> int:
    """Where the last whole row ends: after a line break that is not inside quotation marks. 0 if there is none."""
    end = block.rfind(b"\n", 0, before)
    if not quoted or end < 0:
        return end + 1
    inside = block.count(b'"', 0, end) % 2
    while inside:
        previous = block.rfind(b"\n", 0, end)
        if previous < 0:
            return 0
        inside = (inside + block.count(b'"', previous, end)) % 2
        end = previous
    return end + 1


def _small_enough(block: bytes, width: int, quoted: bool) -> Iterator[bytes]:
    """Splits a block with many short rows, because every row takes memory for all columns."""
    waiting = [block]
    while waiting:
        part = waiting.pop()
        if (_line_breaks(part) + 1) * (width + 1) > MAX_CELLS and len(part) > 1:
            middle = _last_row_end(part, quoted, len(part) // 2) or _last_row_end(part, quoted, len(part) - 1)
            if middle:
                waiting += [part[middle:], part[:middle]]
                continue
        yield part


def _line_breaks(block: bytes) -> int:
    """Many times faster than `bytes.count` for something this common."""
    return int(np.count_nonzero(np.frombuffer(block, dtype=np.uint8) == 10))


def _single_spaces(block: bytes) -> bytes:
    block = RUNS_OF_SPACE.sub(lambda run: run[0] if run[0][:1] == b'"' else b" ", block)
    return LINE_EDGES.sub(b"", block)


def _parse(block: bytes, form: TextFormat, first_row: int, width: int, done: float) -> Piece:
    """The fast way for clean blocks. Rows of different lengths and unusual quotation marks take the careful way."""
    clean = _single_spaces(block) if form.separator == "space" else block
    if not (form.quoted and b'"' in clean):
        separator = SEPARATORS[form.separator]
        # A first line with every separator tells Polars the width. It is removed again.
        frame = io.BytesIO(separator.encode() * (width - 1) + b"\n" + clean)
        try:
            cells = pl.read_csv(
                frame, has_header=False, separator=separator, quote_char=None,
                schema={column_id(i): pl.String for i in range(width)},
            ).slice(1)
            rows = _line_breaks(clean) + (not clean.endswith(b"\n"))
            if cells.height == rows:
                numbers = pl.int_range(first_row, first_row + rows, dtype=pl.Int64, eager=True).alias(FILE_ROW)
                return Piece(cells.insert_column(0, numbers), pl.DataFrame(schema=PROBLEM_CELLS), done)
        except pl.exceptions.PolarsError:
            pass
    rows = _split_lines(block.decode(), form.separator, form.quoted)[0]
    return make_piece(rows, list(range(first_row, first_row + len(rows))), width, [], done)
