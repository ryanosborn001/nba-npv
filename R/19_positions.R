# 19_positions.R: guard, forward or centre for the site (position filter and percentiles), and for starting every position level (R/06_eff.R).
# This season's listed position (positions_now.csv, made by scripts/build_positions.py). Anyone not in it: the hand-kept
# positions.csv, then ESPN's label.
player_positions <- function(box, files = c("positions.csv", "positions_now.csv")) {
  X <- box[!is.na(pos), .(espn = fcase(pos[1] %in% c("PG", "SG"), "G", pos[1] %in% c("SF", "PF"), "F", default = pos[1])), by = id]
  X[, pos := espn]
  for (file in files) if (file.exists(file)) { O <- fread(file, colClasses = "character")[pos %in% c("G", "F", "C")]; i <- match(X$id, O$id); X[!is.na(i), pos := O$pos[i[!is.na(i)]]] }
  X
}
