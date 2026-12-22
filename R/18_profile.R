# 18_profile.R: the season stats on each player's page, whole season (garbage time included, like other stats sites).
# His own makes, attempts, assists, steals, blocks and turnovers come from the box scores; shot zones, assisted makes and what the
# two teams did while he was on court come from the play-by-play.

player_profile <- function(E, C, box) {
  pct <- function(a, b) fifelse(b > 0, round(100 * a / b, 1), NA_real_)
  B <- box[, lapply(.SD, sum, na.rm = TRUE), by = id, .SDcols = c("pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "ast", "stl", "blk", "tov")]

  # a missed heave is a team attempt, not the player's, in the official box score
  X <- E[(shot == TRUE | ft == TRUE | grepl("Turnover", type) | type == "Traveling") & !is.na(tm) & !(grepl("Heave", type) & !scoring)]
  X[, `:=`(two = shot & pts_att == 2, made = shot & scoring, zone = shot_zone(type, text, x, y, pts_att, ft),
           lost = !shot & !ft & !is.na(p1))]
  X[, rim := two & zone == "rim"]
  own <- X[shot == TRUE & !is.na(p1), .(rim_a = sum(rim), rim_m = sum(rim & made), mid_a = sum(two & !rim), mid_m = sum(two & !rim & made),
                                        m = sum(made), assisted = sum(made & !is.na(p2) & grepl("assists", text))), by = .(id = p1)]

  # his team's plays and makes, and the opponents' twos, while he's on court
  a <- paste0("a", 1:5); b <- paste0("b", 1:5); home <- X$tm == X$side_a
  on <- function(own_side) {
    L <- as.matrix(X[, a, with = FALSE]); M <- as.matrix(X[, b, with = FALSE])
    pick <- if (own_side) home else !home
    L[!pick, ] <- M[!pick, ]
    L
  }
  k <- X[, .(plays = shot + 0.44 * ft + lost, made = as.numeric(made), two = as.numeric(two))]
  OFF <- data.table(id = as.vector(on(TRUE)), plays = rep(k$plays, 5), made = rep(k$made, 5))[!is.na(id), .(tm_plays = sum(plays), tm_made = sum(made)), by = id]
  DEF <- data.table(id = as.vector(on(FALSE)), two = rep(k$two, 5))[!is.na(id), .(opp_two = sum(two)), by = id]
  # possessions: a chance that starts with an offensive rebound carries on the same possession
  P <- C[start_type != "oreb"]
  cnt <- function(p) data.table(id = unlist(P[, paste0(p, 1:5), with = FALSE], use.names = FALSE))[!is.na(id), .N, by = id]
  B <- Reduce(function(x, y) merge(x, y, by = "id", all.x = TRUE), list(B, own, OFF, DEF, setnames(cnt("o"), "N", "o_poss"), setnames(cnt("d"), "N", "d_poss")))
  for (n in setdiff(names(B), "id")) set(B, which(is.na(B[[n]])), n, 0)

  B[, uses := fga + 0.44 * fta + tov]
  B[, .(id, ts = pct(pts, 2 * (fga + 0.44 * fta)), fg = pct(fgm, fga), rim_pct = pct(rim_m, rim_a), mid_pct = pct(mid_m, mid_a), fg3 = pct(fg3m, fg3a), ft = pct(ftm, fta),
        rim_rate = pct(rim_a, rim_a + mid_a + fg3a), mid_rate = pct(mid_a, rim_a + mid_a + fg3a), tpar = pct(fg3a, rim_a + mid_a + fg3a), tpa100 = pct(fg3a, o_poss), ftr = pct(fta, fga),
        unast = pct(m - assisted, m), usg = pct(uses, tm_plays), ast = pct(ast, tm_made - fgm), tov = pct(tov, uses), stl = pct(stl, d_poss), blk = pct(blk, opp_two))]
}
