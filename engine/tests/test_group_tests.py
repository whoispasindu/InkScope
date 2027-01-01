"""Every test of groups against R 4.6.2. `fixtures/r/group_tests.R` made the numbers."""
import json

import numpy as np
import pytest
from conftest import FIXTURES, go_on
from scipy.stats import studentized_range

from inkscope.pair_tests import _range_limits, cell_pairs, corrected, mean_pairs, pairs_of, rank_pairs, subject_pairs
from inkscope.problems import Problem
from inkscope.several_group_tests import anova, friedman, kruskal, two_way, welch_anova
from inkscope.two_group_tests import mann_whitney, one_t, signed_rank, student_t, welch_error, welch_t

R = json.loads((FIXTURES / "r" / "group_tests.json").read_text())
CORRECTIONS = ("none", "holm", "bonferroni", "bh")
SIDES = ("two", "less", "greater")


def near(value, rel=1e-9, **more):
    return pytest.approx(value, rel=rel, **more)


def numbers(values):
    return np.array(values, dtype=float)


def groups_of(example):
    names = np.array(example["g"])
    return [numbers(example["y"])[names == name] for name in example["levels"]]


def cells_of(example):
    a, b, y = np.array(example["a"]), np.array(example["b"]), numbers(example["y"])
    return [[y[(a == one) & (b == other)] for other in example["levels"][1]] for one in example["levels"][0]]


def same_t(found, expected):
    assert (found.value, found.df, found.p) == near((expected["t"], expected["df"], expected["p"]))
    for end, other in ((found.low, expected["low"]), (found.high, expected["high"])):
        assert end is other is None or end == near(other)


@pytest.mark.parametrize("side", SIDES)
@pytest.mark.parametrize("name", R["two"])
def test_two_groups(name, side):
    example = R["two"][name]
    x, y = numbers(example["x"]), numbers(example["y"])
    same_t(student_t(x, y, side), example["student"][side])
    same_t(welch_t(x, y, side), example["welch"][side])
    ranks = mann_whitney(x, y, side)
    assert (ranks.value, ranks.p, ranks.exact) == (example["ranks"][side]["u"], near(example["ranks"][side]["p"]), example["exact"])
    assert ranks.difference == near(example["shift"])
    # R searches the ends of the normal interval with a tolerance of 1e-4.
    assert (ranks.low, ranks.high) == near((example["low"], example["high"]), abs=2e-4)


@pytest.mark.parametrize("side", SIDES)
@pytest.mark.parametrize("name", R["pairs"])
def test_pairs_and_one_group(name, side):
    example = R["pairs"][name]
    x, y = numbers(example["x"]), numbers(example["y"])
    same_t(one_t(y - x, 0, side), example["t"][side])
    if name == "one":
        same_t(one_t(y, x[0], side), example["t"][side])
    ranks = signed_rank(y - x, side)
    assert (ranks.value, ranks.p, ranks.exact) == (example["ranks"][side]["v"], near(example["ranks"][side]["p"]), example["exact"])


@pytest.mark.parametrize("name", R["groups"])
def test_several_groups(name):
    example = R["groups"][name]
    groups = groups_of(example)
    found, rows = anova(groups)
    assert (found.value, found.p, found.effect) == near([example["anova"][key] for key in ("f", "p", "omega")])
    assert ([row.squares for row in rows], [row.df for row in rows]) == (near(example["anova"]["ss"]), example["anova"]["df"])
    found = welch_anova(groups)
    assert (found.value, found.df, found.df2, found.p) == near((example["welch"]["f"], *example["welch"]["df"], example["welch"]["p"]))
    found = kruskal(groups)
    assert (found.value, found.df, found.p) == near([example["kruskal"][key] for key in ("h", "df", "p")])


@pytest.mark.parametrize("name", R["groups"])
def test_which_groups_differ(name):
    example = R["groups"][name]
    groups = groups_of(example)
    pairs = pairs_of(len(groups), None)
    for how, equal, expected in (("tukey", True, example["tukey"]), ("games_howell", False, example["games_howell"])):
        found = mean_pairs(groups, pairs, how, equal, go_on)
        for key in ("difference", "low", "high"):
            assert [getattr(one, key) for one in found] == near(expected[key], rel=1e-6, abs=1e-4)
        # qtukey of R is right to about four digits. ptukey is right to about eight decimals, but only to three with groups of three values.
        # The next test compares those with an exact integral.
        assert [one.p for one in found] == near(expected["p"], rel=1e-6, abs=1e-8 if equal or name in ("balanced", "penguins") else 5e-4)
    for how in CORRECTIONS:
        assert [one.p for one in mean_pairs(groups, pairs, how, True, go_on)] == near(example["student_pairs"][how])
        assert [one.p for one in mean_pairs(groups, pairs, how, False, go_on)] == near(example["welch_pairs"][how])
        ranks = rank_pairs(groups, pairs, how)
        assert ([one.z for one in ranks], [one.p for one in ranks]) == (near(example["dunn"]["z"]), near(example["dunn"][how]))


def test_tukey_and_games_howell_against_an_exact_integral():
    """The integral of the studentized range on a fine grid, without SciPy's or R's function for it"""
    rubber, uneven = groups_of(R["groups"]["rubber"]), groups_of(R["groups"]["uneven"])
    found = mean_pairs(rubber, [(0, 1), (0, 4), (1, 2), (1, 3)], "tukey", True, go_on)
    assert [one.p for one in found] == near([9.5375019e-09, 4.684574043e-05, 3.661940027e-06, 1.0172160125e-05], rel=3e-6)
    found = mean_pairs(uneven, [(0, 2)], "games_howell", False, go_on)[0]
    error, _ = welch_error(uneven[0], uneven[2])
    assert (found.high - found.low) / 2 / error * 2**0.5 == near(7.314514386, rel=1e-7)
    # R gives 0.00537 for the first one, and 0 for the second. A simulation with four million samples gives 0.00509.
    found = mean_pairs(rubber, pairs_of(5, None), "games_howell", False, go_on)
    exact = [0.00509370935, 4.84931542e-05, 5.34708167e-05, 0.026302625, 0.029153605, 0.0363867851, 0.0060329123, 0.0166116647, 0.00457774895, 0.00508793119]
    assert [one.p for one in found] == near(exact, rel=1e-7)


@pytest.mark.parametrize("name", R["factors"])
def test_two_factors(name):
    example = R["factors"][name]
    cells = cells_of(example)
    for squares in (1, 2, 3):
        _, rows = two_way(cells, squares)
        for row, expected in zip(rows, example[f"type{squares}"], strict=False):
            assert (row.squares, row.df, row.f, row.p) == near([expected[key] for key in ("ss", "df", "f", "p")], rel=1e-8)
        assert (rows[3].squares, rows[3].df) == near((example["rest"]["ss"], example["rest"]["df"]))
    for which in ("second_in_first", "first_in_second", "first", "second"):
        for how in CORRECTIONS:
            found = cell_pairs(cells, which, how, go_on)
            expected = np.atleast_1d(example[which]["difference"]).tolist(), np.atleast_1d(example[which]["p"][how]).tolist()
            assert ([one.difference for one in found], [one.p for one in found]) == (near(expected[0]), near(expected[1], rel=1e-8))


def test_many_limits_of_games_howell_are_as_good_as_exact_ones():
    df = np.concatenate([np.geomspace(1.3, 400, 30), [2.5, 2.5]])
    for groups in (6, 20):
        found = _range_limits(groups, df, go_on)
        assert found[[0, 9, 20, 29]] == near([studentized_range.ppf(0.95, groups, one) for one in df[[0, 9, 20, 29]]], rel=1e-5)
        assert found[30] == found[31]


def test_tukey_for_the_means_of_one_factor():
    example = R["factors"]["balanced"]
    found = cell_pairs(cells_of(example), "second", "tukey", go_on)
    for key in ("low", "high", "p"):
        assert [getattr(one, key) for one in found] == near(example["tukey_second"][key], rel=1e-5)


@pytest.mark.parametrize("name", R["again"])
def test_the_same_subjects_again(name):
    example = R["again"][name]
    columns = [numbers(column) for column in example["columns"]]
    found = friedman(columns)
    assert (found.value, found.df, found.p) == near([example[key] for key in ("q", "df", "p")])


@pytest.mark.parametrize("how", CORRECTIONS)
def test_pairs_of_the_same_subjects(how):
    example = R["again"]["gaps"]
    columns = [numbers(column) for column in example["columns"]]
    assert [one.p for one in subject_pairs(columns, pairs_of(3, None), how)] == near(example["pairs"][how])


def test_effect_sizes_with_a_known_answer():
    low, high = numbers([1, 2, 3]), numbers([4, 5, 6])
    assert mann_whitney(low, high, "two").effect == 1 and mann_whitney(high, low, "two").effect == -1
    # d = 3, and the small-sample factor for 4 degrees of freedom is 0.7979
    assert student_t(low, high, "two").effect == pytest.approx(3 * 0.797885, abs=1e-5)
    assert friedman([low, high, high + 9]).effect == 1
    assert signed_rank(numbers([1, 2, 3, 4]), "two").effect == 1


def test_corrections_stay_at_one_and_keep_the_order():
    p = numbers([0.04, 0.01, 0.9, 0.5])
    assert corrected(p, "bonferroni").tolist() == near([0.16, 0.04, 1, 1])
    assert corrected(p, "holm").tolist() == near([0.12, 0.04, 1, 1])
    assert corrected(p, "bh").tolist() == near([0.08, 0.04, 0.9, 2 / 3])


def test_only_pairs_with_the_control():
    assert pairs_of(4, 2) == [(2, 0), (2, 1), (2, 3)]
    groups = groups_of(R["groups"]["penguins"])
    everything = {(one.first, one.second): one.p for one in mean_pairs(groups, pairs_of(3, None), "none", True, go_on)}
    assert [one.p for one in mean_pairs(groups, pairs_of(3, 0), "none", True, go_on)] == near([everything[0, 1], everything[0, 2]])


@pytest.mark.parametrize("test", [student_t, welch_t, mann_whitney])
def test_groups_without_spread_have_a_clear_answer(test):
    with pytest.raises(Problem, match="same"):
        test(numbers([2, 2, 2]), numbers([2, 2, 2]), "two")


def test_several_groups_without_spread():
    flat = [numbers([1, 1]), numbers([2, 2])]
    for test in (anova, welch_anova):
        with pytest.raises(Problem, match="spread"):
            test(flat)
    with pytest.raises(Problem, match="same"):
        kruskal([numbers([1, 1]), numbers([1, 1])])
    with pytest.raises(Problem, match="same value"):
        friedman([numbers([1, 2])] * 3)
    with pytest.raises(Problem, match="only one value"):
        two_way([[numbers([1]), numbers([2])], [numbers([3]), numbers([5])]], 2)
