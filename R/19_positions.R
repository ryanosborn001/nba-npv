# 19_positions.R: guard, forward or centre for the site (position filter and percentiles). The ratings don't use it.
# ESPN's label, except for the players in positions.csv (id, name, pos), which is kept by hand.
player_positions <- function(box, file = "positions.csv") {
  X <- box[!is.na(pos), .(espn = fcase(pos[1] %in% c("PG", "SG"), "G", pos[1] %in% c("SF", "PF"), "F", default = pos[1])), by = id]
  X[, pos := espn]
  if (file.exists(file)) { O <- fread(file, colClasses = "character")[pos %in% c("G", "F", "C")]; i <- match(X$id, O$id); X[!is.na(i), pos := O$pos[i[!is.na(i)]]] }
  X
}
