"""Looks for problems in the unpacked ZIP that a journal would get. It changes nothing, and the screen puts the findings into words.

A finding with `ask` is a question for the author. Every other one must be repaired first.
"""
import hashlib
import re
from collections.abc import Callable, Collection, Iterable
from functools import cached_property
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .latex_text import LatexText
from .paper_citations import places_by_key
from .paper_files import GENERATED, RESULTS, GeneratedFolder
from .paper_references import PaperReferences, repairs
from .paper_source import PaperSource
from .paper_text import PaperReader, PaperText
from .submission_files import NamedFile, NeededFiles, file_outside
from .submission_texts import BY_KEYWORD, bib_comments, comments_in, drafts_in, folders_in, private_lines

if TYPE_CHECKING:
    from .paper_review import PaperReview
    from .workspace import Workspace

Finding = dict[str, Any]
CHECKS = ("files", "numbers", "cite", "private", "words")
MOST_SHOWN = 100  # Places of one finding
MOST_FINDINGS = 50  # Of one check
LONGEST_WORDS = 160
PUT_TOGETHER = re.compile(r"(?![A-Za-z]:)[^\\#]*[\\#]")  # A command gives a part of the name, so only LaTeX knows it.


class SubmissionChecks:
    def __init__(self, unpacked: Path, root: Path, main: str, workspace: "Workspace", review: "PaperReview", bad_names: Collection[str], kept: Collection[str]) -> None:
        """`unpacked` has the files of the ZIP, and `root` is the folder of the author. `kept` are the questions that the author answered with “keep”."""
        self._unpacked, self._root, self._workspace, self._review = unpacked, root, workspace, review
        self._bad_names, self._kept = bad_names, kept
        self.texts = PaperReader().read(unpacked)  # Every .tex file of the ZIP
        self.paper = PaperText(self.texts, main)
        self.references = PaperReferences(PaperSource(unpacked, main), self.paper, {})

    def run(self, tell: Callable[[str], None]) -> list[Finding]:
        found = []
        for name, check in zip(CHECKS, (self._files, self._numbers, self._citations, self._private, self._words), strict=True):
            tell(name)
            found += [{"check": name, "ask": False} | finding for finding in list(check())[:MOST_FINDINGS]]
        return [finding for finding in found if finding.get("stamp", "") not in self._kept]

    # Files and names

    def _files(self) -> Iterable[Finding]:
        for name in self._bad_names:
            yield {"kind": "name", "name": name}
        has_references = any(one.found for one in self._named if one.kind == "references")
        bad = {name.lower() for name in self._bad_names}
        for one in self._named:
            if one.found and one.found != one.wanted:
                yield self._at(one, "case", real=one.found_as_written)
            elif not one.found and not PUT_TOGETHER.match(one.name) and one.wanted.lower() not in bad:
                outside = file_outside(self._root, one) if one.is_far else None
                if outside:
                    yield self._at(one, "outside", picture=one.kind == "picture")
                elif one.is_far or self._is_surely_missing(one) and not (one.kind == "references" and has_references):
                    yield self._at(one, "missing", picture=one.kind == "picture")

    @cached_property
    def _named(self) -> list[NamedFile]:
        return NeededFiles(self._unpacked, self.paper).named

    def _is_surely_missing(self, one: NamedFile) -> bool:
        """A name without a folder and an end can also be a file that comes with LaTeX. The compiler knows that."""
        return one.kind == "references" or "/" in one.name or bool(re.search(r"\.[A-Za-z]{2,4}$", one.name))

    def _at(self, one: NamedFile, kind: str, **more: Any) -> Finding:
        text = self._text(one.file)
        line = text.text.rfind("\n", 0, one.start) + 1
        end = text.text.find("\n", one.end)
        return {
            "kind": kind, "file": one.file, "line": one.line, "name": one.name,
            "before": text.text[max(line, one.start - LONGEST_WORDS):one.start], "after": text.text[one.end:len(text.text) if end < 0 else end][:LONGEST_WORDS], **more,
        }

    def _text(self, file: str) -> LatexText:
        return self.texts[file] if file in self.texts else LatexText((self._unpacked / file).read_text("utf-8", "replace"))

    # Linked numbers and graphs

    def _numbers(self) -> Iterable[Finding]:
        base = (self._unpacked / self.paper.main).parent
        shown = self._review.describe(self.paper, GeneratedFolder(base))
        if not shown["numbers"] and not shown["figures"]:
            return
        if shown["changed_files"]:
            yield {"kind": "edited", "files": [f"{GENERATED}/{one['file']}" for one in shown["changed_files"]]}
        used = {number["name"]: number for number in shown["numbers"] if number["places"]}
        needs = [name for name in shown["missing_files"] if name == RESULTS and used and self.paper.loads or any(name == f"figures/{one['name']}.pdf" and one["places"] for one in shown["figures"])]
        if needs:
            yield {"kind": "unwritten", "files": [f"{GENERATED}/{name}" for name in needs]}
        for one in shown["unknown"]:
            yield {"kind": "gone", "name": one["name"], "file": one["file"], "line": one["line"]}
        numbers = [number for number in used.values() if number["causes"]]
        figures = [figure for figure in shown["figures"] if figure["places"] and figure["causes"]]
        if numbers or figures:
            place = next((place for place in shown["places"] for piece in place["pieces"] if piece.get("name") in {one["name"] for one in numbers}), None) or next((figure["places"][0] for figure in figures), None)
            yield {
                "kind": "older", "version": shown["version"], "file": place["file"] if place else "", "line": place["line"] if place else 0,
                "numbers": [{"what": one["what"], "old": one["old"], "new": one["after"]["both"]["text"], "unit": one["unit"]} for one in numbers][:MOST_SHOWN], "figures": [one["name"] for one in figures],
            }
        for one in [*used.values(), *(figure for figure in shown["figures"] if figure["places"])]:
            if one["problem"]:
                yield {"kind": "broken", "name": one["name"], "why": one["problem"]}

    # Citations

    def _citations(self) -> Iterable[Finding]:
        places = places_by_key(self.paper, self._workspace.paper.texts)
        shown = set()
        for one in repairs(self.references, places, self._workspace.library.by_key):
            if one["key"] in shown:  # One finding for each work is enough here.
                continue
            shown.add(one["key"])
            if one["kind"] == "twice":
                first, second = one["entries"]
                yield {"kind": "twice", "key": one["key"], "file": second["file"], "line": second["line"], "first": first["line"]}
                continue
            place = one["place"]
            yield {
                "kind": one["kind"], "key": one["key"], "file": place["file"], "line": place["line"], "before": place["before"][-LONGEST_WORDS:], "after": place["after"][:LONGEST_WORDS],
                "places": one["places"], "references": self.references.file, "meant": one["meant"] and one["meant"]["key"],
            }

    # Private things

    @property
    def uses_keywords(self) -> bool:
        return paper_uses_keywords(self.paper.files.values())

    def _private(self) -> Iterable[Finding]:
        for name, file in self.references.files.items():
            if lines := private_lines(file, self.uses_keywords):
                shown = [{"line": one.line, "field": one.field, "value": " ".join(one.value.split())[:LONGEST_WORDS], "has_folder": one.has_folder} for one in lines]
                # The ones with a folder and the notes come first. Keywords are less private.
                shown.sort(key=lambda one: (one["field"] == "keywords", not one["has_folder"]))
                yield {"kind": "fields", "file": name, "count": len(lines), "lines": shown[:MOST_SHOWN]}
        for name, text in self.texts.items():
            hidden = comments_in(text) if _stamp(self._comments) not in self._kept else []  # The question about comments comes first.
            far = [(one.start, one.end) for one in self._named if one.file == name and one.is_far]
            places = [one for one in folders_in(text.text) if not any(start <= one.start < end for start, end in (*hidden, *far))]
            if places:
                yield {"kind": "folder", "file": name, "line": text.line(places[0].start), "count": len(places), "words": text.text[places[0].start:places[0].end][:LONGEST_WORDS]}

    # Comments and drafts

    def _words(self) -> Iterable[Finding]:
        for kind, places in (("comments", self._comments), ("drafts", self._drafts())):
            if places:
                shown = [one | {"words": one["words"][:LONGEST_WORDS]} for one in places[:MOST_SHOWN]]
                yield {"kind": kind, "ask": True, "count": len(places), "places": shown, "stamp": _stamp(places)}

    @cached_property
    def _comments(self) -> list[dict[str, Any]]:
        places = [
            {"file": name, "line": text.line(one.start), "words": "%" + text.text[one.start:one.end].rstrip()}
            for name, text in self.texts.items() if not name.endswith(f"{GENERATED}/{RESULTS}") for one in comments_in(text)
        ]
        return places + [
            {"file": name, "line": file.text.count("\n", 0, one.start) + 1, "words": "%" + file.text[one.start:one.end].rstrip()}
            for name, file in self.references.files.items() for one in bib_comments(file)
        ]

    def _drafts(self) -> list[dict[str, Any]]:
        return [
            {"file": name, "line": text.line(one.start), "words": text.text[one.start:one.start + LONGEST_WORDS].split("\n")[0]}
            for name, text in self.texts.items() for one in drafts_in(text)
        ]


def paper_uses_keywords(texts: Iterable[LatexText]) -> bool:
    return any(BY_KEYWORD.search(text.seen) for text in texts)


def _stamp(places: list[dict[str, Any]]) -> str:
    """The same as long as these words are the same. Other lines of the paper can change."""
    return hashlib.sha256("\n".join(f"{one['file']} {one['words']}" for one in places).encode("utf-8", "replace")).hexdigest()
