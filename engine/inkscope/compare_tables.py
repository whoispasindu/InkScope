"""The tables of a comparison of groups for the clipboard, a CSV file or a new sheet: the test, and then the pairs."""
from typing import Any

from .analysis_records import AnalysisSettings
from .csv_files import cell_text
from .plain_table import ResultColumn, ResultTable
from .worksheet import Worksheet

TESTS = {
    "one_t": "One-sample t-test", "signed_rank": "Wilcoxon signed-rank test", "welch_t": "Welch’s t-test", "student_t": "Student’s t-test", "mann_whitney": "Mann–Whitney test",
    "paired_t": "Paired t-test", "welch_anova": "Welch’s ANOVA", "anova": "One-way ANOVA", "kruskal": "Kruskal–Wallis test", "friedman": "Friedman test", "two_way": "Two-way ANOVA",
}
# The name of the main number and of the effect size
VALUES = {"signed_rank": "V", "mann_whitney": "U", "welch_anova": "F", "kruskal": "H", "friedman": "Q"}
EFFECTS = {"signed_rank": "r", "mann_whitney": "r", "welch_anova": "ω²", "kruskal": "ε²", "friedman": "W"}
RANKS = ("signed_rank", "mann_whitney", "kruskal", "friedman")
SIDES = {"two": "", "less": ", one-sided (less)", "greater": ", one-sided (greater)"}


def compare_tables(sheet: Worksheet, settings: AnalysisSettings, result: dict[str, Any]) -> list[ResultTable]:
    """No table of a test before the user has chosen one"""
    report, unit = result["compare"], sheet.columns[settings.ys[0]].unit
    if not report["test"]:
        return []
    test = _terms(sheet, settings, report, unit) if report["terms"] else _test(settings, report["test"], unit)
    # The one pair of two groups has the same numbers as the test itself.
    return [test, _pairs(settings, result, unit)] if report["pairs"] and settings.compare.question not in ("two", "pairs") else [test]


def _test(settings: AnalysisSettings, test: dict[str, Any], unit: str) -> ResultTable:
    how = settings.compare.test
    shift = {"mann_whitney": "Shift", "signed_rank": "Median difference"}.get(how, "Difference")
    wanted = [
        (VALUES.get(how, "t"), "", "value"), ("df" if test["df2"] is None else "df 1", "", "df"), ("df 2", "", "df2"), ("p", "", "p"),
        (shift, unit, "difference"), ("95 % from", unit, "low"), ("95 % to", unit, "high"), (EFFECTS.get(how, "Hedges g"), "", "effect"),
    ]
    wanted = [one for one in wanted if test[one[2]] is not None]
    columns = [ResultColumn("Test", role="Label", kind="text"), *(ResultColumn(name, its, key=key) for name, its, key in wanted)]
    return ResultTable(columns, [[TESTS[how] + SIDES[settings.compare.side if settings.compare.question in ("one", "two", "pairs") else "two"], *(cell_text(test[key]) for *_, key in wanted)]], "test", ("test",))


def _terms(sheet: Worksheet, settings: AnalysisSettings, report: dict[str, Any], unit: str) -> ResultTable:
    """The table of an analysis of variance. Sums of squares have the unit of Y twice, so they stand without one."""
    first, second = (sheet.columns[name].name if name else "" for name in (settings.group, settings.second))
    names = {"groups": "Between the groups", "rest": "Inside the groups", "first": first, "second": second, "both": f"{first} × {second}"}
    source = f"Two-way ANOVA, Type {'I' * settings.compare.squares}" if settings.second else "One-way ANOVA"
    numbers = (("Sum of squares", "squares"), ("df", "df"), ("Mean square", "mean_square"), ("F", "f"), ("p", "p"), ("Partial ω²" if settings.second else "ω²", "effect"))
    columns = [ResultColumn(source, role="Label", kind="text"), *(ResultColumn(name, key=key) for name, key in numbers)]
    return ResultTable(columns, [[names[term["name"]], *(cell_text(term[key]) for _, key in numbers)] for term in report["terms"]], "terms", tuple(term["name"] for term in report["terms"]))


def _pairs(settings: AnalysisSettings, result: dict[str, Any], unit: str) -> ResultTable:
    pairs, with_ranks = result["compare"]["pairs"], settings.compare.test in RANKS
    wanted = [
        ("Difference of the medians" if settings.compare.test == "kruskal" else "Median difference" if with_ranks else "Difference", unit, "difference"), ("95 % from", unit, "low"), ("95 % to", unit, "high"),
        ("z", "", "z"), ("p" if settings.compare.used_correction == "none" else "p corrected", "", "p"), ("r" if with_ranks else "d" if settings.second else "Hedges g", "", "effect"),
    ]
    wanted = [one for one in wanted if pairs[0][one[2]] is not None]
    columns = [ResultColumn("Pair", role="Label", kind="text"), *(ResultColumn(name, its, key=key) for name, its, key in wanted), ResultColumn("Mark", role="Label", kind="text")]
    groups = [one["key"] for one in result["datasets"]]
    keys = tuple(pair["name"] if settings.second else f"{groups[pair['first']]} {groups[pair['second']]}" for pair in pairs)
    return ResultTable(columns, [[pair["name"], *(cell_text(pair[key]) for *_, key in wanted), pair["mark"]] for pair in pairs], "pairs", keys)
