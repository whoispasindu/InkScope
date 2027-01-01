# Makes group_tests.json: the results of R for the tests of InkScope. The engine tests compare their numbers with it.
# Only packages that come with R. Run it in this folder:  Rscript group_tests.R
options(digits = 17, contrasts = c("contr.sum", "contr.poly"))
penguins <- read.csv("../real/biology/penguins.csv", na.strings = "NA")
penguins <- penguins[, c("species", "sex", "flipper_length_mm", "body_mass_g")]
names(penguins) <- c("a", "b", "flipper", "mass")

# A small JSON writer, because R has none of its own.
json <- function(x) {
  if (is.null(x)) return("null")
  if (is.list(x)) {
    inside <- vapply(x, json, "")
    if (is.null(names(x))) return(paste0("[", paste(inside, collapse = ", "), "]"))
    return(paste0("{", paste0('"', names(x), '": ', inside, collapse = ", "), "}"))
  }
  one <- if (is.character(x)) paste0('"', x, '"') else if (is.logical(x)) tolower(as.character(x)) else ifelse(is.finite(x), formatC(x, digits = 17, format = "g", width = 1), "null")
  if (length(one) == 1) one else paste0("[", paste(one, collapse = ", "), "]")
}
adjusted <- function(p) list(none = p, holm = p.adjust(p, "holm"), bonferroni = p.adjust(p, "bonferroni"), bh = p.adjust(p, "BH"))

two_groups <- function(x, y) { # y minus x, as in InkScope
  sides <- c(two = "two.sided", less = "less", greater = "greater")
  t_of <- function(equal) lapply(sides, function(side) { r <- t.test(y, x, var.equal = equal, alternative = side); list(t = unname(r$statistic), df = unname(r$parameter), p = r$p.value, low = r$conf.int[1], high = r$conf.int[2]) })
  ties <- anyDuplicated(c(x, y)) > 0
  exact <- !ties && length(x) < 50 && length(y) < 50
  ranks <- lapply(sides, function(side) { r <- wilcox.test(y, x, alternative = side, exact = exact); list(u = unname(r$statistic), p = r$p.value) })
  interval <- wilcox.test(y, x, conf.int = TRUE, exact = exact)
  list(x = x, y = y, student = t_of(TRUE), welch = t_of(FALSE), ranks = ranks, exact = exact, shift = median(outer(y, x, "-")), low = interval$conf.int[1], high = interval$conf.int[2])
}
exact_ranks <- function(d) !any(d == 0) && anyDuplicated(abs(d)) == 0 && length(d) < 50 # Newer versions of R also have an exact test with ties. InkScope has not.
pairs_of <- function(x, y) {
  sides <- c(two = "two.sided", less = "less", greater = "greater")
  d <- y - x
  exact <- exact_ranks(d)
  list(x = x, y = y, exact = exact,
    t = lapply(sides, function(side) { r <- t.test(y, x, paired = TRUE, alternative = side); list(t = unname(r$statistic), df = unname(r$parameter), p = r$p.value, low = r$conf.int[1], high = r$conf.int[2]) }),
    ranks = lapply(sides, function(side) { r <- suppressWarnings(wilcox.test(y, x, paired = TRUE, alternative = side, exact = exact)); list(v = unname(r$statistic), p = r$p.value) }))
}
spread <- function(y, g) { m <- ave(y, g, FUN = median); r <- anova(lm(abs(y - m) ~ g)); list(f = r[1, 4], p = r[1, 5]) }

groups <- function(y, g) {
  keep <- !is.na(y) & !is.na(g); y <- y[keep]; g <- factor(g[keep]); k <- nlevels(g); n <- tapply(y, g, length); m <- tapply(y, g, mean); v <- tapply(y, g, var)
  fit <- aov(y ~ g); table <- anova(fit); mse <- table[2, 3]; rest <- table[2, 1]
  welch <- oneway.test(y ~ g); kruskal <- kruskal.test(y, g); tukey <- TukeyHSD(fit)$g
  places <- combn(k, 2); i <- places[1, ]; j <- places[2, ]; d <- unname(m[j] - m[i])
  se <- sqrt(v[i] / n[i] + v[j] / n[j]); df <- se^4 / ((v[i] / n[i])^2 / (n[i] - 1) + (v[j] / n[j])^2 / (n[j] - 1))
  half <- qtukey(0.95, k, df) / sqrt(2) * se
  r <- rank(y); N <- length(y); ties <- table(y); s2 <- N * (N + 1) / 12 - sum(ties^3 - ties) / (12 * (N - 1))
  means <- tapply(r, g, mean); z <- unname((means[j] - means[i]) / sqrt(s2 * (1 / n[i] + 1 / n[j])))
  list(y = y, g = as.character(g), levels = levels(g),
    anova = list(ss = table[, 2], df = table[, 1], f = table[1, 4], p = table[1, 5], omega = (table[1, 2] - (k - 1) * mse) / (sum(table[, 2]) + mse)),
    welch = list(f = unname(welch$statistic), df = unname(welch$parameter), p = welch$p.value),
    kruskal = list(h = unname(kruskal$statistic), df = unname(kruskal$parameter), p = kruskal$p.value),
    tukey = list(difference = unname(tukey[, 1]), low = unname(tukey[, 2]), high = unname(tukey[, 3]), p = unname(tukey[, 4])),
    student_pairs = adjusted(2 * pt(-abs(d / sqrt(mse * (1 / n[i] + 1 / n[j]))), rest)),
    games_howell = list(difference = d, low = unname(d - half), high = unname(d + half), p = unname(ptukey(abs(d / se) * sqrt(2), k, df, lower.tail = FALSE))),
    welch_pairs = adjusted(unname(2 * pt(-abs(d / se), df))), dunn = c(list(z = z), adjusted(2 * pnorm(-abs(z)))),
    spread = spread(y, g), normal = lapply(unname(split(y, g)), function(one) if (length(one) >= 3 && length(unique(one)) > 1) { r <- shapiro.test(one); list(w = unname(r$statistic), p = r$p.value) } else NULL))
}

two_factors <- function(y, a, b) {
  keep <- !is.na(y) & !is.na(a) & !is.na(b); y <- y[keep]; a <- factor(a[keep]); b <- factor(b[keep])
  full <- lm(y ~ a * b); both <- lm(y ~ a + b); only_a <- lm(y ~ a); only_b <- lm(y ~ b); last <- drop1(full, . ~ ., test = "F"); first <- anova(full)
  mse <- first[4, 3]; rest <- first[4, 1]; f_of <- function(ss, df) { f <- ss / df / mse; list(ss = ss, df = df, f = f, p = pf(f, df, rest, lower.tail = FALSE)) }
  second <- list(f_of(deviance(only_b) - deviance(both), nlevels(a) - 1), f_of(deviance(only_a) - deviance(both), nlevels(b) - 1), f_of(deviance(both) - deviance(full), first[3, 1]))
  cells <- expand.grid(b = levels(b), a = levels(a)); X <- model.matrix(~ a * b, data.frame(a = factor(cells$a, levels(a)), b = factor(cells$b, levels(b))))
  contrast <- function(w) { L <- w %*% X; d <- drop(L %*% coef(full)); se <- sqrt(drop(L %*% vcov(full) %*% t(L))); c(d, se, 2 * pt(-abs(d / se), rest)) }
  some <- function(list_of) { r <- sapply(list_of, contrast); list(difference = r[1, ], se = r[2, ], p = adjusted(r[3, ])) }
  tukey <- TukeyHSD(aov(y ~ a * b)) # Right only for groups of the same size
  A <- nlevels(a); B <- nlevels(b); at <- function(i, j) { w <- numeric(A * B); w[(i - 1) * B + j] <- 1; w }; row <- function(i) Reduce(`+`, lapply(1:B, function(j) at(i, j))) / B; col <- function(j) Reduce(`+`, lapply(1:A, function(i) at(i, j))) / A
  pairs <- function(n) { p <- combn(n, 2); lapply(seq_len(ncol(p)), function(q) p[, q]) }
  list(y = y, a = as.character(a), b = as.character(b), levels = list(levels(a), levels(b)), rest = list(ss = first[4, 2], df = rest),
    type1 = lapply(1:3, function(i) f_of(first[i, 2], first[i, 1])), type2 = second, type3 = lapply(2:4, function(i) f_of(last[i, 2], last[i, 1])),
    second_in_first = some(unlist(lapply(1:A, function(i) lapply(pairs(B), function(p) at(i, p[2]) - at(i, p[1]))), FALSE)),
    first_in_second = some(unlist(lapply(1:B, function(j) lapply(pairs(A), function(p) at(p[2], j) - at(p[1], j))), FALSE)),
    first = some(lapply(pairs(A), function(p) row(p[2]) - row(p[1]))), second = some(lapply(pairs(B), function(p) col(p[2]) - col(p[1]))), tukey_second = list(low = unname(tukey$b[, 2]), high = unname(tukey$b[, 3]), p = unname(tukey$b[, 4])))
}
again <- function(m) {
  m <- m[complete.cases(m), ]; r <- friedman.test(m); p <- combn(ncol(m), 2)
  each <- apply(p, 2, function(q) { d <- m[, q[2]] - m[, q[1]]; suppressWarnings(wilcox.test(d, exact = exact_ranks(d))$p.value) })
  list(columns = lapply(seq_len(ncol(m)), function(i) m[, i]), q = unname(r$statistic), df = unname(r$parameter), p = r$p.value, pairs = adjusted(each))
}

balanced <- warpbreaks; rubber <- data.frame(y = c(18.3, 18.8, 18.5, 8.7, 10.1, 10.2, 5, 4.9, 4.8, 5.3, 5.4, 5.5, 15.4, 15.3, 14.1), g = rep(c("v", "w", "x", "y", "z"), each = 3))
# Groups with very different sizes and spreads, and a few missing values
uneven <- data.frame(y = c(1.2, 1.9, NA, 2.4, 5.1, 7.7, 6.3, 12.5, 4.4, 9.8, 3.1, 3.3, 3.2, 3.6, NA, 2.9, 3.0, 3.4), g = rep(c("p", "q", "r"), c(4, 6, 8)))
adelie <- penguins$mass[penguins$a == "Adelie" & !is.na(penguins$mass)]; flipper <- function(s) penguins$flipper[penguins$a == s & !is.na(penguins$flipper)]
roller <- matrix(c(5.40, 5.50, 5.55, 5.85, 5.70, 5.75, 5.20, 5.60, 5.50, 5.55, 5.50, 5.40, 5.90, 5.85, 5.70, 5.45, 5.55, 5.60, 5.40, 5.40, 5.35, 5.45, 5.50, 5.35, 5.25, 5.15, 5.00, 5.85, 5.80, 5.70, 5.25, 5.20, 5.10, 5.65, 5.55, 5.45, 5.60, 5.35, 5.45, 5.05, 5.00, 4.95, 5.50, 5.50, 5.40, 5.45, 5.55, 5.50, 5.55, 5.55, 5.35, 5.45, 5.50, 5.55, 5.50, 5.45, 5.25, 5.65, 5.60, 5.40, 5.70, 5.65, 5.55, 6.30, 6.30, 6.25), ncol = 3, byrow = TRUE)
gaps <- as.matrix(airquality[1:40, c("Ozone", "Temp", "Solar.R")]); dimnames(gaps) <- NULL
all <- list(version = R.version.string,
  two = list(flippers = two_groups(flipper("Adelie"), flipper("Chinstrap")), small = two_groups(c(1.83, 0.50, 1.62, 2.48, 1.68, 1.88, 1.55, 3.06, 1.30), c(0.878, 0.647, 0.598, 2.05, 1.06, 1.29, 1.061, 3.14, 1.291))),
  pairs = list(sleep = pairs_of(sleep$extra[1:10], sleep$extra[11:20]), small = pairs_of(c(1.83, 0.50, 1.62, 2.48, 1.68, 1.88, 1.55, 3.06, 1.30), c(0.878, 0.647, 0.598, 2.05, 1.06, 1.29, 1.061, 3.14, 1.291)), one = pairs_of(rep(3700, length(adelie)), adelie)),
  groups = list(balanced = groups(balanced$breaks, balanced$tension), penguins = groups(penguins$mass, penguins$a), rubber = groups(rubber$y, rubber$g), uneven = groups(uneven$y, uneven$g)),
  factors = list(balanced = two_factors(balanced$breaks, balanced$wool, balanced$tension), penguins = two_factors(penguins$mass, penguins$a, penguins$b)),
  again = list(roller = again(roller), gaps = again(gaps)))
writeLines(json(all), "group_tests.json", useBytes = TRUE)
