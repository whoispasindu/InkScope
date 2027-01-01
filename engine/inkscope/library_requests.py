"""The requests of the Library tab. They change the references of the project. The text of a paper changes only in `library_citing.py` and when a cited item changes."""
from collections.abc import Callable, Mapping
from dataclasses import replace
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .problems import Problem
from .sheet_requests import Request

if TYPE_CHECKING:
    from .library_records import Library, LibraryItem
    from .paper_change import PaperChange, PaperEdit
    from .paper_references import PaperReferences
    from .paper_requests import PaperRequests
    from .paper_source import PaperSource
    from .paper_text import PaperText
    from .workspace import Workspace

MOST_KEPT_FILES = 20


class CitedPaper:
    """The paper of the project at this moment: its text, its .bib files, and where each key is cited"""

    def __init__(self, source: "PaperSource", text: "PaperText", references: "PaperReferences", values: Mapping[str, str]) -> None:
        from .paper_citations import places_by_key
        self.source, self.text, self.references, self.values = source, text, references, values
        self.places = places_by_key(text, values)

    @property
    def counts(self) -> dict[str, int]:
        return {key: len(places) for key, places in self.places.items()}


class LibraryRequests:
    def __init__(self, opened: Callable[[], "Workspace"], papers: "PaperRequests") -> None:
        from .library_citing import CitingRequests
        self._opened, self._papers = opened, papers
        self._files: dict[str, Any] = {}  # The .bib files that were read, by their marks
        self._rows: dict[str, tuple[Any, dict[str, Any]]] = {}
        self.operations: dict[str, Callable[[Request], Any]] = {
            "library": self._library,
            "library_item": self._library_item,
            "check_item": self._check_item,
            "save_item": self._save_item,
            "change_items": self._change_items,
            "delete_items": self._delete_items,
            "save_collection": self._save_collection,
            "remove_collection": self._remove_collection,
            "review_import": self._review_import,
            "import_references": self._import_references,
            "save_references": self._save_references,
        } | CitingRequests(opened, self).operations

    # Used by the requests for citing too

    def paper(self, request: Request) -> CitedPaper:
        """Refuses if no paper is linked, or if it cannot be read."""
        from .paper_references import PaperReferences
        from .paper_source import open_source
        store = self._opened().paper
        source, text = open_source(store, request.get("folder")), self._papers.text(store, request)
        references = PaperReferences(source, text, self._files)
        while len(self._files) > MOST_KEPT_FILES:
            self._files.pop(next(iter(self._files)))
        texts = {number.link: number.text for number in store.paper.now.numbers} if store.paper.now else {}
        return CitedPaper(source, text, references, {link.name: texts.get(link.id, "…") for link in store.paper.numbers})

    def paper_or_none(self, request: Request) -> CitedPaper | None:
        return self.paper(request) if self._opened().paper.paper.source else None

    def library_with(self, paper: CitedPaper | None) -> "Library":
        """The library, after it took the entries that were in the paper before"""
        from .library_import import take_from_paper
        workspace = self._opened()
        if paper:
            workspace.take_library(take_from_paper(workspace.library, [entry for _, entry in paper.references.entries()], paper.places.keys()))
        return workspace.library

    def done(self, library: "Library | None" = None, written: "tuple[PaperEdit, ...]" = (), note: str = "", **more: Any) -> dict[str, Any]:
        workspace = self._opened()
        if library is not None:
            workspace.change_library(library, written)
        return {"project": workspace.describe(), "note": note, "wrote": [edit.file for edit in written], **more}

    # What the screen shows

    def _library(self, request: Request) -> dict[str, Any]:
        from .paper_references import repairs
        paper, problem = None, ""
        try:
            paper = self.paper_or_none(request)
        except (Problem, OSError) as error:  # The library works without the paper.
            problem = str(error) if isinstance(error, Problem) else "InkScope cannot read the folder of your paper."
        library = self.library_with(paper)
        return {
            "stamp": library.stamp, "project": self._opened().describe(), "problem": problem, "has_paper": paper is not None, "file": paper.references.file if paper else "",
            "items": [self._row(item) for item in library.items], "collections": [{"id": one.id, "name": one.name} for one in library.collections],
            "places": [place for places in paper.places.values() for place in places] if paper else [],
            "repairs": repairs(paper.references, paper.places, library.by_key) if paper else [],
            "imports": [{"name": one.name, "at": one.at} for one in library.imports],
        }

    def _row(self, item: "LibraryItem") -> dict[str, Any]:
        from .library_items import describe
        known = self._rows.get(item.id)
        if known is None or known[0] is not item:
            known = self._rows[item.id] = (item, describe(item))
        return known[1]

    def _library_item(self, request: Request) -> dict[str, Any]:
        from .library_items import bibtex_of, form_of, printed
        item, paper = self._opened().library.item(request["item"]), self.paper_or_none(request)
        there = paper.references.entry(item.key) if paper else None
        entry = paper.references.files[there[0]].text[there[1].start:there[1].end] if paper and there else bibtex_of(item)
        return {"id": item.id, "abstract": item.abstract, "form": form_of(item), "printed": printed(item), "entry": entry, "file": there[0] if there else ""}

    # Items

    def _edited(self, request: Request, paper: CitedPaper | None) -> tuple["LibraryItem | None", "LibraryItem", dict[str, str]]:
        """The item before and after, and what the person has to correct"""
        from .ids import new_id
        from .library_items import NEW, automatic_key, changed_item, mistakes
        library = self._opened().library
        before = library.item(request["item"]) if request["item"] else None
        taken = [item.key for item in library.items if item is not before]
        form = request["form"]
        if not form["key"].strip() and before is None:
            form = form | {"key": automatic_key(form, taken)}
        if before and paper and paper.places.get(before.key) and form["key"].strip() != before.key:
            raise Problem(f"Your paper cites {before.key}, so this key cannot change.")
        return before, changed_item(before or replace(NEW, id=new_id()), form), mistakes(form, taken, before.key if before else "")

    def _check_item(self, request: Request) -> dict[str, Any]:
        """What is wrong in the form, the key that InkScope makes, and the lines that change in refs.bib"""
        paper = self.paper_or_none(request)
        before, after, wrong = self._edited(request, paper)
        uses = len(paper.places.get(before.key, ())) if paper and before else 0
        return {"wrong": wrong, "key": after.key, "uses": uses, "lines": paper.references.lines(before, after) if paper and before and not wrong else [], "file": paper.references.file if paper else ""}

    def _save_item(self, request: Request) -> dict[str, Any]:
        from .library_items import automatic_key, refuse_mistakes
        from .reference_facts import free_key
        paper = self.paper_or_none(request)
        library = self.library_with(paper)
        before, after, wrong = self._edited(request, paper)
        if before is None:
            if not request["form"]["key"].strip() and not automatic_key(request["form"], ()):  # Without an author or a year
                wrong.pop("key", None)
                after = replace(after, key=free_key("Item", library.by_key))
            after = replace(after, collections=tuple(one.id for one in library.collections if one.id == request["collection"]))
        refuse_mistakes(wrong)
        written = self._follow(paper, [(before, after)]) if before else self._entry_if_cited(paper, after)
        return self.done(library.with_items(after) if after != before else library, written, item=after.id, key=after.key)

    def _entry_if_cited(self, paper: CitedPaper | None, item: "LibraryItem") -> "tuple[PaperEdit, ...]":
        """A new item for a key that the paper uses already. Without its entry, the citation would still be a question mark."""
        from .paper_change import PaperChange
        if paper is None or not paper.places.get(item.key) or paper.references.written_by_hand:
            return ()
        change = PaperChange(paper.source)
        paper.references.add(change, [item])
        return change.write()

    def _follow(self, paper: CitedPaper | None, changed: "list[tuple[LibraryItem, LibraryItem]]") -> "tuple[PaperEdit, ...]":
        """Makes the same changes in the entries of the paper."""
        from .paper_change import PaperChange
        if paper is None:
            return ()
        change: PaperChange = PaperChange(paper.source)
        for before, after in changed:
            paper.references.follow(change, before, after)
        return change.write()

    def _change_items(self, request: Request) -> dict[str, Any]:
        """One change of one or more items: a note, a tag, a collection, or into the Trash and back"""
        from .library_import import merged_tags
        from .library_records import clean_name
        library = self._opened().library
        items = [library.item(one) for one in request["items"]]
        what, value = request["what"], request["value"]
        if what == "trash":
            self._refuse_cited(items, request)
            new = [replace(item, trashed=True) for item in items]
        elif what == "restore":
            new = [replace(item, trashed=False) for item in items]
        elif what == "note":
            new = [replace(item, note=value) for item in items]
        elif what == "add_tag":
            name = clean_name(value)
            name = next((tag for item in library.items for tag in item.tags if tag.casefold() == name.casefold()), name)
            new = [replace(item, tags=merged_tags(item.tags, name)) for item in items]
        elif what == "remove_tag":
            new = [replace(item, tags=tuple(tag for tag in item.tags if tag != value)) for item in items]
        elif value not in {one.id for one in library.collections}:
            raise Problem("This collection is not in your library any more.")
        elif what == "add_collection":
            new = [item if value in item.collections else replace(item, collections=(*item.collections, value)) for item in items]
        else:
            new = [replace(item, collections=tuple(one for one in item.collections if one != value)) for item in items]
        return self.done(library.with_items(*new) if new != items else library)

    def _refuse_cited(self, items: "list[LibraryItem]", request: Request) -> None:
        paper = self.paper_or_none(request)
        cited = next((item for item in items if paper and paper.places.get(item.key)), None)
        if cited:
            raise Problem(f"Your paper cites {cited.key}. Remove its citations first.")

    def _delete_items(self, request: Request) -> dict[str, Any]:
        """Only what is in the Trash. An entry in refs.bib stays there."""
        from .bibtex_reader import MOST_ENTRIES
        library = self._opened().library
        items = [library.item(one) for one in request["items"]]
        if any(not item.trashed for item in items):
            raise Problem("Move this item to the Trash first.")
        self._refuse_cited(items, request)
        gone = {item.id for item in items}
        deleted = tuple(dict.fromkeys((*library.deleted, *(item.key for item in items))))[-MOST_ENTRIES:]
        return self.done(replace(library, items=tuple(item for item in library.items if item.id not in gone), deleted=deleted))

    def _save_collection(self, request: Request) -> dict[str, Any]:
        from .ids import new_id
        from .library_records import MOST_COLLECTIONS, Collection, clean_name
        library, name, chosen = self._opened().library, clean_name(request["name"]), request["collection"]
        if any(one.name.casefold() == name.casefold() and one.id != chosen for one in library.collections):
            raise Problem(f"Another collection has the name “{name}”.")
        if not chosen:
            if len(library.collections) >= MOST_COLLECTIONS:
                raise Problem(f"A library can have at most {MOST_COLLECTIONS:,} collections.")
            made = Collection(new_id(), name)
            return self.done(replace(library, collections=(*library.collections, made)), collection=made.id)
        return self.done(replace(library, collections=tuple(replace(one, name=name) if one.id == chosen else one for one in library.collections)), collection=chosen)

    def _remove_collection(self, request: Request) -> dict[str, Any]:
        """Its items stay."""
        library, gone = self._opened().library, request["collection"]
        items = tuple(replace(item, collections=tuple(one for one in item.collections if one != gone)) if gone in item.collections else item for item in library.items)
        return self.done(replace(library, items=items, collections=tuple(one for one in library.collections if one.id != gone)))

    # Files

    def _reviewed(self, request: Request, paper: CitedPaper | None) -> tuple[Any, str]:
        """The comparison of a file with the library, and the fingerprint of the file"""
        from .bibtex_reader import MOST_BYTES, read_bibtex
        from .latex_text import LatexText
        from .library_import import file_name, review_import
        from .paper_text import decoded
        from .safe_files import read_at_most
        path = Path(request["path"])
        data = read_at_most(path, MOST_BYTES)
        if data is None:
            raise Problem("This file is too large. Export a smaller part of your library.")
        text = LatexText(decoded(data)[0])
        file = self._files.get(text.stamp) or read_bibtex(text.text)
        self._files[text.stamp] = file
        if not file.entries and not file.bad:
            raise Problem("InkScope found no references in this file. Export your library as BibTeX, and choose the .bib file.")
        return review_import(self.library_with(paper), file, file_name(path.name), paper.counts if paper else {}), text.stamp

    def _review_import(self, request: Request) -> dict[str, Any]:
        paper = self.paper_or_none(request)
        review, stamp = self._reviewed(request, paper)
        return {**review.describe({entry.key for _, entry in paper.references.entries()} if paper else ()), "stamp": stamp}

    def _import_references(self, request: Request) -> dict[str, Any]:
        """Does what was chosen in the review. Only an import of the same file again can change an entry in refs.bib."""
        from .library_import import finish_import
        paper = self.paper_or_none(request)
        review, stamp = self._reviewed(request, paper)
        if stamp != request["stamp"]:
            raise Problem("This file changed in this moment. Please look at the import again.")
        done = finish_import(self._opened().library, review, request["ways"], request["left_out"], request["collection"], request["with_tags"])
        written = self._follow(paper, done.changed)
        return self.done(done.library, written, items=done.items, added=done.added, changed=len(done.changed))

    def _save_references(self, request: Request) -> dict[str, Any]:
        """Writes items into a new .bib file for another program. Private notes are not in it."""
        from .library_items import bibtex_of
        from .safe_files import replace as rename, sync_file
        library = self._opened().library
        items = [library.item(one) for one in request["items"]]
        path = Path(request["path"])
        draft = path.with_name(f".inkscope-{items[0].id}.part")
        try:
            with open(draft, "x", encoding="utf-8", newline="\n") as file:
                file.write("\n\n".join(bibtex_of(item, for_others=True) for item in items) + "\n")
            sync_file(draft)
            rename(draft, path)
        finally:
            draft.unlink(missing_ok=True)
        return {"items": len(items)}
