# Statistics review

For a person qualified in statistics. Thank you for helping. It takes about one hour.

InkScope is a free research app. Its tests between groups must be right before people use them in papers. Every result is already compared with R 4.6.2. Please look at what a comparison of numbers cannot show: whether the choices and the words are right.

## What to open

1. Import `fixtures/real/biology/penguins.csv` and choose **Analysis**, **Compare groups**.
2. Try "Three or more groups" with the body mass, and "Two factors" with species and sex.
3. Import `fixtures/sleep.csv` and try "Two groups, in pairs".
4. In the report, choose **Use results**, **Show in a graph, with marks**. Read the caption on the Marks tab.

## What to check

| Part | Question |
| --- | --- |
| **Questions and tests** | Is a test missing that most researchers need? Is one offered where it does not belong? |
| **Checks** | Shapiro–Wilk, a Q–Q plot, Brown–Forsythe and group sizes. Are the words careful enough? |
| **Effect sizes** | Hedges g, ω², partial ω², ε² and rank-biserial r. Is each one right for its test? |
| **Two factors** | Type II is the default, and the report always names the type. Is that a good start? |
| **Pairs** | Tukey, Games–Howell, Dunn, Holm, Bonferroni and Benjamini–Hochberg. Is the warning for "No correction" clear? |
| **Graph and caption** | Could a reader of the figure misunderstand anything? |

## Where InkScope and R differ on purpose

- **Tukey and Games–Howell.** R's `ptukey` is an approximation. For groups of three, R gives p = 0.00537 in one example, and the exact value is 0.00509. InkScope uses the exact integral, checked with a second calculation and a simulation.
- **Rank tests with equal values.** R 4.6 can calculate an exact p with equal values. InkScope uses the normal approximation with a correction for them.

## Your answer

Write down for each part: right, wrong, or unclear, and why. Your name is only published if you want it.
