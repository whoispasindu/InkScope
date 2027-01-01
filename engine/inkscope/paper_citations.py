"""The citations of a paper: every place with its sentence, and how one citation is added or taken away."""
import re
from collections import Counter
from collections.abc import Mapping, Sequence
from typing import Any, NamedTuple

from .latex_text import Citation, LatexText
from .paper_text import PaperText
from .problems import Problem

MOST_PLACES = 20_000
USUAL = ("cite", "citep", "parencite", "autocite")  # Commands that put a citation in brackets


class TextEdit(NamedTuple):
    start: int
    end: int
    new: str


def places_by_key(paper: PaperText, values: Mapping[str, str]) -> dict[str, list[dict[str, Any]]]:
    """Where each key is cited, in the order of the paper. `values` are the linked numbers, because the sentence shows them."""
    found: dict[str, list[dict[str, Any]]] = {}
    count = 0
    for file, text in paper.files.items():
        for citation in text.citations:
            if citation.command.startswith("no"):  # \nocite prints only the list.
                continue
            sentence = None
            for key, place in citation.keys:
                count += 1
                if count > MOST_PLACES:
                    raise Problem(f"This paper has more than {MOST_PLACES:,} citations.")
                sentence = sentence or _sentence(text, citation, values)
                found.setdefault(key, []).append({
                    "key": key, "file": file, "line": text.line(place), "part": text.heading_before(place), **sentence, "group": [other for other, _ in citation.keys], "at": place, "stamp": text.stamp,
                })
    return found


def _sentence(text: LatexText, citation: Citation, values: Mapping[str, str]) -> dict[str, str]:
    """The words before and after the citation"""
    sides, side = ["", ""], 0
    for piece in text.readable(text.passage(citation.start), values.keys(), citation.start):
        if "cited" in piece:
            side = 1
        else:
            sides[side] += piece.get("text", "") or values.get(piece.get("name", ""), "")
    return {"before": sides[0], "after": sides[1]}


def sentence_at(text: LatexText, place: int, values: Mapping[str, str]) -> dict[str, str]:
    """The words around a place without a citation"""
    passage = text.passage(place)
    sides = []
    for start, end in ((passage.start, place), (place, passage.end)):
        pieces = text.readable(type(passage)(passage.kind, start, end), values.keys(), -1)
        words = "".join(piece.get("text", "") or values.get(piece.get("name", ""), "") for piece in pieces)
        sides.append(words + " " if start != place and text.seen[place - 1:place].isspace() and words else " " + words if start == place and text.seen[place:place + 1].isspace() and words else words)
    return {"before": sides[0], "after": sides[1]}


def citation_at(text: LatexText, place: int) -> Citation | None:
    """The citation around this place, or beside it"""
    return next((one for one in text.citations if one.start <= place <= one.end), None)


def refuse_place(text: LatexText, place: int, is_main: bool) -> None:
    """A citation works only in the text that readers see."""
    end = text.seen.find(r"\end{document}")
    if is_main and (place <= text.body + len(r"\begin{document}") - 1 or 0 <= end < place) or not 0 <= place <= len(text.text):
        raise Problem("Click in the text of your paper first, where the citation goes.")
    if text.seen[place - 1:place] == "\x01" and text.text[place - 1] != "\n":
        raise Problem("The cursor is in a comment, which is not in the PDF. Click in the text of your paper.")


def with_keys(text: LatexText, place: int, keys: Sequence[str], usual: str = "cite") -> TextEdit | None:
    """Adds citations at a place. If there is a citation already, they go into its brackets. None if all are there."""
    beside = citation_at(text, place)
    if beside:
        there = {key for key, _ in beside.keys}
        new = [key for key in keys if key not in there]
        if not new:
            return None
        last = beside.keys[-1][1] + len(beside.keys[-1][0]) if beside.keys else beside.end - 1
        return TextEdit(last, last, ("," if beside.keys else "") + ",".join(new))
    for found in re.finditer(r"\\[A-Za-z]+\*?(?:\[[^\[\]\n]{0,200}\]|\{[^{}\n]{0,200}\})?", text.seen[max(0, place - 300):place + 300]):
        start, end = (max(0, place - 300) + edge for edge in found.span())
        if start < place < end and "{" not in text.text[start:place]:  # In the middle of a command
            place = end
    gap = "~" if re.fullmatch(r"[\w)\]}%’”]", text.text[place - 1:place]) else ""
    return TextEdit(place, place, f"{gap}\\{usual}{{{','.join(keys)}}}")


def usual_command(paper: PaperText) -> str:
    """What this author writes: \\cite, \\citep, …"""
    counts = Counter(one.command for text in paper.files.values() for one in text.citations if one.command in USUAL)
    return counts.most_common(1)[0][0] if counts else USUAL[0]


def key_at(text: LatexText, place: int, stamp: str) -> tuple[Citation, int]:
    """The citation with the key that starts here, and the number of this key. `stamp` says which text the person saw."""
    if text.stamp == stamp:
        for citation in text.citations:
            for number, (_, start) in enumerate(citation.keys):
                if start == place:
                    return citation, number
    raise Problem("The text of your paper changed in this moment. Please look again.")


def without_key(text: LatexText, citation: Citation, number: int) -> TextEdit:
    """Takes one key away, and the whole command with the last one."""
    keys = citation.keys
    key, start = keys[number]
    if len(keys) > 1:
        return TextEdit(start, keys[number + 1][1], "") if number + 1 < len(keys) else TextEdit(keys[number - 1][1] + len(keys[number - 1][0]), start + len(key), "")
    start, after = citation.start, text.text[citation.end:citation.end + 1]
    if not after or not (after.isalnum() or after in "\\$("):
        gap = re.search(r"(?:[ \t~]|(?<!\n)\n(?![ \t]*\n))+$", text.text[max(0, start - 50):start])
        start -= len(gap[0]) if gap else 0
    return TextEdit(start, citation.end, "")


def applied(text: str, edit: TextEdit) -> str:
    return text[:edit.start] + edit.new + text[edit.end:]
