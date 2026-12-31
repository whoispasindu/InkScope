from dataclasses import dataclass

import polars as pl
import pytest

from inkscope.formulas import read_formula, with_letters
from inkscope.problems import Problem


@dataclass(frozen=True)
class Column:
    id: str
    kind: str = "number"


COLUMNS = [Column("c1"), Column("c4"), Column("c5", "text")]
DATA = pl.DataFrame({"c1": [1.0, 4.0, None, -9.0], "c4": [2.0, 0.0, 1.0, 3.0], "c5": ["a", "b", "c", "d"]})


def work_out(text):
    return DATA.with_columns(read_formula(text, COLUMNS).expression.alias("x"))["x"].to_list()


@pytest.mark.parametrize(("text", "values"), [
    ("A + B", [3, 4, None, -6]),
    ("=a*2-1", [1, 7, None, -19]),
    ("A / B", [0.5, None, None, -3]),
    ("sqrt(A)", [1, 2, None, None]),
    ("-B^2", [-4, 0, -1, -9]),
    ("2^3^2", [512] * 4),
    ("2 - 1 - 1", [0] * 4),
    ("2^-1", [0.5] * 4),
    ("ABS(A) * (B + 1)", [3, 4, None, 36]),
    ("log(100) + ln(1) + exp(0)", [3] * 4),
    ("1.5e2 + .5", [150.5] * 4),
    ("exp(1000)", [None] * 4),
])
def test_values(text, values):
    assert work_out(text) == [None if value is None else pytest.approx(value) for value in values]


@pytest.mark.parametrize(("text", "says"), [
    ("", "not finished"), ("A +", "not finished"), ("(A", "closing bracket"), ("A B", "not expected"), ("A)", "not expected"),
    ("sqrt A", "Add ("), ("sqrt", "Add ("), ("D", "no column D to the left"), ("C + 1", "does not hold numbers"), ("B2 * 2", "whole columns, such as B"),
    ("__import__('os')", "not a column"), ("A.sum()", "not expected"), ("c1", "one cell"), ("A" * 1001, "at most"), ("(" * 60 + "A" + ")" * 60, "too many brackets"),
    ("-" * 900 + "A", "too many brackets"), ("2" + "^2" * 400, "too many brackets"), ("A; B", "not expected"), ("系", "not"), (".", "not"), ("A * .", "not"),
])
def test_everything_else_is_refused(text, says):
    with pytest.raises(Problem, match=r"(?s).*" + says.replace("(", r"\(")):
        read_formula(text, COLUMNS)


def test_a_formula_is_kept_with_column_ids():
    formula = read_formula("=A*2+Sqrt(b)", COLUMNS)
    assert formula.stored == "c1 * 2 + sqrt(c4)" and formula.uses == {"c1", "c4"}
    assert with_letters(formula.stored, COLUMNS) == "A * 2 + sqrt(B)"
    assert read_formula(formula.stored, COLUMNS, stored=True).stored == formula.stored


def test_a_column_with_the_name_of_a_function_still_works():
    many = [Column(f"c{i + 1}") for i in range(9_000)]  # LN is column 326, EXP is column 4020.
    assert read_formula("LN + EXP(EXP)", many).uses == {"c326", "c4020"}
