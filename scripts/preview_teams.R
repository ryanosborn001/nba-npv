# Preview only: puts the Teams numbers into data/preview/data.js, from the published data.js and the daily job's saved results.
#   Rscript scripts/preview_teams.R   (run from NBA NPV-seasons)
suppressMessages({library(data.table); library(jsonlite)}); source("R/utils.R"); source("R/23_teams.R"); M <- "../NBA NPV/"; f <- function(n) readRDS(paste0(M, "data/cache/", n, ".rds")); w <- function(n) readRDS(paste0(M, "data/wins/cache/", n, ".rds"))
A <- list(f("chances"), f("events"), f("npv"), f("box"), f("games")); X <- do.call(team_page_data, c(A, list(list(sim = w("simulation"), wa = w("wins_added"))))); Y <- do.call(team_page_data, A)
z <- mapply(function(a, b) a$w == b$w && a$l == b$l, X$teams, Y$teams); cat("records from box scores match the standings:", sum(z), "of 30\n"); if (!all(z)) print(names(z)[!z])
t <- paste(readLines(paste0(M, "docs/season/data.js"), encoding = "UTF-8", warn = FALSE), collapse = "\n"); D <- fromJSON(sub(";\\s*$", "", sub("^[^{]*", "", t)), simplifyVector = FALSE)
D$teams <- lapply(D$teams, function(t) c(t, X$teams[[t$tm]])); D$players <- lapply(D$players, function(p) { x <- X$wins[[p$id]]; if (!is.null(x)) p$wa <- x; p })
con <- file("data/preview/data.js", "w", encoding = "UTF-8"); writeLines(paste0("window.NPV = ", toJSON(D, auto_unbox = TRUE, null = "null", na = "null", digits = NA), ";"), con, useBytes = FALSE); close(con)
cat(length(D$players), "players,", sum(vapply(D$players, function(p) !is.null(p$wa), TRUE)), "with wins;", file.size("data/preview/data.js"), "bytes\n")
