"""The requests of the Manuscript tab for linked numbers and graphs. They write only into the folder `generated` of a paper.

The app adds the folder of the paper to each request, because only the app knows what the user chose on this computer.
"""
import base64
import datetime
import io
import re
import unicodedata
from collections.abc import Callable, Collection
from contextlib import suppress
from dataclasses import replace
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .ids import new_id
from .paper_editor_requests import PaperEditorRequests
from .paper_records import LONGEST_NOTE, FigureLink, NumberLink, Paper, PaperFigure, PaperNumber, PaperVersion, read_decimals
from .problems import Problem
from .sheet_requests import Request
from .source_rows import Cancelled

if TYPE_CHECKING:
    from .paper_review import PaperReview
    from .paper_store import PaperStore
    from .paper_text import PaperText
    from .workspace import Workspace

NO_FOLDER = "InkScope cannot find the folder of your paper. Choose it again on the Manuscript tab."
PICTURE_DPI = 200
MOST_READY = 100


class PaperRequests:
    def __init__(self, opened: Callable[[], "Workspace"], cancelled: Cancelled) -> None:
        self._opened, self._cancelled = opened, cancelled
        self._values, self._reader = None, None
        self._ready: dict[str, tuple[str, str, str]] = {}  # Drawn for a review and not approved yet: the graph, its look and its settings
        self.operations: dict[str, Callable[[Request], Any]] = {
            "paper": self._paper,
            "look_at_paper": self._look_at_paper,
            "open_paper_zip": self._open_paper_zip,
            "link_paper": self._link_paper,
            "unlink_paper": self._unlink_paper,
            "paper_results": self._paper_results,
            "draw_paper_figure": self._draw_paper_figure,
            "paper_picture": self._paper_picture,
            "link_number": self._link_number,
            "link_figure": self._link_figure,
            "change_number_link": self._change_number_link,
            "remove_link": self._remove_link,
            "approve_paper": self._approve_paper,
            "go_back_in_paper": self._go_back,
            "use_own_files": self._use_own_files,
            "write_paper_files": self._write_paper_files,
            "save_paper_files": self._save_paper_files,
        } | PaperEditorRequests(opened, self).operations

    # What the screen shows

    def _paper(self, request: Request) -> dict[str, Any]:
        from .paper_files import GeneratedFolder
        workspace = self._opened()
        store = workspace.paper
        paper = store.paper
        answer = {"source": paper.source, "main": paper.main, "zip_name": paper.zip_name, "problem": store.problem, "title": "", "files": [], "loads": None, "review": None}
        if not paper.source:
            return answer
        text, folder = None, None
        try:
            text = self.text(store, request)
            folder = GeneratedFolder(self._base(store, request))
            answer |= {"title": text.title, "files": list(text.files), "loads": text.loads and {"file": text.loads[0], "line": text.loads[1]}}
        except (Problem, OSError) as error:
            answer["problem"] = str(error) if isinstance(error, Problem) else NO_FOLDER
        return answer | {"review": self._review(workspace).describe(text, folder)}

    def root(self, store: "PaperStore", request: Request) -> Path:
        folder = store.copy_folder if store.paper.source == "copy" else Path(request["folder"]) if request.get("folder") else None
        if folder is None or not folder.is_dir():
            raise Problem(NO_FOLDER)
        return folder

    def _base(self, store: "PaperStore", request: Request) -> Path:
        """The folder of the main file. LaTeX starts there, so `generated` stands beside it."""
        return (self.root(store, request) / store.paper.main).parent

    def text(self, store: "PaperStore", request: Request) -> "PaperText":
        from .paper_text import PaperText
        return PaperText(self._read(self.root(store, request)), store.paper.main)

    def _read(self, folder: Path) -> dict[str, Any]:
        from .paper_text import PaperReader
        self._reader = self._reader or PaperReader()
        return self._reader.read(folder)

    def _review(self, workspace: "Workspace") -> "PaperReview":
        from .paper_review import PaperReview
        from .paper_values import PaperValues
        self._values = self._values or PaperValues()
        return PaperReview(workspace, self._values, self._cancelled)

    def _paper_results(self, request: Request) -> dict[str, Any]:
        """Every result of a report for the window where a number is linked"""
        from .latex_names import free_name
        from .paper_review import decimal_choices
        from .paper_values import PaperValues
        workspace = self._opened()
        self._values = self._values or PaperValues()
        found = self._values.results(workspace, request["report"], self._cancelled)
        linked = {link.result: link.name for link in workspace.paper.paper.numbers if link.report == request["report"]}
        names = {link.name for link in workspace.paper.paper.numbers}
        return {"problem": found.problem, "results": [
            {
                "key": result.key, "name": result.name, "unit": result.unit, "digits": result.digits, "decimals": result.decimals, "texts": decimal_choices(result.key, result.value),
                "is_p": result.is_p, "is_whole": result.is_whole, "linked": linked.get(result.key, ""), "short": free_name(result.short, names),
            }
            for result in found.results.values()
        ]}

    def _draw_paper_figure(self, request: Request) -> dict[str, Any]:
        """Draws a graph for the paper and keeps it until it is approved. The answer has the same picture for the screen, and the name of its file."""
        from .final_figure import Look, picture, vector_file
        from .paper_values import PaperValues
        workspace = self._opened()
        self._values = self._values or PaperValues()
        now = self._values.figure(workspace, request["figure"], self._cancelled)
        out = io.BytesIO()
        picture(now.drawn, request["marks"], Look(PICTURE_DPI))[0].save(out, "PNG")
        file = workspace.paper.add_figure(vector_file(now.drawn, request["marks"], Look(), "pdf"), out.getvalue())
        self._ready[file] = (request["figure"], now.look, now.settings)
        while len(self._ready) > MOST_READY:
            self._ready.pop(next(iter(self._ready)))
        links = workspace.paper.paper.figures
        name = next((link.name for link in links if link.figure == request["figure"]), "") or _file_name(now.drawn.name, {link.name for link in links})
        return {"file": file, "name": name, "picture": base64.b64encode(out.getvalue()).decode()}

    def _paper_picture(self, request: Request) -> dict[str, Any]:
        return {"picture": base64.b64encode(self._opened().paper.figure(request["file"], ".png")).decode()}

    # Linking the paper itself

    def _look_at_paper(self, request: Request) -> dict[str, Any]:
        from .paper_text import PaperReader, describe_folder
        return describe_folder(Path(request["folder"]), PaperReader())

    def _open_paper_zip(self, request: Request) -> dict[str, Any]:
        """Unpacks the file beside the paper of the project. Nothing is used before `link_paper`."""
        from .paper_text import PaperReader, describe_folder
        from .paper_zip import unpack
        store = self._opened().paper
        unpack(Path(request["path"]), store.new_copy(), self._cancelled)
        return describe_folder(store.waiting_copy, PaperReader())

    def _link_paper(self, request: Request) -> dict[str, Any]:
        """Starts to use a folder, or the ZIP file that was unpacked last. Links of an earlier time are still there."""
        workspace = self._opened()
        store, source = workspace.paper, request["source"]
        from .paper_text import PaperReader, main_files
        folder = store.waiting_copy if source == "copy" else Path(request["folder"])
        files = PaperReader().read(folder)
        if request["main"] not in main_files(files):
            raise Problem("This file is not in the folder any more. Choose your paper again.")
        before = {}
        if source == "copy":
            if store.paper.source == "copy" and store.copy_folder.is_dir():
                before = self._read(store.copy_folder)
            store.use_waiting_copy()
        self.start(workspace, request)
        return self.done() | {"changed": [name for name, text in files.items() if before and (name not in before or before[name].text != text.text)]}

    def start(self, workspace: "Workspace", request: Request) -> None:
        """Saves which paper belongs to the project, and writes its files."""
        store = workspace.paper
        store.save(replace(store.paper, source=request["source"], main=request["main"], zip_name=request.get("zip_name", "")))
        with suppress(Problem):  # If someone changed the file, the screen asks what to do with it.
            self._publish(workspace, request, store.paper)

    def _unlink_paper(self, _: Request) -> dict[str, Any]:
        """The files of the paper stay as they are, and a later link finds all numbers again."""
        store = self._opened().paper
        store.save(replace(store.paper, source=""))
        return self.done()

    def done(self) -> dict[str, Any]:
        return {"project": self._opened().describe(), "note": ""}

    # Linking numbers and graphs

    def _link_number(self, request: Request) -> dict[str, Any]:
        from .paper_results import written
        workspace = self._opened()
        store = workspace.paper
        self._check_name(store, request, request["name"])
        review = self._ready_to_write(workspace, request)
        found = self._values.results(workspace, request["report"], self._cancelled)
        result = found.results.get(request["result"])
        if result is None:
            raise Problem(found.problem or "The report does not give this result any more.")
        if any((link.report, link.result) == (request["report"], request["result"]) for link in store.paper.numbers):
            raise Problem("This number is linked already.")
        decimals = 0 if result.is_whole else read_decimals(request["decimals"])
        link = NumberLink(new_id(), request["name"], request["report"], result.key, decimals)
        table = workspace.analysis(link.report).settings.table
        waits = bool(store.paper.versions) and review.waits_for(table)
        paper = replace(store.paper, numbers=(*store.paper.numbers, link), removed=tuple(name for name in store.paper.removed if name != link.name))
        if not waits:
            number = PaperNumber(link.id, result.value, decimals, written(result.key, result.value, decimals), result.name, review.report_settings(link))
            paper = self._with_new(workspace, paper, [table], numbers=(number,))
        self._publish(workspace, request, paper)
        return self.done() | {"link": link.id, "waits": waits}

    def _link_figure(self, request: Request) -> dict[str, Any]:
        """`file` comes from `draw_paper_figure`."""
        workspace = self._opened()
        store = workspace.paper
        review = self._ready_to_write(workspace, request)
        now = self._values.figure(workspace, request["figure"], self._cancelled)
        if any(link.figure == request["figure"] for link in store.paper.figures):
            raise Problem("This graph is linked already.")
        link = FigureLink(new_id(), _file_name(now.drawn.name, {link.name for link in store.paper.figures}), request["figure"])
        waits = bool(store.paper.versions) and any(review.waits_for(table) for table in now.columns)
        paper = replace(store.paper, figures=(*store.paper.figures, link))
        if not waits:
            paper = self._with_new(workspace, paper, list(now.columns), figures=(self._drawn_figure(link, request["file"], now.look),))
        self._publish(workspace, request, paper)
        return self.done() | {"link": link.id, "name": link.name, "waits": waits}

    def _drawn_figure(self, link: FigureLink, file: str, look: str) -> PaperFigure:
        drawn = self._ready.get(file)
        if drawn is None or drawn[:2] != (link.figure, look):
            raise Problem("This graph changed in the meantime. Look at it again.")
        return PaperFigure(link.id, look, drawn[2], file)

    def _with_new(self, workspace: "Workspace", paper: Paper, tables: list[str], numbers: tuple[PaperNumber, ...] = (), figures: tuple[PaperFigure, ...] = ()) -> Paper:
        """A new link goes into the version that is in the paper now, because nothing else changes. The first one makes version 1."""
        now = paper.now or PaperVersion(1, _now(), "", 0, 0, 0, (), (), {})
        now = replace(now, numbers=(*now.numbers, *numbers), figures=(*now.figures, *figures), tables=now.tables | self._states(workspace, tables))
        return replace(paper, versions=(*paper.versions[:-1], now))

    def _states(self, workspace: "Workspace", tables: Collection[str]) -> dict[str, str]:
        """The saved state of these sheets. The project is saved first, so the paper never knows more than the project."""
        if workspace.unsaved:
            workspace.save()
        return {table.id: workspace.paper.keep_table(table) for table in workspace.project.state.tables if table.id in tables}

    def _check_name(self, store: "PaperStore", request: Request, name: str, own: str = "") -> None:
        from .latex_names import problem_with_name
        others = {link.name for link in store.paper.numbers if link.id != own}
        if problem := problem_with_name(name, others, self.text(store, request).defined()):
            raise Problem(problem)

    def _change_number_link(self, request: Request) -> dict[str, Any]:
        """A new name only while the text does not use the old one. Other decimals wait for an approval, like every change."""
        workspace = self._opened()
        store = workspace.paper
        link = store.paper.number(request["link"])
        changed = replace(link, name=request.get("name", link.name), decimals=read_decimals(request.get("decimals", link.decimals)))
        if changed.name != link.name:
            self._check_name(store, request, changed.name, link.id)
            self._refuse_if_used(store, request, link)
        paper = replace(store.paper, numbers=tuple(changed if one.id == link.id else one for one in store.paper.numbers))
        if changed.name == link.name:
            store.save(paper)
        else:
            self._ready_to_write(workspace, request)
            self._publish(workspace, request, paper)
        return self.done()

    def _refuse_if_used(self, store: "PaperStore", request: Request, link: NumberLink) -> None:
        if used := self.text(store, request).first_use({link.name}).get(link.name):
            raise Problem(f"\\{link.name} is still in {used[0]}, line {used[1]}. Take it out of your text first, or the paper will not compile.")

    def _remove_link(self, request: Request) -> dict[str, Any]:
        """Takes a number or a graph out of the file, if the text does not use it. Older versions still know its value."""
        from .paper_files import FIGURES, GeneratedFolder
        workspace = self._opened()
        store = workspace.paper
        paper, text = store.paper, self.text(store, request)
        self._ready_to_write(workspace, request)
        if figure := next((link for link in paper.figures if link.id == request["link"]), None):
            if used := text.pictures([figure.name])[figure.name]:
                raise Problem(f"{figure.name}.pdf is still in {used[0][0]}, line {used[0][1]}. Take it out of your text first, or the paper will not compile.")
            self._publish(workspace, request, replace(paper, figures=tuple(link for link in paper.figures if link is not figure)))
            GeneratedFolder(self._base(store, request)).remove(f"{FIGURES}/{figure.name}.pdf", paper.written)
            return self.done()
        number = paper.number(request["link"])
        self._refuse_if_used(store, request, number)
        self._publish(workspace, request, replace(paper, numbers=tuple(link for link in paper.numbers if link is not number), removed=(*paper.removed, number.name)[-500:]))
        return self.done()

    # Writing

    def _ready_to_write(self, workspace: "Workspace", request: Request) -> "PaperReview":
        """Refuses early if the author must first decide about a changed file."""
        from .paper_files import GENERATED, GeneratedFolder
        review = self._review(workspace)
        if not review.paper.source:
            raise Problem("Link your paper first.")
        if changed := GeneratedFolder(self._base(workspace.paper, request)).changed(review.contents(), review.paper.written):
            raise Problem(f"“{GENERATED}/{changed[0]}” was changed outside InkScope. Decide on the Manuscript tab what happens to it first.")
        return review

    def _publish(self, workspace: "Workspace", request: Request, paper: Paper) -> None:
        """Saves the paper in the project, then writes its files. After a crash between both, the files can be written again."""
        from .paper_files import GENERATED, GeneratedFolder, file_mark
        store = workspace.paper
        folder = GeneratedFolder(self._base(store, request))
        files = store.contents(paper)
        if changed := folder.changed(files, paper.written):
            store.save(replace(store.paper, source=paper.source, main=paper.main))
            raise Problem(f"“{GENERATED}/{changed[0]}” was changed outside InkScope. Nothing was written.")
        store.save(paper.with_written([file_mark(name, data) for name, data in files.items()]))
        folder.write(files, store.paper.written)

    def _approve_paper(self, request: Request) -> dict[str, Any]:
        """Takes the chosen changes into the paper, but only if they are still exactly what the author saw."""
        from .paper_files import GeneratedFolder
        workspace = self._opened()
        store = workspace.paper
        review, paper, picked = self._ready_to_write(workspace, request), store.paper, set(request["causes"])
        text = self.text(store, request)
        shown = review.describe(text, GeneratedFolder(self._base(store, request)))
        if shown["seen"] != request["seen"]:
            raise Problem("Your data or your paper changed while you looked at this. Look at the changes again, then approve them.")
        waiting = {cause["id"] for cause in shown["causes"]}
        if not picked or not picked <= waiting:
            raise Problem("Choose what goes into the paper.")
        tests = {test["link"] for test in shown["tests"] if test["cause"] in picked}
        if any(tests & set(place["read_again"]) and place["key"] not in request["read"] for place in shown["places"]):
            raise Problem("Read the marked sentences again first, and tick them.")
        numbers = [number for link in paper.numbers if (number := review.new_number(link, picked))]
        old = paper.now
        files, figures = {one["link"]: one["file"] for one in request["figures"]}, []
        for link in paper.figures:
            if review.figure_goes_in(link, picked):
                figures.append(self._drawn_figure(link, files.get(link.id, ""), review.figures[link.id].look))
            else:
                figures += [figure for figure in old.figures if figure.link == link.id]
        if {(one.link, one.text) for one in numbers} == {(one.link, one.text) for one in old.numbers} and figures == list(old.figures):
            raise Problem("These changes alone change nothing in the paper. Choose the other changes too.")
        before = {*old.numbers, *old.figures}
        version = PaperVersion(
            old.number + 1, _now(), _note(request["note"]), 0, sum(one not in before for one in numbers), sum(one not in before for one in figures),
            tuple(numbers), tuple(figures), old.tables | self._states(workspace, picked),
        )
        self._publish(workspace, request, replace(paper, versions=(*paper.versions, version)))
        return self.done() | {"version": version.number}

    def _go_back(self, request: Request) -> dict[str, Any]:
        """Makes a new version with the numbers and figures of an older one. Links that are newer than it keep what they have."""
        workspace = self._opened()
        paper = workspace.paper.paper
        self._ready_to_write(workspace, request)
        wanted, now = paper.version(request["version"]), paper.now
        if wanted.number == now.number:
            raise Problem("This version is in the paper already.")
        numbers = {one.link: one for one in now.numbers} | {one.link: one for one in wanted.numbers}
        figures = {one.link: one for one in now.figures} | {one.link: one for one in wanted.figures}
        linked_numbers, linked_figures = ({link.id for link in links} for links in (paper.numbers, paper.figures))
        new_numbers, new_figures = (tuple(one for one in found.values() if one.link in links) for found, links in ((numbers, linked_numbers), (figures, linked_figures)))
        before = {*now.numbers, *now.figures}
        version = PaperVersion(
            now.number + 1, _now(), "", wanted.number, sum(one not in before for one in new_numbers), sum(one not in before for one in new_figures),
            new_numbers, new_figures, now.tables | wanted.tables,
        )
        self._publish(workspace, request, replace(paper, versions=(*paper.versions, version)))
        return self.done() | {"version": version.number}

    def _use_own_files(self, request: Request) -> dict[str, Any]:
        """The author decided for InkScope. Each changed file stays in the folder under another name."""
        from .paper_files import GeneratedFolder
        workspace = self._opened()
        store = workspace.paper
        folder = GeneratedFolder(self._base(store, request))
        kept = [folder.set_aside(name) for name in folder.changed(store.contents(store.paper), store.paper.written)]
        self._publish(workspace, request, store.paper)
        return self.done() | {"kept": kept}

    def _write_paper_files(self, request: Request) -> dict[str, Any]:
        """Writes files again that are missing or older than the version in the paper."""
        workspace = self._opened()
        self._ready_to_write(workspace, request)
        self._publish(workspace, request, workspace.paper.paper)
        return self.done()

    def _save_paper_files(self, request: Request) -> dict[str, Any]:
        """Writes the folder `generated` into another folder, to upload it to Overleaf."""
        from .paper_files import GeneratedFolder
        store = self._opened().paper
        target = GeneratedFolder(Path(request["path"]))
        files = store.contents(store.paper)
        if target.changed(files, store.paper.written):
            raise Problem("There is already a folder “generated” with other files in it. Choose another folder.")
        target.write(files, store.paper.written)
        return {"files": len(files)}


def _now() -> str:
    return datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")


def _note(text: str) -> str:
    note = " ".join(text.split())
    if len(note) > LONGEST_NOTE:
        raise Problem(f"A note can have at most {LONGEST_NOTE} letters.")
    return note


def _file_name(name: str, others: Collection[str]) -> str:
    """“strength-of-two-batches”: small letters, digits and hyphens work in LaTeX and on every computer."""
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    start = "-".join(re.findall(r"[a-z0-9]+", plain))[:50].strip("-") or "figure"
    return next(free for number in range(1, 10_000) if (free := start if number == 1 else f"{start}-{number}") not in others)
