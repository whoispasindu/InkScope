"""Equations of the user: what they can say, their slopes, and what is wrong with one."""
import numpy as np
import pytest

from inkscope.equations import read_equation
from inkscope.problems import Problem


@pytest.mark.parametrize(("text", "names", "at_two"), [
    ("A*x + B", ("A", "B"), 3), ("y = A·x − B", ("A", "B"), 1), ("-A*x^2", ("A",), -4), ("A*x^-1", ("A",), 0.5), ("2^3^x*A", ("A",), 2**9), ("A*.5e1*x", ("A",), 10), ("A*pi*x", ("A",), 2 * np.pi),
    ("a_1*SQRT(x*2)", ("a_1",), 2), ("log(100)*A*ln(exp(x))", ("A",), 4), ("A - x - 1", ("A",), -2), ("A/x/2", ("A",), 0.25), ("a*A*x", ("a", "A"), 2),
])
def test_an_equation_gives_its_parameters_and_values(text, names, at_two):
    equation = read_equation(text)
    assert equation.parameters == names
    assert equation.at(np.array([2.0]), [1.0] * len(names))[0][0] == pytest.approx(at_two)


@pytest.mark.parametrize(("text", "message"), [
    ("", "Type an equation"), ("y =", "Type an equation"), ("A*foo(x)", "“foo” is not a function here"), ("A exp(x)", "Write [*] between “A” and “exp”"), ("2x*A", "Write [*] between “2” and “x”"),
    ("A*exp(-x", "closing bracket"), ("A*exp x", "Add [(] after"), ("3*x", "at least one parameter"), ("A*2", "needs x"), ("A*x;b", "“;” is not expected"), ("A*", "not finished"), ("A*x)", "“[)]” is not expected"),
    ("a+b+c+d+e+f+g+h+i+j+k*x", "at most 10 parameters"), ("(" * 60 + "A*x" + ")" * 60, "too many brackets"), ("A*x" + "+x" * 600, "at most 1,000 letters"), ("__import__(x)*A", "not expected"), ("x.real*A", "Write [*]"),
])
def test_a_wrong_equation_says_what_is_wrong(text, message):
    with pytest.raises(Problem, match=message):
        read_equation(text)


def test_all_slopes_are_exact():
    equation = read_equation("y0 + A*exp(-abs(x-c)/w)*sin(k*x)^2 + tan(q)*ln(x*s) - log(x+w)/sqrt(x+A) + x^q*cos(q*x) - (-w)^2")
    x, values = np.linspace(0.5, 6, 9), np.array([1.0, 2, 3, 1.5, 0.7, 0.3, 2])
    slopes = equation.at(x, values)[1]
    for i, name in enumerate(equation.parameters):
        step = np.where(np.arange(values.size) == i, 1e-6, 0)
        assert slopes[i] == pytest.approx((equation.at(x, values + step)[0] - equation.at(x, values - step)[0]) / 2e-6, abs=1e-7), name


def test_zero_to_a_power_stays_zero_and_an_impossible_value_is_not_a_number():
    y, slopes = read_equation("a*x^b").at(np.array([0.0, 1.0, -1.0]), [2.0, 0.5])
    assert y[:2].tolist() == [0, 2] and np.isnan(y[2]) and slopes[:, 0].tolist() == [0, 0]
