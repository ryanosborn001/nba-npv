# Past seasons for the Peak page and the NPV history on player pages: writes site/seasons.js (2003-04 up to last season; this season comes from data.js).
# Run by hand once a season is over, from the project folder:
#   Rscript scripts/build_past_seasons.R "<folder with targets_YYYY.csv>" "<backtest folder>"
# Ratings: targets_YYYY.csv (today's weightings on every season). Teams, games and positions: the parsed games' box scores.
suppressPackageStartupMessages({ library(data.table); library(jsonlite) })
a <- commandArgs(TRUE); TG <- a[1]; BT <- a[2]; YEARS <- as.integer(sub("\\D*(\\d{4}).*", "\\1", list.files(TG, "^targets_\\d{4}\\.csv$"))); YEARS <- YEARS[YEARS <= 2026]
one <- function(y) {
  R <- fread(file.path(TG, sprintf("targets_%d.csv", y)), colClasses = list(character = "id"), encoding = "UTF-8")
  g <- as.data.table(readRDS(file.path(BT, sprintf("data/cache/games_%d.rds", y))))[completed == TRUE & cup_final == FALSE, game_id]
  f <- file.path(BT, "data/cache/games", paste0(g, ".rds")); f <- f[file.exists(f)]
  X <- lapply(f, readRDS); B <- rbindlist(lapply(X, function(x) x$box[, .(game_id, id, tm, pos, min)]))
  # on court for a possession, or minutes in the box score (ESPN has no minutes for some teams before 2018-19)
  C <- rbindlist(lapply(X, function(x) { k <- x$chances; rbind(data.table(game_id = k$game_id, tm = k$off, id = unlist(k[, paste0("o", 1:5), with = FALSE])), data.table(game_id = k$game_id, tm = k$def, id = unlist(k[, paste0("d", 1:5), with = FALSE]))) }))[!is.na(id), .N, by = .(game_id, tm, id)]
  T <- merge(C, B[!is.na(min) & min > 0, .(game_id, id, tm, min)], by = c("game_id", "id", "tm"), all = TRUE)
  if (y == 2005) T <- T[!(id == "933" & tm != "MEM")]   # ESPN puts another man's few plays for four other teams under Jason Williams of Memphis
  G <- T[, .(g = uniqueN(game_id)), by = id]; T <- T[, .(n = sum(N, na.rm = TRUE)), by = .(id, tm)][order(-n)]   # traded players: the team they played most for
  R[, tm := T$tm[match(id, T$id)]][, g := G$g[match(id, G$id)]]
  R[, pos := B[!is.na(pos), .N, by = .(id, pos)][order(-N)][match(R$id, id), pos]]
  R[, note := sprintf("%d: %d games, %d players, no team or games: %d", y, length(f), nrow(R), R[is.na(tm) | is.na(g), .N])]
  R[!is.na(tm) & poss > 0]
}
cl <- parallel::makeCluster(5); parallel::clusterExport(cl, c("TG", "BT")); invisible(parallel::clusterEvalQ(cl, suppressPackageStartupMessages(library(data.table))))
A <- rbindlist(parallel::parLapplyLB(cl, YEARS, one), fill = TRUE); parallel::stopCluster(cl); cat(unique(A$note), sep = "\n")
# players ESPN has under two ids: joined under the main one (a season split between the two is averaged by possessions)
SAME <- c("4895499" = "3059316", "4417428" = "3906522", "4415554" = "3191", "4412182" = "2490589", "4412474" = "4236300", "4415789" = "6594", "4711005" = "3934620", "2992257" = "4416645")   # Selden, Ellenson, Brewer, Canaan, Creek, Jenkins, Trevon Scott, McCall
A[id %in% names(SAME), id := SAME[id]]; K <- c("o_eff", "o_poss", "d_eff", "d_poss", "npv")
A <- A[order(-poss)][, c(list(tm = tm[1], g = sum(g), name = name[1], pos = pos[1], poss = sum(poss)), lapply(.SD, weighted.mean, w = poss)), by = .(id, season), .SDcols = K][order(season, id)]
A[id == "2874", name := "Boniface N'Dong"]; A[id %in% c("2874", "990"), pos := "C"]   # a garbled name, and two players ESPN gives no position (the other is Eddy Curry)
# one name and one position (G, F or C) per player: the latest, with the hand-picked list in positions.csv on top
P <- A[order(-season)][, .(name = name[1], pos = na.omit(pos)[1]), by = id]
P[, pos := fcase(grepl("C$", pos), "C", grepl("G", pos), "G", grepl("F", pos), "F", default = NA_character_)]
H <- fread("positions.csv", colClasses = "character"); k <- intersect(c("id", "espn_id"), names(H))[1]
P[id %in% H[[k]], pos := H$pos[match(id, H[[k]])]]
r2 <- function(x) round(x, 2)
S <- lapply(split(A, by = "season"), function(d) lapply(seq_len(nrow(d)), function(i) with(d[i], list(id, tm, g, round(poss), r2(o_eff), r2(o_poss), r2(d_eff), r2(d_poss), r2(npv)))))
out <- list(players = setNames(lapply(seq_len(nrow(P)), function(i) list(P$name[i], P$pos[i])), P$id), seasons = S)
# players ESPN has no photo of: the NBA's id for his headshot, or 1 = a free-to-use photo in photos/ (made with scripts/build_photos.py)
if (file.exists("data/photos/photos.json")) { ph <- jsonlite::fromJSON("data/photos/photos.json", simplifyVector = FALSE); out$photos <- c(ph$nba, lapply(ph$own, function(x) 1L)); out$photos <- out$photos[names(out$photos) %in% names(out$players)] }
con <- file("site/seasons.js", "wb"); writeLines(enc2utf8(paste0("window.NPVPAST = ", toJSON(out, auto_unbox = TRUE, na = "null", digits = NA), ";")), con, useBytes = TRUE); close(con)
cat(nrow(P), "players,", nrow(A), "player-seasons,", round(file.size("site/seasons.js") / 1024), "KB; no position:", sum(is.na(P$pos)), "\n"); print(table(P$pos))
