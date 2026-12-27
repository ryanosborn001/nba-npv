# 23_teams.R: numbers for the Teams tab and team pages (this season only).
# Results: points per 100 possessions against the league average, split into the four factors exactly as on the On/Off page
# (site/onoff_calc.js): garbage time out, technical free throws in. Players: team_totals() with each factor kept apart.
# The record, projected record and playoff chances come from the win projections (R/15_wins.R); without them only the record is shown.
# Returns a list with teams (by team code) and wins (by player id: wins added on offence and defence so far, over a replacement-level player).

team_page_data <- function(C, E, R, B, games, WN = NULL) {
  r2 <- function(x) round(x, 2)
  # ---- results
  X <- C[garbage == FALSE, .(poss = sum(start_type != "oreb"), sc = sum(!end_type %in% c("tov_live", "tov_dead")), pts = sum(pts)), by = .(off, def)]
  G <- unique(C[, .(game_id, home, away)])
  t1 <- copy(E[, .(game_id, ord, tm, side_a, ft, type, scoring, period, clock, home_score, away_score)]); setorder(t1, game_id, ord)
  t1[, `:=`(h0 = shift(home_score, fill = 0L), a0 = shift(away_score, fill = 0L)), by = game_id]
  t1 <- t1[ft & scoring & grepl("Technical", type) & !(period >= 4 & clock <= CFG$garbage_secs_left & abs(h0 - a0) > CFG$garbage_margin)]
  t1 <- merge(t1, G, by = "game_id")[tm == home | tm == away]; t1[, opp := fifelse(tm == home, away, home)]
  one <- function(k, tk) merge(X[, lapply(.SD, sum), by = .(tm = get(k)), .SDcols = c("poss", "sc", "pts")], t1[, .(tech = .N), by = .(tm = get(tk))], by = "tm", all.x = TRUE)[is.na(tech), tech := 0L][, pts := pts + tech]
  O <- one("off", "tm"); D <- one("def", "opp")
  L <- O[, .(ppsc = sum(pts) / sum(sc), scpp = sum(sc) / sum(poss))]
  half <- function(z, sign) z[, .(tm, eff = sign * 100 * (pts / sc - L$ppsc) * (sc / poss + L$scpp) / 2, vol = sign * 100 * (sc / poss - L$scpp) * (pts / sc + L$ppsc) / 2)]
  A <- merge(half(O, 1), half(D, -1), by = "tm"); setnames(A, c("tm", "oe", "op", "de", "dp"))
  # ---- the players' NPV, weighted by the possessions they have played together
  P <- C[garbage == FALSE & start_type != "oreb"]
  s5 <- function(side, col) { v <- setNames(R[[col]], R$id); M <- as.matrix(P[, paste0(side, 1:5), with = FALSE]); rowSums(matrix(fcoalesce(v[as.vector(M)], 0), nrow(M))) }
  P[, `:=`(oe = s5("o", "o_eff"), op = s5("o", "o_poss"), de = s5("d", "d_eff"), dp = s5("d", "d_poss"))]
  N <- merge(P[, .(noe = mean(oe), nop = mean(op)), by = .(tm = off)], P[, .(nde = mean(de), ndp = mean(dp)), by = .(tm = def)], by = "tm")
  # ---- record and projection
  pt <- B[game_id %in% games[!(cup_final %in% TRUE)]$game_id, .(p = sum(pts, na.rm = TRUE)), by = .(game_id, tm)]; pt[, win := p == max(p), by = game_id]   # the NBA Cup final isn't in the standings
  W <- if (is.null(WN)) pt[, .(w = sum(win), l = sum(!win)), by = tm] else WN$sim$proj[, .(tm, w, l)]
  T <- merge(merge(A, N, by = "tm"), W, by = "tm", all.x = TRUE)
  if (!is.null(WN)) {
    pj <- WN$sim$proj[, .(tm, pw = round(proj_w, 1), lo = lo80, hi = hi80, po = round(p_playoffs, 3), t6 = round(p_top6, 3), pi = round(p_playin, 3))]
    sg <- as.data.table(WN$sim$seed_grid); sc <- setdiff(names(sg), "tm"); M <- as.matrix(sg[, ..sc]); b <- max.col(M, ties.method = "first")
    pj <- merge(pj, data.table(tm = sg$tm, sd = as.integer(gsub("[^0-9]", "", sc[b])), sp = round(M[cbind(seq_along(b), b)], 3)), by = "tm")
    if (!is.null(WN$sim$seeds_now)) pj[, cs := as.integer(WN$sim$seeds_now[tm])]   # its seed today
    T <- merge(T, pj, by = "tm", all.x = TRUE)
  }
  num <- c("oe", "op", "de", "dp", "noe", "nop", "nde", "ndp"); T[, (num) := lapply(.SD, r2), .SDcols = num]
  wins <- if (is.null(WN)) NULL else { p <- WN$wa$players[is.finite(wo_todate_rep) & is.finite(wd_todate_rep)]; split(p[, .(r2(wo_todate_rep), r2(wd_todate_rep))], p$espn_id) }
  list(teams = lapply(split(T, by = "tm", keep.by = FALSE), as.list), wins = lapply(wins, function(x) unname(unlist(x[1]))))
}
