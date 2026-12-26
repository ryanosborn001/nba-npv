# Preview only: this season's positions and percentiles put into data/preview/data.js, from the live project's saved results (read only).
# The daily job does the same by itself.   Rscript scripts/preview_positions.R
suppressPackageStartupMessages({ library(data.table); library(jsonlite) }); LV <- "../NBA NPV/data/cache/"
for (f in list.files("R", "\\.R$", full.names = TRUE)) if (!grepl("11_publish", f)) source(f)
rd <- function(n) as.data.table(readRDS(paste0(LV, n, ".rds"))); E <- rd("events"); C <- rd("chances"); B <- rd("box"); R <- rd("npv")
f <- "data/preview/data.js"; t <- paste(readLines(f, encoding = "UTF-8", warn = FALSE), collapse = "\n"); a <- regexpr("{", t, fixed = TRUE); head <- substr(t, 1, a - 1); D <- fromJSON(sub(";\\s*$", "", substr(t, a, nchar(t))), simplifyVector = FALSE)
run <- function(files) { b <- copy(B); XP <- player_positions(b, files); b[, pos := XP$pos[match(id, XP$id)]]; list(pc = attr(player_profile(E, C, b, R), "pc"), pos = XP) }
same <- function(Q) { n <- bad <- 0; for (p in D$players) for (k in names(p$pc)) { n <- n + 1; v <- p$pc[[k]]; if (!identical(if (is.null(v)) NA_integer_ else as.integer(v), Q$pc[[k]][match(p$id, Q$pc$id)])) bad <- bad + 1 }; c(n, bad) }
cat("as published now (count, different):", same(run("positions.csv")), "\n"); Q <- run(c("positions.csv", "positions_now.csv")); cat("with listed positions (count, different):", same(Q), "\n")
D$players <- lapply(D$players, function(p) { x <- Q$pos$pos[match(p$id, Q$pos$id)]; if (!is.na(x)) p$pos <- x
  if (!is.null(p$pc)) { r <- Q$pc[match(p$id, id)]; p$pc <- lapply(setNames(nm = setdiff(names(Q$pc), "id")), function(k) r[[k]]); p$pc <- lapply(p$pc, function(v) if (is.na(v)) NULL else v) }; p })
con <- file(f, "wb"); writeLines(paste0(head, toJSON(D, auto_unbox = TRUE, null = "null", digits = NA), ";"), con, useBytes = TRUE); close(con); print(table(vapply(D$players, function(p) p$pos %||% "none", "")))
