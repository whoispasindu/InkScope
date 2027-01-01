"""The report “Compare groups”: the checks, the chosen test, and which groups differ. It never chooses a test."""
from dataclasses import asdict
from typing import Any

import numpy as np

from .analysis_data import Dataset, all_points, datasets, groups_of
from .analysis_records import AnalysisSettings
from .group_checks import normal_check, normal_places, spread_check
from .group_marks import group_places, mark_levels
from .group_shapes import box_of, violin_of
from .pair_tests import PairResult, cell_pairs, mark_of, mean_pairs, pairs_of, rank_pairs, subject_pairs
from .problems import Problem
from .several_group_tests import Term, anova, friedman, kruskal, two_way, welch_anova
from .source_rows import Cancelled
from .statistics import is_there
from .thinning import Points
from .two_group_tests import TestResult, mann_whitney, one_t, signed_rank, student_t, welch_t
from .wording import many
from .worksheet import Worksheet

LEAST_GROUPS = {"one": 1, "two": 2, "pairs": 2, "many": 3, "again": 3}
MOST_LEVELS = 12  # Of each factor
SURE = 0.05
FEW_PAIRS = 3  # With more pairs, only the ones that differ have a mark in the picture.


def compared_groups(sheet: Worksheet, settings: AnalysisSettings, cancelled: Cancelled) -> tuple[list[Dataset], list[Dataset]]:
    """All groups of the data, and the ones to compare. Questions about one or two groups take the first ones until the user has chosen."""
    everything, compare = datasets(sheet, settings, cancelled), settings.compare
    if settings.same_rows or settings.second:
        return everything, everything
    chosen = [one.key for one in everything if one.key in compare.groups]
    others = [one.key for one in everything if one.key not in compare.groups]
    most = {"one": 1, "two": 2}.get(compare.question, len(chosen) or len(others))
    used = [*chosen, *others][:most]
    return everything, [one for one in everything if one.key in used]


def group_shapes(dataset: Dataset) -> dict[str, Any]:
    """The box and the violin of one group"""
    values = all_points(dataset, 1).y
    places, widths = violin_of(values)
    return {"box": asdict(box_of(values, "near")), "violin": {"x": widths, "y": places}}


def compare_report(sheet: Worksheet, settings: AnalysisSettings, everything: list[Dataset], used: list[Dataset], cancelled: Cancelled) -> dict[str, Any]:
    compare, problem = settings.compare, ""
    groups, test, terms, pairs, normal, spread = list[Points](), None, [], [], [], None
    levels = [[name for _, name in groups_of(sheet, column, cancelled)] for column in (settings.group, settings.second)] if settings.second else [[], []]
    try:
        _fits_question(settings, used, levels)
        groups = [all_points(one, 0) for one in used]
        normal, spread = _checks(settings, used, groups)
        _enough(used, groups, compare.question)
        if compare.test:
            test, terms, pairs = _tested(settings, used, [one.y for one in groups], levels, cancelled)
    except Problem as found:
        problem = str(found)
    count, at = len(pairs), group_places(*map(len, levels)) if settings.second else group_places(len(used), 0)
    marked = [pair for pair in pairs if pair["first"] is not None and (count <= FEW_PAIRS or pair["p"] < SURE)]
    for pair, level in zip(marked, mark_levels([(at[pair["first"]], at[pair["second"]]) for pair in marked]), strict=True):
        pair["level"] = level
    return {
        "problem": problem, "all": [{"key": one.key, "name": one.name} for one in everything], "levels": levels,
        "left_out": _left_out(sheet, settings, used, cancelled) if groups else 0, "normal": normal, "spread": spread, "places": _places(settings, used, groups),
        "at": at,
        "test": test and asdict(test), "terms": [asdict(term) for term in terms], "pairs": pairs, "correction": compare.used_correction, "corrections": list(compare.corrections),
        "chance": 1 - (1 - SURE) ** count,  # Of at least one false find without a correction
    }


def _fits_question(settings: AnalysisSettings, used: list[Dataset], levels: list[list[str]]) -> None:
    question = settings.compare.question
    for one in used:
        if one.sheet.columns[one.y].kind != "number":
            raise Problem(f"“{one.sheet.columns[one.y].name}” does not hold numbers.")
    if question == "factors":
        if not settings.group or not settings.second:
            raise Problem("Choose two columns with groups, one for each factor.")
        if min(map(len, levels)) < 2:
            raise Problem("Each factor needs at least two groups.")
        if max(map(len, levels)) > MOST_LEVELS:
            raise Problem(f"Each factor can have at most {MOST_LEVELS} groups.")
        return
    if settings.same_rows and settings.group:
        raise Problem("For this question, every row is one subject. Choose a column for each measurement, and no groups.")
    least = LEAST_GROUPS[question]
    if len(used) < least or (question == "pairs" and len(used) > 2):
        word = "column" if settings.same_rows else "group"
        raise Problem(f"This question needs {'exactly ' if question == 'pairs' else ''}{many(least, word)}{' or more' if question in ('many', 'again') else ''}. Choose {'them' if least > 1 else 'it'} in the settings.")
    if len({one.sheet.columns[one.y].unit.strip() for one in used}) > 1:
        raise Problem("These columns have different units, so their values cannot be compared.")


def _enough(used: list[Dataset], groups: list[Points], question: str) -> None:
    for one, points in zip(used, groups, strict=True):
        if question == "factors" and not len(points):
            raise Problem(f"There is no value for “{one.name}”. A two-way ANOVA needs values for every combination.")
        if question != "factors" and len(points) < 2:
            rows = "These columns have" if one.settings.same_rows else f"“{one.name}” has"
            raise Problem(f"{rows} only {many(len(points), 'complete row' if one.settings.same_rows else 'value')}. A test needs at least two.")


def _checks(settings: AnalysisSettings, used: list[Dataset], groups: list[Points]) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    question, values = settings.compare.question, [one.y for one in groups]
    spread = spread_check(values) if question in ("two", "many", "factors") else None
    if question == "again":
        return [], None
    return [normal_check(name, one) for name, one, _ in _to_check(question, used, groups)], spread


def _to_check(question: str, used: list[Dataset], groups: list[Points]) -> list[tuple[str, np.ndarray, np.ndarray | None]]:
    """What must follow a normal distribution: the values of each group, the differences of pairs, or the distances from the means of the cells. With the rows."""
    if question == "pairs":
        return [("Differences", groups[1].y - groups[0].y, groups[0].row)]
    if question == "factors":
        rest = [points.y - points.y.mean() for points in groups if len(points)]
        return [("Distances from the group means", np.concatenate(rest), np.concatenate([points.row for points in groups if len(points)]))] if rest else []
    return [(one.name, points.y, points.row) for one, points in zip(used, groups, strict=True)]


def _places(settings: AnalysisSettings, used: list[Dataset], groups: list[Points]) -> list[dict[str, Any]]:
    """The points of the Q–Q plot"""
    if not groups or settings.compare.question == "again" or (settings.compare.question == "pairs" and len(groups) != 2):
        return []
    found = []
    for name, values, rows in _to_check(settings.compare.question, used, groups):
        if values.size:
            order, expected, measured = normal_places(values)
            points = used[0].fewer(Points(expected, measured, rows[order]))
            found.append({"name": name, "x": points.x.tolist(), "y": points.y.tolist(), "row": points.row.tolist()})
    return found


def _tested(settings: AnalysisSettings, used: list[Dataset], values: list[np.ndarray], levels: list[list[str]], cancelled: Cancelled) -> tuple[TestResult, list[Term], list[dict[str, Any]]]:
    compare, names = settings.compare, [one.name for one in used]
    how, side, correction = compare.test, compare.side, compare.used_correction
    if compare.question == "one":
        return one_t(values[0], compare.number, side) if how == "one_t" else signed_rank(values[0] - compare.number, side), [], []
    if compare.question in ("two", "pairs"):
        if compare.question == "two":
            test = {"welch_t": welch_t, "student_t": student_t, "mann_whitney": mann_whitney}[how](*values, side)
        else:
            test = one_t(values[1] - values[0], 0.0, side) if how == "paired_t" else signed_rank(values[1] - values[0], side)
        return test, [], _listed([PairResult(0, 1, test.difference, test.p, test.effect, test.low, test.high)], [f"{names[0]} → {names[1]}"])
    if compare.question == "factors":
        across = len(levels[1])
        cells = [values[i * across:(i + 1) * across] for i in range(len(levels[0]))]
        test, terms = two_way(cells, compare.squares)
        pairs = [] if compare.pairs == "none" else cell_pairs(cells, compare.cells, correction, cancelled)
        return test, terms, _listed(pairs, _cell_names(compare.cells, *levels))
    control = next((i for i, one in enumerate(used) if one.key == compare.control), 0) if compare.pairs == "control" else None
    chosen = [] if compare.pairs == "none" else pairs_of(len(values), control)
    terms, pairs = [], []
    if how == "anova":
        test, terms = anova(values)
    else:
        test = {"welch_anova": welch_anova, "kruskal": kruskal, "friedman": friedman}[how](values)
    if chosen:
        pairs = {
            "kruskal": lambda: rank_pairs(values, chosen, correction),
            "friedman": lambda: subject_pairs(values, chosen, correction),
        }.get(how, lambda: mean_pairs(values, chosen, correction, how == "anova", cancelled))()
    return test, terms, _listed(pairs, [f"{names[a]} → {names[b]}" for a, b in chosen])


def _listed(pairs: list[PairResult], names: list[str]) -> list[dict[str, Any]]:
    return [asdict(pair) | {"name": name, "mark": mark_of(pair.p), "level": None} for pair, name in zip(pairs, names, strict=bool(pairs))]


def _cell_names(which: str, first: list[str], second: list[str]) -> list[str]:
    """In the order of `cell_pairs`"""
    def apart(names: list[str]) -> list[str]:
        return [f"{names[a]} → {names[b]}" for a, b in pairs_of(len(names), None)]

    if which == "second_in_first":
        return [f"{one}, {pair}" for one in first for pair in apart(second)]
    if which == "first_in_second":
        return [f"{pair}, {one}" for one in second for pair in apart(first)]
    return apart(first if which == "first" else second)


def _left_out(sheet: Worksheet, settings: AnalysisSettings, used: list[Dataset], cancelled: Cancelled) -> int:
    """Rows with only a part of what a comparison needs. An excluded value is there, so its row is not counted here."""
    needed = [name for name in (settings.group, settings.second, *settings.ys) if name]
    if len(needed) < 2 or (not settings.group and not settings.same_rows):
        return 0
    import polars as pl
    whole = sheet.whole()
    there = pl.sum_horizontal(is_there(whole, name).cast(pl.Int64) for name in needed)
    some = there.is_between(1, len(needed) - 1)
    if settings.group:
        some &= ~is_there(whole, settings.group) | pl.col(settings.group).is_in([one.value for one in used])
    return sum(frame.item() for frame in whole.run(lambda part: part.select(some.sum().cast(pl.Int64)), needed, used[0].rows, cancelled)) if sheet.rows else 0
