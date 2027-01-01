"""Compares the paper with the data: what every linked number is in the paper, what it is now, and where it stands in the text.

This changes nothing. `paper_requests.py` writes only after the author approved exactly what this showed.
"""
from collections.abc import Collection
from dataclasses import asdict
from typing import Any

from .group_marks import SURE
from .latex_names import TAKEN
from .paper_changes import SheetChanges, sheet_changes, used_columns
from .paper_files import RESULTS, GeneratedFolder, changed_lines, file_mark, results_text
from .paper_records import FigureLink, NumberLink, Paper, PaperFigure, PaperNumber
from .paper_results import Result, difference, is_p, is_whole, row_of, written
from .paper_store import PaperStore, fingerprint
from .paper_text import PaperText, Place
from .paper_values import FigureNow, PaperValues
from .problems import Problem
from .source_rows import Cancelled
from .workspace import Workspace

DECIMALS = "decimals"  # The change that waits if only the way to write a number is different
USUAL_LIMITS = {"0.05", "0.01", "0.001"}
MOST_DECIMAL_CHOICES = 11


class PaperReview:
    def __init__(self, workspace: Workspace, values: PaperValues, cancelled: Cancelled) -> None:
        self._workspace, self._values, self._cancelled = workspace, values, cancelled
        self.store: PaperStore = workspace.paper
        self.paper: Paper = self.store.paper
        self._old_numbers = {number.link: number for number in self.paper.now.numbers} if self.paper.now else {}
        self._old_figures = {figure.link: figure for figure in self.paper.now.figures} if self.paper.now else {}
        self.results: dict[str, Result] = {}  # Of the links that have a value now
        self.figures: dict[str, FigureNow] = {}
        self._problems: dict[str, str] = {}
        for link in self.paper.numbers:
            self._try(link.id, lambda link=link: self.results.__setitem__(link.id, self._result(link)))
        for link in self.paper.figures:
            self._try(link.id, lambda link=link: self.figures.__setitem__(link.id, values.figure(workspace, link.figure, cancelled)))
        self._changes = self._sheet_changes()

    def _try(self, link: str, work: Any) -> None:
        try:
            work()
        except Problem as problem:
            self._problems[link] = str(problem)

    def _result(self, link: NumberLink) -> Result:
        found = self._values.results(self._workspace, link.report, self._cancelled)
        if link.result not in found.results:
            raise Problem(found.problem or "The report does not give this result any more.")
        return found.results[link.result]

    def _sheet_changes(self) -> dict[str, SheetChanges]:
        """For each sheet what changed in the columns that the paper uses"""
        columns: dict[str, set[str]] = {}
        for link in self.paper.numbers:
            if link.id in self.results:
                settings = self._workspace.analysis(link.report).settings
                columns.setdefault(settings.table, set()).update(used_columns(self._workspace.sheet(settings.table), settings))
        for figure in self.figures.values():
            for table, used in figure.columns.items():
                columns.setdefault(table, set()).update(used)
        states = self.paper.now.tables if self.paper.now else {}
        found = {}
        for table, used in columns.items():
            old = self.store.old_table(table, states[table]) if table in states else None
            found[table] = sheet_changes(old, self._workspace.sheet(table), used) if old else SheetChanges()
        return found

    def number_causes(self, link: NumberLink) -> list[str]:
        """The changes that give this number another text"""
        old, now = self._old_numbers.get(link.id), self.results.get(link.id)
        causes = []
        if now:
            table = self._workspace.analysis(link.report).settings.table
            if not old or written(link.result, now.value, old.decimals) != old.text or written(link.result, now.value, link.decimals) != written(link.result, old.value, link.decimals):
                causes.append(table)
        if old and not is_whole(link.result) and link.decimals != old.decimals:
            causes.append(DECIMALS)
        return causes

    def figure_causes(self, link: FigureLink) -> list[str]:
        """The sheets that changed the figure. If only its look is different, the first sheet stands for it."""
        old, now = self._old_figures.get(link.id), self.figures.get(link.id)
        if not now or (old and old.look == now.look):
            return []
        return [table for table, used in now.columns.items() if self._changes[table].columns & used] or list(now.columns)[:1]

    def waits_for(self, table: str) -> bool:
        return any(table in self.number_causes(link) for link in self.paper.numbers) or any(table in self.figure_causes(link) for link in self.paper.figures)

    def new_number(self, link: NumberLink, picked: Collection[str]) -> PaperNumber | None:
        """The number as it will be in the paper after these changes"""
        old, now = self._old_numbers.get(link.id), self.results.get(link.id)
        causes = self.number_causes(link)
        new_data, new_decimals = bool(set(causes) & (set(picked) - {DECIMALS})), DECIMALS in causes and DECIMALS in picked
        if new_data:
            decimals = link.decimals if new_decimals or not old else old.decimals
            return PaperNumber(link.id, now.value, decimals, written(link.result, now.value, decimals), now.name, self.report_settings(link))
        if old and new_decimals:
            return PaperNumber(link.id, old.value, link.decimals, written(link.result, old.value, link.decimals), old.what, old.settings)
        return old

    def figure_goes_in(self, link: FigureLink, picked: Collection[str]) -> bool:
        """Only if all changes in it were chosen, so nothing comes into the paper unseen."""
        causes = self.figure_causes(link)
        return bool(causes) and set(causes) <= set(picked)

    def report_settings(self, link: NumberLink) -> str:
        return fingerprint(asdict(self._workspace.analysis(link.report).settings))

    def describe(self, text: PaperText | None, folder: GeneratedFolder | None) -> dict[str, Any]:
        """Everything that the Manuscript tab shows. `text` and `folder` are None if the folder of the paper is not there."""
        names = {link.name for link in self.paper.numbers}
        places = text.places(names | (set(self.paper.removed) - names)) if text else []
        claims = self._claims()
        pictures = text.pictures([link.name for link in self.paper.figures]) if text else {}
        causes = self._causes()
        version = self.paper.now
        answer = {
            "version": version.number if version else 0,
            "numbers": [self._number(link, places) for link in self.paper.numbers],
            "figures": [self._figure(link, pictures.get(link.name, [])) for link in self.paper.figures],
            "causes": causes,
            "tests": list(claims.values()),
            "places": [
                {"key": place.key, "kind": place.kind, "file": place.file, "line": place.line, "pieces": list(place.pieces), "read_again": [link for link in claims if self._depends_on(place, link)]}
                for place in places
            ],
            "typed": self._typed(text) if text else [],
            "unknown": [{"name": name, "file": file, "line": line} for name, (file, line) in (text.first_use(set(self.paper.removed) - names) if text else {}).items()],
            "versions": [
                {
                    "number": one.number, "saved": one.saved, "note": one.note, "back_to": one.back_to, "numbers_changed": one.numbers_changed, "figures_changed": one.figures_changed,
                    "numbers": {number.link: number.text for number in one.numbers}, "figures": {figure.link: figure.file for figure in one.figures},
                }
                for one in self.paper.versions
            ],
            "file_text": results_text(self.paper, version),
            "taken": sorted(TAKEN | (text.defined() if text else set())),
            **(self._files(folder) if folder else {"changed_files": [], "missing_files": []}),
        }
        return answer | {"seen": fingerprint(answer)}

    def _number(self, link: NumberLink, places: list[Place]) -> dict[str, Any]:
        old, now = self._old_numbers.get(link.id), self.results.get(link.id)
        before = old.text if old else ""
        causes = self.number_causes(link)

        def after(*picked: str) -> dict[str, str]:
            new = self.new_number(link, picked)
            return {"text": new.text if new else "", "difference": difference(link.result, before, new.text) if new else ""}

        data = [cause for cause in causes if cause != DECIMALS]
        value = now.value if now else old.value if old else None
        return {
            "id": link.id, "name": link.name, "what": now.name if now else old.what if old else link.result, "report": link.report, "decimals": link.decimals,
            "digits": now.digits if now else "", "unit": now.unit if now else "", "is_p": is_p(link.result), "is_whole": is_whole(link.result),
            "old": before, "now": written(link.result, now.value, link.decimals) if now else "", "causes": causes, "problem": self._problems.get(link.id, ""),
            "after": {"data": after(*data), "decimals": after(DECIMALS), "both": after(*causes)},
            "texts": [] if value is None else decimal_choices(link.result, value),
            "places": sum(link.name in place.names for place in places),
        }

    def _figure(self, link: FigureLink, pictures: list[tuple[str, int]]) -> dict[str, Any]:
        old = self._old_figures.get(link.id)
        return {
            "id": link.id, "name": link.name, "figure": link.figure, "file": old.file if old else "", "causes": self.figure_causes(link), "problem": self._problems.get(link.id, ""),
            "places": [{"file": file, "line": line} for file, line in pictures],
        }

    def _causes(self) -> list[dict[str, Any]]:
        """What waits: one entry for each sheet, and one for other decimals"""
        numbers = {link.id: self.number_causes(link) for link in self.paper.numbers}
        figures = {link.id: self.figure_causes(link) for link in self.paper.figures}
        found = []
        for table in self._workspace.describe()["tables"]:
            its_numbers, its_figures = ([link for link, causes in some.items() if table["id"] in causes] for some in (numbers, figures))
            if its_numbers or its_figures:
                changes = self._changes.get(table["id"], SheetChanges())
                notes = [*changes.notes, *self._other_settings(its_numbers, its_figures)]
                found.append({"id": table["id"], "name": table["name"], "cells": changes.cells, "more": changes.more, "notes": notes, "numbers": its_numbers, "figures": its_figures})
        if its_numbers := [link for link, causes in numbers.items() if DECIMALS in causes]:
            cells = [{"place": f"\\{link.name}", "old": str(self._old_numbers[link.id].decimals), "new": str(link.decimals), "row": 0, "column": ""} for link in self.paper.numbers if link.id in its_numbers]
            found.append({"id": DECIMALS, "name": "Decimals", "cells": cells[:6], "more": max(0, len(cells) - 6), "notes": [], "numbers": its_numbers, "figures": []})
        return found

    def _other_settings(self, numbers: list[str], figures: list[str]) -> list[str]:
        """The reports and graphs that changed themselves, not only their data"""
        notes = []
        for link in self.paper.numbers:
            old = self._old_numbers.get(link.id)
            if link.id in numbers and old and old.settings != self.report_settings(link):
                notes.append(f"The report “{self._workspace.analysis(link.report).name}” has other settings now.")
            elif link.id in numbers and not old:
                notes.append(f"\\{link.name} is new.")
        for link in self.paper.figures:
            old: PaperFigure | None = self._old_figures.get(link.id)
            if link.id in figures and old and old.settings != self.figures[link.id].settings:
                notes.append(f"The graph “{self.figures[link.id].drawn.name}” has other settings now.")
            elif link.id in figures and not old:
                notes.append(f"{link.name}.pdf is new.")
        return list(dict.fromkeys(notes))

    def _claims(self) -> dict[str, dict[str, Any]]:
        """The tests that say something else now, because p crossed the usual limit"""
        found = {}
        for link in self.paper.numbers:
            old, now = self._old_numbers.get(link.id), self.results.get(link.id)
            if is_p(link.result) and old and now and (old.value < SURE) != (now.value < SURE):
                table = self._workspace.analysis(link.report).settings.table
                found[link.id] = {"link": link.id, "cause": table, "old": written(link.result, old.value, old.decimals), "now": written(link.result, now.value, old.decimals), "sure": now.value < SURE}
        return found

    def _depends_on(self, place: Place, test: str) -> bool:
        """A passage with this p value, or a sentence that compares the same groups"""
        link = self.paper.number(test)
        if place.kind == "Table row":
            return False
        if link.name in place.names:
            return True
        groups = self._groups_of(link)
        return place.kind == "Sentence" and len({self._group(other, link) for other in self.paper.numbers if other.name in place.names} & groups) > 1

    def _groups_of(self, link: NumberLink) -> set[str]:
        """The groups that a test compares"""
        results = self._values.results(self._workspace, link.report, self._cancelled).results
        keys = {row for table, row in map(row_of, results) if table == "numbers"}
        table, row = row_of(link.result)
        return {key for a in keys for b in keys if f"{a} {b}" == row for key in (a, b)} if table == "pairs" else keys

    def _group(self, other: NumberLink, test: NumberLink) -> str:
        """The group that a number describes, if it is a group of the same column as in the test"""
        table, row = row_of(other.result)
        if table != "numbers" or other.id not in self.results:
            return ""
        its, tested = (self._workspace.analysis(link.report).settings for link in (other, test))
        return row if (its.table, its.group) == (tested.table, tested.group) and (not its.group or its.ys == tested.ys) else ""

    def _typed(self, text: PaperText) -> list[dict[str, Any]]:
        """Numbers in the text that look like a linked number of this or an older version"""
        known: dict[str, NumberLink] = {}
        for version in self.paper.versions:  # Newer ones win.
            for number in version.numbers:
                link = next((link for link in self.paper.numbers if link.id == number.link), None)
                plain = number.text.removeprefix("= ").replace("−", "-")
                if link and "." in plain and not plain.startswith("<") and sum(letter.isdigit() for letter in plain) >= 3 and plain not in USUAL_LIMITS:
                    known[plain.removeprefix("-")] = link
        return [
            {"number": number, "file": file, "line": line, "words": words, "link": known[number].id}
            for number, file, line, words in text.typed(known)[:50]
        ]

    def _files(self, folder: GeneratedFolder) -> dict[str, Any]:
        """Files that someone changed, and files that are not there or older than the version in the paper"""
        ours = self.contents()
        changed = folder.changed(ours, self.paper.written)
        data = {name: folder.read(name) for name in ours}
        return {
            "changed_files": [{"file": name, "lines": changed_lines(self.paper, ours[name].decode(), data[name]) if name == RESULTS else []} for name in changed],
            "missing_files": [name for name in ours if name not in changed and (data[name] is None or file_mark(name, data[name]) != file_mark(name, ours[name]))],
        }

    def contents(self) -> dict[str, bytes]:
        return self.store.contents(self.paper)


def decimal_choices(key: str, value: float) -> list[str]:
    """The number with 0, 1, 2 and more decimals"""
    return [written(key, value, decimals) for decimals in range(1 if is_whole(key) else MOST_DECIMAL_CHOICES)]
