"""The ZIP for a journal: which files go in, what the checks find in it, and that saving gives exactly the checked file."""
import hashlib
import json
import zipfile

import pytest

from inkscope.bibtex_reader import read_bibtex
from inkscope.latex_text import LatexText
from inkscope.problems import Problem
from inkscope.submission_store import read_submission
from inkscope.submission_texts import bib_comments, comments_in, folders_in, private_lines, without_bib_comments, without_comments, without_private_lines

PNG = b"\x89PNG\r\n\x1a\n" + bytes(40)
PDF = b"%PDF-1.5\n" + bytes(40)
ANSWERS = {"put_in": [], "private_out": False, "comments_out": False, "kept": []}
REFS = """@article{Sun2012,
  author  = {Sun, J.-Y.},
  title   = {Highly stretchable and tough hydrogels},
  journal = {Nature},
  year    = {2012},
  file    = {C:/Users/ana/Zotero/storage/Sun2012.pdf},
  annote  = {Ask Kim if figure 3 is good enough}
}
"""
CLEAN = REFS.replace("  file    = {C:/Users/ana/Zotero/storage/Sun2012.pdf},\n", "").replace("  annote  = {Ask Kim if figure 3 is good enough}\n", "")
HEAD = "\\documentclass{article}\n\\usepackage{graphicx}\n\\begin{document}\n"


def paper_with(author, body, **files):
    author.write({"main.tex": f"{HEAD}{body}\n\\end{{document}}\n"} | files)
    author.link()


def check(author, **answers):
    if answers:
        author.ask("decide_submission", answers=ANSWERS | answers)
    return author.ask("check_submission", by_author=True)["findings"]


def kinds(findings):
    return [finding["kind"] for finding in findings]


def names(author):
    return [file["name"] for file in author.ask("submission")["inside"]]


def waiting_zip(author):
    return zipfile.ZipFile(author.workspace.project.folder / "paper" / "submission" / "waiting.part")


def make_ready(author, tmp_path, pages=2):
    """What the app does after the ZIP made its PDF"""
    pdf = tmp_path / "made.pdf"
    pdf.write_bytes(PDF)
    return author.ask("keep_submission", path=str(pdf), pages=pages)


# Which files go in


def test_the_zip_has_what_the_paper_uses_and_nothing_else(author):
    for name in ("figures/setup.png", "figures/old.png", "more/curve.pdf", "notes for Kim.docx", ".git/config"):
        (author.folder / name).parent.mkdir(exist_ok=True)
        (author.folder / name).write_bytes(PNG)
    paper_with(
        author, "\\graphicspath{{more/}}\n\\input{sections/methods}\n\\includegraphics{curve}\n\\cite{Sun2012}\n\\lstinputlisting{code.py}\n\\bibliographystyle{own}\n\\bibliography{refs}",
        **{"sections/methods.tex": "\\includegraphics[width=1cm]{figures/setup}\n", "sections/old.tex": "Old", "refs.bib": CLEAN, "own.bst": "", "other.bst": "", "code.py": "1", "main.aux": ""},
    )
    assert names(author) == ["main.tex", "sections/methods.tex", "more/curve.pdf", "refs.bib", "own.bst", "code.py", "figures/setup.png"]
    assert {one["name"] for one in author.ask("submission")["outside"]} == {"main.aux", "notes for Kim.docx", "other.bst", "figures/old.png", "generated/results.tex", "sections/old.tex"}
    assert check(author) == []
    assert waiting_zip(author).namelist() == names(author)


def test_a_file_can_be_put_in_and_left_out_again(author):
    paper_with(author, "x", **{"data.csv": "1"})
    assert names(author) == ["main.tex"]
    assert [file["name"] for file in author.ask("decide_submission", answers=ANSWERS | {"put_in": ["data.csv", "../secret.txt"]})["inside"]] == ["main.tex", "data.csv"]
    author.ask("decide_submission", answers=ANSWERS)
    assert names(author) == ["main.tex"]


def test_an_own_class_brings_its_own_files(author):
    (author.folder / "logo.png").write_bytes(PNG)
    author.write({"main.tex": "\\documentclass{journal}\n\\begin{document}\nx\n\\end{document}\n", "journal.cls": "\\RequirePackage{helper}\n\\includegraphics{logo}\n", "helper.sty": "", "size.clo": ""})
    author.link()
    assert set(names(author)) == {"main.tex", "journal.cls", "helper.sty", "logo.png", "size.clo"}


def test_a_name_that_a_command_makes_brings_all_pictures(author):
    for name in ("a.png", "b.png"):
        (author.folder / name).write_bytes(PNG)
    paper_with(author, "\\newcommand{\\fig}[1]{\\includegraphics{#1}}\\fig{a}")
    assert set(names(author)) == {"main.tex", "a.png", "b.png"}
    assert check(author) == []


# Files and names


def test_a_picture_outside_the_folder_is_copied_in_and_can_be_undone(author, tmp_path):
    (tmp_path / "My setup.png").write_bytes(PNG)
    there = (tmp_path / "My setup.png").as_posix()
    paper_with(author, f"Text\n\\includegraphics[width=1cm]{{{there}}} more")
    (found,) = check(author)
    assert (found["kind"], found["check"], found["line"], found["name"], found["before"], found["after"]) == ("outside", "files", 5, there, "\\includegraphics[width=1cm]{", "} more")
    answer = author.ask("copy_picture_in", file="main.tex", line=5, name=there, path="")
    assert answer["name"] == "figures/My-setup.png"
    assert (author.folder / "figures/My-setup.png").read_bytes() == PNG
    assert "{figures/My-setup.png} more" in (author.folder / "main.tex").read_text("utf-8")
    assert check(author) == [] and "figures/My-setup.png" in names(author)
    author.go("undo")
    assert there in (author.folder / "main.tex").read_text("utf-8")


def test_only_pictures_are_copied(author, tmp_path):
    (tmp_path / "secret.png").write_text("no picture")
    paper_with(author, "\\includegraphics{../secret.png}")
    assert kinds(check(author)) == ["outside"]
    with pytest.raises(Problem, match="cannot use this kind"):
        author.ask("copy_picture_in", file="main.tex", line=4, name="../secret.png", path="")
    assert not (author.folder / "figures").exists()


def test_another_computer_is_never_asked_for_a_file(author):
    paper_with(author, "\\includegraphics{//server/share/a.png}")
    assert kinds(check(author)) == ["missing"]


def test_missing_files_are_found_but_files_of_latex_are_not_blamed(author):
    paper_with(author, "\\includegraphics{figures/gone}\n\\includegraphics{example-image}\n\\input{glyphtounicode}\n\\input{sections/gone}\n% \\input{sections/old}")
    assert [(one["name"], one["line"]) for one in check(author) if one["kind"] == "missing"] == [("sections/gone", 7), ("figures/gone", 4)]


def test_large_and_small_letters_are_corrected(author):
    (author.folder / "Figures").mkdir()
    (author.folder / "Figures/Setup.PNG").write_bytes(PNG)
    paper_with(author, "\\includegraphics{figures/setup.png}")
    (found,) = check(author)
    assert (found["kind"], found["real"]) == ("case", "Figures/Setup.PNG")
    author.ask("correct_file_name", file="main.tex", line=4, name="figures/setup.png")
    assert "{Figures/Setup.PNG}" in (author.folder / "main.tex").read_text("utf-8")
    assert check(author) == []


# Linked numbers


def test_numbers_that_are_older_than_the_data_must_be_approved(author):
    author.everything()
    assert [one for one in check(author) if one["check"] == "numbers"] == []
    author.set(4, "20")
    found = [one for one in check(author) if one["check"] == "numbers"]
    assert kinds(found) == ["older"]
    assert {(one["old"], one["new"]) for one in found[0]["numbers"]} == {("13.0", "14.0"), ("= 0.031", "= 0.205")} and found[0]["figures"] == ["strength"]
    author.approve()
    assert [one for one in check(author) if one["check"] == "numbers"] == []


def test_a_changed_or_missing_results_file_is_found(author):
    author.everything()
    path = author.folder / "generated" / "results.tex"
    path.write_text(author.results.replace("13.0", "31.0"), "utf-8")
    assert "edited" in kinds(check(author))
    path.unlink()
    assert "unwritten" in kinds(check(author))


# Citations


def test_citations_without_an_entry_and_keys_that_are_there_twice(author):
    paper_with(author, "Rubber \\cite{Treloar1975} and \\cite{Sun2012}.\n\\bibliography{refs}", **{"refs.bib": CLEAN + CLEAN})
    assert [(one["kind"], one["key"], one["line"]) for one in check(author)] == [("lost", "Treloar1975", 4), ("twice", "Sun2012", 7)]


def test_a_missing_list_of_references_is_one_problem_of_the_files(author):
    paper_with(author, "x\n\\bibliography{refs}")
    assert [(one["kind"], one["name"]) for one in check(author)] == [("missing", "refs")]


# Private things


def test_private_lines_are_left_out_of_the_zip_only(author):
    paper_with(author, "\\cite{Sun2012}\n\\bibliography{refs}", **{"refs.bib": REFS})
    (found,) = check(author)
    assert found["kind"] == "fields" and [(one["field"], one["line"], one["has_folder"]) for one in found["lines"]] == [("file", 6, True), ("annote", 7, False)]
    assert check(author, private_out=True) == []
    inside = waiting_zip(author).read("refs.bib").decode()
    assert inside == CLEAN and read_bibtex(inside).entries[0].fields["year"] == "2012"
    assert (author.folder / "refs.bib").read_text("utf-8") == REFS


def test_private_lines_of_other_programs():
    file = read_bibtex("@comment{jabref-meta: fileDirectory:C:\\Users\\ana\\pdf;}\n@string{n = {Nature}}\n@article{A, journal = n, keywords = {gel}, url = {file:///home/ana/a.pdf}, abstract = {Long}, year = 2012}\n")
    assert [(one.field, one.has_folder) for one in private_lines(file, False)] == [("", True), ("keywords", False), ("url", True)]
    assert [one.field for one in private_lines(file, True)] == ["", "url"]
    left = read_bibtex(without_private_lines(file, False))
    assert left.entries[0].fields == {"journal": "Nature", "abstract": "Long", "year": "2012"} and not left.bad


@pytest.mark.parametrize(("text", "found"), [
    ("see C:/Users/ana/a.png now", ["C:/Users/ana/a.png"]), ("{/home/ana/x/a}", ["/home/ana/x/a"]), ("/Users/ana/Desktop/b", ["/Users/ana/Desktop/b"]), ("D:\\Users\\ana\\b", ["D:\\Users\\ana\\b"]),
    ("https://example.org/home/ana/b", []), ("$f:\\mathbb{R}\\to\\mathbb{R}$", []), ("ratio 1:2 and a:b", []), ("sections/home/ana", []),
])
def test_folders_of_a_person(text, found):
    assert [text[one.start:one.end] for one in folders_in(text)] == found


def test_a_folder_name_in_the_text_is_private(author):
    paper_with(author, "Saved in /home/ana/data/run1.")
    (found,) = check(author)
    assert (found["kind"], found["check"], found["line"]) == ("folder", "private", 4)


# Comments and drafts

COMMENTED = "\\begin{document}\nA 50\\% rise % Kim: too strong?\n%%%%\n% old\n\\verb|% no|\n\\begin{comment}\nhidden\nwords\n\\end{comment}\nEnd\n\\end{document}\nLeftover % x\n"


def test_comments_lose_their_words_and_every_line_keeps_its_number():
    text = LatexText(COMMENTED)
    assert [text.text[one.start:one.end].strip() for one in comments_in(text)] == ["Kim: too strong?", "old", "hidden\nwords", "Leftover % x"]
    clean = without_comments(text)
    assert clean == "\\begin{document}\nA 50\\% rise %\n%%%%\n%\n\\verb|% no|\n\\begin{comment}\n\n\n\\end{comment}\nEnd\n\\end{document}\n\n"
    assert comments_in(LatexText(clean)) == []


def test_comments_are_a_question(author):
    paper_with(author, "One % Kim: is this right?\nTODO two", **{"refs.bib": ""})
    comments, drafts = check(author)
    assert (comments["kind"], comments["ask"], comments["places"]) == ("comments", True, [{"file": "main.tex", "line": 4, "words": "% Kim: is this right?"}])
    assert (drafts["kind"], drafts["places"][0]["words"]) == ("drafts", "TODO two")
    assert kinds(check(author, kept=[comments["stamp"], drafts["stamp"]])) == []
    author.write({"main.tex": f"{HEAD}% new\nOne % Kim: is this right?\nTODO two\n\\end{{document}}\n"})
    assert kinds(check(author)) == ["comments"]  # Another comment, so the question comes again.
    assert kinds(check(author, comments_out=True)) == ["drafts"]
    assert waiting_zip(author).read("main.tex").decode() == f"{HEAD}%\nOne %\nTODO two\n\\end{{document}}\n"


def test_comments_of_a_bib_file():
    text = "% Ask Kim\n@article{A, title = {5% more}}\n  % second\n"
    assert len(bib_comments(read_bibtex(text))) == 2
    assert without_bib_comments(text) == "%\n@article{A, title = {5% more}}\n  %\n"


def test_an_old_alphabet_stays(author):
    author.write({"refs.bib": ""})
    (author.folder / "main.tex").write_bytes(f"{HEAD}Größe % für mich\n\\end{{document}}\n".encode("cp1252"))
    author.link()
    check(author, comments_out=True)
    assert waiting_zip(author).read("main.tex") == f"{HEAD}Größe %\n\\end{{document}}\n".encode("cp1252")


def test_the_first_files_of_inkscope_have_no_problem(author):
    author.ask("start_paper", title="A gel", layout="two")
    assert check(author) == []


# The ZIP that is ready


def test_saving_gives_exactly_the_checked_file(author, tmp_path):
    paper_with(author, "x", **{"refs.bib": ""})
    assert check(author) == []
    ready = make_ready(author, tmp_path)["ready"]
    target = tmp_path / "out.zip"
    shown = author.ask("save_submission", path=str(target), ready=True)
    assert hashlib.sha256(target.read_bytes()).hexdigest() == ready["fingerprint"] and ready["size"] == target.stat().st_size and ready["changed"] is None
    assert [(one["result"], one["saved"]) for one in shown["checks"]] == [("ready", "out.zip")]
    path = author.workspace.project.folder / "paper" / "submission" / "checked.zip"
    data = bytearray(path.read_bytes())
    data[40] ^= 1
    path.write_bytes(data)
    with pytest.raises(Problem, match="Check the paper again"):
        author.ask("save_submission", path=str(target), ready=True)
    assert hashlib.sha256(target.read_bytes()).hexdigest() == ready["fingerprint"]
    assert not list(tmp_path.glob(".inkscope-*"))


def test_a_change_after_the_check_is_shown(author, tmp_path):
    paper_with(author, "one")
    check(author)
    make_ready(author, tmp_path)
    author.write({"main.tex": f"{HEAD}two\n\\end{{document}}\n"})
    changed = author.ask("submission")["ready"]["changed"]
    assert changed["file"] == "main.tex" and changed["at"] and changed["is_text"]
    texts = author.ask("submission_change", file="main.tex")
    assert "one" in texts["old"] and "two" in texts["new"]


def test_new_data_after_the_check_is_a_change(author, tmp_path):
    author.everything()
    found = check(author)
    author.ask("decide_submission", answers=ANSWERS | {"comments_out": True, "kept": [one["stamp"] for one in found if one["ask"]]})
    assert check(author) == []
    assert make_ready(author, tmp_path)["ready"]["version"] == 1
    author.set(4, "20")
    assert author.ask("submission")["ready"]["changed"] == {"file": "", "at": "", "is_text": False}


def test_a_zip_with_a_problem_is_never_compiled_or_kept(author, tmp_path):
    paper_with(author, "\\input{sections/gone}")
    assert check(author)
    for operation, values in (("unpack_submission", {"path": str(tmp_path / "new")}), ("save_submission", {"path": str(tmp_path / "a.zip"), "ready": False})):
        with pytest.raises(Problem, match="Check the paper again"):
            author.ask(operation, **values)
    with pytest.raises(Problem):
        make_ready(author, tmp_path)
    assert not (tmp_path / "a.zip").exists()


def test_the_finished_list_of_references_goes_into_the_zip(author, tmp_path):
    paper_with(author, "\\cite{Sun2012}\\bibliography{refs}", **{"refs.bib": CLEAN})
    check(author)
    folder = tmp_path / "compiled"
    folder.mkdir()
    assert author.ask("unpack_submission", path=str(folder)) == {"main": "main.tex", "has_list": True}
    (folder / "main.bbl").write_text("\\begin{thebibliography}{1}\n")
    assert author.ask("add_list_to_submission", path=str(folder / "main.bbl")) == {"added": True}
    ready = make_ready(author, tmp_path)["ready"]
    assert ready["list"] == {"name": "main.bbl", "size": 28} and ready["references"] == "bibtex" and ready["files"] == 3 and ready["changed"] is None


def test_the_same_paper_gives_the_same_zip(author):
    paper_with(author, "x")
    check(author)
    first = author.workspace.project.folder / "paper" / "submission" / "waiting.part"
    before = first.read_bytes()
    check(author)
    assert first.read_bytes() == before


def test_a_strange_file_only_forgets_the_checks(author):
    paper_with(author, "x")
    folder = author.workspace.project.folder / "paper" / "submission"
    check(author, put_in=["a"])
    good = json.loads((folder / "submission.json").read_text("utf-8"))
    assert read_submission(good).answers.put_in == ("a",)
    for bad in ({}, good | {"format": 2}, good | {"checks": [1]}, good | {"ready": {"at": 1}}, good | {"answers": None}):
        with pytest.raises(Problem):
            read_submission(bad)


def test_the_answer_has_a_name_for_the_zip_and_a_stamp_of_its_files(author):
    paper_with(author, "Text.", **{"notes.tex": "More"})
    first = author.ask("submission")
    assert first["name"].endswith(".zip")
    assert author.ask("submission")["stamp"] == first["stamp"]
    assert author.ask("decide_submission", answers=ANSWERS | {"put_in": ["notes.tex"]})["stamp"] != first["stamp"]
    assert author.ask("decide_submission", answers=ANSWERS)["stamp"] == first["stamp"]
