"""The settings of a comparison of groups: the question, the chosen test, and which pairs to compare. They are a part of `AnalysisSettings`."""
from dataclasses import dataclass, replace
from typing import Any

from .checked_values import column_or_none, list_of, number, one_of, parts, refuse, word
from .graph_records import KEY

# The tests for each question. InkScope never chooses one.
TESTS = {
    "one": ("one_t", "signed_rank"),
    "two": ("welch_t", "student_t", "mann_whitney"),
    "pairs": ("paired_t", "signed_rank"),
    "many": ("welch_anova", "anova", "kruskal"),
    "again": ("friedman",),
    "factors": ("two_way",),
}
SIDES = ("two", "less", "greater")
PAIRS = ("all", "control", "none")
CELLS = ("second_in_first", "first_in_second", "first", "second")
ANY_PAIRS = ("holm", "bonferroni", "bh", "none")  # Corrections that only need the p values
CORRECTIONS = ("tukey", "games_howell", *ANY_PAIRS)
ALL_PAIRS_ONLY = {"anova": "tukey", "welch_anova": "games_howell"}
MOST_GROUPS = 100


@dataclass(frozen=True)
class CompareSettings:
    question: str = "two"
    test: str = ""  # Empty until the user has chosen
    groups: tuple[str, ...] = ()  # The keys of the groups to compare. Empty uses all.
    number: float = 0.0  # For “one”
    second: str = ""  # The column of the second factor
    side: str = "two"
    squares: int = 2  # The type of the sums of squares
    pairs: str = "all"
    control: str = ""  # The key of the group that all others are compared with
    cells: str = "second_in_first"  # Which means of two factors are compared
    correction: str = "holm"

    @property
    def corrections(self) -> tuple[str, ...]:
        """The corrections that fit the test and the pairs"""
        if self.question == "factors":
            return ("tukey", *ANY_PAIRS) if self.cells in ("first", "second") else ANY_PAIRS
        best = ALL_PAIRS_ONLY.get(self.test) if self.pairs == "all" else None
        return (best, *ANY_PAIRS) if best else ANY_PAIRS

    @property
    def used_correction(self) -> str:
        return self.correction if self.correction in self.corrections else "holm"

    def of_columns(self, new_keys: dict[str, str]) -> "CompareSettings":
        """The same choices, for groups that are other columns now"""
        return replace(self, groups=tuple(new_keys.get(key, key) for key in self.groups), control=new_keys.get(self.control, self.control))


def read_compare(value: Any) -> CompareSettings:
    data = parts(value, CompareSettings)
    groups = tuple(word(key, KEY) for key in list_of(data["groups"], MOST_GROUPS))
    question = one_of(data["question"], tuple(TESTS))
    if len(set(groups)) != len(groups) or type(data["squares"]) is not int or data["squares"] not in (1, 2, 3):
        refuse()
    return CompareSettings(
        question, one_of(data["test"], ("", *TESTS[question])), groups, number(data["number"]), column_or_none(data["second"]), one_of(data["side"], SIDES),
        data["squares"], one_of(data["pairs"], PAIRS), "" if data["control"] == "" else word(data["control"], KEY), one_of(data["cells"], CELLS), one_of(data["correction"], CORRECTIONS),
    )
