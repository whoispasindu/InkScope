"""The requests that cite items in the paper, take a citation away, and repair one. They change the text of the author only at this one place."""
from collections.abc import Callable
from typing import TYPE_CHECKING, Any

from .problems import Problem
from .sheet_requests import Request

if TYPE_CHECKING:
    from .latex_text import LatexText
    from .library_requests import CitedPaper, LibraryRequests
    from .workspace import Workspace


class CitingRequests:
    def __init__(self, opened: Callable[[], "Workspace"], library: "LibraryRequests") -> None:
        self._opened, self._library = opened, library
        self.operations: dict[str, Callable[[Request], Any]] = {
            "look_at_place": self._look_at_place,
            "cite_items": self._cite_items,
            "add_entries": self._add_entries,
            "citation_edit": self._citation_edit,
            "remove_citation": self._remove_citation,
            "change_citation": self._change_citation,
            "keep_entry": self._keep_entry,
        }

    def _items(self, request: Request) -> list[Any]:
        library = self._opened().library
        items = [library.item(one) for one in request["items"]]
        if any(item.trashed for item in items):
            raise Problem("This item is in the Trash. Put it back first.")
        return items

    def _text_of(self, paper: "CitedPaper", file: str) -> "LatexText":
        text = paper.text.files.get(file)
        if text is None:
            raise Problem(f"Your paper does not use “{file}”. Click in the text of your paper first, where the citation goes.")
        return text

    def _look_at_place(self, request: Request) -> dict[str, Any]:
        """The sentence where the citation goes, and what changes there"""
        from .paper_citations import citation_at, refuse_place, sentence_at, with_keys
        paper = self._library.paper(request)
        text = self._text_of(paper, request["file"])
        place = from_screen(text.text, request["at"])
        refuse_place(text, place, request["file"] == paper.text.main)
        keys = [item.key for item in self._items(request)]
        beside = citation_at(text, place)
        sides = sentence_at(text, beside.end if beside else place, paper.values)
        new = [key for key in keys if not beside or key not in {there for there, _ in beside.keys}]
        return {
            **sides, "line": text.line(place), "keys": new, "joins": beside is not None, "already": with_keys(text, place, keys) is None,
            "entries": [item.key for item in paper.references.missing(self._items(request))], "file": paper.references.file, "adds_list": not paper.references.has_list,
        }

    def _cite_items(self, request: Request) -> dict[str, Any]:
        from .paper_change import PaperChange
        from .paper_citations import applied, refuse_place, usual_command, with_keys
        paper = self._library.paper(request)
        text, file = self._text_of(paper, request["file"]), request["file"]
        place = from_screen(text.text, request["at"])
        refuse_place(text, place, file == paper.text.main)
        items = self._items(request)
        edit = with_keys(text, place, [item.key for item in items], usual_command(paper.text))
        if edit is None:
            raise Problem("It is already cited at this place.")
        change = PaperChange(paper.source)
        change.put(file, applied(text.text, edit))
        paper.references.add(change, items)
        return self._library.done(self._opened().library, change.write(), line=text.line(place))

    def _add_entries(self, request: Request) -> dict[str, Any]:
        """Before the editor itself writes a citation: the entries of these items go into refs.bib. That is no step of its own for undo."""
        from .paper_change import PaperChange
        paper = self._library.paper(request)
        change = PaperChange(paper.source)
        new = paper.references.add(change, self._items(request))
        return {"wrote": [edit.file for edit in change.write()], "keys": [item.key for item in new]}

    def _citation_edit(self, request: Request) -> dict[str, Any] | None:
        """How the editor has to change its own text, so its own undo works. None if nothing changes."""
        from .latex_text import LatexText
        from .paper_citations import citation_at, refuse_place, usual_command, with_keys, without_key
        paper = self._library.paper(request)
        text = LatexText(request["text"])
        place = from_screen(text.text, request["at"])
        if request["remove"]:
            citation = citation_at(text, place)
            number = next((i for i, (key, _) in enumerate(citation.keys) if key == request["remove"]), None) if citation else None
            if citation is None or number is None:
                return None
            edit = without_key(text, citation, number)
        else:
            refuse_place(text, place, request["file"] == paper.text.main)
            edit = with_keys(text, place, [item.key for item in self._items(request)], usual_command(paper.text))
        return edit and {"from": to_screen(text.text, edit.start), "to": to_screen(text.text, edit.end), "insert": edit.new}

    def _remove_citation(self, request: Request) -> dict[str, Any]:
        """One place only. The item and its entry in refs.bib stay."""
        from .paper_citations import applied, key_at, without_key
        return self._change_text(request, lambda text: applied(text.text, without_key(text, *key_at(text, request["at"], request["stamp"]))))

    def _change_citation(self, request: Request) -> dict[str, Any]:
        """Writes the key of an item in the place of a wrong one, and adds its entry if the paper has none."""
        from .paper_citations import TextEdit, applied, key_at, without_key
        item = self._items({**request, "items": [request["item"]]})[0]

        def changed(text: "LatexText") -> str:
            citation, number = key_at(text, request["at"], request["stamp"])
            key, start = citation.keys[number]
            if item.key in (other for other, _ in citation.keys):
                return applied(text.text, without_key(text, citation, number))
            return applied(text.text, TextEdit(start, start + len(key), item.key))
        return self._change_text(request, changed, [item])

    def _change_text(self, request: Request, changed: Callable[["LatexText"], str], items: list[Any] | None = None) -> dict[str, Any]:
        from .paper_change import PaperChange
        paper, file = self._library.paper(request), request["file"]
        text = self._text_of(paper, file)
        change = PaperChange(paper.source)
        change.put(file, changed(text))
        if items:
            paper.references.add(change, items)
        return self._library.done(self._opened().library, change.write())

    def _keep_entry(self, request: Request) -> dict[str, Any]:
        """refs.bib has a key twice. Takes out the entry that the user does not keep."""
        from .paper_change import PaperChange
        paper = self._library.paper(request)
        change = PaperChange(paper.source)
        paper.references.remove(change, request["file"], request["at"], request["key"])
        return self._library.done(self._opened().library, change.write())


def from_screen(text: str, place: int) -> int:
    """The screen counts some letters, such as an emoji, as two."""
    return place if text.isascii() else len(text.encode("utf-16-le", "surrogatepass")[:2 * place].decode("utf-16-le", "ignore"))


def to_screen(text: str, place: int) -> int:
    return place if text.isascii() else len(text[:place].encode("utf-16-le", "surrogatepass")) // 2
