"""The marks of a test in a graph of groups, such as the stars above two boxes.

A graph keeps only the ID of the report. So the marks follow the test, and nobody can draw one by hand.
"""
from collections.abc import Mapping
from dataclasses import asdict, replace
from typing import Any

from .analysis_records import AnalysisRecord, AnalysisSettings
from .compare_report import compare_report, compared_groups
from .graph_axes import AxisRange
from .graph_groups import curve_keys
from .graph_records import MARK_KINDS, GraphSettings, with_styles
from .group_marks import SURE, has_mark, mark_levels
from .source_rows import Cancelled
from .worksheet import Worksheet

MM = 25.4 / 72  # Of one point
ROW = 1.45  # The height of a row of marks, in lines of text
FREE = 2.4  # mm between the data and the first row
LEAST_PLOT = 10.0
WITH_PAIRS = ("two", "pairs", "many", "again", "factors")


def report_of(settings: GraphSettings, fits: Mapping[str, AnalysisSettings]) -> tuple[str, AnalysisSettings] | None:
    """The comparison whose marks this graph shows. There is never more than one."""
    return next(((name, fits[name]) for name in settings.fits if name in fits and fits[name].kind == "compare"), None)


def marks_of(sheet: Worksheet, settings: GraphSettings, fits: Mapping[str, AnalysisSettings], places: dict[str, float], drawn: AxisRange, cancelled: Cancelled) -> dict[str, Any] | None:
    """`places` are the shown groups by their keys. Makes room above the data in `drawn`."""
    linked = report_of(settings, fits)
    if linked is None:
        return None
    name, report = linked
    found: dict[str, Any] = {"analysis": name, "settings": asdict(report), "correction": report.compare.used_correction, "problem": "", "pairs": [], "top": drawn.high}
    if not can_show(sheet, settings, report):
        return found | {"problem": "The report compares other values than this graph shows, so there are no marks."}
    if not report.compare.test:
        return found | {"problem": "No test is chosen in this report yet."}
    everything, used = compared_groups(sheet.whole(), report, cancelled)
    result = compare_report(sheet.whole(), report, everything, used, cancelled)
    if result["problem"]:
        return found | {"problem": result["problem"]}
    for pair in result["pairs"]:
        if pair["first"] is None:
            return found | {"problem": "This test compares means over several groups. There is no mark for them."}
        keys = used[pair["first"]].key, used[pair["second"]].key
        ends = [places.get(key) for key in keys]
        found["pairs"].append({"first": keys[0], "second": keys[1], "name": pair["name"], "p": pair["p"], "mark": pair["mark"], "from": ends[0], "to": ends[1], "level": None})
    shown = [pair for pair in found["pairs"] if None not in (pair["from"], pair["to"]) and _is_wanted(settings, pair, len(found["pairs"]))]
    for pair, level in zip(shown, mark_levels([(pair["from"], pair["to"]) for pair in shown]), strict=True):
        pair["level"] = level
    if shown:
        _make_room(settings, 1 + max(pair["level"] for pair in shown), drawn)
    return found


def _is_wanted(settings: GraphSettings, pair: dict[str, Any], count: int) -> bool:
    show = settings.marks.show
    if show == "chosen":
        return bool({(pair["first"], pair["second"]), (pair["second"], pair["first"])} & set(settings.marks.chosen))
    return show == "all" or (pair["p"] < SURE if show == "clear" else has_mark(pair["p"], count))


def _make_room(settings: GraphSettings, rows: int, drawn: AxisRange) -> None:
    """Makes the axis longer, so that the marks stand above every value. The screen calculates the exact margins."""
    low = drawn.positive_low if settings.y_axis.log else min(0.0, drawn.low or 0.0) if settings.kind == "column" else drawn.low
    high = drawn.high
    if low is None or high is None:
        return
    line = settings.page.size * MM
    plot = settings.page.height - 7 - 3.2 * line
    room = rows * ROW * line + FREE
    part = room / max(LEAST_PLOT, plot - room)
    drawn.add(None, high * (high / low) ** part if settings.y_axis.log else high + (high - low) * part)


def can_show(sheet: Worksheet, settings: GraphSettings, report: AnalysisSettings) -> bool:
    """True if the graph has the same values as the report"""
    if settings.kind not in MARK_KINDS or report.kind != "compare" or report.compare.question not in WITH_PAIRS or report.range != "all":
        return False
    if (settings.table, settings.group, settings.second) != (report.table, report.group, report.second):
        return False
    if settings.group:
        return settings.ys[:1] == report.ys
    return set(settings.ys) == set(report.ys) if report.same_rows else set(report.ys) <= set(settings.ys)


def graph_of_comparison(sheet: Worksheet, report: AnalysisRecord, cancelled: Cancelled) -> GraphSettings:
    """A box plot of the same groups, with the marks of the test"""
    chosen = report.settings
    settings = GraphSettings("box", chosen.table, ys=chosen.ys, group=chosen.group, second=chosen.second, fits=(report.id,))
    settings = with_styles(settings, curve_keys(sheet, settings, cancelled), sheet.rows)
    if chosen.second or not chosen.group:
        return settings
    used = {one.key for one in compared_groups(sheet.whole(), chosen, cancelled)[1]}
    return replace(settings, styles={key: replace(style, show=key in used) for key, style in settings.styles.items()})
