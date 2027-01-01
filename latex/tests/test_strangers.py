"""A paper can come from a stranger. It must not reach anything outside its own folder."""
import os
import struct
import zlib

import pytest

from tectonic import compile_paper, write_paper

START = "\\documentclass{article}\\begin{document}Text. "
END = "\\end{document}\n"


def small_picture():
    parts = [(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)), (b"IDAT", zlib.compress(b"\0\xff\0\0")), (b"IEND", b"")]
    return b"\x89PNG\r\n\x1a\n" + b"".join(struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data)) for kind, data in parts)


@pytest.fixture
def private(tmp_path):
    """A folder beside the paper, which the paper must not reach."""
    folder = tmp_path / "private"
    folder.mkdir()
    (folder / "secret.txt").write_text("TOPSECRET\n", encoding="utf-8")
    (folder / "picture.png").write_bytes(small_picture())
    return folder


def run(tmp_path, private, text, link=False):
    folder = write_paper(tmp_path / "paper", START + text + END)
    (folder / "picture.png").write_bytes(small_picture())
    if link:
        (folder / "link").symlink_to(private, target_is_directory=True)
    pdf, words = compile_paper(folder, "--only-cached", "--keep-logs", "--keep-intermediates", "--print")
    log = folder.with_name("paper out") / "main.log"
    return pdf, words + (log.read_text(encoding="utf-8", errors="replace") if log.exists() else "")


def ways(private):
    """The names of the private folder that a paper could try."""
    full = private.as_posix()
    yield "../private"
    yield "./sub/../../private"
    yield full
    if os.name == "nt":
        yield "//localhost/" + full.replace(":", "$", 1)
        yield "//?/" + full
        yield full[:2] + "private"


def test_reading(tmp_path, private):
    for way in ways(private):
        for text in ("\\input{%s/secret.txt}", "\\newread\\f\\openin\\f=%s/secret.txt \\read\\f to\\x \\typeout{\\x}"):
            pdf, words = run(tmp_path, private, text % way.replace("~", "\\string~"))
            assert "TOPSECRET" not in words, way


def test_pictures(tmp_path, private):
    picture = "\\special{pdf:image (%s/picture.png)}"
    pdf, words = run(tmp_path, private, picture % ".")
    assert b"/Image" in pdf.read_bytes(), words
    for way in ways(private):
        pdf, words = run(tmp_path, private, picture % way)
        assert pdf is None or b"/Image" not in pdf.read_bytes(), way


def test_writing(tmp_path, private):
    for way in ways(private):
        run(tmp_path, private, "\\newwrite\\f\\immediate\\openout\\f=%s/written.txt \\immediate\\write\\f{x}\\immediate\\closeout\\f" % way)
        assert sorted(path.name for path in private.iterdir()) == ["picture.png", "secret.txt"], way


def test_links(tmp_path, private):
    try:
        (tmp_path / "test").symlink_to(private, target_is_directory=True)
    except OSError:
        pytest.skip("this computer does not allow links")
    assert "TOPSECRET" not in run(tmp_path, private, "\\input{link/secret.txt}", link=True)[1]
    pdf, _ = run(tmp_path, private, "\\special{pdf:image (link/picture.png)}", link=True)
    assert pdf is None or b"/Image" not in pdf.read_bytes()


def test_starting_programs(tmp_path, private):
    _, words = run(tmp_path, private, "\\immediate\\write18{echo x > ran.txt}")
    assert not list(tmp_path.rglob("ran.txt"))
    paper = "\\documentclass{article}\\usepackage{biblatex}\\addbibresource{refs.bib}\\begin{document}\\cite{Sun2012}\\printbibliography\\end{document}\n"
    pdf, words = compile_paper(write_paper(tmp_path / "biber", paper), "--only-cached")
    assert pdf is None and "needs the outside program biber" in words and "Running external tool" not in words
